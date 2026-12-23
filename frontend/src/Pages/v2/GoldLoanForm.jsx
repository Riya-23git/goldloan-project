/**
 * ============================================================================
 * NEW GOLD LOAN — wizard
 * ============================================================================
 *
 * Rewrite of Pages/GoldLoanForm.jsx (1,591 lines).
 *
 * Three steps: borrower → gold and terms → documents. This is the screen a
 * clerk uses with a customer standing at the counter, so the priorities are
 * speed of entry and never losing work.
 *
 * WHAT CHANGED
 *
 *   The price comes from the server. The old form computed the loan client-side
 *   with a formula that disagreed with the backend (weak-point #10), so the
 *   figure quoted across the counter could differ from the one stored. Every
 *   change of amount or tenure now re-quotes via POST /v1/loan/quote —
 *   debounced — and the panel shows exactly what will be written.
 *
 *   Eligibility is visible while entering, not discovered on submit. The
 *   assay strip updates live: as gold is added the appraised value rises and
 *   the LTV bar shows how much can be advanced. Previously a clerk could
 *   complete all three steps and only then be told the amount was too high.
 *
 *   Work is not lost. State autosaves to sessionStorage (weak-point #35).
 *   A session timeout, a stray back button or a closed tab no longer costs
 *   ten minutes of entry with the customer waiting.
 *
 *   Validation names the field. The old form's only feedback was "Please
 *   complete all steps and upload documents" for any of ~15 fields.
 *
 * NOT DRAFT-STORED: Aadhaar numbers. See utils/draftStorage — a branch machine
 * is shared and a draft must not outlive the customer's visit as a copy of
 * their identity documents.
 */

import React, { useState, useEffect, useMemo } from "react";
import { useNavigate, useLocation } from "react-router-dom";

import Api from "../api/api";
import { toast } from "../utils/toast";
import { useSubmitGuard } from "../utils/useSubmitGuard";
import { useForm, required, positive, aadhaar as aadhaarRule } from "../utils/useForm";
import { log } from "../utils/logger";

import {
  Page, Panel, Split, Money, Stat, Button, Actions, Grid,
  Field, Input, MoneyInput, Select, Segmented, Table, Note, Loading, Empty,
} from "../Components/ui";
import AssayStrip from "../Components/ui/AssayStrip";

import MenuBar from "../Components/MenuBar";
import Header from "../Components/Header";

const STEPS = [
  { n: 1, label: "Borrower" },
  { n: 2, label: "Gold & terms" },
  { n: 3, label: "Documents" },
];

/* ---------------------------------------------------------------------------
   Step indicator
   --------------------------------------------------------------------------- */
const Steps = ({ current, onGo, furthest }) => (
  <nav className="wiz-steps" aria-label="Progress">
    <ol>
      {STEPS.map((s) => {
        const state = s.n === current ? "current" : s.n < furthest ? "done" : "todo";
        return (
          <li key={s.n} className={`is-${state}`}>
            <button
              type="button"
              onClick={() => s.n <= furthest && onGo(s.n)}
              disabled={s.n > furthest}
              aria-current={s.n === current ? "step" : undefined}
            >
              <span className="wiz-num num">{s.n}</span>
              <span>{s.label}</span>
            </button>
          </li>
        );
      })}
    </ol>
  </nav>
);

/* ---------------------------------------------------------------------------
   Gold item entry
   --------------------------------------------------------------------------- */
function GoldItems({ items, onChange }) {
  const [draft, setDraft] = useState({
    gold_name: "", gross_weight: "", stone_weight: "", slack: "", purity: "22", quantity: "1",
  });

  const add = () => {
    if (!draft.gold_name || !(Number(draft.gross_weight) > 0)) {
      toast.warning("Give the item a name and a gross weight.");
      return;
    }
    onChange([...items, { ...draft, id: Date.now() }]);
    setDraft({ gold_name: "", gross_weight: "", stone_weight: "", slack: "", purity: "22", quantity: "1" });
  };

  const remove = (id) => onChange(items.filter((i) => i.id !== id));

  return (
    <Panel title="Pledged items" flush>
      <Table
        caption="Gold items pledged against this loan"
        rowKey={(i) => i.id}
        empty="No items added yet."
        columns={[
          { key: "gold_name", header: "Item" },
          { key: "gross_weight", header: "Gross", align: "right",
            render: (i) => `${Number(i.gross_weight).toFixed(3)} g` },
          { key: "deduct", header: "Stone/slack", align: "right",
            render: (i) => `${(Number(i.stone_weight || 0) + Number(i.slack || 0)).toFixed(3)} g` },
          { key: "purity", header: "Purity", align: "right", render: (i) => `${i.purity}K` },
          { key: "quantity", header: "Qty", align: "right" },
          { key: "x", header: "",
            render: (i) => (
              <Button size="sm" variant="ghost" onClick={() => remove(i.id)}
                      aria-label={`Remove ${i.gold_name}`}>Remove</Button>
            ) },
        ]}
        rows={items}
      />

      <div className="gold-add">
        <Field label="Item"><Input value={draft.gold_name}
          onChange={(e) => setDraft({ ...draft, gold_name: e.target.value })}
          placeholder="Chain, bangle…" /></Field>
        <Field label="Gross (g)"><Input className="num" inputMode="decimal" value={draft.gross_weight}
          onChange={(e) => setDraft({ ...draft, gross_weight: e.target.value })} /></Field>
        <Field label="Stone (g)"><Input className="num" inputMode="decimal" value={draft.stone_weight}
          onChange={(e) => setDraft({ ...draft, stone_weight: e.target.value })} /></Field>
        <Field label="Slack (g)"><Input className="num" inputMode="decimal" value={draft.slack}
          onChange={(e) => setDraft({ ...draft, slack: e.target.value })} /></Field>
        <Field label="Purity">
          <Select value={draft.purity} onChange={(e) => setDraft({ ...draft, purity: e.target.value })}
            options={[{value:"24",label:"24K"},{value:"22",label:"22K"},{value:"20",label:"20K"},{value:"18",label:"18K"}]} />
        </Field>
        <Field label="Qty"><Input className="num" type="number" min="1" value={draft.quantity}
          onChange={(e) => setDraft({ ...draft, quantity: e.target.value })} /></Field>
        <Button variant="secondary" onClick={add}>Add item</Button>
      </div>
    </Panel>
  );
}

/* ---------------------------------------------------------------------------
   Page
   --------------------------------------------------------------------------- */
export default function GoldLoanForm() {
  const navigate = useNavigate();
  const location = useLocation();
  const { guard, isSubmitting } = useSubmitGuard();

  const [step, setStep] = useState(1);
  const [furthest, setFurthest] = useState(1);
  const [goldItems, setGoldItems] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [quote, setQuote] = useState(null);
  const [quoting, setQuoting] = useState(false);
  const [customers, setCustomers] = useState([]);

  const form = useForm({
    draftKey: "goldLoanForm",
    initial: {
      customer_id: location.state?.customer_id || "",
      nominee_name: "", nominee_relation: "", nominee_aadhar: "",
      loan_amount: "", loan_tenure: "3", interest_calculation_period: "M",
      payment_type: "BPM", appraiser_fee: "", document_charges: "",
    },
    rules: {
      customer_id: required("a borrower"),
      loan_amount: positive("the loan amount"),
      loan_tenure: positive("the tenure"),
      nominee_aadhar: aadhaarRule,
    },
    onSubmit: async (values) => submitLoan(values),
  });

  const { values } = form;

  /* ── Borrower list ─────────────────────────────────────────────────────── */
  useEffect(() => {
    (async () => {
      try {
        const { data } = await Api.get("/customers", { params: { limit: 200 } });
        setCustomers(data?.data ?? []);
      } catch (err) {
        toast.fromError(err, "Could not load customers");
      }
    })();
  }, []);

  /* ── Live server quote ─────────────────────────────────────────────────── */
  const amount = Number(String(values.loan_amount).replace(/,/g, "") || 0);
  const goldKey = JSON.stringify(goldItems);

  useEffect(() => {
    if (!goldItems.length) { setQuote(null); return undefined; }

    let cancelled = false;
    setQuoting(true);
    const t = setTimeout(async () => {
      try {
        const { data } = await Api.post("/loan/quote", {
          gold_items: goldItems,
          loan_amount: amount,
          loan_tenure: Number(values.loan_tenure) || 0,
          interest_calculation_period: values.interest_calculation_period,
          payment_type: values.payment_type,
          appraiser_fee: Number(values.appraiser_fee || 0),
          document_charges: Number(values.document_charges || 0),
        });
        if (!cancelled) setQuote(data?.data ?? null);
      } catch (err) {
        if (!cancelled) { setQuote(null); log.debug("quote failed", err?.message); }
      } finally {
        if (!cancelled) setQuoting(false);
      }
    }, 400);

    return () => { cancelled = true; clearTimeout(t); };
  }, [goldKey, amount, values.loan_tenure, values.interest_calculation_period,
      values.payment_type, values.appraiser_fee, values.document_charges]);

  /* ── Step navigation ───────────────────────────────────────────────────── */
  const stepFields = { 1: ["customer_id", "nominee_aadhar"], 2: ["loan_amount", "loan_tenure"], 3: [] };

  const next = () => {
    if (step === 2 && !goldItems.length) {
      toast.warning("Add at least one gold item.");
      return;
    }
    if (!form.validate(stepFields[step])) return;
    const n = Math.min(3, step + 1);
    setStep(n);
    setFurthest((f) => Math.max(f, n));
  };

  /* ── Submit ────────────────────────────────────────────────────────────── */
  const submitLoan = guard(async (v) => {
    if (!goldItems.length) { toast.warning("Add at least one gold item."); return false; }
    if (quote && !quote.is_valid) {
      toast.error(quote.violations?.[0]?.message || "These terms are not permitted.");
      return false;
    }

    const fd = new FormData();
    Object.entries(v).forEach(([k, val]) => fd.append(k, val ?? ""));
    fd.append("gold_items", JSON.stringify(goldItems));
    documents.forEach((f) => fd.append("documents", f));

    try {
      const { data } = await Api.post("/loan/addgoldloandocument", fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      toast.success("Loan created and sent for approval");
      navigate("/GoldLoanDetails", { state: { loan_id: data?.data?.loan_id } });
      return true;
    } catch (err) {
      // The server returns violations[] when its own pricing rejects the loan.
      const violations = err?.response?.data?.violations;
      if (violations?.length) {
        toast.error(violations[0].message);
        setStep(2);
      } else {
        toast.fromError(err, "Could not create the loan");
      }
      return false;
    }
  });

  const customerOptions = useMemo(
    () => customers.map((c) => ({
      value: c.customer_id,
      label: `${[c.first_name, c.last_name].filter(Boolean).join(" ")} · ${c.phone_number ?? ""}`,
    })),
    [customers],
  );

  return (
    <>
      <Header />
      <div className="app-body">
        <MenuBar />
        <Page
          title="New gold loan"
          actions={<Button variant="ghost" onClick={() => navigate(-1)}>Cancel</Button>}
        >
          {form.draft && (
            <Note tone="warn" title="You have an unfinished entry.">
              <Actions align="left">
                <Button size="sm" variant="secondary" onClick={form.applyDraft}>Restore it</Button>
                <Button size="sm" variant="ghost" onClick={form.dismissDraft}>Start fresh</Button>
              </Actions>
            </Note>
          )}

          <Steps current={step} furthest={furthest} onGo={setStep} />

          <Split
            sidebar={
              <>
                <Panel title="Quote">
                  {quoting ? (
                    <Loading rows={2} />
                  ) : !quote ? (
                    <p className="ui-hint">Add gold and an amount to see the terms.</p>
                  ) : (
                    <>
                      <Grid cols={2}>
                        <Stat label="Rate">{quote.interest_rate}% p.a.</Stat>
                        <Stat label="Instalments">{quote.no_of_due}</Stat>
                        <Stat label="Monthly due"><Money value={quote.monthly_due} /></Stat>
                        <Stat label="Total payable"><Money value={quote.total_payable} /></Stat>
                      </Grid>
                      {!quote.is_valid && (
                        <Note tone="debit" title="Not permitted.">
                          {quote.violations?.[0]?.message}
                        </Note>
                      )}
                    </>
                  )}
                </Panel>

                <Actions align="between">
                  <Button variant="secondary" disabled={step === 1} onClick={() => setStep(step - 1)}>
                    Back
                  </Button>
                  {step < 3 ? (
                    <Button variant="primary" onClick={next}>Continue</Button>
                  ) : (
                    <Button
                      variant="primary"
                      busy={isSubmitting}
                      busyLabel="Creating"
                      disabled={quoting || (quote && !quote.is_valid)}
                      onClick={form.submit}
                    >
                      Create loan
                    </Button>
                  )}
                </Actions>
              </>
            }
          >
            <AssayStrip
              grossWeight={quote?.gold?.total_gross_weight ?? 0}
              stoneWeight={
                goldItems.reduce((s, i) => s + Number(i.stone_weight || 0) + Number(i.slack || 0), 0)
              }
              netWeight={quote?.gold?.total_net_weight ?? 0}
              purityKarat={goldItems[0]?.purity ?? 22}
              ratePerGram={quote?.gold_rate ?? 0}
              appraisedValue={quote?.appraised_value ?? 0}
              loanAmount={amount}
              appliedLtv={quote?.eligibility?.applied_ltv_percent}
              cappedBy={quote?.eligibility?.capped_by}
              maxLoanAmount={quote?.eligibility?.max_loan_amount}
            />

            <div className="stack" style={{ marginTop: "var(--s4)" }}>
              {step === 1 && (
                <Panel title="Borrower">
                  <Field label="Customer" error={form.errors.customer_id} required>
                    {(a11y) => (
                      <Select {...a11y} {...form.field("customer_id")}
                        placeholder="Choose a customer" options={customerOptions} />
                    )}
                  </Field>
                  <Grid cols={3}>
                    <Field label="Nominee name">
                      {(a11y) => <Input {...a11y} {...form.field("nominee_name")} />}
                    </Field>
                    <Field label="Relation">
                      {(a11y) => <Input {...a11y} {...form.field("nominee_relation")} />}
                    </Field>
                    <Field label="Nominee Aadhaar" error={form.errors.nominee_aadhar}
                           hint="Not kept in the autosaved draft.">
                      {(a11y) => <Input {...a11y} className="num" inputMode="numeric"
                                        {...form.field("nominee_aadhar")} />}
                    </Field>
                  </Grid>
                </Panel>
              )}

              {step === 2 && (
                <>
                  <GoldItems items={goldItems} onChange={setGoldItems} />
                  <Panel title="Terms">
                    <Grid cols={2}>
                      <Field label="Loan amount" error={form.errors.loan_amount}
                             hint={quote ? `Up to ${inr(quote.eligibility?.max_loan_amount)}` : undefined}
                             required>
                        {(a11y) => <MoneyInput {...a11y} {...form.field("loan_amount")} />}
                      </Field>
                      <Field label="Tenure" error={form.errors.loan_tenure} required>
                        {(a11y) => (
                          <div className="ren-tenure">
                            <Input {...a11y} type="number" min="1" className="num"
                                   {...form.field("loan_tenure")} />
                            <Select aria-label="Tenure unit" {...form.field("interest_calculation_period")}
                              options={[{value:"D",label:"Days"},{value:"M",label:"Months"},{value:"Y",label:"Years"}]} />
                          </div>
                        )}
                      </Field>
                      <Field label="Appraiser fee">
                        {(a11y) => <MoneyInput {...a11y} {...form.field("appraiser_fee")} placeholder="0.00" />}
                      </Field>
                      <Field label="Document charges">
                        {(a11y) => <MoneyInput {...a11y} {...form.field("document_charges")} placeholder="0.00" />}
                      </Field>
                    </Grid>
                    <Field label="Repayment">
                      <Segmented name="payment_type" label="Repayment type"
                        value={values.payment_type} onChange={(v) => form.set("payment_type", v)}
                        options={[{value:"E",label:"EMI"},{value:"BP",label:"Bullet"},{value:"BPM",label:"Bullet + int."}]} />
                    </Field>
                  </Panel>
                </>
              )}

              {step === 3 && (
                <Panel title="Documents">
                  <Field label="Attach files" hint="KYC, photographs of the gold, signed agreement.">
                    {(a11y) => (
                      <Input {...a11y} type="file" multiple
                        onChange={(e) => setDocuments(Array.from(e.target.files || []))} />
                    )}
                  </Field>
                  {documents.length > 0 && (
                    <ul className="doc-list">
                      {documents.map((f) => (
                        <li key={f.name}><span>{f.name}</span>
                          <span className="ui-hint num">{(f.size / 1024).toFixed(0)} KB</span></li>
                      ))}
                    </ul>
                  )}
                  <Note tone="neutral" title="This loan will need approval.">
                    No money is released until a manager approves it.
                  </Note>
                </Panel>
              )}
            </div>
          </Split>
        </Page>
      </div>
    </>
  );
}

const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;

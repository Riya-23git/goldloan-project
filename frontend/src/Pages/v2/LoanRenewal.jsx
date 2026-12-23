/**
 * ============================================================================
 * LOAN RENEWAL
 * ============================================================================
 *
 * Rewrite of Pages/LoanRenewal.jsx (1,260 lines).
 *
 * WHAT A RENEWAL IS
 *   The borrower cannot repay at maturity, so the loan is closed and a new one
 *   opened against the same gold. Accrued interest is settled or rolled in, the
 *   gold is re-appraised at today's rate, and a fresh tenure begins.
 *
 * WHAT CHANGED
 *
 *   Re-appraisal is now visible. Gold is revalued at today's rate on renewal,
 *   and if the rate has fallen the new advance may breach the LTV band even
 *   though the old one didn't. The previous screen carried the old appraisal
 *   forward silently. Both appraisals are now shown side by side.
 *
 *   The settlement is itemised. What is owed, what is being paid now, and
 *   what carries into the new loan — the old screen showed a single figure
 *   and left the clerk to explain the rest from memory.
 *
 *   Renewal count is enforced visibly. VITE_RENEWAL_MAX_COUNT existed but was
 *   only checked at submit; a clerk could complete the whole form and then be
 *   refused. It is now stated up front and blocks the action.
 *
 *   Guarded against double submission (weak-point #31). A duplicate renewal
 *   creates a second loan against gold already pledged.
 *
 * DATA CONTRACT
 *   GET  /v1/loans/:loan_id                  loan, gold, renewal_count
 *   POST /v1/loan/quote                      re-price at today's rate
 *   POST /v1/renewal/addRenewal              creates the successor loan
 */

import React, { useState, useEffect, useCallback } from "react";
import { useLocation, useNavigate } from "react-router-dom";

import Api from "../api/api";
import { toast } from "../utils/toast";
import { useSubmitGuard } from "../utils/useSubmitGuard";
import { log } from "../utils/logger";

import {
  Page, Panel, Split, Money, Stat, Button, Actions, Grid,
  Field, Input, MoneyInput, Select, Segmented, Table, Note, Loading, Empty,
} from "../Components/ui";
import AssayStrip from "../Components/ui/AssayStrip";

import MenuBar from "../Components/MenuBar";
import Header from "../Components/Header";

const MAX_RENEWALS = Number(import.meta.env.VITE_RENEWAL_MAX_COUNT) || 3;

/* ---------------------------------------------------------------------------
   Settlement — what is owed and where it goes
   --------------------------------------------------------------------------- */
function Settlement({ dues, payingNow, newPrincipal }) {
  const carried = Math.max(0, Number(dues.total || 0) - Number(payingNow || 0));

  return (
    <Panel title="Settlement" flush>
      <Table
        caption="How the outstanding amount is settled on renewal"
        rowKey={(r) => r.key}
        columns={[
          { key: "label", header: "" },
          {
            key: "amount",
            header: "Amount",
            align: "right",
            render: (r) => <Money value={r.amount} tone={r.tone} symbol={false} />,
          },
        ]}
        rows={[
          { key: "principal", label: "Principal outstanding", amount: dues.principal_outstanding },
          { key: "interest",  label: "Interest accrued",      amount: dues.due_amount },
          ...(Number(dues.od_amount) > 0
            ? [{ key: "od", label: "Overdue charge", amount: dues.od_amount, tone: "debit" }]
            : []),
          { key: "paid",    label: "Paid at renewal",          amount: -Number(payingNow || 0), tone: "credit" },
          { key: "carried", label: "Carried into the new loan", amount: carried },
        ]}
      />
      <div className="pay-total">
        <span>New loan principal</span>
        <Money value={newPrincipal} size="lg" />
      </div>
    </Panel>
  );
}

/* ---------------------------------------------------------------------------
   Page
   --------------------------------------------------------------------------- */
export default function LoanRenewal() {
  const location = useLocation();
  const navigate = useNavigate();
  const loanId = location.state?.loan_id;

  const { guard, isSubmitting } = useSubmitGuard();

  const [loan, setLoan] = useState(null);
  const [dues, setDues] = useState(null);
  const [quote, setQuote] = useState(null);
  const [loading, setLoading] = useState(true);
  const [quoting, setQuoting] = useState(false);

  const [tenure, setTenure] = useState(3);
  const [period, setPeriod] = useState("M");
  const [paymentType, setPaymentType] = useState("BPM");
  const [payingNow, setPayingNow] = useState("");
  const [renewalFee, setRenewalFee] = useState("");
  const [errors, setErrors] = useState({});

  /* ── Load ──────────────────────────────────────────────────────────────── */
  const load = useCallback(async () => {
    if (!loanId) return;
    setLoading(true);
    try {
      const [loanRes, duesRes] = await Promise.all([
        Api.get(`/loans/${loanId}`),
        Api.get(`/payment/dues/${loanId}`),
      ]);
      const l = loanRes.data?.data ?? null;
      const d = duesRes.data?.data ?? null;
      setLoan(l);
      setDues(d);
      // Default to settling interest and overdue, rolling principal forward.
      if (d) {
        setPayingNow((Number(d.due_amount || 0) + Number(d.od_amount || 0)).toFixed(2));
      }
    } catch (err) {
      toast.fromError(err, "Could not load this loan");
    } finally {
      setLoading(false);
    }
  }, [loanId]);

  useEffect(() => { load(); }, [load]);

  /* ── Re-price on the server whenever the terms change ──────────────────── */
  const newPrincipal =
    Math.max(0, Number(dues?.total || 0) - Number(String(payingNow).replace(/,/g, "") || 0)) +
    Number(String(renewalFee).replace(/,/g, "") || 0);

  useEffect(() => {
    if (!loan || newPrincipal <= 0 || !(tenure > 0)) { setQuote(null); return; }

    let cancelled = false;
    setQuoting(true);
    const timer = setTimeout(async () => {
      try {
        const { data } = await Api.post("/loan/quote", {
          gold_items: loan.gold_items || [],
          loan_amount: newPrincipal,
          loan_tenure: Number(tenure),
          interest_calculation_period: period,
          payment_type: paymentType,
        });
        if (!cancelled) setQuote(data?.data ?? null);
      } catch (err) {
        if (!cancelled) {
          setQuote(null);
          log.debug("renewal quote failed", err?.message);
        }
      } finally {
        if (!cancelled) setQuoting(false);
      }
    }, 400);

    return () => { cancelled = true; clearTimeout(timer); };
  }, [loan, newPrincipal, tenure, period, paymentType]);

  /* ── Submit ────────────────────────────────────────────────────────────── */
  const submit = guard(async (e) => {
    e.preventDefault();

    const next = {};
    if (!(Number(tenure) > 0)) next.tenure = "Enter the new tenure.";
    if (newPrincipal <= 0) next.payingNow = "The new loan must have a principal.";
    if (quote && !quote.is_valid) {
      next.form = quote.violations?.[0]?.message || "The new terms are not permitted.";
    }
    setErrors(next);
    if (Object.keys(next).length) return;

    try {
      const { data } = await Api.post("/renewal/addRenewal", {
        old_loan_id: loanId,
        renewal_date: new Date().toISOString().slice(0, 10),
        renewed_amount: newPrincipal,
        renewal_tenure: Number(tenure),
        interest_calculation_period: period,
        payment_type: paymentType,
        renewal_fee: Number(String(renewalFee).replace(/,/g, "") || 0),
        paid_at_renewal: Number(String(payingNow).replace(/,/g, "") || 0),
      });

      toast.success("Loan renewed");
      const newId = data?.data?.new_loan_id;
      navigate("/GoldLoanDetails", { state: newId ? { loan_id: newId } : undefined });
    } catch (err) {
      log.sensitive("renewal failed", { loanId, newPrincipal });
      toast.fromError(err, "Could not renew this loan");
    }
  });

  /* ── Render ────────────────────────────────────────────────────────────── */
  if (!loanId) {
    return (
      <Shell>
        <Page title="Renew a loan">
          <Empty action={<Button onClick={() => navigate("/GoldLoanDetails")}>Find a loan</Button>}>
            Choose a loan from the loan list to renew it.
          </Empty>
        </Page>
      </Shell>
    );
  }

  if (loading) {
    return <Shell><Page title="Renew a loan"><Loading rows={6} /></Page></Shell>;
  }

  if (!loan || !dues) {
    return (
      <Shell>
        <Page title="Renew a loan">
          <Note tone="debit" title="This loan could not be loaded.">
            Return to the loan list and try again.
          </Note>
        </Page>
      </Shell>
    );
  }

  const renewalCount = Number(loan.renewal_count || 0);
  const exhausted = renewalCount >= MAX_RENEWALS;

  // The gold is revalued at today's rate. If it has fallen, the advance the
  // borrower wants to carry may no longer sit inside the band.
  const rateMoved =
    quote && Number(quote.gold_rate) !== Number(loan.gold_rate);
  const rateFell = rateMoved && Number(quote.gold_rate) < Number(loan.gold_rate);

  return (
    <Shell>
      <Page
        title="Renew a loan"
        subtitle={`Loan ${loan.packet_number_code || loan.business_loan_id} · renewal ${renewalCount + 1} of ${MAX_RENEWALS}`}
        actions={<Button variant="ghost" onClick={() => navigate(-1)}>Back</Button>}
      >
        {exhausted && (
          <Note tone="debit" title="This loan has reached its renewal limit.">
            It has already been renewed {renewalCount} times, the maximum
            permitted. The loan must be repaid or closed.
          </Note>
        )}

        <Split
          sidebar={
            exhausted ? null : (
              <Panel title="New terms">
                <form onSubmit={submit} noValidate>
                  <Field label="Paid at renewal" hint="Interest and overdue are settled by default.">
                    {(a11y) => (
                      <MoneyInput
                        {...a11y}
                        value={payingNow}
                        onChange={(e) => setPayingNow(e.target.value)}
                      />
                    )}
                  </Field>

                  <Field label="Renewal fee">
                    {(a11y) => (
                      <MoneyInput
                        {...a11y}
                        value={renewalFee}
                        placeholder="0.00"
                        onChange={(e) => setRenewalFee(e.target.value)}
                      />
                    )}
                  </Field>

                  <Field label="New tenure" error={errors.tenure} required>
                    {(a11y) => (
                      <div className="ren-tenure">
                        <Input
                          {...a11y}
                          type="number"
                          min="1"
                          className="num"
                          value={tenure}
                          onChange={(e) => setTenure(e.target.value)}
                        />
                        <Select
                          aria-label="Tenure unit"
                          value={period}
                          onChange={(e) => setPeriod(e.target.value)}
                          options={[
                            { value: "D", label: "Days" },
                            { value: "M", label: "Months" },
                            { value: "Y", label: "Years" },
                          ]}
                        />
                      </div>
                    )}
                  </Field>

                  <Field label="Repayment">
                    <Segmented
                      name="payment_type"
                      label="Repayment type"
                      value={paymentType}
                      onChange={setPaymentType}
                      options={[
                        { value: "E", label: "EMI" },
                        { value: "BP", label: "Bullet" },
                        { value: "BPM", label: "Bullet + int." },
                      ]}
                    />
                  </Field>

                  {quote && (
                    <div className="ren-quote">
                      <Stat label="Interest rate">{quote.interest_rate}% p.a.</Stat>
                      <Stat label="Monthly due"><Money value={quote.monthly_due} /></Stat>
                      <Stat label="Total payable"><Money value={quote.total_payable} /></Stat>
                    </div>
                  )}

                  {errors.form && <Note tone="debit">{errors.form}</Note>}

                  <Button
                    type="submit"
                    variant="primary"
                    block
                    busy={isSubmitting}
                    busyLabel="Renewing"
                    disabled={quoting || (quote && !quote.is_valid)}
                  >
                    Renew loan
                  </Button>

                  <p className="ui-hint pay-guard-note">
                    Closes this loan and opens a new one against the same gold.
                  </p>
                </form>
              </Panel>
            )
          }
        >
          <AssayStrip
            grossWeight={loan.gross_weight}
            stoneWeight={Number(loan.stone_weight || 0) + Number(loan.slack || 0)}
            netWeight={loan.net_weight}
            purityKarat={loan.purity}
            ratePerGram={quote?.gold_rate ?? loan.gold_rate}
            appraisedValue={quote?.appraised_value ?? loan.appraised_value}
            loanAmount={newPrincipal}
            appliedLtv={quote?.eligibility?.applied_ltv_percent}
            cappedBy={quote?.eligibility?.capped_by}
            maxLoanAmount={quote?.eligibility?.max_loan_amount}
          />

          <div className="stack" style={{ marginTop: "var(--s4)" }}>
            {rateMoved && (
              <Note tone={rateFell ? "warn" : "neutral"} title="The gold has been revalued.">
                Appraised at {inr(loan.gold_rate)}/g when the loan was raised;
                today it is {inr(quote.gold_rate)}/g.
                {rateFell
                  ? " The advance carried forward may no longer sit inside the permitted band — check the bar above."
                  : " The advance has more headroom than before."}
              </Note>
            )}

            {quote && !quote.is_valid && (
              <Note tone="debit" title="These terms are not permitted.">
                {quote.violations?.[0]?.message}
              </Note>
            )}

            <Settlement dues={dues} payingNow={payingNow} newPrincipal={newPrincipal} />

            <Panel title="Loan being renewed">
              <Grid cols={3}>
                <Stat label="Borrower">{loan.customer_name || "—"}</Stat>
                <Stat label="Original advance"><Money value={loan.loan_amount} /></Stat>
                <Stat label="Raised">{formatDate(loan.loan_date)}</Stat>
                <Stat label="Matured">{formatDate(loan.next_due_date)}</Stat>
                <Stat label="Rate">{loan.interest_rate}% p.a.</Stat>
                <Stat label="Renewals so far">{renewalCount} of {MAX_RENEWALS}</Stat>
              </Grid>
            </Panel>
          </div>
        </Split>
      </Page>
    </Shell>
  );
}

/* --------------------------------------------------------------------------- */

const Shell = ({ children }) => (
  <>
    <Header />
    <div className="app-body">
      <MenuBar />
      {children}
    </div>
  </>
);

const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;

const formatDate = (d) => {
  if (!d) return "—";
  const date = new Date(d);
  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
};

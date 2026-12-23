/**
 * ============================================================================
 * LOAN RENEWAL
 * ============================================================================
 *
 * Rebuild of the 1,260-line renewal form.
 *
 * WHAT WAS ACTUALLY WRONG
 *
 *   Every field was empty. Full name, Aadhaar, appraised value, number of gold
 *   items, bank gold price — all blank or zero, on a renewal of a loan the
 *   system already holds every one of those facts about.
 *
 *   A clerk was being asked to retype the customer's Aadhaar number in front
 *   of them, and to key in an appraised value that the loan record already
 *   carries. Every one of those keystrokes is a chance to enter a figure that
 *   disagrees with the original loan.
 *
 *   The form also never showed what the renewal DOES. A renewal settles the
 *   accrued interest, closes the old term, and rolls the principal onto a new
 *   one. None of that was visible: no interest owed, no old terms, no
 *   comparison, no total to collect.
 *
 * THE SHAPE: OLD → NEW
 *
 *   The left column is the loan as it stands, read-only, drawn from the
 *   server. The right column is the new term being created — and only the
 *   things that genuinely change are editable: tenure, rate, and whether the
 *   gold is being re-appraised.
 *
 *   Underneath, the one number that matters: what the customer hands over
 *   today to make the renewal happen.
 *
 *   Deliberately unlike the other six screens. This is a decision between two
 *   states, so it is laid out as a comparison.
 *
 * NO NEW ENDPOINT
 *
 *   /v1/loans/:id/dues already returns the principal outstanding, the interest
 *   genuinely owed (accrued less collected), the gold and the maturity state.
 *   That is exactly what a renewal needs, so it is reused rather than
 *   duplicated — two endpoints computing the same money is how they end up
 *   disagreeing.
 *
 * SCOPED
 *   Everything under `.rn` in Styles/renewal.css.
 */

import React, { useState, useEffect, useCallback, useContext } from "react";
import { useNavigate, useLocation } from "react-router-dom";

import Api from "../api/api";
import UserContext from "../Context/UserContext";
import { toast } from "../utils/toast";
import { useSubmitGuard } from "../utils/useSubmitGuard";

import MenuBar from "../Components/MenuBar";
import Header from "../Components/Header";
import "../Styles/renewal.css";

/* ------------------------------------------------------------------------- */

const inr = (n) =>
  `₹${Number(n || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const inr0 = (n) =>
  `₹${Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;

const fmtDate = (d) => {
  if (!d) return "—";
  const x = new Date(d);
  return Number.isNaN(x.getTime()) || x.getFullYear() < 1990
    ? "—"
    : x.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
};

const today = () => new Date().toISOString().slice(0, 10);
const num = (v) => Number(String(v).replace(/,/g, "")) || 0;

/**
 * Net weight and value for a newly pledged piece.
 *
 * Deliberately the same arithmetic as Logics/LoanPricing.appraiseGoldItems:
 *
 *     net   = (gross − stone − slack) × (1 − deduction%)
 *     value = net × the branch rate
 *
 * A second formula for the same thing is how the counter and the ledger end
 * up disagreeing about what a piece is worth.
 */
const appraisePiece = (g, rate) => {
  const gross = Number(g.gross) || 0;
  const stone = Number(g.stone) || 0;
  const slack = Number(g.slack) || 0;
  const ded = Number(g.deduction) || 0;
  const net = Math.max(0, (gross - stone - slack) * (1 - ded / 100));
  // #67 — value by purity for ANY karat (rate is quoted against a 22K basis),
  // matching the backend's appraiseGold (k / basis). The old code only handled
  // exactly 24K and silently gave an 18K item the full 22K rate. Karat is
  // clamped to [0,24]. This is a PREVIEW only — the server re-appraises and is
  // authoritative.
  const karat = Math.min(24, Math.max(0, Number(g.purity) || 0));
  const r = karat > 0 ? (rate * karat) / 22 : rate;
  return { net: Math.round(net * 1000) / 1000, value: Math.round(net * r * 100) / 100, rate: Math.round(r * 100) / 100 };
};

/** RBI tiered ceiling for a loan of this size. */
const ceilingFor = (amount) => (amount <= 250000 ? 85 : amount <= 500000 ? 80 : 75);

/* ---------------------------------------------------------------------------
   Page
   --------------------------------------------------------------------------- */
export default function LoanRenewal() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useContext(UserContext) || {};
  const { guard, isSubmitting } = useSubmitGuard();

  const loanId = location.state?.loan_id;

  const [menuVisible, setMenuVisible] = useState(true);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  // Only what genuinely changes on a renewal.
  const [tenure, setTenure] = useState(90);
  const [rate, setRate] = useState(0);
  const [fee, setFee] = useState(0);
  const [reappraise, setReappraise] = useState(false);
  const [newAppraisal, setNewAppraisal] = useState("");
  const [renewalDate, setRenewalDate] = useState(today());
  const [error, setError] = useState("");

  /* ── What a renewal can actually change ──────────────────────────────────
     A renewal is not just "same loan, later date". At the counter a customer
     commonly wants to pay some principal down, borrow a little more against
     the same gold, take a piece of jewellery back, add another piece, or move
     onto a different scheme. The old form supported none of it, so every one
     of those became "close this loan and raise a new one" — which loses the
     loan's history and its packet number. */
  const [schemeName, setSchemeName] = useState("");
  const [partPayment, setPartPayment] = useState("");   // principal paid down
  const [topUp, setTopUp] = useState("");               // extra advanced
  const [released, setReleased] = useState([]);         // gold_ids going back
  const [addedItems, setAddedItems] = useState([]);     // new pieces pledged
  const [receipt, setReceipt] = useState(null);         // customer copy after success

  const load = useCallback(async () => {
    if (!loanId) { setLoading(false); return; }
    setLoading(true);
    try {
      const { data: r } = await Api.get(`/loans/${loanId}/dues`);
      setData(r?.data ?? null);
      if (r?.data?.loan) {
        // Prefill from the existing loan. A renewal carries the old terms
        // forward unless someone deliberately changes them.
        setRate(Number(r.data.loan.interest_rate) || 0);
        setTenure(Number(r.data.loan.loan_tenure) || 90);
        setSchemeName(r.data.loan.scheme_name || "");
      }
    } catch (err) {
      toast.fromError(err, "Could not load this loan");
    } finally {
      setLoading(false);
    }
  }, [loanId]);

  useEffect(() => { load(); }, [load]);

  const shell = (children) => (
    <div className="LoanDetailsPage" style={{ display: "flex", minHeight: "100vh" }}>
      <MenuBar isVisible={menuVisible} username={user?.username || "User"} />
      <div className="Loan-Content rn-shell">
        <Header onMenuToggle={() => setMenuVisible((v) => !v)} pageName="Renew loan" />
        <div className="rn">{children}</div>
      </div>
    </div>
  );

  if (!loanId) {
    return shell(
      <div className="rn-empty">
        <h2>No loan chosen</h2>
        <p>Open a loan from the register and choose Renew.</p>
        <button className="rn-btn" onClick={() => navigate("/GoldLoanDetails")}>
          Loan register
        </button>
      </div>,
    );
  }

  if (loading) {
    return shell(<div className="rn-skel-page">
      {Array.from({ length: 2 }).map((_, i) => <div key={i} className="rn-skel" />)}
    </div>);
  }

  if (!data) {
    return shell(
      <div className="rn-empty">
        <h2>This loan could not be loaded</h2>
        <button className="rn-btn" onClick={() => navigate("/GoldLoanDetails")}>Back</button>
      </div>,
    );
  }

  const { loan, dues } = data;

  /* ── The arithmetic of a renewal ────────────────────────────────────────
     The customer settles what has accrued, pays a renewal fee, and the
     principal rolls onto a new term. Showing the parts means a clerk can
     explain the total instead of reciting it. */
  const items = data.items || [];
  const kept = items.filter((g) => !released.includes(g.gold_id));

  /* Collateral after the swap: what stays, plus anything newly pledged.
     A released piece takes its value out of the security, which is exactly
     why the LTV must be rechecked before the renewal is allowed. */
  const keptValue = kept.reduce((s2, g) => s2 + g.appraised_value, 0);
  const branchRate = Number(loan.gold_rate) || 0;
  const addedPriced = addedItems.map((g) => ({ ...g, ...appraisePiece(g, branchRate) }));
  const addedValue = addedPriced.reduce((s2, g) => s2 + g.value, 0);
  const baseAppraised = keptValue + addedValue;

  const appraised = reappraise && num(newAppraisal) > 0
    ? num(newAppraisal)
    : baseAppraised || Number(loan.appraised_value || 0);

  // Principal on the new term: what is outstanding, less anything paid down,
  // plus any top-up taken today.
  const principal = Math.max(
    0,
    Math.round((dues.principal_outstanding - num(partPayment) + num(topUp)) * 100) / 100,
  );

  // Money moves both ways: charges and fee and part-payment come IN, a top-up
  // goes OUT. The net is what actually changes hands.
  const collect = Math.round((dues.charges + num(fee) + num(partPayment)) * 100) / 100;
  const payOut = num(topUp);
  const net = Math.round((collect - payOut) * 100) / 100;

  const ltv = appraised > 0 ? (principal / appraised) * 100 : 0;
  const ceiling = ceilingFor(principal);
  const overCeiling = ltv > ceiling + 0.01;
  const noCollateral = kept.length === 0 && addedItems.length === 0;

  const activeScheme = (data.schemes || []).find((sc) => sc.name === schemeName) || null;
  const activeTier = activeScheme?.tiers?.find(
    (t) => Number(tenure) >= t.duration_min && Number(tenure) <= t.duration_max,
  ) || null;

  const newDueDate = (() => {
    const d = new Date(renewalDate);
    d.setDate(d.getDate() + Math.max(1, Number(tenure) || 0));
    return d.toISOString().slice(0, 10);
  })();

  const submit = guard(async (e) => {
    e.preventDefault();
    setError("");

    if (!tenure || Number(tenure) < 1) { setError("Enter the new tenure in days."); return; }
    if (!rate || Number(rate) <= 0) { setError("Enter the interest rate for the new term."); return; }
    if (reappraise && num(newAppraisal) <= 0) {
      setError("Enter the new appraised value, or turn off re-appraisal."); return;
    }
    if (noCollateral) {
      setError("Every piece has been released. A loan cannot continue with no gold securing it.");
      return;
    }
    if (num(partPayment) > dues.principal_outstanding + 0.01) {
      setError(`Part payment cannot exceed the ${inr(dues.principal_outstanding)} outstanding.`);
      return;
    }
    if (overCeiling) {
      setError(
        `The principal is ${ltv.toFixed(1)}% of the appraised value, above the ` +
        `${ceiling}% ceiling. Collect part of the principal first, or re-appraise the gold.`,
      );
      return;
    }

    try {
      await Api.post("/renewal/addRenewal", {
        loan_id: loanId,
        // tenant_id, branch_id and user_id come from the verified session —
        // the server overwrites anything sent, as it does for payments.
        renewal_date: renewalDate,
        previous_date: loan.next_due_date || loan.loan_date,
        // ⚠️ addRenewalValidation requires renewal_principal and
        //    renewal_interest by those exact names — renewed_amount and
        //    renewal_interest_rate are NOT the same fields, and sending only
        //    those produced "Missing required fields".
        //    tenant_id, branch_id, user_id and created_by are filled by the
        //    controller from the session and must not be sent from here.
        renewal_principal: principal,
        renewal_interest: Number(rate),
        renewed_amount: principal,
        previous_amount: dues.principal_outstanding,
        renewal_tenure: Number(tenure),
        renewal_interest_rate: Number(rate),
        renewal_fee: num(fee),
        balance_amount: principal,
        status: "A",

        // What the renewal changed, so it can be reconstructed later.
        scheme_name: schemeName || undefined,
        part_payment: num(partPayment) || undefined,
        top_up: num(topUp) || undefined,
        released_gold_ids: released.length ? released : undefined,
        added_gold: addedItems.length ? addedItems : undefined,
        new_appraised_value: reappraise ? num(newAppraisal) : appraised,
      });
      toast.success("Loan renewed");

      /* ── The customer copy ─────────────────────────────────────────────
         A renewal changes the terms of a secured loan and can change which
         gold is held. The customer must leave holding a document saying so —
         it is their evidence of the new due date, the new rate, what they
         paid, and above all which pieces the branch still has.

         Navigating straight back to the register left them with nothing. */
      setReceipt({
        packet: loan.packet_number_code || `GL-${loan.business_loan_id}`,
        customer: loan.customer_name,
        phone: loan.phone_number,
        on: renewalDate,
        previous: {
          principal: dues.principal_outstanding,
          rate: loan.interest_rate,
          due: loan.next_due_date,
        },
        next: { principal, rate: Number(rate), tenure: Number(tenure), due: newDueDate,
                scheme: schemeName || "unchanged" },
        money: {
          interest: dues.interest_accrued, overdue: dues.overdue_charge,
          fee: num(fee), part: num(partPayment), top: num(topUp), net,
        },
        held: kept.map((g) => ({
          name: g.gold_name || g.gold_type, weight: g.weight, purity: g.purity,
        })).concat(addedPriced.map((g) => ({
          name: g.name || g.type, weight: g.net, purity: g.purity, isNew: true,
        }))),
        releasedItems: items
          .filter((g) => released.includes(g.gold_id))
          .map((g) => ({ name: g.gold_name || g.gold_type, weight: g.weight, purity: g.purity })),
      });
    } catch (err) {
      toast.fromError(err, "Could not renew this loan");
    }
  });

  /* ── Customer copy ────────────────────────────────────────────────────── */
  if (receipt) {
    return shell(
      <div className="rn-copy-wrap">
        <div className="rn-copy" id="rn-print">
          <header>
            <div>
              <b>Renewal advice</b>
              <span>{receipt.packet}</span>
            </div>
            <span className="rn-copy-date">{fmtDate(receipt.on)}</span>
          </header>

          <p className="rn-copy-who">
            <b>{receipt.customer}</b>
            {receipt.phone && <em>{receipt.phone}</em>}
          </p>

          <div className="rn-copy-cols">
            <div>
              <span className="rn-eyebrow">Previous term</span>
              <dl>
                <div><dt>Principal</dt><dd>{inr(receipt.previous.principal)}</dd></div>
                <div><dt>Rate</dt><dd>{receipt.previous.rate}% p.a.</dd></div>
                <div><dt>Was due</dt><dd>{fmtDate(receipt.previous.due)}</dd></div>
              </dl>
            </div>
            <div>
              <span className="rn-eyebrow">New term</span>
              <dl>
                <div><dt>Principal</dt><dd><b>{inr(receipt.next.principal)}</b></dd></div>
                <div><dt>Rate</dt><dd>{receipt.next.rate}% p.a.</dd></div>
                <div><dt>Tenure</dt><dd>{receipt.next.tenure} days</dd></div>
                <div><dt>Now due</dt><dd><b>{fmtDate(receipt.next.due)}</b></dd></div>
                <div><dt>Scheme</dt><dd>{receipt.next.scheme}</dd></div>
              </dl>
            </div>
          </div>

          <div className="rn-copy-money">
            <span className="rn-eyebrow">
              {receipt.money.net >= 0 ? "Received today" : "Paid out today"}
            </span>
            <strong>{inr(Math.abs(receipt.money.net))}</strong>
            <ul>
              {receipt.money.interest > 0 && <li><span>Interest</span><b>{inr(receipt.money.interest)}</b></li>}
              {receipt.money.overdue > 0 && <li><span>Overdue charge</span><b>{inr(receipt.money.overdue)}</b></li>}
              {receipt.money.fee > 0 && <li><span>Renewal fee</span><b>{inr(receipt.money.fee)}</b></li>}
              {receipt.money.part > 0 && <li><span>Principal paid down</span><b>{inr(receipt.money.part)}</b></li>}
              {receipt.money.top > 0 && <li><span>Additional advance</span><b>− {inr(receipt.money.top)}</b></li>}
            </ul>
          </div>

          {/* The most important part of the document. */}
          <div className="rn-copy-gold">
            <span className="rn-eyebrow">Gold held by the branch</span>
            <ul>
              {receipt.held.map((g, i) => (
                <li key={i}>
                  <span>{g.name}{g.isNew && <em> newly pledged</em>}</span>
                  <b>{Number(g.weight).toFixed(3)} g · {g.purity}K</b>
                </li>
              ))}
            </ul>

            {receipt.releasedItems.length > 0 && (
              <>
                <span className="rn-eyebrow" style={{ marginTop: 14 }}>
                  Returned to the customer today
                </span>
                <ul className="is-returned">
                  {receipt.releasedItems.map((g, i) => (
                    <li key={i}>
                      <span>{g.name}</span>
                      <b>{Number(g.weight).toFixed(3)} g · {g.purity}K</b>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>

          <div className="rn-copy-sign">
            <span>Customer signature</span>
            <span>For the branch</span>
          </div>

          <p className="rn-copy-foot">
            Please keep this advice. The gold listed above will be released only
            against it and proof of identity.
          </p>
        </div>

        <div className="rn-copy-acts">
          <button className="rn-btn" onClick={() => navigate("/GoldLoanDetails")}>
            Done
          </button>
          <button className="rn-submit" style={{ width: "auto", padding: "0 26px" }}
                  onClick={() => window.print()}>
            Print customer copy
          </button>
        </div>
      </div>,
    );
  }

  return shell(
    <div className="rn-wrap">

      <header className="rn-head">
        <button className="rn-back" onClick={() => navigate(-1)}>← Back</button>
        <div>
          <h1>Renew {loan.packet_number_code || `GL-${loan.business_loan_id}`}</h1>
          <p>
            {loan.customer_name}
            {loan.phone_number && <> · {loan.phone_number}</>}
          </p>
        </div>
      </header>

      {loan.matured && (
        <p className="rn-note is-warn">
          <strong>
            This loan matured on {fmtDate(loan.matures_on)} — {loan.days_past_maturity} days ago.
          </strong>
          Renewing it opens a fresh term from today. The accrued interest and any
          overdue charge must be settled as part of the renewal.
        </p>
      )}

      {/* ═══ OLD → NEW ═══════════════════════════════════════════════════ */}
      <div className="rn-compare">

        {/* ── As it stands ──────────────────────────────────────────────── */}
        <section className="rn-col is-old">
          <header>
            <span className="rn-eyebrow">Ends today</span>
            <h2>The loan as it stands</h2>
          </header>
          <dl>
            <div><dt>Sanctioned</dt><dd>{inr0(loan.loan_amount)}</dd></div>
            <div><dt>Principal outstanding</dt><dd className="is-key">{inr0(principal)}</dd></div>
            <div><dt>Rate</dt><dd>{loan.interest_rate}% p.a.</dd></div>
            <div><dt>Term</dt><dd>{loan.loan_tenure} {loan.tenure_unit}</dd></div>
            <div><dt>Raised</dt><dd>{fmtDate(loan.loan_date)}</dd></div>
            <div><dt>Was due</dt><dd>{fmtDate(loan.next_due_date)}</dd></div>
          </dl>
          {/* Everything here is read from the loan. Nothing to retype. */}
          <div className="rn-gold">
            <span className="rn-eyebrow">Pledged gold</span>
            {items.length === 0 ? (
              <p className="rn-gold-none">No gold recorded against this loan.</p>
            ) : (
              <ul>
                {items.map((g) => {
                  const out = released.includes(g.gold_id);
                  return (
                    <li key={g.gold_id} className={out ? "is-out" : ""}>
                      <span>
                        <b>{g.gold_name || g.gold_type || "Item"}</b>
                        <em>{g.weight.toFixed(2)}g · {g.purity}K</em>
                      </span>
                      <b className="rn-gold-v">{inr0(g.appraised_value)}</b>
                      <button
                        type="button"
                        className={`rn-rel ${out ? "is-on" : ""}`}
                        onClick={() =>
                          setReleased((r) =>
                            out ? r.filter((x) => x !== g.gold_id) : [...r, g.gold_id],
                          )
                        }
                      >
                        {out ? "Keep" : "Release"}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <p className="rn-src">Read from the existing loan — nothing to re-enter.</p>
        </section>

        <span className="rn-arrow" aria-hidden="true">→</span>

        {/* ── The new term ──────────────────────────────────────────────── */}
        <section className="rn-col is-new">
          <header>
            <span className="rn-eyebrow">Starts today</span>
            <h2>The new term</h2>
          </header>

          <form onSubmit={submit} noValidate>
            <div className="rn-grid">
              <div className="rn-field">
                <label htmlFor="rn-tenure">Tenure (days)</label>
                <input
                  id="rn-tenure" className="rn-input" type="number" min="1"
                  value={tenure} onChange={(e) => setTenure(e.target.value)}
                />
              </div>
              <div className="rn-field">
                <label htmlFor="rn-rate">Rate (% p.a.)</label>
                <input
                  id="rn-rate" className="rn-input" type="number" step="0.01" min="0"
                  value={rate} onChange={(e) => setRate(e.target.value)}
                />
              </div>
              <div className="rn-field">
                <label htmlFor="rn-date">Renewed on</label>
                <input
                  id="rn-date" className="rn-input" type="date" max={today()}
                  value={renewalDate} onChange={(e) => setRenewalDate(e.target.value)}
                />
              </div>
              <div className="rn-field">
                <label htmlFor="rn-fee">Renewal fee</label>
                <input
                  id="rn-fee" className="rn-input" type="text" inputMode="decimal"
                  value={fee} onChange={(e) => setFee(e.target.value)} placeholder="0"
                />
              </div>
            </div>

            {(data.schemes || []).length > 0 && (
              <div className="rn-field" style={{ marginBottom: 16 }}>
                <label htmlFor="rn-scheme">Scheme</label>
                <select
                  id="rn-scheme" className="rn-input" value={schemeName}
                  onChange={(e) => {
                    const nm = e.target.value;
                    setSchemeName(nm);
                    // Moving scheme carries its rate across, so the clerk does
                    // not have to know what each scheme charges.
                    const sc = (data.schemes || []).find((x) => x.name === nm);
                    const tier = sc?.tiers?.find(
                      (t) => Number(tenure) >= t.duration_min && Number(tenure) <= t.duration_max,
                    );
                    if (tier?.interest_rate) setRate(tier.interest_rate);
                  }}
                >
                  <option value="">Keep the current scheme</option>
                  {(data.schemes || []).map((sc) => (
                    <option key={sc.name} value={sc.name}>{sc.name}</option>
                  ))}
                </select>

                {/* A scheme name on its own tells a clerk nothing. Choosing one
                    changes what the customer pays for a year, so the bands have
                    to be visible at the moment of choosing — and the one that
                    applies to the chosen tenure marked, because that is the
                    only row that will actually be charged. */}
                {activeScheme && (
                  <div className="rn-scheme">
                    <div className="rn-scheme-head">
                      <b>{activeScheme.name}</b>
                      <em>
                        {activeScheme.interest_method === "simple" ? "Simple interest" : "Compound"}
                        {activeScheme.scheme_type && ` · billed by ${activeScheme.scheme_type}`}
                      </em>
                    </div>
                    <table>
                      <thead>
                        <tr><th>From</th><th>To</th><th className="r">Rate</th><th /></tr>
                      </thead>
                      <tbody>
                        {(activeScheme.tiers || []).map((t, i) => {
                          const on =
                            Number(tenure) >= t.duration_min && Number(tenure) <= t.duration_max;
                          return (
                            <tr key={i} className={on ? "is-on" : ""}>
                              <td>{t.duration_min} d</td>
                              <td>{t.duration_max} d</td>
                              <td className="r"><b>{t.interest_rate}%</b></td>
                              <td className="r">
                                {on && <span className="rn-tag">applies</span>}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                    {!activeTier && (
                      <p className="rn-scheme-warn">
                        A {tenure}-day term falls outside every band in this
                        scheme. Choose a tenure inside one, or a different scheme.
                      </p>
                    )}
                    {activeTier && (
                      <p className="rn-scheme-note">
                        At {tenure} days this charges <b>{activeTier.interest_rate}% p.a.</b> —
                        about {inr0(principal * (activeTier.interest_rate / 100) * (Number(tenure) / 365))}
                        {" "}over the full term on {inr0(principal)}.
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Money moving in both directions on the same renewal. */}
            <div className="rn-grid">
              <div className="rn-field">
                <label htmlFor="rn-part">Principal paid down</label>
                <input
                  id="rn-part" className="rn-input" type="text" inputMode="decimal"
                  value={partPayment} onChange={(e) => setPartPayment(e.target.value)}
                  placeholder="0"
                />
              </div>
              <div className="rn-field">
                <label htmlFor="rn-top">Additional advance</label>
                <input
                  id="rn-top" className="rn-input" type="text" inputMode="decimal"
                  value={topUp} onChange={(e) => setTopUp(e.target.value)}
                  placeholder="0"
                />
              </div>
            </div>

            {/* Extra gold pledged today */}
            {/* ── Additional gold ────────────────────────────────────────
                A piece taken in at renewal must be recorded exactly as
                thoroughly as one taken at origination: gross, stone, deduction,
                the net that falls out of them, purity, hallmark — and a
                photograph.

                The photograph is the point. It is the branch's evidence of what
                was handed over, and the customer's evidence of what they will
                get back. Recording a name and a number is not enough to settle
                a dispute about a chain six months later. */}
            <div className="rn-add">
              <div className="rn-add-head">
                <span className="rn-eyebrow" style={{ margin: 0 }}>Additional gold</span>
                <button
                  type="button" className="rn-btn is-sm"
                  onClick={() =>
                    setAddedItems((a) => [
                      ...a,
                      { name: "", type: "CHAIN", gross: "", stone: "0", slack: "0",
                        deduction: "3", purity: "22", hallmark: "BIS", photo: null, preview: "" },
                    ])
                  }
                >
                  + Add a piece
                </button>
              </div>

              {addedItems.length === 0 && (
                <p className="rn-add-none">
                  Nothing new pledged. The existing gold secures the renewed loan.
                </p>
              )}

              {addedPriced.map((g, i) => {
                const set = (patch) =>
                  setAddedItems((a) => a.map((x, j) => (j === i ? { ...x, ...patch } : x)));
                return (
                  <div className="rn-piece" key={i}>
                    <div className="rn-piece-head">
                      <b>Piece {i + 1}</b>
                      <button
                        type="button" className="rn-btn is-sm is-danger"
                        onClick={() => setAddedItems((a) => a.filter((_, j) => j !== i))}
                      >
                        Remove
                      </button>
                    </div>

                    <div className="rn-piece-body">
                      {/* Photograph */}
                      <label className="rn-photo">
                        {g.preview ? (
                          <img src={g.preview} alt={`Piece ${i + 1}`} />
                        ) : (
                          <span>
                            <b>+</b>
                            Photo
                          </span>
                        )}
                        <input
                          type="file" accept="image/*" capture="environment"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (!f) return;
                            set({ photo: f, preview: URL.createObjectURL(f) });
                          }}
                        />
                      </label>

                      <div className="rn-piece-fields">
                        <div className="rn-field">
                          <label>Item</label>
                          <input className="rn-input" value={g.name} placeholder="Chain"
                                 onChange={(e) => set({ name: e.target.value })} />
                        </div>
                        <div className="rn-field">
                          <label>Type</label>
                          <select className="rn-input" value={g.type}
                                  onChange={(e) => set({ type: e.target.value })}>
                            {["CHAIN","BANGLE","RING","NECKLACE","EAR_STUD","COIN","BRACELET"]
                              .map((t) => <option key={t} value={t}>{t.replace("_"," ")}</option>)}
                          </select>
                        </div>
                        <div className="rn-field">
                          <label>Gross (g)</label>
                          <input className="rn-input" inputMode="decimal" value={g.gross}
                                 onChange={(e) => set({ gross: e.target.value })} />
                        </div>
                        <div className="rn-field">
                          <label>Stone (g)</label>
                          <input className="rn-input" inputMode="decimal" value={g.stone}
                                 onChange={(e) => set({ stone: e.target.value })} />
                        </div>
                        <div className="rn-field">
                          <label>Deduction %</label>
                          <input className="rn-input" inputMode="decimal" value={g.deduction}
                                 onChange={(e) => set({ deduction: e.target.value })} />
                        </div>
                        <div className="rn-field">
                          <label>Purity</label>
                          <select className="rn-input" value={g.purity}
                                  onChange={(e) => set({ purity: e.target.value })}>
                            <option value="24">24K</option>
                            <option value="22">22K</option>
                            <option value="18">18K</option>
                          </select>
                        </div>
                        <div className="rn-field">
                          <label>Hallmark</label>
                          <input className="rn-input" value={g.hallmark}
                                 onChange={(e) => set({ hallmark: e.target.value })} />
                        </div>
                      </div>
                    </div>

                    {/* Derived, never typed — so it cannot disagree with the
                        weights above it. */}
                    <div className="rn-piece-calc">
                      <span>
                        Net <b>{g.net.toFixed(3)} g</b>
                        <em>
                          ({g.gross || 0} − {g.stone || 0} stone) less {g.deduction || 0}%
                        </em>
                      </span>
                      <span>
                        at <b>{inr0(g.rate)}/g</b>
                        <em>{g.purity}K</em>
                      </span>
                      <span className="rn-piece-val">
                        <b>{inr0(g.value)}</b>
                        <em>appraised</em>
                      </span>
                    </div>

                    {!g.photo && (
                      <p className="rn-piece-warn">
                        No photograph. Take one before the piece goes into the vault.
                      </p>
                    )}
                  </div>
                );
              })}
            </div>

            <label className="rn-check">
              <input
                type="checkbox" checked={reappraise}
                onChange={(e) => setReappraise(e.target.checked)}
              />
              <span>
                <b>Re-appraise the gold</b>
                <em>
                  Only if it has been weighed again today. Otherwise the
                  original appraisal of {inr0(loan.appraised_value || appraised)} carries forward.
                </em>
              </span>
            </label>

            {reappraise && (
              <div className="rn-field">
                <label htmlFor="rn-appr">New appraised value</label>
                <input
                  id="rn-appr" className="rn-input" type="text" inputMode="decimal"
                  value={newAppraisal} onChange={(e) => setNewAppraisal(e.target.value)}
                  placeholder="0"
                />
              </div>
            )}

            <dl className="rn-derived">
              <div><dt>New due date</dt><dd>{fmtDate(newDueDate)}</dd></div>
              <div>
                <dt>Loan to value</dt>
                <dd className={overCeiling ? "is-bad" : ""}>
                  {ltv.toFixed(1)}% <em>of {inr0(appraised)} · ceiling {ceiling}%</em>
                </dd>
              </div>
            </dl>

            {overCeiling && (
              <p className="rn-note is-bad">
                <strong>Above the regulatory ceiling.</strong> The principal is
                {" "}{ltv.toFixed(1)}% of the appraised value against a permitted
                {" "}{ceiling}%. Collect part of the principal first, or have the
                gold re-appraised.
              </p>
            )}

            {error && <p className="rn-note is-bad">{error}</p>}

            {/* ═══ WHAT THE CUSTOMER PAYS TODAY ═══════════════════════ */}
            {noCollateral && (
              <p className="rn-note is-bad">
                <strong>No gold would remain.</strong> Every piece has been marked
                for release. A loan cannot continue unsecured — keep at least one
                piece, or add a new one.
              </p>
            )}

            <div className="rn-total">
              <span className="rn-eyebrow">
                {net >= 0 ? "To collect today" : "To pay out today"}
              </span>
              <strong className={net < 0 ? "is-out" : ""}>{inr(Math.abs(net))}</strong>

              <ul>
                {dues.interest_accrued > 0 && (
                  <li><span>Interest accrued</span><b>{inr(dues.interest_accrued)}</b></li>
                )}
                {dues.overdue_charge > 0 && (
                  <li className="is-late"><span>Overdue charge</span><b>{inr(dues.overdue_charge)}</b></li>
                )}
                {num(fee) > 0 && <li><span>Renewal fee</span><b>{inr(num(fee))}</b></li>}
                {num(partPayment) > 0 && (
                  <li><span>Principal paid down</span><b>{inr(num(partPayment))}</b></li>
                )}
                {num(topUp) > 0 && (
                  <li className="is-out">
                    <span>Additional advance</span><b>− {inr(num(topUp))}</b>
                  </li>
                )}
                {collect === 0 && payOut === 0 && (
                  <li><span>Nothing outstanding</span><b>—</b></li>
                )}
              </ul>

              <p className="rn-carry">
                {inr0(principal)} of principal carries onto the new term
                {num(partPayment) > 0 && ` (was ${inr0(dues.principal_outstanding)})`}.
                {released.length > 0 &&
                  ` ${released.length} piece${released.length > 1 ? "s" : ""} released to the customer.`}
                {addedItems.length > 0 &&
                  ` ${addedItems.length} new piece${addedItems.length > 1 ? "s" : ""} taken in.`}
              </p>
            </div>

            <button type="submit" className="rn-submit" disabled={isSubmitting || overCeiling || noCollateral}>
              {isSubmitting
                ? "Renewing…"
                : net >= 0
                  ? `Renew and collect ${inr0(net)}`
                  : `Renew and pay out ${inr0(Math.abs(net))}`}
            </button>
            <p className="rn-guard">
              The old term closes and a new one opens from {fmtDate(renewalDate)}.
              The gold stays in the vault.
            </p>
          </form>
        </section>
      </div>
    </div>,
  );
}

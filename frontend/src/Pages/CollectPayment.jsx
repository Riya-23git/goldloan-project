/**
 * ============================================================================
 * COLLECT A PAYMENT
 * ============================================================================
 *
 * Reached from the collection sheet's "Collect" button.
 *
 * ⚠️ ROUTE NOTE. This is /Collect, NOT /LoanPayment. /LoanPayment renders the
 *    collection SHEET, so the sheet's Collect button used to navigate back to
 *    itself — a loop that looked like nothing happening.
 *
 * WHAT A CASHIER ACTUALLY DOES HERE
 *   Three choices, in order of how often they are used:
 *
 *     Interest only   settle the charges, principal stands. The common case.
 *     Custom amount   the customer pays what they have.
 *     Full closure    everything, and the gold goes back today.
 *
 *   Picking one fills the amount. The allocation — how much lands on interest,
 *   on the overdue charge, on principal — is shown as it is typed, so the
 *   cashier can say what the money is doing before taking it.
 *
 * ── ON EDITING AND DELETING RECEIPTS ──────────────────────────────────────
 *
 *   Both are here because you asked for them, and they are guarded.
 *
 *   A receipt is a financial record that reconciles against the branch's paper
 *   book. Changing one after the fact means the paper and the system disagree,
 *   and nothing on the screen says so. In accounting the correct instrument is
 *   a REVERSING entry — the original stays visible, the correction is
 *   traceable, and an auditor can follow it.
 *
 *   So: today's receipts can be edited freely, because a same-day correction
 *   is almost always a typo caught immediately. Older ones warn first and say
 *   what they will break. Deletion always confirms with the amount and the
 *   receipt number spelled out, so a misclick cannot silently remove money.
 *
 *   The `payment` table already has after_insert / after_update /
 *   before_delete triggers writing to audit_log, so every change is recorded
 *   at the database regardless of what this screen does.
 *
 * SCOPED
 *   Everything under `.pay` in Styles/collect.css.
 */

import React, { useState, useEffect, useCallback, useContext } from "react";
import { useNavigate, useLocation } from "react-router-dom";

import Api from "../api/api";
import UserContext from "../Context/UserContext";
import { toast } from "../utils/toast";
import { useSubmitGuard } from "../utils/useSubmitGuard";

import MenuBar from "../Components/MenuBar";
import Header from "../Components/Header";
import "../Styles/collect.css";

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

const isToday = (d) => {
  if (!d) return false;
  const x = new Date(d);
  const n = new Date();
  return x.getFullYear() === n.getFullYear() && x.getMonth() === n.getMonth()
      && x.getDate() === n.getDate();
};

const today = () => new Date().toISOString().slice(0, 10);
const num = (v) => Number(String(v).replace(/,/g, "")) || 0;

/* ---------------------------------------------------------------------------
   Where the money goes
   ---------------------------------------------------------------------------
   Charges are settled before principal — the standard order, and the one the
   backend uses. Showing it as the cashier types means they can explain the
   split before taking the cash, rather than after.
   --------------------------------------------------------------------------- */
function allocate(amount, dues) {
  let left = amount;
  const od = Math.min(left, dues.overdue_charge); left -= od;
  const interest = Math.min(left, dues.interest_accrued); left -= interest;
  const principal = Math.min(left, dues.principal_outstanding); left -= principal;
  return { od, interest, principal, excess: Math.round(left * 100) / 100 };
}

/* ---------------------------------------------------------------------------
   Page
   --------------------------------------------------------------------------- */
export default function CollectPayment() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useContext(UserContext) || {};
  const { guard, isSubmitting } = useSubmitGuard();

  const loanId = location.state?.loan_id;
  const isAdmin = ["ADMIN", "MANAGER", "DEV"].includes(String(user?.role || "").toUpperCase());

  const [menuVisible, setMenuVisible] = useState(true);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const [mode, setMode] = useState("interest");
  const [amount, setAmount] = useState("");
  const [payMode, setPayMode] = useState("CASH");
  const [collectionDate, setCollectionDate] = useState(today());
  const [receiptNo, setReceiptNo] = useState("");
  const [error, setError] = useState("");

  const [editing, setEditing] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);

  const load = useCallback(async () => {
    if (!loanId) { setLoading(false); return; }
    setLoading(true);
    try {
      const { data: r } = await Api.get(`/loans/${loanId}/dues`);
      setData(r?.data ?? null);
    } catch (err) {
      toast.fromError(err, "Could not load this loan");
    } finally {
      setLoading(false);
    }
  }, [loanId]);

  useEffect(() => { load(); }, [load]);

  // Picking a mode fills the amount; typing a different figure makes it custom.
  useEffect(() => {
    if (!data) return;
    if (mode === "interest") setAmount(data.dues.interest_only.toFixed(2));
    else if (mode === "full") setAmount(data.dues.full_closure.toFixed(2));
    else if (mode === "minimum") setAmount(data.dues.minimum.toFixed(2));
  }, [mode, data]);

  const submit = guard(async (e) => {
    e.preventDefault();
    setError("");

    const value = num(amount);
    if (value <= 0) { setError("Enter the amount received."); return; }
    if (value > data.dues.full_closure + 0.01) {
      setError(`That is more than the ${inr(data.dues.full_closure)} needed to close this loan.`);
      return;
    }
    if (!collectionDate) { setError("Enter the collection date."); return; }

    const a = allocate(value, data.dues);
    try {
      const { data: r } = await Api.post("/payment/addPayment", {
        loan_id: loanId,
        // tenant_id and branch_id are deliberately NOT sent. The server takes
        // them from the verified session — a client-supplied scope is exactly
        // what TenantGuard exists to prevent.
        total: value,
        due_amount: a.interest,
        od_amount: a.od,
        principle_payamount: a.principal,
        payment_mode: payMode,
        collection_date: collectionDate,
        receipt_date: collectionDate,
        receipt_number: receiptNo || undefined,   // blank = server reserves one
      });
      toast.success(`Recorded ${inr(value)} · receipt ${r?.data?.receipt_number ?? ""}`);
      setReceiptNo(""); setMode("interest");
      load();
    } catch (err) {
      toast.fromError(err, "Could not record the payment");
    }
  });

  const saveEdit = guard(async () => {
    try {
      await Api.put(`/payment/updatePayment/${editing.payment_id}`, {
        total: num(editing.total),
        due_amount: num(editing.due_amount),
        od_amount: num(editing.od_amount),
        principle_payamount: num(editing.principle_payamount),
        payment_mode: editing.payment_mode,
        collection_date: editing.collection_date,
      });
      toast.success("Receipt updated");
      setEditing(null);
      load();
    } catch (err) {
      toast.fromError(err, "Could not update this receipt");
    }
  });

  const doDelete = guard(async () => {
    try {
      await Api.delete(`/payment/deletePayment/${confirmDelete.payment_id}`);
      toast.success("Receipt deleted");
      setConfirmDelete(null);
      load();
    } catch (err) {
      toast.fromError(err, "Could not delete this receipt");
    }
  });

  /* ── Render ────────────────────────────────────────────────────────────── */
  const shell = (children) => (
    <div className="LoanDetailsPage" style={{ display: "flex", minHeight: "100vh" }}>
      <MenuBar isVisible={menuVisible} username={user?.username || "User"} />
      <div className="Loan-Content pay-shell">
        <Header onMenuToggle={() => setMenuVisible((v) => !v)} pageName="Collect payment" />
        <div className="pay">{children}</div>
      </div>
    </div>
  );

  if (!loanId) {
    return shell(
      <div className="pay-empty">
        <h2>No loan chosen</h2>
        <p>Pick one from the collection sheet.</p>
        <button className="pay-btn" onClick={() => navigate("/LoanPayment")}>
          Collection sheet
        </button>
      </div>,
    );
  }

  if (loading) {
    return shell(<div className="pay-skel-page">
      {Array.from({ length: 3 }).map((_, i) => <div key={i} className="pay-skel" />)}
    </div>);
  }

  if (!data) {
    return shell(
      <div className="pay-empty">
        <h2>This loan could not be loaded</h2>
        <button className="pay-btn" onClick={() => navigate("/LoanPayment")}>Back</button>
      </div>,
    );
  }

  const { loan, dues, payments } = data;
  const alloc = allocate(num(amount), dues);
  const settles = num(amount) >= dues.full_closure - 0.01;

  return shell(
    <>
      {/* ═══ WHO AND WHAT ══════════════════════════════════════════════════ */}
      <section className="pay-head">
        <button className="pay-back" onClick={() => navigate("/LoanPayment")}>← Sheet</button>
        <div className="pay-head-who">
          <strong>{loan.customer_name}</strong>
          <em>{loan.packet_number_code || `GL-${loan.business_loan_id}`}
            {loan.phone_number && <> · {loan.phone_number}</>}</em>
        </div>
        {dues.days_past_due > 0 && (
          <span className="pay-late">{dues.days_past_due} days overdue</span>
        )}
      </section>

      <div className="pay-cols">
        {/* ═══ WHAT IS OWED ════════════════════════════════════════════════ */}
        <section className="pay-card pay-owed">
          <header><h2>Owed today</h2></header>
          <table className="pay-owed-t">
            <tbody>
              <tr>
                <th>Principal outstanding</th>
                <td>{inr(dues.principal_outstanding)}</td>
              </tr>
              <tr>
                <th>Interest accrued
                  {/* Measured over the whole life of the loan, less what has
                      already been collected. Measuring "since the last
                      receipt" made this read ₹0.00 the moment any payment was
                      taken, even on a loan 33 days overdue. */}
                  <em>{loan.interest_rate}% · {dues.days_held} days held</em></th>
                <td>
                  {inr(dues.interest_accrued)}
                  {dues.interest_collected > 0 && (
                    <em className="pay-net">
                      {inr(dues.interest_accrued_total)} accrued − {inr(dues.interest_collected)} paid
                    </em>
                  )}
                </td>
              </tr>
              {dues.overdue_charge > 0 && (
                <tr className="is-late">
                  <th>Overdue charge<em>{dues.days_past_due} days late</em></th>
                  <td>
                    {inr(dues.overdue_charge)}
                    {dues.overdue_collected > 0 && (
                      <em className="pay-net">
                        {inr(dues.overdue_accrued_total)} charged − {inr(dues.overdue_collected)} paid
                      </em>
                    )}
                  </td>
                </tr>
              )}
            </tbody>
            <tfoot>
              <tr><th>To close this loan</th><td>{inr(dues.full_closure)}</td></tr>
            </tfoot>
          </table>
        </section>

        {/* ═══ TAKE THE MONEY ══════════════════════════════════════════════ */}
        <section className="pay-card pay-take">
          <header><h2>Record a payment</h2></header>
          {loan.matured && (
            <p className="pay-note is-warn">
              <strong>
                This loan matured on {fmtDate(loan.matures_on)} —{" "}
                {loan.days_past_maturity} days ago.
              </strong>
              Its term has ended, so paying interest no longer extends it. Settle
              it in full and release the gold, or renew it onto a new term.
            </p>
          )}

          {dues.nothing_due_now && !dues.settled && (
            <p className="pay-note is-ok">
              <strong>Nothing is owed today.</strong> Interest and charges are
              settled up to date. The principal of {inr(dues.principal_outstanding)}{" "}
              remains outstanding — take it only if the customer is closing the loan.
            </p>
          )}

          <form onSubmit={submit} noValidate>

            <div className="pay-modes" role="radiogroup" aria-label="How much">
              {[
                { k: "interest", t: "Interest only", s: inr0(dues.interest_only),
                  n: dues.nothing_due_now
                    ? "Nothing outstanding to settle"
                    : "Charges settled, principal stands",
                  off: dues.nothing_due_now },
                { k: "full", t: "Full closure", s: inr0(dues.full_closure),
                  n: "Everything — the gold goes back" },
                { k: "custom", t: "Custom amount", s: "—",
                  n: "Whatever the customer has" },
              ].map((m) => (
                <button
                  key={m.k} type="button"
                  className={`pay-mode ${mode === m.k ? "is-on" : ""}`}
                  aria-pressed={mode === m.k}
                  disabled={m.off}
                  onClick={() => { setMode(m.k); if (m.k === "custom") setAmount(""); }}
                >
                  <b>{m.t}</b>
                  <span>{m.s}</span>
                  <em>{m.n}</em>
                </button>
              ))}
            </div>

            <label className="pay-label" htmlFor="pay-amt">Amount received</label>
            <div className="pay-amt">
              <span aria-hidden="true">₹</span>
              <input
                id="pay-amt" type="text" inputMode="decimal" value={amount}
                onChange={(e) => { setAmount(e.target.value); setMode("custom"); }}
                autoFocus
              />
            </div>

            {/* The split, as it is typed */}
            {num(amount) > 0 && (
              <ul className="pay-alloc">
                {alloc.od > 0 && <li><span>Overdue charge</span><b>{inr(alloc.od)}</b></li>}
                <li><span>Interest</span><b>{inr(alloc.interest)}</b></li>
                <li className={alloc.principal > 0 ? "is-principal" : ""}>
                  <span>Principal</span><b>{inr(alloc.principal)}</b>
                </li>
                {alloc.excess > 0 && (
                  <li className="is-excess"><span>Excess</span><b>{inr(alloc.excess)}</b></li>
                )}
              </ul>
            )}

            {settles && num(amount) > 0 && (
              <p className="pay-note is-ok">
                <strong>This settles the loan.</strong> The pledged gold can be
                released once the receipt is issued.
              </p>
            )}

            <div className="pay-row">
              <div>
                <label className="pay-label" htmlFor="pay-mode-sel">Mode</label>
                <select id="pay-mode-sel" className="pay-input"
                        value={payMode} onChange={(e) => setPayMode(e.target.value)}>
                  <option value="CASH">Cash</option>
                  <option value="UPI">UPI</option>
                  <option value="BANK">Bank transfer</option>
                  <option value="CHEQUE">Cheque</option>
                </select>
              </div>
              <div>
                <label className="pay-label" htmlFor="pay-date">Collected on</label>
                <input id="pay-date" className="pay-input" type="date" max={today()}
                       value={collectionDate} onChange={(e) => setCollectionDate(e.target.value)} />
              </div>
              <div>
                <label className="pay-label" htmlFor="pay-rc">Receipt no.</label>
                <input id="pay-rc" className="pay-input" placeholder="Auto"
                       value={receiptNo} onChange={(e) => setReceiptNo(e.target.value)} />
              </div>
            </div>

            {error && <p className="pay-note is-bad">{error}</p>}

            <button type="submit" className="pay-submit" disabled={isSubmitting}>
              {isSubmitting ? "Recording…" : `Record ${inr(num(amount))}`}
            </button>
            <p className="pay-guard">Locks on submit. One click, one receipt.</p>
          </form>
        </section>
      </div>

      {/* ═══ RECEIPT HISTORY ═══════════════════════════════════════════════ */}
      <section className="pay-card">
        <header>
          <h2>Receipts</h2>
          <span>{payments.length} · {inr0(data.collected_total)} collected</span>
        </header>

        {payments.length === 0 ? (
          <p className="pay-none">No payments recorded against this loan yet.</p>
        ) : (
          <table className="pay-hist">
            <thead>
              <tr>
                <th>Receipt</th><th>Collected</th><th>Mode</th>
                <th className="r">Interest</th><th className="r">Overdue</th>
                <th className="r">Principal</th><th className="r">Total</th><th />
              </tr>
            </thead>
            <tbody>
              {payments.map((p) => (
                <tr key={p.payment_id}>
                  <td><strong>{p.receipt_number || `#${p.payment_id}`}</strong></td>
                  <td>{fmtDate(p.collection_date)}
                    {isToday(p.collection_date) && <em className="pay-tag">today</em>}</td>
                  <td>{p.payment_mode}</td>
                  <td className="r">{inr(p.due_amount)}</td>
                  <td className="r">{p.od_amount > 0 ? inr(p.od_amount) : "—"}</td>
                  <td className="r">{p.principle_payamount > 0 ? inr(p.principle_payamount) : "—"}</td>
                  <td className="r"><strong>{inr(p.total)}</strong></td>
                  <td className="r pay-acts">
                    <button className="pay-mini" onClick={() => setEditing({ ...p })}>Edit</button>
                    {isAdmin && (
                      <button className="pay-mini is-danger"
                              onClick={() => setConfirmDelete(p)}>Delete</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <p className="pay-audit">
          Every change to a receipt is written to the audit log by the database,
          whoever makes it.
        </p>
      </section>

      {/* ═══ EDIT ══════════════════════════════════════════════════════════ */}
      {editing && (
        <div className="pay-scrim" onClick={(e) => e.target === e.currentTarget && setEditing(null)}>
          <div className="pay-modal" role="dialog" aria-modal="true" aria-label="Edit receipt">
            <h2>Edit receipt {editing.receipt_number || `#${editing.payment_id}`}</h2>

            {!isToday(editing.collection_date) ? (
              <p className="pay-note is-warn">
                <strong>This receipt was not taken today.</strong> The customer
                holds a printed copy showing the original figures. Changing it
                here means the paper and the system disagree. A reversing entry
                keeps both truthful — edit only to correct a clear data-entry
                error.
              </p>
            ) : (
              <p className="pay-note">
                Taken today, so a correction here is safe — reprint the receipt
                afterwards.
              </p>
            )}

            <div className="pay-row">
              <div>
                <label className="pay-label" htmlFor="e-total">Total</label>
                <input id="e-total" className="pay-input" value={editing.total}
                       onChange={(e) => setEditing({ ...editing, total: e.target.value })} />
              </div>
              <div>
                <label className="pay-label" htmlFor="e-int">Interest</label>
                <input id="e-int" className="pay-input" value={editing.due_amount}
                       onChange={(e) => setEditing({ ...editing, due_amount: e.target.value })} />
              </div>
              <div>
                <label className="pay-label" htmlFor="e-od">Overdue</label>
                <input id="e-od" className="pay-input" value={editing.od_amount}
                       onChange={(e) => setEditing({ ...editing, od_amount: e.target.value })} />
              </div>
            </div>
            <div className="pay-row">
              <div>
                <label className="pay-label" htmlFor="e-pr">Principal</label>
                <input id="e-pr" className="pay-input" value={editing.principle_payamount}
                       onChange={(e) => setEditing({ ...editing, principle_payamount: e.target.value })} />
              </div>
              <div>
                <label className="pay-label" htmlFor="e-mode">Mode</label>
                <select id="e-mode" className="pay-input" value={editing.payment_mode || "CASH"}
                        onChange={(e) => setEditing({ ...editing, payment_mode: e.target.value })}>
                  <option>CASH</option><option>UPI</option>
                  <option>BANK</option><option>CHEQUE</option>
                </select>
              </div>
              <div>
                <label className="pay-label" htmlFor="e-date">Collected on</label>
                <input id="e-date" className="pay-input" type="date"
                       value={String(editing.collection_date || "").slice(0, 10)}
                       onChange={(e) => setEditing({ ...editing, collection_date: e.target.value })} />
              </div>
            </div>

            {Math.abs(num(editing.total) -
              (num(editing.due_amount) + num(editing.od_amount) + num(editing.principle_payamount))) > 0.01 && (
              <p className="pay-note is-warn">
                The parts do not add up to the total. Interest + overdue +
                principal should equal {inr(num(editing.total))}.
              </p>
            )}

            <div className="pay-modal-row">
              <button className="pay-btn" onClick={() => setEditing(null)}>Cancel</button>
              <button className="pay-btn is-primary" disabled={isSubmitting} onClick={saveEdit}>
                {isSubmitting ? "Saving…" : "Save changes"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ═══ DELETE ════════════════════════════════════════════════════════ */}
      {confirmDelete && (
        <div className="pay-scrim" onClick={(e) => e.target === e.currentTarget && setConfirmDelete(null)}>
          <div className="pay-modal" role="dialog" aria-modal="true" aria-label="Delete receipt">
            <h2>Delete this receipt?</h2>
            <p className="pay-note is-bad">
              <strong>
                {inr(confirmDelete.total)} · receipt{" "}
                {confirmDelete.receipt_number || `#${confirmDelete.payment_id}`} ·{" "}
                {fmtDate(confirmDelete.collection_date)}
              </strong>
              The loan's outstanding balance goes back up by this amount. If the
              customer holds a printed receipt, the paper will no longer match
              the system. This cannot be undone.
            </p>
            <div className="pay-modal-row">
              <button className="pay-btn" onClick={() => setConfirmDelete(null)}>Keep it</button>
              <button className="pay-btn is-danger" disabled={isSubmitting} onClick={doDelete}>
                {isSubmitting ? "Deleting…" : "Delete receipt"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>,
  );
}

/**
 * ============================================================================
 * LOAN APPROVAL
 * ============================================================================
 *
 * Rebuild of the 2,055-line approval page.
 *
 * WHY THIS SCREEN MATTERS MORE THAN THE OTHERS
 *   Approving a loan releases money against gold that is already in the vault.
 *   It is the most consequential action in the product.
 *
 *   The old screen showed a manager: a row number, "Loan Id: 2", a customer
 *   name, and an hourglass icon. Not the amount. Not the gold. Not the
 *   loan-to-value. A decision worth lakhs was being made from a list that
 *   would be thin for a to-do app.
 *
 * WHY A TWO-PANE WORKSTATION
 *   Approval is a QUEUE task — work through a stack, decide each one, move on.
 *   That is a different shape from the loan register (browse a grid) and the
 *   customer list (compare rows). So: a narrow queue on the left that stays
 *   put, and the full dossier on the right.
 *
 *   Deciding advances to the next item automatically. A manager clearing
 *   fifteen approvals should not have to re-find their place fourteen times.
 *
 * WHAT THE DOSSIER SHOWS
 *   The itemised gold, the appraisal, the advance as a percentage of that
 *   appraisal, and the borrower's history with the branch. Everything the
 *   decision actually rests on.
 *
 * TWO GUARDS
 *   Rejection requires a reason — otherwise nobody can answer "why was this
 *   refused" a month later. And a loan at or above the LTV ceiling requires an
 *   explicit acknowledgement before Approve enables.
 *
 * SCOPED
 *   Everything under `.apr` in Styles/loan-approval.css.
 */

import React, { useState, useEffect, useCallback, useContext } from "react";
import { useNavigate } from "react-router-dom";

import Api from "../api/api";
import UserContext from "../Context/UserContext";
import { toast } from "../utils/toast";
import { useSubmitGuard } from "../utils/useSubmitGuard";

import MenuBar from "../Components/MenuBar";
import Header from "../Components/Header";
import "../Styles/loan-approval.css";

/* ------------------------------------------------------------------------- */

const inr = (n) =>
  `₹${Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;

const short = (n) => {
  const v = Number(n || 0);
  if (Math.abs(v) >= 1e7) return `₹${(v / 1e7).toFixed(2)}Cr`;
  if (Math.abs(v) >= 1e5) return `₹${(v / 1e5).toFixed(2)}L`;
  if (Math.abs(v) >= 1e3) return `₹${(v / 1e3).toFixed(1)}K`;
  return `₹${v.toFixed(2)}`;  // #66 show paise on money
};

const fmtDate = (d) => {
  if (!d) return null;
  const x = new Date(d);
  if (Number.isNaN(x.getTime()) || x.getFullYear() < 1990) return null;
  return x.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
};

/** The RBI tiered ceiling for a loan of this size. */
const ceilingFor = (amount) =>
  amount <= 250000 ? 85 : amount <= 500000 ? 80 : 75;

const CAN_DECIDE = ["MANAGER", "ADMIN", "DEV"];

/* ---------------------------------------------------------------------------
   Page
   --------------------------------------------------------------------------- */
export default function LoanApproval() {
  const navigate = useNavigate();
  const { user } = useContext(UserContext) || {};
  const { guard, isSubmitting } = useSubmitGuard();

  const canDecide = CAN_DECIDE.includes(String(user?.role || "").toUpperCase());

  const [menuVisible, setMenuVisible] = useState(true);
  const [queue, setQueue] = useState([]);
  const [selected, setSelected] = useState(null);
  const [dossier, setDossier] = useState(null);
  const [loadingQueue, setLoadingQueue] = useState(true);
  const [loadingOne, setLoadingOne] = useState(false);

  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [ack, setAck] = useState(false);

  /* ── Queue ─────────────────────────────────────────────────────────────── */
  const loadQueue = useCallback(async () => {
    setLoadingQueue(true);
    try {
      const { data } = await Api.get("/loans/register", {
        params: { status: "P", limit: 100, sort: "loan_date", order: "ASC" },
      });
      const rows = data?.data ?? [];
      setQueue(rows);
      setSelected((cur) =>
        cur && rows.some((r) => r.loan_id === cur) ? cur : rows[0]?.loan_id ?? null,
      );
    } catch (err) {
      toast.fromError(err, "Could not load the approval queue");
    } finally {
      setLoadingQueue(false);
    }
  }, []);

  useEffect(() => { loadQueue(); }, [loadQueue]);

  /* ── Dossier for the selected loan ─────────────────────────────────────── */
  useEffect(() => {
    if (!selected) { setDossier(null); return undefined; }
    let cancelled = false;
    setLoadingOne(true);
    setAck(false);          // never carries over between loans
    (async () => {
      try {
        const { data } = await Api.get(`/loans/${selected}/dossier`);
        if (!cancelled) setDossier(data?.data ?? null);
      } catch (err) {
        if (!cancelled) toast.fromError(err, "Could not load this loan");
      } finally {
        if (!cancelled) setLoadingOne(false);
      }
    })();
    return () => { cancelled = true; };
  }, [selected]);

  /* ── Decide ────────────────────────────────────────────────────────────── */
  const decide = guard(async (status, remarks) => {
    try {
      await Api.patch(`/loans/${selected}/status`, {
        loan_status: status,
        remarks: remarks || undefined,
      });
      toast.success(status === "A" ? "Loan approved" : "Loan rejected");

      // Advance to the next in the queue rather than dumping the manager back
      // at the top of a list they have to re-find their place in.
      const rest = queue.filter((q) => q.loan_id !== selected);
      setQueue(rest);
      setSelected(rest[0]?.loan_id ?? null);
      setRejecting(false);
      setReason("");
    } catch (err) {
      toast.fromError(err, "Could not record the decision");
    }
  });

  const l = dossier?.loan;
  const ceiling = l ? ceilingFor(l.loan_amount) : 85;
  const ltv = l?.ltv_percent ?? 0;
  const atCeiling = l && ltv >= ceiling - 0.01;
  const overCeiling = l && ltv > ceiling + 0.01;
  const kycOk = l?.kyc_status === "VERIFIED";

  return (
    <div className="LoanDetailsPage" style={{ display: "flex", minHeight: "100vh" }}>
      <MenuBar isVisible={menuVisible} username={user?.username || "User"} />
      <div className="Loan-Content apr-shell">
        <Header onMenuToggle={() => setMenuVisible((v) => !v)} pageName="Loan approval" />

        <div className="apr">

          {/* ═══ QUEUE ═══════════════════════════════════════════════════ */}
          <aside className="apr-queue">
            <header>
              <span>Awaiting approval</span>
              <b>{queue.length}</b>
            </header>

            {loadingQueue ? (
              <div className="apr-queue-list">
                {Array.from({ length: 4 }).map((_, i) => <div key={i} className="apr-qskel" />)}
              </div>
            ) : queue.length === 0 ? (
              <p className="apr-queue-clear">
                <strong>Queue clear.</strong>
                Every loan has been decided.
              </p>
            ) : (
              <ul className="apr-queue-list">
                {queue.map((q, i) => (
                  <li key={q.loan_id}>
                    <button
                      className={q.loan_id === selected ? "is-on" : ""}
                      onClick={() => setSelected(q.loan_id)}
                      aria-current={q.loan_id === selected ? "true" : undefined}
                    >
                      <span className="apr-q-n">{i + 1}</span>
                      <span className="apr-q-body">
                        <strong>{q.customer_name}</strong>
                        <em>{q.packet_number_code || `GL-${q.business_loan_id}`}</em>
                      </span>
                      <span className="apr-q-amt">{short(q.loan_amount)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </aside>

          {/* ═══ DOSSIER ═════════════════════════════════════════════════ */}
          <main className="apr-main">
            {queue.length === 0 && !loadingQueue ? (
              <div className="apr-done">
                <h2>Nothing to approve</h2>
                <p>New applications will appear here as they are raised.</p>
                <button className="apr-btn" onClick={() => navigate("/GoldLoanDetails")}>
                  View all loans
                </button>
              </div>
            ) : loadingOne || !l ? (
              <div className="apr-skel-page">
                {Array.from({ length: 3 }).map((_, i) => <div key={i} className="apr-skel" />)}
              </div>
            ) : (
              <>
                {/* ── The headline: what is being asked for ──────────── */}
                <section className="apr-hero">
                  <div className="apr-hero-l">
                    <span className="apr-eyebrow">Requested advance</span>
                    <strong className="apr-hero-amt">{inr(l.loan_amount)}</strong>
                    <span className="apr-hero-sub">
                      {l.customer_name} · {l.packet_number_code || `GL-${l.business_loan_id}`}
                    </span>
                  </div>

                  {/* Against an appraisal — the two numbers that matter, side
                      by side, because the decision is the ratio between them */}
                  <div className="apr-hero-r">
                    <div>
                      <span className="apr-eyebrow">Gold appraised at</span>
                      <strong className="is-gold">{inr(l.appraised_value)}</strong>
                    </div>
                    <div className={`apr-ltv is-${overCeiling ? "bad" : atCeiling ? "warn" : "ok"}`}>
                      <span className="apr-eyebrow">Loan to value</span>
                      <strong>{ltv}%</strong>
                      <em>ceiling {ceiling}%</em>
                    </div>
                  </div>
                </section>

                {/* ── Blocking conditions ─────────────────────────────── */}
                {overCeiling && (
                  <p className="apr-alert is-bad">
                    <strong>Exceeds the regulatory ceiling.</strong> The advance is
                    {" "}{ltv}% of appraised value against a permitted {ceiling}% for a
                    loan of this size. Approving it would breach the RBI limit.
                  </p>
                )}
                {atCeiling && !overCeiling && (
                  <p className="apr-alert is-warn">
                    <strong>At the regulatory ceiling.</strong> No headroom remains
                    if the gold is revalued downward.
                  </p>
                )}
                {!kycOk && (
                  <p className="apr-alert is-warn">
                    <strong>KYC not verified.</strong> This customer's identity
                    documents have not been checked.
                  </p>
                )}
                {dossier.history.overdue_loans > 0 && (
                  <p className="apr-alert is-bad">
                    <strong>
                      This borrower has {dossier.history.overdue_loans} overdue
                      loan{dossier.history.overdue_loans > 1 ? "s" : ""}.
                    </strong>{" "}
                    Existing exposure {inr(dossier.history.existing_exposure)}.
                  </p>
                )}

                <div className="apr-cols">
                  {/* ── The pledge, itemised ─────────────────────────── */}
                  <section className="apr-card">
                    <header><h2>Pledged gold</h2>
                      <span>{dossier.items.length} item{dossier.items.length !== 1 ? "s" : ""}</span></header>

                    <table className="apr-items">
                      <thead>
                        <tr><th>Item</th><th className="r">Gross</th><th className="r">Net</th>
                            <th className="r">Purity</th><th className="r">Value</th></tr>
                      </thead>
                      <tbody>
                        {dossier.items.map((g) => (
                          <tr key={g.gold_id}>
                            <td>
                              <strong>{g.gold_name || g.gold_type || "Item"}</strong>
                              {g.hallmark && <em className="apr-hm">{g.hallmark}</em>}
                            </td>
                            <td className="r">{g.gross_weight.toFixed(3)}g</td>
                            <td className="r">{g.weight.toFixed(3)}g</td>
                            <td className="r">{g.purity}K</td>
                            <td className="r is-gold">{short(g.appraised_value)}</td>
                          </tr>
                        ))}
                        {dossier.items.length === 0 && (
                          <tr><td colSpan={5} className="apr-none">
                            No gold recorded against this loan — it cannot be approved.
                          </td></tr>
                        )}
                      </tbody>
                      {dossier.items.length > 0 && (
                        <tfoot>
                          <tr>
                            <td>Total</td>
                            <td className="r">
                              {dossier.items.reduce((s, g) => s + g.gross_weight, 0).toFixed(3)}g
                            </td>
                            <td className="r">
                              {dossier.items.reduce((s, g) => s + g.weight, 0).toFixed(3)}g
                            </td>
                            <td />
                            <td className="r is-gold">{inr(l.appraised_value)}</td>
                          </tr>
                        </tfoot>
                      )}
                    </table>
                  </section>

                  {/* ── Terms + borrower ─────────────────────────────── */}
                  <section className="apr-card">
                    <header><h2>Terms</h2></header>
                    <dl className="apr-dl">
                      <div><dt>Rate</dt><dd>{l.interest_rate}% p.a.</dd></div>
                      <div><dt>Tenure</dt><dd>{l.loan_tenure} {l.tenure_unit}</dd></div>
                      <div><dt>Repayment</dt>
                        <dd>{{ E: "EMI", BP: "Bullet", BPM: "Bullet + interest" }[l.payment_type] || l.payment_type}</dd></div>
                      <div><dt>Monthly due</dt><dd>{inr(l.monthly_due)}</dd></div>
                      <div><dt>Raised by</dt><dd>{l.raised_by_name || l.raised_by_username || "—"}</dd></div>
                      <div><dt>Raised on</dt><dd>{fmtDate(l.loan_date) || "Not recorded"}</dd></div>
                    </dl>

                    {/* Documents. The `document` table stores only a file
                        path in `document_file` — no name or type column — so
                        the label is derived from the filename server-side. */}
                    <header className="is-mid">
                      <h2>Documents</h2>
                      <span>{dossier.documents.length} on file</span>
                    </header>
                    {dossier.documents.length === 0 ? (
                      <p className="apr-nodocs">
                        No documents uploaded against this loan.
                      </p>
                    ) : (
                      <ul className="apr-docs">
                        {dossier.documents.map((d) => (
                          <li key={d.document_id}>
                            <span className="apr-doc-i" aria-hidden="true">📄</span>
                            <span className="apr-doc-n">{d.display_name}</span>
                          </li>
                        ))}
                      </ul>
                    )}

                    <header className="is-mid"><h2>Borrower</h2></header>
                    <dl className="apr-dl">
                      <div><dt>Phone</dt><dd>{l.phone_number || "—"}</dd></div>
                      <div><dt>KYC</dt>
                        <dd className={kycOk ? "is-ok" : "is-warn"}>{l.kyc_status || "Pending"}</dd></div>
                      <div><dt>Previous loans</dt><dd>{dossier.history.total_loans}</dd></div>
                      <div><dt>Currently open</dt><dd>{dossier.history.open_loans}</dd></div>
                      <div className="is-wide"><dt>Existing exposure</dt>
                        <dd>{inr(dossier.history.existing_exposure)}</dd></div>
                    </dl>
                  </section>
                </div>

                {/* ── The decision ───────────────────────────────────── */}
                {canDecide ? (
                  <section className="apr-decide">
                    {(atCeiling || overCeiling) && !overCeiling && (
                      <label className="apr-ack">
                        <input type="checkbox" checked={ack}
                               onChange={(e) => setAck(e.target.checked)} />
                        <span>I have checked the appraisal and accept the loan-to-value position.</span>
                      </label>
                    )}

                    <div className="apr-decide-row">
                      <button className="apr-btn is-reject"
                              onClick={() => setRejecting(true)} disabled={isSubmitting}>
                        Reject
                      </button>
                      <button
                        className="apr-btn is-approve"
                        disabled={
                          isSubmitting || overCeiling ||
                          dossier.items.length === 0 ||
                          (atCeiling && !ack)
                        }
                        onClick={() => decide("A")}
                      >
                        {isSubmitting ? "Approving…" : `Approve ${short(l.loan_amount)}`}
                      </button>
                    </div>

                    {overCeiling && (
                      <p className="apr-blocked">
                        Approval is blocked. Reduce the advance or have the gold re-appraised.
                      </p>
                    )}
                  </section>
                ) : (
                  <p className="apr-alert is-warn">
                    <strong>Approval is a manager action.</strong> You can review this
                    loan, but only a manager or administrator can decide it.
                  </p>
                )}
              </>
            )}
          </main>
        </div>

        {/* ── Reject, with a reason ───────────────────────────────────── */}
        {rejecting && (
          <div className="apr-scrim" onClick={(e) => e.target === e.currentTarget && setRejecting(false)}>
            <div className="apr-modal" role="dialog" aria-modal="true" aria-label="Reject this loan">
              <h2>Reject this loan</h2>
              <p className="apr-modal-note">
                The reason is recorded against the loan and is visible to whoever
                raised it. Without one, nobody can answer why this was refused.
              </p>
              <label htmlFor="apr-reason">Reason</label>
              <textarea
                id="apr-reason" rows={3} value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="For example: purity below scheme minimum, or KYC incomplete."
              />
              <div className="apr-modal-row">
                <button className="apr-btn" onClick={() => setRejecting(false)}>Cancel</button>
                <button
                  className="apr-btn is-reject"
                  disabled={reason.trim().length < 5 || isSubmitting}
                  onClick={() => decide("R", reason.trim())}
                >
                  {isSubmitting ? "Rejecting…" : "Reject loan"}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

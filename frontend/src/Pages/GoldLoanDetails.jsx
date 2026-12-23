/**
 * ============================================================================
 * LOAN REGISTER
 * ============================================================================
 *
 * Rebuild of the 2,140-line Gold Loan Details page.
 *
 * WHY A CARD GRID AND NOT ANOTHER LIST
 *   A loan in this business is a physical object — a sealed packet of gold in
 *   the vault with a number written on it. Rows flatten that into a spreadsheet
 *   line; a card can carry the packet number as a header, the gold beneath it,
 *   and the money owed as a filled bar. It also lets six loans occupy a screen
 *   instead of six screenfuls.
 *
 *   The customer register is a dense row list because customers are compared
 *   against each other. Loans are inspected one at a time. Different jobs,
 *   different layouts.
 *
 * TWO REAL BUGS THE OLD SCREEN HAD
 *
 *   "01-Jan-1970" — a null loan_date formatted as a Date, landing on the Unix
 *   epoch. Shown as though it were a real date the loan was raised.
 *
 *   "180 Months" — the tenure unit was hardcoded to "Months" regardless of
 *   interest_calculation_period. A 180-DAY loan displayed as fifteen years.
 *   The unit now comes from the server with the figure.
 *
 * WHAT EACH CARD SHOWS
 *   Its current state, not its unchanging terms: how much is repaid, what gold
 *   secures it, how many days until or past the due date.
 *
 * SCOPED
 *   Everything under `.reg` in Styles/loan-register.css.
 */

import React, { useState, useEffect, useCallback, useContext } from "react";
import { useNavigate } from "react-router-dom";

import Api from "../api/api";
import UserContext from "../Context/UserContext";
import { toast } from "../utils/toast";

import MenuBar from "../Components/MenuBar";
import Header from "../Components/Header";
import "../Styles/loan-register.css";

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

/**
 * Null-safe date. The old screen passed null straight to `new Date()`, which
 * yields 1 Jan 1970 — displayed as if the loan were raised during the Nixon
 * administration. An unknown date must read as unknown.
 */
const fmtDate = (d) => {
  if (!d) return null;
  const x = new Date(d);
  if (Number.isNaN(x.getTime()) || x.getFullYear() < 1990) return null;
  return x.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
};

const STATUS = {
  P:  { label: "Awaiting approval", tone: "pend" },
  A:  { label: "Active",            tone: "live" },
  O:  { label: "Overdue",           tone: "late" },
  RN: { label: "Renewed",           tone: "info" },
  C:  { label: "Closed",            tone: "done" },
  R:  { label: "Rejected",          tone: "gone" },
};

const TABS = [
  { key: "",        label: "All" },
  { key: "P",       label: "Awaiting approval" },
  { key: "A",       label: "Active" },
  { key: "overdue", label: "Overdue" },
  { key: "C",       label: "Closed" },
  { key: "R",       label: "Rejected" },
];

/* ---------------------------------------------------------------------------
   One loan packet
   --------------------------------------------------------------------------- */
function Packet({ l, onOpen }) {
  const navigate = useNavigate();
  const st = STATUS[l.loan_status] || { label: l.loan_status || "—", tone: "done" };
  const late = l.days_past_due != null && l.days_past_due > 0;
  const open = ["A", "O", "RN"].includes(l.loan_status);
  const due = fmtDate(l.next_due_date);
  const raised = fmtDate(l.loan_date);

  return (
    <article className={`reg-packet is-${st.tone} ${late ? "is-late" : ""}`}>

      {/* The packet number is the physical identifier — the thing written on
          the envelope in the vault. It leads. */}
      <header className="reg-packet-head">
        <span className="reg-packet-no">
          {l.packet_number_code || `GL-${l.business_loan_id ?? l.loan_id}`}
        </span>
        <span className={`reg-chip is-${st.tone}`}>{st.label}</span>
      </header>

      <div className="reg-packet-body">

        <button className="reg-who" onClick={() => onOpen(l)}>
          <strong>{l.customer_name}</strong>
          {l.phone_number && <span>{l.phone_number}</span>}
        </button>

        {/* Money — repaid against sanctioned, as a filled bar. */}
        <div className="reg-money">
          <div className="reg-money-row">
            <span>Sanctioned</span>
            <b title={inr(l.loan_amount)}>{short(l.loan_amount)}</b>
          </div>
          <div className="reg-bar" role="img"
               aria-label={`${Math.round(l.repaid_percent)} percent repaid`}>
            <span style={{ width: `${l.repaid_percent}%` }} />
          </div>
          <div className="reg-money-row is-sub">
            <span>{Math.round(l.repaid_percent)}% repaid</span>
            <b className={l.outstanding > 0 ? "is-owed" : "is-clear"}
               title={inr(l.outstanding)}>
              {l.outstanding > 0 ? `${short(l.outstanding)} due` : "Settled"}
            </b>
          </div>
        </div>

        {/* The collateral. Gold is the only place gold colour appears. */}
        <dl className="reg-facts">
          <div>
            <dt>Gold</dt>
            <dd className="is-gold">
              {l.gold_weight > 0 ? `${l.gold_weight.toFixed(1)}g` : "—"}
              {l.gold_items > 0 && <em> · {l.gold_items} item{l.gold_items > 1 ? "s" : ""}</em>}
            </dd>
          </div>
          <div>
            <dt>Rate</dt>
            <dd>{l.interest_rate}% <em>p.a.</em></dd>
          </div>
          <div>
            <dt>Tenure</dt>
            {/* Unit comes from the server. Hardcoding "Months" turned a
                180-day loan into a fifteen-year one. */}
            <dd>{l.loan_tenure} <em>{l.tenure_unit}</em></dd>
          </div>
          <div>
            <dt>Raised</dt>
            <dd>{raised || <em className="is-unknown">not recorded</em>}</dd>
          </div>
        </dl>

        {/* Due state — the line that decides whether this needs attention */}
        {open && (
          <p className={`reg-due ${late ? "is-late" : ""}`}>
            {late ? (
              <><strong>{l.days_past_due} days overdue</strong>{due && ` · was due ${due}`}</>
            ) : due ? (
              <>Next due <strong>{due}</strong></>
            ) : (
              <span className="is-unknown">No due date recorded</span>
            )}
          </p>
        )}
      </div>

      <footer className="reg-packet-foot">
        <button className="reg-btn" onClick={() => onOpen(l)}>Details</button>
        {open && (
          <>
            <button className="reg-btn"
              onClick={() => navigate("/LoanRenewal", { state: { loan_id: l.loan_id } })}>
              Renew
            </button>
            <button className="reg-btn is-primary"
              onClick={() => navigate("/Collect", { state: { loan_id: l.loan_id } })}>
              Take payment
            </button>
          </>
        )}
        {l.loan_status === "P" && (
          <button className="reg-btn is-primary" onClick={() => navigate("/LoanApproval")}>
            Review
          </button>
        )}
      </footer>
    </article>
  );
}

/* ---------------------------------------------------------------------------
   Page
   --------------------------------------------------------------------------- */
export default function GoldLoanDetails() {
  const navigate = useNavigate();
  const { user } = useContext(UserContext) || {};

  const [menuVisible, setMenuVisible] = useState(true);
  const [rows, setRows] = useState([]);
  const [pg, setPg] = useState(null);
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(null);

  useEffect(() => {
    const t = setTimeout(() => { setDebounced(search); setPage(1); }, 350);
    return () => clearTimeout(t);
  }, [search]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await Api.get("/loans/register", {
        params: { page, limit: 24, search: debounced || undefined, status: status || undefined },
      });
      setRows(data?.data ?? []);
      setPg(data?.pagination ?? null);
    } catch (err) {
      toast.fromError(err, "Could not load the loan register");
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [page, debounced, status]);

  useEffect(() => { load(); }, [load]);

  // Summary of what is on screen — context for the cards below it.
  const onPage = rows.reduce(
    (a, l) => ({
      out: a.out + l.outstanding,
      gold: a.gold + l.gold_weight,
      late: a.late + (l.days_past_due > 0 ? 1 : 0),
    }),
    { out: 0, gold: 0, late: 0 },
  );

  return (
    <div className="LoanDetailsPage" style={{ display: "flex", minHeight: "100vh" }}>
      <MenuBar isVisible={menuVisible} username={user?.username || "User"} />
      <div className="Loan-Content reg-shell">
        <Header onMenuToggle={() => setMenuVisible((v) => !v)} pageName="Loans" />

        <div className="reg">

          {/* ── Summary band ────────────────────────────────────────────── */}
          <section className="reg-summary">
            <div>
              <span>Loans shown</span>
              <strong>{pg?.total ?? rows.length}</strong>
            </div>
            <div>
              <span>Outstanding on this page</span>
              <strong title={inr(onPage.out)}>{short(onPage.out)}</strong>
            </div>
            <div>
              <span>Gold securing them</span>
              <strong className="is-gold">{onPage.gold.toFixed(1)}g</strong>
            </div>
            <div>
              <span>Overdue</span>
              <strong className={onPage.late ? "is-late" : ""}>{onPage.late}</strong>
            </div>
          </section>

          {/* ── Toolbar ─────────────────────────────────────────────────── */}
          <div className="reg-bar">
            <div className="reg-search">
              <svg viewBox="0 0 20 20" aria-hidden="true">
                <circle cx="9" cy="9" r="6" /><line x1="13.5" y1="13.5" x2="18" y2="18" />
              </svg>
              <input
                type="search" value={search} onChange={(e) => setSearch(e.target.value)}
                placeholder="Packet number or customer" aria-label="Search loans"
              />
            </div>

            <nav className="reg-tabs" aria-label="Filter by status">
              {TABS.map((t) => (
                <button key={t.key} className={status === t.key ? "is-on" : ""}
                        aria-pressed={status === t.key}
                        onClick={() => { setStatus(t.key); setPage(1); }}>
                  {t.label}
                </button>
              ))}
            </nav>

            <button className="reg-btn is-primary is-lg" onClick={() => navigate("/GoldLoanForm")}>
              New loan
            </button>
          </div>

          {/* ── Grid ────────────────────────────────────────────────────── */}
          {loading ? (
            <div className="reg-grid" role="status" aria-live="polite">
              {Array.from({ length: 6 }).map((_, i) => <div key={i} className="reg-skel" />)}
            </div>
          ) : rows.length === 0 ? (
            <div className="reg-empty">
              <h2>{debounced || status ? "Nothing matches" : "No loans yet"}</h2>
              <p>
                {debounced ? `Nothing found for “${debounced}”.`
                  : status ? "Try a different status."
                  : "Raise the first loan to get started."}
              </p>
              {!debounced && !status && (
                <button className="reg-btn is-primary is-lg" onClick={() => navigate("/GoldLoanForm")}>
                  New loan
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="reg-grid">
                {rows.map((l) => <Packet key={l.loan_id} l={l} onOpen={setOpen} />)}
              </div>

              {pg && pg.total_pages > 1 && (
                <nav className="reg-pager" aria-label="Pagination">
                  <span>
                    {(pg.page - 1) * pg.limit + 1}–
                    {Math.min(pg.page * pg.limit, pg.total)} of {pg.total}
                  </span>
                  <div>
                    <button disabled={!pg.has_previous} onClick={() => setPage((p) => p - 1)}>Previous</button>
                    <em>{pg.page} / {pg.total_pages}</em>
                    <button disabled={!pg.has_next} onClick={() => setPage((p) => p + 1)}>Next</button>
                  </div>
                </nav>
              )}
            </>
          )}
        </div>

        {/* ── Detail drawer ─────────────────────────────────────────────── */}
        {open && (
          <div className="reg-scrim" onClick={(e) => e.target === e.currentTarget && setOpen(null)}>
            <aside className="reg-drawer" role="dialog" aria-modal="true"
                   aria-label={open.packet_number_code || "Loan"}>
              <header>
                <div>
                  <h2>{open.packet_number_code || `GL-${open.business_loan_id}`}</h2>
                  <p>{open.customer_name}</p>
                </div>
                <button onClick={() => setOpen(null)} aria-label="Close">×</button>
              </header>

              <div className="reg-drawer-body">
                <dl className="reg-drawer-grid">
                  <div><dt>Sanctioned</dt><dd>{inr(open.loan_amount)}</dd></div>
                  <div><dt>Repaid</dt><dd className="is-clear">{inr(open.principle_payamount)}</dd></div>
                  <div><dt>Outstanding</dt><dd className="is-owed">{inr(open.outstanding)}</dd></div>
                  <div><dt>Collected total</dt><dd>{inr(open.collected)}</dd></div>
                  <div><dt>Appraised value</dt><dd className="is-gold">{inr(open.appraised_value)}</dd></div>
                  <div><dt>Gold held</dt><dd className="is-gold">{open.gold_weight.toFixed(3)}g</dd></div>
                  <div><dt>Rate</dt><dd>{open.interest_rate}% p.a.</dd></div>
                  <div><dt>Tenure</dt><dd>{open.loan_tenure} {open.tenure_unit}</dd></div>
                  <div><dt>Raised</dt><dd>{fmtDate(open.loan_date) || "Not recorded"}</dd></div>
                  <div><dt>Next due</dt><dd>{fmtDate(open.next_due_date) || "Not recorded"}</dd></div>
                  <div><dt>Last payment</dt><dd>{fmtDate(open.last_paid) || "None yet"}</dd></div>
                  <div><dt>Status</dt><dd>{(STATUS[open.loan_status] || {}).label || open.loan_status}</dd></div>
                </dl>

                {open.days_past_due > 0 && (
                  <p className="reg-warn">
                    <strong>{open.days_past_due} days overdue.</strong>{" "}
                    Interest continues to accrue daily and an overdue charge applies.
                  </p>
                )}
              </div>

              <footer>
                <button className="reg-btn" onClick={() => setOpen(null)}>Close</button>
                {["A", "O", "RN"].includes(open.loan_status) && (
                  <button className="reg-btn is-primary"
                    onClick={() => navigate("/Collect", { state: { loan_id: open.loan_id } })}>
                    Take payment
                  </button>
                )}
              </footer>
            </aside>
          </div>
        )}
      </div>
    </div>
  );
}

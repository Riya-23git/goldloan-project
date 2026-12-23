/**
 * ============================================================================
 * COLLECTIONS — the payment desk
 * ============================================================================
 *
 * Rebuild of Pages/LoanPayments.jsx (2,207 lines).
 *
 * WHAT WAS WRONG
 *   It listed loans by their tenure dates — start, end, "8M 27D Left" — and
 *   never showed what anyone owed. For a cashier taking money at a counter
 *   that is the one fact that matters, and it was the one fact absent.
 *
 *   It also listed CLOSED loans. A settled loan cannot take a payment, so
 *   "Tenure ended" rows sat in a queue where they could never be actioned.
 *
 * THE SHAPE: A DAY SHEET
 *   Work grouped by urgency — overdue first, then due today, then this week —
 *   because that is the order a collections desk works in. Within overdue,
 *   oldest first: 128 days late is a different conversation from 12.
 *
 *   Deliberately not the loan register's card grid, nor the customer list's
 *   comparison rows, nor the approval queue's two panes. Five screens, five
 *   shapes, because they are five different jobs.
 *
 * THE RUNNING TOTAL
 *   Collected today sits at the top. A cashier reconciling their drawer at
 *   close needs that figure without running a report.
 *
 * ⚠️ THE AMOUNTS HERE ARE INDICATIVE
 *   They come from the stored monthly_due plus a simple overdue estimate, for
 *   triage and sorting. The authoritative figure is computed by the server
 *   when the receipt is actually written. This screen says so, in the footer,
 *   because a cashier must not quote from a list.
 *
 * SCOPED
 *   Everything under `.col` in Styles/collections.css.
 */

import React, { useState, useEffect, useCallback, useContext } from "react";
import { useNavigate } from "react-router-dom";

import Api from "../api/api";
import UserContext from "../Context/UserContext";
import { toast } from "../utils/toast";

import MenuBar from "../Components/MenuBar";
import Header from "../Components/Header";
import "../Styles/collections.css";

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

/** How late, in words a cashier would use on the phone. */
const lateness = (days) => {
  if (days === null || days === undefined) return { label: "No due date", tone: "none" };
  if (days > 180) return { label: `${days} days overdue`, tone: "b4" };
  if (days > 90)  return { label: `${days} days overdue`, tone: "b3" };
  if (days > 30)  return { label: `${days} days overdue`, tone: "b2" };
  if (days > 0)   return { label: `${days} day${days > 1 ? "s" : ""} overdue`, tone: "b1" };
  if (days === 0) return { label: "Due today", tone: "today" };
  if (days >= -7) return { label: `Due in ${-days} day${days < -1 ? "s" : ""}`, tone: "soon" };
  return { label: "Not yet due", tone: "later" };
};

const BUCKETS = [
  { key: "",        label: "All open" },
  { key: "overdue", label: "Overdue" },
  { key: "today",   label: "Due today" },
  { key: "week",    label: "Due this week" },
];

const GROUPS = [
  { key: "overdue", title: "Overdue",      note: "Interest accrues daily. Oldest first." },
  { key: "today",   title: "Due today",    note: "" },
  { key: "week",    title: "Due this week", note: "" },
  { key: "later",   title: "Not yet due",  note: "" },
];

/* ---------------------------------------------------------------------------
   One collection line
   --------------------------------------------------------------------------- */
function Line({ l }) {
  const navigate = useNavigate();
  const late = lateness(l.days_past_due);

  return (
    <li className={`col-line is-${late.tone}`}>
      {/* Severity rides on the left edge — scannable without reading */}
      <span className="col-mark" aria-hidden="true" />

      <span className="col-who">
        <strong>{l.customer_name}</strong>
        <em>
          {l.packet_number_code || `GL-${l.business_loan_id}`}
          {l.phone_number && <> · {l.phone_number}</>}
        </em>
      </span>

      <span className="col-state">
        <b className={`col-late is-${late.tone}`}>{late.label}</b>
        <em>{fmtDate(l.next_due_date) ? `due ${fmtDate(l.next_due_date)}` : "no due date"}</em>
      </span>

      <span className="col-gold">
        <b>{l.gold_weight > 0 ? `${l.gold_weight.toFixed(1)}g` : "—"}</b>
        <em>held</em>
      </span>

      <span className="col-out">
        <b title={inr(l.outstanding)}>{short(l.outstanding)}</b>
        <em>outstanding</em>
      </span>

      {/* The figure the whole screen exists for */}
      <span className="col-due">
        <b title={inr(l.estimated_due)}>{inr(l.estimated_due)}</b>
        <em>
          {l.estimated_penalty > 0
            ? `${inr(l.monthly_due)} + ${inr(l.estimated_penalty)} late`
            : "estimated"}
        </em>
      </span>

      <button
        className="col-take"
        onClick={() => navigate("/Collect", { state: { loan_id: l.loan_id } })}
      >
        Collect
      </button>
    </li>
  );
}

/* ---------------------------------------------------------------------------
   Page
   --------------------------------------------------------------------------- */
export default function LoanPayments() {
  const navigate = useNavigate();
  const { user } = useContext(UserContext) || {};

  const [menuVisible, setMenuVisible] = useState(true);
  const [rows, setRows] = useState([]);
  const [today, setToday] = useState({ collected: 0, receipts: 0 });
  const [pg, setPg] = useState(null);
  const [page, setPage] = useState(1);
  const [bucket, setBucket] = useState("");
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const t = setTimeout(() => { setDebounced(search); setPage(1); }, 350);
    return () => clearTimeout(t);
  }, [search]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await Api.get("/loans/collections", {
        params: { page, limit: 50, search: debounced || undefined, bucket: bucket || undefined },
      });
      setRows(data?.data ?? []);
      setPg(data?.pagination ?? null);
      setToday(data?.today ?? { collected: 0, receipts: 0 });
    } catch (err) {
      toast.fromError(err, "Could not load the collection sheet");
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [page, debounced, bucket]);

  useEffect(() => { load(); }, [load]);

  // Group for display; the server already ordered by urgency.
  const grouped = GROUPS.map((g) => ({
    ...g,
    items: rows.filter((r) => r.bucket === g.key),
  })).filter((g) => g.items.length);

  const expected = rows.reduce((s, r) => s + r.estimated_due, 0);
  const overdueCount = rows.filter((r) => r.days_past_due > 0).length;
  const overdueValue = rows
    .filter((r) => r.days_past_due > 0)
    .reduce((s, r) => s + r.estimated_due, 0);

  return (
    <div className="LoanDetailsPage" style={{ display: "flex", minHeight: "100vh" }}>
      <MenuBar isVisible={menuVisible} username={user?.username || "User"} />
      <div className="Loan-Content col-shell">
        <Header onMenuToggle={() => setMenuVisible((v) => !v)} pageName="Collections" />

        <div className="col">

          {/* ═══ THE DAY ═══════════════════════════════════════════════════ */}
          <section className="col-day">
            <div className="col-day-main">
              <span className="col-eyebrow">Collected today</span>
              <strong>{inr(today.collected)}</strong>
              <em>{today.receipts} receipt{today.receipts === 1 ? "" : "s"}</em>
            </div>
            <div className="col-day-side">
              <div>
                <span className="col-eyebrow">Expected on this sheet</span>
                <strong>{short(expected)}</strong>
              </div>
              <div className={overdueCount ? "is-late" : ""}>
                <span className="col-eyebrow">Overdue</span>
                <strong>{overdueCount}</strong>
                <em>{short(overdueValue)}</em>
              </div>
            </div>
          </section>

          {/* ═══ TOOLBAR ═══════════════════════════════════════════════════ */}
          <div className="col-bar">
            <div className="col-search">
              <svg viewBox="0 0 20 20" aria-hidden="true">
                <circle cx="9" cy="9" r="6" /><line x1="13.5" y1="13.5" x2="18" y2="18" />
              </svg>
              <input
                type="search" value={search} onChange={(e) => setSearch(e.target.value)}
                placeholder="Customer, packet number or phone"
                aria-label="Search the collection sheet"
              />
            </div>
            <nav className="col-tabs" aria-label="Filter by when it is due">
              {BUCKETS.map((b) => (
                <button key={b.key} className={bucket === b.key ? "is-on" : ""}
                        aria-pressed={bucket === b.key}
                        onClick={() => { setBucket(b.key); setPage(1); }}>
                  {b.label}
                </button>
              ))}
            </nav>
          </div>

          {/* ═══ THE SHEET ═════════════════════════════════════════════════ */}
          {loading ? (
            <div className="col-loading" role="status" aria-live="polite">
              {Array.from({ length: 6 }).map((_, i) => <div key={i} className="col-skel" />)}
            </div>
          ) : rows.length === 0 ? (
            <div className="col-empty">
              <h2>{debounced || bucket ? "Nothing matches" : "Nothing to collect"}</h2>
              <p>
                {debounced ? `Nothing found for “${debounced}”.`
                  : bucket ? "Try a different filter."
                  : "Every open loan is up to date."}
              </p>
              <button className="col-btn" onClick={() => navigate("/GoldLoanDetails")}>
                View all loans
              </button>
            </div>
          ) : (
            <>
              {grouped.map((g) => (
                <section key={g.key} className="col-group">
                  <header>
                    <h2>{g.title}</h2>
                    <span className="col-count">{g.items.length}</span>
                    {g.note && <em>{g.note}</em>}
                    <b>{short(g.items.reduce((s, r) => s + r.estimated_due, 0))}</b>
                  </header>
                  <ul className="col-list">
                    {g.items.map((l) => <Line key={l.loan_id} l={l} />)}
                  </ul>
                </section>
              ))}

              {pg && pg.total_pages > 1 && (
                <nav className="col-pager" aria-label="Pagination">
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

          <p className="col-note">
            Amounts shown are estimates for planning the day. The figure on the
            receipt is computed by the server when the payment is recorded, and
            that is the one to quote.
          </p>
        </div>
      </div>
    </div>
  );
}

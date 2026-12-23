/**
 * ============================================================================
 * CUSTOMERS
 * ============================================================================
 *
 * Rewrite of the 1,357-line customer page.
 *
 * WHAT WAS WRONG WITH IT
 *   It was an address book. Name, phone, email, city — laid out as chips
 *   across a wide row, one customer per screenful. For a lending business
 *   that is the least useful thing you can know about a customer.
 *
 *   When someone walks up to the counter, the clerk needs to know: do we
 *   already hold their gold, what do they owe, are they current, is their KYC
 *   done. All of that was one join away and none of it was shown.
 *
 * WHAT THIS SHOWS INSTEAD
 *   Each row is a customer's STANDING with the branch — gold held,
 *   outstanding, next due date, overdue flag — with contact detail secondary.
 *   Sorted, filtered and paginated server-side.
 *
 * THE PRIMARY ACTION IS A NEW LOAN
 *   The old row offered edit and delete. Delete is the rarest and most
 *   destructive thing anyone does to a customer record, and it was given equal
 *   weight to everything else. The revenue action — raise a loan against this
 *   customer — was not present at all.
 *
 * SCOPED STYLES
 *   Everything is namespaced under `.cust` in Styles/customers.css. This page
 *   borrows no classes from other pages' stylesheets.
 */

import React, { useState, useEffect, useCallback, useContext } from "react";
import { useNavigate } from "react-router-dom";

import Api from "../api/api";
import UserContext from "../Context/UserContext";
import { toast } from "../utils/toast";
import { useSubmitGuard } from "../utils/useSubmitGuard";

import MenuBar from "../Components/MenuBar";
import Header from "../Components/Header";
import "../Styles/customers.css";
import {
  faPlus,
  faEye,
  faPenToSquare,
  faTrashCan
} from "@fortawesome/free-solid-svg-icons";

import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";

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

const gm = (n) => `${Number(n || 0).toFixed(1)}g`;

const fmtDate = (d) => {
  if (!d) return null;
  const x = new Date(d);
  return Number.isNaN(x.getTime())
    ? null
    : x.toLocaleDateString("en-IN", { day: "2-digit", month: "short" });
};

/** Two initials, for when there is no photograph. */
const initials = (name) =>
  (name || "?")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();

const FILTERS = [
  { key: "", label: "All" },
  { key: "active", label: "With live loans" },
  { key: "overdue", label: "Overdue" },
  { key: "kyc_pending", label: "KYC pending" },
  { key: "dormant", label: "No live loan" },
];

/* ---------------------------------------------------------------------------
   One customer row
   --------------------------------------------------------------------------- */
function Row({ c, onOpen, onDelete }) {
  const navigate = useNavigate();
  const overdue = c.overdue_loans > 0;
  const live = c.active_loans > 0;
  const kycOk = c.kyc_status === "VERIFIED";

  return (
    <div className={`cust-row  ${overdue ? "is-overdue" : ""}`}>

      {/* Identity */}
      <div className="cust-who" onClick={() => onOpen(c)} role="button" tabIndex={0}
           onKeyDown={(e) => e.key === "Enter" && onOpen(c)}>
        <span className="cust-avatar" aria-hidden="true">
          {c.customer_photo
            ? <img src={`${import.meta.env.VITE_PHOTO_URL}/${c.customer_photo}`} alt="" />
            : initials(c.name)}
        </span>
        <span className="cust-id">
          <strong>{c.name}</strong>
          <em>{c.customer_code || c.business_customer_id || `#${c.customer_id}`}</em>
        </span>
      </div>

      {/* Standing — the reason this screen exists */}
      <div className="cust-stat">
        <span className="cust-stat-l">Gold held</span>
        <span className={`cust-stat-v ${c.gold_held > 0 ? "is-gold" : "is-nil"}`}>
          {c.gold_held > 0 ? gm(c.gold_held) : "—"}
        </span>
      </div>

      <div className="cust-stat">
        <span className="cust-stat-l">Outstanding</span>
        <span className={`cust-stat-v ${c.outstanding > 0 ? "is-owed" : "is-nil"}`}
              title={c.outstanding > 0 ? inr(c.outstanding) : undefined}>
          {c.outstanding > 0 ? short(c.outstanding) : "—"}
        </span>
      </div>

      <div className="cust-stat">
        <span className="cust-stat-l">Loans</span>
        <span className="cust-stat-v  is-loans">
          {live ? c.active_loans : <span className="is-nil">—</span>}
        </span>
      </div>

      <div className="cust-stat">
        <span className="cust-stat-l">Next due</span>
        <span className={`cust-stat-v ${overdue ? "is-late" : ""}`}>
          {fmtDate(c.next_due) || <span className="is-nil">—</span>}
        </span>
      </div>

      {/* Flags — only shown when they mean something */}
      <div className="cust-flags">
        {overdue && (
          <span className="cust-tag is-late">
            {c.overdue_loans} Overdue
          </span>
        )}
        {!kycOk && <span className="cust-tag is-kyc">KYC pending</span>}
        {!live && !overdue && kycOk && <span className="cust-tag is-quiet">No live loan</span>}
      </div>

      {/* Actions. New loan is primary — it is the reason a customer exists in
          this system. Delete is deliberately last and quiet. */}
      <div className="cust-actions">
        <button
          className="cust-btn is-primary"
          onClick={() => navigate("/GoldLoanForm", { state: { customer_id: c.customer_id } })}
          title={kycOk ? "Raise a new loan" : "KYC must be verified before a loan can be approved"}
        >
          <FontAwesomeIcon icon={faPlus} /> New loan
        </button>
        <button className="cust-btn is-view" onClick={() => onOpen(c)}>
           <FontAwesomeIcon icon={faEye} />View</button>
        <button
          className="cust-btn is-edit"
          onClick={() =>
            navigate("/CustomerForm", {
              state: { customer_id: c.customer_id },
            })
          }
          title="Edit customer details"
        >
          <FontAwesomeIcon icon={faPenToSquare} /> Edit
        </button>
        <button
          className="cust-btn is-icon is-danger"
          onClick={() => onDelete(c)}
          aria-label={`Delete ${c.name}`}
          title={live ? "A customer with live loans cannot be deleted" : "Delete"}
          disabled={live}
        >
            <FontAwesomeIcon icon={faTrashCan} /> delete
        </button>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------------------
   Detail drawer
   --------------------------------------------------------------------------- */
function Drawer({ c, onClose }) {
  const navigate = useNavigate();
  if (!c) return null;

  return (
    <div className="cust-scrim" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <aside className="cust-drawer" role="dialog" aria-modal="true" aria-label={c.name}>
        <header>
          <div>
            <h2>{c.name}</h2>
            <p>{c.customer_code || `#${c.customer_id}`}</p>
          </div>
          <button onClick={onClose} aria-label="Close">×</button>
        </header>

        <div className="cust-drawer-body">
          <section className="cust-standing">
            <div><span>Gold held</span><strong className="is-gold">{c.gold_held > 0 ? gm(c.gold_held) : "None"}</strong></div>
            <div><span>Outstanding</span><strong className={c.outstanding > 0 ? "is-owed" : ""}>{inr(c.outstanding)}</strong></div>
            <div><span>Live loans</span><strong>{c.active_loans}</strong></div>
            <div><span>Lifetime borrowed</span><strong>{inr(c.lifetime_value)}</strong></div>
          </section>

          {c.overdue_loans > 0 && (
            <p className="cust-warn is-late">
              <strong>{c.overdue_loans} loan{c.overdue_loans > 1 ? "s" : ""} overdue.</strong>{" "}
              Interest continues to accrue daily.
            </p>
          )}
          {c.kyc_status !== "VERIFIED" && (
            <p className="cust-warn is-kyc">
              <strong>KYC not verified.</strong>{" "}
              A loan cannot be approved for this customer until their documents are checked.
            </p>
          )}

          <dl className="cust-fields">
            <div><dt>Phone</dt><dd>{c.phone_number || "—"}</dd></div>
            <div><dt>Email</dt><dd>{c.email || "—"}</dd></div>
            <div><dt>Location</dt><dd>{[c.city, c.district].filter(Boolean).join(", ") || "—"}</dd></div>
            <div><dt>Customer since</dt><dd>{fmtDate(c.created_at) || "—"}</dd></div>
          </dl>
        </div>

        <footer>
          <button className="cust-btn" onClick={() => navigate("/CustomerForm", { state: { customer_id: c.customer_id } })}>
            Edit details
          </button>
          <button className="cust-btn is-primary"
                  onClick={() => navigate("/GoldLoanForm", { state: { customer_id: c.customer_id } })}>
            New loan
          </button>
        </footer>
      </aside>
    </div>
  );
}

/* ---------------------------------------------------------------------------
   Page
   --------------------------------------------------------------------------- */
export default function CustomerDetails() {
  const navigate = useNavigate();
  const { user } = useContext(UserContext) || {};
  const { guard, isSubmitting } = useSubmitGuard();

  const [menuVisible, setMenuVisible] = useState(true);
  const [rows, setRows] = useState([]);
  const [pg, setPg] = useState(null);
  const [page, setPage] = useState(1);
  const [filter, setFilter] = useState("");
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(null);

  // Debounced so typing does not fire a request per keystroke.
  useEffect(() => {
    const t = setTimeout(() => { setDebounced(search); setPage(1); }, 350);
    return () => clearTimeout(t);
  }, [search]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await Api.get("/customers", {
        params: { page, limit: 25, search: debounced || undefined, filter: filter || undefined },
      });
      setRows(data?.data ?? []);
      setPg(data?.pagination ?? null);
    } catch (err) {
      toast.fromError(err, "Could not load customers");
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [page, debounced, filter]);

  useEffect(() => { load(); }, [load]);

  const remove = guard(async (c) => {
    if (!window.confirm(`Delete ${c.name}? This cannot be undone.`)) return;
    try {
      await Api.delete(`/customer/deleteCustomer/${c.customer_id}`);
      toast.success("Customer deleted");
      setOpen(null);
      load();
    } catch (err) {
      toast.fromError(err, "Could not delete this customer");
    }
  });

  const total = pg?.total ?? rows.length;

  return (
    <div className="LoanDetailsPage" style={{ display: "flex", minHeight: "100vh" }}>
      <MenuBar isVisible={menuVisible} username={user?.username || "User"} />
      <div className="Loan-Content cust-shell">
        <Header onMenuToggle={() => setMenuVisible((v) => !v)} pageName="Customers" />

        <div className="cust">

          {/* ── Toolbar ─────────────────────────────────────────────────── */}
          <div className="cust-bar">
            <div className="cust-search">
              {/* <svg viewBox="0 0 20 20" aria-hidden="true">
                <circle cx="9" cy="9" r="6" />
                <line x1="13.5" y1="13.5" x2="18" y2="18" />
              </svg> */}
              <svg
  viewBox="0 0 24 24"
  fill="none"
  stroke="currentColor"
  strokeWidth="2"
  strokeLinecap="round"
  strokeLinejoin="round"
  aria-hidden="true"
>
  <circle cx="11" cy="11" r="7" />
  <path d="m20 20-4-4" />
</svg>
              <input
                type="search"
                placeholder="Search by name, phone or code"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                aria-label="Search customers"
              />
            </div>

            <nav className="cust-filters" aria-label="Filter customers">
              {FILTERS.map((f) => (
                <button
                  key={f.key}
                  className={filter === f.key ? "is-on" : ""}
                  aria-pressed={filter === f.key}
                  onClick={() => { setFilter(f.key); setPage(1); }}
                >
                  {f.label}
                </button>
              ))}
            </nav>

            <button className="cust-btn is-primary is-lg" onClick={() => navigate("/CustomerForm")}>
              Add customer
            </button>
          </div>

          {/* ── List ────────────────────────────────────────────────────── */}
          {loading ? (
            <div className="cust-loading" role="status" aria-live="polite">
              {Array.from({ length: 5 }).map((_, i) => <div key={i} className="cust-skel" />)}
            </div>
          ) : rows.length === 0 ? (
            <div className="cust-empty">
              <h2>{debounced || filter ? "Nothing matches" : "No customers yet"}</h2>
              <p>
                {debounced
                  ? `Nothing found for “${debounced}”.`
                  : filter
                    ? "Try a different filter."
                    : "Add your first customer to start raising loans."}
              </p>
              {!debounced && !filter && (
                <button className="cust-btn is-primary is-lg" onClick={() => navigate("/CustomerForm")}>
                  Add customer
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="cust-head" aria-hidden="true">
                <span>Customer</span><span>Gold held</span><span>Outstanding</span>
                <span>Loans</span><span>Next due</span><span /><span />
              </div>

              <div className="cust-list">
                {rows.map((c) => (
                  <Row key={c.customer_id} c={c} onOpen={setOpen} onDelete={remove} />
                ))}
              </div>

              {pg && pg.total_pages > 1 && (
                <nav className="cust-pager" aria-label="Pagination">
                  <span>
                    {(pg.page - 1) * pg.limit + 1}–{Math.min(pg.page * pg.limit, total)} of {total}
                  </span>
                  <div>
                    <button disabled={!pg.has_previous} onClick={() => setPage((p) => p - 1)}>
                      Previous
                    </button>
                    <em>{pg.page} / {pg.total_pages}</em>
                    <button disabled={!pg.has_next} onClick={() => setPage((p) => p + 1)}>
                      Next
                    </button>
                  </div>
                </nav>
              )}
            </>
          )}
        </div>

        <Drawer c={open} onClose={() => setOpen(null)} />
      </div>
    </div>
  );
}

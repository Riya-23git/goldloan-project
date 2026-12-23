// /**
//  * ============================================================================
//  * BRANCH DASHBOARD
//  * ============================================================================
//  *
//  * What a gold loan branch manager opens at 9am.
//  *
//  * THE ORDERING IS THE DESIGN
//  *   Top row is what needs a decision today — approvals waiting, money overdue.
//  *   Second is the position: what we hold, what we are owed, how exposed we are.
//  *   Then aging, collections, and trend.
//  *
//  *   Not ordered by what looks impressive. A manager scanning this for five
//  *   seconds should come away knowing whether today is normal or not.
//  *
//  * WHY THE COLOUR IS WHAT IT IS
//  *   Gold is reserved for the vault — collateral held. Red is money at risk.
//  *   Green is money received. Every colour carries meaning and none is
//  *   decoration: on a screen full of figures, decorative colour destroys the
//  *   usefulness of colour as a signal.
//  *
//  * SELF-CONTAINED
//  *   All styling lives in Styles/dashboard.css under the `.dash` namespace and
//  *   is imported here. This page borrows no classes from other pages'
//  *   stylesheets — that borrowing is what broke Master Setup and Branch Details
//  *   when route-level code splitting landed.
//  */

// import React, { useState, useEffect, useContext } from "react";
// import { useNavigate } from "react-router-dom";

// import Api from "../api/api";
// import UserContext from "../Context/UserContext";
// import { toast } from "../utils/toast";

// import MenuBar from "../Components/MenuBar";
// import Header from "../Components/Header";
// import "../Styles/DashBoard.css";

// /* ---------------------------------------------------------------------------
//    Formatting
//    ---------------------------------------------------------------------------
//    Indian grouping, with lakh/crore abbreviation on headline figures. A manager
//    reads "42.3L" faster than "42,30,000"; the exact figure is on hover.
//    --------------------------------------------------------------------------- */
// const inr = (n) =>
//   `₹${Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;

// const short = (n) => {
//   const v = Number(n || 0);
//   if (Math.abs(v) >= 1e7) return `₹${(v / 1e7).toFixed(2)}Cr`;
//   if (Math.abs(v) >= 1e5) return `₹${(v / 1e5).toFixed(2)}L`;
//   if (Math.abs(v) >= 1e3) return `₹${(v / 1e3).toFixed(1)}K`;
//   return `₹${v.toFixed(2)}`;  // #66 show paise on money
// };

// const grams = (n) => {
//   const v = Number(n || 0);
//   return v >= 1000 ? `${(v / 1000).toFixed(3)} kg` : `${v.toFixed(1)} g`;
// };

// /* ---------------------------------------------------------------------------
//    Sparkline — plain SVG. A charting library for 14 points on one axis costs
//    ~200KB to draw a line.
//    --------------------------------------------------------------------------- */
// function Spark({ points = [], accent = "gold" }) {
//   if (!points || points.length < 2) {
//     return <div className="dash-spark-empty">Not enough history yet</div>;
//   }
//   const vals = points.map((p) => Number(p.value || 0));
//   const max = Math.max(...vals, 1);
//   const w = 100;
//   const h = 30;
//   const path = vals
//     .map((v, i) =>
//       `${i === 0 ? "M" : "L"}${((i / (vals.length - 1)) * w).toFixed(2)},${(h - (v / max) * h).toFixed(2)}`)
//     .join(" ");

//   return (
//     <svg className={`dash-spark is-${accent}`} viewBox={`0 0 ${w} ${h}`}
//          preserveAspectRatio="none" role="img"
//          aria-label={`Trend over the last ${points.length} days`}>
//       <defs>
//         <linearGradient id="sparkGold" x1="0" y1="0" x2="0" y2="1">
//           <stop offset="0%" stopColor="#C9973D" stopOpacity=".28" />
//           <stop offset="100%" stopColor="#C9973D" stopOpacity="0" />
//         </linearGradient>
//         <linearGradient id="sparkGreen" x1="0" y1="0" x2="0" y2="1">
//           <stop offset="0%" stopColor="#1E7A46" stopOpacity=".24" />
//           <stop offset="100%" stopColor="#1E7A46" stopOpacity="0" />
//         </linearGradient>
//       </defs>
//       <path className="dash-spark-fill" d={`${path} L${w},${h} L0,${h} Z`} />
//       <path className="dash-spark-line" d={path} vectorEffect="non-scaling-stroke" />
//     </svg>
//   );
// }

// /* ---------------------------------------------------------------------------
//    Exposure arc
//    ---------------------------------------------------------------------------
//    A dial, not a bar. The question is "how far through the permitted range are
//    we", and an arc answers that at a glance; a bar reads as "how much of a
//    total", which is a different question.

//    The tick at 75% is the RBI floor for the largest loans. It is drawn in the
//    colour of consequence because crossing it is a compliance matter, not a
//    style preference.
//    --------------------------------------------------------------------------- */
// function ExposureArc({ percent }) {
//   const R = 46;
//   const CX = 60;
//   const CY = 56;
//   const arc = Math.PI * R;                          // half-circle length
//   const pct = Math.max(0, Math.min(100, percent));
//   const offset = arc - (pct / 100) * arc;

//   // 75% along a semicircle, measured from the left end.
//   const tickAngle = Math.PI - (75 / 100) * Math.PI;
//   const tx1 = CX + Math.cos(tickAngle) * (R - 8);
//   const ty1 = CY - Math.sin(tickAngle) * (R - 8);
//   const tx2 = CX + Math.cos(tickAngle) * (R + 8);
//   const ty2 = CY - Math.sin(tickAngle) * (R + 8);

//   return (
//     <svg className="dash-arc" viewBox="0 0 120 68" aria-hidden="true">
//       <defs>
//         <linearGradient id="dashGrad" x1="0" y1="0" x2="1" y2="0">
//           <stop offset="0%" stopColor="#DEB864" />
//           <stop offset="100%" stopColor="#A97826" />
//         </linearGradient>
//       </defs>
//       <path className="dash-arc-bg"
//             d={`M ${CX - R} ${CY} A ${R} ${R} 0 0 1 ${CX + R} ${CY}`} />
//       <path className="dash-arc-fill"
//             d={`M ${CX - R} ${CY} A ${R} ${R} 0 0 1 ${CX + R} ${CY}`}
//             strokeDasharray={arc} strokeDashoffset={offset} />
//       <line className="dash-arc-tick" x1={tx1} y1={ty1} x2={tx2} y2={ty2} />
//     </svg>
//   );
// }

// /* ---------------------------------------------------------------------------
//    Page
//    --------------------------------------------------------------------------- */
// export default function DashBoard() {
//   const navigate = useNavigate();
//   const { user } = useContext(UserContext) || {};
//   const [menuVisible, setMenuVisible] = useState(true);
//   const [d, setD] = useState(null);
//   const [loading, setLoading] = useState(true);

//   useEffect(() => {
//     let cancelled = false;
//     (async () => {
//       try {
//         const { data } = await Api.get("/dashboard/overview");
//         if (!cancelled) setD(data?.data ?? null);
//       } catch (err) {
//         if (!cancelled) toast.fromError(err, "Could not load the dashboard");
//       } finally {
//         if (!cancelled) setLoading(false);
//       }
//     })();
//     return () => { cancelled = true; };
//   }, []);

//   const shell = (children) => (
//     <div className="LoanDetailsPage" style={{ display: "flex", minHeight: "100vh" }}>
//       <MenuBar isVisible={menuVisible} username={user?.username || "User"} />
//       <div className="Loan-Content dash-shell">
//         <Header onMenuToggle={() => setMenuVisible((v) => !v)} pageName="Dashboard" />
//         {children}
//       </div>
//     </div>
//   );

//   if (loading) {
//     return shell(
//       <div className="dash">
//         <div className="dash-skeleton" role="status" aria-live="polite">
//           <span className="dash-sr">Loading</span>
//           {Array.from({ length: 4 }).map((_, i) => <div key={i} className="dash-skel" />)}
//         </div>
//       </div>,
//     );
//   }

//   if (!d) {
//     return shell(
//       <div className="dash">
//         <div className="dash-empty">
//           <h2>The dashboard could not be loaded.</h2>
//           <p>Check that the backend is running, then reload the page.</p>
//         </div>
//       </div>,
//     );
//   }

//   const { portfolio, custody, risk, collections, upcoming, pending,
//           trends, mix, branches } = d;

//   const agingMax = Math.max(...risk.aging.map((a) => a.value), 1);

//   // 75% is the RBI floor for the largest loans. Crossing it means at least
//   // some of the book is lent above what the collateral permits.
//   const tone =
//     risk.exposure_percent >= 75 ? "bad"
//     : risk.exposure_percent >= 65 ? "warn"
//     : "good";

//   return shell(
//     <div className="dash">

//       {/* ═══ NEEDS ATTENTION ═══════════════════════════════════════════════
//           First, because this is why the page is open. Every tile navigates to
//           the work it represents — a figure you cannot click is anxiety, not
//           information. */}
//       <section className="dash-alerts" aria-label="Needs attention">
//         <button className="dash-alert is-pending" onClick={() => navigate("/LoanApproval")}>
//           <span className="dash-alert-n">{pending.count}</span>
//           <span className="dash-alert-l">Awaiting approval</span>
//           <span className="dash-alert-s">{short(pending.value)} held up</span>
//         </button>

//         <button className="dash-alert is-overdue" onClick={() => navigate("/Reports/overdue")}>
//           <span className="dash-alert-n">{risk.overdue_count}</span>
//           <span className="dash-alert-l">Overdue loans</span>
//           <span className="dash-alert-s">{short(risk.overdue_value)} · {risk.overdue_share}% of book</span>
//         </button>

//         <button className="dash-alert is-due" onClick={() => navigate("/Reports/upcoming-emi")}>
//           <span className="dash-alert-n">{upcoming.due_7d}</span>
//           <span className="dash-alert-l">Due this week</span>
//           <span className="dash-alert-s">{short(upcoming.due_7d_value)} expected</span>
//         </button>

//         <button className="dash-alert is-collected" onClick={() => navigate("/Payments")}>
//           <span className="dash-alert-n">{short(collections.today)}</span>
//           <span className="dash-alert-l">Collected today</span>
//           <span className="dash-alert-s">{collections.today_receipts} receipts</span>
//         </button>
//       </section>

//       {/* ═══ POSITION ══════════════════════════════════════════════════════ */}
//       <section className="dash-position">

//         {/* The vault. The one place gold is used, because this IS the gold. */}
//         <article className="dash-vault">
//           <span className="dash-eyebrow">In the vault</span>
//           <h2 className="dash-h">Gold held as collateral</h2>

//           <div className="dash-hero">
//             <span className="dash-hero-n">{grams(custody.net_weight)}</span>
//             <span className="dash-hero-s">net weight · {custody.items} items</span>
//           </div>

//           <dl className="dash-grid">
//             <div><dt>Appraised value</dt><dd title={inr(custody.appraised_value)}>{short(custody.appraised_value)}</dd></div>
//             <div><dt>Gross weight</dt><dd>{grams(custody.gross_weight)}</dd></div>
//             <div><dt>Securing</dt><dd>{portfolio.open_loans} loans</dd></div>
//           </dl>
//         </article>

//         {/* The book */}
//         <article className="dash-book">
//           <span className="dash-eyebrow">Money out</span>
//           <h2 className="dash-h">Portfolio</h2>

//           <div className="dash-hero">
//             <span className="dash-hero-n" title={inr(portfolio.outstanding)}>
//               {short(portfolio.outstanding)}
//             </span>
//             <span className="dash-hero-s">outstanding principal</span>
//           </div>

//           <dl className="dash-grid">
//             <div><dt>Disbursed</dt><dd title={inr(portfolio.disbursed)}>{short(portfolio.disbursed)}</dd></div>
//             <div><dt>Repaid</dt><dd className="is-good" title={inr(portfolio.repaid)}>{short(portfolio.repaid)}</dd></div>
//             <div><dt>Avg ticket</dt><dd>{short(portfolio.avg_ticket)}</dd></div>
//             <div><dt>Avg rate</dt><dd>{portfolio.avg_rate.toFixed(1)}%</dd></div>
//           </dl>
//         </article>

//         {/* Exposure — the number nobody was showing */}
//         <article className={`dash-risk is-${tone}`}>
//           <span className="dash-eyebrow">Risk</span>
//           <h2 className="dash-h">Exposure against collateral</h2>

//           <div className="dash-gauge" role="meter"
//                aria-valuenow={risk.exposure_percent} aria-valuemin={0} aria-valuemax={100}
//                aria-label={`Advance is ${risk.exposure_percent} percent of appraised value`}>
//             <ExposureArc percent={risk.exposure_percent} />
//             <div>
//               <span className="dash-gauge-v">{risk.exposure_percent}%</span>
//               <span className="dash-gauge-cap">of appraised value lent</span>
//             </div>
//           </div>

//           {/* The stress test. Gold moves; this says what happens when it does. */}
//           <p className="dash-stress">
//             If gold falls <strong>15%</strong>, exposure becomes{" "}
//             <strong className={risk.exposure_after_15pct_drop >= 75 ? "is-bad" : ""}>
//               {risk.exposure_after_15pct_drop}%
//             </strong>
//             {risk.exposure_after_15pct_drop >= 75 && " — part of the book would be over-lent."}
//           </p>

//           <dl className="dash-grid">
//             <div><dt>Headroom at 75%</dt><dd title={inr(risk.headroom)}>{short(risk.headroom)}</dd></div>
//             <div><dt>Overdue share</dt>
//                  <dd className={risk.overdue_share > 10 ? "is-bad" : ""}>{risk.overdue_share}%</dd></div>
//           </dl>
//         </article>
//       </section>

//       {/* ═══ AGING · COLLECTIONS · DISBURSALS ══════════════════════════════ */}
//       <section className="dash-lower">

//         <article className="dash-card">
//           <header><h2 className="dash-h">Overdue, by age</h2>
//             <span className="dash-note">{short(risk.overdue_value)} total</span></header>

//           {risk.overdue_count === 0 ? (
//             <p className="dash-clear">Nothing overdue. Every loan is current.</p>
//           ) : (
//             <ul className="dash-aging">
//               {risk.aging.map((b, i) => (
//                 <li key={b.bucket} className={`is-b${i + 1}`}>
//                   <span className="dash-aging-l">{b.bucket}</span>
//                   <span className="dash-aging-bar">
//                     <span style={{ width: `${(b.value / agingMax) * 100}%` }} />
//                   </span>
//                   <span className="dash-aging-n">{b.count}</span>
//                   <span className="dash-aging-v" title={inr(b.value)}>{short(b.value)}</span>
//                 </li>
//               ))}
//             </ul>
//           )}
//           <p className="dash-foot">
//             Past 180 days is auction territory — those need a decision, not a call.
//           </p>
//         </article>

//         <article className="dash-card">
//           <header><h2 className="dash-h">Collections</h2>
//             <span className="dash-note">this month</span></header>

//           <div className="dash-mid" title={inr(collections.month)}>{short(collections.month)}</div>
//           <Spark points={trends.collection} accent="green" />

//           <dl className="dash-split">
//             <div><dt>Interest</dt><dd title={inr(collections.month_interest)}>{short(collections.month_interest)}</dd></div>
//             <div><dt>Penalties</dt><dd title={inr(collections.month_penalty)}>{short(collections.month_penalty)}</dd></div>
//           </dl>
//         </article>

//         <article className="dash-card">
//           <header><h2 className="dash-h">Disbursals</h2>
//             <span className="dash-note">last 14 days</span></header>

//           <div className="dash-mid">
//             {trends.disbursal.reduce((s, x) => s + x.loans, 0)}<small> loans</small>
//           </div>
//           <Spark points={trends.disbursal} accent="gold" />

//           <dl className="dash-split">
//             {mix.length ? mix.map((m) => (
//               <div key={m.type}><dt>{m.label}</dt><dd>{m.loans}</dd></div>
//             )) : <div><dt>No open loans</dt><dd>—</dd></div>}
//           </dl>
//         </article>
//       </section>

//       {/* ═══ BRANCHES — only in the tenant-wide view ═══════════════════════ */}
//       {branches && branches.length > 1 && (
//         <section className="dash-card dash-branches">
//           <header><h2 className="dash-h">Branches</h2>
//             <span className="dash-note">by outstanding</span></header>
//           <table>
//             <thead>
//               <tr>
//                 <th>Branch</th><th className="r">Loans</th><th className="r">Outstanding</th>
//                 <th className="r">Collateral</th><th className="r">Exposure</th>
//               </tr>
//             </thead>
//             <tbody>
//               {branches.map((b) => {
//                 const e = b.collateral > 0 ? (b.outstanding / b.collateral) * 100 : 0;
//                 return (
//                   <tr key={b.branch_id}>
//                     <td><strong>{b.name}</strong> <span className="dash-code">{b.code}</span></td>
//                     <td className="r">{b.loans}</td>
//                     <td className="r" title={inr(b.outstanding)}>{short(b.outstanding)}</td>
//                     <td className="r" title={inr(b.collateral)}>{short(b.collateral)}</td>
//                     <td className={`r ${e >= 75 ? "is-bad" : e >= 65 ? "is-warn" : ""}`}>
//                       {e.toFixed(0)}%
//                     </td>
//                   </tr>
//                 );
//               })}
//             </tbody>
//           </table>
//         </section>
//       )}

//       <p className="dash-stamp">
//         As at {new Date(d.generated_at).toLocaleString("en-IN")}. Interest accrued
//         is an estimate for reporting — settle any individual account from the loan
//         itself.
//       </p>
//     </div>,
//   );
// }




/**
 * ============================================================================
 * BRANCH DASHBOARD
 * Responsive Bootstrap layout
 * ============================================================================
 */

import React, { useState, useEffect, useContext } from "react";
import { useNavigate } from "react-router-dom";
import {
  Vault, Wallet, ShieldCheck, Hourglass, HandCoins, Banknote,
  Coins, Scale, Landmark, RefreshCw, Receipt, Percent,
  AlertTriangle, ShieldAlert,
} from "lucide-react";

import Api from "../api/api";
import UserContext from "../Context/UserContext";
import { toast } from "../utils/toast";

import MenuBar from "../Components/MenuBar";
import Header from "../Components/Header";
import "../Styles/DashBoard.css";

/* Formatting */
const inr = (n) =>
  `₹${Number(n || 0).toLocaleString("en-IN", {
    maximumFractionDigits: 0,
  })}`;

const short = (n) => {
  const v = Number(n || 0);
  if (Math.abs(v) >= 1e7) return `₹${(v / 1e7).toFixed(2)}Cr`;
  if (Math.abs(v) >= 1e5) return `₹${(v / 1e5).toFixed(2)}L`;
  if (Math.abs(v) >= 1e3) return `₹${(v / 1e3).toFixed(1)}K`;
  return `₹${v.toFixed(2)}`;
};

const grams = (n) => {
  const v = Number(n || 0);
  return v >= 1000
    ? `${(v / 1000).toFixed(3)} kg`
    : `${v.toFixed(1)} g`;
};

/* Round icon badge used inside the six cards */
const Ico = ({ icon: Icon, tone = "gold" }) => (
  <span className={`dash-ico is-${tone}`} aria-hidden="true">
    <Icon size={16} strokeWidth={2} />
  </span>
);

/* Sparkline */
function Spark({ points = [], accent = "gold" }) {
  // if (!points || points.length < 2) {
  //   return <div className="dash-spark-empty">Not enough history yet</div>;
  // }
const data = points && points.length >= 2 ? points : [{ value: 0 }, { value: 0 }];
const vals = data.map((p) => Number(p.value || 0)); 

// const vals = points.map((p) => Number(p.value || 0));
 
  const max = Math.max(...vals, 1);
  const w = 100;
  const h = 30;

  const path = vals
    .map(
      (v, i) =>
        `${i === 0 ? "M" : "L"}${(
          (i / (vals.length - 1)) *
          w
        ).toFixed(2)},${(h - (v / max) * h).toFixed(2)}`
    )
    .join(" ");

  return (
    <svg
      className={`dash-spark is-${accent}`}
      viewBox={`0 0 ${w} ${h}`}
      preserveAspectRatio="none"
      role="img"
      aria-label={`Trend over the last ${points.length} days`}
    >
      <defs>
        <linearGradient id="sparkGold" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#C9973D" stopOpacity=".28" />
          <stop offset="100%" stopColor="#C9973D" stopOpacity="0" />
        </linearGradient>

        <linearGradient id="sparkGreen" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#1E7A46" stopOpacity=".24" />
          <stop offset="100%" stopColor="#1E7A46" stopOpacity="0" />
        </linearGradient>
      </defs>

      <path className="dash-spark-fill" d={`${path} L${w},${h} L0,${h} Z`} />
      <path
        className="dash-spark-line"
        d={path}
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

/* Exposure arc */
function ExposureArc({ percent }) {
  const R = 46;
  const CX = 60;
  const CY = 56;
  const arc = Math.PI * R;
  const pct = Math.max(0, Math.min(100, percent));
  const offset = arc - (pct / 100) * arc;

  const tickAngle = Math.PI - (75 / 100) * Math.PI;
  const tx1 = CX + Math.cos(tickAngle) * (R - 8);
  const ty1 = CY - Math.sin(tickAngle) * (R - 8);
  const tx2 = CX + Math.cos(tickAngle) * (R + 8);
  const ty2 = CY - Math.sin(tickAngle) * (R + 8);

  return (
    <svg className="dash-arc" viewBox="0 0 120 68" aria-hidden="true">
      <defs>
        <linearGradient id="dashGrad" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#E0A82E" />
          <stop offset="100%" stopColor="#D0323F" />
        </linearGradient>
      </defs>

      <path
        className="dash-arc-bg"
        d={`M ${CX - R} ${CY} A ${R} ${R} 0 0 1 ${CX + R} ${CY}`}
      />

      <path
        className="dash-arc-fill"
        d={`M ${CX - R} ${CY} A ${R} ${R} 0 0 1 ${CX + R} ${CY}`}
        strokeDasharray={arc}
        strokeDashoffset={offset}
      />

      <line
        className="dash-arc-tick"
        x1={tx1}
        y1={ty1}
        x2={tx2}
        y2={ty2}
      />
    </svg>
  );
}

/* Dashboard page */
export default function DashBoard() {
  const navigate = useNavigate();
  const { user } = useContext(UserContext) || {};

  const [menuVisible, setMenuVisible] = useState(true);
  const [d, setD] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const { data } = await Api.get("/dashboard/overview");

        if (!cancelled) {
          setD(data?.data ?? null);
        }
      } catch (err) {
        if (!cancelled) {
          toast.fromError(err, "Could not load the dashboard");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  const shell = (children) => (
    <div
      className="LoanDetailsPage d-flex"
      style={{ minHeight: "100vh" }}
    >
      <MenuBar
        isVisible={menuVisible}
        username={user?.username || "User"}
      />

      <div className="Loan-Content dash-shell flex-grow-1">
        <Header
          onMenuToggle={() => setMenuVisible((v) => !v)}
          pageName="Dashboard"
        />

        {children}
      </div>
    </div>
  );

  if (loading) {
    return shell(
      <div className="dash">
        <div
          className="dash-skeleton"
          role="status"
          aria-live="polite"
        >
          <span className="dash-sr">Loading</span>

          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="dash-skel" />
          ))}
        </div>
      </div>
    );
  }

  if (!d) {
    return shell(
      <div className="dash">
        <div className="dash-empty">
          <h2>The dashboard could not be loaded.</h2>
          <p>Check that the backend is running, then reload the page.</p>
        </div>
      </div>
    );
  }

  const {
    portfolio,
    custody,
    risk,
    collections,
    upcoming,
    pending,
    trends,
    mix,
    branches,
  } = d;

  const agingMax = Math.max(...risk.aging.map((a) => a.value), 1);

  const tone =
    risk.exposure_percent >= 75
      ? "bad"
      : risk.exposure_percent >= 65
        ? "warn"
        : "good";

  return shell(
    <div className="dash container-fluid">

      {/* NEEDS ATTENTION */}
      <section
        className="dash-alerts row g-3 mb-4"
        aria-label="Needs attention"
      >
        <div className="col-12 col-sm-6 col-xl-3">
          <button
            className="dash-alert is-pending w-100 h-100"
            onClick={() => navigate("/LoanApproval")}
          >
            <span className="dash-alert-n">{pending.count}</span>
            <span className="dash-alert-l">Awaiting approval</span>
            <span className="dash-alert-s">
              {short(pending.value)} held up
            </span>
          </button>
        </div>

        <div className="col-12 col-sm-6 col-xl-3">
          <button
            className="dash-alert is-overdue w-100 h-100"
            onClick={() => navigate("/Reports/overdue")}
          >
            <span className="dash-alert-n">{risk.overdue_count}</span>
            <span className="dash-alert-l">Overdue loans</span>
            <span className="dash-alert-s">
              {short(risk.overdue_value)} · {risk.overdue_share}% of book
            </span>
          </button>
        </div>

        <div className="col-12 col-sm-6 col-xl-3">
          <button
            className="dash-alert is-due w-100 h-100"
            onClick={() => navigate("/Reports/upcoming-emi")}
          >
            <span className="dash-alert-n">{upcoming.due_7d}</span>
            <span className="dash-alert-l">Due this week</span>
            <span className="dash-alert-s">
              {short(upcoming.due_7d_value)} expected
            </span>
          </button>
        </div>

        <div className="col-12 col-sm-6 col-xl-3">
          <button
            className="dash-alert is-collected w-100 h-100"
            onClick={() => navigate("/Payments")}
          >
            <span className="dash-alert-n">
              {short(collections.today)}
            </span>
            <span className="dash-alert-l">Collected today</span>
            <span className="dash-alert-s">
              {collections.today_receipts} receipts
            </span>
          </button>
        </div>
      </section>

      {/* POSITION */}
      <section className="dash-position row g-3 mb-4">

        {/* VAULT */}
        <div className="col-12 col-lg-6 col-xl-4">
          <article className="dash-vault h-100">
            <span className="dash-eyebrow">
              <Ico icon={Vault} tone="gold" /> In the vault
            </span>
            <h2 className="dash-h">Gold held as collateral</h2>

            <div className="dash-hero">
              <span className="dash-hero-n">
                {grams(custody.net_weight)}
              </span>
              <span className="dash-hero-s">
                net weight · {custody.items} items
              </span>
            </div>

            <dl className="dash-grid">
              <div>
                <Ico icon={Coins} tone="gold" />
                <dt>Appraised value</dt>
                <dd title={inr(custody.appraised_value)}>
                  {short(custody.appraised_value)}
                </dd>
              </div>

              <div>
                <Ico icon={Scale} tone="gold" />
                <dt>Gross weight</dt>
                <dd>{grams(custody.gross_weight)}</dd>
              </div>

              <div>
                <Ico icon={Landmark} tone="gold" />
                <dt>Securing</dt>
                <dd>{portfolio.open_loans} loans</dd>
              </div>
            </dl>
          </article>
        </div>

        {/* PORTFOLIO */}
        <div className="col-12 col-lg-6 col-xl-4">
          <article className="dash-book h-100">
            <span className="dash-eyebrow">
              <Ico icon={Wallet} tone="maroon" /> Money out
            </span>
            <h2 className="dash-h">Portfolio</h2>

            <div className="dash-hero">
              <span
                className="dash-hero-n"
                title={inr(portfolio.outstanding)}
              >
                {short(portfolio.outstanding)}
              </span>
              <span className="dash-hero-s">outstanding principal</span>
            </div>

            <dl className="dash-grid">
              <div>
                <Ico icon={HandCoins} tone="maroon" />
                <dt>Disbursed</dt>
                <dd title={inr(portfolio.disbursed)}>
                  {short(portfolio.disbursed)}
                </dd>
              </div>

              <div>
                <Ico icon={RefreshCw} tone="green" />
                <dt>Repaid</dt>
                <dd
                  className="is-good"
                  title={inr(portfolio.repaid)}
                >
                  {short(portfolio.repaid)}
                </dd>
              </div>

              <div>
                <Ico icon={Receipt} tone="maroon" />
                <dt>Avg ticket</dt>
                <dd>{short(portfolio.avg_ticket)}</dd>
              </div>

              <div>
                <Ico icon={Percent} tone="maroon" />
                <dt>Avg rate</dt>
                <dd>{portfolio.avg_rate.toFixed(1)}%</dd>
              </div>
            </dl>
          </article>
        </div>

        {/* RISK */}
        <div className="col-12 col-xl-4">
          <article className={`dash-risk is-${tone} h-100`}>
            <span className="dash-eyebrow">
              <Ico icon={ShieldCheck} tone="green" /> Risk
            </span>
            <h2 className="dash-h">Exposure against collateral</h2>

            <div
              className="dash-gauge"
              role="meter"
              aria-valuenow={risk.exposure_percent}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label={`Advance is ${risk.exposure_percent} percent of appraised value`}
            >
              <ExposureArc percent={risk.exposure_percent} />

              <div>
                <span className="dash-gauge-v">
                  {risk.exposure_percent}%
                </span>
                <span className="dash-gauge-cap">
                  of appraised value lent
                </span>
              </div>
            </div>

            <p className="dash-stress">
              <AlertTriangle
                size={16}
                className="dash-stress-ico"
                aria-hidden="true"
              />
              <span>
                If gold falls <strong>15%</strong>, exposure becomes{" "}
                <strong
                  className={
                    risk.exposure_after_15pct_drop >= 75 ? "is-bad" : ""
                  }
                >
                  {risk.exposure_after_15pct_drop}%
                </strong>
                {risk.exposure_after_15pct_drop >= 75 &&
                  " — part of the book would be over-lent."}
              </span>
            </p>

            <dl className="dash-grid">
              <div>
                <Ico icon={Coins} tone="gold" />
                <dt>Headroom at 75%</dt>
                <dd title={inr(risk.headroom)}>
                  {short(risk.headroom)}
                </dd>
              </div>

              <div>
                <Ico icon={ShieldAlert} tone="red" />
                <dt>Overdue share</dt>
                <dd
                  className={risk.overdue_share > 10 ? "is-bad" : ""}
                >
                  {risk.overdue_share}%
                </dd>
              </div>
            </dl>
          </article>
        </div>
      </section>

      {/* AGING, COLLECTIONS AND DISBURSALS */}
      <section className="dash-lower row g-3 mb-4">

        {/* OVERDUE AGING */}
        <div className="col-12 col-lg-6 col-xl-4">
          <article className="dash-card h-100">
            <header>
              <h2 className="dash-eyebrow">
                <Ico icon={Hourglass} tone="red" /> Overdue, by age
              </h2>
              <span className="dash-note">
                {short(risk.overdue_value)} total
              </span>
            </header>

            {risk.overdue_count === 0 ? (
              <p className="dash-clear">
                Nothing overdue. Every loan is current.
              </p>
            ) : (
              <ul className="dash-aging">
                {risk.aging.map((b, i) => (
                  <li key={b.bucket} className={`is-b${i + 1}`}>
                    <span className="dash-aging-l">{b.bucket}</span>

                    <span className="dash-aging-bar">
                      <span
                        style={{
                          width: `${(b.value / agingMax) * 100}%`,
                        }}
                      />
                    </span>

                    <span className="dash-aging-n">{b.count}</span>

                    <span
                      className="dash-aging-v"
                      title={inr(b.value)}
                    >
                      {short(b.value)}
                    </span>
                  </li>
                ))}
              </ul>
            )}

            <p className="dash-foot">
              Past 180 days is auction territory — those need a decision,
              not a call.
            </p>
          </article>
        </div>

        {/* COLLECTIONS */}
        <div className="col-12 col-md-6 col-xl-4">
          <article className="dash-card2 h-100">
            <header>
              <h2 className="dash-eyebrow">
                <Ico icon={HandCoins} tone="green" /> Collections
              </h2>
              <span className="dash-note">this month</span>
            </header>

            <div className="dash-mid" title={inr(collections.month)}>
              {short(collections.month)}
            </div>

            <Spark points={trends.collection} accent="green" />

            <dl className="dash-split">
              <div>
                <dt>Interest</dt>
                <dd title={inr(collections.month_interest)}>
                  {short(collections.month_interest)}
                </dd>
              </div>

              <div>
                <dt>Penalties</dt>
                <dd title={inr(collections.month_penalty)}>
                  {short(collections.month_penalty)}
                </dd>
              </div>
            </dl>
          </article>
        </div>

        {/* DISBURSALS */}
        <div className="col-12 col-xl-4">
          <article className="dash-card3 h-100">
            <header>
              <h2 className="dash-eyebrow">
                <Ico icon={Banknote} tone="gold" /> Disbursals
              </h2>
              <span className="dash-note">last 14 days</span>
            </header>

            <div className="dash-mid">
              {trends.disbursal.reduce((s, x) => s + x.loans, 0)}
              <small> loans</small>
            </div>

            <Spark points={trends.disbursal} accent="gold" />

            <dl className="dash-split">
              {mix.length ? (
                mix.map((m) => (
                  <div key={m.type}>
                    <dt>{m.label}</dt>
                    <dd>{m.loans}</dd>
                  </div>
                ))
              ) : (
                <div>
                  <dt>No open loans</dt>
                  <dd>—</dd>
                </div>
              )}
            </dl>
          </article>
        </div>
      </section>

      {/* BRANCHES */}
      {branches && branches.length > 1 && (
        <section className="dash-card dash-branches mb-4">
          <header>
            <h2 className="dash-h">Branches</h2>
            <span className="dash-note">by outstanding</span>
          </header>

          <div className="table-responsive">
            <table className="table align-middle mb-0">
              <thead>
                <tr>
                  <th>Branch</th>
                  <th className="r">Loans</th>
                  <th className="r">Outstanding</th>
                  <th className="r">Collateral</th>
                  <th className="r">Exposure</th>
                </tr>
              </thead>

              <tbody>
                {branches.map((b) => {
                  const e =
                    b.collateral > 0
                      ? (b.outstanding / b.collateral) * 100
                      : 0;

                  return (
                    <tr key={b.branch_id}>
                      <td>
                        <strong>{b.name}</strong>{" "}
                        <span className="dash-code">{b.code}</span>
                      </td>

                      <td className="r">{b.loans}</td>

                      <td className="r" title={inr(b.outstanding)}>
                        {short(b.outstanding)}
                      </td>

                      <td className="r" title={inr(b.collateral)}>
                        {short(b.collateral)}
                      </td>

                      <td
                        className={`r ${
                          e >= 75 ? "is-bad" : e >= 65 ? "is-warn" : ""
                        }`}
                      >
                        {e.toFixed(0)}%
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <p className="dash-stamp">
        As at {new Date(d.generated_at).toLocaleString("en-IN")}. Interest
        accrued is an estimate for reporting — settle any individual account
        from the loan itself.
      </p>
    </div>
  );
}
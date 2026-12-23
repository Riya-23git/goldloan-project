/**
 * ============================================================================
 * DASHBOARD
 * ============================================================================
 *
 * Rewrite of Pages/DashBoard.jsx.
 *
 * WHAT A BRANCH DASHBOARD IS FOR
 *   Not admiring totals. A manager opens this at 9am to answer one question:
 *   what needs attention today. So the screen is ordered by what is actionable,
 *   not by what is impressive — approvals first, then overdue, then the day's
 *   collections, then the standing figures.
 *
 *   Every number that represents work is a link into that work. A count of
 *   overdue loans that cannot be clicked is a source of anxiety, not
 *   information.
 *
 * WHY THERE IS ONE CHART AND NOT SIX
 *   The old dashboard rendered ApexCharts, Recharts and a circular progress
 *   library — three charting dependencies for decorative widgets that told a
 *   manager nothing they could act on. The single collections trend below is
 *   the one series where shape matters more than the figure.
 *
 * DATA CONTRACT
 *   GET /v1/dashboard/overview   counts and totals for the scoped branch
 *   GET /v1/dashboard/trends     daily collections, last 30 days
 */

import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";

import Api from "../api/api";
import { toast } from "../utils/toast";

import {
  Page, Panel, Grid, Money, Stat, Button, Note, Loading, Pill, Empty,
} from "../Components/ui";

import MenuBar from "../Components/MenuBar";
import Header from "../Components/Header";

/* ---------------------------------------------------------------------------
   An actionable figure. Clicking takes you to the work it represents.
   --------------------------------------------------------------------------- */
function ActionCard({ label, value, tone, hint, onClick, urgent }) {
  return (
    <button
      type="button"
      className={`dash-card ${urgent ? "is-urgent" : ""}`}
      onClick={onClick}
      aria-label={`${label}: ${value}. Open.`}
    >
      <span className="dash-card-label">{label}</span>
      <span className={`dash-card-value num ${tone ? `is-${tone}` : ""}`}>{value}</span>
      {hint && <span className="dash-card-hint">{hint}</span>}
    </button>
  );
}

/* ---------------------------------------------------------------------------
   Collections trend — a plain SVG sparkline.
   ---------------------------------------------------------------------------
   No charting library. This is 30 points on one axis; pulling in ApexCharts
   for it would cost ~200KB to draw a line.
   --------------------------------------------------------------------------- */
function Trend({ points = [] }) {
  if (points.length < 2) {
    return <Empty>Not enough history to show a trend yet.</Empty>;
  }

  const values = points.map((p) => Number(p.total || 0));
  const max = Math.max(...values, 1);
  const w = 100;
  const h = 32;

  const path = values
    .map((v, i) => {
      const x = (i / (values.length - 1)) * w;
      const y = h - (v / max) * h;
      return `${i === 0 ? "M" : "L"}${x.toFixed(2)},${y.toFixed(2)}`;
    })
    .join(" ");

  const total = values.reduce((a, b) => a + b, 0);

  return (
    <div className="dash-trend">
      <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" role="img"
           aria-label={`Collections over the last ${points.length} days`}>
        <path d={`${path} L${w},${h} L0,${h} Z`} className="dash-trend-fill" />
        <path d={path} className="dash-trend-line" vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="dash-trend-foot">
        <span className="ui-hint">Last {points.length} days</span>
        <Money value={total} />
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------------------
   Page
   --------------------------------------------------------------------------- */
export default function DashBoard() {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [trend, setTrend] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [o, t] = await Promise.all([
          Api.get("/dashboard/overview"),
          Api.get("/dashboard/trends"),
        ]);
        if (!cancelled) {
          setData(o.data?.data ?? null);
          setTrend(t.data?.data ?? []);
        }
      } catch (err) {
        if (!cancelled) toast.fromError(err, "Could not load the dashboard");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  if (loading) {
    return (
      <>
        <Header />
        <div className="app-body"><MenuBar />
          <Page title="Today"><Loading rows={4} /></Page>
        </div>
      </>
    );
  }

  const d = data || {};
  const pending = Number(d.pending_approvals || 0);
  const overdue = Number(d.overdue_loans || 0);

  return (
    <>
      <Header />
      <div className="app-body">
        <MenuBar />
        <Page
          title="Today"
          subtitle={new Date().toLocaleDateString("en-IN", {
            weekday: "long", day: "numeric", month: "long", year: "numeric",
          })}
        >
          {/* Needs attention — first, because that is why the page is open. */}
          <Grid cols={4}>
            <ActionCard
              label="Awaiting approval"
              value={pending}
              tone={pending ? "warn" : undefined}
              urgent={pending > 0}
              hint={pending ? "Loans held up" : "Nothing waiting"}
              onClick={() => navigate("/LoanApproval")}
            />
            <ActionCard
              label="Overdue loans"
              value={overdue}
              tone={overdue ? "debit" : undefined}
              urgent={overdue > 0}
              hint={overdue ? "Past their due date" : "All current"}
              onClick={() => navigate("/GoldLoanDetails")}
            />
            <ActionCard
              label="Due this week"
              value={Number(d.due_this_week || 0)}
              hint="Instalments falling due"
              onClick={() => navigate("/Reports/upcoming-emi")}
            />
            <ActionCard
              label="Collected today"
              value={inr(d.collected_today)}
              tone="credit"
              hint={`${d.receipts_today || 0} receipts`}
              onClick={() => navigate("/Payments")}
            />
          </Grid>

          {overdue > 0 && (
            <Note tone="debit" title={`${overdue} loans are overdue.`}>
              Interest continues to accrue daily on each of them.
            </Note>
          )}

          <div className="dash-lower">
            <Panel title="Collections">
              <Trend points={trend} />
            </Panel>

            <Panel title="Branch position">
              <Grid cols={2}>
                <Stat label="Active loans">
                  <span className="num">{d.active_loans ?? 0}</span>
                </Stat>
                <Stat label="Customers">
                  <span className="num">{d.total_customers ?? 0}</span>
                </Stat>
                <Stat label="Principal outstanding">
                  <Money value={d.principal_outstanding} />
                </Stat>
                <Stat label="Gold held" tone="assay">
                  <span className="num">
                    {Number(d.gold_weight_held || 0).toFixed(3)}
                    <span className="ui-unit">g</span>
                  </span>
                </Stat>
              </Grid>

              <Note tone="neutral">
                Gold held is the net weight of every item currently pledged
                against an open loan.
              </Note>
            </Panel>
          </div>
        </Page>
      </div>
    </>
  );
}

const inr = (n) =>
  `₹${Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;

import React, { useState, useEffect, useContext, useMemo } from "react";
import Api from "../../api/api";
import UserContext from "../../Context/UserContext";
import { toast } from "../../utils/toast";

const fmt = (n) =>
  Number(n || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
const paise = (a) => Math.round((Number(a) || 0) * 100);

/**
 * TrialBalance — aggregates every voucher line by ledger into a net debit or
 * credit balance, then splits them into the two columns that must tie out.
 * Net balance per ledger = Σdebits − Σcredits (positive → debit side).
 */
export default function TrialBalance() {
  const { user } = useContext(UserContext);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user?.tenant_id) return;
    setLoading(true);
    Api.get("/voucherentry/")
      .then((res) => setRows(res.data?.data || res.data || []))
      .catch(() => toast.error("Couldn't load balances."))
      .finally(() => setLoading(false));
  }, [user?.tenant_id]);

  const { debits, credits, totalDr, totalCr } = useMemo(() => {
    const byLedger = new Map();
    for (const r of rows) {
      const name = r.ledger_name || r.particular || "Unmapped";
      const group = r.group_name || "";
      const key = name;
      if (!byLedger.has(key))
        byLedger.set(key, { name, group, net: 0 });
      const p = paise(r.amount);
      byLedger.get(key).net +=
        String(r.cr_dr || "").toLowerCase() === "dr" ? p : -p;
    }
    const debits = [];
    const credits = [];
    let totalDr = 0,
      totalCr = 0;
    for (const { name, group, net } of byLedger.values()) {
      if (net > 0) {
        debits.push({ name, group, amount: net / 100 });
        totalDr += net;
      } else if (net < 0) {
        credits.push({ name, group, amount: -net / 100 });
        totalCr += -net;
      }
    }
    debits.sort((a, b) => b.amount - a.amount);
    credits.sort((a, b) => b.amount - a.amount);
    return {
      debits,
      credits,
      totalDr: totalDr / 100,
      totalCr: totalCr / 100,
    };
  }, [rows]);

  const tied = Math.round((totalDr - totalCr) * 100) === 0;

  return (
    <div className="acx-page">
      <div className="acx-wrap">
        <div className="acx-phead">
          <div>
            <h1>Trial Balance</h1>
            <div className="acx-sub">
              As on {new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })} · debits must equal credits
            </div>
          </div>
        </div>

        <div className="acx-summary">
          <div className="acx-stat">
            <div className="lab">Total Debit</div>
            <div className="val">
              <span className="c">₹</span>
              {fmt(totalDr)}
            </div>
          </div>
          <div className="acx-stat">
            <div className="lab">Total Credit</div>
            <div className="val">
              <span className="c">₹</span>
              {fmt(totalCr)}
            </div>
          </div>
          <div className={`acx-stat ${tied ? "good" : "bad"}`}>
            <div className="lab">Status</div>
            <div className="val" style={{ fontSize: "1.1rem" }}>
              {tied ? "● Balanced" : `Off by ₹${fmt(Math.abs(totalDr - totalCr))}`}
            </div>
          </div>
          <div className="acx-stat">
            <div className="lab">Ledgers</div>
            <div className="val">{debits.length + credits.length}</div>
          </div>
        </div>

        <div className="acx-bs-grid">
          <div className="acx-card">
            <div className="acx-card-h">
              <h2>Debit Balances</h2>
              <span className="hint">Assets &amp; Expenses</span>
            </div>
            <div>
              {loading ? (
                <div className="acx-empty">Loading…</div>
              ) : debits.length === 0 ? (
                <div className="acx-empty">No debit balances.</div>
              ) : (
                debits.map((d) => (
                  <div className="acx-bs-line" key={d.name}>
                    <span>
                      {d.name}
                      {d.group && (
                        <span style={{ color: "var(--acx-ink-3)", fontSize: ".78rem" }}>
                          {" "}· {d.group}
                        </span>
                      )}
                    </span>
                    <span className="v">₹ {fmt(d.amount)}</span>
                  </div>
                ))
              )}
              <div className="acx-bs-total">
                <span>Total Debit</span>
                <span className="v">₹ {fmt(totalDr)}</span>
              </div>
            </div>
          </div>

          <div className="acx-card">
            <div className="acx-card-h">
              <h2>Credit Balances</h2>
              <span className="hint">Liabilities &amp; Income</span>
            </div>
            <div>
              {loading ? (
                <div className="acx-empty">Loading…</div>
              ) : credits.length === 0 ? (
                <div className="acx-empty">No credit balances.</div>
              ) : (
                credits.map((c) => (
                  <div className="acx-bs-line" key={c.name}>
                    <span>
                      {c.name}
                      {c.group && (
                        <span style={{ color: "var(--acx-ink-3)", fontSize: ".78rem" }}>
                          {" "}· {c.group}
                        </span>
                      )}
                    </span>
                    <span className="v">₹ {fmt(c.amount)}</span>
                  </div>
                ))
              )}
              <div className="acx-bs-total">
                <span>Total Credit</span>
                <span className="v">₹ {fmt(totalCr)}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

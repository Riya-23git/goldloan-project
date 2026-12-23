// Bank pledge reports: pick a register, filter by date, export CSV or print.
import React, { useState } from "react";
import { downloadCsv, money, useBank, when, day } from "./bankUi";

const DATED = ["interest-payments", "movements"];
const MONEY = /amount|principal|interest|charges|settlement|paid|value|share|cost|due/i;
const WEIGHT = /weight/i;
const DATE = /(^|_)(date|at|pledged|closed|started|released|maturity|last_check|moved_at)$/i;

const label = (k) => k.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
const show = (k, v) => {
  if (v === null || v === undefined || v === "") return "—";
  if (WEIGHT.test(k)) return `${Number(v).toFixed(3)} g`;
  if (MONEY.test(k) && !isNaN(Number(v)) && !/rate|type|ref/i.test(k)) return money(v);
  if (DATE.test(k)) return /\d{2}:\d{2}/.test(String(v)) ? when(v) : day(v);
  return String(v);
};

export function ReportsTab() {
  const { data: list } = useBank("/reports", []);
  const [type, setType] = useState("bank-wise");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const qs = DATED.includes(type) ? `?from=${from}&to=${to}` : "";
  const { data, loading } = useBank(`/reports/${type}${qs}`, []);
  const rows = data?.rows || [];
  const cols = rows.length ? Object.keys(rows[0]) : [];
  const totals = cols.map((c) => (MONEY.test(c) || WEIGHT.test(c)) && !/rate|ref|type/i.test(c) && rows.every((r) => r[c] === null || !isNaN(Number(r[c])))
    ? rows.reduce((a, r) => a + Number(r[c] || 0), 0) : null);
  const title = (list || []).find((r) => r.key === type)?.title || "";

  const print = () => {
    const w = window.open("", "_blank");
    if (!w) return;
    const head = cols.map((c) => `<th>${label(c)}</th>`).join("");
    const body = rows.map((r) => `<tr>${cols.map((c) => `<td>${String(show(c, r[c])).replace(/</g, "&lt;")}</td>`).join("")}</tr>`).join("");
    w.document.write(`<!doctype html><html><head><title>${title}</title><style>body{font-family:Arial;margin:20px}h1{color:#641f2c;font-size:20px}table{border-collapse:collapse;width:100%;font-size:11px}th,td{border:1px solid #ccc;padding:4px 6px;text-align:left}th{background:#f5ebd4}</style></head><body><h1>${title}</h1><p>${new Date().toLocaleString("en-IN")}${from || to ? ` · ${from || "…"} to ${to || "…"}` : ""}</p><table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table><script>window.onload=function(){window.print()}</script></body></html>`);
    w.document.close();
  };

  return (
    <>
      <div className="bk-bar">
        <select className="bk-in" style={{ width: 280 }} value={type} onChange={(e) => setType(e.target.value)} aria-label="Report">
          {(list || []).map((r) => <option key={r.key} value={r.key}>{r.title}</option>)}
        </select>
        {DATED.includes(type) && (
          <>
            <input type="date" className="bk-in" style={{ width: 170 }} value={from} onChange={(e) => setFrom(e.target.value)} aria-label="From" />
            <input type="date" className="bk-in" style={{ width: 170 }} value={to} onChange={(e) => setTo(e.target.value)} aria-label="To" />
          </>
        )}
        <span className="bk-grow" />
        <button type="button" className="reg-btn" disabled={!rows.length} onClick={() => downloadCsv(type, rows)}>Export CSV</button>
        <button type="button" className="reg-btn is-primary" disabled={!rows.length} onClick={print}>Print</button>
      </div>
      <div className="bk-card">
        <header><h2>{title}</h2><span className="bk-chip">{rows.length} rows</span></header>
        <div className="bk-table-wrap bk-report-wrap">
          <table className="bk-table">
            <thead><tr>{cols.map((c) => <th key={c} className={totals[cols.indexOf(c)] !== null ? "num" : ""}>{label(c)}</th>)}</tr></thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i}>
                  {cols.map((c, j) => (
                    <td key={c} className={totals[j] !== null ? "num" : ""}>
                      {c === "result" || c === "totals_ok" ? (
                        <span className={`bk-chip ${/OK|Yes/.test(r[c]) ? "is-green" : /MISMATCH|NOT|NO/.test(r[c]) ? "is-red" : ""}`}>{r[c]}</span>
                      ) : show(c, r[c])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
            {rows.length > 1 && totals.some((t) => t !== null) && (
              <tfoot><tr>{cols.map((c, j) => <td key={c} className="num">{j === 0 ? "Total" : totals[j] !== null ? show(c, totals[j]) : ""}</td>)}</tr></tfoot>
            )}
          </table>
          {!rows.length && <div className="bk-empty">{loading ? "Loading…" : "Nothing to show."}</div>}
        </div>
      </div>
    </>
  );
}

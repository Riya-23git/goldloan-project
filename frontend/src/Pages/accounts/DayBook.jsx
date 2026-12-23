import React, { useState, useEffect, useContext, useMemo } from "react";
import Api from "../../api/api";
import UserContext from "../../Context/UserContext";
import { toast } from "../../utils/toast";

const fmt = (n) =>
  Number(n || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const typePill = (t) => {
  const k = String(t || "").toLowerCase();
  if (k.includes("receipt")) return "receipt";
  if (k.includes("journal")) return "journal";
  if (k.includes("contra")) return "contra";
  return "payment";
};

const fmtDate = (d) => {
  if (!d) return "";
  const dt = new Date(d);
  if (isNaN(dt)) return String(d);
  return dt.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

export default function DayBook() {
  const { user } = useContext(UserContext);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [ledgerFilter, setLedgerFilter] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  useEffect(() => {
    if (!user?.tenant_id) return;
    setLoading(true);
    Api.get("/voucherentry/")
      .then((res) => setRows(res.data?.data || res.data || []))
      .catch(() => toast.error("Couldn't load the day book."))
      .finally(() => setLoading(false));
  }, [user?.tenant_id]);

  const ledgerOptions = useMemo(
    () => [...new Set(rows.map((r) => r.ledger_name).filter(Boolean))].sort(),
    [rows],
  );

  const filtered = useMemo(() => {
    return rows.filter((r) => {
      if (ledgerFilter && r.ledger_name !== ledgerFilter) return false;
      if (from && new Date(r.voucher_date) < new Date(from)) return false;
      if (to && new Date(r.voucher_date) > new Date(to)) return false;
      return true;
    });
  }, [rows, ledgerFilter, from, to]);

  // group by date (newest first) for the day-book layout
  const grouped = useMemo(() => {
    const map = new Map();
    for (const r of filtered) {
      const key = r.voucher_date
        ? new Date(r.voucher_date).toISOString().split("T")[0]
        : "—";
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(r);
    }
    return [...map.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1));
  }, [filtered]);

  const resetFilters = () => {
    setLedgerFilter("");
    setFrom("");
    setTo("");
  };

  return (
    <div className="acx-page">
      <div className="acx-wrap">
        <div className="acx-phead">
          <div>
            <h1>Day Book</h1>
            <div className="acx-sub">
              Chronological register of every posting for this branch
            </div>
          </div>
          <div className="acx-tools">
            <button className="acx-btn ghost" onClick={resetFilters}>
              Reset filters
            </button>
          </div>
        </div>

        <div className="acx-card">
          <div className="acx-filters">
            <div className="acx-f">
              <label>Ledger</label>
              <select
                value={ledgerFilter}
                onChange={(e) => setLedgerFilter(e.target.value)}
                style={{ width: 220 }}
              >
                <option value="">All ledgers</option>
                {ledgerOptions.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </div>
            <div className="acx-f">
              <label>From</label>
              <input
                type="date"
                value={from}
                onChange={(e) => setFrom(e.target.value)}
                style={{ width: 160 }}
              />
            </div>
            <div className="acx-f">
              <label>To</label>
              <input
                type="date"
                value={to}
                onChange={(e) => setTo(e.target.value)}
                style={{ width: 160 }}
              />
            </div>
          </div>

          <div className="acx-tbl-scroll">
            <table className="acx-tbl">
              <thead>
                <tr>
                  <th>Voucher</th>
                  <th>Type</th>
                  <th>Particular</th>
                  <th className="r">Debit</th>
                  <th className="r">Credit</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan="5" className="acx-empty">
                      Loading…
                    </td>
                  </tr>
                ) : grouped.length === 0 ? (
                  <tr>
                    <td colSpan="5" className="acx-empty">
                      No entries for this filter.
                    </td>
                  </tr>
                ) : (
                  grouped.map(([date, items]) => (
                    <React.Fragment key={date}>
                      <tr className="daygroup">
                        <td colSpan="5">{fmtDate(date)}</td>
                      </tr>
                      {items.map((r) => {
                        const isDr =
                          String(r.cr_dr || "").toLowerCase() === "dr";
                        return (
                          <tr key={r.sno}>
                            <td>
                              {r.voucher_type_code
                                ? `${r.voucher_type_code}-${r.voucher_number}`
                                : r.voucher_number || r.sno}
                            </td>
                            <td>
                              <span className={`acx-pill ${typePill(r.voucher_type)}`}>
                                {r.voucher_type || "—"}
                              </span>
                            </td>
                            <td>{r.ledger_name || r.particular || "—"}</td>
                            <td className="r">{isDr ? fmt(r.amount) : "—"}</td>
                            <td className="r">{!isDr ? fmt(r.amount) : "—"}</td>
                          </tr>
                        );
                      })}
                    </React.Fragment>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

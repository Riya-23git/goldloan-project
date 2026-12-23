import React, { useState, useEffect, useContext, useMemo, useRef } from "react";
import Api from "../../api/api";
import UserContext from "../../Context/UserContext";
import { toast } from "../../utils/toast";
import "../../Styles/accounts-suite.css";

/**
 * VoucherEntry — double-entry posting.
 *
 * A voucher is a set of lines that must balance (Σ debit = Σ credit). The Save
 * button stays disabled until it balances, and the server re-checks and posts
 * all lines atomically via POST /voucherentry/batch (fix for finding #4).
 */
const paise = (a) => Math.round((Number(a) || 0) * 100);
const fmt = (n) =>
  Number(n || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
const num = (s) => Number(String(s ?? "").replace(/[^0-9.]/g, "")) || 0;

const blankLine = () => ({
  key: Math.random().toString(36).slice(2),
  ledger_code: "",
  particular: "",
  group_name: "",
  cr_dr: "dr",
  amount: "",
});

export default function VoucherEntry() {
  const { user } = useContext(UserContext);
  const [ledgers, setLedgers] = useState([]);
  const [search, setSearch] = useState("");
  const [saving, setSaving] = useState(false);

  const [header, setHeader] = useState({
    voucher_type: "Payment",
    voucher_number: "",
    voucher_date: new Date().toISOString().split("T")[0],
    reference_details: "",
    narration: "",
  });
  const [lines, setLines] = useState([
    { ...blankLine(), cr_dr: "dr" },
    { ...blankLine(), cr_dr: "cr" },
  ]);
  const lastAmountRef = useRef(null);

  useEffect(() => {
    if (!user?.tenant_id) return;
    Api.get(`/ledger/getAllFully/${user.tenant_id}`)
      .then((res) => setLedgers(res.data?.data || res.data || []))
      .catch(() => toast.error("Couldn't load the ledger directory."));
  }, [user?.tenant_id]);

  const totals = useMemo(() => {
    let dr = 0,
      cr = 0;
    for (const l of lines) {
      if (l.cr_dr === "dr") dr += paise(l.amount);
      else cr += paise(l.amount);
    }
    const diff = dr - cr;
    return { dr, cr, diff, balanced: diff === 0 && dr > 0 };
  }, [lines]);

  const filteredLedgers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return ledgers;
    return ledgers.filter(
      (l) =>
        l.ledger_name?.toLowerCase().includes(q) ||
        l.group_name?.toLowerCase().includes(q),
    );
  }, [ledgers, search]);

  const setLine = (key, patch) =>
    setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const addLine = (preset = {}) => {
    const nl = { ...blankLine(), ...preset };
    setLines((ls) => [...ls, nl]);
    return nl;
  };
  const removeLine = (key) =>
    setLines((ls) => (ls.length <= 2 ? ls : ls.filter((l) => l.key !== key)));

  const pickLedger = (led) => {
    // fill the first empty ledger line, else add a new one
    const empty = lines.find((l) => !l.ledger_code);
    const patch = {
      ledger_code: led.ledgercode,
      particular: led.ledger_name,
      group_name: led.group_name,
    };
    if (empty) setLine(empty.key, patch);
    else addLine({ ...patch, cr_dr: "dr" });
  };

  const reset = () => {
    setLines([
      { ...blankLine(), cr_dr: "dr" },
      { ...blankLine(), cr_dr: "cr" },
    ]);
    setHeader((h) => ({ ...h, reference_details: "", narration: "" }));
  };

  const save = async () => {
    if (!totals.balanced) return;
    if (lines.some((l) => !l.ledger_code)) {
      toast.error("Every line needs a ledger. Pick one from the directory.");
      return;
    }
    setSaving(true);
    try {
      const payload = {
        header: {
          ...header,
          branch_id: user?.branch_id,
          created_by: user?.username,
        },
        lines: lines.map((l) => ({
          ledger_code: l.ledger_code,
          particular: l.particular,
          cr_dr: l.cr_dr,
          amount: num(l.amount),
        })),
      };
      await Api.post("/voucherentry/batch", payload);
      toast.success("Voucher posted.");
      reset();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Couldn't post the voucher.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="acx-page">
      <div className="acx-wrap">
        <div className="acx-phead">
          <div>
            <h1>New Voucher</h1>
            <div className="acx-sub">
              Double-entry posting · debits must equal credits
            </div>
          </div>
        </div>

        <div className="acx-entry-grid">
          <div className="acx-card">
            {/* Header strip */}
            <div className="acx-vhead">
              <div className="acx-f">
                <label>Voucher Type <span className="req">*</span></label>
                <select
                  value={header.voucher_type}
                  onChange={(e) =>
                    setHeader({ ...header, voucher_type: e.target.value })
                  }
                >
                  <option>Payment</option>
                  <option>Receipt</option>
                  <option>Journal</option>
                  <option>Contra</option>
                </select>
              </div>
              <div className="acx-f">
                <label>Voucher No</label>
                <input
                  value={header.voucher_number}
                  onChange={(e) =>
                    setHeader({ ...header, voucher_number: e.target.value })
                  }
                  placeholder="Auto / manual"
                />
              </div>
              <div className="acx-f">
                <label>Date <span className="req">*</span></label>
                <input
                  type="date"
                  value={header.voucher_date}
                  onChange={(e) =>
                    setHeader({ ...header, voucher_date: e.target.value })
                  }
                />
              </div>
              <div className="acx-f">
                <label>Reference</label>
                <input
                  value={header.reference_details}
                  onChange={(e) =>
                    setHeader({ ...header, reference_details: e.target.value })
                  }
                  placeholder="Cheque / UTR"
                />
              </div>
            </div>

            {/* Lines */}
            <table className="acx-lines">
              <thead>
                <tr>
                  <th>Ledger Account</th>
                  <th className="r">Debit</th>
                  <th className="r">Credit</th>
                  <th className="c"></th>
                </tr>
              </thead>
              <tbody>
                {lines.map((l, i) => (
                  <tr key={l.key}>
                    <td className="l-ledger">
                      <input
                        value={l.particular}
                        readOnly
                        placeholder="Pick a ledger from the directory →"
                      />
                      {l.group_name && <div className="lg">{l.group_name}</div>}
                    </td>
                    <td className="amt dr">
                      <input
                        inputMode="decimal"
                        value={l.cr_dr === "dr" ? l.amount : ""}
                        placeholder="—"
                        onChange={(e) =>
                          setLine(l.key, { cr_dr: "dr", amount: e.target.value })
                        }
                      />
                    </td>
                    <td className="amt cr">
                      <input
                        ref={i === lines.length - 1 ? lastAmountRef : null}
                        inputMode="decimal"
                        value={l.cr_dr === "cr" ? l.amount : ""}
                        placeholder="—"
                        onChange={(e) =>
                          setLine(l.key, { cr_dr: "cr", amount: e.target.value })
                        }
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            addLine();
                          }
                        }}
                      />
                    </td>
                    <td>
                      <button
                        className="del"
                        onClick={() => removeLine(l.key)}
                        title="Remove line"
                        aria-label="Remove line"
                      >
                        ✕
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <button className="acx-addline" onClick={() => addLine()}>
              ＋ Add line
            </button>

            {/* Balance footer — the accounting heart */}
            <div className="acx-balance">
              <div className="acx-totals">
                <div className="t dr">
                  <span className="lab">Total Debit</span>
                  <span className="v">₹{fmt(totals.dr / 100)}</span>
                </div>
                <div className="t cr">
                  <span className="lab">Total Credit</span>
                  <span className="v">₹{fmt(totals.cr / 100)}</span>
                </div>
              </div>
              <span
                className={`acx-badge ${totals.balanced ? "ok" : "off"}`}
              >
                {totals.balanced
                  ? "● Balanced"
                  : totals.diff > 0
                    ? `▲ Debit exceeds by ₹${fmt(totals.diff / 100)}`
                    : totals.dr === 0
                      ? "Enter amounts"
                      : `▼ Credit exceeds by ₹${fmt(-totals.diff / 100)}`}
              </span>
            </div>

            <div className="acx-vfoot">
              <div className="acx-f">
                <label>Narration / Remarks</label>
                <textarea
                  value={header.narration}
                  onChange={(e) =>
                    setHeader({ ...header, narration: e.target.value })
                  }
                  placeholder="What is this posting for?"
                />
              </div>
              <div className="acx-vfoot-actions">
                <button className="acx-btn ghost" onClick={reset}>
                  Reset
                </button>
                <button
                  className="acx-btn primary"
                  disabled={!totals.balanced || saving}
                  onClick={save}
                >
                  {saving ? "Posting…" : "Save Voucher"}
                </button>
              </div>
            </div>
          </div>

          {/* Ledger directory rail */}
          <div className="acx-ctx">
            <div className="acx-ledger">
              <div className="acx-ledger-h">
                Ledger Directory
                <span className="pk">Click to add</span>
              </div>
              <div className="acx-ledger-s">
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="⌕ Search ledger…"
                />
              </div>
              <div className="acx-ledger-list">
                {filteredLedgers.length === 0 ? (
                  <div className="acx-empty">No ledgers match.</div>
                ) : (
                  filteredLedgers.map((led) => (
                    <div
                      key={led.ledgercode}
                      className="acx-lrow"
                      role="button"
                      tabIndex={0}
                      onClick={() => pickLedger(led)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          pickLedger(led);
                        }
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div className="ln">{led.ledger_name}</div>
                        <div className="lg2">{led.nature_of_group || ""}</div>
                      </div>
                      <span className="badge">{led.group_name}</span>
                    </div>
                  ))
                )}
              </div>
              <div className="acx-ledger-foot">
                Showing <b>{filteredLedgers.length}</b> ledgers
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

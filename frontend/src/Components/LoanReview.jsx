import React, { useMemo } from "react";
import "../Styles/LoanReview.css";

/**
 * ============================================================================
 * LoanReview — manager approval panel
 * ============================================================================
 *
 * Everything a manager needs to sanction or reject, on one screen: the
 * borrower and their KYC, the collateral and how it was valued, LTV
 * compliance, the loan terms, and the documents on file.
 *
 * DESIGN PRINCIPLE — recompute, don't trust.
 * The stored interest/total fields have been observed disagreeing with each
 * other (e.g. an interest figure of a few hundred rupees sitting beside a
 * total implying six figures of interest). An approval screen that simply
 * echoes stored values lets that through. So every figure here is recomputed
 * from principal, rate and tenure, and any material disagreement with the
 * stored value is raised as a blocking discrepancy.
 *
 * Props
 *   loan     : the loan row (selectedLoan / loanData merged is fine)
 *   customer : optional customer object if not embedded on the loan
 *   goldItems: optional array of pledged items
 *   onApprove / onReject / onClose : handlers
 *   busy     : disables the decision buttons while a request is in flight
 */

const n = (v) => {
  const x = parseFloat(v);
  return Number.isFinite(x) ? x : 0;
};
const money = (v) =>
  `\u20B9 ${Number(v || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;

const fmtDate = (d) => {
  if (!d) return null;
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return String(d);
  return dt.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
};

/**
 * The unit the tenure was captured in.
 *
 * The scheme's own scheme_type is authoritative — interest_calculation_period
 * has been observed missing or stale, which is how a 6-month loan ended up
 * displayed as "180 months" (180 days read as months).
 */
const tenureUnitOf = (loan, scheme) => {
  const st = String(scheme?.scheme_type || "").toLowerCase();
  if (st === "day") return "days";
  if (st === "year") return "years";
  if (st === "month") return "months";
  const p = String(loan?.interest_calculation_period || "").toUpperCase();
  if (p === "D") return "days";
  if (p === "Y") return "years";
  if (p === "M") return "months";
  return null; // genuinely unknown — surfaced as a check rather than guessed
};

const toMonths = (t, unit) => {
  if (unit === "days") return t / 30;
  if (unit === "years") return t * 12;
  return t;
};

function Row({ k, v, warn }) {
  return (
    <div className={`lr-row ${warn ? "warn" : ""}`}>
      <span className="k">{k}</span>
      <span className="v">{v ?? "—"}</span>
    </div>
  );
}

function Stat({ label, value, tone }) {
  return (
    <div className={`lr-stat ${tone || ""}`}>
      <span className="lr-stat-k">{label}</span>
      <span className="lr-stat-v">{value}</span>
    </div>
  );
}

function LoanReview({ loan, customer, goldItems = [], onApprove, onReject, onClose, busy }) {
  const items = Array.isArray(goldItems) ? goldItems : [];

  // scheme_details is stored as JSON on the loan row.
  const scheme = useMemo(() => {
    const raw = loan?.scheme_details ?? loan?.scheme;
    if (!raw) return null;
    try {
      return typeof raw === "string" ? JSON.parse(raw) : raw;
    } catch (e) {
      return null;
    }
  }, [loan]);

  // Customer fields are joined onto the loan row, not nested — fall back
  // across every shape rather than showing a dash for data we do have.
  const cust = useMemo(() => {
    const base = customer || loan?.customer || {};
    const pick = (...keys) => {
      for (const k of keys) {
        const v = base?.[k] ?? loan?.[k];
        if (v !== undefined && v !== null && v !== "") return v;
      }
      return null;
    };
    const full = pick("customer_name");
    const [fFirst, ...fRest] = String(full || "").trim().split(" ");
    return {
      first_name: pick("first_name") || fFirst || null,
      last_name: pick("last_name") || (fRest.length ? fRest.join(" ") : null),
      phone_number: pick("phone_number", "phone"),
      id_card_type: pick("id_card_type"),
      aadhar_card_number: pick("aadhar_card_number", "id_card_number"),
      date_of_birth: pick("date_of_birth", "dob"),
      address: pick("address"),
      nominee_name: pick("nominee_name"),
      nominee_relation: pick("nominee_relation"),
    };
  }, [customer, loan]);

  const principal = n(loan?.loan_amount);
  const rate = n(loan?.interest_rate);
  const rawTenure = n(loan?.loan_tenure);
  const tUnit = tenureUnitOf(loan, scheme);
  const months = toMonths(rawTenure, tUnit || "months");
  const payType = String(loan?.payment_type || "").toUpperCase();

  // ---- recomputed figures -------------------------------------------------
  const calc = useMemo(() => {
    if (!principal || !rate || !months) return null;
    const days = months * 30;
    const interest = (principal * (rate / 100) / 360) * days;
    const whole = Math.max(1, Math.round(months));
    return {
      interest: Math.round(interest),
      total: Math.round(principal + interest),
      monthlyInterest: Math.round(interest / whole),
      emi: Math.round((principal + interest) / whole),
      months: whole,
    };
  }, [principal, rate, months]);

  // ---- collateral & LTV ---------------------------------------------------
  const appraised = useMemo(() => {
    const stored = n(loan?.total_appraised_value);
    if (stored) return stored;
    return items.reduce((s, g) => s + n(g.appraised_value), 0);
  }, [loan, items]);

  const netWeight = useMemo(
    () => items.reduce((s, g) => s + n(g.weight ?? g.net_weight), 0),
    [items]
  );

  const ltvActual = appraised > 0 ? (principal / appraised) * 100 : 0;
  const ltvCeiling = principal <= 250000 ? 85 : principal <= 500000 ? 80 : 75;
  const ltvBreach = appraised > 0 && ltvActual > ltvCeiling + 0.5;

  // ---- discrepancies ------------------------------------------------------
  const issues = useMemo(() => {
    const out = [];
    if (!loan?.loan_date) out.push({ level: "bad", text: "Loan date is missing." });
    if (!loan?.tenure_end_date) out.push({ level: "warn", text: "Tenure end date not set." });
    if (!principal) out.push({ level: "bad", text: "Loan amount is zero." });
    if (!rate) out.push({ level: "bad", text: "Interest rate is zero." });

    if (!tUnit) {
      out.push({
        level: "bad",
        text: `Tenure unit is not recorded — ${rawTenure} could be days or months. Set scheme_type or interest_calculation_period.`,
      });
    } else if (months > 24) {
      out.push({
        level: "warn",
        text: `Tenure works out to ${Math.round(months)} months, which is unusual for a gold loan — confirm the unit.`,
      });
    }
    if (!scheme?.name) out.push({ level: "warn", text: "No scheme recorded on this loan." });

    const storedInterest = n(loan?.interest_amount);
    if (calc && storedInterest > 0) {
      const drift = Math.abs(storedInterest - calc.interest);
      if (drift > Math.max(50, calc.interest * 0.02)) {
        out.push({
          level: "bad",
          text: `Stored interest ${money(storedInterest)} disagrees with the computed ${money(calc.interest)}.`,
        });
      }
    }

    const storedTotal = n(loan?.total_amount ?? loan?.total_repayable);
    if (calc && storedTotal > 0) {
      const drift = Math.abs(storedTotal - calc.total);
      if (drift > Math.max(50, calc.total * 0.02)) {
        out.push({
          level: "bad",
          text: `Stored total ${money(storedTotal)} disagrees with the computed ${money(calc.total)}.`,
        });
      }
    }

    if (ltvBreach) {
      out.push({
        level: "bad",
        text: `LTV ${ltvActual.toFixed(1)}% exceeds the ${ltvCeiling}% ceiling for this loan size.`,
      });
    }
    if (appraised === 0) out.push({ level: "warn", text: "No appraised collateral value on file." });
    if (items.length === 0) out.push({ level: "warn", text: "No pledged gold items recorded." });
    if (!cust.aadhar_card_number) out.push({ level: "warn", text: "Customer ID number not on file." });

    return out;
  }, [loan, principal, rate, months, calc, ltvBreach, ltvActual, ltvCeiling, appraised, items, cust, tUnit, rawTenure, scheme]);

  const blocking = issues.filter((i) => i.level === "bad");

  return (
    <div className="lr">
      {/* The surrounding modal supplies its own header, so this component
          renders only the review body — a second title read as a duplicate. */}
      <div className="lr-body">
        {/* ---------- discrepancies first ---------- */}
        {issues.length > 0 && (
          <section className="lr-card">
            <div className="lr-card-h">
              <span className="lr-card-t">Checks</span>
              <span className="lr-hint">Resolve blocking items before sanctioning</span>
            </div>
            <div className="lr-card-b lr-issues">
              {issues.map((i, x) => (
                <div key={x} className={`lr-issue ${i.level}`}>
                  <span className="lr-issue-i">{i.level === "bad" ? "!" : "?"}</span>
                  <span>{i.text}</span>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* ---------- headline figures ---------- */}
        <section className="lr-stats">
          <Stat label="Principal" value={money(principal)} />
          <Stat label="Rate" value={`${rate || 0}% p.a.`} />
          <Stat
            label="Tenure"
            value={`${rawTenure || 0} ${tUnit || "— unit unknown"}`}
            tone={tUnit ? "" : "warn"}
          />
          <Stat label="Total interest" value={calc ? money(calc.interest) : "—"} />
          <Stat
            label={payType === "E" ? "Monthly EMI" : "Monthly interest"}
            value={calc ? money(payType === "E" ? calc.emi : calc.monthlyInterest) : "—"}
          />
          <Stat label="Total repayable" value={calc ? money(calc.total) : "—"} tone="accent" />
        </section>

        <div className="lr-cols">
          {/* ---------- borrower ---------- */}
          <section className="lr-card">
            <div className="lr-card-h"><span className="lr-card-t">Borrower</span></div>
            <div className="lr-card-b">
              <Row k="Name" v={cust.first_name ? `${cust.first_name} ${cust.last_name || ""}` : loan?.customer_name} />
              <Row k="Phone" v={cust.phone_number || loan?.phone_number} />
              <Row k="ID type" v={cust.id_card_type} />
              <Row k="ID number" v={cust.aadhar_card_number} warn={!cust.aadhar_card_number} />
              <Row k="Date of birth" v={fmtDate(cust.date_of_birth)} />
              <Row k="Address" v={cust.address} />
              <Row k="Nominee" v={cust.nominee_name ? `${cust.nominee_name} (${cust.nominee_relation || "—"})` : null} />
            </div>
          </section>

          {/* ---------- loan file ---------- */}
          <section className="lr-card">
            <div className="lr-card-h"><span className="lr-card-t">Loan File</span></div>
            <div className="lr-card-b">
              <Row k="Loan ID" v={loan?.business_loan_id || loan?.loan_id} />
              <Row k="Scheme" v={scheme?.name || loan?.scheme_name} warn={!scheme?.name} />
              <Row k="Payment type" v={payType === "E" ? "EMI" : payType === "BPM" ? "Bullet + monthly interest" : payType === "BP" ? "Bullet" : payType} />
              <Row k="Loan date" v={fmtDate(loan?.loan_date)} warn={!loan?.loan_date} />
              <Row k="Tenure end" v={fmtDate(loan?.tenure_end_date)} warn={!loan?.tenure_end_date} />
              <Row k="Next due" v={fmtDate(loan?.next_due_date)} />
              <Row k="Branch" v={loan?.branch_name} />
            </div>
          </section>
        </div>

        {/* ---------- collateral ---------- */}
        <section className="lr-card">
          <div className="lr-card-h">
            <span className="lr-card-t">Collateral &amp; LTV</span>
            <span className={`lr-badge ${ltvBreach ? "bad" : "ok"}`}>
              {appraised > 0 ? `${ltvActual.toFixed(1)}% of ${ltvCeiling}% ceiling` : "no valuation"}
            </span>
          </div>
          <div className="lr-card-b">
            <div className="lr-ltv">
              <div className="lr-ltv-bar">
                <div
                  className={`lr-ltv-fill ${ltvBreach ? "bad" : ""}`}
                  style={{ width: `${Math.min(100, (ltvActual / Math.max(ltvCeiling, 1)) * 100)}%` }}
                />
              </div>
              <div className="lr-ltv-legend">
                <span>Advance {money(principal)}</span>
                <span>Appraised {money(appraised)}</span>
              </div>
            </div>

            {items.length > 0 ? (
              <table className="lr-table">
                <thead>
                  <tr>
                    <th>Item</th><th>Karat</th><th className="r">Net wt</th><th className="r">Value</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((g, i) => (
                    <tr key={i}>
                      <td>
                        <b>{g.gold_name || g.item_name || `Item ${i + 1}`}</b>
                        <div className="lr-hint">{g.gold_type} {g.hallmark ? `· ${g.hallmark}` : ""}</div>
                      </td>
                      <td>{g.karat ? `${g.karat}K` : "—"}</td>
                      <td className="r">{n(g.weight ?? g.net_weight).toFixed(3)} g</td>
                      <td className="r"><b>{money(g.appraised_value)}</b></td>
                    </tr>
                  ))}
                  <tr className="lr-total">
                    <td colSpan={2}><b>Total</b></td>
                    <td className="r"><b>{netWeight.toFixed(3)} g</b></td>
                    <td className="r"><b>{money(appraised)}</b></td>
                  </tr>
                </tbody>
              </table>
            ) : (
              <p className="lr-empty">No pledged items recorded against this loan.</p>
            )}
          </div>
        </section>
      </div>

      {/* ---------- decision ---------- */}
      <footer className="lr-foot">
        <div className="lr-foot-note">
          {blocking.length
            ? `${blocking.length} blocking issue${blocking.length > 1 ? "s" : ""} must be resolved`
            : "All checks passed"}
        </div>
        <div className="lr-foot-btns">
          {onClose && <button type="button" className="lr-btn" onClick={onClose}>Cancel</button>}
          {onReject && (
            <button type="button" className="lr-btn lr-reject" onClick={onReject} disabled={busy}>
              Reject
            </button>
          )}
          {onApprove && (
            <button
              type="button"
              className="lr-btn lr-approve"
              onClick={onApprove}
              disabled={busy || blocking.length > 0}
              title={blocking.length ? "Resolve blocking issues first" : undefined}
            >
              {busy ? "Working…" : "Approve Loan"}
            </button>
          )}
        </div>
      </footer>
    </div>
  );
}

export default LoanReview;

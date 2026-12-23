import React, { useState, useMemo, useEffect, useContext } from "react";
import "../Styles/LoanDetailsStep.css";
import Api from "../api/api";
import UserContext from "../Context/UserContext";

import { toast } from "../utils/toast";
/**
 * ============================================================================
 * LoanDetailsStep — new UI (mockup implementation)
 * ============================================================================
 *
 * Replaces Components/GoldDetails.jsx + Components/GLTenure.jsx with a single
 * screen: scheme -> pledged gold -> loan terms -> sanction summary.
 *
 * DATA CONTRACT — unchanged, so the rest of the wizard keeps working:
 *   formData.goldDetails        : Array<[item]>   (each item wrapped in an array)
 *   formData.goldItem           : number
 *   formData.totalGoldWeight    : number
 *   formData.totalAppraisedValue: number
 *   formData.scheme             : scheme object
 *   formData.loanAmount / loanTenure / interest
 *
 *   item shape: gold_name, gold_type, karat, hallmark, quantity,
 *               bank_gold_rate, gross_weight, stone_weight,
 *               percentage_deduction, slack, weight (net), appraised_value,
 *               gold_image[], comments
 *
 * VALUATION — RBI-aligned
 *   net    = gross − stone − shellac − reduction
 *   pure   = net × (karat / 22)        (22K is the mandated benchmark)
 *   value  = pure × rate per gram
 *   Karat is captured but was previously ignored, so 18K and 22K valued
 *   identically. That is the assaying failure regulators penalise.
 */

const RATE_BASIS_KARAT = 22;
const KARATS = [24, 22, 21, 20, 18, 916, 750];

const n = (v) => {
  const x = parseFloat(v);
  return Number.isFinite(x) ? x : 0;
};
const money = (v) =>
  Number(v || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 });

const EMPTY_ITEM = {
  gold_name: "",
  gold_type: "",
  weight: "",
  karat: "",
  hallmark: "BIS",
  appraised_value: "",
  gold_image: [],
  comments: "",
  quantity: "",
  gross_weight: "",
  stone_weight: "",
  percentage_deduction: "",
  slack: "",
  bank_gold_rate: "",
};

/** Hoisted so React keeps input identity stable across renders (focus fix). */
function Field({ label, name, required, value, onChange, error, type = "text", placeholder, children, note }) {
  return (
    <div className="ld-field">
      <label htmlFor={`ld-${name}`}>
        {label} {required && <span className="ld-req">*</span>}
      </label>
      {children || (
        <input
          id={`ld-${name}`}
          name={name}
          type={type}
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          autoComplete="off"
          inputMode={type === "number" ? "decimal" : undefined}
          className={error ? "ld-invalid" : ""}
        />
      )}
      {error && <p className="ld-err">{error}</p>}
      {note && !error && <p className="ld-note">{note}</p>}
    </div>
  );
}

function LoanDetailsStep({ formData, setFormData, errors = {}, tenureUnit = "months", setTenureUnit }) {
  const { user } = useContext(UserContext);

  const [item, setItem] = useState(EMPTY_ITEM);
  const [editIndex, setEditIndex] = useState(null);
  const [schemes, setSchemes] = useState([]);
  const [goldTypes, setGoldTypes] = useState([]);
  const [itemErrors, setItemErrors] = useState({});
  const [photoPreview, setPhotoPreview] = useState(null);

  // Object URLs for the current item's photos; revoked on change to avoid leaks.
  const imageUrls = useMemo(
    () =>
      (item.gold_image || []).map((f) =>
        f instanceof File || f instanceof Blob ? URL.createObjectURL(f) : f
      ),
    [item.gold_image]
  );
  useEffect(
    () => () =>
      imageUrls.forEach((u) => typeof u === "string" && u.startsWith("blob:") && URL.revokeObjectURL(u)),
    [imageUrls]
  );

  const addImages = (fileList) => {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    setItem((p) => ({ ...p, gold_image: [...(p.gold_image || []), ...files] }));
  };
  const removeImage = (i) =>
    setItem((p) => ({ ...p, gold_image: (p.gold_image || []).filter((_, x) => x !== i) }));

  const marketRate = n(localStorage.getItem("gold_rate"));

  const items = useMemo(
    () => (formData?.goldDetails || []).map((g) => (Array.isArray(g) ? g[0] : g)).filter(Boolean),
    [formData?.goldDetails]
  );

  const authCfg = () => ({
    headers: {
      "x-client-id": sessionStorage.getItem("client_id"),
    },
    withCredentials: true,
  });

  // ---- reference data ----------------------------------------------------
  useEffect(() => {
    if (!user?.tenant_id) return;
    let dead = false;
    (async () => {
      try {
        const res = await Api.get(`/tenant/getTenant/${user.tenant_id}`, authCfg());
        const raw = res?.data?.data?.interest_schemes;
        const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
        if (!dead) setSchemes(Array.isArray(parsed?.schemes) ? parsed.schemes : []);
      } catch (e) {
        console.error("Scheme load failed:", e);
      }
      try {
        const res = await Api.get(
          `/statusTypeSub/getAllStatusTypeSubByStatusTypeAndTenantId/gold_type/${user.tenant_id}`,
          authCfg()
        );
        // This endpoint returns the array directly on `data` — not nested
        // under data.data like the tenant route. Reading one level too deep
        // left the dropdown empty and made Gold Type fail validation.
        const payload = res?.data;
        const list = Array.isArray(payload) ? payload : payload?.data;
        if (!dead && Array.isArray(list)) setGoldTypes(list);
      } catch (e) {
        console.error("Gold type load failed:", e);
      }
    })();
    return () => {
      dead = true;
    };
  }, [user?.tenant_id]);

  // ---- scheme ------------------------------------------------------------
  const scheme = useMemo(() => {
    const chosen = formData?.scheme;
    if (!chosen) return null;
    const nm = typeof chosen === "string" ? chosen : chosen.name;
    return schemes.find((s) => s.name === nm) || (typeof chosen === "object" ? chosen : null);
  }, [formData?.scheme, schemes]);

  const ltv = n(scheme?.ltv_percent) || 75;
  const schemeMax = n(scheme?.max_loan_amount);
  const schemeMin = n(scheme?.min_loan_amount);

  // ---- valuation ---------------------------------------------------------
  const netWeight = useMemo(
    () =>
      Math.max(
        0,
        n(item.gross_weight) - n(item.stone_weight) - n(item.slack) - n(item.percentage_deduction)
      ),
    [item]
  );

  const pureEquivalent = useMemo(() => {
    const k = n(item.karat);
    return k > 0 ? netWeight * (k / RATE_BASIS_KARAT) : netWeight;
  }, [netWeight, item.karat]);

  const appraisedValue = useMemo(() => {
    const rate = n(item.bank_gold_rate) || marketRate;
    return +(pureEquivalent * rate).toFixed(2);
  }, [pureEquivalent, item.bank_gold_rate, marketRate]);

  const totalValue = n(formData?.totalAppraisedValue);

  // RBI tiered LTV (effective 01-Apr-2026): 85% up to 2.5L, 80% to 5L,
  // 75% above. The band depends on the advance, which depends on the band,
  // so each is tested from most generous down and the first that falls
  // inside its own ceiling wins.
  const LTV_TIERS = [
    { upTo: 250000, ltv: 85 },
    { upTo: 500000, ltv: 80 },
    { upTo: Infinity, ltv: 75 },
  ];
  const tiered = (() => {
    for (const t of LTV_TIERS) {
      const candidate = (totalValue * t.ltv) / 100;
      if (candidate <= t.upTo) return { amount: candidate, ltv: t.ltv };
    }
    const last = LTV_TIERS[LTV_TIERS.length - 1];
    return { amount: (totalValue * last.ltv) / 100, ltv: last.ltv };
  })();

  // Whichever binds first: the regulatory ceiling, the scheme's own LTV, or
  // the scheme's maximum loan.
  const bySchemeLtv = (totalValue * ltv) / 100;
  const byLtv = Math.min(tiered.amount, bySchemeLtv);
  const appliedLtv = bySchemeLtv < tiered.amount ? ltv : tiered.ltv;
  const eligible = Math.floor(schemeMax > 0 ? Math.min(byLtv, schemeMax) : byLtv);
  const cappedBy =
    schemeMax > 0 && schemeMax < byLtv
      ? "scheme maximum"
      : bySchemeLtv < tiered.amount
        ? `scheme LTV ${ltv}%`
        : `RBI tier ${tiered.ltv}%`;

  // ---- interest slab follows tenure --------------------------------------
  const slabRate = useMemo(() => {
    const tiers = scheme?.tiers;
    if (!Array.isArray(tiers) || !tiers.length) return null;
    const t = n(formData?.loanTenure);
    if (t <= 0) return String(tiers[0].interest_rate);
    const days = tenureUnit === "months" ? t * 30 : tenureUnit === "years" ? t * 365 : t;
    const type = scheme.scheme_type || "month";
    const inUnit = type === "day" ? days : type === "year" ? days / 365 : days / 30;
    const sorted = [...tiers].sort((a, b) => n(a.duration_min) - n(b.duration_min));
    const hit =
      sorted.find((x) => inUnit >= n(x.duration_min) && inUnit <= n(x.duration_max)) ||
      (inUnit > n(sorted[sorted.length - 1].duration_max) ? sorted[sorted.length - 1] : sorted[0]);
    return hit ? String(hit.interest_rate) : null;
  }, [scheme, formData?.loanTenure, tenureUnit]);

  useEffect(() => {
    if (slabRate && String(formData?.interest) !== slabRate) {
      setFormData((prev) => ({ ...prev, interest: slabRate }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slabRate]);

  // ---- repayment preview --------------------------------------------------
  const preview = useMemo(() => {
    const P = n(formData?.loanAmount);
    const rate = n(formData?.interest);
    const t = n(formData?.loanTenure);
    if (!P || !rate || !t) return null;
    const days = tenureUnit === "months" ? t * 30 : tenureUnit === "years" ? t * 365 : t;
    const months = Math.max(1, Math.round(days / 30));
    const interest = (P * (rate / 100) / 360) * days;
    return {
      months,
      interest: Math.round(interest),
      monthly: Math.round(interest / months),
      total: Math.round(P + interest),
    };
  }, [formData?.loanAmount, formData?.interest, formData?.loanTenure, tenureUnit]);

  // ---- item handlers ------------------------------------------------------
  const onItemChange = (e) => {
    const { name, value } = e.target;
    if (["gross_weight", "stone_weight", "slack", "percentage_deduction", "bank_gold_rate", "quantity"].includes(name)
      && value !== "" && !/^\d*\.?\d*$/.test(value)) return;
    setItem((p) => ({ ...p, [name]: value }));
  };

  const validateItem = () => {
    const e = {};
    if (!item.gold_name) e.gold_name = "Required";
    if (!item.gold_type) e.gold_type = "Required";
    if (!item.karat) e.karat = "Required";
    if (n(item.gross_weight) <= 0) e.gross_weight = "Required";
    if (netWeight <= 0) e.gross_weight = "Net weight must be above zero";
    setItemErrors(e);
    return Object.keys(e).length === 0;
  };

  const pushItems = (list) => {
    setFormData((prev) => ({
      ...prev,
      goldDetails: list.map((f) => [f]),
      goldItem: list.length,
      totalGoldWeight: list.reduce((s, x) => s + n(x.weight), 0),
      totalAppraisedValue: list.reduce((s, x) => s + n(x.appraised_value), 0),
    }));
  };

  const saveItem = () => {
    if (!validateItem()) return;
    const record = {
      ...item,
      weight: netWeight.toFixed(3),
      appraised_value: appraisedValue.toFixed(2),
      bank_gold_rate: item.bank_gold_rate || String(marketRate),
    };
    const next = [...items];
    if (editIndex !== null) next[editIndex] = record;
    else next.push(record);
    pushItems(next);
    setItem(EMPTY_ITEM);
    setEditIndex(null);
    setItemErrors({});
  };

  const editItem = (i) => {
    setItem({ ...EMPTY_ITEM, ...items[i] });
    setEditIndex(i);
  };
  const removeItem = (i) => {
    pushItems(items.filter((_, x) => x !== i));
    if (editIndex === i) {
      setItem(EMPTY_ITEM);
      setEditIndex(null);
    }
  };

  // ---- loan term handlers -------------------------------------------------
  const setAmount = (e) => {
    if (!/^\d*$/.test(e.target.value)) return;
    setFormData((p) => ({ ...p, loanAmount: e.target.value }));
  };
  const clampAmount = () => {
    if (eligible > 0 && n(formData?.loanAmount) > eligible) {
      toast.warning?.(`Capped at \u20B9${money(eligible)} (${ltv}% LTV${schemeMax > 0 && byLtv > schemeMax ? ", scheme maximum" : ""})`);
      setFormData((p) => ({ ...p, loanAmount: String(eligible) }));
    }
  };
  const setTenure = (v) => setFormData((p) => ({ ...p, loanTenure: v }));

  const quickTenures = tenureUnit === "days" ? [30, 60, 90, 180] : tenureUnit === "years" ? [1, 2, 3, 5] : [3, 6, 12, 24];
  const overLimit = eligible > 0 && n(formData?.loanAmount) > eligible;
  const underMin = schemeMin > 0 && n(formData?.loanAmount) > 0 && n(formData?.loanAmount) < schemeMin;

  return (
    <div className="ld-wrap">
      <div className="ld-main">
        <div className="ld-page-head">
          <h2>Loan Details</h2>
          <span className="ld-hint">Scheme, pledged gold, then terms.</span>
        </div>

        {/* ================= SCHEME ================= */}
        <section className="ds-card">
          <header className="ds-card-head">
            <span className="ds-card-title">Scheme</span>
            {scheme?.name ? (
              <span className="ds-badge ds-badge-ok">{scheme.name} applied</span>
            ) : (
              <span className="ds-badge ds-badge-warn">Not selected</span>
            )}
          </header>
          <div className="ds-card-body">
            <div className="ld-scheme-row">
              <div className="ld-field">
                <label htmlFor="ld-scheme">Interest Scheme <span className="ld-req">*</span></label>
                <select
                  id="ld-scheme"
                  value={scheme?.name || ""}
                  onChange={(e) => {
                    const picked = schemes.find((s) => s.name === e.target.value) || null;
                    setFormData((p) => ({
                      ...p,
                      scheme: picked,
                      interest: picked?.tiers?.[0]?.interest_rate ?? p.interest,
                    }));
                  }}
                >
                  <option value="">-- Select Scheme --</option>
                  {schemes.map((s) => (
                    <option key={s.name} value={s.name}>{s.name}</option>
                  ))}
                </select>
              </div>

              <table className="ld-terms">
                <tbody>
                  <tr>
                    <td className="ld-hint">LTV</td><td className="r"><b>{ltv}%</b></td>
                    <td className="ld-hint">Min</td>
                    <td className="r"><b>{schemeMin ? `\u20B9${money(schemeMin)}` : "—"}</b></td>
                    <td className="ld-hint">Max</td>
                    <td className="r"><b>{schemeMax ? `\u20B9${money(schemeMax)}` : "No cap"}</b></td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* ================= PLEDGED GOLD ================= */}
        <section className="ds-card">
          <header className="ds-card-head">
            <span className="ds-card-title">Pledged Gold</span>
            <span className="ld-hint">Market rate ₹{money(marketRate)}/g · 22K basis</span>
          </header>

          <div className="ds-card-body">
            <div className="ld-grid">
              <Field label="Bank Rate (₹/g)" name="bank_gold_rate" required
                value={item.bank_gold_rate} onChange={onItemChange}
                placeholder={String(marketRate || "6500")} />
              <Field label="Item" name="gold_name" required error={itemErrors.gold_name}
                value={item.gold_name} onChange={onItemChange}>
                <select id="ld-gold_name" name="gold_name" value={item.gold_name} onChange={onItemChange}>
                  <option value="">-- Select --</option>
                  {["Ring", "Chain", "Bangle", "Necklace", "Bracelet", "Coin", "Other"].map((x) => (
                    <option key={x} value={x}>{x}</option>
                  ))}
                </select>
              </Field>
              <Field label="Gold Type" name="gold_type" required error={itemErrors.gold_type}
                value={item.gold_type} onChange={onItemChange}>
                <select id="ld-gold_type" name="gold_type" value={item.gold_type} onChange={onItemChange}>
                  <option value="">-- Select --</option>
                  {goldTypes.map((g, i) => {
                    // The master list exposes the value as status_type_sub_ref.
                    const v = g.status_type_sub_ref || g.status_type_sub_name || g.name || g;
                    return <option key={`${v}-${i}`} value={v}>{v}</option>;
                  })}
                </select>
              </Field>
              <Field label="Karat" name="karat" required error={itemErrors.karat}
                value={item.karat} onChange={onItemChange}>
                <select id="ld-karat" name="karat" value={item.karat} onChange={onItemChange}>
                  <option value="">-- Select --</option>
                  {KARATS.map((k) => <option key={k} value={k}>{k}K</option>)}
                </select>
              </Field>
              <Field label="Quantity" name="quantity" value={item.quantity} onChange={onItemChange} placeholder="1" />
              <div className="ld-field">
                <label>Hallmark</label>
                <div className="ds-seg ld-seg">
                  {["BIS", "KDM"].map((h) => (
                    <button key={h} type="button"
                      className={item.hallmark === h ? "on" : ""}
                      onClick={() => setItem((p) => ({ ...p, hallmark: h }))}>
                      {h}
                    </button>
                  ))}
                </div>
              </div>

              <Field label="Gross Weight (g)" name="gross_weight" required error={itemErrors.gross_weight}
                value={item.gross_weight} onChange={onItemChange} placeholder="0.000" />
              <Field label="Stone (g)" name="stone_weight" value={item.stone_weight} onChange={onItemChange} placeholder="0.000" />
              <Field label="Shellac (g)" name="slack" value={item.slack} onChange={onItemChange} placeholder="0.000" />
              <Field label="Reduction (g)" name="percentage_deduction" value={item.percentage_deduction} onChange={onItemChange} placeholder="0.000" />

              <div className="ld-field">
                <label>Net Weight</label>
                <div className="ld-computed">{netWeight.toFixed(3)} g</div>
              </div>
              <div className="ld-field">
                <label>Appraised Value</label>
                <div className="ld-computed ld-computed-ok">₹ {money(appraisedValue)}</div>
              </div>

              <div className="ld-field ld-span-all">
                <label>Photographs</label>
                <div className="ld-photos">
                  {imageUrls.map((u, i) => (
                    <div className="ld-photo" key={i}>
                      <img src={u} alt={`Gold item ${i + 1}`} onClick={() => setPhotoPreview(u)} />
                      <button type="button" className="ld-photo-x"
                        onClick={() => removeImage(i)} aria-label="Remove photo">×</button>
                    </div>
                  ))}
                  <label className="ld-photo-add">
                    <input type="file" accept="image/*" multiple hidden
                      onChange={(e) => addImages(e.target.files)} />
                    <span>+</span>
                    <small>Add photo</small>
                  </label>
                  <label className="ld-photo-add">
                    <input type="file" accept="image/*" capture="environment" hidden
                      onChange={(e) => addImages(e.target.files)} />
                    <span>⌾</span>
                    <small>Camera</small>
                  </label>
                </div>
              </div>

              <div className="ld-field ld-span-all">
                <label htmlFor="ld-comments">Comments</label>
                <input id="ld-comments" name="comments" value={item.comments} onChange={onItemChange} placeholder="Optional" />
              </div>
            </div>

            {/* valuation chain */}
            {netWeight > 0 && (
              <div className="ld-chain">
                <b>{n(item.gross_weight).toFixed(3)} g</b><span className="op">gross</span>
                {[["stone_weight", "stone"], ["slack", "shellac"], ["percentage_deduction", "reduction"]]
                  .filter(([f]) => n(item[f]) > 0)
                  .map(([f, lbl]) => (
                    <React.Fragment key={f}>
                      <span className="neg">− {n(item[f]).toFixed(3)} g</span>
                      <span className="op">{lbl}</span>
                    </React.Fragment>
                  ))}
                <span className="op">=</span>
                <span className="res">{netWeight.toFixed(3)} g net</span>
                {n(item.karat) > 0 ? (
                  <>
                    <span className="op">×</span>
                    <span>{item.karat}K ({((n(item.karat) / 24) * 100).toFixed(1)}%)</span>
                    <span className="op">=</span>
                    <span className="res">{pureEquivalent.toFixed(3)} g pure</span>
                  </>
                ) : (
                  <span className="ld-warn-inline">no karat — valued at face</span>
                )}
                <span className="op">×</span>
                <span>₹{money(n(item.bank_gold_rate) || marketRate)}/g</span>
                <span className="op">=</span>
                <b>₹ {money(appraisedValue)}</b>
              </div>
            )}

            <div className="ld-actions">
              <button type="button" className="ld-btn" onClick={() => { setItem(EMPTY_ITEM); setEditIndex(null); setItemErrors({}); }}>
                Reset
              </button>
              <button type="button" className="ld-btn ld-btn-primary" onClick={saveItem}>
                {editIndex !== null ? "Update Item" : "Add Item"}
              </button>
            </div>
          </div>

          {/* items table with totals */}
          {items.length > 0 && (
            <table className="ld-table">
              <thead>
                <tr>
                  <th>Item</th><th>Karat</th><th className="r">Net wt</th><th className="r">Value</th><th />
                </tr>
              </thead>
              <tbody>
                {items.map((g, i) => (
                  <tr key={i}>
                    <td>
                      <b>{g.gold_name || "Item"}</b>
                      <div className="ld-hint">{g.gold_type} · {g.hallmark}</div>
                    </td>
                    <td>{g.karat ? `${g.karat}K` : "—"}</td>
                    <td className="r">{n(g.weight).toFixed(3)} g</td>
                    <td className="r"><b>₹ {money(g.appraised_value)}</b></td>
                    <td className="r">
                      <button type="button" className="ld-btn ld-btn-sm" onClick={() => editItem(i)}>Edit</button>
                      <button type="button" className="ld-btn ld-btn-sm ld-danger" onClick={() => removeItem(i)}>Remove</button>
                    </td>
                  </tr>
                ))}
                <tr className="ld-total-row">
                  <td colSpan={2}><b>Total</b></td>
                  <td className="r"><b>{n(formData?.totalGoldWeight).toFixed(3)} g</b></td>
                  <td className="r"><b>₹ {money(totalValue)}</b></td>
                  <td />
                </tr>
              </tbody>
            </table>
          )}
        </section>

        {/* ================= LOAN TERMS ================= */}
        <section className="ds-card">
          <header className="ds-card-head">
            <span className="ds-card-title">Loan Terms</span>
            {scheme?.name && <span className="ds-badge ds-badge-info">{scheme.name}</span>}
          </header>
          <div className="ds-card-body">
            <div className="ld-terms-grid">
              <div className="ld-field">
                <label htmlFor="ld-amount">Loan Amount <span className="ld-req">*</span></label>
                <div className="ld-combo">
                  <span className="ld-pre">₹</span>
                  <input id="ld-amount" className="ld-money" value={formData?.loanAmount || ""}
                    onChange={setAmount} onBlur={clampAmount} inputMode="numeric" placeholder="0" />
                </div>
                <p className="ld-note">
                  {totalValue > 0
                    ? <>Max <b>₹{money(eligible)}</b> · {appliedLtv}% LTV on ₹{money(totalValue)}
                        {schemeMax > 0 && byLtv > schemeMax ? ` · scheme cap \u20B9${money(schemeMax)}` : ""}</>
                    : "Add gold items to set the limit"}
                </p>
                {overLimit && <p className="ld-err">Exceeds limit by ₹{money(n(formData.loanAmount) - eligible)}</p>}
                {underMin && <p className="ld-warn">Below scheme minimum ₹{money(schemeMin)}</p>}
              </div>

              <div className="ld-field">
                <label htmlFor="ld-tenure">Tenure <span className="ld-req">*</span></label>
                <div className="ld-combo">
                  <input id="ld-tenure" className="ld-money" value={formData?.loanTenure || ""}
                    onChange={(e) => /^\d*$/.test(e.target.value) && setTenure(e.target.value)}
                    inputMode="numeric" placeholder="0" />
                  <select value={tenureUnit} onChange={(e) => setTenureUnit?.(e.target.value)}>
                    <option value="days">Days</option>
                    <option value="months">Months</option>
                    <option value="years">Years</option>
                  </select>
                </div>
                <p className="ld-note">
                  {scheme?.max_tenure > 0
                    ? <>Scheme max <b>{scheme.max_tenure}</b> {(scheme.scheme_type || "month")}s</>
                    : "No tenure cap on this scheme"}
                </p>
                <div className="ld-chips">
                  {quickTenures.map((v) => (
                    <button key={v} type="button"
                      className={`ld-chip ${n(formData?.loanTenure) === v ? "on" : ""}`}
                      onClick={() => setTenure(String(v))}>{v}</button>
                  ))}
                </div>
              </div>

              <div className="ld-field">
                <label>Interest Rate</label>
                <div className="ld-rate">
                  {n(formData?.interest) > 0 ? `${formData.interest}%` : "—"}
                  <span className="ld-rate-sub">p.a.</span>
                </div>
                <p className="ld-note">{scheme ? "Set by scheme, follows tenure slab" : "Select a scheme above"}</p>
                {Array.isArray(scheme?.tiers) && (
                  <div className="ld-slabs">
                    {scheme.tiers.map((t, i) => (
                      <div key={i} className={`ld-slab ${n(formData?.interest) === n(t.interest_rate) ? "on" : ""}`}>
                        <span className="rg">{t.duration_min}–{t.duration_max}</span>
                        <span className="rt">{t.interest_rate}%</span>
                      </div>
                    ))}
                    {n(scheme?.rebate_rate) > 0 && (
                      <div className="ld-slab rebate">
                        <span className="rg">on-time</span>
                        <span className="rt">−{scheme.rebate_rate}%</span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* ================= SANCTION SUMMARY ================= */}
      <aside className="ld-rail">
        <section className="ds-card">
          <header className="ds-card-head"><span className="ds-card-title">Sanction Summary</span></header>
          <div className="ds-card-body">
            <div className="ds-headline">
              <div className="k">Eligible Loan</div>
              <div className="v">₹ {money(eligible)}</div>
              <div className="s">
                {appliedLtv}% LTV on ₹{money(totalValue)}
                {totalValue > 0 ? ` · capped by ${cappedBy}` : ""}
              </div>
            </div>

            <p className="ds-section-title">Collateral</p>
            <div className="ds-row"><span className="k">Items</span><span className="v">{items.length}</span></div>
            <div className="ds-row"><span className="k">Net weight</span><span className="v">{n(formData?.totalGoldWeight).toFixed(3)} g</span></div>
            <div className="ds-row"><span className="k">Appraised value</span><span className="v">₹ {money(totalValue)}</span></div>

            <p className="ds-section-title ld-mt">Repayment</p>
            <div className="ds-row"><span className="k">Principal</span><span className="v">₹ {money(formData?.loanAmount)}</span></div>
            <div className="ds-row"><span className="k">Rate</span><span className="v">{formData?.interest || 0}% p.a.</span></div>
            <div className="ds-row"><span className="k">Tenure</span><span className="v">{formData?.loanTenure || 0} {tenureUnit}</span></div>
            {preview && (
              <>
                <div className="ds-row"><span className="k">Monthly interest</span><span className="v">₹ {money(preview.monthly)}</span></div>
                <div className="ds-row"><span className="k">Total interest</span><span className="v">₹ {money(preview.interest)}</span></div>
                <div className="ds-row ds-row-total">
                  <span className="k">Total repayable</span>
                  <span className="v">₹ {money(preview.total)}</span>
                </div>
              </>
            )}

            {!scheme && <div className="ds-alert ds-alert-warn ld-mt">Select a scheme to price this loan.</div>}
            {scheme && items.length === 0 && <div className="ds-alert ds-alert-warn ld-mt">Add at least one gold item.</div>}
            {overLimit && <div className="ds-alert ds-alert-bad ld-mt">Loan amount exceeds the eligible limit.</div>}
          </div>
        </section>
      </aside>

      {photoPreview && (
        <div className="ld-lightbox" onClick={() => setPhotoPreview(null)} role="dialog" aria-modal="true">
          <img src={photoPreview} alt="Gold item preview" />
        </div>
      )}
    </div>
  );
}

export default LoanDetailsStep;

import React, { useState, useEffect, useContext, useMemo, useRef } from "react";
import { AVG_DAYS_PER_MONTH } from "../utils/tenure";
import "../Styles/GLTenure.css";
import Api from "../api/api";
import UserContext from "../Context/UserContext";

import { toast } from "../utils/toast";
import { log } from "../utils/logger";
const UNIT_TO_PERIOD = {
  days: "D",
  months: "M",
  years: "Y",
};

const PERIOD_TO_UNIT = {
  D: "days",
  M: "months",
  Y: "years",
};

// Match GoldLoanForm & GLDocumentUpload
// AVG_DAYS_PER_MONTH imported from ../utils/tenure (#65)

// Helper: Normalize tenure unit
const normalizeTenureUnit = (unit) => {
  if (unit === "days" || unit === "months" || unit === "years") return unit;
  return "days"; // fallback
};

function GLTenure({
  formData,
  setFormData,
  tenureUnit: rawTenureUnit,
  setTenureUnit,
  isEditMode,
}) {

  const tenureUnit = normalizeTenureUnit(rawTenureUnit); // sanitize input

  // ---- Eligibility (standard gold-loan practice) --------------------------
  // Maximum advance = appraised value x scheme LTV, then capped by the
  // scheme's own maximum loan amount. This is the ceiling the borrower can
  // draw — not the raw appraised value, which was previously used and let
  // operators sanction more than the scheme permits.
  const _scheme = formData?.scheme && typeof formData.scheme === "object"
    ? formData.scheme
    : null;
  const _ltv = Number(_scheme?.ltv_percent) || 75;
  const _schemeMax = Number(_scheme?.max_loan_amount) || 0;
  const _schemeMin = Number(_scheme?.min_loan_amount) || 0;
  const _appraised = Number(formData?.totalAppraisedValue) || 0;
  const _byLtv = (_appraised * _ltv) / 100;
  const eligibleLoanAmount = Math.floor(
    _schemeMax > 0 ? Math.min(_byLtv, _schemeMax) : _byLtv,
  );

  // ---- Rate follows the tenure slab ---------------------------------------
  // The scheme's slabs escalate the rate with duration, so the applicable rate
  // depends on the tenure the operator picks — not just the first slab.
  //
  // Deliberately depends on PRIMITIVES only (never the scheme object), and
  // guards with a ref, because another effect in this file also writes
  // formData.interest. Two effects writing the same field on object-identity
  // deps can ping-pong into an infinite render loop.
  const lastAppliedRate = useRef(null);

  const applicableSlabRate = (() => {
    const tiers = _scheme?.tiers;
    if (!Array.isArray(tiers) || tiers.length === 0) return null;

    const tenure = Number(formData?.loanTenure) || 0;
    if (tenure <= 0) return null;

    const days =
      tenureUnit === "months"
        ? tenure * 30
        : tenureUnit === "years"
          ? tenure * 365
          : tenure;
    const schemeType = _scheme.scheme_type || "month";
    const inSchemeUnit =
      schemeType === "day" ? days : schemeType === "year" ? days / 365 : days / 30;

    const sorted = [...tiers].sort(
      (a, b) => Number(a.duration_min) - Number(b.duration_min),
    );
    const hit =
      sorted.find(
        (t) =>
          inSchemeUnit >= Number(t.duration_min) &&
          inSchemeUnit <= Number(t.duration_max),
      ) ||
      (inSchemeUnit > Number(sorted[sorted.length - 1].duration_max)
        ? sorted[sorted.length - 1]
        : sorted[0]);

    return hit?.interest_rate != null ? String(hit.interest_rate) : null;
  })();

  useEffect(() => {
    if (!applicableSlabRate) return;
    // Only write when THIS effect has not already applied that value, so it
    // cannot fight the scheme-matching effect above.
    if (lastAppliedRate.current === applicableSlabRate) return;
    lastAppliedRate.current = applicableSlabRate;
    setFormData((prev) =>
      String(prev.interest) === applicableSlabRate
        ? prev
        : { ...prev, interest: applicableSlabRate },
    );
  }, [applicableSlabRate, setFormData]);
  log.debug("tenureUnit:", tenureUnit);

  const [words, setWords] = useState("zero");
  const [displayValue, setDisplayValue] = useState("");
  const [tenantDetails, setTenantDetails] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const { user } = useContext(UserContext);

  // Configurable limits
  const MAX_INTEREST_RATE = 50;
  const MAX_TENURE = {
    days: 3600,
    months: 120,
    years: 10,
  };

  // ====================== STRONG CLEAN SCHEME NAME EXTRACTION ======================
  // This forcefully extracts only the scheme name even if full JSON string comes
  const currentSchemeName = useMemo(() => {
    if (!formData.scheme) return "";

    let input = formData.scheme;

    // If it's already an object
    if (typeof input === "object" && input !== null) {
      return (input.name || "").trim();
    }

    // If it's a string (JSON or raw)
    if (typeof input === "string") {
      // Extract name from JSON format
      const nameMatch = input.match(/"name"\s*:\s*"([^"]+)"/i);
      if (nameMatch && nameMatch[1]) {
        return nameMatch[1].trim();
      }

      // Direct match for test scheme
      const testMatch = input.match(/TEST WITH DAILY/i);
      if (testMatch) return "TEST WITH DAILY";

      // Last resort - clean all junk characters
      return input
        .replace(/["{}:\\,\[\]]/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .substring(0, 60);
    }

    return "";
  }, [formData.scheme]);

  // ====================== FORCE CLEAN SCHEME IN EDIT MODE ======================
  // This is the most important fix - it cleans the scheme object so JSON doesn't show anywhere
  useEffect(() => {
    if (!isEditMode || !currentSchemeName || !formData.scheme) return;

    const tenantSchemes = tenantDetails?.interest_schemes?.schemes || [];
    const matched = tenantSchemes.find(
      (s) => s.name?.trim().toLowerCase() === currentSchemeName.toLowerCase()
    );

    const cleanScheme = matched ? matched : { name: currentSchemeName };

    // Only update if actually different to avoid infinite loop
    const currentStr = JSON.stringify(formData.scheme);
    const cleanStr = JSON.stringify(cleanScheme);

    if (currentStr !== cleanStr) {
      log.debug("🔧 Forcing clean scheme:", currentSchemeName);
      setFormData((prev) => ({
        ...prev,
        scheme: cleanScheme,
      }));
    }
  }, [
    isEditMode,
    currentSchemeName,
    tenantDetails?.interest_schemes?.schemes,
    setFormData,
  ]);

  // ====================== AVAILABLE SCHEMES ======================
  const availableSchemes = useMemo(() => {
    const tenantSchemes = tenantDetails?.interest_schemes?.schemes || [];
    let list = [...tenantSchemes];

    if (isEditMode && currentSchemeName) {
      const exists = tenantSchemes.some(
        (s) => s.name?.trim().toLowerCase() === currentSchemeName.toLowerCase()
      );

      if (!exists) {
        list.unshift({ name: currentSchemeName });
      }
    }
    return list;
  }, [tenantDetails?.interest_schemes?.schemes, currentSchemeName, isEditMode]);

  // ====================== EDIT MODE - SCHEME SYNC ======================
  useEffect(() => {
    if (!isEditMode || !currentSchemeName || !tenantDetails) return;

    const tenantSchemes = tenantDetails?.interest_schemes?.schemes || [];
    const matched = tenantSchemes.find(
      (s) => s.name?.trim().toLowerCase() === currentSchemeName.toLowerCase()
    );

    if (matched) {
      log.debug("✅ Matched scheme from tenant:", matched.name);
      setFormData((prev) => ({
        ...prev,
        scheme: matched,
        interest: String(
          matched.tiers?.[0]?.interest_rate || prev.interest || ""
        ),
        loanTenure: prev.loanTenure || Number(matched.tiers?.[0]?.duration_min),
      }));
    } else {
      log.debug("⚠️ Legacy scheme (no match):", currentSchemeName);
      setFormData((prev) => ({
        ...prev,
        scheme: { name: currentSchemeName },
      }));
    }
  }, [
    isEditMode,
    currentSchemeName,
    tenantDetails?.interest_schemes?.schemes,
    setFormData,
  ]);

  // 🔁 Sync displayValue when unit or loanTenure changes
  useEffect(() => {
    const rawVal = Number(formData.loanTenure) || 0;
    setDisplayValue(
      tenureUnit === "years"
        ? rawVal === 0
          ? "0"
          : rawVal.toString()
        : rawVal.toString()
    );
  }, [tenureUnit, formData.loanTenure]);

  // 📥 Fetch tenant details
  const fetchTenantDetails = async () => {
    if (!user?.tenant_id) {
      setError("User tenant not identified.");
      return;
    }

    try {
      setLoading(true);
      setError(null);

      const url = `${import.meta.env.VITE_BACKEND_URL}/tenant/getTenant/${
        user.tenant_id
      }`;
      const response = await Api.get(url, { withCredentials: true });

      const data = response.data?.data;
      if (!data) throw new Error("No tenant data");

      const { tenant_app_themes, ...rest } = data;
      setTenantDetails(rest);
    } catch (err) {
      console.error("Failed to fetch tenant:", err);
      setError("Failed to load tenant configuration.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user?.tenant_id) fetchTenantDetails();
  }, [user?.tenant_id]);

  // 🔘 Handle scheme selection
  const handleSchemeChange = (e) => {
    const schemeName = e.target.value?.trim();
    if (!schemeName) {
      setFormData((prev) => ({
        ...prev,
        scheme: null,
        interest: "",
        loanTenure: 0,
        payType: "E",
      }));
      setTenureUnit("days");
      setDisplayValue("0");
      return;
    }

    const isLegacy =
      isEditMode &&
      !tenantDetails?.interest_schemes?.schemes?.some(
        (s) => s.name?.trim().toLowerCase() === schemeName.toLowerCase()
      );

    if (isLegacy) {
      setFormData((prev) => ({
        ...prev,
        scheme: { name: schemeName },
      }));
      return;
    }

    const selectedScheme = tenantDetails?.interest_schemes?.schemes?.find(
      (s) => s.name?.trim() === schemeName
    );

    if (!selectedScheme?.tiers?.length) {
      toast.warning?.("Selected scheme has no valid tiers.");
      return;
    }

    const firstTier = selectedScheme.tiers[0];

    setFormData((prev) => ({
      ...prev,
      scheme: selectedScheme,
      interest: String(firstTier.interest_rate),
      loanTenure: firstTier.duration_min,
      payType: "E",
      tenureUnit: tenureUnit,
    }));
    setDisplayValue(String(firstTier.duration_min));
  };

  // 📝 Handle input changes
  const handleInputChange = (e) => {
    const { name, value } = e.target;

    // NOTE: validation deliberately happens OUTSIDE the setFormData updater.
    // React may invoke an updater more than once for a single change (and does
    // in StrictMode), so firing a toast inside it produced a stack of
    // duplicate warnings on every keystroke.
    if (name === "interest") {
      if (value !== "" && Number(value) > MAX_INTEREST_RATE) {
        toast.warning?.(`Interest Rate Maximum ${MAX_INTEREST_RATE} %`);
        return;
      }
      if (!/^\d*\.?\d{0,2}$/.test(value)) return;
      setFormData((prev) => ({ ...prev, interest: value }));
      return;
    }

    if (name === "loanAmount") {
      // Only digits; let the operator type freely.
      if (!/^\d*$/.test(value)) return;
      // Over-limit is surfaced as an inline message beneath the field rather
      // than a toast, so typing is never blocked mid-entry.
      setFormData((prev) => ({ ...prev, loanAmount: value }));
      return;
    }

    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  // 🧮 Handle tenure display input
  const handleDisplayChange = (e) => {
    let val = e.target.value.trim();
    if (tenureUnit === "years") {
      if (/^(\d*\.?\d{0,2})$/.test(val)) setDisplayValue(val);
    } else {
      if (/^\d*$/.test(val)) setDisplayValue(val);
    }
  };

  // Clamp the loan amount to what the scheme/LTV actually allows.
  // Typing is left unrestricted (blocking mid-entry is hostile), but the value
  // is snapped to the ceiling on blur so an over-limit figure can never be
  // carried forward into the sanction.
  const handleAmountBlur = () => {
    const entered = Number(formData.loanAmount) || 0;
    if (eligibleLoanAmount > 0 && entered > eligibleLoanAmount) {
      toast.warning?.(
        `Loan amount capped at \u20B9${eligibleLoanAmount.toLocaleString("en-IN")} (${_ltv}% LTV${
          _schemeMax > 0 && _byLtv > _schemeMax ? ", scheme maximum" : ""
        })`,
      );
      setFormData((prev) => ({ ...prev, loanAmount: String(eligibleLoanAmount) }));
    }
  };

  // Quick-pick tenure: commits the value straight through, because
  // handleDisplayChange only updates the display string and the real commit
  // normally happens on blur (which a button click never triggers).
  const applyQuickTenure = (v) => {
    const max = MAX_TENURE[tenureUnit];
    const num = Math.min(Number(v) || 0, max);
    setDisplayValue(String(num));
    setFormData((prev) => ({ ...prev, loanTenure: num }));
  };

  const handleDisplayBlur = () => {
    let num = displayValue === "" ? 0 : Number(displayValue);
    if (isNaN(num) || num < 0) {
      num = 0;
      setDisplayValue("0");
    }

    const max = MAX_TENURE[tenureUnit];
    if (num > max) {
      toast.warning?.(
        `Maximum tenure is ${max} ${
          tenureUnit === "years" ? "year" : tenureUnit
        }`
      );
      num = max;
      setDisplayValue(
        tenureUnit === "years"
          ? num.toFixed(2).replace(/\.00$/, "")
          : String(num)
      );
    }

    setFormData((prev) => ({ ...prev, loanTenure: num }));
  };

  // 🔁 Handle unit change WITH CONVERSION
  const handleUnitChange = (e) => {
    const newUnit = normalizeTenureUnit(e.target.value);

    // Convert current value to days
    let currentDays = 0;
    const currentVal = Number(formData.loanTenure) || 0;
    switch (tenureUnit) {
      case "days":
        currentDays = currentVal;
        break;
      case "months":
        currentDays = currentVal * AVG_DAYS_PER_MONTH;
        break;
      case "years":
        currentDays = currentVal * 360;
        break;
      default:
        currentDays = currentVal;
    }

    // Convert days to new unit
    let newLoanTenure = 0;
    switch (newUnit) {
      case "days":
        newLoanTenure = Math.round(currentDays);
        break;
      case "months":
        newLoanTenure = currentDays / AVG_DAYS_PER_MONTH;
        break;
      case "years":
        newLoanTenure = currentDays / 360;
        break;
      default:
        newLoanTenure = Math.round(currentDays);
    }

    // Round appropriately
    if (newUnit === "years") {
      newLoanTenure = parseFloat(newLoanTenure.toFixed(2));
    } else {
      newLoanTenure = Math.round(newLoanTenure);
    }

    // Enforce max limit
    if (newLoanTenure > MAX_TENURE[newUnit]) {
      newLoanTenure = MAX_TENURE[newUnit];
    }

    log.debug("newunit:", newUnit);

    setTenureUnit(newUnit);
    setFormData((prev) => ({
      ...prev,
      loanTenure: newLoanTenure,
      tenureUnit: newUnit,
    }));
    setDisplayValue(newLoanTenure.toString());
  };

  // 🔢 Indian number to words
  function numberToIndianWords(num) {
    if (num === 0) return "zero";
    const ones = [
      "",
      "one",
      "two",
      "three",
      "four",
      "five",
      "six",
      "seven",
      "eight",
      "nine",
      "ten",
      "eleven",
      "twelve",
      "thirteen",
      "fourteen",
      "fifteen",
      "sixteen",
      "seventeen",
      "eighteen",
      "nineteen",
    ];
    const tens = [
      "",
      "",
      "twenty",
      "thirty",
      "forty",
      "fifty",
      "sixty",
      "seventy",
      "eighty",
      "ninety",
    ];
    const scales = ["", "thousand", "lakh", "crore"];

    function convertLessThanThousand(n) {
      if (n < 20) return ones[n];
      if (n < 100)
        return tens[Math.floor(n / 10)] + (n % 10 ? " " + ones[n % 10] : "");
      return (
        ones[Math.floor(n / 100)] +
        " hundred" +
        (n % 100 ? " and " + convertLessThanThousand(n % 100) : "")
      );
    }

    let parts = [],
      temp = num,
      idx = 0;
    while (temp > 0) {
      parts.push(idx === 0 ? temp % 1000 : temp % 100);
      temp = Math.floor(temp / (idx === 0 ? 1000 : 100));
      idx++;
    }

    let res = "";
    for (let i = parts.length - 1; i >= 0; i--) {
      if (parts[i] !== 0) {
        const part = convertLessThanThousand(parts[i]);
        res += (res ? " " : "") + part + (scales[i] ? " " + scales[i] : "");
      }
    }
    return res.trim()?.toUpperCase();
  }

  // 📏 Slider helpers
  const getSliderMax = () => MAX_TENURE[tenureUnit];
  const getSliderStep = () => (tenureUnit === "years" ? 0.1 : 1);
  const getSliderValue = () => Number(formData.loanTenure) || 0;

  const getSliderLabels = () => {
    const max = getSliderMax();
    const abbr = { days: "D", months: "M", years: "Y" }[tenureUnit] || "M";
    const step = max / 4;
    return [0, step, step * 2, step * 3, max].map((v, i) =>
      i === 4
        ? `${Math.round(v)}${abbr}`
        : tenureUnit === "years"
        ? v.toFixed(1)
        : Math.round(v)
    );
  };

  const formatUnitLabel = (unit) =>
    ({ days: "Days", months: "Months", years: "Years" }[unit] || "Months");

  // 💡 Get payment details from user context (or default)
  const paymentDetails = user?.payment_type || ["EMI", "BP", "BPM"];

  // 💡 Ensure payType is initialized
  useEffect(() => {
    if (!paymentDetails?.length) return;

    const map = { EMI: "E", BP: "BP", BPM: "BPM" };
    const allowedTypes = paymentDetails.map((p) => map[p]).filter(Boolean);

    if (allowedTypes.length && !allowedTypes.includes(formData.payType)) {
      setFormData((prev) => ({
        ...prev,
        payType: allowedTypes[0],
      }));
    }
  }, [paymentDetails, formData.payType, setFormData]);

  // 🔁 Update words whenever loanAmount changes
  useEffect(() => {
    const amount = Number(formData.loanAmount) || 0;
    setWords(amount > 0 ? numberToIndianWords(amount) : "ZERO");
  }, [formData.loanAmount]);

  // ✅ CORE CALCULATION
  const calculation = useMemo(() => {
    const P = Number(formData.loanAmount) || 0;
    const r = Number(formData.interest) || 0;
    const N_days = (() => {
      const val = Number(formData.loanTenure) || 0;
      switch (tenureUnit) {
        case "days":
          return val;
        case "months":
          return Math.ceil(val * AVG_DAYS_PER_MONTH);
        case "years":
          return Math.ceil(val * 360);
        default:
          return val;
      }
    })();

    const annualRate = r / 100;
    const dailyRate = annualRate / 360;
    const totalInterest = P * dailyRate * N_days;
    const totalPayable = P + totalInterest;
    const effectiveMonths = Math.max(1, Math.ceil(N_days / 30));

    let displayLabel = "";
    let displayValue = 0;

    switch (formData.payType) {
      case "E":
        displayLabel = "Monthly EMI";
        displayValue = totalPayable / effectiveMonths;
        break;
      case "BP":
        displayLabel = "Total Payable at End";
        displayValue = totalPayable;
        break;
      case "BPM":
        displayLabel = "Monthly Interest";
        displayValue = totalInterest / effectiveMonths;
        break;
      default:
        displayLabel = "—";
        displayValue = 0;
    }

    return {
      totalInterest: +totalInterest.toFixed(2),
      totalPayable: +totalPayable.toFixed(2),
      displayLabel,
      displayValue: +displayValue.toFixed(2),
      effectiveMonths,
      N_days,
    };
  }, [
    formData.loanAmount,
    formData.interest,
    formData.loanTenure,
    formData.payType,
    tenureUnit,
  ]);

  const getDisplayTenureValue = () => Number(formData.loanTenure) || 0;
  const tenureUnitLabel = formatUnitLabel(tenureUnit);

  return (
    <div className="Loan-tenure-main">
      {/* Loading & Error */}
      {loading && (
        <div className="text-sm text-ink-800 py-1 px-2 bg-ink-50 rounded">
          Loading tenant configuration...
        </div>
      )}
      {error && (
        <div className="text-sm text-red-600 py-1 px-2 bg-red-50 rounded">
          {error}
        </div>
      )}

      {/* Scheme selection and the gold summary now live at the top of this
          same page (Gold Details), so they are not repeated here. */}

      {/* ================= LOAN TERMS =================
          Rebuilt as a dense, form-first block. Sliders are gone: on a
          sanction screen the operator types an exact figure, and a slider
          whose range is 0-0 (before any gold is entered) is worse than
          useless. Every field states its own limit instead. */}
      <div className="lt-panel">
        <div className="lt-panel-head">
          <span className="lt-panel-title">Loan Terms</span>
          {_scheme?.name ? (
            <span className="lt-scheme-chip">{_scheme.name}</span>
          ) : (
            <span className="lt-scheme-chip lt-muted">No scheme selected</span>
          )}
        </div>

        <div className="lt-grid">
          {/* ---- Loan amount ---- */}
          <div className="lt-field">
            <label className="lt-label">
              Loan Amount <span className="lt-req">*</span>
            </label>
            <div className="lt-input-wrap">
              <span className="lt-prefix">₹</span>
              <input
                className="lt-input"
                name="loanAmount"
                onChange={handleInputChange}
                onBlur={handleAmountBlur}
                value={formData.loanAmount || ""}
                type="text"
                inputMode="numeric"
                autoComplete="off"
                placeholder="0"
              />
            </div>
            <div className="lt-hint">
              {_appraised > 0 ? (
                <>
                  Max <b>₹{eligibleLoanAmount.toLocaleString("en-IN")}</b>
                  <span className="lt-dim">
                    {" "}
                    · {_ltv}% LTV on ₹{_appraised.toLocaleString("en-IN")}
                    {_schemeMax > 0 && _byLtv > _schemeMax
                      ? ` · scheme cap ₹${_schemeMax.toLocaleString("en-IN")}`
                      : ""}
                  </span>
                </>
              ) : (
                <span className="lt-dim">Add gold items to set the limit</span>
              )}
            </div>
            {words && words !== "zero" && (
              <div className="lt-words">{words}</div>
            )}
            {Number(formData.loanAmount) > eligibleLoanAmount &&
              eligibleLoanAmount > 0 && (
                <div className="lt-alert lt-alert-bad">
                  Exceeds eligible limit by ₹
                  {(
                    Number(formData.loanAmount) - eligibleLoanAmount
                  ).toLocaleString("en-IN")}
                </div>
              )}
            {_schemeMin > 0 &&
              Number(formData.loanAmount) > 0 &&
              Number(formData.loanAmount) < _schemeMin && (
                <div className="lt-alert lt-alert-warn">
                  Below scheme minimum ₹{_schemeMin.toLocaleString("en-IN")}
                </div>
              )}
          </div>

          {/* ---- Tenure ---- */}
          <div className="lt-field">
            <label className="lt-label">
              Tenure <span className="lt-req">*</span>
            </label>
            <div className="lt-input-wrap">
              <input
                className="lt-input"
                value={displayValue === "0" ? "" : displayValue}
                onChange={handleDisplayChange}
                onBlur={handleDisplayBlur}
                onKeyDown={(e) => e.key === "Enter" && handleDisplayBlur()}
                type="text"
                inputMode="numeric"
                autoComplete="off"
                placeholder="0"
              />
              <select
                className="lt-unit"
                value={tenureUnit}
                onChange={handleUnitChange}
              >
                <option value="days">Days</option>
                <option value="months">Months</option>
                <option value="years">Years</option>
              </select>
            </div>
            <div className="lt-hint">
              {_scheme?.max_tenure > 0 ? (
                <>
                  Scheme max <b>{_scheme.max_tenure}</b>{" "}
                  {(_scheme.scheme_type || "month") + "s"}
                </>
              ) : (
                <span className="lt-dim">No tenure cap on this scheme</span>
              )}
            </div>
            {/* Quick picks beat dragging a 0-3600 slider */}
            <div className="lt-quick">
              {(tenureUnit === "days"
                ? [30, 60, 90, 180]
                : tenureUnit === "months"
                  ? [3, 6, 12, 24]
                  : [1, 2, 3, 5]
              ).map((v) => (
                <button
                  key={v}
                  type="button"
                  className={`lt-chip ${
                    Number(displayValue) === v ? "lt-chip-on" : ""
                  }`}
                  onClick={() => applyQuickTenure(v)}
                >
                  {v}
                </button>
              ))}
            </div>
          </div>

          {/* ---- Rate (scheme-driven, read-only) ---- */}
          <div className="lt-field">
            <label className="lt-label">Interest Rate</label>
            <div className="lt-rate">
              {Number(formData.interest) > 0 ? `${formData.interest}%` : "—"}
              <span className="lt-rate-sub">p.a.</span>
            </div>
            <div className="lt-hint">
              {_scheme?.name ? (
                <span className="lt-dim">Set by scheme, follows tenure slab</span>
              ) : (
                <span className="lt-dim">Select a scheme above</span>
              )}
            </div>
            {Array.isArray(_scheme?.tiers) && _scheme.tiers.length > 0 && (
              <div className="lt-slabs">
                {_scheme.tiers.map((t, i) => (
                  <div
                    key={i}
                    className={`lt-slab ${
                      Number(formData.interest) === Number(t.interest_rate)
                        ? "lt-slab-on"
                        : ""
                    }`}
                  >
                    <span className="lt-slab-range">
                      {t.duration_min}–{t.duration_max}
                    </span>
                    <span className="lt-slab-rate">{t.interest_rate}%</span>
                  </div>
                ))}
                {Number(_scheme?.rebate_rate) > 0 && (
                  <div className="lt-slab lt-slab-rebate">
                    <span className="lt-slab-range">on-time</span>
                    <span className="lt-slab-rate">
                      −{_scheme.rebate_rate}%
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* The old tenure slider block lived here; tenure is now captured in
          the Loan Terms grid above with quick-pick chips. */}

      {/* 🔹 PAYMENT TYPE CARDS — EDIT MODE ONLY */}
      {isEditMode && (
        <div className="loan-tenure-sections">
          <div className="loan-tenure-head">
            <p className="loan-tenure-section-label">
              Repayment Mode <span>*</span>
            </p>
          </div>
          <div className="card-container flex flex-row flex-wrap gap-4 mt-3">
            {(() => {
              const pt = String(formData.payType || "").trim();
              return (
                <>
                  {paymentDetails.includes("EMI") && (
                    <div
                      className="card flex-1 min-w-[140px] max-w-[200px] p-3 rounded-lg border cursor-pointer transition-all text-center"
                      style={{
                        backgroundColor: pt === "E" ? "#2563eb" : "var(--ds-surface)",
                        color: pt === "E" ? "var(--ds-surface)" : "#000",
                        borderColor: pt === "E" ? "#2563eb" : "#d1d5db",
                      }}
                      onClick={() =>
                        setFormData((prev) => ({ ...prev, payType: "E" }))
                      }
                    >
                      <p>
                        <b>EMI</b>
                      </p>
                      <p className="mt-1">
                        ₹ {Math.ceil(calculation.displayValue) || "0"} / month
                      </p>
                      <p className="text-xs mt-1 opacity-80">
                        {getDisplayTenureValue()} {tenureUnitLabel}
                      </p>
                    </div>
                  )}

                  {paymentDetails.includes("BP") && (
                    <div
                      className="card flex-1 min-w-[140px] max-w-[200px] p-3 rounded-lg border cursor-pointer transition-all text-center"
                      style={{
                        backgroundColor: pt === "BP" ? "#2563eb" : "var(--ds-surface)",
                        color: pt === "BP" ? "var(--ds-surface)" : "#000",
                        borderColor: pt === "BP" ? "#2563eb" : "#d1d5db",
                      }}
                      onClick={() =>
                        setFormData((prev) => ({ ...prev, payType: "BP" }))
                      }
                    >
                      <p>
                        <b>Bullet Payment</b>
                      </p>
                      <p className="mt-1">
                        ₹ {Math.round(calculation.totalPayable)} at end
                      </p>
                      <p className="text-xs mt-1 opacity-80">
                        after {getDisplayTenureValue()} {tenureUnitLabel}
                      </p>
                    </div>
                  )}

                  {paymentDetails.includes("BPM") && (
                    <div
                      className="card flex-1 min-w-[140px] max-w-[200px] p-3 rounded-lg border cursor-pointer transition-all text-center"
                      style={{
                        backgroundColor: pt === "BPM" ? "#2563eb" : "var(--ds-surface)",
                        color: pt === "BPM" ? "var(--ds-surface)" : "#000",
                        borderColor: pt === "BPM" ? "#2563eb" : "#d1d5db",
                      }}
                      onClick={() =>
                        setFormData((prev) => ({ ...prev, payType: "BPM" }))
                      }
                    >
                      <p>
                        <b>Bullet + Monthly Interest</b>
                      </p>
                      <p className="mt-1">
                        ₹ {Math.ceil(calculation.displayValue)}/month
                      </p>
                      <p className="text-xs mt-1 opacity-80">
                        Principal ₹
                        {Math.round(Number(formData.loanAmount)).toLocaleString(
                          "en-IN"
                        )}
                        <br />
                        after {getDisplayTenureValue()} {tenureUnitLabel}
                      </p>
                    </div>
                  )}
                </>
              );
            })()}
          </div>
        </div>
      )}
    </div>
  );
}

export default GLTenure;

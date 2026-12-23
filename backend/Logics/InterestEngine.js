/**
 * ============================================================================
 * INTEREST ENGINE  —  Muthoot-style gold loan pricing
 * ============================================================================
 *
 * Central place for all loan money math. Pure functions only (no DB, no I/O)
 * so this can be unit-tested and reasoned about.
 *
 * WHAT THIS SUPPORTS
 *   1. Slab (tier) based interest — rate escalates as the loan ages, which the
 *      app already did. Kept and formalised here.
 *   2. Monthly compounding — interest compounds monthly at whichever slab rate
 *      applies to that month (the industry-standard gold loan model).
 *      Simple interest is still supported for backward compatibility.
 *   3. Rebate for prompt payment — schemes may quote a headline rate that only
 *      applies if the borrower services 100% of interest on time. If they lapse,
 *      the full (un-rebated) rate applies.
 *   4. Scheme constraints — min/max loan amount, LTV %, max tenure.
 *   5. Charge schedule — processing/service, token, notice, safe custody,
 *      stamp duty.
 *
 * BACKWARD COMPATIBILITY
 *   Every new scheme field is OPTIONAL. A legacy scheme that only has
 *   { name, scheme_type, tiers[] } behaves exactly as before when
 *   interest_method is absent and no rebate/constraints/charges are set.
 *   normaliseScheme() fills in safe defaults.
 *
 * MONEY SAFETY
 *   - All rupee outputs are rounded to 2 decimals at the boundary only;
 *     intermediate math stays full precision to avoid drift.
 *   - Rates are percent per annum (e.g. 23 means 23% p.a.), matching how the
 *     existing `interest_rate` column and scheme tiers already store them.
 */

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Round to 2dp and return a Number (never a string). */
const money = (n) => Number((Number(n) || 0).toFixed(2));

/** Clamp a number between lo and hi. */
const clamp = (n, lo, hi) => Math.min(Math.max(n, lo), hi);

const num = (v, fallback = 0) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
};

/**
 * Convert a scheme tenure into whole months, since compounding is monthly.
 * scheme_type "day" | "month" | "year" mirrors the existing tenant config.
 */
const tenureToMonths = (tenure, scheme_type = "month") => {
  const t = num(tenure, 0);
  if (t <= 0) return 0;
  if (scheme_type === "day") return t / 30;
  if (scheme_type === "year") return t * 12;
  return t; // month
};

// ---------------------------------------------------------------------------
// Scheme normalisation
// ---------------------------------------------------------------------------

const DEFAULT_CHARGES = {
  processing_percent: 0, // % of loan amount
  processing_min: 0, // floor in rupees (0 = no floor)
  processing_max: 0, // cap in rupees (0 = no cap)
  token_charge: 0, // flat per loan
  notice_charge: 0, // flat, applied per notice issued
  safe_custody_per_gram_per_month: 0, // per gram per month, billed at closure/renewal
  stamp_duty: 0, // flat
};

/**
 * Fill a scheme object with safe defaults so downstream math never sees
 * undefined. Legacy schemes pass through unchanged in behaviour.
 */
const normaliseScheme = (scheme) => {
  const s = scheme && typeof scheme === "object" ? scheme : {};

  const tiers = Array.isArray(s.tiers)
    ? s.tiers
        .map((t) => ({
          duration_min: num(t.duration_min, 0),
          duration_max: num(t.duration_max, 0),
          interest_rate: num(t.interest_rate, 0),
        }))
        .filter((t) => t.duration_max >= t.duration_min)
        .sort((a, b) => a.duration_min - b.duration_min)
    : [];

  return {
    name: s.name || "",
    scheme_type: s.scheme_type || "month",

    // 🔧 FIX #17 — a legacy scheme that predates the interest_method field
    // used to default to "compound_monthly", silently switching every such
    // scheme from simple to monthly-compound interest — a ~2.8-point overcharge
    // on a 24% p.a. one-year loan. The docblock claimed legacy schemes "behave
    // exactly as before"; they did not. An ABSENT field now means "simple"
    // (the historical behaviour). Only an explicit "compound_monthly" opts in.
    interest_method:
      s.interest_method === "compound_monthly" ? "compound_monthly" : "simple",

    // Percentage points knocked off the slab rate when the borrower has paid
    // 100% of interest due on time. e.g. base 23, rebate 1 -> effective 22.
    rebate_rate: Math.max(0, num(s.rebate_rate, 0)),

    // Constraints (0 / null = not enforced)
    min_loan_amount: Math.max(0, num(s.min_loan_amount, 0)),
    max_loan_amount: Math.max(0, num(s.max_loan_amount, 0)),

    // 🐛 BUG FIX: this used to default to 75.
    //
    // eligibleLoanAmount() treats the scheme LTV as an EXPLICIT, more
    // conservative override of the RBI tiered band. With a default of 75,
    // every scheme that did not set the field looked like it had deliberately
    // chosen 75% — so the tiered regime could NEVER award its 85% or 80%
    // bands, and the function reported applied_ltv: 85 while actually lending
    // at 75%.
    //
    // None of the live tenant schemes set ltv_percent, so in practice the
    // whole tiered-LTV feature was inert. null now means "not configured",
    // which is distinguishable from "configured to 75".
    ltv_percent:
      s.ltv_percent === undefined || s.ltv_percent === null
        ? null
        : clamp(num(s.ltv_percent, 75), 0, 100),

    max_tenure: Math.max(0, num(s.max_tenure, 0)),

    charges: { ...DEFAULT_CHARGES, ...(s.charges || {}) },

    tiers,
  };
};

// ---------------------------------------------------------------------------
// Slab resolution
// ---------------------------------------------------------------------------

/**
 * Find the slab rate that applies at a given elapsed duration.
 * `elapsed` is expressed in the scheme's own unit (months for scheme_type
 * "month", days for "day", etc.) — matching how tiers are authored.
 *
 * Falls back to the last (highest) tier once the loan ages past every slab,
 * which is the standard behaviour: the penal/top rate keeps applying.
 */
const resolveTierRate = (scheme, elapsed) => {
  const s = normaliseScheme(scheme);
  if (!s.tiers.length) return 0;

  const e = Math.max(0, num(elapsed, 0));

  const hit = s.tiers.find(
    (t) => e >= t.duration_min && e <= t.duration_max
  );
  if (hit) return hit.interest_rate;

  // Before the first slab starts -> use the first slab.
  if (e < s.tiers[0].duration_min) return s.tiers[0].interest_rate;

  // Past the last slab -> the final slab rate continues to apply.
  return s.tiers[s.tiers.length - 1].interest_rate;
};

/**
 * Apply the prompt-payment rebate to a slab rate.
 * Never returns below 0.
 */
const applyRebate = (baseRate, scheme, interestPaidOnTime) => {
  const s = normaliseScheme(scheme);
  if (!interestPaidOnTime || s.rebate_rate <= 0) return num(baseRate, 0);
  return Math.max(0, num(baseRate, 0) - s.rebate_rate);
};

// ---------------------------------------------------------------------------
// Core interest calculation
// ---------------------------------------------------------------------------

/**
 * Calculate interest over a loan's life.
 *
 * Walks month by month so that:
 *   - the slab rate for THAT month is used (rates escalate over time), and
 *   - with compounding, each month's interest is charged on the running
 *     balance rather than the original principal.
 *
 * @param {Object} args
 * @param {number} args.principal          Loan amount (P)
 * @param {Object} args.scheme             Scheme config (may be legacy shape)
 * @param {number} args.months             Duration to calculate over, in months
 *                                         (fractional allowed for part months)
 * @param {boolean} args.interestPaidOnTime Whether the rebate should apply
 * @param {number} [args.flatRate]         Override: ignore slabs, use this rate
 *                                         (used for legacy loans that stored a
 *                                         single interest_rate on the row)
 * @returns {{ total_interest, total_amount, effective_rate_first_month,
 *             schedule: Array<{month, rate, interest, balance}> }}
 */
const calculateInterest = ({
  principal,
  scheme,
  months,
  interestPaidOnTime = false,
  flatRate = null,
}) => {
  const s = normaliseScheme(scheme);
  const P = Math.max(0, num(principal, 0));
  const totalMonths = Math.max(0, num(months, 0));

  if (P === 0 || totalMonths === 0) {
    return {
      total_interest: 0,
      total_amount: money(P),
      effective_rate_first_month: 0,
      schedule: [],
    };
  }

  const compounding = s.interest_method === "compound_monthly";

  let balance = P;
  let accruedInterest = 0;
  const schedule = [];
  let firstRate = 0;

  const wholeMonths = Math.floor(totalMonths);
  const partMonth = totalMonths - wholeMonths;

  const stepFor = (monthIndex, fraction) => {
    // Elapsed duration expressed in the scheme's authoring unit.
    const elapsedInSchemeUnit =
      s.scheme_type === "day"
        ? monthIndex * 30
        : s.scheme_type === "year"
          ? monthIndex / 12
          : monthIndex;

    const slabRate =
      flatRate !== null && flatRate !== undefined
        ? num(flatRate, 0)
        : resolveTierRate(s, elapsedInSchemeUnit);

    const rate = applyRebate(slabRate, s, interestPaidOnTime);
    if (monthIndex === 1) firstRate = rate;

    // Monthly interest = balance (or principal, if simple) x annual rate / 12
    const base = compounding ? balance : P;
    const interest = (base * (rate / 100) / 12) * fraction;

    accruedInterest += interest;
    if (compounding) balance += interest;

    schedule.push({
      month: monthIndex,
      rate: Number(rate.toFixed(4)),
      interest: money(interest),
      balance: money(compounding ? balance : P + accruedInterest),
    });
  };

  for (let m = 1; m <= wholeMonths; m++) stepFor(m, 1);
  if (partMonth > 0.0001) stepFor(wholeMonths + 1, partMonth);

  return {
    total_interest: money(accruedInterest),
    total_amount: money(P + accruedInterest),
    effective_rate_first_month: Number(firstRate.toFixed(4)),
    schedule,
  };
};

/**
 * Interest accrued up to `days` elapsed. Converts to months (30-day month) and
 * delegates, so day-wise and month-wise views agree with each other.
 */
const calculateInterestByDays = ({
  principal,
  scheme,
  days,
  interestPaidOnTime = false,
  flatRate = null,
}) =>
  calculateInterest({
    principal,
    scheme,
    months: Math.max(0, num(days, 0)) / 30,
    interestPaidOnTime,
    flatRate,
  });

// ---------------------------------------------------------------------------
// Scheme constraints
// ---------------------------------------------------------------------------

/**
 * Maximum loan permitted against an appraised gold value, per scheme LTV.
 */
const maxLoanForValue = (appraisedValue, scheme) => {
  const s = normaliseScheme(scheme);
  // Fall back to the tiered band when the scheme does not specify an LTV.
  const ltv = s.ltv_percent === null ? ltvForAmount(appraisedValue) : s.ltv_percent;
  const byLtv = (Math.max(0, num(appraisedValue, 0)) * ltv) / 100;
  const capped = s.max_loan_amount > 0 ? Math.min(byLtv, s.max_loan_amount) : byLtv;
  return money(capped);
};

/**
 * Validate a proposed loan against its scheme. Returns a list of human-readable
 * problems; empty array means valid.
 */
const validateAgainstScheme = ({
  loanAmount,
  tenure,
  appraisedValue = null,
  scheme,
}) => {
  const s = normaliseScheme(scheme);
  const errors = [];
  const amount = num(loanAmount, 0);
  const t = num(tenure, 0);

  if (s.min_loan_amount > 0 && amount < s.min_loan_amount) {
    errors.push(
      `Loan amount ₹${amount.toLocaleString("en-IN")} is below the scheme minimum of ₹${s.min_loan_amount.toLocaleString("en-IN")}.`
    );
  }
  if (s.max_loan_amount > 0 && amount > s.max_loan_amount) {
    errors.push(
      `Loan amount ₹${amount.toLocaleString("en-IN")} exceeds the scheme maximum of ₹${s.max_loan_amount.toLocaleString("en-IN")}.`
    );
  }
  if (s.max_tenure > 0 && t > s.max_tenure) {
    errors.push(
      `Tenure ${t} exceeds the scheme maximum of ${s.max_tenure}.`
    );
  }
  if (appraisedValue !== null && appraisedValue !== undefined) {
    // When the scheme sets no LTV, validate against the regulatory tiered
    // band rather than a hardcoded 75%.
    const effectiveLtv =
      s.ltv_percent === null
        ? eligibleUnderTieredLtv(appraisedValue).ltv
        : s.ltv_percent;
    const cap = (num(appraisedValue, 0) * effectiveLtv) / 100;
    if (amount > cap + 0.01) {
      errors.push(
        `Loan amount exceeds ${effectiveLtv}% LTV on the appraised value (max ₹${money(cap).toLocaleString("en-IN")}).`
      );
    }
  }

  return errors;
};

// ---------------------------------------------------------------------------
// Charges
// ---------------------------------------------------------------------------

/**
 * Compute the charge schedule for a loan.
 *
 * @param {Object} args
 * @param {number} args.loanAmount
 * @param {Object} args.scheme
 * @param {number} [args.grossWeight]  total pledged grams (safe custody)
 * @param {number} [args.months]       months held (safe custody)
 * @param {number} [args.noticeCount]  notices issued so far
 * @returns {{ processing, token, notice, safe_custody, stamp_duty, total,
 *             breakdown: Array<{label, amount}> }}
 */
const calculateCharges = ({
  loanAmount,
  scheme,
  grossWeight = 0,
  months = 0,
  noticeCount = 0,
}) => {
  const s = normaliseScheme(scheme);
  const c = s.charges;
  const P = Math.max(0, num(loanAmount, 0));

  let processing = (P * num(c.processing_percent, 0)) / 100;
  if (num(c.processing_min, 0) > 0) processing = Math.max(processing, c.processing_min);
  if (num(c.processing_max, 0) > 0) processing = Math.min(processing, c.processing_max);
  if (num(c.processing_percent, 0) === 0 && num(c.processing_min, 0) === 0) processing = 0;

  const token = num(c.token_charge, 0);
  const notice = num(c.notice_charge, 0) * Math.max(0, num(noticeCount, 0));
  const safeCustody =
    num(c.safe_custody_per_gram_per_month, 0) *
    Math.max(0, num(grossWeight, 0)) *
    Math.max(0, num(months, 0));
  const stampDuty = num(c.stamp_duty, 0);

  const breakdown = [
    { label: "Processing / Service", amount: money(processing) },
    { label: "Token", amount: money(token) },
    { label: "Notice", amount: money(notice) },
    { label: "Safe Custody", amount: money(safeCustody) },
    { label: "Stamp Duty", amount: money(stampDuty) },
  ].filter((x) => x.amount > 0);

  return {
    processing: money(processing),
    token: money(token),
    notice: money(notice),
    safe_custody: money(safeCustody),
    stamp_duty: money(stampDuty),
    total: money(processing + token + notice + safeCustody + stampDuty),
    breakdown,
  };
};


// ---------------------------------------------------------------------------
// Purity & valuation  (RBI-aligned gold appraisal)
// ---------------------------------------------------------------------------

/**
 * Fineness by karat. Karat is parts-of-24 pure gold.
 *   24K = 99.9%, 22K = 91.6%, 18K = 75.0%
 * RBI requires valuation on the PURE GOLD CONTENT, not gross ornament weight.
 */
const purityFactor = (karat) => {
  const k = num(karat, 0);
  if (k <= 0) return 0;
  return clamp(k / 24, 0, 1);
};

/**
 * Valuation benchmark. RBI directs lenders to use 22-karat as the standard
 * reference for valuing gold, so a rate quoted "per gram" is normally a 22K
 * rate. If your branch quotes a 24K rate instead, pass rateBasisKarat = 24.
 */
const DEFAULT_RATE_BASIS_KARAT = 22;

/**
 * Appraise an ornament.
 *
 *   pure gold equivalent = net weight x (karat / rateBasisKarat)
 *   appraised value      = pure gold equivalent x rate per gram
 *
 * Expressing it relative to the rate's own basis avoids double-discounting:
 * a 22K ornament valued at a 22K rate is worth exactly net weight x rate.
 *
 * @returns {{ purity_percent, pure_gold_equivalent, appraised_value }}
 */
const appraiseGold = ({
  netWeight,
  karat,
  ratePerGram,
  rateBasisKarat = DEFAULT_RATE_BASIS_KARAT,
  requireKarat = true,
}) => {
  const w = Math.max(0, num(netWeight, 0));
  const rate = Math.max(0, num(ratePerGram, 0));
  const basis =
    num(rateBasisKarat, DEFAULT_RATE_BASIS_KARAT) || DEFAULT_RATE_BASIS_KARAT;

  // 🔧 FIX #21b — karat is clamped to a physically valid range [0, 24]. A typo
  // like 240 previously produced a 10.9× multiplier and a wildly inflated
  // valuation because k/basis was unbounded.
  const k = clamp(num(karat, 0), 0, 24);

  // 🔧 FIX #21 — a missing/zero karat used to fall back to factor = 1, i.e. it
  // valued the ornament at the FULL rate-basis (22K) — a silent premium of
  // ~22% over an unknown-purity item, and the comment called it "no silent
  // discount" when it was in fact a silent PREMIUM. Gold cannot be valued
  // without its purity, so by default we refuse rather than guess high.
  if (k <= 0) {
    if (requireKarat) {
      const err = new Error("Cannot appraise gold without a karat/purity value");
      err.code = "KARAT_REQUIRED";
      throw err;
    }
    // Explicit opt-out (e.g. a rough pre-quote): value conservatively at the
    // LOWEST common ornament purity (18K) rather than the basis.
    const conservativeFactor = 18 / basis;
    const pureEq = w * conservativeFactor;
    return {
      purity_percent: 0,
      pure_gold_equivalent: Number(pureEq.toFixed(3)),
      appraised_value: money(pureEq * rate),
      karat_assumed: 18,
    };
  }

  const factor = k / basis;
  const pureEquivalent = w * factor;
  return {
    purity_percent: Number((purityFactor(k) * 100).toFixed(2)),
    pure_gold_equivalent: Number(pureEquivalent.toFixed(3)),
    appraised_value: money(pureEquivalent * rate),
  };
};

// ---------------------------------------------------------------------------
// Tiered LTV (RBI, effective 1 April 2026)
// ---------------------------------------------------------------------------

/**
 * Tiered LTV bands by loan size:
 *   up to  Rs 2,50,000  -> 85%
 *   up to  Rs 5,00,000  -> 80%
 *   above  Rs 5,00,000  -> 75%
 */
const LTV_TIERS = [
  { upTo: 250000, ltv: 85 },
  { upTo: 500000, ltv: 80 },
  { upTo: Infinity, ltv: 75 },
];

const ltvForAmount = (amount) => {
  const a = Math.max(0, num(amount, 0));
  return (LTV_TIERS.find((t) => a <= t.upTo) || LTV_TIERS[LTV_TIERS.length - 1]).ltv;
};

/**
 * Maximum advance against an appraised value under the tiered regime.
 *
 * 🔧 FIX #20 — the old version tested `candidate <= tier.upTo` and, on failure,
 * dropped to the NEXT (lower) band. For an appraised value of ₹3,00,000:
 *   85% → ₹2,55,000 > ₹2,50,000 cap → rejected → fell to 80% → ₹2,40,000.
 * But the borrower actually qualifies for ₹2,50,000 — the cap of the 85% band
 * itself. Every valuation between ~₹2,94,118 and ₹3,12,500 was short-changed.
 *
 * The correct sanctionable amount is the MAXIMUM over all bands of
 * `min(value × ltv/100, band ceiling)`. Within a band you may lend up to its
 * ceiling; the best band is whichever yields the most while respecting its own
 * ceiling. We report the LTV of the band that produced the winning amount.
 */
const eligibleUnderTieredLtv = (appraisedValue) => {
  const v = Math.max(0, num(appraisedValue, 0));

  let best = { amount: 0, ltv: LTV_TIERS[LTV_TIERS.length - 1].ltv };
  let prevCeiling = 0;
  for (const tier of LTV_TIERS) {
    const byLtv = (v * tier.ltv) / 100;
    // Within this band the advance is capped at the band's own ceiling.
    const candidate = Math.min(byLtv, tier.upTo);
    // The candidate must also be reachable in this band, i.e. above the
    // previous band's ceiling — otherwise a lower, more generous band already
    // covered it. We still take the max, so this is naturally handled.
    if (candidate > best.amount) {
      best = { amount: candidate, ltv: tier.ltv };
    }
    prevCeiling = tier.upTo;
  }
  return { amount: money(best.amount), ltv: best.ltv };
};

/**
 * Final sanctionable amount: tiered-LTV ceiling, then the scheme's own LTV and
 * maximum-loan limits, whichever binds first. Also reports WHY it was capped,
 * so the UI can explain the number to the operator and the borrower.
 */
const eligibleLoanAmount = ({ appraisedValue, scheme, useTieredLtv = true }) => {
  const s = normaliseScheme(scheme);
  const v = Math.max(0, num(appraisedValue, 0));

  // A scheme with no ltv_percent is "not configured", not "75%".
  const schemeLtv = s.ltv_percent;

  const tiered = useTieredLtv
    ? eligibleUnderTieredLtv(v)
    : {
        amount: money((v * (schemeLtv ?? 75)) / 100),
        ltv: schemeLtv ?? 75,
      };

  let amount = tiered.amount;
  let appliedLtv = tiered.ltv;
  let cappedBy = useTieredLtv
    ? `RBI tiered LTV ${tiered.ltv}%`
    : `scheme LTV ${appliedLtv}%`;

  // Only an EXPLICIT scheme LTV can tighten the regulatory ceiling.
  if (schemeLtv !== null) {
    const bySchemeLtv = money((v * schemeLtv) / 100);
    if (bySchemeLtv < amount) {
      amount = bySchemeLtv;
      appliedLtv = schemeLtv;
      cappedBy = `scheme LTV ${schemeLtv}%`;
    }
  }

  if (s.max_loan_amount > 0 && s.max_loan_amount < amount) {
    amount = money(s.max_loan_amount);
    cappedBy = `scheme maximum`;
  }

  return {
    amount,
    // Reports the band ACTUALLY applied. This used to always echo the tiered
    // band even when the scheme LTV had overridden it, so the number on the
    // screen disagreed with the money being lent.
    applied_ltv: appliedLtv,
    capped_by: cappedBy,
    below_scheme_minimum: s.min_loan_amount > 0 && amount < s.min_loan_amount,
    scheme_minimum: s.min_loan_amount,
  };
};

module.exports = {
  // math
  calculateInterest,
  calculateInterestByDays,
  // slabs & rebate
  resolveTierRate,
  applyRebate,
  // constraints
  maxLoanForValue,
  validateAgainstScheme,
  // charges
  calculateCharges,
  // valuation
  purityFactor,
  appraiseGold,
  ltvForAmount,
  eligibleUnderTieredLtv,
  eligibleLoanAmount,
  LTV_TIERS,
  DEFAULT_RATE_BASIS_KARAT,
  // utils
  normaliseScheme,
  tenureToMonths,
  money,
  DEFAULT_CHARGES,
};

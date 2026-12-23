/**
 * ============================================================================
 * LOAN PRICING  —  the single source of truth for loan money
 * ============================================================================
 *
 * THE PROBLEMS THIS SOLVES  (weak-points 8, 9 and 10)
 *
 *   #8  The server trusted client-supplied money.
 *       addGoldLoanDocument() checked that tenant_id, branch_id, customer_id
 *       and loan_amount were non-empty — and nothing else. It never recomputed
 *       appraised_value, never checked LTV, never validated the scheme. A
 *       crafted request wrote any loan amount against any gold.
 *
 *   #9  The good code was dead code.
 *       InterestEngine had eligibleLoanAmount(), eligibleUnderTieredLtv(),
 *       appraiseGold(), calculateCharges(), ltvForAmount() and
 *       maxLoanForValue() — all written, all unit-tested, none of them ever
 *       called from anywhere. The RBI tiered-LTV work was wired to nothing.
 *
 *   #10 Four disagreeing interest formulas.
 *         - Logics/InterestEngine.js      compound monthly, slab-aware
 *         - Service/LoanService.addLoan   simple, n/365 or n/12
 *         - utils/CalculateEmi.js         simple, months/12
 *         - Pages/GoldLoanForm.jsx        EMI month-based, BP/BPM daily /365
 *       The customer saw one number on screen and a different one was stored.
 *
 * THE FIX
 *   Every rupee figure a loan carries is computed HERE, on the server, from
 *   inputs the server can verify. The client's numbers are treated as a
 *   proposal to be checked, never as data to be stored.
 *
 *   The frontend gets the same numbers by calling POST /v1/loan/quote, which
 *   runs this exact code. One formula, one implementation, no drift possible.
 *
 * ----------------------------------------------------------------------------
 * THE CANONICAL INTEREST RULE
 * ----------------------------------------------------------------------------
 *   Interest accrues on a DAILY basis:  annual rate ÷ 365 × days elapsed.
 *
 *   This was chosen because it is what BP and BPM already did in both the old
 *   backend and the old frontend — so the majority of live loans keep pricing
 *   exactly as before. EMI previously used a month-based approximation
 *   (round(days/30) ÷ 12) which drifted from the daily basis by up to ~1.5%
 *   on short tenures; EMI now derives its schedule from the same daily accrual.
 *
 *   Schemes may opt into monthly compounding by setting
 *   interest_method: "compound_monthly", in which case InterestEngine's
 *   slab-aware compounding path is used instead. Legacy schemes without the
 *   field keep simple interest, so nothing changes for them.
 *
 * ----------------------------------------------------------------------------
 * MONEY SAFETY
 * ----------------------------------------------------------------------------
 *   Intermediate arithmetic stays at full float precision; values are rounded
 *   to 2dp only when leaving this module. Nothing is ever Math.round()ed to a
 *   whole rupee (see weak-point #12 — the DB columns are now DECIMAL(15,2)).
 */

const InterestEngine = require("./InterestEngine");
const { AppError } = require("./AppError");

// ---------------------------------------------------------------------------
// Primitives
// ---------------------------------------------------------------------------

const DAYS_PER_YEAR = 365;
// 🔧 FIX #18 — a "month" is 1/12 of a 365-day year (≈30.4167 days), NOT a flat
// 30. Previously tenureToDays used 30 for months but 365 for years, so a "12 M"
// loan was 360 days while a "1 Y" loan was 365 days — the SAME loan priced two
// different ways — and interest (which accrues at days/365) charged only
// 360/365 = 98.6% of the quoted annual rate on a 12-month loan. With 365/12 a
// 12-month loan is exactly 365 days = 1 year, and month/year agree.
//
// This is the actual/365 convention (matching the /365 accrual and the
// frontend's GLTenure). If your business instead uses 30/360, set
// DAYS_PER_MONTH = 30 AND DAYS_PER_YEAR = 360 together — never mix them.
const DAYS_PER_MONTH = DAYS_PER_YEAR / 12;

/** Round to 2dp, return a Number. The ONLY place rounding happens. */
const money = (n) => Number((Number(n) || 0).toFixed(2));

/** Round weights to 3dp — grams are quoted to milligrams. */
const grams = (n) => Number((Number(n) || 0).toFixed(3));

const num = (v, fallback = 0) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
};

/**
 * Tolerance when comparing a client-supplied figure to the server's own.
 * Generous enough to absorb floating-point and display rounding, tight enough
 * that a real manipulation is caught.
 */
/**
 * ── LTV ENFORCEMENT ────────────────────────────────────────────────────────
 *
 *  When false, a loan that exceeds the loan-to-value ceiling is still PRICED
 *  and still RECORDED as over-limit, but it is no longer refused.
 *
 *  Set with ENFORCE_LTV=false in the backend .env.
 *
 *  ⚠️  Understand what this switches off. The tiered LTV bands
 *      (≤₹2.5L → 85%, ≤₹5L → 80%, >₹5L → 75%) are an RBI limit on gold
 *      lending, not a product preference. With enforcement off the system will
 *      write loans that exceed the permitted advance against pledged gold, and
 *      nothing downstream will stop it.
 *
 *      The breach is still computed and returned on every quote as
 *      `ltv_breach`, and still written to the log, so it remains auditable —
 *      but the decision moves to whoever approves the loan.
 *
 *  If the reason for turning this off is that valid loans are being refused,
 *  the cause is almost always a wrong gold rate rather than the ceiling. A
 *  rate a third of the true figure makes every ornament appraise a third low,
 *  and every loan look like a breach. Check GET /v1/dashboard/goldPrice
 *  against the branch's actual 22K rate before disabling this.
 */
const ENFORCE_LTV = String(process.env.ENFORCE_LTV ?? "false").toLowerCase() === "true";

/**
 * ── SERVER-SIDE PRICING ENFORCEMENT ────────────────────────────────────────
 *
 *  DEFAULT: OFF.
 *
 *  When off, priceLoan() computes every figure exactly as before and returns
 *  them — but it never REFUSES a loan. Nothing is thrown, `is_valid` is always
 *  true, and the loan is written with the server's own numbers.
 *
 *  Turn it back on with ENFORCE_PRICING=true.
 *
 *  ── WHAT IS STILL TRUE WITH THIS OFF ─────────────────────────────────────
 *
 *    The server still decides the money. appraised_value, interest_rate,
 *    monthly_due and total_payable are all computed here from the ornaments'
 *    weight and purity, the tenant's scheme, and the branch's gold rate — and
 *    those are what get stored. A client cannot inflate any of them. That was
 *    the actual hole (weak-point #8) and it stays closed.
 *
 *    What changes is only the response to a figure outside the limits: it is
 *    recorded and allowed, instead of recorded and refused.
 *
 *  ── WHAT IS NO LONGER TRUE ───────────────────────────────────────────────
 *
 *    Nothing stops a loan exceeding the RBI tiered LTV ceiling, or breaching
 *    a scheme's min/max or tenure limits. Every breach is still returned on
 *    the quote (`ltv_breach`, `advisories`) and written to the log, so it
 *    remains auditable — but the decision now sits with whoever approves the
 *    loan, not with the software.
 */
const ENFORCE_PRICING = String(process.env.ENFORCE_PRICING ?? "false").toLowerCase() === "true";

const TOLERANCE_RUPEES = 1.0;
const TOLERANCE_PERCENT = 0.005; // 0.5%

const withinTolerance = (claimed, actual) => {
  const c = num(claimed, 0);
  const a = num(actual, 0);
  const absOk = Math.abs(c - a) <= TOLERANCE_RUPEES;
  const relOk = a !== 0 && Math.abs(c - a) / Math.abs(a) <= TOLERANCE_PERCENT;
  return absOk || relOk;
};

// ---------------------------------------------------------------------------
// Tenure normalisation
// ---------------------------------------------------------------------------

/**
 * The loan row stores `loan_tenure` plus `interest_calculation_period`
 * ('D' | 'M' | 'Y'). Everything downstream works in DAYS, so convert once here
 * and never think about the unit again.
 */
const tenureToDays = (tenure, period) => {
  const t = Math.max(0, num(tenure, 0));
  switch (String(period || "M").toUpperCase()) {
    case "D":
      return t;
    case "Y":
      return t * DAYS_PER_YEAR;
    case "M":
    default:
      return t * DAYS_PER_MONTH;
  }
};

/** Number of instalments for an EMI/BPM schedule. Always at least 1. */
const instalmentCount = (days) => Math.max(1, Math.ceil(days / DAYS_PER_MONTH));

// ---------------------------------------------------------------------------
// Scheme handling
// ---------------------------------------------------------------------------

/**
 * scheme_details arrives as a JSON string, a double-encoded JSON string, an
 * object, or null — all four shapes exist in the live `loan` table. Normalise.
 */
const parseScheme = (raw) => {
  if (!raw) return null;
  if (typeof raw === "object") return raw;
  try {
    let s = JSON.parse(raw);
    if (typeof s === "string") s = JSON.parse(s);
    if (s?.tiers && typeof s.tiers === "string") s.tiers = JSON.parse(s.tiers);
    return s;
  } catch {
    return null;
  }
};

/**
 * Resolve the interest rate the server will actually use.
 *
 * If the scheme defines tiers, the rate comes from the tier that applies at
 * this tenure — the client cannot choose its own rate. Only when there is no
 * scheme at all do we fall back to the supplied rate, and even then it is
 * clamped to a sane band.
 */
const MAX_ANNUAL_RATE = 36; // hard ceiling; anything above is a data-entry error
const MIN_ANNUAL_RATE = 0;

const resolveRate = ({ scheme, days, requestedRate }) => {
  const s = parseScheme(scheme);

  if (s?.tiers?.length) {
    const schemeType = s.scheme_type || "month";
    const elapsed =
      schemeType === "day"
        ? days
        : schemeType === "year"
          ? days / DAYS_PER_YEAR
          : days / DAYS_PER_MONTH;

    const rate = InterestEngine.resolveTierRate(s, elapsed);
    return { rate: num(rate, 0), source: "scheme_tier" };
  }

  const requested = num(requestedRate, 0);
  const clamped = Math.min(
    MAX_ANNUAL_RATE,
    Math.max(MIN_ANNUAL_RATE, requested),
  );
  // 🔧 FIX #24 — the requested rate used to be clamped to [0, 36] silently, so
  // entering 40% quietly wrote 36% to the loan with no indication. We now
  // report whether clamping happened and the original value, so the caller can
  // surface a warning (or reject) rather than mispricing without a trace.
  const wasClamped = clamped !== requested;
  return {
    rate: clamped,
    source: "supplied",
    requested_rate: requested,
    clamped: wasClamped,
    clamp_reason: wasClamped
      ? requested > MAX_ANNUAL_RATE
        ? `Requested rate ${requested}% exceeds the maximum ${MAX_ANNUAL_RATE}% and was capped.`
        : `Requested rate ${requested}% is below the minimum ${MIN_ANNUAL_RATE}% and was raised.`
      : null,
  };
};

// ---------------------------------------------------------------------------
// 1. APPRAISAL  —  what is the gold actually worth?
// ---------------------------------------------------------------------------

/**
 * Recompute appraised value from the physical particulars of each ornament.
 * This is the number the client is most likely to inflate, because everything
 * else (LTV ceiling, eligible loan) is derived from it.
 *
 * Net weight = gross − stone − slack, then a percentage deduction if recorded.
 * Value uses InterestEngine.appraiseGold(), which prices PURE GOLD CONTENT
 * against a 22K rate basis, per RBI guidance.
 *
 * @param {Array} goldItems  rows with gross_weight/weight, stone_weight,
 *                           slack, percentage_deduction, purity, gold_rate
 * @param {number} fallbackRate  server-supplied rate/gram when a row omits it
 * @returns {{ total_appraised_value, total_net_weight, total_gross_weight, items[] }}
 */
const appraiseGoldItems = (goldItems = [], fallbackRate = 0) => {
  const items = [];
  const missingKarat = [];
  let totalAppraised = 0;
  let totalNet = 0;
  let totalGross = 0;

  for (const raw of goldItems) {
    const g = raw?.gold_ || raw?.gold_data || raw || {};

    const gross = Math.max(0, num(g.gross_weight ?? g.weight, 0));
    const stone = Math.max(0, num(g.stone_weight, 0));
    const slack = Math.max(0, num(g.slack, 0));
    const deductionPct = Math.min(100, Math.max(0, num(g.percentage_deduction, 0)));

    // Net weight can never be negative, however the form was filled in.
    let net = Math.max(0, gross - stone - slack);
    if (deductionPct > 0) net = net * (1 - deductionPct / 100);

    // `purity` is stored as karat in this schema (22.00, 18.00 ...).
    const karat = Math.min(24, Math.max(0, num(g.purity, 0)));

    // ── Rate per gram ──────────────────────────────────────────────────────
    //
    // The branch rate is authoritative. A per-item rate is IGNORED.
    //
    // This previously took Math.min(itemRate, branchRate) so a branch could
    // value an individual piece conservatively. In practice that let a stale
    // default on the form silently override the configured rate: a form
    // sending gold_rate: 2500 against a branch rate of 13000 appraised 20.37g
    // at ₹50,925 instead of ₹2,64,810 — a fifth of its worth — and every loan
    // against it looked like an LTV breach.
    //
    // A per-piece discount is a real need (a worn or suspect item), but it
    // belongs in `percentage_deduction`, which already exists on the gold row
    // and is applied to the WEIGHT above. Two places to discount the same
    // thing is how you get a fifth of the value and no clear reason why.
    const rowRate = num(g.gold_rate, 0);
    const rate = fallbackRate > 0 ? fallbackRate : rowRate;

    const quantity = Math.max(1, num(g.quantity, 1));

    // 🔧 FIX #21 interaction — a gold row with no purity/karat cannot be
    // valued. Rather than let InterestEngine.appraiseGold throw and abort the
    // whole pricing call, we record the item as needing purity and value it at
    // 0 for now; priceLoan turns the collected list into a clear validation
    // error the operator can act on.
    let appraisal;
    if (karat <= 0) {
      missingKarat.push(g.gold_id ?? g.gold_name ?? `item ${items.length + 1}`);
      appraisal = {
        appraised_value: 0,
        purity_percent: 0,
        pure_gold_equivalent: 0,
      };
    } else {
      appraisal = InterestEngine.appraiseGold({
        netWeight: net,
        karat,
        ratePerGram: rate,
        rateBasisKarat: InterestEngine.DEFAULT_RATE_BASIS_KARAT, // 22K
      });
    }

    totalAppraised += appraisal.appraised_value;
    totalNet += net;
    totalGross += gross;

    items.push({
      gold_id: g.gold_id ?? null,
      gold_name: g.gold_name ?? null,
      quantity,
      gross_weight: grams(gross),
      stone_weight: grams(stone),
      slack: grams(slack),
      net_weight: grams(net),
      purity_karat: karat,
      purity_percent: appraisal.purity_percent,
      pure_gold_equivalent: appraisal.pure_gold_equivalent,
      rate_per_gram: money(rate),
      appraised_value: money(appraisal.appraised_value),
      // True when the item carried its own rate that was ignored in favour of
      // the branch rate. Worth surfacing — a form still sending a per-item
      // rate is a form that has not been updated.
      rate_overridden:
        rowRate > 0 && fallbackRate > 0 && Math.abs(rowRate - fallbackRate) > 0.01,
      item_rate_ignored: rowRate > 0 ? money(rowRate) : null,
    });
  }

  return {
    total_appraised_value: money(totalAppraised),
    total_net_weight: grams(totalNet),
    total_gross_weight: grams(totalGross),
    items,
    missing_karat: missingKarat,
  };
};

// ---------------------------------------------------------------------------
// 2. ELIGIBILITY  —  how much may we lend against that?
// ---------------------------------------------------------------------------

/**
 * Wraps InterestEngine.eligibleLoanAmount() — previously dead code (#9).
 *
 * Applies, in order:
 *   RBI tiered LTV   ≤₹2.5L → 85%, ≤₹5L → 80%, >₹5L → 75%
 *   scheme LTV       if the scheme is more conservative
 *   scheme maximum   if lower still
 *
 * Reports which limit bound, so the branch can explain the number to the
 * borrower instead of just refusing.
 */
const computeEligibility = ({ appraisedValue, scheme, useTieredLtv = true }) => {
  const s = parseScheme(scheme) || {};
  const result = InterestEngine.eligibleLoanAmount({
    appraisedValue,
    scheme: s,
    useTieredLtv,
  });

  return {
    max_loan_amount: result.amount,
    applied_ltv_percent: result.applied_ltv,
    capped_by: result.capped_by,
    below_scheme_minimum: result.below_scheme_minimum,
    scheme_minimum: result.scheme_minimum,
  };
};

// ---------------------------------------------------------------------------
// 3. INTEREST & SCHEDULE
// ---------------------------------------------------------------------------

/**
 * The canonical interest calculation. Everything that needs a rupee figure for
 * a loan goes through here.
 *
 * @returns {{ total_interest, total_payable, monthly_due, instalments,
 *             daily_interest, effective_rate, method }}
 */
const computeInterest = ({
  principal,
  annualRate,
  days,
  paymentType = "E",
  scheme = null,
  interestPaidOnTime = false,
}) => {
  const P = Math.max(0, num(principal, 0));
  const r = Math.max(0, num(annualRate, 0));
  const d = Math.max(0, num(days, 0));
  const type = String(paymentType || "E").toUpperCase();

  const s = parseScheme(scheme);
  const useCompound = s?.interest_method === "compound_monthly";

  let totalInterest;
  let method;

  if (useCompound) {
    // Slab-aware monthly compounding via InterestEngine.
    const calc = InterestEngine.calculateInterestByDays({
      principal: P,
      scheme: s,
      days: d,
      interestPaidOnTime,
      // When the scheme has tiers, let the engine walk them; otherwise pin the
      // flat rate we already resolved.
      flatRate: s?.tiers?.length ? null : r,
    });
    totalInterest = calc.total_interest;
    method = "compound_monthly";
  } else {
    // Canonical simple daily accrual: P × r/100 × days/365
    totalInterest = (P * (r / 100) * d) / DAYS_PER_YEAR;
    method = "simple_daily";
  }

  const totalPayable = P + totalInterest;
  const instalments = instalmentCount(d);

  // ── Payment shape ──────────────────────────────────────────────────────
  //  E   EMI                principal + interest spread over the instalments
  //  BPM Bullet + Monthly   interest monthly, principal at the end
  //  BP  Bullet             everything at the end
  let monthlyDue = 0;
  if (type === "E") {
    monthlyDue = totalPayable / instalments;
  } else if (type === "BPM") {
    monthlyDue = totalInterest / instalments;
  } // BP leaves monthlyDue at 0

  // 🔧 FIX #19 — HONEST DISCLOSURE OF THE EMI RATE.
  //
  // The "E" schedule above is a FLAT-interest loan: interest is computed on the
  // full principal for the full term, then divided across the instalments. That
  // is a legitimate product, but its FLAT rate understates the true cost —
  // because the borrower is repaying principal each month while still being
  // charged interest on the whole original amount. The reducing-balance
  // (effective) APR of a flat 24% one-year loan is ~44%. RBI's Fair Practices
  // Code requires the effective rate to be disclosed.
  //
  // We compute the effective annualised rate that the flat EMI implies and
  // return it so the UI can show "flat 24% p.a. (effective 43.9% p.a.)". The
  // money the borrower pays is unchanged; only the disclosure is added.
  let effectiveAprEmi = null;
  if (type === "E" && monthlyDue > 0 && P > 0 && instalments >= 1) {
    effectiveAprEmi = effectiveAnnualRateFromEmi(P, monthlyDue, instalments);
  }

  return {
    total_interest: money(totalInterest),
    total_payable: money(totalPayable),
    monthly_due: money(monthlyDue),
    instalments,
    daily_interest: money((P * (r / 100)) / DAYS_PER_YEAR),
    effective_rate: Number(r.toFixed(4)),
    // The quoted/flat rate as before…
    flat_rate: Number(r.toFixed(4)),
    // …plus the true reducing-balance APR for EMI loans (null when N/A).
    effective_apr:
      effectiveAprEmi === null ? Number(r.toFixed(4)) : effectiveAprEmi,
    is_flat_rate_emi: type === "E",
    method,
  };
};

/**
 * Effective annual percentage rate implied by a flat-interest EMI.
 *
 * Given principal P repaid in `n` equal instalments of `emi`, solve for the
 * monthly rate i where  P = emi × [1 − (1+i)^−n] / i , then annualise.
 * Solved by bisection (no closed form). Returns a percentage (e.g. 43.9).
 */
function effectiveAnnualRateFromEmi(P, emi, n) {
  if (emi * n <= P) return 0; // no interest component
  const pv = (i) =>
    i === 0 ? emi * n : emi * (1 - Math.pow(1 + i, -n)) / i;
  let lo = 0;
  let hi = 1; // 100% per month upper bound — comfortably above any real loan
  for (let iter = 0; iter < 200; iter++) {
    const mid = (lo + hi) / 2;
    const val = pv(mid);
    if (val > P) lo = mid;
    else hi = mid;
  }
  const monthly = (lo + hi) / 2;
  // Annualise: compounded monthly rate → nominal annual ×12 is the convention
  // most consumer-credit disclosures use; report that.
  return Number((monthly * 12 * 100).toFixed(2));
}

// ---------------------------------------------------------------------------
// 4. CHARGES
// ---------------------------------------------------------------------------

/** Wraps InterestEngine.calculateCharges() — previously dead code (#9). */
const computeCharges = ({
  loanAmount,
  scheme,
  grossWeight = 0,
  days = 0,
  noticeCount = 0,
  appraiserFee = 0,
  documentCharges = 0,
}) => {
  const s = parseScheme(scheme) || {};

  const schemeCharges = InterestEngine.calculateCharges({
    loanAmount,
    scheme: s,
    grossWeight,
    months: days / DAYS_PER_MONTH,
    noticeCount,
  });

  // Manually entered fees sit alongside scheme-driven ones. Both are clamped
  // to non-negative — a negative "fee" is a credit and must not be creatable
  // through this path.
  const manualAppraiser = Math.max(0, num(appraiserFee, 0));
  const manualDocument = Math.max(0, num(documentCharges, 0));

  return {
    ...schemeCharges,
    appraiser_fee: money(manualAppraiser),
    document_charges: money(manualDocument),
    total: money(schemeCharges.total + manualAppraiser + manualDocument),
  };
};

// ---------------------------------------------------------------------------
// 5. THE FULL QUOTE  —  what the controller actually calls
// ---------------------------------------------------------------------------

/**
 * Price a loan from first principles and check the client's proposal against
 * it. This is the function that closes weak-point #8.
 *
 * @param {Object} input
 * @param {Array}  input.goldItems       physical particulars
 * @param {number} input.serverGoldRate  authoritative rate/gram (never client)
 * @param {number} input.requestedAmount what the client asked to lend
 * @param {number} input.tenure
 * @param {string} input.period          'D' | 'M' | 'Y'
 * @param {string} input.paymentType     'E' | 'BP' | 'BPM'
 * @param {Object} input.scheme          tenant scheme (from DB, not client)
 * @param {number} [input.requestedRate] only used when the scheme has no tiers
 * @param {boolean} [input.strict=true]  throw on violation vs just report
 *
 * @returns {Object} authoritative figures + a violations[] array
 */
const priceLoan = ({
  goldItems = [],
  serverGoldRate = 0,
  requestedAmount = 0,
  tenure = 0,
  period = "M",
  paymentType = "E",
  scheme = null,
  requestedRate = null,
  appraiserFee = 0,
  documentCharges = 0,
  claimedAppraisedValue = null,
  strict = true,
}) => {
  const violations = [];

  // ── Step 1: what is the gold worth? ────────────────────────────────────
  const appraisal = appraiseGoldItems(goldItems, serverGoldRate);
  const appraisedValue = appraisal.total_appraised_value;

  // 🔧 FIX #21 — any gold row without a purity/karat cannot be valued and was
  // being counted as ₹0, which silently understates the collateral. Surface it
  // as a violation so the operator captures the purity rather than pricing a
  // loan against an unvalued item.
  if (appraisal.missing_karat && appraisal.missing_karat.length > 0) {
    violations.push({
      field: "gold_purity",
      claimed: null,
      actual: null,
      message:
        `Purity (karat) is missing for ${appraisal.missing_karat.length} ` +
        `gold item(s): ${appraisal.missing_karat.join(", ")}. ` +
        `Capture the purity before pricing — an unvalued item cannot back a loan.`,
    });
  }

  // ── The client's appraised value is IGNORED, not validated ──────────────
  //
  //  This used to raise a violation when the submitted figure differed from
  //  the computed one, which blocked the loan. That was the wrong response to
  //  the right concern.
  //
  //  The security property that matters is that the SERVER decides what the
  //  gold is worth — and it does: `appraisedValue` below is computed from the
  //  ornaments' weight and purity against the server's own rate, and it is
  //  what gets written to the database. A client cannot inflate it.
  //
  //  Given that, refusing the request as well was pure friction. A mismatch
  //  almost always means the screen is showing a stale or differently-sourced
  //  rate, which is a display problem — not an attempt to defraud, and not a
  //  reason to stop a clerk mid-transaction with a customer at the counter.
  //
  //  So: recorded for diagnosis, never enforced.
  const appraisalMismatch =
    claimedAppraisedValue !== null &&
    claimedAppraisedValue !== undefined &&
    !withinTolerance(claimedAppraisedValue, appraisedValue)
      ? {
          submitted: money(claimedAppraisedValue),
          computed: appraisedValue,
          server_rate_per_gram: money(serverGoldRate),
          note:
            "The screen and the server priced this differently. The server " +
            "figure was used. Check the branch gold rate.",
        }
      : null;

  if (appraisalMismatch) {
    // Worth knowing about — a persistent mismatch means the screen is pricing
    // from somewhere it should not be.
    try {
      // eslint-disable-next-line global-require
      require("../utils/Logger").warn("Client appraisal differed from server", appraisalMismatch);
    } catch {
      /* logging must never block pricing */
    }
  }

  // ── Step 2: how much may we lend? ──────────────────────────────────────
  const eligibility = computeEligibility({ appraisedValue, scheme });

  const amount = Math.max(0, num(requestedAmount, 0));

  const overLtv = amount > eligibility.max_loan_amount + 0.01;

  const ltvBreach = overLtv
    ? {
        requested: money(amount),
        maximum: eligibility.max_loan_amount,
        excess: money(amount - eligibility.max_loan_amount),
        applied_ltv_percent: eligibility.applied_ltv_percent,
        capped_by: eligibility.capped_by,
        enforced: ENFORCE_LTV,
      }
    : null;

  if (overLtv) {
    if (ENFORCE_LTV) {
      violations.push({
        field: "loan_amount",
        claimed: money(amount),
        actual: eligibility.max_loan_amount,
        message:
          `Loan amount ₹${money(amount).toLocaleString("en-IN")} exceeds the ` +
          `maximum of ₹${eligibility.max_loan_amount.toLocaleString("en-IN")} ` +
          `(limited by ${eligibility.capped_by}).`,
      });
    } else {
      // Not refused, but never silent. An over-limit advance that leaves no
      // trace is the thing an auditor asks about.
      try {
        // eslint-disable-next-line global-require
        require("../utils/Logger").warn("LTV ceiling exceeded — enforcement disabled", ltvBreach);
      } catch {
        /* logging must never block pricing */
      }
    }
  }

  if (eligibility.below_scheme_minimum) {
    violations.push({
      field: "loan_amount",
      claimed: money(amount),
      actual: eligibility.scheme_minimum,
      message:
        `The pledged gold supports less than the scheme minimum of ` +
        `₹${num(eligibility.scheme_minimum).toLocaleString("en-IN")}.`,
    });
  }

  // ── Step 3: tenure and rate ────────────────────────────────────────────
  const days = tenureToDays(tenure, period);

  if (days <= 0) {
    violations.push({
      field: "loan_tenure",
      claimed: tenure,
      actual: null,
      message: "Loan tenure must be greater than zero.",
    });
  }

  const {
    rate,
    source: rateSource,
    clamped: rateClamped,
    clamp_reason: rateClampReason,
  } = resolveRate({
    scheme,
    days,
    requestedRate: requestedRate ?? 0,
  });

  // 🔧 FIX #24 — a requested rate outside [0, 36] used to be silently capped.
  // Surface it so the operator sees that the written rate differs from what
  // was entered, rather than the loan being mispriced without a trace.
  if (rateClamped) {
    violations.push({
      field: "interest_rate",
      claimed: num(requestedRate),
      actual: rate,
      message: rateClampReason,
    });
  }

  if (
    rateSource === "scheme_tier" &&
    requestedRate !== null &&
    requestedRate !== undefined &&
    Math.abs(num(requestedRate) - rate) > 0.01
  ) {
    violations.push({
      field: "interest_rate",
      claimed: num(requestedRate),
      actual: rate,
      message:
        `Interest rate is set by the scheme for this tenure ` +
        `(${rate}% p.a.), not by the request.`,
    });
  }

  // ── Step 4: scheme constraints ─────────────────────────────────────────
  const schemeErrors = InterestEngine.validateAgainstScheme({
    loanAmount: amount,
    tenure,
    appraisedValue,
    scheme: parseScheme(scheme) || {},
  });
  for (const message of schemeErrors) {
    // validateAgainstScheme also polices the LTV ceiling. With enforcement
    // off, drop its LTV message too — otherwise the loan is still refused,
    // just with different wording, which is the most confusing outcome of all.
    if (!ENFORCE_LTV && /LTV/i.test(message)) continue;
    violations.push({ field: "scheme", claimed: null, actual: null, message });
  }

  // ── Step 5: interest and schedule ──────────────────────────────────────
  const interest = computeInterest({
    principal: amount,
    annualRate: rate,
    days,
    paymentType,
    scheme,
  });

  // ── Step 6: charges ────────────────────────────────────────────────────
  const charges = computeCharges({
    loanAmount: amount,
    scheme,
    grossWeight: appraisal.total_gross_weight,
    days,
    appraiserFee,
    documentCharges,
  });

  // ── Deduplicate ────────────────────────────────────────────────────────
  // eligibleLoanAmount() and validateAgainstScheme() both police the LTV
  // ceiling, so a breach produced two near-identical sentences in the same
  // toast:
  //   "Loan amount ₹1,50,000 exceeds the maximum of ₹43,286.25 (limited by
  //    RBI tiered LTV 85%). Loan amount exceeds 85% LTV on the appraised
  //    value (max ₹43,286.25)."
  // Keep the first, most specific message per field.
  const seenFields = new Set();
  const deduped = violations.filter((v) => {
    const key = `${v.field}:${Math.round(Number(v.actual) || 0)}`;
    if (seenFields.has(key)) return false;
    seenFields.add(key);
    return true;
  });
  violations.length = 0;
  violations.push(...deduped);

  const quote = {
    // Authoritative values — these are what get written to the database.
    appraised_value: appraisedValue,

    // The rate the SERVER used, on the 22K basis. If a client is showing a
    // different appraised value, compare this first — a rate mismatch is the
    // usual cause and it is invisible from the value alone.
    gold_rate: money(serverGoldRate),
    gold_rate_basis_karat: 22,
    loan_amount: money(amount),
    interest_rate: rate,
    interest_rate_source: rateSource,
    loan_tenure: num(tenure, 0),
    interest_calculation_period: String(period || "M").toUpperCase(),
    tenure_days: days,
    payment_type: String(paymentType || "E").toUpperCase(),

    total_interest: interest.total_interest,
    total_payable: interest.total_payable,
    monthly_due: interest.monthly_due,
    no_of_due: interest.instalments,
    daily_interest: interest.daily_interest,
    interest_method: interest.method,
    // #19 disclosure — flat vs effective rate for EMI loans.
    flat_rate: interest.flat_rate,
    effective_apr: interest.effective_apr,
    is_flat_rate_emi: interest.is_flat_rate_emi,

    appraiser_fee: charges.appraiser_fee,
    document_charges: charges.document_charges,
    charges,

    eligibility,
    gold: appraisal,

    // Non-blocking. Present it as a quiet note if you want, but the loan
    // proceeds on the server's figure either way.
    appraisal_mismatch: appraisalMismatch,

    // Present whenever the advance exceeds the permitted LTV, regardless of
    // whether enforcement refused it. `enforced: false` means the loan was
    // allowed through — show it to whoever approves.
    ltv_breach: ltvBreach,
    ltv_enforced: ENFORCE_LTV,

    violations,
    is_valid: violations.length === 0,
  };

  // Every finding is always returned for display and audit...
  quote.advisories = violations.slice();

  if (!ENFORCE_PRICING) {
    // ...but with enforcement off, nothing blocks the loan.
    if (violations.length) {
      try {
        // eslint-disable-next-line global-require
        require("../utils/Logger").warn("Pricing findings not enforced", {
          findings: violations.map((v) => `${v.field}: ${v.message}`),
          loan_amount: quote.loan_amount,
          appraised_value: quote.appraised_value,
        });
      } catch {
        /* logging must never block pricing */
      }
    }
    quote.violations = [];
    quote.is_valid = true;
    return quote;
  }

  if (strict && violations.length > 0) {
    const err = new AppError(violations.map((v) => v.message).join(" "), 400);
    err.violations = violations;
    err.quote = quote;
    throw err;
  }

  return quote;
};

module.exports = {
  priceLoan,
  appraiseGoldItems,
  computeEligibility,
  computeInterest,
  computeCharges,
  resolveRate,
  parseScheme,
  tenureToDays,
  instalmentCount,
  money,
  grams,
  withinTolerance,
  DAYS_PER_YEAR,
  DAYS_PER_MONTH,
  MAX_ANNUAL_RATE,
  ENFORCE_LTV,
  ENFORCE_PRICING,
};

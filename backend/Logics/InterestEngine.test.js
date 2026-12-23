/**
 * Verification suite for InterestEngine.
 * Run with:  node Logics/InterestEngine.test.js
 * No test framework needed — plain assertions so it runs anywhere.
 */
const E = require("./InterestEngine");

let pass = 0;
let fail = 0;

const approx = (a, b, tol = 0.02) => Math.abs(a - b) <= tol;

const check = (label, actual, expected, tol) => {
  const ok =
    typeof expected === "number" ? approx(actual, expected, tol) : actual === expected;
  if (ok) {
    pass++;
    console.log(`  PASS  ${label}  ->  ${actual}`);
  } else {
    fail++;
    console.log(`  FAIL  ${label}  ->  got ${actual}, expected ${expected}`);
  }
};

const section = (t) => console.log(`\n=== ${t} ===`);

// ---------------------------------------------------------------------------
section("1. Simple interest must match the app's historic formula");
// Old formula: (P * R * T) / 100 with T in years.
{
  const scheme = {
    name: "LEGACY",
    scheme_type: "month",
    interest_method: "simple",
    tiers: [{ duration_min: 1, duration_max: 120, interest_rate: 12 }],
  };
  const r = E.calculateInterest({ principal: 100000, scheme, months: 12 });
  check("100000 @12% simple for 12m", r.total_interest, 12000);
  check("total amount", r.total_amount, 112000);

  const r6 = E.calculateInterest({ principal: 100000, scheme, months: 6 });
  check("100000 @12% simple for 6m", r6.total_interest, 6000);
}

// ---------------------------------------------------------------------------
section("2. Monthly compounding (Muthoot-style)");
// P(1 + r/12)^n - P  =>  100000 * (1.01)^12 - 100000 = 12682.503...
{
  const scheme = {
    name: "COMPOUND",
    scheme_type: "month",
    interest_method: "compound_monthly",
    tiers: [{ duration_min: 1, duration_max: 120, interest_rate: 12 }],
  };
  const r = E.calculateInterest({ principal: 100000, scheme, months: 12 });
  check("100000 @12% compounded monthly 12m", r.total_interest, 12682.5, 1);
  check("compound > simple", r.total_interest > 12000, true);
  check("schedule length", r.schedule.length, 12);
}

// ---------------------------------------------------------------------------
section("3. Slab escalation — rate rises as loan ages");
{
  const scheme = {
    name: "SLAB",
    scheme_type: "month",
    interest_method: "simple",
    tiers: [
      { duration_min: 1, duration_max: 3, interest_rate: 12 },
      { duration_min: 4, duration_max: 6, interest_rate: 18 },
      { duration_min: 7, duration_max: 12, interest_rate: 24 },
    ],
  };
  check("month 1 rate", E.resolveTierRate(scheme, 1), 12);
  check("month 5 rate", E.resolveTierRate(scheme, 5), 18);
  check("month 9 rate", E.resolveTierRate(scheme, 9), 24);
  check("month 99 (past last slab) holds top rate", E.resolveTierRate(scheme, 99), 24);

  // 6 months: 3m @12% + 3m @18% on 100000 simple
  // = 100000*0.12/12*3 + 100000*0.18/12*3 = 3000 + 4500 = 7500
  const r = E.calculateInterest({ principal: 100000, scheme, months: 6 });
  check("6m across two slabs", r.total_interest, 7500);
}

// ---------------------------------------------------------------------------
section("4. Rebate for prompt payment");
{
  const scheme = {
    name: "REBATE",
    scheme_type: "month",
    interest_method: "simple",
    rebate_rate: 1, // 1 percentage point off
    tiers: [{ duration_min: 1, duration_max: 12, interest_rate: 23 }],
  };
  const lapsed = E.calculateInterest({
    principal: 100000,
    scheme,
    months: 12,
    interestPaidOnTime: false,
  });
  const onTime = E.calculateInterest({
    principal: 100000,
    scheme,
    months: 12,
    interestPaidOnTime: true,
  });
  check("full rate 23% -> 23000", lapsed.total_interest, 23000);
  check("rebated 22% -> 22000", onTime.total_interest, 22000);
  check("rebate saves 1000", lapsed.total_interest - onTime.total_interest, 1000);
  check("rebate never goes negative", E.applyRebate(0.5, { rebate_rate: 5 }, true), 0);
}

// ---------------------------------------------------------------------------
section("5. Backward compatibility — legacy scheme with no new fields");
{
  const legacy = {
    name: "OLD",
    scheme_type: "month",
    tiers: [{ duration_min: 1, duration_max: 12, interest_rate: 12 }],
  };
  const n = E.normaliseScheme(legacy);
  // ⚠️ CHANGED — this used to assert 75.
  //
  // Defaulting ltv_percent to 75 made every unconfigured scheme look like it
  // had DELIBERATELY chosen 75%, and eligibleLoanAmount() treats an explicit
  // scheme LTV as an override of the RBI tiered band. The consequence was that
  // the tiered regime could never award its 85% or 80% bands to any real
  // tenant (none of them set the field), while still REPORTING applied_ltv: 85.
  //
  // null now means "not configured", so the tiered band governs unless a
  // scheme explicitly opts into something tighter. See section 11 below —
  // "scheme LTV 60% beats tiered 85%" still passes, because 60 is explicit.
  check("ltv defaults to null (= not configured), not 75", n.ltv_percent, null);
  check("defaults rebate to 0", n.rebate_rate, 0);
  check("no amount constraints by default", n.min_loan_amount, 0);
  check("charges default to zero total",
    E.calculateCharges({ loanAmount: 100000, scheme: legacy }).total, 0);
}

// ---------------------------------------------------------------------------
section("6. Scheme constraints (min/max amount, LTV, tenure)");
{
  const scheme = {
    name: "BOUNDED",
    min_loan_amount: 1500,
    max_loan_amount: 50000,
    ltv_percent: 75,
    max_tenure: 12,
    tiers: [{ duration_min: 1, duration_max: 12, interest_rate: 14 }],
  };
  check("below min rejected",
    E.validateAgainstScheme({ loanAmount: 1000, tenure: 6, scheme }).length > 0, true);
  check("above max rejected",
    E.validateAgainstScheme({ loanAmount: 60000, tenure: 6, scheme }).length > 0, true);
  check("in range accepted",
    E.validateAgainstScheme({ loanAmount: 25000, tenure: 6, scheme }).length, 0);
  check("tenure over max rejected",
    E.validateAgainstScheme({ loanAmount: 25000, tenure: 24, scheme }).length > 0, true);
  check("LTV breach rejected",
    E.validateAgainstScheme({ loanAmount: 40000, tenure: 6, appraisedValue: 50000, scheme }).length > 0, true);
  check("LTV respected", E.maxLoanForValue(100000, scheme), 50000); // 75% capped by max 50000
  check("LTV uncapped scheme", E.maxLoanForValue(100000, { ltv_percent: 75 }), 75000);
}

// ---------------------------------------------------------------------------
section("7. Charges");
{
  const scheme = {
    name: "CHARGED",
    charges: {
      processing_percent: 1,
      processing_min: 100,
      processing_max: 1000,
      token_charge: 20,
      notice_charge: 30,
      safe_custody_per_gram_per_month: 5,
      stamp_duty: 0,
    },
    tiers: [{ duration_min: 1, duration_max: 12, interest_rate: 14 }],
  };
  const c = E.calculateCharges({
    loanAmount: 200000,
    scheme,
    grossWeight: 20,
    months: 3,
    noticeCount: 2,
  });
  check("processing 1% of 200000 capped at 1000", c.processing, 1000);
  check("token", c.token, 20);
  check("notice 2 x 30", c.notice, 60);
  check("safe custody 5 x 20g x 3m", c.safe_custody, 300);
  check("total", c.total, 1380);

  const small = E.calculateCharges({ loanAmount: 5000, scheme });
  check("processing floor applies (1% of 5000 = 50 -> min 100)", small.processing, 100);
}

// ---------------------------------------------------------------------------
section("8. Edge cases");
{
  const scheme = { tiers: [{ duration_min: 1, duration_max: 12, interest_rate: 12 }] };
  check("zero principal", E.calculateInterest({ principal: 0, scheme, months: 12 }).total_interest, 0);
  check("zero months", E.calculateInterest({ principal: 100000, scheme, months: 0 }).total_interest, 0);
  check("negative principal treated as 0",
    E.calculateInterest({ principal: -5000, scheme, months: 12 }).total_interest, 0);
  check("no tiers -> 0 rate", E.resolveTierRate({ tiers: [] }, 5), 0);
  // See the note in section 5 — null means "not configured".
  check("null scheme safe", E.normaliseScheme(null).ltv_percent, null);
  // flatRate overrides slab rates. With the (now default) simple method,
  // 100000 @ 10% flat for 12 months = exactly 10000. Under explicit
  // compounding it would exceed 10000.
  check("flatRate override ignores slabs (simple = 10000)",
    E.calculateInterest({ principal: 100000, scheme, months: 12, flatRate: 10 }).total_interest, 10000);
  check("flatRate override compounds when opted in (>10000)",
    E.calculateInterest({ principal: 100000, scheme: { ...scheme, interest_method: "compound_monthly" }, months: 12, flatRate: 10 }).total_interest > 10000, true);

  // part months
  const half = E.calculateInterest({
    principal: 100000,
    scheme: { ...scheme, interest_method: "simple" },
    months: 0.5,
  });
  check("half month simple @12%", half.total_interest, 500);

  // day-based agrees with month-based
  const byDays = E.calculateInterestByDays({
    principal: 100000,
    scheme: { ...scheme, interest_method: "simple" },
    days: 30,
  });
  check("30 days == 1 month", byDays.total_interest, 1000);
}


// ---------------------------------------------------------------------------
section("9. Purity-adjusted valuation (RBI: value pure gold content only)");
{
  check("22K purity", E.purityFactor(22), 0.9167, 0.001);
  check("18K purity", E.purityFactor(18), 0.75, 0.001);
  check("24K purity", E.purityFactor(24), 1.0, 0.001);

  // Rate is quoted on the 22K benchmark, so 22K values at face.
  const a22 = E.appraiseGold({ netWeight: 10, karat: 22, ratePerGram: 6000 });
  check("10g 22K @6000 (22K basis) = 60000", a22.appraised_value, 60000);

  // 18K is worth 18/22 of the 22K rate.
  const a18 = E.appraiseGold({ netWeight: 10, karat: 18, ratePerGram: 6000 });
  check("10g 18K @6000 = 49090.91", a18.appraised_value, 49090.91, 1);
  check("18K worth less than 22K", a18.appraised_value < a22.appraised_value, true);

  // Same weight, different karat MUST differ — the IIFL failure mode.
  check("purity actually changes value",
    a22.appraised_value !== a18.appraised_value, true);

  // 24K rate basis
  const a24basis = E.appraiseGold({
    netWeight: 10, karat: 22, ratePerGram: 6000, rateBasisKarat: 24,
  });
  check("10g 22K on 24K-basis rate is discounted", a24basis.appraised_value, 55000, 1);

  // No karat captured -> refuse to appraise (FIX #21). Valuing an unknown-
  // purity ornament at the 22K basis was a silent PREMIUM, not "face value".
  let noKaratThrew = false;
  try {
    E.appraiseGold({ netWeight: 10, karat: 0, ratePerGram: 6000 });
  } catch (e) {
    noKaratThrew = e.code === "KARAT_REQUIRED";
  }
  check("missing karat now refuses (KARAT_REQUIRED)", noKaratThrew, true);
}

// ---------------------------------------------------------------------------
section("10. Tiered LTV (RBI, effective 01-Apr-2026)");
{
  check("small loan band", E.ltvForAmount(200000), 85);
  check("mid band", E.ltvForAmount(400000), 80);
  check("large band", E.ltvForAmount(900000), 75);
  check("exact 2.5L boundary stays 85", E.ltvForAmount(250000), 85);
  check("exact 5L boundary stays 80", E.ltvForAmount(500000), 80);

  // 1,00,000 value -> 85% = 85,000 which is inside the 2.5L band
  check("100000 value -> 85000", E.eligibleUnderTieredLtv(100000).amount, 85000);

  // 10,00,000 value -> 85% = 8.5L exceeds its band; 80% = 8L also exceeds;
  // so it settles at 75% = 7.5L
  const big = E.eligibleUnderTieredLtv(1000000);
  check("1000000 value settles at 75%", big.ltv, 75);
  check("1000000 value -> 750000", big.amount, 750000);
}

// ---------------------------------------------------------------------------
section("11. Final eligibility — regulatory ceiling vs scheme limits");
{
  const scheme = {
    name: "TYPE A",
    ltv_percent: 85,
    max_loan_amount: 10000,
    min_loan_amount: 1000,
    tiers: [{ duration_min: 1, duration_max: 12, interest_rate: 12 }],
  };

  // Real numbers from the user's screen: 1,80,000 appraised, TYPE A caps 10k
  const r = E.eligibleLoanAmount({ appraisedValue: 180000, scheme });
  check("capped to scheme maximum", r.amount, 10000);
  check("reports why", r.capped_by, "scheme maximum");

  // A conservative scheme LTV must win over the regulatory ceiling
  const conservative = { ltv_percent: 60, tiers: [] };
  const c = E.eligibleLoanAmount({ appraisedValue: 100000, scheme: conservative });
  check("scheme LTV 60% beats tiered 85%", c.amount, 60000);
  check("reports scheme LTV as binding", c.capped_by, "scheme LTV 60%");

  // Below-minimum flag
  const tiny = E.eligibleLoanAmount({ appraisedValue: 500, scheme });
  check("flags below scheme minimum", tiny.below_scheme_minimum, true);

  // Opting out of tiered LTV uses the scheme's own number
  const noTier = E.eligibleLoanAmount({
    appraisedValue: 100000,
    scheme: { ltv_percent: 75, tiers: [] },
    useTieredLtv: false,
  });
  check("useTieredLtv=false uses scheme LTV", noTier.amount, 75000);
}

// ---------------------------------------------------------------------------
section("REGRESSION: #17 legacy scheme defaults to SIMPLE, not compound");
{
  // A scheme with no interest_method must behave as simple interest — the
  // historical behaviour. Previously it silently became compound_monthly.
  const legacy = {
    name: "LEGACY_NO_METHOD",
    scheme_type: "month",
    tiers: [{ duration_min: 1, duration_max: 120, interest_rate: 24 }],
  };
  check(
    "normalise → simple",
    E.normaliseScheme(legacy).interest_method,
    "simple",
  );
  const r = E.calculateInterest({ principal: 100000, scheme: legacy, months: 12 });
  // Simple: 100000 * 24% = 24000. Compound would be ~26820.
  check("legacy 24% 12m interest is simple (24000)", r.total_interest, 24000);

  // Explicit opt-in still compounds.
  const comp = {
    ...legacy,
    interest_method: "compound_monthly",
  };
  const rc = E.calculateInterest({ principal: 100000, scheme: comp, months: 12 });
  check(
    "explicit compound_monthly still compounds (>26000)",
    rc.total_interest > 26000,
    true,
  );
}

// ---------------------------------------------------------------------------
section("REGRESSION: #20 tiered LTV caps at the band ceiling");
{
  // Appraised 300000: 85% = 255000 which exceeds the 250000 ceiling of the 85%
  // band. The borrower still qualifies for 250000 (the ceiling), NOT 240000
  // (the 80% band). This is the exact under-lending case from the review.
  const r = E.eligibleUnderTieredLtv(300000);
  check("300000 → amount 250000", r.amount, 250000);
  check("300000 → ltv 85", r.ltv, 85);

  // A clean in-band case still works: 200000 @ 85% = 170000.
  const r2 = E.eligibleUnderTieredLtv(200000);
  check("200000 → amount 170000", r2.amount, 170000);
  check("200000 → ltv 85", r2.ltv, 85);

  // Large value lands in the 75% band: 800000 @ 75% = 600000.
  const r3 = E.eligibleUnderTieredLtv(800000);
  check("800000 → amount 600000", r3.amount, 600000);
  check("800000 → ltv 75", r3.ltv, 75);
}

// ---------------------------------------------------------------------------
section("REGRESSION: #21 / #21b karat handling");
{
  // Missing karat must NOT be valued at the 22K basis. By default it throws.
  let threw = false;
  try {
    E.appraiseGold({ netWeight: 10, karat: 0, ratePerGram: 6000 });
  } catch (e) {
    threw = e.code === "KARAT_REQUIRED";
  }
  check("missing karat throws KARAT_REQUIRED", threw, true);

  // Opt-out values conservatively at 18K, not 22K.
  const conservative = E.appraiseGold({
    netWeight: 10,
    karat: 0,
    ratePerGram: 6000,
    requireKarat: false,
  });
  // 18/22 * 10 * 6000 = 49090.91  (vs the old silent 60000 at 22K)
  check("opt-out values at 18K basis", conservative.appraised_value, 49090.91);

  // Valid karat unchanged: 22K @ 22K basis = full value.
  const k22 = E.appraiseGold({ netWeight: 10, karat: 22, ratePerGram: 6000 });
  check("22K 10g @6000 = 60000", k22.appraised_value, 60000);

  // 18K is correctly discounted: 18/22 * 10 * 6000.
  const k18 = E.appraiseGold({ netWeight: 10, karat: 18, ratePerGram: 6000 });
  check("18K 10g @6000 = 49090.91", k18.appraised_value, 49090.91);

  // Karat typo is clamped to 24, not treated as 240.
  const typo = E.appraiseGold({ netWeight: 10, karat: 240, ratePerGram: 6000 });
  // clamped to 24: 24/22 * 10 * 6000 = 65454.55
  check("karat 240 clamped to 24", typo.appraised_value, 65454.55);
}

// ---------------------------------------------------------------------------
console.log(`\n${"=".repeat(50)}`);
console.log(`RESULT: ${pass} passed, ${fail} failed`);
console.log("=".repeat(50));
process.exit(fail === 0 ? 0 : 1);

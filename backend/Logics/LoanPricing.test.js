/**
 * ============================================================================
 * LOAN PRICING TESTS
 * ============================================================================
 *
 *   node Logics/LoanPricing.test.js
 *
 * Regression tests for weak-points #8, #9, #10 and #14. Pure functions only —
 * no database, no Redis, no network.
 *
 * The cases that matter most are under "attack scenarios": those are the
 * requests that USED to succeed.
 */

// Enforcement is OFF by default in production (see ENFORCE_PRICING in
// LoanPricing.js). These tests exercise the ENFORCING path, because that is
// the behaviour that needs proving — "does nothing" needs no test.
process.env.ENFORCE_PRICING = "true";
process.env.ENFORCE_LTV = "true";

const P = require("./LoanPricing");

let passed = 0;
let failed = 0;

const check = (name, cond, detail) => {
  if (cond) {
    passed++;
    console.log("  \x1b[32m✓\x1b[0m", name);
  } else {
    failed++;
    console.log("  \x1b[31m✗\x1b[0m", name, detail ? `\n      ${detail}` : "");
  }
};

const section = (t) => console.log(`\n\x1b[1m── ${t} ──\x1b[0m`);
const near = (a, b, tol = 0.02) => Math.abs(Number(a) - Number(b)) <= tol;

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

/** 10g of 22K at ₹9,000/g → net 10g, valued at the 22K basis → ₹90,000. */
const goldItem = (over = {}) => ({
  gross_weight: 10,
  stone_weight: 0,
  slack: 0,
  percentage_deduction: 0,
  purity: 22,
  quantity: 1,
  ...over,
});

const SCHEME_TIERED = {
  name: "SCHEMA A",
  scheme_type: "day",
  tiers: [
    { duration_min: 1, duration_max: 30, interest_rate: 12 },
    { duration_min: 31, duration_max: 60, interest_rate: 15 },
    { duration_min: 61, duration_max: 90, interest_rate: 20 },
  ],
};

const RATE = 9000;

// ---------------------------------------------------------------------------
(async () => {
  section("Appraisal — weight and purity (#8)");

  const a1 = P.appraiseGoldItems([goldItem()], RATE);
  check(
    "10g of 22K at ₹9,000/g values at ₹90,000",
    near(a1.total_appraised_value, 90000, 1),
    `got ₹${a1.total_appraised_value}`,
  );

  const a2 = P.appraiseGoldItems([goldItem({ stone_weight: 2 })], RATE);
  check(
    "stone weight is deducted (8g → ₹72,000)",
    near(a2.total_appraised_value, 72000, 1),
    `got ₹${a2.total_appraised_value}`,
  );

  const a3 = P.appraiseGoldItems([goldItem({ purity: 18 })], RATE);
  check(
    "18K is valued below 22K on pure gold content",
    a3.total_appraised_value < 90000 &&
      near(a3.total_appraised_value, 90000 * (18 / 22), 1),
    `got ₹${a3.total_appraised_value}`,
  );

  const a4 = P.appraiseGoldItems(
    [goldItem({ gross_weight: 5, stone_weight: 9 })],
    RATE,
  );
  check("net weight can never go negative", a4.total_appraised_value === 0);

  section("Appraisal — the rate cannot be inflated (#14)");

  const a5 = P.appraiseGoldItems([goldItem({ gold_rate: 90000 })], RATE);
  check(
    "a client-supplied rate ABOVE the server rate is capped",
    near(a5.total_appraised_value, 90000, 1),
    `got ₹${a5.total_appraised_value} — a 10x rate must not 10x the value`,
  );
  check("the override is reported to the UI", a5.items[0].rate_overridden === true);

  // ⚠️ BEHAVIOUR CHANGE. A per-item rate below the branch rate used to be
  // honoured, so a branch could value one piece conservatively. That let a
  // stale form default silently override the configured rate — an item
  // sending 2500 against a branch rate of 13000 appraised at a fifth of its
  // worth, and every loan against it looked like an LTV breach.
  //
  // Per-piece discounts belong in percentage_deduction, which applies to the
  // weight. The branch rate is now authoritative in both directions.
  const a6 = P.appraiseGoldItems([goldItem({ gold_rate: 8000 })], RATE);
  check(
    "a rate BELOW the server rate is ALSO ignored — the branch rate governs",
    near(a6.total_appraised_value, 90000, 1),
    `got ₹${a6.total_appraised_value}`,
  );

  check(
    "the ignored item rate is still reported",
    a6.items[0].item_rate_ignored === 8000,
  );

  section("Eligibility — RBI tiered LTV (#9, previously dead code)");

  const e1 = P.computeEligibility({ appraisedValue: 200000, scheme: {} });
  check(
    "≤₹2.5L band applies 85% LTV",
    e1.applied_ltv_percent === 85 && near(e1.max_loan_amount, 170000, 1),
    `got ${e1.applied_ltv_percent}% / ₹${e1.max_loan_amount}`,
  );

  const e2 = P.computeEligibility({ appraisedValue: 500000, scheme: {} });
  check(
    "mid band steps down from 85%",
    e2.applied_ltv_percent < 85,
    `got ${e2.applied_ltv_percent}%`,
  );

  const e3 = P.computeEligibility({ appraisedValue: 2000000, scheme: {} });
  check(
    ">₹5L band applies 75% LTV",
    e3.applied_ltv_percent === 75 && near(e3.max_loan_amount, 1500000, 1),
    `got ${e3.applied_ltv_percent}% / ₹${e3.max_loan_amount}`,
  );

  const e4 = P.computeEligibility({
    appraisedValue: 200000,
    scheme: { ltv_percent: 60 },
  });
  check(
    "a more conservative scheme LTV overrides the regulatory ceiling",
    near(e4.max_loan_amount, 120000, 1) && /scheme LTV/.test(e4.capped_by),
    `got ₹${e4.max_loan_amount} capped by ${e4.capped_by}`,
  );

  check("the binding limit is reported", typeof e1.capped_by === "string");

  section("Interest — one formula (#10)");

  const i1 = P.computeInterest({
    principal: 100000,
    annualRate: 12,
    days: 365,
    paymentType: "BP",
  });
  check(
    "₹1L at 12% for 365 days = ₹12,000 interest",
    near(i1.total_interest, 12000, 1),
    `got ₹${i1.total_interest}`,
  );

  const i2 = P.computeInterest({
    principal: 100000,
    annualRate: 12,
    days: 90,
    paymentType: "BP",
  });
  check(
    "90 days accrues on the daily basis (₹2,958.90)",
    near(i2.total_interest, (100000 * 0.12 * 90) / 365, 0.02),
    `got ₹${i2.total_interest}`,
  );

  const i3 = P.computeInterest({
    principal: 120000,
    annualRate: 12,
    days: 360,
    paymentType: "E",
  });
  check(
    "EMI spreads principal + interest over the instalments",
    i3.instalments === 12 && near(i3.monthly_due, i3.total_payable / 12, 0.02),
    `got ${i3.instalments} × ₹${i3.monthly_due}`,
  );

  const i4 = P.computeInterest({
    principal: 100000,
    annualRate: 12,
    days: 360,
    paymentType: "BPM",
  });
  check(
    "BPM charges interest monthly, not the full term at once",
    near(i4.monthly_due, i4.total_interest / 12, 0.02),
    `monthly ₹${i4.monthly_due} vs total ₹${i4.total_interest} — ` +
      `the old code assigned the full-term figure here`,
  );

  const i5 = P.computeInterest({
    principal: 100000,
    annualRate: 12,
    days: 360,
    paymentType: "BP",
  });
  check("BP has no monthly due", i5.monthly_due === 0);

  // #19 — a flat-interest EMI must DISCLOSE its true effective APR.
  const emi = P.computeInterest({
    principal: 100000,
    annualRate: 24,
    days: 365,
    paymentType: "E",
  });
  check(
    "flat-rate EMI reports the flat rate as 24% (#19)",
    emi.flat_rate === 24 && emi.is_flat_rate_emi === true,
  );
  check(
    "flat-rate EMI discloses a higher effective APR (#19)",
    emi.effective_apr > 35 && emi.effective_apr < 50,
    `effective APR ${emi.effective_apr}% vs flat 24%`,
  );
  // A bullet loan (no amortisation) has effective == flat.
  const bullet = P.computeInterest({
    principal: 100000,
    annualRate: 24,
    days: 365,
    paymentType: "BP",
  });
  check(
    "bullet loan effective APR equals flat rate",
    bullet.effective_apr === 24 && bullet.is_flat_rate_emi === false,
  );

  check(
    "day / month / year tenure units agree with each other (#18)",
    // FIX #18 — a month is 365/12 days, so 12 months === 1 year === 365 days,
    // and interest (which accrues at days/365) no longer differs between a
    // "12 M" and a "1 Y" loan. Days are exact; months/years derive from 365.
    P.tenureToDays(90, "D") === 90 &&
      Math.abs(P.tenureToDays(12, "M") - 365) < 1e-9 &&
      P.tenureToDays(1, "Y") === 365 &&
      Math.abs(P.tenureToDays(12, "M") - P.tenureToDays(1, "Y")) < 1e-9,
  );

  section("Interest — scheme tiers drive the rate (#8)");

  const r1 = P.resolveRate({ scheme: SCHEME_TIERED, days: 15, requestedRate: 5 });
  check(
    "a 15-day loan takes the 12% tier, not the requested 5%",
    r1.rate === 12 && r1.source === "scheme_tier",
    `got ${r1.rate}% from ${r1.source}`,
  );

  const r2 = P.resolveRate({ scheme: SCHEME_TIERED, days: 75, requestedRate: 5 });
  check("a 75-day loan takes the 20% tier", r2.rate === 20);

  const r3 = P.resolveRate({ scheme: null, days: 30, requestedRate: 999 });
  check(
    "with no scheme, an absurd rate is clamped to the ceiling",
    r3.rate === P.MAX_ANNUAL_RATE,
    `got ${r3.rate}%`,
  );
  check(
    "clamping is now SIGNALLED, not silent (#24)",
    r3.clamped === true && r3.requested_rate === 999 && !!r3.clamp_reason,
    `clamped=${r3.clamped} reason=${r3.clamp_reason}`,
  );
  const r3b = P.resolveRate({ scheme: null, days: 30, requestedRate: 24 });
  check(
    "an in-range rate is not flagged as clamped",
    r3b.clamped === false && r3b.rate === 24,
  );

  section("ATTACK SCENARIOS — requests that used to succeed (#8)");

  // 10g of 22K at ₹9,000 → ₹90,000 appraised → 85% → ₹76,500 max.
  const base = {
    goldItems: [goldItem()],
    serverGoldRate: RATE,
    tenure: 90,
    period: "D",
    paymentType: "BP",
    scheme: SCHEME_TIERED,
    strict: false,
  };

  const honest = P.priceLoan({ ...base, requestedAmount: 70000 });
  check(
    "an honest request within LTV is accepted",
    honest.is_valid && honest.violations.length === 0,
    JSON.stringify(honest.violations),
  );

  const overLtv = P.priceLoan({ ...base, requestedAmount: 500000 });
  check(
    "₹5,00,000 against ₹90,000 of gold is REJECTED",
    !overLtv.is_valid &&
      overLtv.violations.some((v) => v.field === "loan_amount"),
    "this is the request that previously wrote straight to the database",
  );

  const fakeAppraisal = P.priceLoan({
    ...base,
    requestedAmount: 70000,
    claimedAppraisedValue: 900000,
  });
  // ⚠️ BEHAVIOUR CHANGE. A claimed appraised_value used to raise a violation
  // and block the loan. It no longer does — it is recorded and ignored.
  //
  // The property that matters is unchanged and is what this now asserts: the
  // SERVER decides what the gold is worth, and its figure is what gets stored.
  // A client cannot inflate the appraisal, so refusing the request as well was
  // friction with no security benefit — it stopped a clerk mid-transaction
  // because the screen was showing a stale rate.
  check(
    "an inflated appraised_value is IGNORED, and the server figure is used",
    near(fakeAppraisal.appraised_value, 90000, 1) &&
      !fakeAppraisal.violations.some((v) => v.field === "appraised_value"),
    `server computed ₹${fakeAppraisal.appraised_value}`,
  );

  check(
    "...and the mismatch is still recorded for diagnosis",
    !!fakeAppraisal.appraisal_mismatch &&
      fakeAppraisal.appraisal_mismatch.computed === fakeAppraisal.appraised_value,
  );

  const fakeRate = P.priceLoan({
    ...base,
    requestedAmount: 70000,
    requestedRate: 1,
  });
  check(
    "a self-chosen 1% interest rate is overridden by the scheme",
    fakeRate.interest_rate === 20 &&
      fakeRate.violations.some((v) => v.field === "interest_rate"),
    `stored rate is ${fakeRate.interest_rate}%`,
  );

  const inflatedRate = P.priceLoan({
    ...base,
    requestedAmount: 500000,
    goldItems: [goldItem({ gold_rate: 90000 })],
  });
  check(
    "a 10x localStorage gold rate does not unlock a bigger loan (#14)",
    !inflatedRate.is_valid,
    `appraised at ₹${inflatedRate.appraised_value}, not ₹900,000`,
  );

  const negFee = P.priceLoan({
    ...base,
    requestedAmount: 70000,
    appraiserFee: -50000,
  });
  check(
    "a negative fee cannot be used to manufacture a credit",
    negFee.appraiser_fee === 0,
    `got ₹${negFee.appraiser_fee}`,
  );

  const zeroTenure = P.priceLoan({ ...base, requestedAmount: 70000, tenure: 0 });
  check(
    "a zero tenure is rejected",
    zeroTenure.violations.some((v) => v.field === "loan_tenure"),
  );

  section("Strict mode");

  let threw = false;
  try {
    P.priceLoan({ ...base, requestedAmount: 500000, strict: true });
  } catch (e) {
    threw = e.statusCode === 400 && Array.isArray(e.violations);
  }
  check("strict:true throws a 400 carrying the violations", threw);

  let quoteAttached = false;
  try {
    P.priceLoan({ ...base, requestedAmount: 500000, strict: true });
  } catch (e) {
    quoteAttached = !!e.quote && e.quote.eligibility.max_loan_amount > 0;
  }
  check(
    "the thrown error carries the correct figures for the UI to display",
    quoteAttached,
  );

  section("Money precision (#12)");

  const m = P.computeInterest({
    principal: 33333,
    annualRate: 17,
    days: 97,
    paymentType: "E",
  });
  check(
    "monthly_due keeps paise — it is not rounded to whole rupees",
    m.monthly_due % 1 !== 0 || String(m.monthly_due).includes("."),
    `got ₹${m.monthly_due}`,
  );
  check(
    "values are 2dp, never longer",
    (String(m.monthly_due).split(".")[1] || "").length <= 2,
    `got ₹${m.monthly_due}`,
  );

  // -------------------------------------------------------------------------
  console.log(
    `\n${failed === 0 ? "\x1b[32m" : "\x1b[31m"}${passed} passed, ${failed} failed\x1b[0m\n`,
  );
  process.exit(failed === 0 ? 0 : 1);
})();

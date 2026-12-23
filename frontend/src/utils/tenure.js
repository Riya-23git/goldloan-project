/**
 * Single source of truth for the days-per-month conversion (#65).
 *
 * Three files previously declared AVG_DAYS_PER_MONTH independently — two as
 * 30.42, one as 30 — so a 12-month loan was 365 days in the UI that QUOTES it
 * (GLTenure) and 360 days in the payload that PRICES it (GoldLoanForm). This
 * MUST match the backend, which uses 365/12 (see Logics/LoanPricing.js,
 * DAYS_PER_MONTH = DAYS_PER_YEAR / 12, fix #18).
 *
 * Import this everywhere instead of redeclaring the number.
 */
export const DAYS_PER_YEAR = 365;
export const AVG_DAYS_PER_MONTH = DAYS_PER_YEAR / 12; // 30.4166…

/** Convert a tenure value + unit to days, matching the backend exactly. */
export function tenureToDays(value, unit = "M") {
  const v = Number(value) || 0;
  switch (String(unit).toUpperCase()) {
    case "D":
      return v;
    case "Y":
      return v * DAYS_PER_YEAR;
    case "M":
    default:
      return v * AVG_DAYS_PER_MONTH;
  }
}

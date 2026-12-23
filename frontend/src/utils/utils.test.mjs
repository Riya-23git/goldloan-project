/**
 * Frontend unit tests (#72 — the frontend had ZERO tests).
 *
 * Run with Node's built-in runner (no framework needed):
 *   node --test src/utils/utils.test.mjs
 *
 * These cover the money- and tenure-correctness utilities, which is where a
 * silent bug costs real rupees (see findings #65 and #66).
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { AVG_DAYS_PER_MONTH, DAYS_PER_YEAR, tenureToDays } from "./tenure.js";
import { formatMoney, toAmount } from "./money.js";

test("#65 tenure constant matches the backend (365/12)", () => {
  assert.equal(DAYS_PER_YEAR, 365);
  assert.ok(Math.abs(AVG_DAYS_PER_MONTH - 365 / 12) < 1e-9);
});

test("#65 12 months === 1 year === 365 days (no UI/payload disagreement)", () => {
  assert.ok(Math.abs(tenureToDays(12, "M") - 365) < 1e-9);
  assert.equal(tenureToDays(1, "Y"), 365);
  assert.ok(Math.abs(tenureToDays(12, "M") - tenureToDays(1, "Y")) < 1e-9);
});

test("#65 days pass through unchanged", () => {
  assert.equal(tenureToDays(90, "D"), 90);
});

test("#66 money shows paise, never whole-rupee truncation", () => {
  assert.equal(formatMoney(12345.6), "₹12,345.60");
  assert.equal(formatMoney(100), "₹100.00");
  assert.equal(formatMoney(0.5), "₹0.50");
});

test("#66 money grouping uses the Indian system", () => {
  // 1234567.89 → 12,34,567.89 (lakh grouping)
  assert.equal(formatMoney(1234567.89), "₹12,34,567.89");
});

test("#66 toAmount emits an exact 2-decimal payload value", () => {
  assert.equal(toAmount(1400), "1400.00");
  assert.equal(toAmount(1400.5), "1400.50");
  assert.equal(toAmount("abc"), "0.00");
});

test("#66 non-finite input is handled, not NaN'd into the UI", () => {
  assert.equal(formatMoney(undefined), "₹0.00");
  assert.equal(formatMoney(NaN), "₹0.00");
});

/**
 * ============================================================================
 * LOAN SERVICE  —  barrel
 * ============================================================================
 *
 * WEAK-POINT #15: this file was 4,408 lines holding ~80 exported functions —
 * CRUD, dashboard aggregation, reporting, PDF bill data and voucher posting
 * all in one place. PaymentService (1,903), RenewalService (1,472) and
 * SSOAuth (2,307) had the same problem.
 *
 * The implementation now lives in Service/loan/, split by domain:
 *
 *   loan/LoanShared.js     imports + safe / safeDate / debugLog helpers
 *   loan/LoanQuery.js      27 read functions   — lookups, listings, bill data
 *   loan/LoanWrite.js       8 write functions  — create, update, delete, status
 *   loan/LoanAnalytics.js  20 aggregations     — dashboard metrics, reports
 *
 * This file re-exports all of them, so every existing
 * `require("../Service/LoanService")` across the 18 controllers keeps working
 * with no changes. The export surface is byte-for-byte identical — there is a
 * test asserting exactly that (Service/loan/LoanService.barrel.test.js).
 *
 * ── WHERE TO PUT NEW CODE ──────────────────────────────────────────────────
 *   reads a loan          → LoanQuery.js
 *   changes a loan        → LoanWrite.js
 *   aggregates for a chart→ LoanAnalytics.js
 *   needed by all three   → LoanShared.js
 *
 * Do not add function bodies to this file. It is a routing table, nothing more.
 *
 * ── NEXT ───────────────────────────────────────────────────────────────────
 * The same treatment is worth applying to PaymentService and RenewalService.
 * The pattern is: extract by domain, keep a barrel, assert the export surface.
 */

const LoanQuery = require("./loan/LoanQuery");
const LoanWrite = require("./loan/LoanWrite");
const LoanAnalytics = require("./loan/LoanAnalytics");

module.exports = {
  ...LoanQuery,
  ...LoanWrite,
  ...LoanAnalytics,
};

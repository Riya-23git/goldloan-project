/**
 * ============================================================================
 * LOAN SHARED — imports and helpers
 * ============================================================================
 *
 * Common dependencies for the three loan domain modules, extracted during the
 * split of the 4,408-line LoanService.js (weak-point #15).
 *
 *   loan/LoanQuery.js      reads
 *   loan/LoanWrite.js      writes
 *   loan/LoanAnalytics.js  aggregation
 *
 * Require paths are one level deeper than the original file, hence "../../".
 */

const pool = require("../../Config/DbConfig");
const { AppError } = require("../../Logics/AppError");

const loanGoldservice = require("../Loan_GoldService");
const { parseGoldImages } = require("../../utils/CalculateEmi");

const voucherEntryService = require("../../Service/VoucherEntryService");

const voucherService = require("../../Service/VoucherService");

const ledgerService = require("../../Service/LedgerService");
const { createDebugLogger } = require("../../utils/Debugger");

const path = require("path");

// ── 💰 Single source of truth for loan money (weak-points #8, #10) ──

const LoanPricing = require("../../Logics/LoanPricing");
const GoldRateService = require("../../Service/GoldRateService");
// ── 🔢 Atomic document numbering (weak-point #11) ──
const {
  nextLoanNumber,
  nextReceiptNumber,
  buildPacketNumberCode,
  withDuplicateRetry,
} = require("../../utils/Sequence");

const debug = createDebugLogger("LoanService", "DEBUG_LOAN");

const logger = require("../../utils/Logger");
const { setAuditContext } = require("../../utils/AuditUtils");

// const { getAllRenewalByTenantIdAndBranchIdLoanId } = require("../../Controller/RenewalController");

const safe = (value) => {
  if (value === null || value === undefined) return null;
  if (typeof value === "string") return value.trim() || null;
  if (typeof value === "number" && isNaN(value)) return null;
  return value;
};

const safeDate = (val) => {
  if (!val) return new Date(); // Default: today
  const d = new Date(val);
  return isNaN(d.getTime()) ? new Date() : d;
};

const debugLog = (label, data) => {
  if (!debug.log) return;
  try {
    console.log(
      `[🔍 LOAN-debug.log:${label}]`,
      JSON.stringify(
        data,
        (key, value) => (typeof value === "bigint" ? value.toString() : value),
        2,
      ),
    );
  } catch (e) {
    console.log(
      `[🔍 LOAN-debug.log:${label}] <serialization error: ${e.message}>`,
    );
  }
};

// ── NOTE ────────────────────────────────────────────────────────────────────
// The requires above were carried over correctly by the split; what was missed
// is that they were never re-EXPORTED, so the three domain modules could not
// reach them. AppError, nextLoanNumber, buildPacketNumberCode, setAuditContext
// and parseGoldImages were all undefined at their call sites — seven in total.
// The first to fire was:
//
//     ReferenceError: nextLoanNumber is not defined
//       at createLoanWithGoldAndDocuments (LoanWrite.js:302)
//
// It surfaced only when a clerk pressed Submit, because nothing loads these
// modules eagerly. utils/checkUndefined.js now catches this class of error.

module.exports = {
  AppError,
  nextLoanNumber,
  nextReceiptNumber,
  buildPacketNumberCode,
  withDuplicateRetry,
  setAuditContext,
  parseGoldImages,
  pool,
  loanGoldservice,
  voucherEntryService,
  voucherService,
  ledgerService,
  path,
  LoanPricing,
  GoldRateService,
  debug,
  logger,
  safe,
  safeDate,
  debugLog,
};

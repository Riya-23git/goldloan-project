/**
 * ============================================================================
 * LOAN SERVICE BARREL TEST
 * ============================================================================
 *
 *   node Service/loan/LoanService.barrel.test.js
 *
 * WHAT THIS GUARDS
 *   Service/LoanService.js was 4,408 lines and is now a barrel over three
 *   domain modules (weak-point #15). Eighteen controllers require it. If the
 *   split dropped, renamed or double-bound a single export, those controllers
 *   break at RUNTIME — usually on a page nobody opens during a smoke test.
 *
 *   This asserts the export surface is exactly what it was before the split,
 *   and that no function landed in two modules at once.
 *
 * WHY IT STUBS EVERYTHING
 *   The domain modules pull in the DB pool, Redis, winston and the voucher
 *   services. Loading those needs a live environment. We only care about the
 *   SHAPE of the exports here, so the heavy dependencies are replaced with
 *   inert objects and nothing connects to anything.
 */

const Module = require("module");
const path = require("path");
// Captured before the stubbing loader below is installed.
const { execFileSync } = require("child_process");

// ---------------------------------------------------------------------------
// Stub every heavy dependency so the modules load in isolation
// ---------------------------------------------------------------------------
const inert = new Proxy(
  {},
  {
    get: (t, k) => {
      if (k === "then") return undefined; // don't look like a promise
      return typeof k === "string" ? inert : undefined;
    },
    apply: () => inert,
  },
);

const fakeFn = () => inert;
const fakeModule = new Proxy(fakeFn, {
  get: (t, k) => (k === "then" ? undefined : fakeModule),
  apply: () => inert,
});

const STUB_PATTERNS = [
  /Config\/DbConfig/,
  /Config\/redis/,
  /Config\/config/,
  /(^|\/)Logger$/,
  /utils\/Debugger/,
  /utils\/AuditUtils/,
  /utils\/Sequence/,
  /Service\/LoanGoldService/,
  /Service\/VoucherEntryService/,
  /Service\/VoucherService/,
  /Service\/LedgerService/,
  // Sibling services pulled in transitively — we are testing the barrel's
  // shape, not their behaviour.
  /Service\/RenewalService/,
  /Service\/Loan_GoldService/,
  /Controller\/RenewalController/,
  /utils\/Convertion/,
  /utils\/Date/,
  /utils\/CalculateEmi/,
  /Logics\/LoanPricing/,
  /Logics\/AppError/,
  /utils\/AuditUtils/,
  /utils\/CalculateEmi/,
  /utils\/Convertion/,
  /utils\/Date/,
  /Config\//,
  // Need JWT_SECRET etc. at import time; not part of the barrel's shape.
  /Logics\/TokenService/,
  /utils\/BuildUserContext/,
];

/** Any bare npm package (no ./ or ../ prefix) that isn't a Node builtin. */
const BUILTINS = new Set(require("module").builtinModules);
const ALSO_STUB = /(Config\/|utils\/(AuditUtils|CalculateEmi|Convertion|Date))/;
const isUninstalledPackage = (r) =>
  ALSO_STUB.test(r) ||
  // path.isAbsolute: on Windows an absolute path is "D:\..." — without this
  // check the real loan modules were stubbed out and the test saw no exports.
  !r.startsWith(".") && !path.isAbsolute(r) && !BUILTINS.has(r);

const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (STUB_PATTERNS.some((p) => p.test(request)) || isUninstalledPackage(request)) {
    // Sequence and Logger get slightly richer stubs — they're called at import
    if (/utils\/Sequence/.test(request)) {
      return {
        nextLoanNumber: async () => 1,
        nextReceiptNumber: async () => "000001",
        buildPacketNumberCode: () => "GL/GL/2026/000001",
        withDuplicateRetry: async (fn) => fn(0),
      };
    }
    if (/(^|\/)Logger$/.test(request)) {
      return { info() {}, warn() {}, error() {}, debug() {} };
    }
    if (/utils\/Debugger/.test(request)) {
      return {
        createDebugLogger: () => ({ log() {}, error() {}, warn() {} }),
      };
    }
    return fakeModule;
  }
  return originalLoad.apply(this, arguments);
};

// ---------------------------------------------------------------------------
// The export surface as it was BEFORE the split.
// Do not edit this list to make a failing test pass — if an export genuinely
// needs to go, remove it here AND from the barrel, in the same commit.
// ---------------------------------------------------------------------------
const EXPECTED = [
  // ── writes ──
  "addLoan",
  "updateLoan",
  "deleteLoan",
  "updateLoanAmount",
  "updateLoanStatusAndLoanDateByLoanId",
  "createLoanWithGoldAndDocuments",
  "updateComplete",
  "updateInterestIfOverdue",

  // ── analytics ──
  "overViewMetrics",
  "overViewMetricsByBranchId",
  "getLoanAnalytics",
  "getLoanAnalyticsByBranchId",
  "getTopBorrowers",
  "getTopBorrowersByBranchId",
  "getBestBranchesRanked",
  "getTopLoanAgents",
  "getTopLoanAgentsByBranchId",
  "getUpcomingEMIs",
  "getUpcomingEMIsByBranchId",
  "getIncomeByBranchId",
  "getExpenseByBranchId",
  "getDefaulters",
  "getDefaultersByBranchId",
  "getUpcomingClosures",
  "getUpcomingClosuresByBranchId",
  "getRepaymentTrends",
  "getRepaymentTrendsByBranchId",
  "getIncomeExpenseFullReport",

  // ── queries ──
  "getAllLoan",
  "getLoan",
  "getLoanByGold",
  "getLoanByTenantIdAndUserIdAndCustomerIdAndGoldId",
  "getAllLoanByTenantId",
  "getAllLoanByCustomerId",
  "getAllLoanByUserId",
  "getLoanApprovalByTenantId",
  "getLoanByTenantId",
  "getLoanByTenantIdAndBranchId",
  "getAllLoanByTenantIdAndBranchId",
  "getLoanApprovalByTenantIdAndBranchIdAndLoanId",
  "getAllLoanPendingByTenantIdAndBranchId",
  "getAllLoanByTenantIdAndLoanStatusPending",
  "getLoanByTenantIdAndBranchIdAndUserIdAndLoanId",
  "getLoanByTenantIdAndBranchIdAndLoanId",
  "getEMILoanDetails",
  "getBulletPaymentLoanDetails",
  "getAllLoanByTenantIdAndBranchIdAndLoanStatusApprovedOrRejected",
  "getAllLoanByTenantIdAndLoanStatusApprovedOrRejected",
  "getLoanApprovalByTenantIdAndBranchIdAndLoanIdAndLoanStatusApprovedOrRejected",
  "getLoanAndBranchByCustomerIdAndTenantId",
  "getAllLoanDetailsByTenantId",
  "getAllLoanDetailsByTenantIdAndBranchId",
  "getNomineeByAadharNumberAndTenantId",
  "getAllLoanBillDetailsByTenantIdAndBranchIdAndLoanId",
  "getAllDataByCustomerIdAndLoanId",

  // ── added with pagination (weak-point #21) ──
  // New, not a rename. The unbounded originals above still exist so nothing
  // breaks; new screens should use these.
  "getLoansPaged",
  "getCustomersPaged",
];

// ---------------------------------------------------------------------------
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

const base = path.join(__dirname, "..", "..");
const barrel = require(path.join(base, "Service", "LoanService.js"));
const Q = require(path.join(base, "Service", "loan", "LoanQuery.js"));
const W = require(path.join(base, "Service", "loan", "LoanWrite.js"));
const A = require(path.join(base, "Service", "loan", "LoanAnalytics.js"));

section("Modules load");
check("LoanQuery loads", !!Q);
check("LoanWrite loads", !!W);
check("LoanAnalytics loads", !!A);
check("LoanService barrel loads", !!barrel);

section("Export surface is unchanged after the split");

const actual = Object.keys(barrel);
const missing = EXPECTED.filter((n) => !(n in barrel));
const unexpected = actual.filter((n) => !EXPECTED.includes(n));

check(
  `all ${EXPECTED.length} exports present (55 original + 2 paged)`,
  missing.length === 0,
  missing.length ? `missing: ${missing.join(", ")}` : "",
);
check(
  "no unexpected exports appeared",
  unexpected.length === 0,
  unexpected.length ? `extra: ${unexpected.join(", ")}` : "",
);
check(
  "every export is a function",
  actual.every((n) => typeof barrel[n] === "function"),
  actual.filter((n) => typeof barrel[n] !== "function").join(", "),
);

section("Domain boundaries are clean");

const qk = Object.keys(Q);
const wk = Object.keys(W);
const ak = Object.keys(A);

const overlap = (a, b) => a.filter((x) => b.includes(x));

check(
  "no function is exported by two modules",
  overlap(qk, wk).length === 0 &&
    overlap(qk, ak).length === 0 &&
    overlap(wk, ak).length === 0,
  `Q∩W: ${overlap(qk, wk)} Q∩A: ${overlap(qk, ak)} W∩A: ${overlap(wk, ak)}`,
);

check(
  "the three modules together account for every export",
  qk.length + wk.length + ak.length === actual.length,
  `${qk.length} + ${wk.length} + ${ak.length} = ${qk.length + wk.length + ak.length}, barrel has ${actual.length}`,
);

check(
  "writes are in LoanWrite, not scattered",
  ["addLoan", "deleteLoan", "updateComplete", "createLoanWithGoldAndDocuments"]
    .every((n) => wk.includes(n)),
);

check(
  "analytics are in LoanAnalytics",
  ["overViewMetrics", "getTopBorrowers", "getRepaymentTrends"]
    .every((n) => ak.includes(n)),
);

check(
  "no module is disproportionately large (the problem we started with)",
  Math.max(qk.length, wk.length, ak.length) < 40,
  `largest module exports ${Math.max(qk.length, wk.length, ak.length)} functions`,
);


section("Every module's own body resolves");

// The barrel test used to check only the export SURFACE. It passed while
// LoanWrite.js called nextLoanNumber(), buildPacketNumberCode() and
// setAuditContext() — none of which it imported — because those are runtime
// failures, not load-time ones, and nothing here calls them.
//
// This asserts each domain module can actually reach what it uses.
let undefinedRefs = "";
try {
  execFileSync(
    process.execPath,
    [
      path.join(base, "utils", "checkUndefined.js"),
      path.join(base, "Service", "loan", "LoanWrite.js"),
      path.join(base, "Service", "loan", "LoanQuery.js"),
      path.join(base, "Service", "loan", "LoanAnalytics.js"),
    ],
    { encoding: "utf8" },
  );
} catch (e) {
  undefinedRefs = (e.stdout || "").replace(/\x1b\[[0-9;]*m/g, "").trim();
}
check(
  "no undefined references in LoanQuery / LoanWrite / LoanAnalytics",
  undefinedRefs === "",
  undefinedRefs,
);

console.log(
  `\n${failed === 0 ? "\x1b[32m" : "\x1b[31m"}${passed} passed, ${failed} failed\x1b[0m\n`,
);
process.exit(failed === 0 ? 0 : 1);

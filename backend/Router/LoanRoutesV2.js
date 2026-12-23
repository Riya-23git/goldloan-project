/**
 * ============================================================================
 * LOAN ROUTES v2  —  clean REST surface
 * ============================================================================
 *
 * THE PROBLEM THIS SOLVES  (weak-point #16)
 *
 *   The route names encode their entire WHERE clause:
 *
 *     GET /loan/getAllLoanByTenantIdAndBranchIdAndLoanStatusApprovedOrRejected/:t/:b
 *     GET /loan/getLoanApprovalByTenantIdAndBranchIdAndLoanIdAndLoanStatusApprovedOrRejected/:t/:b/:l
 *     GET /loan/getAllLoanPendingByTenantIdAndBranchId/:t/:b
 *     GET /loan/getAllLoanByTenantIdAndLoanStatusPending/:t
 *
 *   Four endpoints, four handlers, four service functions — for what is one
 *   query with a status filter. Every new filter combination means a new
 *   route, and the names are long enough to be misread.
 *
 *   There are worse cases. `/loan/getAllPaymentByTenantIdAndStatusApproved`
 *   lives on the LOAN router and returns PAYMENTS. And there are two manual
 *   interest triggers called `runDailyInterestUpdateBySpecified` and
 *   `runDailyInterestUpdateBySpecified2`, which is how you end up running the
 *   wrong one at 1am.
 *
 * ----------------------------------------------------------------------------
 * THE APPROACH — additive, not a rewrite
 * ----------------------------------------------------------------------------
 *   These routes are NEW. Every legacy route in LoanRouter.js still works
 *   exactly as before, so nothing breaks and the frontend can migrate one
 *   screen at a time.
 *
 *   The old routes now emit a deprecation header:
 *     Deprecation: true
 *     Link: </v1/loans?...>; rel="successor-version"
 *
 *   ...so you can find remaining callers in the access log rather than by
 *   grepping hopefully.
 *
 *   Mounted at /v1/loans (plural, RESTful) to sit alongside /v1/loan (legacy).
 *
 * ----------------------------------------------------------------------------
 * THE SURFACE
 * ----------------------------------------------------------------------------
 *   GET  /v1/loans                    list; filters via query params
 *        ?status=P|A|RN|C|O|R         replaces four separate endpoints
 *        ?customer_id=&user_id=
 *        ?page=&limit=&sort=&order=&search=
 *
 *   GET  /v1/loans/:loan_id           one loan
 *   GET  /v1/loans/:loan_id/bill      bill/receipt detail
 *   GET  /v1/loans/:loan_id/schedule  EMI or bullet schedule
 *
 *   POST /v1/loans                    create
 *   POST /v1/loans/quote              price without creating
 *   PATCH /v1/loans/:loan_id          update
 *   PATCH /v1/loans/:loan_id/status   approve / reject
 *   DELETE /v1/loans/:loan_id
 *
 *   tenant_id and branch_id are NOT in the path. They come from the verified
 *   session (req.scopedTenantId / req.scopedBranchId), which is both shorter
 *   and safer — see Middleware/TenantGuard.js for why putting them in the URL
 *   was the root of weak-point #1.
 */

const express = require("express");
const router = express.Router();

const { validateToken } = require("../Middleware/ValidateToken");
const { requireRole } = require("../Middleware/RequireRole");
const { ownershipGuard } = require("../Middleware/OwnershipGuard");
const loanService = require("../Service/LoanService");
const loanController = require("../Controller/LoanController");
const logger = require("../utils/Logger");

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Scope every request to the session, never the URL. */
const scopeOf = (req) => ({
  tenant_id: req.scopedTenantId || req.tenant_id,
  branch_id: req.scopedBranchId || req.branch_id,
});

const wrap = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

// ---------------------------------------------------------------------------
// Reads
// ---------------------------------------------------------------------------

/**
 * GET /v1/loans
 *
 * Replaces, on its own:
 *   getAllLoanByTenantId, getAllLoanByTenantIdAndBranchId,
 *   getAllLoanPendingByTenantIdAndBranchId,
 *   getAllLoanByTenantIdAndLoanStatusPending,
 *   getAllLoanByTenantIdAndBranchIdAndLoanStatusApprovedOrRejected,
 *   getAllLoanByTenantIdAndLoanStatusApprovedOrRejected,
 *   getAllLoanByCustomerId, getAllLoanByUserId
 */
router.get(
  "/",
  validateToken,
  wrap(async (req, res) => {
    const scope = scopeOf(req);

    // `status` accepts a single value or a comma list: ?status=A,R
    if (req.query.status) {
      const statuses = String(req.query.status)
        .split(",")
        .map((s) => s.trim().toUpperCase())
        .filter((s) => ["P", "A", "RN", "C", "O", "R"].includes(s));

      if (statuses.length === 1) scope.loan_status = statuses[0];
      else if (statuses.length > 1) scope.loan_statuses = statuses;
    }

    if (req.query.customer_id) scope.customer_id = Number(req.query.customer_id);
    if (req.query.user_id) scope.user_id = Number(req.query.user_id);

    const result = await loanService.getLoansPaged(scope, req.query);
    res.status(200).json(result);
  }),
);

/** GET /v1/loans/quote — priced preview. Declared before /:loan_id. */
// Paged register with each loan's current state. Declared before /:loan_id so
// "register" is not swallowed as an id.
router.get("/register", validateToken, loanController.loanRegister);

// The collection desk queue. Declared before /:loan_id so "collections" is not
// swallowed as an id.
router.get("/collections", validateToken, loanController.collectionSheet);

router.post("/quote", validateToken, loanController.quoteLoan);

/** GET /v1/loans/:loan_id */
router.get(
  "/:loan_id",
  validateToken,
  wrap(async (req, res) => {
    const { tenant_id, branch_id } = scopeOf(req);
    const data = await loanService.getLoanByTenantIdAndBranchIdAndLoanId(
      tenant_id,
      branch_id,
      req.params.loan_id,
    );
    if (!data) return res.status(404).json({ success: false, message: "Loan not found" });
    res.status(200).json({ success: true, data });
  }),
);

/** GET /v1/loans/:loan_id/bill */
router.get(
  "/:loan_id/bill",
  validateToken,
  wrap(async (req, res) => {
    const { tenant_id, branch_id } = scopeOf(req);
    const data =
      await loanService.getAllLoanBillDetailsByTenantIdAndBranchIdAndLoanId(
        tenant_id,
        branch_id,
        req.params.loan_id,
      );
    res.status(200).json({ success: true, data });
  }),
);

/** GET /v1/loans/:loan_id/schedule — EMI or bullet, decided by the loan. */
router.get(
  "/:loan_id/schedule",
  validateToken,
  wrap(async (req, res) => {
    const { tenant_id, branch_id } = scopeOf(req);
    const loan = await loanService.getLoanByTenantIdAndBranchIdAndLoanId(
      tenant_id,
      branch_id,
      req.params.loan_id,
    );
    if (!loan) return res.status(404).json({ success: false, message: "Loan not found" });

    const data =
      loan.payment_type === "E"
        ? await loanService.getEMILoanDetails(tenant_id, branch_id, req.params.loan_id)
        : await loanService.getBulletPaymentLoanDetails(
            tenant_id,
            branch_id,
            req.params.loan_id,
          );

    res.status(200).json({ success: true, data });
  }),
);

// ---------------------------------------------------------------------------
// Writes
// ---------------------------------------------------------------------------

router.post("/", validateToken, requireRole("OPERATOR"), loanController.addLoan);

router.patch(
  "/:loan_id",
  validateToken,
  requireRole("OPERATOR"),
  ownershipGuard("loan", "loan_id"),
  wrap(async (req, res) => {
    const result = await loanService.updateLoan(req.params.loan_id, req.body);
    res.status(200).json({ success: true, data: result });
  }),
);

/**
 * PATCH /v1/loans/:loan_id/status
 * Body: { loan_status: "A" | "R", loan_date?, remarks? }
 *
 * Replaces updateLoanStatusAndLoanDateByLoanId. MANAGER and above — this is
 * the loan approval gate.
 */
// The full picture for one loan, for the approval screen.
router.get("/:loan_id/dues", validateToken, loanController.loanDues);

router.get("/:loan_id/dossier", validateToken, loanController.approvalDossier);

router.patch(
  "/:loan_id/status",
  validateToken,
  requireRole("MANAGER"),
  ownershipGuard("loan", "loan_id"),
  wrap(async (req, res) => {
    const result = await loanService.updateLoanStatusAndLoanDateByLoanId(
      req.params.loan_id,
      req.body,
    );
    res.status(200).json({ success: true, data: result });
  }),
);

router.delete(
  "/:loan_id",
  validateToken,
  requireRole("MANAGER"),
  ownershipGuard("loan", "loan_id"),
  wrap(async (req, res) => {
    const result = await loanService.deleteLoan(req.params.loan_id);
    res.status(200).json({ success: true, data: result });
  }),
);

// ---------------------------------------------------------------------------
// Deprecation marker for the legacy router
// ---------------------------------------------------------------------------

/**
 * Mount BEFORE the legacy loanRouter in index.js:
 *
 *   server.use("/v1/loan", deprecationNotice, ...withAuthAndCache(loanRouter));
 *
 * Adds RFC 8594 headers and logs the caller, so you can find what still needs
 * migrating from the access log instead of guessing.
 */
const deprecationNotice = (req, res, next) => {
  res.setHeader("Deprecation", "true");
  res.setHeader("Link", '</v1/loans>; rel="successor-version"');

  logger.info("Legacy loan endpoint used", {
    path: req.originalUrl,
    method: req.method,
    user_id: req.user_id,
    referer: req.headers.referer || null,
  });

  next();
};

module.exports = { router, deprecationNotice };

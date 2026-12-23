/**
 * ============================================================================
 * VALIDATE TOKEN  —  thin delegation shim (Keycloak removed)
 * ============================================================================
 *
 * There is ONE authentication implementation: Auth/AuthMiddleware.js. This
 * module re-exports it so every existing `require("../Middleware/ValidateToken")`
 * in the routers keeps working unchanged.
 *
 * validateTenantBranch / verifyUserTokenInDB are retained as compatibility
 * stubs. Tenant/branch scoping is handled globally by Middleware/TenantGuard.js.
 */

const { validateToken, attemptRefresh } = require("../Auth/AuthMiddleware");
const { AppError } = require("../Logics/AppError");
const logger = require("../utils/Logger");

const validateTenantBranch = (req, branches) => {
  const reqTenantId =
    req.params?.tenant_id || req.query?.tenant_id || req.body?.tenant_id;
  const reqBranchId =
    req.params?.branch_id || req.query?.branch_id || req.body?.branch_id;
  if (!reqTenantId || !reqBranchId) return;

  const isValid = (branches || []).some(
    (b) =>
      String(b.tenant_id) === String(reqTenantId) &&
      String(b.branch_id) === String(reqBranchId),
  );
  if (!isValid) {
    logger.warn("validateTenantBranch denied", {
      requested_tenant: reqTenantId,
      requested_branch: reqBranchId,
      user_id: req.user_id,
    });
    throw new AppError("Unauthorized branch/tenant. Access denied.", 403);
  }
};

const verifyUserTokenInDB = async () => {
  throw new AppError(
    "verifyUserTokenInDB is deprecated. Use validateToken + tenantGuard + requireRole.",
    500,
  );
};

module.exports = {
  validateToken,
  attemptRefresh,
  validateTenantBranch,
  verifyUserTokenInDB,
};

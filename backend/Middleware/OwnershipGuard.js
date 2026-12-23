/**
 * ============================================================================
 * OWNERSHIP GUARD  (FIX #15)
 * ============================================================================
 *
 * assertOwnership() existed in TenantGuard.js — written, exported, and called
 * from nowhere. Every route taking a bare :loan_id / :payment_id / :id had no
 * object-level check, so a MANAGER in tenant A could act on tenant B's record
 * by guessing an integer (this is exactly how the unscoped deleteLoan, review
 * item #53, was reachable across tenants).
 *
 * This factory turns assertOwnership into a route middleware:
 *
 *   router.delete("/:loan_id",
 *     validateToken,
 *     ownershipGuard("loan", "loan_id"),
 *     controller.deleteLoan);
 *
 * It reads the id from req.params (falling back to body/query), confirms the
 * record belongs to the caller's tenant and an assigned branch, and returns a
 * 404-shaped error otherwise so cross-tenant existence is not confirmed.
 */

const { assertOwnership } = require("./TenantGuard");
const { AppError } = require("../Logics/AppError");

const ownershipGuard =
  (entity, idParam = "id") =>
  async (req, res, next) => {
    try {
      const id =
        req.params?.[idParam] ??
        req.body?.[idParam] ??
        req.query?.[idParam];

      if (id === undefined || id === null || id === "") {
        return next(new AppError("Missing record id", 400));
      }

      await assertOwnership(req, entity, idParam, id);
      return next();
    } catch (err) {
      return next(
        err instanceof AppError ? err : new AppError("Access denied", 403),
      );
    }
  };

module.exports = { ownershipGuard };

/**
 * ============================================================================
 * TENANT GUARD  —  Multi-tenant / multi-branch isolation
 * ============================================================================
 *
 * THE PROBLEM THIS SOLVES
 *   Every route in this app accepts tenant_id / branch_id as a URL parameter:
 *
 *     GET /v1/loan/getAllLoanDetailsByTenantIdAndBranchId/:tenant_id/:branch_id
 *
 *   ...and no controller ever compared those values against the logged-in
 *   user's session. Any authenticated user could read or write ANY other
 *   company's customers, loans, gold and payments simply by editing the URL.
 *
 * THE FIX
 *   This middleware runs once, globally, immediately after validateToken.
 *   It inspects req.params, req.query and req.body for tenant_id / branch_id
 *   (in all the casings this codebase uses) and rejects the request if the
 *   value does not match what the session says the user is allowed to touch.
 *
 *   Because it is mounted globally, all ~150 endpoints are covered without
 *   touching a single controller.
 *
 * SCOPING RULES
 *   DEV      — platform operator. May cross tenants (they administer companies).
 *              Still logged loudly on every cross-tenant access.
 *   ADMIN    — locked to their own tenant. Any branch WITHIN that tenant.
 *   MANAGER  — locked to their own tenant. Only their assigned branches.
 *   OPERATOR
 *   APPRAISER
 *   STAFF    — locked to their own tenant AND their assigned branches.
 *
 * ⚠️ KNOWN LIMITATION — MULTIPART BODIES
 *   This guard reads req.body, but on multipart/form-data routes multer runs
 *   INSIDE the router, i.e. AFTER this middleware. req.body is therefore still
 *   empty here and a tenant_id carried in a multipart form is NOT checked.
 *
 *   Affected routes include /loan/addgoldloandocument and /loan/updatecomplete
 *   — the primary loan-creation paths. Those controllers now overwrite
 *   tenant_id/branch_id from the session unconditionally (see
 *   Controller/LoanController.js), which closes it definitively.
 *
 *   If you add a new multipart route that trusts a body-supplied tenant_id, do
 *   the same. Do not assume this guard covers it.
 *
 * IMPORTANT
 *   This is a perimeter control, not a replacement for scoping your SQL.
 *   It stops the URL-tampering class of attack. Object-level checks (e.g.
 *   "does loan_id 42 actually belong to tenant 3?") still belong in the
 *   service layer — see resolveOwnership() at the bottom of this file for a
 *   helper you can call from services that take a bare :loan_id.
 */

const { AppError } = require("../Logics/AppError");
const pool = require("../Config/DbConfig");
const logger = require("../utils/Logger");

// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------

/** Roles permitted to operate across tenant boundaries. Keep this list tiny. */
const CROSS_TENANT_ROLES = ["DEV"];

/** Roles permitted to touch any branch inside their own tenant. */
const ALL_BRANCH_ROLES = ["ADMIN", "DEV"];

/** Param/field names that carry a tenant id, across the casings used here. */
const TENANT_KEYS = ["tenant_id", "tenantId", "tenantID", "TenantId"];

/** Param/field names that carry a branch id. */
const BRANCH_KEYS = ["branch_id", "branchId", "branchID", "BranchId"];

/**
 * Paths that must skip the guard entirely.
 * Everything here is either pre-auth or genuinely tenant-agnostic.
 */
const EXEMPT_PREFIXES = [
  "/v1/ssoAuth",
  "/v1/health",
  "/v1/tenant/getTenantByTenantNameAndTenantDomain",
  "/api-docs",
  "/hello",
];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const toInt = (v) => {
  if (v === undefined || v === null || v === "") return null;
  const n = Number(v);
  return Number.isInteger(n) && n > 0 ? n : null;
};

/**
 * Pull the first present value for a set of keys out of params/query/body.
 * Returns { value, source, key } or null when the request carries no such id.
 */
const extractId = (req, keys) => {
  for (const bag of ["params", "query", "body"]) {
    const container = req[bag];
    if (!container || typeof container !== "object") continue;
    for (const key of keys) {
      if (
        Object.prototype.hasOwnProperty.call(container, key) &&
        container[key] !== undefined &&
        container[key] !== null &&
        container[key] !== ""
      ) {
        return { value: container[key], source: bag, key };
      }
    }
  }
  return null;
};

/**
 * 🔧 FIX #9 — PARAMETER-POLLUTION BYPASS.
 *
 * extractId returns the FIRST occurrence (params → query → body). The old guard
 * validated only that one. But controllers read req.body, so a request with a
 * benign tenant_id in the query and a hostile one in the body passed the guard
 * on the query value while the controller acted on the body value.
 *
 * collectIds returns EVERY occurrence across all three bags. The guard rejects
 * the request unless they all agree, so there is no second value for a
 * controller to pick up.
 */
const collectIds = (req, keys) => {
  const found = [];
  for (const bag of ["params", "query", "body"]) {
    const container = req[bag];
    if (!container || typeof container !== "object") continue;
    for (const key of keys) {
      if (
        Object.prototype.hasOwnProperty.call(container, key) &&
        container[key] !== undefined &&
        container[key] !== null &&
        container[key] !== ""
      ) {
        found.push({ value: container[key], source: bag, key });
      }
    }
  }
  return found;
};

/**
 * Return a single { value, source, key } if the request carries this id, or
 * null if absent. Throws a marker object if two occurrences disagree, so the
 * caller can deny with a clear reason.
 */
const resolveSingleId = (req, keys) => {
  const all = collectIds(req, keys);
  if (all.length === 0) return null;
  const first = all[0];
  for (const other of all.slice(1)) {
    if (String(other.value) !== String(first.value)) {
      const err = new Error("conflicting_ids");
      err.conflict = { a: first, b: other };
      throw err;
    }
  }
  return first;
};

const isExempt = (req) =>
  EXEMPT_PREFIXES.some((p) => req.originalUrl.startsWith(p));

/**
 * Branch ids this user may touch.
 *
 * Preferred source is the session (populated at login — see SSOAuth.js).
 * Older sessions created before that change won't have it, so we fall back
 * to a DB lookup and then cache the result back onto the request.
 */
const getAllowedBranchIds = async (req) => {
  // 1. Session (fast path)
  const fromSession =
    req.session?.branch_ids ||
    (Array.isArray(req.session?.branches)
      ? req.session.branches.map((b) => b.branch_id)
      : null);

  if (Array.isArray(fromSession) && fromSession.length) {
    return fromSession.map(Number);
  }

  // 2. Already resolved earlier in this request
  if (Array.isArray(req._allowedBranchIds)) return req._allowedBranchIds;

  // 3. DB fallback for legacy sessions
  let conn;
  try {
    conn = await pool.getConnection();
    const rows = await conn.query(
      `SELECT ub.branch_id
         FROM user_branch ub
         JOIN branch b ON b.branch_id = ub.branch_id
        WHERE ub.user_id = ? AND b.tenant_id = ?`,
      [req.user_id, req.tenant_id],
    );
    const ids = (rows || []).map((r) => Number(r.branch_id));
    req._allowedBranchIds = ids;
    return ids;
  } catch (err) {
    logger.error("TenantGuard: branch lookup failed", {
      user_id: req.user_id,
      error: err.message,
    });
    // Fail closed — an empty list denies every branch-scoped request.
    req._allowedBranchIds = [];
    return [];
  } finally {
    if (conn) conn.release();
  }
};

/** Consistent, loud denial. Never leaks whether the target id exists. */
const deny = (req, reason, detail) => {
  logger.warn("🚫 TenantGuard denied request", {
    reason,
    ...detail,
    method: req.method,
    url: req.originalUrl,
    session_user: req.user_id,
    session_tenant: req.tenant_id,
    session_role: req.role,
    ip: req.ip,
  });
  return new AppError("Access denied for the requested scope", 403);
};

// ---------------------------------------------------------------------------
// Middleware
// ---------------------------------------------------------------------------

const tenantGuard = async (req, res, next) => {
  try {
    if (isExempt(req)) return next();

    // validateToken must have run first. If it hasn't, fail closed rather
    // than silently letting the request through.
    if (!req.role || !req.user_id) {
      return next(
        deny(req, "no_session_context", { note: "validateToken did not run" }),
      );
    }

    const sessionTenantId = toInt(req.tenant_id);
    const role = String(req.role).toUpperCase();
    const canCrossTenant = CROSS_TENANT_ROLES.includes(role);

    // ---------------------------------------------------------------------
    // 1. TENANT SCOPE
    // ---------------------------------------------------------------------
    let requestedTenant;
    try {
      requestedTenant = resolveSingleId(req, TENANT_KEYS);
    } catch (e) {
      return next(
        deny(req, "conflicting_tenant_id", {
          a: `${e.conflict.a.source}.${e.conflict.a.key}=${e.conflict.a.value}`,
          b: `${e.conflict.b.source}.${e.conflict.b.key}=${e.conflict.b.value}`,
        }),
      );
    }

    if (requestedTenant) {
      const requested = toInt(requestedTenant.value);

      if (requested === null) {
        return next(
          deny(req, "malformed_tenant_id", { raw: requestedTenant.value }),
        );
      }

      if (canCrossTenant) {
        // DEV is allowed, but we never let it pass unnoticed.
        if (requested !== sessionTenantId) {
          logger.info("🔓 Cross-tenant access by privileged role", {
            role,
            user_id: req.user_id,
            session_tenant: sessionTenantId,
            requested_tenant: requested,
            url: req.originalUrl,
          });
        }
      } else if (requested !== sessionTenantId) {
        return next(
          deny(req, "tenant_mismatch", {
            requested_tenant: requested,
            found_in: `${requestedTenant.source}.${requestedTenant.key}`,
          }),
        );
      }

      req.scopedTenantId = requested;
    } else {
      // No tenant in the request — pin it to the session so downstream code
      // has a trustworthy value to use.
      req.scopedTenantId = sessionTenantId;
    }

    // ---------------------------------------------------------------------
    // 2. BRANCH SCOPE
    // ---------------------------------------------------------------------
    let requestedBranch;
    try {
      requestedBranch = resolveSingleId(req, BRANCH_KEYS);
    } catch (e) {
      return next(
        deny(req, "conflicting_branch_id", {
          a: `${e.conflict.a.source}.${e.conflict.a.key}=${e.conflict.a.value}`,
          b: `${e.conflict.b.source}.${e.conflict.b.key}=${e.conflict.b.value}`,
        }),
      );
    }

    if (requestedBranch) {
      const requested = toInt(requestedBranch.value);

      if (requested === null) {
        return next(
          deny(req, "malformed_branch_id", { raw: requestedBranch.value }),
        );
      }

      // ADMIN/DEV: any branch, provided the tenant check above passed.
      if (!ALL_BRANCH_ROLES.includes(role)) {
        const allowed = await getAllowedBranchIds(req);

        if (!allowed.includes(requested)) {
          return next(
            deny(req, "branch_not_assigned", {
              requested_branch: requested,
              allowed_branches: allowed,
              found_in: `${requestedBranch.source}.${requestedBranch.key}`,
            }),
          );
        }
      }

      req.scopedBranchId = requested;
    } else {
      req.scopedBranchId = toInt(req.branch_id);
    }

    return next();
  } catch (err) {
    logger.error("TenantGuard crashed", {
      error: err.message,
      url: req.originalUrl,
    });
    // Fail closed.
    return next(new AppError("Access denied", 403));
  }
};

// ---------------------------------------------------------------------------
// Path-parameter guard
// ---------------------------------------------------------------------------
/**
 * tenantGuard runs BEFORE the router, when req.params is still empty, so a
 * tenant_id or branch_id in the URL PATH (/getAllPaymentByTenantId/2) was
 * never compared with the session. A user of tenant 1 could read tenant 2.
 *
 * guardRouterParams(router) registers router.param() hooks, which Express
 * runs once the route has matched and the path ids are known. index.js calls
 * it for every router mounted through withAuthAndCache.
 */
const tenantParamCheck = (req, res, next, value) => {
  try {
    const role = String(req.role || "").toUpperCase();
    const requested = toInt(value);
    if (requested === null) return next(deny(req, "malformed_tenant_id", { raw: value, found_in: "params.tenant_id" }));
    if (!CROSS_TENANT_ROLES.includes(role) && requested !== toInt(req.tenant_id)) {
      return next(deny(req, "tenant_mismatch", { requested_tenant: requested, found_in: "params.tenant_id" }));
    }
    req.scopedTenantId = requested;
    return next();
  } catch (err) {
    return next(new AppError("Access denied", 403));
  }
};

const branchParamCheck = async (req, res, next, value) => {
  try {
    const role = String(req.role || "").toUpperCase();
    const requested = toInt(value);
    if (requested === null) return next(deny(req, "malformed_branch_id", { raw: value, found_in: "params.branch_id" }));
    if (!ALL_BRANCH_ROLES.includes(role)) {
      const allowed = await getAllowedBranchIds(req);
      if (!allowed.includes(requested)) {
        return next(deny(req, "branch_not_assigned", { requested_branch: requested, allowed_branches: allowed, found_in: "params.branch_id" }));
      }
    }
    req.scopedBranchId = requested;
    return next();
  } catch (err) {
    return next(new AppError("Access denied", 403));
  }
};

const guardRouterParams = (router) => {
  if (router && typeof router.param === "function" && !router.__tenantParamsGuarded) {
    router.param("tenant_id", tenantParamCheck);
    router.param("branch_id", branchParamCheck);
    router.__tenantParamsGuarded = true;
  }
  return router;
};

// ---------------------------------------------------------------------------
// Object-level ownership helper
// ---------------------------------------------------------------------------

/**
 * For routes that take a bare id (/getLoan/:loan_id, /deletePayment/:payment_id)
 * the guard above cannot help — there is no tenant_id in the URL to compare.
 *
 * Call this from the service/controller before acting on the record.
 *
 *   await assertOwnership(req, "loan", "loan_id", loan_id);
 *
 * Supported tables are whitelisted so this can never be turned into an
 * arbitrary-table lookup by user input.
 */
const OWNABLE = {
  loan: { table: "loan", pk: "loan_id" },
  payment: { table: "payment", pk: "payment_id" },
  customer: { table: "customer", pk: "customer_id" },
  gold: { table: "gold", pk: "gold_id" },
  document: { table: "document", pk: "document_id" },
  renewal: { table: "renewal", pk: "renewal_id" },
  branch: { table: "branch", pk: "branch_id" },
  user: { table: "user", pk: "user_id" },
};

const assertOwnership = async (req, entity, _pkName, id) => {
  const spec = OWNABLE[entity];
  if (!spec) throw new AppError("Unknown entity for ownership check", 500);

  const recordId = toInt(id);
  if (recordId === null) throw new AppError("Invalid record id", 400);

  const role = String(req.role || "").toUpperCase();
  if (CROSS_TENANT_ROLES.includes(role)) return true;

  let conn;
  try {
    conn = await pool.getConnection();

    // `user` and `branch` have no branch_id column worth checking.
    const hasBranch = !["user", "branch"].includes(entity);

    const rows = await conn.query(
      `SELECT tenant_id${hasBranch ? ", branch_id" : ""}
         FROM \`${spec.table}\`
        WHERE \`${spec.pk}\` = ?
        LIMIT 1`,
      [recordId],
    );

    const row = rows?.[0];

    // Return 404-shaped errors for records outside the tenant so we don't
    // confirm the existence of another company's data.
    if (!row) throw new AppError("Record not found", 404);

    if (Number(row.tenant_id) !== Number(req.tenant_id)) {
      logger.warn("🚫 Ownership check failed (cross-tenant record access)", {
        entity,
        record_id: recordId,
        record_tenant: row.tenant_id,
        session_tenant: req.tenant_id,
        user_id: req.user_id,
        url: req.originalUrl,
      });
      throw new AppError("Record not found", 404);
    }

    if (hasBranch && !ALL_BRANCH_ROLES.includes(role)) {
      const allowed = await getAllowedBranchIds(req);
      if (!allowed.includes(Number(row.branch_id))) {
        logger.warn("🚫 Ownership check failed (branch not assigned)", {
          entity,
          record_id: recordId,
          record_branch: row.branch_id,
          allowed_branches: allowed,
          user_id: req.user_id,
        });
        throw new AppError("Record not found", 404);
      }
    }

    return true;
  } finally {
    if (conn) conn.release();
  }
};

module.exports = {
  guardRouterParams,
  tenantGuard,
  assertOwnership,
  getAllowedBranchIds,
  CROSS_TENANT_ROLES,
  ALL_BRANCH_ROLES,
};

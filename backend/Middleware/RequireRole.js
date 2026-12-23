/**
 * ============================================================================
 * REQUIRE ROLE  —  Server-side authorization
 * ============================================================================
 *
 * THE PROBLEM THIS SOLVES
 *   Out of ~150 endpoints, only 6 used adminCheck and 1 used managerCheck.
 *   Loan approval, loan deletion, payment deletion, user creation, branch
 *   deletion and tenant updates were all reachable by any authenticated user.
 *
 *   The frontend RoleAccess map in MenuBar.jsx only hides menu items. Hiding
 *   a button is not authorization — the API behind it was wide open.
 *
 * WHY NOT JUST FIX AdminCheck.js?
 *   The old adminCheck read roles from `req.tokenData.resource_access[client]`
 *   using an "x-client-id" REQUEST HEADER to pick the key. A caller controls
 *   their own headers, so that lookup was attacker-influenced. This module
 *   reads the role that validateToken already resolved and verified against
 *   the database (req.role) and never trusts a header.
 *
 * USAGE
 *   Per-route:
 *     router.delete("/deleteLoan/:loan_id", requireRole("MANAGER"), deleteLoan);
 *
 *   Centrally (preferred — see enforceRoutePolicy below), mounted once in
 *   index.js so the whole policy is auditable on one screen.
 */

const { AppError } = require("../Logics/AppError");
const logger = require("../utils/Logger");

// ---------------------------------------------------------------------------
// Role hierarchy
// ---------------------------------------------------------------------------

/**
 * Higher number = more privilege. requireRole("MANAGER") admits MANAGER,
 * ADMIN and DEV, but not OPERATOR.
 *
 * APPRAISER and STAFF sit at the same rank as OPERATOR: they can do day-to-day
 * data entry but nothing that moves money or changes configuration.
 */
const ROLE_RANK = {
  STAFF: 10,
  APPRAISER: 10,
  OPERATOR: 20,
  MANAGER: 30,
  ADMIN: 40,
  DEV: 50,
};

const rankOf = (role) => ROLE_RANK[String(role || "").toUpperCase()] ?? 0;

// ---------------------------------------------------------------------------
// Guard factory
// ---------------------------------------------------------------------------

/**
 * @param {string} minimumRole  e.g. "MANAGER"
 * @param {Object} [opts]
 * @param {string[]} [opts.only]  Exact allow-list, ignores the hierarchy.
 *                                Use when DEV should NOT be able to do
 *                                something (DEV administers companies, it is
 *                                not a super-user for branch operations).
 */
const requireRole = (minimumRole, opts = {}) => {
  const required = rankOf(minimumRole);
  const only = Array.isArray(opts.only)
    ? opts.only.map((r) => r.toUpperCase())
    : null;

  return (req, res, next) => {
    const role = String(req.role || "").toUpperCase();

    if (!role) {
      logger.warn("🚫 requireRole: no role on request", {
        url: req.originalUrl,
        user_id: req.user_id,
      });
      return next(new AppError("Not authenticated", 401));
    }

    // Inactive / locked accounts never pass, whatever their role says.
    if (req.userStatus && req.userStatus !== "A") {
      logger.warn("🚫 requireRole: inactive account", {
        role,
        user_id: req.user_id,
        status: req.userStatus,
      });
      return next(new AppError("Account is not active", 403));
    }

    const permitted = only ? only.includes(role) : rankOf(role) >= required;

    if (!permitted) {
      logger.warn("🚫 Authorization denied", {
        user_id: req.user_id,
        username: req.username,
        role,
        required: only ? `one of ${only.join(",")}` : minimumRole,
        method: req.method,
        url: req.originalUrl,
        ip: req.ip,
      });
      return next(
        new AppError(
          `Access denied. This action requires ${only ? only.join(" or ") : minimumRole} privileges.`,
          403,
        ),
      );
    }

    return next();
  };
};

// ---------------------------------------------------------------------------
// Central route policy
// ---------------------------------------------------------------------------

/**
 * One table, one screen, fully auditable.
 *
 * Matching is: first rule whose `method` matches and whose `pattern` matches
 * the start of the path wins. Patterns are plain string prefixes (after the
 * /v1 mount) — deliberately not regex, so nobody can misread them.
 *
 * ANYTHING NOT LISTED FALLS THROUGH TO THE DEFAULTS AT THE BOTTOM:
 *   GET    -> OPERATOR   (any real staff member may read within their scope)
 *   WRITE  -> OPERATOR   (day-to-day data entry)
 * ...and the sensitive operations are explicitly raised above that.
 */
const ROUTE_POLICY = [
  // ── Platform administration (DEV only) ───────────────────────────────────
  { method: "POST", path: "/tenant/addTenant", role: "DEV", only: ["DEV"] },
  { method: "DELETE", path: "/tenant/deleteTenant", role: "DEV", only: ["DEV"] },
  // NOTE: the /ssoAuth/create-dev rule was removed along with the endpoint
  // itself (review item #1). There is no account-creation route to gate.
  { method: "GET", path: "/logs/download", role: "ADMIN" },

  // ── Tenant configuration (ADMIN) ─────────────────────────────────────────
  { method: "PUT", path: "/tenant/updateTenant", role: "ADMIN" },
  { method: "PUT", path: "/tenant/updatetenant", role: "ADMIN" },
  { method: "PUT", path: "/tenant/updateTenantCustomize", role: "ADMIN" },

  // ── Branch management (ADMIN) ────────────────────────────────────────────
  { method: "POST", path: "/branch/addBranch", role: "ADMIN" },
  { method: "PUT", path: "/branch/updateBranch", role: "ADMIN" },
  { method: "DELETE", path: "/branch/deleteBranch", role: "ADMIN" },
  { method: "GET", path: "/branch/getAllBranch", role: "ADMIN" },

  // ── Master setup (ADMIN) ─────────────────────────────────────────────────
  { method: "POST", path: "/statusType", role: "ADMIN" },
  { method: "PUT", path: "/statusType", role: "ADMIN" },
  { method: "DELETE", path: "/statusType", role: "ADMIN" },
  { method: "POST", path: "/statusTypeSub", role: "ADMIN" },
  { method: "PUT", path: "/statusTypeSub", role: "ADMIN" },
  { method: "DELETE", path: "/statusTypeSub", role: "ADMIN" },

  // ── User management (MANAGER and up) ─────────────────────────────────────
  { method: "POST", path: "/user/addUser", role: "MANAGER" },
  { method: "PUT", path: "/user/updateUser", role: "MANAGER" },
  { method: "DELETE", path: "/user/deleteUser", role: "MANAGER" },
  { method: "GET", path: "/user/getAllUsers", role: "ADMIN" },

  // ── Loan approval — the money gate (MANAGER and up) ──────────────────────
  {
    method: "PUT",
    path: "/loan/updateLoanStatusAndLoanDateByLoanId",
    role: "MANAGER",
  },
  { method: "DELETE", path: "/loan/deleteLoan", role: "MANAGER" },
  { method: "GET", path: "/loan/getAllLoan", role: "ADMIN" },
  {
    method: "DELETE",
    path: "/loan/deleteLoanGoldByLoanIdAndGoldId",
    role: "MANAGER",
  },

  // ── Manual interest runs — rewrites balances (ADMIN) ─────────────────────
  { method: "PUT", path: "/loan/runDailyInterestUpdate", role: "ADMIN" },

  // ── v2 REST loan surface (mounted at /v1/loans, plural) ──────────────────
  //
  // 🔧 FIX #8 — ROUTE_POLICY keyed everything on singular "/loan/…", matched
  // by startsWith. But index.js also mounts the v2 router at "/v1/loans"
  // (plural) and the customer router at "/v1/customers". Because
  // "/loans/…".startsWith("/loan/") is FALSE, every v2 loan route and every
  // plural-customer route fell through to the OPERATOR default — so the
  // MANAGER gate on approval/deletion and the ADMIN gate on getAllCustomer did
  // NOT apply there. The matcher below now normalises the plural mounts to
  // singular before matching (see enforceRoutePolicy), and these explicit
  // rules cover the v2 REST verbs, whose paths differ from the legacy ones:
  //   PATCH /loans/:id/status   → approval gate (MANAGER)
  //   DELETE /loans/:id         → deletion gate (MANAGER)
  { method: "PATCH", path: "/loan/", role: "MANAGER", suffix: "/status" },
  { method: "DELETE", path: "/loan/", role: "MANAGER" },
  { method: "GET", path: "/loan/register", role: "OPERATOR" },

  // ── Payments: reversal and deletion are MANAGER-only ─────────────────────
  { method: "DELETE", path: "/payment/deletePayment", role: "MANAGER" },
  { method: "PUT", path: "/payment/updatePayment", role: "MANAGER" },

  // ── Renewals ─────────────────────────────────────────────────────────────
  { method: "DELETE", path: "/renewal/deleteRenewal", role: "MANAGER" },
  { method: "PUT", path: "/renewal/updateRenewal", role: "MANAGER" },

  // ── Accounting: ledger/group/voucher structure is ADMIN ───────────────────
  { method: "POST", path: "/group", role: "ADMIN" },
  { method: "PUT", path: "/group", role: "ADMIN" },
  { method: "DELETE", path: "/group", role: "ADMIN" },
  { method: "POST", path: "/ledger", role: "ADMIN" },
  { method: "PUT", path: "/ledger", role: "ADMIN" },
  { method: "DELETE", path: "/ledger", role: "ADMIN" },
  { method: "DELETE", path: "/voucherentry", role: "MANAGER" },
  { method: "PUT", path: "/voucherentry", role: "MANAGER" },

  // ── Customer / gold deletion (MANAGER) ───────────────────────────────────
  { method: "DELETE", path: "/customer/deleteCustomer", role: "MANAGER" },
  { method: "GET", path: "/customer/getAllCustomer", role: "ADMIN" },
  { method: "DELETE", path: "/gold/deleteGold", role: "MANAGER" },
  { method: "GET", path: "/gold/getAllGold", role: "ADMIN" },
  { method: "DELETE", path: "/document/deleteDocument", role: "MANAGER" },

  // ── Audit trail is read-only and privileged ──────────────────────────────
  { method: "GET", path: "/audit", role: "MANAGER" },
  { method: "GET", path: "/loginhistory", role: "MANAGER" },
  { method: "GET", path: "/useractivity", role: "MANAGER" },

  // ── Dashboard (MANAGER and up — matches the frontend menu) ───────────────
  { method: "GET", path: "/dashboard", role: "MANAGER" },

  // ── Bank pledge module (maker-checker; suffix rules must stay first) ─────
  // Checker != maker is also enforced in Service/bank/BankService.js.
  { method: "POST", path: "/bank/pledges/", role: "ADMIN", suffix: "/approve" },
  { method: "POST", path: "/bank/pledges/", role: "MANAGER", suffix: "/repledge" },
  { method: "POST", path: "/bank/pledges/", role: "ADMIN", suffix: "/interest" },
  { method: "POST", path: "/bank/pledges/", role: "ADMIN", suffix: "/charge" },
  { method: "POST", path: "/bank/pledges/", role: "ADMIN", suffix: "/payment" },
  { method: "POST", path: "/bank/pledges/", role: "ADMIN", suffix: "/reverse" },
  { method: "POST", path: "/bank/pledges/", role: "ADMIN", suffix: "/close" },
  { method: "POST", path: "/bank/redemptions/", role: "ADMIN", suffix: "/pay-bank" },
  { method: "POST", path: "/bank/redemptions/", role: "MANAGER", suffix: "/bank-release" },
  { method: "POST", path: "/bank/redemptions/", role: "MANAGER", suffix: "/release" },
  { method: "POST", path: "/bank/redemptions/", role: "MANAGER", suffix: "/cancel" },
  { method: "POST", path: "/bank/pledges/", role: "MANAGER", suffix: "/cancel" },
  { method: "POST", path: "/bank/pledges", role: "MANAGER" },
  { method: "POST", path: "/bank/pockets/", role: "MANAGER", suffix: "/verify" },
  { method: "POST", path: "/bank/movements/", role: "MANAGER", suffix: "/verify" },
  { method: "POST", path: "/bank/banks", role: "ADMIN" },
  { method: "PUT", path: "/bank/banks", role: "ADMIN" },
];

/** Default floor when no explicit rule matches. */
const DEFAULT_ROLE = "OPERATOR";

/**
 * Mount once, after validateToken and tenantGuard:
 *
 *   server.use("/v1", enforceRoutePolicy());
 */
const enforceRoutePolicy = () => {
  // Pre-compile the guards so we're not allocating per request.
  const compiled = ROUTE_POLICY.map((rule) => ({
    method: rule.method.toUpperCase(),
    path: rule.path,
    suffix: rule.suffix || null,
    guard: requireRole(rule.role, rule.only ? { only: rule.only } : {}),
  }));

  const defaultGuard = requireRole(DEFAULT_ROLE);

  return (req, res, next) => {
    const fullPath = (req.baseUrl || "") + (req.path || "");
    let scopedPath = fullPath.replace(/^\/v1/, "") || "/";

    // 🔧 FIX #8 — normalise the plural REST mounts to their singular policy
    // keys so /loans/… and /customers/… are gated by the same rules as
    // /loan/… and /customer/…. Without this, the plural mounts bypassed every
    // rule and fell through to the OPERATOR default.
    scopedPath = scopedPath
      .replace(/^\/loans(\/|$)/, "/loan$1")
      .replace(/^\/customers(\/|$)/, "/customer$1");

    const method = req.method.toUpperCase();
    if (method === "OPTIONS") return next();

    const rule = compiled.find((r) => {
      if (r.method !== method) return false;
      if (!scopedPath.startsWith(r.path)) return false;
      // A suffix rule (e.g. /loan/ + …/status) must also match the tail, so a
      // plain DELETE /loan/:id does not accidentally satisfy the status rule.
      if (r.suffix && !scopedPath.endsWith(r.suffix)) return false;
      return true;
    });

    return (rule ? rule.guard : defaultGuard)(req, res, next);
  };
};

module.exports = {
  requireRole,
  enforceRoutePolicy,
  ROUTE_POLICY,
  ROLE_RANK,
  rankOf,
};

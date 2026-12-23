/**
 * ============================================================================
 * SECURITY GUARD TESTS
 * ============================================================================
 *
 * Exercises the authorization decision logic without needing a database,
 * Redis, or a running server. Pure decision-table testing.
 *
 *   node Middleware/SecurityGuards.test.js
 *
 * These are the regression tests for the vulnerabilities fixed in items 1-4.
 * If someone later "simplifies" TenantGuard or edits ROUTE_POLICY, this is
 * what tells you the cross-tenant hole came back.
 *
 * Add a case here whenever you add a rule to ROUTE_POLICY.
 */

const Module = require("module");

// ---------------------------------------------------------------------------
// Stub the heavy dependencies so this runs anywhere, instantly.
// ---------------------------------------------------------------------------
const stubs = {
  "../Logics/AppError": {
    AppError: class AppError extends Error {
      constructor(message, statusCode) {
        super(message);
        this.statusCode = statusCode;
      }
    },
  },
  "../Config/DbConfig": {
    getConnection: async () => ({ query: async () => [], release() {} }),
  },
  // Match any relative path ending in Logger — the module has moved once
  // already (logs/ -> utils/) and hard-coding the path broke every stub.
  "__LOGGER__": { info() {}, warn() {}, error() {}, debug() {} },
  "../Config/redis": { redisClient: {} },
};

const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (/(^|\/)Logger$/.test(request)) return stubs["__LOGGER__"] || stubs["../utils/Logger"];
  if (stubs[request]) return stubs[request];
  return originalLoad.apply(this, arguments);
};

const { tenantGuard } = require("./TenantGuard");
const { requireRole, enforceRoutePolicy } = require("./RequireRole");

// ---------------------------------------------------------------------------
// Tiny harness
// ---------------------------------------------------------------------------
let passed = 0;
let failed = 0;

const check = (name, condition) => {
  if (condition) {
    passed++;
    console.log("  \x1b[32m✓\x1b[0m", name);
  } else {
    failed++;
    console.log("  \x1b[31m✗\x1b[0m", name);
  }
};

const section = (title) => console.log(`\n\x1b[1m── ${title} ──\x1b[0m`);

/** Build a fake request. Defaults represent a MANAGER in tenant 3, branches 1&2. */
const mkReq = (overrides = {}) => ({
  params: {},
  query: {},
  body: {},
  headers: {},
  method: "GET",
  originalUrl: "/v1/loan/x",
  path: "/loan/x",
  ip: "203.0.113.10",
  session: { branch_ids: [1, 2] },
  ...overrides,
});

/** Run a middleware and resolve with the error it passed to next(), or null. */
const run = (middleware, req) =>
  new Promise((resolve) => {
    const res = {
      setHeader() {},
      status() {
        return this;
      },
      json() {
        return this;
      },
    };
    middleware(req, res, (err) => resolve(err || null));
  });

const denied = async (mw, req) => (await run(mw, req))?.statusCode === 403;
const allowed = async (mw, req) => (await run(mw, req)) === null;

// ---------------------------------------------------------------------------
(async () => {
  section("TenantGuard — tenant scoping");

  check(
    "request for own tenant is allowed",
    await allowed(
      tenantGuard,
      mkReq({
        role: "MANAGER",
        user_id: 5,
        tenant_id: 3,
        params: { tenant_id: "3" },
      }),
    ),
  );

  check(
    "CROSS-TENANT ACCESS IS BLOCKED  ← the core vulnerability",
    await denied(
      tenantGuard,
      mkReq({
        role: "MANAGER",
        user_id: 5,
        tenant_id: 3,
        params: { tenant_id: "9" },
      }),
    ),
  );

  check(
    "blocked when smuggled in the body",
    await denied(
      tenantGuard,
      mkReq({
        role: "ADMIN",
        user_id: 5,
        tenant_id: 3,
        method: "POST",
        body: { tenant_id: 9 },
      }),
    ),
  );

  check(
    "blocked when smuggled in the query string",
    await denied(
      tenantGuard,
      mkReq({
        role: "OPERATOR",
        user_id: 5,
        tenant_id: 3,
        query: { tenantId: "9" },
      }),
    ),
  );

  check(
    "blocked in camelCase (tenantId) as well as snake_case",
    await denied(
      tenantGuard,
      mkReq({
        role: "OPERATOR",
        user_id: 5,
        tenant_id: 3,
        params: { tenantId: "9" },
      }),
    ),
  );

  check(
    "DEV is permitted to cross tenants (platform administration)",
    await allowed(
      tenantGuard,
      mkReq({
        role: "DEV",
        user_id: 1,
        tenant_id: 3,
        params: { tenant_id: "9" },
      }),
    ),
  );

  section("TenantGuard — branch scoping");

  check(
    "MANAGER blocked from a branch they are not assigned to",
    await denied(
      tenantGuard,
      mkReq({
        role: "MANAGER",
        user_id: 5,
        tenant_id: 3,
        params: { tenant_id: "3", branch_id: "7" },
      }),
    ),
  );

  check(
    "MANAGER allowed into an assigned branch",
    await allowed(
      tenantGuard,
      mkReq({
        role: "MANAGER",
        user_id: 5,
        tenant_id: 3,
        params: { tenant_id: "3", branch_id: "2" },
      }),
    ),
  );

  check(
    "ADMIN may use any branch within their own tenant",
    await allowed(
      tenantGuard,
      mkReq({
        role: "ADMIN",
        user_id: 5,
        tenant_id: 3,
        params: { tenant_id: "3", branch_id: "7" },
      }),
    ),
  );

  section("TenantGuard — fails closed");

  check(
    "non-numeric tenant id is rejected",
    await denied(
      tenantGuard,
      mkReq({
        role: "ADMIN",
        user_id: 5,
        tenant_id: 3,
        params: { tenant_id: "3 OR 1=1" },
      }),
    ),
  );

  check(
    "negative tenant id is rejected",
    await denied(
      tenantGuard,
      mkReq({
        role: "ADMIN",
        user_id: 5,
        tenant_id: 3,
        params: { tenant_id: "-1" },
      }),
    ),
  );

  check(
    "denies when validateToken has not populated the request",
    await denied(tenantGuard, mkReq({ params: { tenant_id: "3" } })),
  );

  section("RequireRole — hierarchy");

  check(
    "OPERATOR is rejected by a MANAGER gate",
    await denied(requireRole("MANAGER"), mkReq({ role: "OPERATOR", userStatus: "A" })),
  );

  check(
    "MANAGER passes a MANAGER gate",
    await allowed(requireRole("MANAGER"), mkReq({ role: "MANAGER", userStatus: "A" })),
  );

  check(
    "ADMIN inherits a MANAGER gate",
    await allowed(requireRole("MANAGER"), mkReq({ role: "ADMIN", userStatus: "A" })),
  );

  check(
    "STAFF is rejected by an OPERATOR gate",
    await denied(requireRole("OPERATOR"), mkReq({ role: "STAFF", userStatus: "A" })),
  );

  check(
    "an inactive account is rejected even with the ADMIN role",
    await denied(requireRole("OPERATOR"), mkReq({ role: "ADMIN", userStatus: "IA" })),
  );

  check(
    "only:[DEV] excludes ADMIN (DEV is not a super-user)",
    await denied(
      requireRole("DEV", { only: ["DEV"] }),
      mkReq({ role: "ADMIN", userStatus: "A" }),
    ),
  );

  check(
    "an unknown role is rejected",
    await denied(requireRole("OPERATOR"), mkReq({ role: "WIZARD", userStatus: "A" })),
  );

  section("Route policy — privileged operations");

  const policy = enforceRoutePolicy();
  const hit = (method, path, role) =>
    run(
      policy,
      mkReq({
        method,
        path,
        role,
        userStatus: "A",
        originalUrl: "/v1" + path,
      }),
    );
  const policyDenies = async (m, p, r) => (await hit(m, p, r))?.statusCode === 403;
  const policyAllows = async (m, p, r) => (await hit(m, p, r)) === null;

  check(
    "OPERATOR cannot approve a loan",
    await policyDenies("PUT", "/loan/updateLoanStatusAndLoanDateByLoanId/12", "OPERATOR"),
  );
  check(
    "MANAGER can approve a loan",
    await policyAllows("PUT", "/loan/updateLoanStatusAndLoanDateByLoanId/12", "MANAGER"),
  );
  check(
    "OPERATOR cannot delete a payment",
    await policyDenies("DELETE", "/payment/deletePayment/4", "OPERATOR"),
  );
  check(
    "OPERATOR cannot edit a payment",
    await policyDenies("PUT", "/payment/updatePayment/4", "OPERATOR"),
  );
  check(
    "OPERATOR cannot delete a loan",
    await policyDenies("DELETE", "/loan/deleteLoan/9", "OPERATOR"),
  );
  check(
    "OPERATOR cannot create a user",
    await policyDenies("POST", "/user/addUser", "OPERATOR"),
  );
  check(
    "MANAGER cannot create a branch (ADMIN only)",
    await policyDenies("POST", "/branch/addBranch", "MANAGER"),
  );
  check(
    "ADMIN can create a branch",
    await policyAllows("POST", "/branch/addBranch", "ADMIN"),
  );
  check(
    "ADMIN cannot create a tenant (DEV only)",
    await policyDenies("POST", "/tenant/addTenant", "ADMIN"),
  );
  check(
    "MANAGER cannot trigger a manual interest run (ADMIN only)",
    await policyDenies("PUT", "/loan/runDailyInterestUpdateBySpecified", "MANAGER"),
  );
  check(
    "OPERATOR cannot read the audit trail",
    await policyDenies("GET", "/audit/logs", "OPERATOR"),
  );
  check(
    "OPERATOR cannot edit master setup",
    await policyDenies("POST", "/statusTypeSub/addStatusTypeSub/gold_type/3", "OPERATOR"),
  );

  section("Route policy — day-to-day work must still flow");

  check(
    "OPERATOR CAN record a payment",
    await policyAllows("POST", "/payment/addPayment", "OPERATOR"),
  );
  check(
    "OPERATOR CAN create a gold loan",
    await policyAllows("POST", "/loan/addgoldloandocument", "OPERATOR"),
  );
  check(
    "OPERATOR CAN create a customer",
    await policyAllows("POST", "/customer/addCustomer", "OPERATOR"),
  );
  check(
    "OPERATOR CAN read a customer",
    await policyAllows("GET", "/customer/getCustomer/3", "OPERATOR"),
  );
  check(
    "OPERATOR CAN create a renewal",
    await policyAllows("POST", "/renewal/addRenewal", "OPERATOR"),
  );
  check(
    "an unmatched route falls back to the OPERATOR floor",
    await policyAllows("GET", "/gold/getGold/3", "OPERATOR"),
  );

  // -------------------------------------------------------------------------
  console.log(
    `\n${failed === 0 ? "\x1b[32m" : "\x1b[31m"}${passed} passed, ${failed} failed\x1b[0m\n`,
  );
  process.exit(failed === 0 ? 0 : 1);
})();

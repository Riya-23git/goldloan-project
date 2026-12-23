/**
 * ============================================================================
 * CONTEXT & AUDIT  —  what a logged-in user is allowed to see
 * ============================================================================
 *
 * FIX #6 — the DEV bypass is gone.
 *
 *   The old ContextService.build() had a branch that, for role === "DEV" with
 *   ALLOW_DEV_BYPASS=true, returned a context with `tenant_id: null` and
 *   `branches: null` — skipping the tenant load and the branch assignment
 *   check entirely. TenantGuard then saw a null session tenant and, because
 *   DEV is in CROSS_TENANT_ROLES, waved every cross-tenant request through.
 *
 *   That flag was set to `true` in .env.development AND .env.server, and
 *   .env.server also set NODE_ENV=development — so `isProduction` was false
 *   and the bypass was live on a deployed box.
 *
 *   A DEV account is now built exactly like any other account: it must belong
 *   to a tenant and must have branch assignments. Cross-tenant administration
 *   is a deliberate, logged act in TenantGuard, not an absence of context.
 */

const pool = require("../Config/DbConfig");
const logger = require("../utils/Logger");
const { getTenant } = require("../Service/TenantService");
const { createDebugLogger } = require("../utils/Debugger");
const {
  getBranchByTenantIdAndUserId,
  getAllBranchByTenantId,
  getIp,
} = require("./AuthQueries");

const debug = createDebugLogger("Auth", "DEBUG_AUTH");

// ---------------------------------------------------------------------------
// Context
// ---------------------------------------------------------------------------

const ContextService = {
  /**
   * Build the session context for an authenticated database user.
   *
   * @param {Object} dbUser  a row from `user`
   * @param {Object} conn    an open connection
   */
  build: async (dbUser, conn) => {
    const role = String(dbUser.role || "").toUpperCase();

    if (!dbUser.tenant_id) {
      // Previously only reachable via the DEV bypass, which invented a null
      // tenant. A user with no tenant is a data error, not a super-user.
      throw new Error("User is not assigned to a tenant");
    }

    const tenant = await getTenant(dbUser.tenant_id);
    if (!tenant) throw new Error("Tenant not found");

    // ADMIN sees every branch in its own tenant; everyone else is limited to
    // their user_branch assignments.
    const branches =
      role === "ADMIN"
        ? await getAllBranchByTenantId(dbUser.tenant_id, conn)
        : await getBranchByTenantIdAndUserId(
            dbUser.tenant_id,
            dbUser.user_id,
            conn,
          );

    if (!branches || branches.length === 0) {
      throw new Error("No branches assigned");
    }

    const branchData = branches.map((b) => ({
      branch_id: Number(b.branch_id),
      branch_name: b.branch_name,
      branch_code: b.branch_code,
    }));

    // head_branch may point at a branch this user cannot access; fall back to
    // the first branch they actually hold.
    const headBranch = Number(tenant.head_branch);
    const defaultBranchId = branchData.some((b) => b.branch_id === headBranch)
      ? headBranch
      : branchData[0].branch_id;

    return {
      user_id: Number(dbUser.user_id),
      username: dbUser.username,
      auth_subject_id: dbUser.auth_subject_id,
      role,

      tenant_id: Number(tenant.tenant_id),
      tenant_name: tenant.tenant_name,
      tenant_domain: tenant.tenant_domain,
      tenant_code: tenant.tenant_code,
      tenant_app_logo: tenant.tenant_app_logo,
      tenant_app_name: tenant.tenant_app_name,
      tenant_app_themes: tenant.tenant_app_themes,
      tenant_app_font: tenant.tenant_app_font,
      payment_type: tenant.payment_type,

      branches: branchData,
      default_branch_id: defaultBranchId,
      head_branch_id: headBranch || defaultBranchId,
      default_branch_name: branchData[0].branch_name,
      default_branch_code: branchData[0].branch_code,

      displayName:
        [dbUser.first_name, dbUser.last_name].filter(Boolean).join(" ").trim() ||
        dbUser.username,
    };
  },
};

// ---------------------------------------------------------------------------
// Audit
// ---------------------------------------------------------------------------

const AuditService = {
  logLogin: async (userContext, req, geo, ua, dbUser, networkDetails) => {
    const ip = getIp(req);
    const session_id = userContext.session_id;

    const suspicious =
      (dbUser?.failed_attempt_count || 0) >= 5 ||
      (networkDetails?.country && networkDetails.country !== "India")
        ? "Yes"
        : "No";

    let conn;
    try {
      conn = await pool.getConnection();

      const num = (v) => (typeof v === "bigint" ? Number(v) : v);
      const safe = (v) => (v === undefined ? null : v);

      await conn.query(
        `INSERT INTO login_history
           (tenant_id, branch_id, user_id, session_id, login_time,
            ip_address, device_info, browser_info)
         VALUES (?, ?, ?, ?, NOW(), ?, ?, ?)`,
        [
          dbUser?.tenant_id ? Number(dbUser.tenant_id) : null,
          Number(userContext.default_branch_id),
          Number(userContext.user_id),
          session_id,
          networkDetails?.ip_address || null,
          ua?.device || "Unknown",
          ua?.browser || "Unknown",
        ].map(num),
      );

      await conn.query(
        `INSERT INTO user_activity
           (user_id, session_id, login_status, session_source, ip_address,
            country, state, city, isp_provider, network_type, browser, device,
            failed_attempt_count, two_factor_used, password_changed_recently,
            suspicious_flag, api_calls_count, login_time, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())`,
        [
          Number(userContext.user_id),
          session_id,
          "success",
          req.headers["x-session-source"] || "web",
          ip,
          safe(geo.country),
          safe(geo.state),
          safe(geo.city),
          safe(geo.isp),
          safe(req.body?.network_type) || "Unknown",
          safe(ua.browser),
          safe(ua.device),
          Number(dbUser?.failed_attempt_count || 0),
          "No",
          0,
          suspicious,
          0,
        ].map(num),
      );

      debug.log("AuditService", "login recorded", {
        userId: userContext.user_id,
      });
    } catch (err) {
      // Never let auditing break a legitimate login.
      logger.error("Failed to write login audit", { error: err.message });
    } finally {
      if (conn) conn.release();
    }
  },

  logLogout: async (session_id, reason) => {
    if (!session_id) return;
    let conn;
    try {
      const { RedisService } = require("./SessionService");
      conn = await pool.getConnection();
      const count = await RedisService.get(`api_count:${session_id}`);

      await conn.query(
        `UPDATE login_history SET logout_time = NOW() WHERE session_id = ?`,
        [session_id],
      );
      await conn.query(
        `UPDATE user_activity
            SET logout_time = NOW(), logout_reason = ?, api_calls_count = ?,
                last_activity_time = NOW(),
                duration = TIMESTAMPDIFF(SECOND, login_time, NOW())
          WHERE session_id = ?`,
        [reason || "manual", Number(count) || 0, session_id],
      );
    } catch (err) {
      logger.error("Failed to write logout audit", { error: err.message });
    } finally {
      if (conn) conn.release();
    }
  },
};

module.exports = { ContextService, AuditService };

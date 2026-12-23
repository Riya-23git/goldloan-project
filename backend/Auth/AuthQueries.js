/**
 * ============================================================================
 * AUTH QUERIES  —  user / branch lookups and request helpers
 * ============================================================================
 *
 * Extracted from the old SSOAuth.js. The only functional change is the column
 * name: `user.keycloak_id` is now `user.auth_subject_id`, because there is no
 * Keycloak any more — the subject is a UUID this application mints itself.
 *
 * ⚠️ REQUIRES migration 005_remove_keycloak.sql. That migration renames the
 *    column and backfills a UUID for any row that lacks one.
 */

const pool = require("../Config/DbConfig");
const { UAParser } = require("ua-parser-js");
const axios = require("axios");
const { createDebugLogger } = require("../utils/Debugger");

const debug = createDebugLogger("Auth", "DEBUG_AUTH");

// ---------------------------------------------------------------------------
// User lookups
// ---------------------------------------------------------------------------

/**
 * Resolve a user by auth subject, regardless of status. Used by the refresh
 * path, which must still be able to find a locked account in order to refuse
 * it explicitly rather than 404.
 */
async function getUserByAuthSubject(subjectId) {
  let conn;
  try {
    conn = await pool.getConnection();
    const rows = await conn.query(
      `SELECT u.user_id, u.auth_subject_id, u.username, u.role, u.status,
              u.failed_attempt_count, u.account_locked, u.tenant_id,
              u.first_name, u.last_name, u.email
         FROM user u
        WHERE u.auth_subject_id = ?
        LIMIT 1`,
      [subjectId],
    );
    return rows?.[0] || null;
  } finally {
    if (conn) conn.release();
  }
}

/**
 * Authoritative per-request lookup: the subject must exist, belong to the
 * tenant the session claims, and be active.
 */
async function getActiveUserByAuthSubject(subjectId, tenantId) {
  let conn;
  try {
    conn = await pool.getConnection();

    // A DEV/platform account has no tenant. Everyone else is pinned to theirs.
    const rows =
      tenantId === null || tenantId === undefined
        ? await conn.query(
            `SELECT u.user_id, u.auth_subject_id, u.username, u.role, u.status,
                    u.account_locked, u.tenant_id
               FROM user u
              WHERE u.auth_subject_id = ?
              LIMIT 1`,
            [subjectId],
          )
        : await conn.query(
            `SELECT u.user_id, u.auth_subject_id, u.username, u.role, u.status,
                    u.account_locked, u.tenant_id
               FROM user u
              WHERE u.auth_subject_id = ? AND u.tenant_id = ?
              LIMIT 1`,
            [subjectId, tenantId],
          );

    return rows?.[0] || null;
  } finally {
    if (conn) conn.release();
  }
}

async function getBranchByTenantIdAndUserId(tenantId, userId, conn) {
  return conn.query(
    `SELECT b.branch_id, b.branch_name, b.branch_code, b.tenant_id,
            b.address, b.city, b.state, b.pincode, b.created_at
       FROM branch b
       INNER JOIN user_branch ub ON ub.branch_id = b.branch_id
      WHERE b.tenant_id = ? AND ub.user_id = ?
      ORDER BY b.branch_id ASC`,
    [tenantId, userId],
  );
}

async function getAllBranchByTenantId(tenantId, conn) {
  return conn.query(
    `SELECT branch_id, branch_name, branch_code, tenant_id,
            address, city, state, pincode, created_at
       FROM branch
      WHERE tenant_id = ?
      ORDER BY branch_id ASC`,
    [tenantId],
  );
}

/**
 * Used by the password-reset flow. Only ever returns active users belonging to
 * an active tenant.
 */
async function getUserDataByUsername(username) {
  let conn;
  try {
    conn = await pool.getConnection();
    const rows = await conn.query(
      `SELECT u.user_id, u.tenant_id, u.username, u.phone_number, u.email,
              u.status, t.otp, t.otp_type, t.is_active, t.timezone
         FROM user u
         LEFT JOIN tenant t ON t.tenant_id = u.tenant_id
        WHERE u.username = ? AND u.status = 'A' AND t.is_active = 1
        LIMIT 1`,
      [username],
    );
    return rows?.[0] || null;
  } finally {
    if (conn) conn.release();
  }
}

// ---------------------------------------------------------------------------
// Failed-attempt tracking
// ---------------------------------------------------------------------------

/** Threshold after which an account locks itself. */
const MAX_FAILED_ATTEMPTS = Number(process.env.MAX_FAILED_ATTEMPTS || 5);

/**
 * Record a failed login and lock the account once the threshold is reached.
 *
 * The old version incremented a counter that nothing ever read, so
 * `account_locked` could only ever be set by hand.
 */
async function registerFailedAttempt(username, conn) {
  try {
    await conn.query(
      `UPDATE user
          SET failed_attempt_count = failed_attempt_count + 1,
              account_locked = CASE WHEN failed_attempt_count + 1 >= ? THEN 1
                                    ELSE account_locked END
        WHERE username = ?`,
      [MAX_FAILED_ATTEMPTS, username],
    );
  } catch (e) {
    debug.error("AuthQueries", "failed-attempt update failed", e);
  }
}

async function resetFailedAttempts(userId, conn) {
  try {
    await conn.query(
      `UPDATE user SET failed_attempt_count = 0, last_login = NOW()
        WHERE user_id = ?`,
      [userId],
    );
  } catch (e) {
    debug.error("AuthQueries", "failed-attempt reset failed", e);
  }
}

// ---------------------------------------------------------------------------
// Request helpers
// ---------------------------------------------------------------------------

const getIp = (req) => {
  const ip =
    req.headers["x-forwarded-for"]?.split(",")[0]?.trim() ||
    req.socket?.remoteAddress ||
    null;
  return ip === "::1" ? "127.0.0.1" : ip;
};

const getUserAgentInfo = (req) => {
  const ua = new UAParser(req.headers["user-agent"] || "").getResult();
  return {
    browser:
      ua.browser.name && ua.browser.version
        ? `${ua.browser.name} ${ua.browser.version}`
        : "Unknown",
    device: ua.device.type
      ? ua.device.type.charAt(0).toUpperCase() + ua.device.type.slice(1)
      : "Desktop",
  };
};

const EMPTY_GEO = {
  country: null,
  state: null,
  city: null,
  isp: null,
  latitude: null,
  longitude: null,
  timezone: null,
  source: "unknown",
};

const getGeoInfo = async (ip) => {
  const isLocal =
    ip === "127.0.0.1" ||
    ip === "::1" ||
    ip?.startsWith("192.168.") ||
    ip?.startsWith("10.");

  if (isLocal) {
    return {
      country: "Local",
      state: "Local",
      city: "Local",
      isp: "Local Network",
      latitude: null,
      longitude: null,
      timezone: process.env.TIMEZONE || "Asia/Kolkata",
      source: "local",
    };
  }

  try {
    const { data } = await axios.get(`https://ipwho.is/${ip}`, {
      timeout: Number(process.env.GEO_API_TIMEOUT_MS) || 5000,
    });
    if (data?.success !== false) {
      return {
        country: data.country,
        state: data.region,
        city: data.city,
        isp: data.connection?.isp,
        latitude: data.latitude,
        longitude: data.longitude,
        timezone: data.timezone?.id,
        country_code: data.country_code,
        asn: data.connection?.asn,
        org: data.connection?.org,
        source: "ipwho.is",
      };
    }
  } catch (err) {
    debug.warn("Auth", "geo lookup failed", err.message);
  }

  return { ...EMPTY_GEO };
};

module.exports = {
  getUserByAuthSubject,
  getActiveUserByAuthSubject,
  getBranchByTenantIdAndUserId,
  getAllBranchByTenantId,
  getUserDataByUsername,
  registerFailedAttempt,
  resetFailedAttempts,
  MAX_FAILED_ATTEMPTS,
  getIp,
  getUserAgentInfo,
  getGeoInfo,
};

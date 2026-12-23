// ============================================================================
// ssoAuth.js - Consolidated Keycloak Authentication Module
// With Network Data & Location Details for user_activity tracking
// ✅ Embedded RedisService + SessionService + All Security Fixes
// ============================================================================
const express = require("express");
const cookieParser = require("cookie-parser");
const qs = require("querystring");
const axios = require("axios");
const { AppError } = require("../Logics/AppError");
const { UAParser } = require("ua-parser-js");
const { randomUUID } = require("crypto");
const jwt = require("jsonwebtoken");
const pool = require("../Config/DbConfig");
const { getTenant } = require("../Service/TenantService");
const { createDebugLogger } = require("../utils/Debugger");
const logger = require("../utils/Logger");
const {
  loginLimiter,
  loginPerAccountLimiter,
  passwordResetLimiter,
  otpVerifyLimiter,
  registerLimiter,
} = require("../Middleware/RateLimiters");
const { updateUserPassword } = require("../Service/UserService");
const {
  sendOTP,
  canSendOTP,
  setOtpCooldown,
  verifyOTP,
} = require("../utils/Otp");
const passwordHash = require("../Logics/PasswordHash");
const TokenService = require("../Logics/TokenService");
const { addUser } = require("./KeycloakAdmin");

const router = express.Router();
router.use(cookieParser());

// ============================================================================
// 🐛 DEBUG CONFIGURATION
// ============================================================================
const debug = createDebugLogger("SsoAuth", "DEBUG_AUTH");

// ============================================================================
// 1. CONFIGURATION & CONSTANTS
// ============================================================================
const isProduction = process.env.NODE_ENV === "production";
const ROLE_PRIORITY = ["ADMIN", "MANAGER", "OPERATOR", "DEV"];
const CONFIG = {
  KEYCLOAK: {
    BASE_URL: process.env.KEYCLOAK_BASE_URL,
    PUBLIC_KEY: `-----BEGIN PUBLIC KEY-----
${process.env.KEYCLOAK_REALM_PUBLIC_KEY}
-----END PUBLIC KEY-----`,
    ADMIN_USER: process.env.VIEW_USER_USERNAME,
    ADMIN_PASS: process.env.VIEW_USER_PASS,
  },
  COOKIES: {
    OPTIONS: {
      httpOnly: true,
      secure: isProduction,
      sameSite: isProduction ? "None" : "Lax",
      path: "/",
    },
    EXPIRY: {
      ACCESS: Number(process.env.ACCESS_COOKIE_EXPIRE_TIME || 900) * 1000,
      REFRESH: Number(process.env.REFRESH_COOKIE_EXPIRE_TIME || 86400) * 1000,
    },
  },
  HOST_REALM_CLIENT: JSON.parse(process.env.HOST_REALM_CLIENT || "{}"),
  CLIENT_CREDENTIALS: JSON.parse(process.env.CLIENT_CREDENTIALS || "{}"),
};
const MESSAGES = {
  UNAUTHORIZED: "Session expired. Please login again.",
  INVALID_HOST: "Invalid host",
  LOGIN_SUCCESS: "Login successful",
  USER_NOT_FOUND: "User not found",
  INVALID_CREDENTIALS: "Invalid credentials",
};

// ============================================================================
// 🗄️ EMBEDDED REDIS SERVICE (Using raw ioredis client from config)
// ============================================================================
const { redisClient: rawRedis } = require("../Config/redis");
const { decryptData } = require("../utils/Exists");

class RedisService {
  /**
   * Set key with TTL (seconds) and auto-serialize JSON
   */
  static async setEx(key, ttlSeconds, value) {
    try {
      const data = typeof value === "object" ? JSON.stringify(value) : value;
      const result = await rawRedis.set(key, data, "EX", ttlSeconds);
      debug.log("RedisService", "✅ SETEX", { key, ttl: ttlSeconds, result });
      return result === "OK";
    } catch (err) {
      debug.error("RedisService", "❌ SETEX failed", {
        key,
        error: err.message,
      });
      throw err;
    }
  }

  /**
   * Get key and auto-parse JSON
   */
  // Config/redis.js or Services/RedisService.js
  static async get(key) {
    try {
      const result = await rawRedis.get(key);
      if (!result) return null;

      try {
        return JSON.parse(result);
      } catch (parseErr) {
        console.warn(`Redis JSON parse failed for ${key}:`, parseErr.message);
        return result; // Return raw string if parse fails
      }
    } catch (err) {
      console.error(`Redis GET failed for ${key}:`, err.message);
      return null;
    }
  }

  /**
   * Delete key(s)
   */
  static async del(...keys) {
    try {
      const count = await rawRedis.del(...keys);
      debug.log("RedisService", "✅ DEL", { keys, deleted: count });
      return count;
    } catch (err) {
      debug.error("RedisService", "❌ DEL failed", {
        keys,
        error: err.message,
      });
      throw err;
    }
  }

  /**
   * Check if key exists
   */
  static async exists(key) {
    try {
      return (await rawRedis.exists(key)) === 1;
    } catch (err) {
      debug.error("RedisService", "❌ EXISTS failed", {
        key,
        error: err.message,
      });
      throw err;
    }
  }

  /**
   * Get TTL of key (seconds)
   */
  static async ttl(key) {
    try {
      return await rawRedis.ttl(key);
    } catch (err) {
      debug.error("RedisService", "❌ TTL failed", { key, error: err.message });
      throw err;
    }
  }

  /**
   * Increment key with expiry (for rate limiting / api_count)
   */
  static async incrWithExpiry(key, ttlSeconds) {
    try {
      const pipeline = rawRedis.pipeline();
      pipeline.incr(key);
      pipeline.expire(key, ttlSeconds);
      const [[err1, count]] = await pipeline.exec();
      if (err1) throw err1;
      debug.log("RedisService", "✅ INCR with expiry", {
        key,
        count,
        ttl: ttlSeconds,
      });
      return count;
    } catch (err) {
      debug.error("RedisService", "❌ INCR with expiry failed", {
        key,
        error: err.message,
      });
      throw err;
    }
  }

  /**
   * Health check
   */
  static async checkHealth() {
    try {
      await rawRedis.ping();
      return { status: "healthy", timestamp: new Date().toISOString() };
    } catch (err) {
      return {
        status: "unhealthy",
        error: err.message,
        timestamp: new Date().toISOString(),
      };
    }
  }

  /**
   * Graceful shutdown
   */
  static async gracefulShutdown() {
    try {
      await rawRedis.quit();
      debug.log("RedisService", "✅ Redis connection closed");
    } catch (err) {
      debug.error("RedisService", "❌ Redis shutdown failed", err);
    }
  }

  /**
   * Scan keys by pattern (production-safe alternative to KEYS *)
   */
  static async scanKeys(pattern, count = 100) {
    try {
      const keys = [];
      let cursor = "0";
      do {
        const [nextCursor, found] = await rawRedis.scan(
          cursor,
          "MATCH",
          pattern,
          "COUNT",
          count,
        );
        keys.push(...found);
        cursor = nextCursor;
      } while (cursor !== "0");
      return keys;
    } catch (err) {
      debug.error("RedisService", "❌ SCAN failed", {
        pattern,
        error: err.message,
      });
      throw err;
    }
  }
  static async deleteByPattern(pattern, batchSize = 100) {
    let deletedCount = 0;
    let cursor = "0";

    do {
      const [nextCursor, keys] = await rawRedis.scan(
        cursor,
        "MATCH",
        pattern,
        "COUNT",
        batchSize,
      );

      if (keys.length > 0) {
        const delCount = await rawRedis.del(...keys);
        deletedCount += delCount;
      }

      cursor = nextCursor;
    } while (cursor !== "0");

    return deletedCount;
  }
}

// ============================================================================
// 🗄️ EMBEDDED SESSION SERVICE
// ============================================================================
class SessionService {
  /**
   * Create a new session in Redis with 24h TTL
   * ✅ ONLY stores refresh_token, NOT access_token
   */
  static async createSession(userContext, tokens) {
    const sessionId = randomUUID();

    const sessionData = {
      username: userContext.username,
      user_id: userContext.user_id,
      tenant_id: userContext.tenant_id,
      branch_id: userContext.default_branch_id,
      role: userContext.role,
      clientId: userContext.clientId,
      realm: userContext.realm,

      // 🔒 SECURITY: the branches this user is actually permitted to touch.
      // TenantGuard reads this to reject cross-branch access. Without it the
      // guard has to hit the database on every request, so persisting it here
      // is both a correctness and a performance fix.
      //
      // ADMIN gets every branch in the tenant, everyone else gets their
      // user_branch assignments — this mirrors ContextService.build().
      branch_ids: Array.isArray(userContext.branches)
        ? userContext.branches.map((b) => Number(b.branch_id))
        : [],
      // ✅ ONLY refresh_token stored — access_token stays in cookie only
      refresh_token: tokens.refresh_token,
      login_time: new Date().toISOString(),
      last_activity: new Date().toISOString(),
    };

    // ✅ Set 24h TTL (86400 seconds)
    await RedisService.setEx(`session:${sessionId}`, 86400, sessionData);
    debug.log("SessionService", "✅ Session created", {
      sessionId,
      userId: userContext.user_id,
    });

    return { sessionId, sessionData };
  }

  /**
   * Get & validate session from Redis, refresh TTL on access
   */
  static async getSession(sessionId) {
    if (!sessionId) return null;

    try {
      const session = await RedisService.get(`session:${sessionId}`);

      if (!session) {
        console.debug(`Session not found: ${sessionId}`);
        return null;
      }

      // Update activity & refresh TTL
      session.last_activity = new Date().toISOString();
      await RedisService.setEx(`session:${sessionId}`, 86400, session);

      return session;
    } catch (error) {
      console.error(`SessionService.getSession error:`, {
        sessionId,
        name: error?.name,
        message: error?.message,
      });
      return null; // Return null instead of throwing to avoid breaking auth flow
    }
  }

  /**
   * Destroy session & related tracking keys
   */
  static async destroySession(sessionId) {
    if (!sessionId) return;
    await RedisService.del(`session:${sessionId}`, `api_count:${sessionId}`);
    debug.log("SessionService", "✅ Session destroyed", { sessionId });
  }

  /**
   * Update ONLY refresh_token in Redis (used during token refresh)
   */
  static async updateRefreshToken(sessionId, newRefreshToken) {
    const session = await RedisService.get(`session:${sessionId}`);
    if (!session) throw new Error("Session expired");

    session.refresh_token = newRefreshToken;
    session.last_activity = new Date().toISOString();
    // ✅ Preserve 24h TTL
    await RedisService.setEx(`session:${sessionId}`, 86400, session);
    debug.log("SessionService", "✅ Refresh token updated", { sessionId });
    return session;
  }
}

// ============================================================================
// 🗄️ INLINE SERVICE FUNCTIONS (Embedded for code reusability)
// ============================================================================
async function getUserByKeycloakId(keycloakId) {
  const conn = await pool.getConnection();
  debug.log("UserService", "Fetching user by Keycloak ID", { keycloakId });
  try {
    const rows = await conn.query(
      `
      SELECT
        u.user_id,
        u.keycloak_id,
        u.username,
        u.role,
        u.status,
        u.failed_attempt_count,
        u.account_locked,
        u.tenant_id
      FROM user u
      WHERE u.keycloak_id = ?
      LIMIT 1
      `,
      [keycloakId],
    );
    debug.log("UserService", "Query result", {
      found: rows?.[0] ? true : false,
      userId: rows?.[0]?.user_id,
    });
    return rows;
  } catch (error) {
    debug.error("UserService", "Failed to fetch user", error);
    throw new Error(`Failed to fetch user: ${error.message}`);
  } finally {
    if (conn) conn.release();
  }
}

async function getUserByKeycloakIdWithTenant(keycloakId, tenantId, branchId) {
  debug.log("UserService", "Fetching user by Keycloak ID with tenant/branch", {
    keycloakId,
    tenantId,
    branchId,
  });
  let conn;
  try {
    conn = await pool.getConnection();
    const rows = await conn.query(
      `
      SELECT
        u.user_id,
        u.keycloak_id,
        u.username,
        u.role,
        u.status,
        u.failed_attempt_count,
        u.account_locked,
        u.tenant_id
      FROM user u
      WHERE u.keycloak_id = ?
      AND u.tenant_id = ?
      AND u.status = 'A'
      LIMIT 1
      `,
      [keycloakId, tenantId],
    );
    debug.log("UserService", "User fetch with tenant/branch result", {
      found: rows?.[0] ? true : false,
      userId: rows?.[0]?.user_id,
      role: rows?.[0]?.role,
    });
    return rows?.[0] || null;
  } catch (error) {
    debug.error(
      "UserService",
      "Failed to fetch user with tenant/branch",
      error,
    );
    throw new Error(`Failed to fetch user: ${error.message}`);
  } finally {
    if (conn) conn.release();
  }
}

async function getBranchByTenantIdAndUserId(tenantId, userId, conn) {
  debug.log("BranchService", "Fetching user branches", { tenantId, userId });
  try {
    const rows = await conn.query(
      `
      SELECT
        b.branch_id,
        b.branch_name,
        b.branch_code,
        b.tenant_id,
        b.address,
        b.city,
        b.state,
        b.pincode,
        b.created_at
      FROM branch b
      INNER JOIN user_branch ub ON ub.branch_id = b.branch_id
      WHERE b.tenant_id = ?
      AND ub.user_id = ?
      ORDER BY b.branch_id ASC
      `,
      [tenantId, userId],
    );
    debug.log("BranchService", "Branches found", { count: rows?.length || 0 });
    return rows;
  } catch (error) {
    debug.error("BranchService", "Failed to fetch branches", error);
    throw new Error(`Failed to fetch branches: ${error.message}`);
  }
}

async function getAllBranchByTenantId(tenantId, conn) {
  debug.log("BranchService", "Fetching all tenant branches", { tenantId });
  try {
    const rows = await conn.query(
      `
      SELECT
        branch_id,
        branch_name,
        branch_code,
        tenant_id,
        address,
        city,
        state,
        pincode,
        created_at
      FROM branch
      WHERE tenant_id = ?
      ORDER BY branch_id ASC
      `,
      [tenantId],
    );
    debug.log("BranchService", "All branches found", {
      count: rows?.length || 0,
    });
    return rows;
  } catch (error) {
    debug.error("BranchService", "Failed to fetch all branches", error);
    throw new Error(`Failed to fetch tenant branches: ${error.message}`);
  }
}

// ============================================================================
// 🗄️ REDIS UTILS (Using centralized client)
// ============================================================================
const getIp = (req) => {
  let ip =
    req.headers["x-forwarded-for"]?.split(",")[0]?.trim() ||
    req.socket?.remoteAddress ||
    null;
  const normalized = ip === "::1" ? "127.0.0.1" : ip;
  debug.log("Utils", "Extracted IP", { raw: ip, normalized });
  return normalized;
};

const getUserAgentInfo = (req) => {
  const ua = new UAParser(req.headers["user-agent"] || "").getResult();
  const info = {
    browser:
      ua.browser.name && ua.browser.version
        ? `${ua.browser.name} ${ua.browser.version}`
        : "Unknown",
    device: ua.device.type
      ? ua.device.type.charAt(0).toUpperCase() + ua.device.type.slice(1)
      : "Desktop",
  };
  debug.log("Utils", "Parsed User-Agent", info);
  return info;
};

const getGeoInfo = async (ip) => {
  debug.log("GeoService", "Looking up geo info", { ip });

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
      timezone: "Asia/Kolkata",
      source: "local",
    };
  }

  try {
    const { data } = await axios.get(`https://ipwho.is/${ip}`, {
      timeout: 5000,
    });

    if (data.success !== false) {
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
    debug.warn("GeoService", "ipwho.is failed", err.message);
  }

  return {
    country: null,
    state: null,
    city: null,
    isp: null,
    latitude: null,
    longitude: null,
    timezone: null,
    source: "unknown",
  };
};

// --- Cache helper using centralized Redis ---
const setCache = async (key, value, ttlSeconds) => {
  try {
    return await RedisService.setEx(key, ttlSeconds, value);
  } catch (err) {
    debug.error("Redis", "Cache set failed", { key, error: err.message });
    throw err;
  }
};

const getCache = async (key) => {
  try {
    return await RedisService.get(key);
  } catch (err) {
    debug.error("Redis", "Cache get failed", { key, error: err.message });
    throw err;
  }
};

// --- Keycloak Helpers ---
const getKeycloakUrl = (realm, path) =>
  `${CONFIG.KEYCLOAK.BASE_URL}/realms/${realm}${path}`;

const getClientCredential = (clientId) => {
  debug.log("Keycloak", "Looking up client credential", { clientId });
  const secret = CONFIG.CLIENT_CREDENTIALS[clientId];
  if (!secret) {
    debug.error("Keycloak", "Client credential not found", { clientId });
    throw new AppError(
      `No client credential found for clientId: ${clientId}`,
      400,
    );
  }
  debug.log("Keycloak", "Client credential found (masked)", {
    clientId,
    secret: "****",
  });
  return secret;
};

const keycloakLogin = async (username, password, realm, clientId) => {
  debug.log("Keycloak", "Attempting login", { username, realm, clientId });
  const url = getKeycloakUrl(realm, "/protocol/openid-connect/token");
  try {
    const response = await axios.post(
      url,
      new URLSearchParams({
        client_id: clientId,
        grant_type: "password",
        username,
        password,
      }),
      { headers: { "Content-Type": "application/x-www-form-urlencoded" } },
    );
    debug.log("Keycloak", "✅ Login successful", {
      hasAccessToken: !!response.data.access_token,
      hasRefreshToken: !!response.data.refresh_token,
      expiresIn: response.data.expires_in,
    });
    return response.data;
  } catch (error) {
    debug.error("Keycloak", "❌ Login failed", {
      status: error.response?.status,
      error: error.response?.data,
    });
    throw new AppError(
      error.response?.data?.error_description || "Login failed",
      error.response?.status || 500,
    );
  }
};

const keycloakRefresh = async (refreshToken, realm, clientId) => {
  debug.log("Keycloak", "Refreshing token", {
    realm,
    clientId,
    refreshToken: refreshToken?.substring(0, 20) + "...",
  });
  const url = getKeycloakUrl(realm, "/protocol/openid-connect/token");
  try {
    const response = await axios.post(
      url,
      qs.stringify({
        grant_type: "refresh_token",
        refresh_token: refreshToken,
        client_id: clientId,
      }),
      { headers: { "Content-Type": "application/x-www-form-urlencoded" } },
    );
    debug.log("Keycloak", "✅ Token refreshed", {
      newExpiresIn: response.data.expires_in,
      hasNewRefreshToken: !!response.data.refresh_token,
    });
    return response.data;
  } catch (error) {
    debug.error("Keycloak", "❌ Refresh failed", {
      status: error.response?.status,
      error: error.response?.data,
    });
    throw error;
  }
};

const decodeToken = (token) => {
  if (!token) return null;
  try {
    const parts = token.split(".");
    if (parts.length !== 3) throw new Error("Invalid JWT");
    const payload = JSON.parse(
      Buffer.from(parts[1], "base64").toString("utf8"),
    );
    debug.log("Token", "Decoded JWT payload (partial)", {
      sub: payload?.sub?.substring(0, 10) + "...",
      preferred_username: payload?.preferred_username,
      exp: payload?.exp ? new Date(payload.exp * 1000).toISOString() : null,
    });
    return payload;
  } catch (err) {
    debug.error("Token", "Failed to decode JWT", err);
    return null;
  }
};

const extractUserInfo = (token) => {
  const globalRoles = token.realm_access?.roles || [];
  const role =
    ROLE_PRIORITY.find((r) =>
      globalRoles.some((gr) => gr.toLowerCase() === r.toLowerCase()),
    ) || "G";
  const info = {
    username: token?.preferred_username,
    userId: token.sub,
    displayName: token.name,
    role,
  };
  debug.log("Token", "Extracted user info", { role, username: info.username });
  return info;
};

// ============================================================================
// 3. SERVICES (Business Logic)
// ============================================================================
const UserService = {
  verifyTokenInDB: async (token, conn) => {
    debug.log("UserService", "Verifying token in DB");
    try {
      const decoded = TokenService.verifyAccessToken(token);
      debug.log("UserService", "JWT verified", {
        sub: decoded.sub?.substring(0, 10) + "...",
      });
      const user = await getUserByKeycloakId(decoded.sub);
      if (!user || !user[0]) {
        debug.error("UserService", "User not found in DB", {
          keycloakId: decoded.sub,
        });
        throw new AppError(MESSAGES.USER_NOT_FOUND, 404);
      }
      debug.log("UserService", "✅ User verified", {
        userId: user[0].user_id,
        role: user[0].role,
      });
      return user[0];
    } catch (error) {
      debug.error("UserService", "Token verification failed", error);
      throw error;
    }
  },
  updateFailedAttempts: async (username, increment = true, conn) => {
    debug.log(
      "UserService",
      `Updating failed attempts (${increment ? "increment" : "reset"})`,
      { username },
    );
    try {
      if (increment) {
        const result = await conn.query(
          `UPDATE user SET failed_attempt_count = failed_attempt_count + 1 WHERE LOWER(username) = ?`,
          [username.toLowerCase()],
        );
        debug.log("UserService", "Failed attempt incremented", {
          affectedRows: result.affectedRows,
        });
      }
    } catch (e) {
      debug.error("UserService", "Failed to update attempts", e);
    }
  },
  resetFailedAttempts: async (userId, conn) => {
    debug.log("UserService", "Resetting failed attempts", { userId });
    try {
      const result = await conn.query(
        `UPDATE user SET failed_attempt_count = 0, last_login = NOW() WHERE user_id = ?`,
        [userId],
      );
      debug.log("UserService", "✅ Failed attempts reset", {
        affectedRows: result.affectedRows,
      });
    } catch (e) {
      debug.error("UserService", "Failed to reset attempts", e);
    }
  },
};

// ✅ AuditService.logLogin - Using centralized Redis & fixed ua references
const AuditService = {
  logLogin: async (userContext, req, geo, ua, dbUser, networkDetails) => {
    debug.log("AuditService", "Logging login activity", {
      userId: userContext.user_id,
      sessionId: userContext.session_id,
      ip: networkDetails?.ip_address,
      country: networkDetails?.country,
    });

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

      const historyParams = [
        dbUser?.tenant_id ? Number(dbUser.tenant_id) : null,
        Number(userContext.default_branch_id),
        Number(userContext.user_id),
        session_id,
        networkDetails?.ip_address || null,
        ua?.device || "Unknown",
        ua?.browser || "Unknown",
      ].map((v) => (typeof v === "bigint" ? Number(v) : v));

      const historyResult = await conn.query(
        `INSERT INTO login_history (tenant_id, branch_id, user_id, session_id, login_time, ip_address, device_info, browser_info) VALUES (?, ?, ?, ?, NOW(), ?, ?, ?)`,
        historyParams,
      );

      debug.log("AuditService", "📝 Login history inserted", {
        insertId:
          typeof historyResult?.insertId === "bigint"
            ? Number(historyResult.insertId)
            : historyResult?.insertId,
      });

      const safe = (val) => (val === undefined ? null : val);

      const activityParams = [
        Number(userContext.user_id),
        session_id,
        "success",
        req.headers["x-session-source"] || "web",
        ip,
        safe(geo.country),
        safe(geo.state),
        safe(geo.city),
        safe(geo.isp),
        safe(req.body.network_type) || "Unknown",
        safe(ua.browser),
        safe(ua.device),
        Number(dbUser?.failed_attempt_count || 0),
        dbUser?.is_2fa_enabled ? "Yes" : "No",
        0,
        suspicious,
        0,
      ].map((v) => (typeof v === "bigint" ? Number(v) : v));

      console.log("activityParams:", activityParams);

      const activityResult = await conn.query(
        `INSERT INTO user_activity (user_id, session_id, login_status, session_source, ip_address, country, state, city, isp_provider, network_type, browser, device, failed_attempt_count, two_factor_used, password_changed_recently, suspicious_flag, api_calls_count, login_time, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())`,
        activityParams,
      );

      debug.log("AuditService", "📊 User activity logged", {
        insertId:
          typeof activityResult?.insertId === "bigint"
            ? Number(activityResult.insertId)
            : activityResult?.insertId,
        suspicious,
        location: `${networkDetails?.city}, ${networkDetails?.country}`,
      });
    } catch (err) {
      debug.error("AuditService", "Failed to log audit", err);
    } finally {
      if (conn) conn.release();
    }
  },

  logLogout: async (session_id, reason) => {
    debug.log("AuditService", "Logging logout", { session_id, reason });
    let conn;
    try {
      conn = await pool.getConnection();
      // ✅ Use get helper for api_count
      const count = await RedisService.get(`api_count:${session_id}`);
      await conn.query(
        `UPDATE login_history SET logout_time = NOW() WHERE session_id = ?`,
        [session_id],
      );
      await conn.query(
        `UPDATE user_activity SET logout_time = NOW(), logout_reason = ?, api_calls_count = ?, last_activity_time = NOW(), duration = TIMESTAMPDIFF(SECOND, login_time, NOW()) WHERE session_id = ?`,
        [reason || "manual", Number(count) || 0, session_id],
      );
      debug.log("AuditService", "✅ Logout audit updated");
    } catch (err) {
      debug.error("AuditService", "Failed to log logout", err);
      throw err;
    } finally {
      if (conn) conn.release();
    }
  },
};

const ContextService = {
  build: async (accessToken, dbUser, conn) => {
    debug.log("ContextService", "Building user context", {
      userId: dbUser.user_id,
    });
    const decoded = decodeToken(accessToken);
    const info = extractUserInfo(decoded);
    const role = info.role;

    // 🔐 DEV ROLE BYPASS — ONLY allowed in non-production
    const isDevBypassEnabled = process.env.ALLOW_DEV_BYPASS === "true";
    const isDevUser = role === "DEV";

    if (isDevUser && isDevBypassEnabled && !isProduction) {
      debug.log(
        "ContextService",
        "⚠️ DEV role bypass active (non-production only)",
      );
      return {
        user_id: Number(dbUser.user_id),
        username: dbUser.username,
        role: "DEV",
        tenant_id: null,
        tenant_name: null,
        branches: null,
        default_branch_id: null,
        keycloak_id: info.userId,
        displayName: info.displayName,
      };
    }

    debug.log("ContextService", "Loading tenant", {
      tenantId: dbUser.tenant_id,
    });
    const tenant = await getTenant(dbUser.tenant_id);

    debug.log("ContextService", "Loading branches", {
      role,
      tenantId: dbUser.tenant_id,
      userId: dbUser.user_id,
    });

    const branches =
      role === "ADMIN"
        ? await getAllBranchByTenantId(dbUser.tenant_id, conn)
        : await getBranchByTenantIdAndUserId(
            dbUser.tenant_id,
            dbUser.user_id,
            conn,
          );

    if (role !== "ADMIN" && (!branches || branches.length === 0)) {
      debug.error("ContextService", "No branches assigned to non-admin user");
      throw new Error("No branches assigned");
    }

    const branchData = branches?.map((b) => ({
      branch_id: Number(b.branch_id),
      branch_name: b.branch_name,
      branch_code: b.branch_code,
    }));

    // Inside ContextService.build()
    const context = {
      user_id: Number(dbUser.user_id),
      username: dbUser.username,
      role,

      // Tenant
      tenant_id: Number(tenant.tenant_id),
      tenant_name: tenant.tenant_name,
      tenant_domain: tenant.tenant_domain,
      tenant_code: tenant.tenant_code,
      tenant_app_logo: tenant.tenant_app_logo,
      tenant_app_name: tenant.tenant_app_name,
      tenant_app_themes: tenant.tenant_app_themes,
      tenant_app_font: tenant.tenant_app_font,
      payment_type: tenant.payment_type,

      // Branches
      branches: branchData, // Array of {branch_id, branch_name, branch_code}
      default_branch_id: tenant.head_branch,
      head_branch_id: tenant.head_branch,

      // Default branch details (for fallback)
      default_branch_name: branchData?.[0]?.branch_name,
      default_branch_code: branchData?.[0]?.branch_code,

      // Keycloak
      keycloak_id: info.userId,
      displayName: info.displayName,

      // clientId/realm for token refresh
      // clientId,
      // realm,
    };

    debug.log("ContextService", "✅ Context built", {
      role: context.role,
      tenantName: context.tenant_name,
      branchCount: context.branches?.length || 0,
    });
    return context;
  },
};

// ============================================================================
// 4. MIDDLEWARE
// ============================================================================
const attemptRefresh = async (req, res, next) => {
  debug.log("Middleware", "🔄 Attempting token refresh");
  try {
    const session_id = req.cookies?.session_id || req.headers["session-id"];
    if (!session_id) {
      debug.error("Middleware", "No session_id for refresh");
      return next(new AppError(MESSAGES.UNAUTHORIZED, 401));
    }
    const session = await SessionService.getSession(session_id);
    if (!session) {
      debug.error("Middleware", "Session not found in Redis");
      return next(new AppError(MESSAGES.UNAUTHORIZED, 401));
    }
    debug.log("Middleware", "Refreshing tokens locally");

    const payload = TokenService.verifyRefreshToken(session.refresh_token);
    const userRows = await getUserByKeycloakId(payload.sub);
    const userRow = userRows?.[0];
    if (!userRow) {
      return next(new AppError(MESSAGES.UNAUTHORIZED, 401));
    }

    const tokens = TokenService.generateTokens(userRow);

    // Update Cookies ONLY — access_token stays in cookie, NOT in Redis
    res.cookie("access_token", tokens.access_token, {
      ...CONFIG.COOKIES.OPTIONS,
      maxAge: CONFIG.COOKIES.EXPIRY.ACCESS,
    });
    res.cookie("refresh_token", tokens.refresh_token, {
      ...CONFIG.COOKIES.OPTIONS,
      maxAge: CONFIG.COOKIES.EXPIRY.REFRESH,
    });

    // ✅ Update ONLY refresh_token in Redis via SessionService
    await SessionService.updateRefreshToken(session_id, tokens.refresh_token);

    req.access_token = tokens.access_token;
    req.tokenData = TokenService.verifyAccessToken(tokens.access_token);
    req.session = session;
    req.user_id = session.user_id;
    debug.log("Middleware", "✅ Token refreshed successfully");
    return next(); // ✅ Explicit return
  } catch (err) {
    debug.error("Middleware", "Refresh failed", err);
    return next(new AppError("Session expired. Please login again.", 401));
  }
};

const validateToken = async (req, res, next) => {
  debug.log("Middleware", "🔐 Validating token", {
    hasSessionCookie: !!req.cookies?.session_id,
    hasSessionHeader: !!req.headers["session-id"],
    hasAuthHeader: !!req.headers.authorization,
  });

  // NOTE: the old ALLOWED_ROLES shortcut list has been removed.
  // Roles are now resolved from the database on every request — see below.

  try {
    const session_id = req.cookies?.session_id || req.headers["session-id"];
    if (!session_id) {
      debug.error("Middleware", "No session identifier found");
      return res
        .status(401)
        .json({ success: false, message: MESSAGES.UNAUTHORIZED });
    }
    const session = await SessionService.getSession(session_id);
    if (!session) {
      debug.error("Middleware", "Session not found in Redis");
      return res
        .status(401)
        .json({ success: false, message: MESSAGES.UNAUTHORIZED });
    }

    // ✅ access_token comes from cookie ONLY — NOT from Redis
    let token = req.cookies?.access_token;
    if (!token && req.headers.authorization) {
      const parts = req.headers.authorization.split(" ");
      if (parts[0] === "Bearer") token = parts[1];
    }
    if (!token) {
      debug.error("Middleware", "No access token found");
      return res.status(401).json({ success: false, message: "Token missing" });
    }

    try {
      debug.log("Middleware", "Verifying JWT signature");
      req.tokenData = TokenService.verifyAccessToken(token);

      // console.log("SESSION:", session);

      // Attach base session/user data
      req.session = session;
      req.user = req.tokenData;
      req.user_id = session.user_id;
      req.tenant_id = session.tenant_id;
      req.branch_id = session.branch_id || null;
      req.username = session.username;

      // ⚠️ SECURITY FIX (was: privileged roles skipped the database entirely)
      //
      // The previous implementation read realm_access.roles from the token and,
      // if it saw DEV / ADMIN / MANAGER / APPRAISER, returned immediately with
      // req.userStatus hardcoded to "A" — without ever reading the `user` table.
      //
      // That meant `user.status = 'IA'` and `user.account_locked = 1` were NOT
      // ENFORCED for exactly the roles that matter most. A disabled admin kept
      // full access until their token expired, and you could not lock them out.
      //
      // We now ALWAYS resolve the user from the database. The token tells us
      // WHO is calling; the database tells us whether they are still allowed to.
      const keycloakId = req.tokenData.sub;

      debug.log("Middleware", "Resolving user from database (authoritative)", {
        keycloakId,
        tenantId: req.tenant_id,
        branchId: req.branch_id,
      });

      const userData = await getUserByKeycloakIdWithTenant(
        keycloakId,
        req.tenant_id,
        req.branch_id,
      );

      if (!userData) {
        debug.error("Middleware", "User not found or inactive", {
          keycloakId,
          tenantId: req.tenant_id,
        });
        return res.status(401).json({
          success: false,
          message: "User not found or inactive in system",
        });
      }

      // Explicit status / lockout enforcement. getUserByKeycloakIdWithTenant
      // already filters on status='A', but we re-check here so the rule is
      // visible at the point it is enforced and survives changes to that query.
      if (userData.status !== "A") {
        debug.error("Middleware", "Account is not active", {
          keycloakId,
          status: userData.status,
        });
        return res.status(403).json({
          success: false,
          message: "Account has been deactivated. Contact your administrator.",
        });
      }

      if (Number(userData.account_locked) === 1) {
        debug.error("Middleware", "Account is locked", { keycloakId });
        return res.status(403).json({
          success: false,
          message: "Account is locked. Contact your administrator.",
        });
      }

      // Cross-check: the role in the token must not exceed the role on record.
      // If they disagree, the DATABASE wins — a stale token cannot grant
      // privileges that have since been revoked.
      const tokenRoles = (req.tokenData.realm_access?.roles || []).map((r) =>
        String(r).toUpperCase(),
      );
      const dbRole = String(userData.role || "").toUpperCase();

      if (tokenRoles.length && !tokenRoles.includes(dbRole)) {
        debug.log("Middleware", "⚠️ Token role differs from DB role", {
          tokenRoles,
          dbRole,
          note: "using DB role",
        });
        logger.warn("Token/DB role mismatch — using database role", {
          user_id: userData.user_id,
          token_roles: tokenRoles,
          db_role: dbRole,
        });
      }

      req.role = dbRole;
      req.userStatus = userData.status;
      req.user_table_id = userData.user_id;
      debug.log("Middleware", "✅ User fetched from DB, role assigned", {
        userId: userData.user_id,
        role: userData.role,
        status: userData.status,
      });
      debug.log(
        "Middleware",
        "✅ Token valid, proceeding to next middleware...",
      );
      return next(); // ✅ Explicit return
    } catch (err) {
      debug.log("Middleware", `JWT verify error: ${err.name}`);
      if (err.name === "TokenExpiredError") {
        debug.log("Middleware", "Token expired, attempting refresh");
        return attemptRefresh(req, res, next);
      }
      debug.error("Middleware", "Invalid token", err);
      return res.status(401).json({ success: false, message: "Invalid token" });
    }
  } catch (err) {
    debug.error("Middleware", "Auth middleware crash", err);
    return res
      .status(401)
      .json({ success: false, message: "Authentication failed" });
  }
};

// ============================================================================
// 5. ROUTE HANDLERS
// ============================================================================

// --- GET /me ---
router.get("/me", validateToken, async (req, res) => {
  debug.log("Route", "📍 GET /me called", {
    sessionId: req.cookies?.session_id,
    userId: req.session?.user_id,
  });
  const user_id = req.session?.user_id || req.cookies.user_id;
  let conn;
  try {
    conn = await pool.getConnection();
    const [user] = await conn.query(
      `SELECT u.user_id, u.username, u.role, t.* FROM user u JOIN tenant t ON t.tenant_id = u.tenant_id WHERE u.user_id = ?`,
      [user_id],
    );
    if (!user) {
      debug.error("Route", "User not found in DB", { user_id });
      await conn.rollback();
      return res.status(404).json({ message: "User not found" });
    }
    console.log("userdata", user);
    debug.log("Route", "User found", {
      userId: user.user_id,
      role: user.role,
    });

    const branches =
      user.role === "ADMIN"
        ? await conn.query(
            `SELECT branch_id, branch_name, branch_code FROM branch WHERE tenant_id = ?`,
            [user.tenant_id],
          )
        : await conn.query(
            `SELECT b.branch_id, b.branch_name, b.branch_code FROM user_branch ub JOIN branch b ON b.branch_id = ub.branch_id WHERE ub.user_id = ?`,
            [user_id],
          );

    if (!branches.length) {
      debug.error("Route", "No branches found for user");
      await conn.rollback();
      return res.status(403).json({ message: "No branches assigned" });
    }
    debug.log("Route", "Branches loaded", { count: branches.length });

    const responseData = {
      user_id: Number(user.user_id),
      username: user.username,
      role: user.role,
      tenant_id: Number(user.tenant_id),
      tenant_code: user.tenant_code,
      tenant_name: user.tenant_name,
      tenant_app_name: user.tenant_app_name,
      tenant_app_logo: user.tenant_app_logo,
      tenant_app_font: user.tenant_app_font,
      tenant_app_themes: user.tenant_app_themes,
      payment_type: user.payment_type,
      branches: branches.map((b) => ({
        branch_id: Number(b.branch_id),
        branch_name: b.branch_name,
        branch_code: b.branch_code,
      })),
      default_branch_id: Number(user.head_branch),
      head_branch_id: Number(user.head_branch),
    };
    debug.log("Route", "✅ Sending user data");
    res.json(responseData);
  } catch (error) {
    debug.error("Route", "ME API ERROR", error);
    if (conn) await conn.rollback();
    res.status(500).json({ message: "Failed to load user" });
  } finally {
    if (conn) await conn.release();
  }
});

// --- POST /login ---
router.post("/login", loginLimiter, loginPerAccountLimiter, async (req, res) => {
  debug.log("Route", "📍 POST /login called", {
    username: req.body.username,
    host: req.body.host,
    userAgent: req.headers["user-agent"]?.substring(0, 50),
  });

  let conn;

  try {
    conn = await pool.getConnection();

    // ────────────────────────────────────────────────────────────────────
    // 🔐 CREDENTIAL INTAKE
    //
    // Previously this endpoint ONLY accepted `req.body.payload` — an AES
    // blob encrypted in the browser with VITE_SECRET_KEY, a key shipped in
    // the public JS bundle. Anyone could read that key from devtools, so the
    // encryption provided no confidentiality: it was obfuscation on top of
    // the TLS that was already protecting the request.
    //
    // Worse, decryptData() throws on malformed input, so a garbage `payload`
    // produced a 500 rather than a clean 400, and the per-account rate
    // limiter could not read the username to throttle on.
    //
    // We now accept plaintext username/password over HTTPS (the standard,
    // correct approach) and keep the encrypted path working temporarily so
    // old cached frontend bundles do not break mid-deploy.
    //
    // ⚠️ REMOVE THE LEGACY BRANCH once all clients are on the new build.
    // ────────────────────────────────────────────────────────────────────
    let username;
    let password;

    if (req.body?.username && req.body?.password) {
      username = req.body.username;
      password = req.body.password;
    } else if (req.body?.payload) {
      logger.warn("Login used deprecated encrypted payload", { ip: req.ip });
      try {
        const decrypted = decryptData(req.body.payload);
        username = decrypted?.username;
        password = decrypted?.password;
      } catch (e) {
        debug.error("Route", "Malformed login payload", { error: e.message });
        return res
          .status(400)
          .json({ success: false, message: "Malformed login request" });
      }
    }

    if (!username || !password) {
      return res
        .status(400)
        .json({ success: false, message: "Username and password required" });
    }

    // 🔐 Local DB authentication (Keycloak removed)
    const uname = username.trim();
    const userRows = await conn.query(
      `SELECT * FROM user WHERE LOWER(username) = LOWER(?) LIMIT 1`,
      [uname],
    );
    const userRow = userRows?.[0];

    if (!userRow || !userRow.password_hash) {
      debug.error("Route", "Login failed - user not found or no password set", {
        username: uname,
      });
      return res.status(401).json({ message: MESSAGES.INVALID_CREDENTIALS });
    }

    if (userRow.account_locked) {
      return res
        .status(403)
        .json({ message: "Account locked. Contact administrator." });
    }

    const passwordOk = await passwordHash.comparePassword(
      password,
      userRow.password_hash,
    );

    if (!passwordOk) {
      await UserService.updateFailedAttempts(uname, true, conn);
      return res.status(401).json({ message: MESSAGES.INVALID_CREDENTIALS });
    }

    debug.log("Route", "Local login successful");

    // 🔐 Issue local tokens (replaces Keycloak password grant)
    const tokens = TokenService.generateTokens(userRow);

    // Decode token
    const decoded = jwt.decode(tokens.access_token);

    // Get roles from token
    const roles = decoded?.realm_access?.roles || [];

    const isDevUser = roles.includes("DEV");

    let userContext;
    let dbUser = userRow;

    // ✅ DEV ROLE → Skip DB Verification (with safety checks)
    if (isDevUser) {
      const isDevBypassEnabled = process.env.ALLOW_DEV_BYPASS === "true";
      if (!isDevBypassEnabled || isProduction) {
        debug.error(
          "Route",
          "DEV bypass not allowed in production or without env flag",
        );
        return res.status(403).json({ message: "DEV login not permitted" });
      }
      debug.log("Route", "DEV user detected - skipping DB check");

      userContext = {
        user_id: userRow.user_id,
        keycloak_id: decoded.sub,
        username: decoded.preferred_username,
        email: decoded.email,
        role: "DEV",
        realm: null,
        tenant_id: null,
        default_branch_id: null,
        clientId: null,
      };
    } else {
      // ✅ Existing DB Verification Flow
      dbUser = await UserService.verifyTokenInDB(tokens.access_token, conn);

      debug.log("Route", "DB User verified", dbUser);

      if (dbUser.status !== "A") {
        return res.status(403).json({ message: "User account is inactive" });
      }

      userContext = await ContextService.build(
        tokens.access_token,
        dbUser,
        conn,
      );
      userContext.clientId = null;
      userContext.realm = null;
    }

    // 🌐 Network Details
    const ip = getIp(req);
    const geo = await getGeoInfo(ip);
    const ua = getUserAgentInfo(req);

    const networkDetails = {
      ip_address: ip,
      country: geo.country,
      state: geo.state,
      city: geo.city,
      isp: geo.isp,
      network_type: req.body.network_type || "Unknown",
      ip_decimal: null,
      hostname: null,
      asn: null,
      org: null,
      country_code: null,
      latitude: null,
      longitude: null,
      timezone: null,
    };

    // 🟢 Session Create via SessionService
    const { sessionId } = await SessionService.createSession(
      userContext,
      tokens,
    );

    userContext.session_id = sessionId;

    // ✅ Set cookies with secure options
    res.cookie("session_id", sessionId, {
      ...CONFIG.COOKIES.OPTIONS,
      maxAge: CONFIG.COOKIES.EXPIRY.REFRESH,
    });
    res.cookie("access_token", tokens.access_token, {
      ...CONFIG.COOKIES.OPTIONS,
      maxAge: CONFIG.COOKIES.EXPIRY.ACCESS,
    });
    res.cookie("refresh_token", tokens.refresh_token, {
      ...CONFIG.COOKIES.OPTIONS,
      maxAge: CONFIG.COOKIES.EXPIRY.REFRESH,
    });

    if (userContext.role !== "DEV") {
      userContext.session_id = sessionId;
      await AuditService.logLogin(
        userContext,
        req,
        geo,
        ua,
        dbUser,
        networkDetails,
      );
    } else {
      debug.log("Route", "DEV login detected - skipping audit logging");
    }

    debug.log("Route", "✅ Login successful");

    // 🟢 Build complete response object (ALL fields frontend needs)
    const loginResponse = {
      success: true,
      message: MESSAGES.LOGIN_SUCCESS,

      // ✅ Session
      session_id: sessionId,

      // ✅ Tenant (from ContextService.build or tenant query)
      tenant_code: userContext.tenant_code,
      tenant_name: userContext.tenant_name,
      tenant_domain: userContext.tenant_domain,

      // ✅ Theme/App Settings
      tenant_app_logo: userContext.tenant_app_logo || null,
      tenant_app_name: userContext.tenant_app_name || null,
      tenant_app_themes: userContext.tenant_app_themes || "blue",
      tenant_app_font: userContext.tenant_app_font || "Poppins",

      // ✅ User Details
      username: userContext.username,
      keycloak_user_id: userContext.keycloak_id,
      displayName: userContext.displayName,
      preferred_username: decoded?.preferred_username,
      profile_picture: dbUser?.profile_picture || null,
      tenant_id: userContext.tenant_id,
      user_id: userContext.user_id,
      user_table_id: dbUser?.user_table_id || null,
      role: userContext.role,
      payment_type: userContext.payment_type || "standard",

      // ✅ Branch Info (with fallbacks)
      branch_id: userContext.branch_id || userContext.default_branch_id,
      branch_name: userContext.branch_name,
      branch_code: userContext.branch_code,
      head_branch_id: userContext.head_branch_id,

      // ✅ Branches Array (for dropdowns)
      branches: Array.isArray(userContext.branches) ? userContext.branches : [],

      // ✅ Default branch fallbacks (for OPERATOR/APPRAISER logic)
      default_branch_id: userContext.default_branch_id,
      default_branch_name: userContext.default_branch_name,
      default_branch_code: userContext.default_branch_code,
    };

    debug.log("Route", "✅ Login response prepared", {
      userId: loginResponse.user_id,
      role: loginResponse.role,
      tenant: loginResponse.tenant_name,
      branchCount: loginResponse.branches?.length,
    });

    return res.status(200).json(loginResponse);
  } catch (err) {
    debug.error("Route", "Login failed", err);

    // Infra failure (DB down, pool exhausted, etc.) — don't tell the user
    // their password was wrong when the real problem is the server can't
    // even reach the database.
    if (!conn) {
      return res.status(503).json({
        message: "Server temporarily unavailable. Please try again shortly.",
      });
    }

    if (conn && req.body.username) {
      try {
        await UserService.updateFailedAttempts(req.body.username, true, conn);
      } catch (updateErr) {
        debug.error("Route", "Failed to record failed attempt", updateErr);
      }
    }

    return res.status(401).json({ message: MESSAGES.INVALID_CREDENTIALS });
  } finally {
    if (conn) await conn.release();
    debug.log("Route", "DB Connection Released");
  }
});

// --- POST /logout ---
router.post("/logout", async (req, res) => {
  const sessionId = req.cookies?.session_id;

  debug.log("Route", "📍 POST /logout called", {
    sessionId,
    reason: req.body?.reason,
  });

  let conn;

  try {
    // ✅ 1. Audit first
    await AuditService.logLogout(sessionId, req.body?.reason);

    // ✅ 2. Destroy session (includes Redis delete)
    await SessionService.destroySession(sessionId);

    // ✅ 3. Clear all auth cookies
    const cookieOptions = {
      httpOnly: true,
      secure: isProduction,
      sameSite: isProduction ? "None" : "Lax",
      path: "/",
    };
    [
      "session_id",
      "access_token",
      "refresh_token",
      "clientId",
      "realm",
      "user_id",
    ].forEach((name) => {
      res.clearCookie(name, cookieOptions);
    });

    debug.log("Route", "🧹 Redis + cookies cleared", { sessionId });

    return res.status(200).json({
      success: true,
      message: "Logout successful",
    });
  } catch (err) {
    debug.error("Route", "Logout failed", err);

    if (conn) await conn.rollback();

    return res.status(500).json({
      success: false,
      message: "Logout failed",
    });
  } finally {
    if (conn) await conn.release();
  }
});

// --- POST /refresh-token ---
router.post("/refresh-token", async (req, res, next) => {
  debug.log("Route", "📍 POST /refresh-token called", {
    hasRefreshCookie: !!req.cookies.refresh_token,
  });
  const refreshToken = req.cookies.refresh_token;

  if (!refreshToken) {
    debug.error("Route", "No refresh token in cookies");
    return next(new AppError("No refresh token found", 401));
  }

  try {
    debug.log("Route", "Refreshing token locally");
    const payload = TokenService.verifyRefreshToken(refreshToken);

    const userRows = await getUserByKeycloakId(payload.sub);
    const userRow = userRows?.[0];
    if (!userRow) {
      return next(new AppError("User not found", 404));
    }

    const tokens = TokenService.generateTokens(userRow);
    const decoded = decodeToken(tokens.access_token);
    const userInfo = extractUserInfo(decoded);

    debug.log("Route", "Loading tenant for response");
    const tenant = await getTenant(userRow.tenant_id);

    res.cookie("access_token", tokens.access_token, {
      ...CONFIG.COOKIES.OPTIONS,
      maxAge: tokens.expires_in * 1000,
    });
    res.cookie("refresh_token", tokens.refresh_token, {
      ...CONFIG.COOKIES.OPTIONS,
      maxAge: CONFIG.COOKIES.EXPIRY.REFRESH,
    });
    debug.log("Route", "🍪 New tokens set in cookies");

    const responseData = {
      tenant_name: tenant?.tenant_name,
      tenant_domain: tenant?.tenant_domain,
      tenant_app_logo: tenant?.tenant_app_logo || [],
      tenant_app_themes: tenant?.tenant_app_themes,
      tenant_app_font: tenant?.tenant_app_font,
      username: userInfo.username,
      userId: userInfo.userId,
      displayName: userInfo.displayName,
      tenantId: userRow.tenant_id,
      role: userInfo.role,
    };
    debug.log("Route", "✅ Token refresh response sent");
    res.status(200).json(responseData);
  } catch (err) {
    debug.error("Route", "Token refresh failed", err);
    next(new AppError("Session expired. Please login again.", 401));
  }
});

// --- Helper: Get user data by username ---
const getUserDataByUsername = async (username) => {
  let conn;
  try {
    conn = await pool.getConnection();
    const rows = await conn.query(
      `SELECT 
         u.tenant_id,
         u.username,
         u.phone_number,
         u.email,
         u.status,
         t.otp,
         t.otp_type,
         t.is_active,
         t.timezone 
       FROM user u 
       LEFT JOIN tenant t ON t.tenant_id = u.tenant_id 
       WHERE u.username = ? AND u.status = ? AND t.is_active = ?`,
      [username, "A", "1"],
    );
    return rows[0] || null;
  } catch (err) {
    console.error("getUserDataByUsername error:", err);
    throw err;
  } finally {
    if (conn) conn.release();
  }
};

// --- Helper: Send OTP to Redis using centralized client ---
const sendOtpToRedis = async (phoneNumber, otp, ttlSeconds = 300) => {
  try {
    const key = `otp:${phoneNumber}`;
    await RedisService.setEx(key, ttlSeconds, { otp });
    console.log(`OTP cached for ${phoneNumber}, expires in ${ttlSeconds}s`);
  } catch (err) {
    console.error("Failed to store OTP in cache:", err);
  }
};

// --- POST /forgettenpassword ---
router.post("/forgettenpassword", passwordResetLimiter, async (req, res, next) => {
  debug.log("Route", "📍 POST /forgettenpassword called", {
    username: req.body.username,
    host: req.body.host,
  });

  try {
    const { username, host } = req.body;

    if (!username) {
      return res.status(400).json({ message: "Username is required" });
    }

    const tenantConfig = CONFIG.HOST_REALM_CLIENT[host];
    if (!tenantConfig) {
      return res.status(400).json({ error: MESSAGES.INVALID_HOST });
    }
    const { realm, clientId, tenant_id: configTenantId } = tenantConfig;

    const userData = await getUserDataByUsername(username);
    const tenant_id = userData?.tenant_id || configTenantId;

    if (!userData) {
      return res.status(200).json({
        message: "If this user exists, you will receive further instructions",
        step: "complete",
      });
    }

    const isOtpEnabled = userData.otp === 1 || userData.otp === true;

    if (isOtpEnabled) {
      let contactValue;
      const via = userData?.otp_type;

      if (via === "sms") contactValue = userData?.phone_number;
      else if (via === "email") contactValue = userData?.email;
      else if (via === "whatsapp") contactValue = userData?.phone_number;

      if (!contactValue) {
        return res
          .status(400)
          .json({ message: "No contact value found for OTP" });
      }

      const canSend = await canSendOTP({
        username,
        tenant_id,
        contact: contactValue,
      });

      if (!canSend.allowed) {
        return res.status(429).json({
          message: canSend.message,
          retryAfter: canSend.retryAfter,
          step: "otp",
        });
      }

      const otpResponse = await sendOTP({
        to: contactValue,
        username,
        via,
        message: "Your password reset OTP",
        length: 6,
        expiryMinutes: 10,
        tenant_id,
        timezone: userData?.time_zone,
      });

      await setOtpCooldown({ username, tenant_id });

      return res.status(200).json({
        message: "OTP sent successfully",
        step: "otp",
        username,
        otpEnabled: true,
        contactMasked: maskContact(contactValue, via),
        via,
      });
    } else {
      debug.log("Route", "✅ OTP disabled for user, allowing direct reset", {
        username,
      });

      const bypassKey = `bypass:${tenant_id}:${username}`;
      const bypassToken = generateSecureToken();
      const bypassData = {
        username,
        tenant_id,
        verified: true,
        otpDisabled: true,
        createdAt: Date.now(),
        expiresAt: Date.now() + 15 * 60 * 1000,
      };

      // ✅ Use RedisService.setEx helper for bypass token
      await RedisService.setEx(bypassKey, 900, bypassData);

      return res.status(200).json({
        message: "OTP disabled - proceed to reset password",
        step: "reset-password",
        username,
        otpEnabled: false,
        tenant_id,
        bypassToken,
      });
    }
  } catch (err) {
    debug.error("Route", "Forgot password failed", err);
    next(new AppError(err.message || "Failed to process request", 500));
  }
});

// 🔐 Helper: Generate secure bypass token
const generateSecureToken = () => {
  return require("crypto").randomBytes(32).toString("hex");
};

// 🔐 Helper: Mask contact for UI
const maskContact = (contact, via) => {
  if (!contact) return "";
  if (via === "email") {
    const [name, domain] = contact.split("@");
    return `${name[0]}${"*".repeat(name.length - 2)}${name.slice(-1)}@${domain}`;
  }
  return `${contact.slice(0, 3)}****${contact.slice(-4)}`;
};

// --- POST /verify-otp ---
router.post("/verify-otp", otpVerifyLimiter, async (req, res, next) => {
  debug.log("Route", "📍 POST /verify-otp called", {
    username: req.body.username,
  });

  try {
    const { username, otp, host, contact } = req.body;

    if (!username || !otp) {
      return res.status(400).json({ message: "Username and OTP are required" });
    }

    const tenantConfig = CONFIG.HOST_REALM_CLIENT[host];
    if (!tenantConfig) {
      return res.status(400).json({ error: MESSAGES.INVALID_HOST });
    }
    const { tenant_id } = tenantConfig;

    const userData = await getUserDataByUsername(username);

    if (!userData) {
      return res.status(404).json({ message: "User not found" });
    }

    if (!userData.otp) {
      return res.status(400).json({
        message: "OTP not enabled for this user. Use direct reset.",
      });
    }

    let contactValue;
    const via = userData?.otp_type;

    if (via === "sms") contactValue = userData?.phone_number;
    else if (via === "email") contactValue = userData?.email;
    else if (via === "whatsapp") contactValue = userData?.phone_number;

    if (!contactValue) {
      return res.status(400).json({ message: "No contact value found" });
    }

    const verification = await verifyOTP({
      username,
      enteredOtp: otp,
      contact: contactValue,
      tenant_id,
    });

    if (!verification.success) {
      const statusCode = verification.locked ? 403 : 400;
      return res.status(statusCode).json({
        message: verification.message,
        step: "otp",
        attemptsRemaining: verification.attemptsRemaining,
        locked: verification.locked,
      });
    }

    const bypassKey = `bypass:${tenant_id}:${username}`;
    const bypassToken = generateSecureToken();
    const bypassData = {
      username,
      tenant_id,
      verified: true,
      otpVerified: true,
      createdAt: Date.now(),
      expiresAt: Date.now() + 15 * 60 * 1000,
    };

    // ✅ Use RedisService.setEx helper
    await RedisService.setEx(bypassKey, 900, bypassData);

    debug.log("Route", "✅ OTP verified successfully", { username });

    return res.status(200).json({
      message: "OTP verified successfully",
      step: "reset-password",
      bypassToken,
      username,
      tenant_id,
    });
  } catch (err) {
    debug.error("Route", "Verify OTP failed", err);
    next(new AppError(err.message || "OTP verification failed", 500));
  }
});

// --- POST /reset-password ---
router.post("/reset-password", passwordResetLimiter, async (req, res, next) => {
  debug.log("Route", "📍 POST /reset-password called", {
    username: req.body.username,
  });

  try {
    const { username, newPassword, host, tenant_id, bypassToken } = req.body;

    if (!username || !newPassword) {
      return res
        .status(400)
        .json({ message: "Username and newPassword required" });
    }

    const tenantConfig = CONFIG.HOST_REALM_CLIENT[host];
    if (!tenantConfig) {
      return res.status(400).json({ error: MESSAGES.INVALID_HOST });
    }
    const { realm, clientId } = tenantConfig;

    const bypassKey = `bypass:${tenant_id}:${username}`;
    // ✅ Use RedisService.get helper to retrieve bypass data
    const bypassDataRaw = await RedisService.get(bypassKey);

    if (!bypassDataRaw) {
      return res.status(401).json({
        message: "Session expired. Please start the reset process again.",
        step: "otp",
      });
    }

    const bypassData = bypassDataRaw; // Already parsed by RedisService.get

    if (
      bypassToken &&
      bypassData.bypassToken &&
      bypassToken !== bypassData.bypassToken
    ) {
      return res.status(403).json({ message: "Invalid verification token" });
    }

    if (Date.now() > bypassData.expiresAt) {
      // ✅ Use RedisService.del helper
      await RedisService.del(bypassKey);
      return res.status(401).json({
        message: "Verification expired. Please request a new reset link.",
        step: "otp",
      });
    }

    if (
      bypassData.tenant_id &&
      tenant_id &&
      bypassData.tenant_id !== tenant_id
    ) {
      return res.status(403).json({ message: "Tenant mismatch" });
    }

    // Rate limiting
    const resetAttemptsKey = `reset_attempts:${tenant_id}:${username}`;
    const attempts = await RedisService.incrWithExpiry(resetAttemptsKey, 3600);

    // if (attempts > 3) {
    //   return res
    //     .status(429)
    //     .json({ message: "Too many reset attempts. Please wait." });
    // }

    // Proceed with password reset
    debug.log("Route", "Authenticating as Keycloak admin");
    const tokenRes = await keycloakLogin(
      CONFIG.KEYCLOAK.ADMIN_USER,
      CONFIG.KEYCLOAK.ADMIN_PASS,
      realm,
      clientId,
    );
    const adminToken = tokenRes.access_token;

    debug.log("Route", "Fetching user from Keycloak");
    const userRes = await axios.get(
      `${CONFIG.KEYCLOAK.BASE_URL}/admin/realms/${realm}/users?username=${username}`,
      { headers: { Authorization: `Bearer ${adminToken}` } },
    );

    const user = userRes.data[0];
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    debug.log("Route", "Resetting password in Keycloak");
    await axios.put(
      `${CONFIG.KEYCLOAK.BASE_URL}/admin/realms/${realm}/users/${user.id}/reset-password`,
      { type: "password", value: newPassword, temporary: false },
      {
        headers: {
          Authorization: `Bearer ${adminToken}`,
          "Content-Type": "application/json",
        },
      },
    );

    // 🐛 FIXED: was `passwordHash.encryptPassword(newPassword)`.
    //
    // PasswordHash.js was migrated from reversible CryptoJS AES to bcrypt (see
    // the header comment in that file), but this call site was never updated.
    // encryptPassword no longer exists, so this threw
    //   TypeError: passwordHash.encryptPassword is not a function
    // — meaning the ENTIRE PASSWORD RESET FLOW was broken. It also was not
    // awaited, so even had the name been right it would have stored a Promise.
    const newHashedPassword = await passwordHash.hashPassword(newPassword);

    const result = await updateUserPassword(newHashedPassword, username);

    if (!result) {
      return res
        .status(400)
        .json({ message: "Error updating password in database" });
    }

    // ✅ Cleanup using RedisService.del helper
    await RedisService.del(
      bypassKey,
      `reset_attempts:${tenant_id}:${username}`,
    );

    debug.log("Route", "✅ Password reset successful", { username });
    return res.status(200).json({ message: "Password updated successfully" });
  } catch (err) {
    debug.error("Route", "Password reset failed", err);
    next(new AppError(err.response?.data?.error || err.message, 500));
  }
});

// --- POST /register ---
router.post("/register", registerLimiter, async (req, res, next) => {
  debug.log("Route", "📍 POST /register called", {
    firstname: req.body.firstname,
    lastname: req.body.lastname,
    phone: req.body.phone,
    host: req.body.host,
  });
  try {
    const { email, firstname, lastname, phone, host } = req.body;
    if (!firstname || !lastname || !phone) {
      debug.error("Route", "Missing required registration fields");
      return res
        .status(400)
        .json({ message: "Firstname lastname phonenumber required" });
    }
    const tenantConfig = CONFIG.HOST_REALM_CLIENT[host];
    if (!tenantConfig) {
      debug.error("Route", "Invalid host", { host });
      return res.status(400).json({ error: MESSAGES.INVALID_HOST });
    }
    const { realm, clientId } = tenantConfig;

    debug.log("Route", "Authenticating as Keycloak admin");
    const tokenRes = await keycloakLogin(
      CONFIG.KEYCLOAK.ADMIN_USER,
      CONFIG.KEYCLOAK.ADMIN_PASS,
      realm,
      clientId,
    );
    const adminToken = tokenRes.access_token;

    const username = `GST${Date.now()}`;
    const password = "1234";
    debug.log("Route", "Generated registration credentials", { username });

    debug.log("Route", "Creating user in Keycloak");
    await axios.post(
      `${CONFIG.KEYCLOAK.BASE_URL}/admin/realms/${realm}/users`,
      {
        username,
        email: email || `${username}@example.com`,
        emailVerified: true,
        firstName: firstname,
        lastName: lastname,
        enabled: true,
        attributes: { phoneNumber: phone, tenant_id: "", clinic_id: "" },
        credentials: [{ type: "password", value: password, temporary: false }],
      },
      {
        headers: {
          Authorization: `Bearer ${adminToken}`,
          "Content-Type": "application/json",
        },
      },
    );

    const isUserCreated = await addUser(adminToken, realm, userData);
    if (!isUserCreated)
      throw new AppError("Keycloak user creation failed", 400);

    debug.log("Route", "✅ User registration successful");
    return res.status(200).json({ message: "User Created successfully" });
  } catch (err) {
    debug.error("Route", "Registration failed", err);
    next(new AppError(err.response?.data?.error || err.message, 500));
  }
});

router.post("/create-dev", registerLimiter, async (req, res, next) => {
  let conn;

  try {
    const {
      username,
      firstname,
      lastname,
      email,
      host,
      created_by = "system",
    } = req.body;

    const password = req.body.password || "1234";

    if (!username || !password || !host) {
      return res.status(400).json({
        message: "username password host required",
      });
    }

    const tenantConfig = CONFIG.HOST_REALM_CLIENT[host];

    if (!tenantConfig) {
      return res.status(400).json({
        error: MESSAGES.INVALID_HOST,
      });
    }

    const { realm, clientId } = tenantConfig;

    // 🔐 Admin Login
    const tokenRes = await keycloakLogin(
      CONFIG.KEYCLOAK.ADMIN_USER,
      CONFIG.KEYCLOAK.ADMIN_PASS,
      realm,
      clientId,
    );

    const adminToken = tokenRes.access_token;

    // ✅ Create Keycloak User
    await axios.post(
      `${CONFIG.KEYCLOAK.BASE_URL}/admin/realms/${realm}/users`,
      {
        username,
        email: email || `${username}@example.com`,
        enabled: true,
        emailVerified: true,
        firstName: firstname || "",
        lastName: lastname || "",
        credentials: [
          {
            type: "password",
            value: password,
            temporary: false,
          },
        ],
      },
      {
        headers: {
          Authorization: `Bearer ${adminToken}`,
          "Content-Type": "application/json",
        },
      },
    );

    // ✅ Get Created User
    const userRes = await axios.get(
      `${CONFIG.KEYCLOAK.BASE_URL}/admin/realms/${realm}/users?username=${username}`,
      {
        headers: {
          Authorization: `Bearer ${adminToken}`,
        },
      },
    );

    const keycloakUser = userRes.data[0];

    if (!keycloakUser) {
      throw new AppError("Keycloak user fetch failed", 500);
    }

    // ✅ Get DEV Role
    const roleRes = await axios.get(
      `${CONFIG.KEYCLOAK.BASE_URL}/admin/realms/${realm}/roles/DEV`,
      {
        headers: {
          Authorization: `Bearer ${adminToken}`,
        },
      },
    );

    const devRole = roleRes.data;

    // ✅ Assign DEV Role
    await axios.post(
      `${CONFIG.KEYCLOAK.BASE_URL}/admin/realms/${realm}/users/${keycloakUser.id}/role-mappings/realm`,
      [
        {
          id: devRole.id,
          name: devRole.name,
        },
      ],
      {
        headers: {
          Authorization: `Bearer ${adminToken}`,
          "Content-Type": "application/json",
        },
      },
    );

    // ✅ Store in DB
    conn = await pool.getConnection();

    await conn.query(
      `
      INSERT INTO user (
        tenant_id,
        branch_id,
        keycloak_id,
        username,
        email,
        role,
        status,
        created_at,
        created_by
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, NOW(), ?)
      `,
      [
        0, // SYSTEM tenant
        0, // SYSTEM branch
        keycloakUser.id,
        username,
        email || null,
        "DEV",
        "A",
        created_by,
      ],
    );

    return res.status(201).json({
      success: true,
      message: "DEV user created successfully",
      data: {
        username,
        password,
      },
    });
  } catch (err) {
    console.error("❌ DEV Create Error:", err?.response?.data || err);

    next(
      new AppError(
        err.response?.data?.errorMessage ||
          err.response?.data?.error ||
          err.message,
        500,
      ),
    );
  } finally {
    if (conn) conn.release();
  }
});

// --- POST /tokensave ---
router.post("/tokensave", (req, res) => {
  debug.log("Route", "📍 POST /tokensave called", {
    hasAccessToken: !!req.body.access_token,
    hasRefreshToken: !!req.body.refresh_token,
  });
  const { access_token, refresh_token, access_expires_in, refresh_expires_in } =
    req.body;
  if (!access_token || !refresh_token) {
    debug.error("Route", "Missing tokens in request");
    return res.status(400).json({ success: false, message: "Missing tokens" });
  }
  res.cookie("access_token", access_token, {
    ...CONFIG.COOKIES.OPTIONS,
    maxAge: (access_expires_in || 900) * 1000,
  });
  res.cookie("refresh_token", refresh_token, {
    ...CONFIG.COOKIES.OPTIONS,
    maxAge: (refresh_expires_in || 604800) * 1000,
  });
  debug.log("Route", "🍪 Tokens saved to cookies");
  return res
    .status(200)
    .json({ success: true, message: "Tokens saved in cookies successfully" });
});

// ============================================================================
// 🚀 SERVER STARTUP LOG & REDIS HEALTH CHECK
// ============================================================================
(async () => {
  try {
    const health = await RedisService.checkHealth();
    debug.info("SSO_AUTH", `🔐 Redis health: ${health.status}`);
  } catch (err) {
    debug.error("SSO_AUTH", "❌ Redis health check failed", err);
  }
})();

debug.info("SSO_AUTH", "🔐 Authentication module loaded");
debug.info(
  "SSO_AUTH",
  `Routes registered: /me, /login, /logout, /refresh-token, /forgettenpassword, /reset-password, /register, /tokensave`,
);

module.exports = {
  SessionService,
  RedisService,
  router,
  validateToken,
  // Exported so Middleware/ValidateToken.js can re-export it and the app has
  // exactly ONE authentication implementation.
  attemptRefresh,
  redisGracefulShutdown: RedisService.gracefulShutdown,
};

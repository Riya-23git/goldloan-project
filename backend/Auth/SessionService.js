/**
 * ============================================================================
 * SESSION SERVICE  —  server-side sessions, Keycloak-free
 * ============================================================================
 *
 * Carried over from KeycloakOperation/SSOAuth.js with three changes:
 *
 *   FIX #10  SESSION/TOKEN BINDING
 *            The session now records `auth_subject_id` — the subject the
 *            session was minted for. AuthMiddleware refuses any request where
 *            the access token's `sub` is not that value. Previously the token
 *            decided the role while the session decided user_id / tenant_id /
 *            username / branch_ids, with nothing tying the two together, so a
 *            caller could pair THEIR token with SOMEBODY ELSE'S session id and
 *            assume that user's identity inside the same tenant.
 *
 *   FIX #12  CSRF
 *            Each session carries a random `csrf_token`. It is issued to the
 *            browser in a readable (non-httpOnly) cookie and must be echoed
 *            back in the X-CSRF-Token header on every state-changing request.
 *            A cross-site form post cannot read the cookie, so it cannot echo
 *            the value. See Middleware/Csrf.js.
 *
 *   FIX #11  The session id is no longer accepted from a header, so it no
 *            longer needs to live anywhere JavaScript can read it. It is an
 *            httpOnly cookie and nothing else.
 */

const { randomUUID, randomBytes } = require("crypto");
const { redisClient: rawRedis } = require("../Config/redis");
const { createDebugLogger } = require("../utils/Debugger");

const debug = createDebugLogger("Auth", "DEBUG_AUTH");

/** Session lifetime in seconds. Matches the refresh cookie. */
const SESSION_TTL = Number(process.env.REFRESH_COOKIE_EXPIRE_TIME || 86400);

// ---------------------------------------------------------------------------
// Redis helpers (JSON in / JSON out)
// ---------------------------------------------------------------------------

class RedisService {
  /** Set key with TTL (seconds), auto-serialising objects. */
  static async setEx(key, ttlSeconds, value) {
    try {
      const data = typeof value === "object" ? JSON.stringify(value) : value;
      const result = await rawRedis.set(key, data, "EX", ttlSeconds);
      return result === "OK";
    } catch (err) {
      debug.error("RedisService", "SETEX failed", { key, error: err.message });
      throw err;
    }
  }

  /** Get key, auto-parsing JSON. Returns null on miss or error. */
  static async get(key) {
    try {
      const result = await rawRedis.get(key);
      if (!result) return null;
      try {
        return JSON.parse(result);
      } catch {
        return result;
      }
    } catch (err) {
      debug.error("RedisService", "GET failed", { key, error: err.message });
      return null;
    }
  }

  static async del(...keys) {
    try {
      return await rawRedis.del(...keys);
    } catch (err) {
      debug.error("RedisService", "DEL failed", { keys, error: err.message });
      throw err;
    }
  }

  /** Alias for del() — some callers use RedisService.delete(). */
  static async delete(...keys) {
    return RedisService.del(...keys);
  }

  static async exists(key) {
    try {
      return (await rawRedis.exists(key)) === 1;
    } catch (err) {
      debug.error("RedisService", "EXISTS failed", { key, error: err.message });
      throw err;
    }
  }

  static async ttl(key) {
    try {
      return await rawRedis.ttl(key);
    } catch (err) {
      debug.error("RedisService", "TTL failed", { key, error: err.message });
      throw err;
    }
  }

  /** Increment with expiry — used for reset/OTP attempt counters. */
  static async incrWithExpiry(key, ttlSeconds) {
    try {
      const pipeline = rawRedis.pipeline();
      pipeline.incr(key);
      pipeline.expire(key, ttlSeconds);
      const [[err1, count]] = await pipeline.exec();
      if (err1) throw err1;
      return count;
    } catch (err) {
      debug.error("RedisService", "INCR failed", { key, error: err.message });
      throw err;
    }
  }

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

  static async gracefulShutdown() {
    try {
      await rawRedis.quit();
    } catch (err) {
      debug.error("RedisService", "shutdown failed", err);
    }
  }

  /** SCAN rather than KEYS — safe against a large keyspace. */
  static async scanKeys(pattern, count = 100) {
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
      if (keys.length > 0) deletedCount += await rawRedis.del(...keys);
      cursor = nextCursor;
    } while (cursor !== "0");
    return deletedCount;
  }
}

// ---------------------------------------------------------------------------
// Sessions
// ---------------------------------------------------------------------------

class SessionService {
  /**
   * Mint a session for a freshly authenticated user.
   *
   * Only the refresh token is persisted. The access token lives in an httpOnly
   * cookie and nowhere else, so a Redis compromise does not yield usable
   * access tokens.
   */
  static async createSession(userContext, tokens) {
    const sessionId = randomUUID();
    const csrfToken = randomBytes(32).toString("hex");

    const sessionData = {
      username: userContext.username,
      user_id: Number(userContext.user_id),
      tenant_id: userContext.tenant_id,
      branch_id: userContext.default_branch_id,
      role: userContext.role,

      // FIX #10 — the subject this session belongs to. AuthMiddleware asserts
      // that the presented access token's `sub` equals this value AND that the
      // resolved database user matches session.user_id.
      auth_subject_id: userContext.auth_subject_id || null,

      // FIX #12 — CSRF secret for this session.
      csrf_token: csrfToken,

      // The branches this user may touch. TenantGuard reads this instead of
      // hitting the database on every request.
      branch_ids: Array.isArray(userContext.branches)
        ? userContext.branches.map((b) => Number(b.branch_id))
        : [],

      refresh_token: tokens.refresh_token,
      login_time: new Date().toISOString(),
      last_activity: new Date().toISOString(),
    };

    await RedisService.setEx(`session:${sessionId}`, SESSION_TTL, sessionData);
    debug.log("SessionService", "session created", {
      sessionId,
      userId: userContext.user_id,
    });

    return { sessionId, csrfToken, sessionData };
  }

  /** Load a session and slide its TTL forward. */
  static async getSession(sessionId) {
    if (!sessionId) return null;
    try {
      const session = await RedisService.get(`session:${sessionId}`);
      if (!session) return null;

      session.last_activity = new Date().toISOString();
      await RedisService.setEx(`session:${sessionId}`, SESSION_TTL, session);
      return session;
    } catch (error) {
      debug.error("SessionService", "getSession failed", {
        sessionId,
        message: error?.message,
      });
      return null;
    }
  }

  static async destroySession(sessionId) {
    if (!sessionId) return;
    await RedisService.del(`session:${sessionId}`, `api_count:${sessionId}`);
    debug.log("SessionService", "session destroyed", { sessionId });
  }

  /** Rotate the stored refresh token in place, preserving everything else. */
  static async updateRefreshToken(sessionId, newRefreshToken) {
    const session = await RedisService.get(`session:${sessionId}`);
    if (!session) throw new Error("Session expired");

    session.refresh_token = newRefreshToken;
    session.last_activity = new Date().toISOString();
    await RedisService.setEx(`session:${sessionId}`, SESSION_TTL, session);
    return session;
  }
}

module.exports = { RedisService, SessionService, SESSION_TTL };

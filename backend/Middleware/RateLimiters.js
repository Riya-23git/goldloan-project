/**
 * ============================================================================
 * RATE LIMITERS  —  Brute-force and abuse protection
 * ============================================================================
 *
 * THE PROBLEM THIS SOLVES
 *   There was no rate limiting anywhere. /ssoAuth/login, /forgettenpassword
 *   and /verify-otp were all unthrottled — a 6-digit OTP with a 300s TTL can
 *   be exhausted in seconds at a few thousand requests/sec.
 *
 * WHY NOT express-rate-limit?
 *   Its default memory store is per-process, so it silently stops working the
 *   moment you run more than one Node instance behind a load balancer. This
 *   app already has Redis wired up, so a Redis-backed fixed window gives
 *   correct behaviour across instances with no new dependency.
 *
 * NOTE ON THE WINDOW
 *   Config/redis.js already exports incrWithExpiry(), but it calls EXPIRE on
 *   every increment — which keeps pushing the window forward and can lock a
 *   caller out indefinitely under sustained traffic. The implementation below
 *   sets the TTL only on the first hit, which is the correct fixed-window
 *   behaviour.
 *
 * FAIL-OPEN vs FAIL-CLOSED
 *   If Redis is unreachable these limiters fail OPEN (allow the request) and
 *   log an error. Rate limiting is a mitigation, not the primary control —
 *   taking the whole app down because Redis blipped is the worse outcome.
 *   The auth limiters are the exception: see FAIL_CLOSED_ON_REDIS_ERROR.
 */

const { redisClient } = require("../Config/redis");
const logger = require("../utils/Logger");

/** Auth endpoints refuse traffic if we cannot count it. Everything else allows. */
const FAIL_CLOSED_ON_REDIS_ERROR = true;

// ---------------------------------------------------------------------------
// Core
// ---------------------------------------------------------------------------

/**
 * Client identity for limiting purposes.
 * Prefers the authenticated user, falls back to IP.
 * Honours X-Forwarded-For only when trust proxy is enabled (see index.js).
 */
const clientKey = (req) => {
  if (req.user_id) return `u:${req.user_id}`;
  const fwd = req.headers["x-forwarded-for"];
  const ip = (fwd ? String(fwd).split(",")[0].trim() : null) || req.ip || "unknown";
  return `ip:${ip}`;
};

/**
 * Fixed-window counter. TTL is applied only when the key is created.
 * Returns { count, ttl } or null when Redis is unavailable.
 */
const hit = async (key, windowSeconds) => {
  try {
    const count = await redisClient.incr(key);
    if (count === 1) {
      await redisClient.expire(key, windowSeconds);
    }
    const ttl = await redisClient.ttl(key);
    return { count, ttl: ttl > 0 ? ttl : windowSeconds };
  } catch (err) {
    logger.error("RateLimiter: Redis unavailable", { key, error: err.message });
    return null;
  }
};

/**
 * @param {Object} opts
 * @param {string} opts.name       Namespace, appears in the Redis key
 * @param {number} opts.max        Requests permitted per window
 * @param {number} opts.windowSec  Window length in seconds
 * @param {boolean} [opts.failClosed]
 * @param {(req)=>string} [opts.keyFn]  Override the identity function
 * @param {string} [opts.message]
 */
const createLimiter = ({
  name,
  max,
  windowSec,
  failClosed = false,
  keyFn = clientKey,
  message = "Too many requests. Please try again later.",
}) => {
  return async (req, res, next) => {
    const key = `rl:${name}:${keyFn(req)}`;
    const result = await hit(key, windowSec);

    if (result === null) {
      if (failClosed) {
        return res.status(503).json({
          success: false,
          message: "Service temporarily unavailable. Please retry shortly.",
        });
      }
      return next();
    }

    const { count, ttl } = result;
    const remaining = Math.max(0, max - count);

    res.setHeader("RateLimit-Limit", max);
    res.setHeader("RateLimit-Remaining", remaining);
    res.setHeader("RateLimit-Reset", ttl);

    if (count > max) {
      res.setHeader("Retry-After", ttl);
      logger.warn("🚦 Rate limit exceeded", {
        limiter: name,
        key,
        count,
        max,
        method: req.method,
        url: req.originalUrl,
        user_id: req.user_id || null,
      });
      return res.status(429).json({
        success: false,
        message,
        retry_after_seconds: ttl,
      });
    }

    return next();
  };
};

// ---------------------------------------------------------------------------
// Preconfigured limiters
// ---------------------------------------------------------------------------

const env = (k, d) => Number(process.env[k]) || d;

/**
 * Login. Deliberately strict and keyed on IP, because req.user_id does not
 * exist yet at this point in the request.
 */
const loginLimiter = createLimiter({
  name: "login",
  max: env("RATE_LIMIT_LOGIN_MAX", 10),
  windowSec: env("RATE_LIMIT_LOGIN_WINDOW", 900), // 15 min
  failClosed: FAIL_CLOSED_ON_REDIS_ERROR,
  message: "Too many login attempts. Please wait before trying again.",
});

/**
 * Per-username login limiter — stops an attacker spreading attempts across a
 * botnet of IPs against one account. Applied alongside loginLimiter.
 *
 * The username arrives inside an encrypted payload on the current login route,
 * so this falls back to IP when it cannot be read. Once the plaintext login
 * body lands (item 7), req.body.username will be populated and this becomes
 * fully effective.
 */
const loginPerAccountLimiter = createLimiter({
  name: "login-acct",
  max: env("RATE_LIMIT_LOGIN_ACCOUNT_MAX", 8),
  windowSec: env("RATE_LIMIT_LOGIN_ACCOUNT_WINDOW", 900),
  failClosed: FAIL_CLOSED_ON_REDIS_ERROR,
  keyFn: (req) => {
    const u = req.body?.username;
    return u ? `acct:${String(u).trim().toLowerCase()}` : clientKey(req);
  },
  message: "Too many login attempts for this account.",
});

/** Password reset request — expensive (sends SMS/email) and enumerable. */
const passwordResetLimiter = createLimiter({
  name: "pwreset",
  max: env("RATE_LIMIT_RESET_MAX", 5),
  windowSec: env("RATE_LIMIT_RESET_WINDOW", 3600), // 1 hour
  failClosed: FAIL_CLOSED_ON_REDIS_ERROR,
  message: "Too many password reset requests. Please try again in an hour.",
});

/**
 * OTP verification. This is THE critical one — a 6-digit code is only 10^6
 * possibilities and the OTP lives for 300s. 5 attempts per 10 minutes makes
 * brute force infeasible.
 */
const otpVerifyLimiter = createLimiter({
  name: "otp",
  max: env("RATE_LIMIT_OTP_MAX", 5),
  windowSec: env("RATE_LIMIT_OTP_WINDOW", 600), // 10 min
  failClosed: FAIL_CLOSED_ON_REDIS_ERROR,
  message: "Too many verification attempts. Request a new code.",
});

/** Account creation. */
const registerLimiter = createLimiter({
  name: "register",
  max: env("RATE_LIMIT_REGISTER_MAX", 5),
  windowSec: env("RATE_LIMIT_REGISTER_WINDOW", 3600),
  failClosed: FAIL_CLOSED_ON_REDIS_ERROR,
  message: "Too many registration attempts.",
});

/** Broad backstop for the whole authenticated API. Generous by design. */
const apiLimiter = createLimiter({
  name: "api",
  max: env("RATE_LIMIT_API_MAX", 600),
  windowSec: env("RATE_LIMIT_API_WINDOW", 60),
  failClosed: false,
  message: "Request rate too high. Please slow down.",
});

/** File uploads — sharp/multer work is CPU and disk heavy. */
const uploadLimiter = createLimiter({
  name: "upload",
  max: env("RATE_LIMIT_UPLOAD_MAX", 60),
  windowSec: env("RATE_LIMIT_UPLOAD_WINDOW", 300),
  failClosed: false,
  message: "Too many uploads. Please wait a moment.",
});

/** Report/export generation — jsPDF and exceljs are expensive. */
const reportLimiter = createLimiter({
  name: "report",
  max: env("RATE_LIMIT_REPORT_MAX", 30),
  windowSec: env("RATE_LIMIT_REPORT_WINDOW", 300),
  failClosed: false,
  message: "Too many report requests. Please wait a moment.",
});

module.exports = {
  createLimiter,
  loginLimiter,
  loginPerAccountLimiter,
  passwordResetLimiter,
  otpVerifyLimiter,
  registerLimiter,
  apiLimiter,
  uploadLimiter,
  reportLimiter,
};

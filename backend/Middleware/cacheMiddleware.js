const redis = require("../Config/redis");
const { buildCacheKey } = require("./cacheKey");

/**
 * GET response cache.
 *
 * 🔧 FIX #62 — the cache key now includes the caller's ROLE. Two users in the
 * same tenant/branch but with different roles previously shared one entry, so
 * an endpoint that shapes its response by role would serve one user's view to
 * another. The key is derived entirely from guard-verified values
 * (scopedTenantId / scopedBranchId / the authenticated role), never from
 * client-supplied headers.
 *
 * 🔧 FIX #64 — res.json is NOT replaced with an async function. Previously the
 * override was `async (body) => { await redis.setEx(...); return json(body); }`,
 * which (a) made the client wait on the Redis write on every miss and (b) made
 * res.json return a Promise instead of the Response, breaking any code that
 * chained on it. The write is now fire-and-forget AFTER the response is sent,
 * and res.json keeps its normal synchronous return value.
 */
const cacheMiddleware = (ttl = 60) => {
  ttl = parseInt(ttl) || 60;

  return async (req, res, next) => {
    try {
      if (req.method !== "GET") return next();

      const key = buildCacheKey(req);

      let cachedData = null;
      try {
        cachedData = await redis.get(key);
      } catch (e) {
        console.error("Redis GET error:", e.message);
      }

      if (cachedData) {
        return res.json(
          typeof cachedData === "string" ? JSON.parse(cachedData) : cachedData,
        );
      }

      const originalJson = res.json.bind(res);

      // Keep res.json SYNCHRONOUS. Let the real json() run and return the
      // Response as normal, then persist to Redis WITHOUT awaiting.
      res.json = (body) => {
        const result = originalJson(body);
        if (res.statusCode >= 200 && res.statusCode < 300) {
          Promise.resolve()
            .then(() => redis.setEx(key, ttl, JSON.stringify(body)))
            .catch((e) => console.error("Redis SET error:", e.message));
        }
        return result;
      };

      next();
    } catch (err) {
      console.error("❌ Cache Middleware Error:", err?.message);
      next();
    }
  };
};

module.exports = cacheMiddleware;

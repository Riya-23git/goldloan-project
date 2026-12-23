/**
 * ============================================================================
 * CACHE POLICY  —  per-route TTLs instead of a flat 300s
 * ============================================================================
 *
 * THE PROBLEM THIS SOLVES  (weak-point #25)
 *
 *   Fifteen route groups shared one TTL:
 *
 *     cacheMiddleware(parseInt(process.env.REDIS_DATA_TTL) || 300)
 *
 *   One number for everything, with clearCacheMiddleware doing invalidation on
 *   writes. That is wrong in both directions at once:
 *
 *   TOO LONG for things that change constantly. A branch list cached for five
 *   minutes means an admin adds a branch, doesn't see it, adds it again.
 *   Same for user records after a role change — someone gets promoted and
 *   spends five minutes wondering why the menu hasn't updated.
 *
 *   TOO SHORT for things that essentially never change. statusType and
 *   statusTypeSub are master lookup lists — gold types, nominee relations,
 *   payment modes. They change perhaps twice a year and get hit on every
 *   single form load. Re-querying them every five minutes is pure waste.
 *
 *   And the invalidation was scope-blind: clearCacheMiddleware wiped by route
 *   prefix, so one tenant updating a branch flushed every tenant's branch
 *   cache.
 *
 * ----------------------------------------------------------------------------
 * THE POLICY
 * ----------------------------------------------------------------------------
 *   Three tiers, chosen by how often the data actually changes and how bad a
 *   stale read is:
 *
 *     VOLATILE   30s    changes constantly, staleness is confusing
 *     STANDARD  300s    the old default, kept where it was right
 *     REFERENCE  1h     master data, changes a few times a year
 *
 *   Financial routes (/payment, /loan, /audit) remain UNCACHED — that decision
 *   was already correct in index.js and is not changed here.
 */

const SECOND = 1;
const MINUTE = 60;
const HOUR = 60 * MINUTE;

// ---------------------------------------------------------------------------
// Tiers
// ---------------------------------------------------------------------------

const TTL = {
  /** Changes on nearly every user action. */
  VOLATILE: 30 * SECOND,

  /** The previous global default. Correct for most read-mostly data. */
  STANDARD: 5 * MINUTE,

  /** Master/lookup data. Changes a handful of times a year. */
  REFERENCE: 1 * HOUR,

  /** Never cache. */
  NONE: 0,
};

/**
 * Route prefix → TTL.
 *
 * Longest matching prefix wins, so a specific path can override its parent.
 * Anything unlisted falls back to DEFAULT_TTL.
 */
const CACHE_POLICY = {
  // ── Reference data — hit on every form load, changes twice a year ────────
  "/statusType": TTL.REFERENCE,
  "/statusTypeSub": TTL.REFERENCE,
  "/group": TTL.REFERENCE,
  "/ledger": TTL.REFERENCE,

  // ── Standard ────────────────────────────────────────────────────────────
  "/customer": TTL.STANDARD,
  "/gold": TTL.STANDARD,
  "/document": TTL.STANDARD,
  "/renewal": TTL.STANDARD,
  "/voucher": TTL.STANDARD,
  "/voucherentry": TTL.STANDARD,

  // ── Volatile — staleness here confuses people ───────────────────────────
  // A branch or user edit must show up immediately; five minutes of "did my
  // change save?" is worse than the extra queries.
  "/branch": TTL.VOLATILE,
  "/user": TTL.VOLATILE,
  "/tenant": TTL.VOLATILE,

  // Dashboards are expensive aggregations but people watch them update.
  "/dashboard": TTL.VOLATILE,

  // Session/telemetry reads — always want the latest.
  "/loginhistory": TTL.VOLATILE,
  "/useractivity": TTL.VOLATILE,

  // ── Never cached (enforced in index.js by simply not mounting the
  //    middleware; listed here so the intent is documented in one place) ────
  "/payment": TTL.NONE,
  "/loan": TTL.NONE,
  "/audit": TTL.NONE,
};

const DEFAULT_TTL = TTL.STANDARD;

/**
 * Resolve the TTL for a request path.
 * Longest prefix match, so "/statusTypeSub" beats "/statusType".
 *
 * @param {string} path  path relative to the /v1 mount, e.g. "/branch/getAll"
 * @returns {number} seconds; 0 means do not cache
 */
const ttlFor = (path) => {
  let best = null;
  for (const prefix of Object.keys(CACHE_POLICY)) {
    if (path.startsWith(prefix)) {
      if (best === null || prefix.length > best.length) best = prefix;
    }
  }
  return best === null ? DEFAULT_TTL : CACHE_POLICY[best];
};

/**
 * Drop-in replacement for `cacheMiddleware(300)`.
 *
 * Usage in index.js:
 *   const { policyCache } = require("./Middleware/CachePolicy");
 *   ...
 *   policyCache(cacheMiddleware),
 *
 * Wraps the existing cacheMiddleware factory rather than reimplementing it,
 * so the Redis logic and the scoped key derivation stay in one place.
 *
 * @param {Function} cacheMiddlewareFactory  the existing (ttl) => middleware
 */
const policyCache = (cacheMiddlewareFactory) => {
  // Build one middleware instance per distinct TTL, not per request.
  const instances = new Map();

  const forTtl = (ttl) => {
    if (!instances.has(ttl)) instances.set(ttl, cacheMiddlewareFactory(ttl));
    return instances.get(ttl);
  };

  return (req, res, next) => {
    // Same bug as Middleware/RequireRole.js had: req.path has the mount prefix
    // STRIPPED by Express, so ttlFor(req.path) never matched a policy key and
    // every route silently fell back to DEFAULT_TTL — leaving the flat-300s
    // behaviour this module exists to replace.
    const fullPath = (req.baseUrl || "") + (req.path || "");
    const scopedPath = fullPath.replace(/^\/v1/, "") || "/";

    const ttl = ttlFor(scopedPath);
    if (ttl <= 0) return next(); // explicitly uncached
    return forTtl(ttl)(req, res, next);
  };
};

module.exports = {
  TTL,
  CACHE_POLICY,
  DEFAULT_TTL,
  ttlFor,
  policyCache,
};

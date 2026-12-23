// src/Middleware/clearCacheMiddleware.js
const { redisClient } = require("../Config/redis");
const { buildInvalidationPattern } = require("./cacheKey");

/**
 * Invalidate GET caches after a successful write.
 *
 * 🔧 FIX #61 — invalidation used to run BEFORE the router, so it purged keys and
 * THEN the mutation happened. Any concurrent GET in that window re-cached the
 * PRE-write state and served it for the whole TTL. It also purged on requests
 * that later failed validation. The purge now runs on res 'finish' and ONLY for
 * a 2xx response, so the cache is cleared strictly AFTER the write has been
 * committed and confirmed successful.
 *
 * 🔧 FIX #63 — the tenant/branch used for the invalidation pattern come ONLY
 * from guard-verified fields (req.tenant_id / req.scopedTenantId), never from
 * req.headers["x-tenant-id"] / ["x-branch-id"]. The header fallbacks that
 * cacheMiddleware was hardened against are removed from this path too.
 */
const clearCacheMiddleware = (req, res, next) => {
  // Only writes invalidate.
  if (!["POST", "PUT", "DELETE", "PATCH"].includes(req.method)) {
    return next();
  }

  res.on("finish", () => {
    // #61 — only invalidate after a successful (2xx) write.
    if (res.statusCode < 200 || res.statusCode >= 300) return;

    // #63 — guard-verified scope only. No header fallbacks.
    const tenantId = req.scopedTenantId ?? req.tenant_id ?? "global";
    const branchId = req.scopedBranchId ?? req.branch_id ?? null;
    const model = (req.baseUrl || "").replace("/v1/", "").split("/")[0];

    (async () => {
      try {
        let totalDeleted = 0;

        if (model === "tenant") {
          // A tenant change can affect the tenant view and every branch under it.
          totalDeleted += await clearKeysByPattern(
            redisClient,
            buildInvalidationPattern({ model: "tenant", tenant: tenantId }),
          );
          totalDeleted += await clearKeysByPattern(
            redisClient,
            buildInvalidationPattern({ model: "branch", tenant: tenantId }),
          );
        } else if (model === "branch" && branchId) {
          totalDeleted += await clearKeysByPattern(
            redisClient,
            buildInvalidationPattern({
              model: "branch",
              tenant: tenantId,
              branch: branchId,
            }),
          );
        } else {
          const effectiveBranch = branchId ?? null; // wildcard when unknown
          totalDeleted += await clearKeysByPattern(
            redisClient,
            buildInvalidationPattern({
              model,
              tenant: tenantId,
              branch: effectiveBranch,
            }),
          );
        }

        if (process.env.DEBUG_CACHE === "true") {
          console.log(
            `✨ Cache invalidated after ${req.method} ${model}: ${totalDeleted} keys`,
          );
        }
      } catch (err) {
        console.error("❌ Cache clear error:", err?.message || err);
      }
    })();
  });

  next();
};

// =================================================================
// Safe key deletion using SCAN (non-blocking vs KEYS).
// =================================================================
async function clearKeysByPattern(client, pattern, batchSize = 100) {
  if (!pattern) return 0;
  let cursor = "0";
  let totalDeleted = 0;
  try {
    do {
      const [nextCursor, keys] = await client.scan(
        cursor,
        "MATCH",
        pattern,
        "COUNT",
        batchSize,
      );
      cursor = nextCursor;
      if (keys?.length > 0) {
        totalDeleted += await client.del(...keys);
      }
    } while (cursor !== "0");
    return totalDeleted;
  } catch (err) {
    console.error(`❌ Error clearing pattern "${pattern}":`, err?.message);
    return totalDeleted;
  }
}

clearCacheMiddleware.clearTenantCache = async (client, tenantId) => {
  if (!tenantId) return { tenant: 0, branch: 0 };
  try {
    const tenant = await clearKeysByPattern(
      client,
      buildInvalidationPattern({ model: "tenant", tenant: tenantId }),
    );
    const branch = await clearKeysByPattern(
      client,
      buildInvalidationPattern({ model: "branch", tenant: tenantId }),
    );
    return { tenant, branch };
  } catch (err) {
    return { tenant: 0, branch: 0, error: err.message };
  }
};

module.exports = clearCacheMiddleware;

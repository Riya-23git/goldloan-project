/**
 * Single source of truth for cache-key shape, shared by cacheMiddleware (read)
 * and clearCacheMiddleware (invalidate). If these two ever disagree, writes
 * stop invalidating reads — so they MUST come from here.
 *
 * Shape:
 *   cache:GET:v1:{model}:{tenant}:{branch}:{role}:{path}:{query}
 *
 * All scope values come from guard-verified fields set by TenantGuard /
 * auth middleware — never from client headers (#63).
 */

const CACHE_PREFIX = "cache:GET:v1";

/** Role that shapes a response; falls back to a stable literal, never a header. */
function resolveRole(req) {
  return (
    req.user?.role ||
    req.auth?.role ||
    req.role ||
    "norole"
  );
}

function resolveTenant(req) {
  return req.scopedTenantId ?? req.tenant_id ?? "global";
}

function resolveBranch(req) {
  return req.scopedBranchId ?? req.branch_id ?? "global";
}

function resolveModel(req) {
  // req.baseUrl is like "/v1/customer"
  const parts = (req.baseUrl || "").split("/");
  return parts[2] || "unknown";
}

/** Build the full cache key for a GET request. */
function buildCacheKey(req) {
  const tenant = resolveTenant(req);
  const branch = resolveBranch(req);
  const role = resolveRole(req);
  const model = resolveModel(req);
  const query = JSON.stringify(req.query || {});
  return `${CACHE_PREFIX}:${model}:${tenant}:${branch}:${role}:${req.path}:${query}`;
}

/**
 * Glob pattern that matches EVERY role/path/query entry for a model+scope, used
 * for invalidation. Because role now sits between branch and path, the pattern
 * must wildcard it: ...:{branch}:*.
 */
function buildInvalidationPattern({ model, tenant, branch }) {
  const t = tenant ?? "*";
  const b = branch ?? "*";
  return `${CACHE_PREFIX}:${model}:${t}:${b}:*`;
}

module.exports = {
  CACHE_PREFIX,
  buildCacheKey,
  buildInvalidationPattern,
  resolveRole,
  resolveTenant,
  resolveBranch,
  resolveModel,
};

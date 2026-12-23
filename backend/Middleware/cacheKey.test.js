const assert = require("assert");
const {
  buildCacheKey,
  buildInvalidationPattern,
  resolveRole,
} = require("./cacheKey");

let pass = 0, fail = 0;
const check = (name, cond, detail = "") => {
  if (cond) { console.log(`✓ ${name}`); pass++; }
  else { console.log(`✗ ${name} ${detail}`); fail++; }
};

const baseReq = (over = {}) => ({
  method: "GET",
  baseUrl: "/v1/customer",
  path: "/list",
  query: { page: 1 },
  scopedTenantId: 5,
  scopedBranchId: 2,
  user: { role: "OPERATOR" },
  headers: { "x-tenant-id": "999", "x-branch-id": "888" },
  ...over,
});

// #62 — role is part of the key
const opKey = buildCacheKey(baseReq());
const adminKey = buildCacheKey(baseReq({ user: { role: "ADMIN" } }));
check("#62 role is included in the key", opKey.includes("OPERATOR"));
check("#62 different roles → different keys", opKey !== adminKey, `${opKey} vs ${adminKey}`);

// #63 — header values never appear in the key (scoped IDs win, headers ignored)
check("#63 key uses scoped tenant, not x-tenant-id header", opKey.includes(":5:") && !opKey.includes("999"));
check("#63 key uses scoped branch, not x-branch-id header", opKey.includes(":2:") && !opKey.includes("888"));

// role fallback is a literal, never a header
const noRole = buildCacheKey(baseReq({ user: undefined, role: undefined, auth: undefined }));
check("role falls back to 'norole' literal (not a header)", noRole.includes("norole") && !noRole.includes("999"));

// invalidation pattern wildcards the role slot so it clears ALL roles
const pattern = buildInvalidationPattern({ model: "customer", tenant: 5, branch: 2 });
check("invalidation pattern targets model+scope", pattern === "cache:GET:v1:customer:5:2:*", pattern);
check("invalidation pattern would match every role's entry", opKey.startsWith("cache:GET:v1:customer:5:2:") && pattern.endsWith(":*"));

console.log(`\nRESULT: ${pass} passed, ${fail} failed`);
process.exit(fail === 0 ? 0 : 1);

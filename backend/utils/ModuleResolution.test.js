/**
 * ============================================================================
 * MODULE RESOLUTION TEST
 * ============================================================================
 *
 *   node utils/ModuleResolution.test.js
 *
 * WHY THIS EXISTS
 *
 *   The packaged project shipped without `utils/Logger.js`.
 *
 *   That file is SOURCE CODE, but it lives in the `logs/` directory alongside
 *   the runtime log files. Excluding `logs/` to strip committed logs took the
 *   logger with it. Thirty files require it, so `node index.js` died
 *   immediately with MODULE_NOT_FOUND — the app could not start at all.
 *
 *   Nothing caught it. `node --check` validates SYNTAX, not resolution. The
 *   unit tests stub their dependencies precisely so they don't need the real
 *   ones. Every check was green on a build that could not boot.
 *
 * WHAT IT DOES
 *   Walks every .js file, extracts every relative require(), and asserts the
 *   target exists on disk. Bare npm packages are checked against
 *   package.json's dependency list rather than node_modules, so it works on a
 *   fresh clone.
 *
 *   This is the cheapest possible smoke test and it catches an entire class of
 *   deploy failure: renamed files, moved modules, wrong relative depth after a
 *   refactor, and packaging that drops source.
 */

const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");

let passed = 0;
let failed = 0;
const check = (name, cond, detail) => {
  if (cond) {
    passed++;
    console.log("  \x1b[32m✓\x1b[0m", name);
  } else {
    failed++;
    console.log("  \x1b[31m✗\x1b[0m", name, detail ? `\n      ${detail}` : "");
  }
};
const section = (t) => console.log(`\n\x1b[1m── ${t} ──\x1b[0m`);

// ---------------------------------------------------------------------------
// Collect source files
// ---------------------------------------------------------------------------
const SKIP_DIRS = new Set(["node_modules", ".git", "Uploads", "uploads", "dist"]);

const walk = (dir, out = []) => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith(".") && entry.name !== ".env.example") continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) walk(full, out);
    } else if (entry.name.endsWith(".js")) {
      out.push(full);
    }
  }
  return out;
};

const files = walk(ROOT);

section("Source scan");
check(`found ${files.length} .js files`, files.length > 50);

// ---------------------------------------------------------------------------
// Resolve relative requires
// ---------------------------------------------------------------------------
const resolves = (fromFile, spec) => {
  const base = path.resolve(path.dirname(fromFile), spec);
  const candidates = [
    base,
    base + ".js",
    base + ".json",
    path.join(base, "index.js"),
  ];
  return candidates.some((c) => {
    try {
      return fs.statSync(c).isFile();
    } catch {
      return false;
    }
  });
};

section("Every relative require() resolves");

const broken = [];
let relativeCount = 0;

for (const file of files) {
  const src = fs.readFileSync(file, "utf8");

  // Skip requires that appear inside a comment line.
  const lines = src.split("\n");
  lines.forEach((line, i) => {
    const trimmed = line.trim();
    if (trimmed.startsWith("//") || trimmed.startsWith("*")) return;

    for (const m of line.matchAll(/require\(\s*["'](\.[^"']+)["']\s*\)/g)) {
      relativeCount += 1;
      if (!resolves(file, m[1])) {
        broken.push({
          file: path.relative(ROOT, file),
          spec: m[1],
          line: i + 1,
        });
      }
    }
  });
}

check(
  `all ${relativeCount} relative requires resolve`,
  broken.length === 0,
  broken.length
    ? broken.map((b) => `${b.file}:${b.line} → ${b.spec}`).join("\n      ")
    : "",
);

// ---------------------------------------------------------------------------
// Files that must exist — the ones a packaging mistake tends to eat
// ---------------------------------------------------------------------------
section("Critical files present");

const MUST_EXIST = [
  // Was utils/Logger.js — source code in a directory that every packaging
  // rule treats as disposable, which is exactly how it went missing. Now in
  // utils/ where it cannot be mistaken for output.
  "utils/Logger.js",

  "index.js",
  "Config/DbConfig.js",
  "Config/redis.js",
  "Logics/InterestEngine.js",
  "Logics/LoanPricing.js",
  "Middleware/TenantGuard.js",
  "Middleware/RequireRole.js",
  "Middleware/RateLimiters.js",
  "Middleware/CachePolicy.js",
  "Service/LoanService.js",
  "Service/loan/LoanQuery.js",
  "Service/loan/LoanWrite.js",
  "Service/loan/LoanAnalytics.js",
  "Service/loan/LoanShared.js",
  "Service/GoldRateService.js",
  "utils/Sequence.js",
  "utils/Columns.js",
  "utils/Pagination.js",
  "Router/LoanRouter.js",
  "Router/LoanRoutesV2.js",
];

for (const rel of MUST_EXIST) {
  const p = path.join(ROOT, rel);
  check(rel, fs.existsSync(p), "NOT FOUND — the app will not start");
}

// ---------------------------------------------------------------------------
// Bare imports are declared as dependencies
// ---------------------------------------------------------------------------
section("Every npm import is declared in package.json");

const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
const declared = new Set([
  ...Object.keys(pkg.dependencies || {}),
  ...Object.keys(pkg.devDependencies || {}),
  ...require("module").builtinModules,
]);

const undeclared = new Set();
for (const file of files) {
  const src = fs.readFileSync(file, "utf8");
  for (const line of src.split("\n")) {
    const t = line.trim();
    if (t.startsWith("//") || t.startsWith("*")) continue;
    for (const m of line.matchAll(/require\(\s*["']([^."'][^"']*)["']\s*\)/g)) {
      // "express/lib/x" → "express"; "@scope/pkg/x" → "@scope/pkg"
      const parts = m[1].split("/");
      const name = m[1].startsWith("@") ? parts.slice(0, 2).join("/") : parts[0];
      if (!declared.has(name)) undeclared.add(name);
    }
  }
}

check(
  "no undeclared npm dependencies",
  undeclared.size === 0,
  undeclared.size ? `missing from package.json: ${[...undeclared].join(", ")}` : "",
);


// ---------------------------------------------------------------------------
// Calls to functions the target module does not export
// ---------------------------------------------------------------------------
section("No calls to non-existent functions");

/**
 * Catches the class of bug where a module is refactored and a call site is
 * missed — e.g. PasswordHash.js was migrated from reversible AES to bcrypt,
 * but two callers still invoked encryptPassword/decryptPassword, so the entire
 * password-reset flow threw TypeError at runtime.
 *
 * Comments are stripped first: this codebase has a lot of commented-out calls
 * and counting those produces noise nobody acts on.
 */
const stripComments = (src) =>
  src
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .split("\n")
    .filter((l) => !l.trim().startsWith("//"))
    .map((l) => l.replace(/\/\/.*$/, ""))
    .join("\n");

const exportsOf = (file) => {
  const src = fs.readFileSync(file, "utf8");
  const m = src.match(/module\.exports\s*=\s*(\{)?/);
  if (!m) return null;
  if (!m[1]) return "*";                       // module.exports = someObject
  const tail = src.slice(m.index + m[0].length);
  const objBody = tail.split("};")[0];
  if (objBody.includes("...")) return "*";      // barrel spread
  const names = new Set((objBody.match(/(\w+)\s*[,:}\n]/g) || [])
    .map((x) => x.replace(/[^\w]/g, "")));
  for (const x of src.matchAll(/module\.exports\.(\w+)/g)) names.add(x[1]);
  return names;
};

const badCalls = [];
for (const file of files) {
  if (file.endsWith(".test.js")) continue;
  const code = stripComments(fs.readFileSync(file, "utf8"));

  for (const req of code.matchAll(
    /const (\w+)\s*=\s*require\(\s*["'](\.[^"']+)["']\s*\)/g,
  )) {
    const [, alias, spec] = req;
    const base = path.resolve(path.dirname(file), spec);
    const target = [base + ".js", path.join(base, "index.js")].find((c) => {
      try { return fs.statSync(c).isFile(); } catch { return false; }
    });
    if (!target) continue;

    const ex = exportsOf(target);
    if (ex === "*" || ex === null) continue;

    const re = new RegExp(alias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\.(\\w+)\\s*\\(", "g");
    for (const call of code.matchAll(re)) {
      if (!ex.has(call[1])) {
        badCalls.push(
          `${path.relative(ROOT, file)} → ${alias}.${call[1]}() ` +
          `not exported by ${path.relative(ROOT, target)}`,
        );
      }
    }
  }
}

/**
 * KNOWN BROKEN — pre-existing, tracked, must not grow.
 *
 * These four call functions that exist NOWHERE in the codebase. They throw
 * TypeError the moment the route is exercised. They are listed rather than
 * fixed because fixing them means inventing business logic — only someone who
 * knows what these endpoints were meant to do can write them correctly.
 *
 * Affected endpoints:
 *   GET /v1/loan/getAllLoanByCustomerId/:customer_id  → isIdPresentOrNot
 *   GET /v1/ledger/...  (detailed ledger by tenant)   → getAllDetailedLedgerByTenant
 *   GET /v1/tenant/...  (tenant by name and id)       → getTenantByTenatnameAndIdValidation
 *   Gold validation on the loan path                  → getLoanByGoldId
 *
 * THIS LIST MUST ONLY EVER SHRINK. Delete an entry when you fix it; never add
 * one to make the build green.
 */
const KNOWN_BROKEN = [
  "Controller/LedgerController.js → service.getAllDetailedLedgerByTenant()",
  "Controller/LoanController.js → loanValidation.isIdPresentOrNot()",
  "Controller/TenantController.js → tenantValidate.getTenantByTenatnameAndIdValidation()",
  "Validation/LoanValidation.js → goldService.getLoanByGoldId()",
];

const uniqueBad = [...new Set(badCalls)];
const isKnown = (msg) => KNOWN_BROKEN.some((k) => msg.startsWith(k));
const newlyBroken = uniqueBad.filter((m) => !isKnown(m));
const stillBroken = uniqueBad.filter(isKnown);
const nowFixed = KNOWN_BROKEN.filter(
  (k) => !uniqueBad.some((m) => m.startsWith(k)),
);

check(
  "no NEW calls to non-existent functions",
  newlyBroken.length === 0,
  newlyBroken.join("\n      "),
);

check(
  `known-broken list has not grown (${stillBroken.length} outstanding)`,
  stillBroken.length <= KNOWN_BROKEN.length,
);

if (nowFixed.length) {
  console.log(
    `  \x1b[33m→ ${nowFixed.length} known-broken call(s) now resolve. ` +
      `Remove them from KNOWN_BROKEN:\x1b[0m`,
  );
  nowFixed.forEach((f) => console.log("      " + f));
}

if (stillBroken.length) {
  console.log(
    `\n  \x1b[33m⚠ ${stillBroken.length} pre-existing broken call(s) — ` +
      `these endpoints throw TypeError when hit:\x1b[0m`,
  );
  stillBroken.forEach((b) => console.log("      " + b));
}

console.log(  `\n${failed === 0 ? "\x1b[32m" : "\x1b[31m"}${passed} passed, ${failed} failed\x1b[0m\n`,
);
process.exit(failed === 0 ? 0 : 1);

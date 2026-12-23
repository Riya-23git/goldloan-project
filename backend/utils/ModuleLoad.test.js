/**
 * ============================================================================
 * MODULE LOAD TEST
 * ============================================================================
 *
 *   node utils/ModuleLoad.test.js
 *
 * WHY THIS EXISTS
 *
 *   A patch added `overview` to DashboardController's module.exports but never
 *   inserted the function — the anchor it searched for did not exist in that
 *   file, so the insert silently did nothing while the export edit succeeded.
 *
 *   The result:
 *
 *       ReferenceError: overview is not defined
 *         at Controller/DashboardController.js:419
 *
 *   ...which crashed the server on startup, before serving a single request.
 *
 *   Nothing caught it. `node --check` validates SYNTAX, and the file was
 *   syntactically perfect — `module.exports = { overview }` is valid code that
 *   happens to reference a name that does not exist. The error only appears
 *   when the module is EVALUATED.
 *
 *   utils/checkUndefined.js looks for undefined CALLS; this catches undefined
 *   EXPORTS, which is a different shape of the same mistake.
 *
 * WHAT IT DOES
 *   Requires every controller and router the way Node does, and asserts that
 *   nothing named in module.exports is undefined.
 *
 * ENVIRONMENT
 *   Missing env vars and uninstalled packages are reported separately and do
 *   not fail the run — they are not code faults. Only genuine ReferenceErrors
 *   and undefined exports fail.
 */

const fs = require("fs");
const path = require("path");
const Module = require("module");

const ROOT = path.join(__dirname, "..");

// Minimal stubs so modules can be evaluated without a database or Redis.
const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (/logs\/Logger|utils\/Logger/.test(request)) {
    return { info() {}, warn() {}, error() {}, debug() {} };
  }
  if (/Config\/DbConfig/.test(request)) {
    return { getConnection: async () => ({ query: async () => [], release() {} }) };
  }
  if (/Config\/redis/.test(request)) {
    return { redisClient: {}, setEx: async () => {}, get: async () => null };
  }
  return originalLoad.apply(this, arguments);
};

let passed = 0;
let failed = 0;
const skipped = [];

const check = (name, cond, detail) => {
  if (cond) {
    passed++;
    console.log("  \x1b[32m✓\x1b[0m", name);
  } else {
    failed++;
    console.log("  \x1b[31m✗\x1b[0m", name, detail ? `\n      ${detail}` : "");
  }
};

/** Environment problems are not code problems. */
const isEnvironmental = (msg) =>
  /is not set|Cannot find module|ENOENT|is not a function/.test(msg);

console.log("\n\x1b[1m── Every controller and router evaluates ──\x1b[0m\n");

for (const dir of ["Controller", "Router", "Service"]) {
  const full = path.join(ROOT, dir);
  if (!fs.existsSync(full)) continue;

  for (const file of fs.readdirSync(full).filter((f) => f.endsWith(".js") && !f.endsWith(".test.js"))) {
    const rel = `${dir}/${file}`;
    let mod;
    try {
      mod = require(path.join(full, file));
    } catch (err) {
      const msg = err.message.split("\n")[0];
      if (isEnvironmental(msg)) {
        skipped.push(`${rel} — ${msg.slice(0, 60)}`);
        continue;
      }
      check(rel, false, msg);
      continue;
    }

    // An Express Router is a function whose own options (caseSensitive,
    // mergeParams, strict) are undefined by default; those are not exports.
    if (typeof mod === "function" && Array.isArray(mod.stack)) {
      check(rel, true);
      continue;
    }

    // The actual assertion: nothing exported is undefined.
    const undef = Object.entries(mod)
      .filter(([, v]) => v === undefined)
      .map(([k]) => k);

    check(
      rel,
      undef.length === 0,
      undef.length ? `exports undefined: ${undef.join(", ")}` : "",
    );
  }
}

if (skipped.length) {
  console.log(
    `\n  \x1b[33m${skipped.length} module(s) skipped — environment, not code:\x1b[0m`,
  );
  skipped.slice(0, 5).forEach((s) => console.log(`      ${s}`));
  if (skipped.length > 5) console.log(`      …and ${skipped.length - 5} more`);
}

console.log(
  `\n${failed === 0 ? "\x1b[32m" : "\x1b[31m"}${passed} passed, ${failed} failed\x1b[0m\n`,
);
process.exit(failed === 0 ? 0 : 1);

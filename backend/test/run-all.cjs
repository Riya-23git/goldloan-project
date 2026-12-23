#!/usr/bin/env node
/**
 * Aggregating test runner (#71).
 *
 * The old `npm test` was eleven `node x.test.js && node y.test.js && …`
 * invocations. Because `&&` short-circuits, the FIRST failing suite stopped the
 * whole run — a "green" result only proved that everything up to the first
 * failure passed, and a single break hid every suite after it.
 *
 * This runner executes EVERY suite regardless of individual failures, captures
 * each one's exit code and output, and prints a summary at the end. It exits
 * non-zero if any suite failed, so CI still fails correctly — but you see the
 * full picture, not just the first break.
 *
 * It does not add a heavyweight framework; the suites are plain assertion files
 * that exit non-zero on failure. For richer isolation you can also run them
 * under Node's built-in runner: `node --test` (Node 18+).
 */

const { execFileSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");

// Discover *.test.js files (excluding node_modules and the integration dir,
// which needs a live DB and is run separately).
function findTests(dir, acc = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === "integration") continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) findTests(full, acc);
    else if (entry.name.endsWith(".test.js")) acc.push(full);
  }
  return acc;
}

const tests = findTests(ROOT).sort();
const results = [];

for (const file of tests) {
  const rel = path.relative(ROOT, file);
  try {
    const out = execFileSync("node", [file], {
      cwd: ROOT,
      encoding: "utf8",
      env: {
        ...process.env,
        JWT_SECRET: process.env.JWT_SECRET || "test_jwt_secret",
        SESSION_SECRET: process.env.SESSION_SECRET || "test_session_secret_x",
        USE_REDIS: process.env.USE_REDIS || "false",
        AADHAAR_ENC_KEY: process.env.AADHAAR_ENC_KEY || "a".repeat(64),
      },
      stdio: ["ignore", "pipe", "pipe"],
    });
    // Pull the suite's own "N passed, M failed" line if present.
    const m = out.match(/(\d+)\s+passed,\s+(\d+)\s+failed/i);
    results.push({ rel, ok: true, summary: m ? m[0] : "passed" });
  } catch (e) {
    const out = (e.stdout || "") + (e.stderr || "");
    const m = out.match(/(\d+)\s+passed,\s+(\d+)\s+failed/i);
    results.push({
      rel,
      ok: false,
      summary: m ? m[0] : "FAILED (non-zero exit)",
      detail: out.split("\n").slice(-8).join("\n"),
    });
  }
}

console.log("\n" + "=".repeat(60));
console.log("TEST SUMMARY");
console.log("=".repeat(60));
let failed = 0;
for (const r of results) {
  const mark = r.ok ? "✓" : "✗";
  console.log(`${mark} ${r.rel.padEnd(42)} ${r.summary}`);
  if (!r.ok) {
    failed++;
    if (r.detail) console.log(r.detail.replace(/^/gm, "    "));
  }
}
console.log("=".repeat(60));
console.log(
  `${results.length - failed}/${results.length} suites passed` +
    (failed ? `, ${failed} FAILED` : ""),
);
console.log("=".repeat(60));

process.exit(failed === 0 ? 0 : 1);

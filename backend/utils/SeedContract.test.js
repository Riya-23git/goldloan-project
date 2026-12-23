/**
 * ============================================================================
 * SEED CONTRACT TEST
 * ============================================================================
 *
 *   node utils/SeedContract.test.js
 *
 * WHY THIS EXISTS
 *
 *   PaymentService, RenewalService and LoanWrite post double-entry vouchers by
 *   looking ledgers up BY NAME:
 *
 *       getLedgerByTenantAndLedgerName(tenant_id, "INTEREST")
 *
 *   The seed created ledgers called "Interest Received", "Gold Loan Principal"
 *   and so on — readable names that match nothing. The lookup returned
 *   undefined, ledger_code came back undefined, and every payment failed with
 *   "ledger_code is required" from inside a rolled-back transaction.
 *
 *   Nothing could catch that. It is not a schema error, not a syntax error,
 *   and not a missing column — it is an agreement between a seed file and a
 *   string literal three services away, with nothing connecting them.
 *
 * WHAT IT DOES
 *   Extracts the names the code looks up, extracts the names the seed creates,
 *   and asserts the first set is contained in the second.
 *
 * IF THIS FAILS
 *   Either add the missing row to the seed, or change the string in the
 *   service. Do not "fix" it by renaming a ledger a branch is already using —
 *   its voucher history is keyed to the old name.
 */

const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const SEED = [
  path.join(ROOT, "..", "migrations", "FRESH_INSTALL.sql"),
  path.join(ROOT, "migrations", "FRESH_INSTALL.sql"),
].find((p) => fs.existsSync(p));

if (!SEED) {
  console.log("\n\x1b[33m⚠ FRESH_INSTALL.sql not found — skipping.\x1b[0m\n");
  process.exit(0);
}

let passed = 0;
let failed = 0;
const check = (name, cond, detail) => {
  if (cond) { passed++; console.log("  \x1b[32m✓\x1b[0m", name); }
  else { failed++; console.log("  \x1b[31m✗\x1b[0m", name, detail ? `\n      ${detail}` : ""); }
};

/* ── What the code asks for ──────────────────────────────────────────────── */
const wantedLedgers = new Set();
const wantedVoucherTypes = new Set();

const walk = (dir) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === "node_modules" || e.name.startsWith(".")) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { walk(p); continue; }
    if (!e.name.endsWith(".js") || e.name.endsWith(".test.js")) continue;

    const src = fs.readFileSync(p, "utf8");
    for (const m of src.matchAll(/createVoucher\(\s*"([A-Za-z_ ]+)"/g)) {
      wantedLedgers.add(m[1].toUpperCase());
    }
    for (const m of src.matchAll(/getLedgerByTenantAndLedgerName\(\s*[\w.]+\s*,\s*"([^"]+)"/g)) {
      wantedLedgers.add(m[1].toUpperCase());
    }
    for (const m of src.matchAll(/getVoucherTypeByTenantAndVoucherType\(\s*[\w.]+\s*,\s*\n?\s*"([^"]+)"/g)) {
      wantedVoucherTypes.add(m[1].toUpperCase());
    }
  }
};
walk(path.join(ROOT, "Service"));

/* ── What the seed creates ───────────────────────────────────────────────── */
const seed = fs.readFileSync(SEED, "utf8")
  .split("\n")
  .filter((l) => !l.trim().startsWith("--"))
  .join("\n");

const seededLedgers = new Set(
  [...seed.matchAll(/INSERT INTO `ledger_details`[\s\S]*?;/g)]
    .flatMap((b) => [...b[0].matchAll(/\(\s*\d+\s*,\s*\d+\s*,\s*'([^']+)'/g)])
    .map((m) => m[1].toUpperCase()),
);

const seededVoucherTypes = new Set(
  [...seed.matchAll(/INSERT INTO `voucher_types`[\s\S]*?;/g)]
    .flatMap((b) => [...b[0].matchAll(/\(\s*\d+\s*,\s*\d+\s*,\s*'([^']+)'/g)])
    .map((m) => m[1].toUpperCase()),
);

console.log("\n\x1b[1m── Seed satisfies what the code looks up ──\x1b[0m\n");
console.log(`  code wants ${wantedLedgers.size} ledger(s), seed creates ${seededLedgers.size}`);
console.log(`  code wants ${wantedVoucherTypes.size} voucher type(s), seed creates ${seededVoucherTypes.size}\n`);

const missingL = [...wantedLedgers].filter((n) => !seededLedgers.has(n));
const missingV = [...wantedVoucherTypes].filter((n) => !seededVoucherTypes.has(n));

check(
  "every ledger the services look up exists in the seed",
  missingL.length === 0,
  missingL.length ? `missing: ${missingL.join(", ")}` : "",
);
check(
  "every voucher type the services look up exists in the seed",
  missingV.length === 0,
  missingV.length ? `missing: ${missingV.join(", ")}` : "",
);

console.log(
  `\n${failed === 0 ? "\x1b[32m" : "\x1b[31m"}${passed} passed, ${failed} failed\x1b[0m\n`,
);
process.exit(failed === 0 ? 0 : 1);

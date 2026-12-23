#!/usr/bin/env node
/**
 * ============================================================================
 * SQL COLUMN TEST
 * ============================================================================
 *
 *   node utils/SqlColumns.test.js
 *
 * WHY THIS EXISTS
 *
 *   Queries in this codebase have repeatedly named columns that do not exist:
 *
 *     document.document_name   →  the table has only `document_file`
 *     user.full_name           →  first_name + last_name
 *     statustype.tenant_id     →  the column is absent entirely
 *     branch.phone_number      →  the column is `phone`
 *
 *   Every one produced ERROR 1054 at runtime, on a screen a clerk had already
 *   opened. None was caught by anything: `node --check` validates syntax, the
 *   unit tests stub the database, and a SQL string is just a string until it
 *   reaches MariaDB.
 *
 *   utils/Columns.test.js does this for the projection constants. This does it
 *   for SQL written inline in service files, which is where most of it lives.
 *
 * HOW IT WORKS
 *   Parses CREATE TABLE out of the schema dump, then walks every .js file
 *   looking for `alias.column` references inside template literals that
 *   contain SQL, resolving aliases from the FROM/JOIN clauses.
 *
 * LIMITATIONS — read these before trusting a pass
 *   Output aliases (`SUM(x) AS total`) and CTE names are skipped, so a genuine
 *   typo inside one will not be caught. It finds the common case: a real table
 *   referenced with a column name that is not on it.
 */

const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");

/**
 * Order matters. `schema/current.sql` should be a dump of the LIVE database,
 * taken after migrations. The files in the project root are the ORIGINAL
 * pre-migration schema and will report migrated columns (renewal_tenure, for
 * one) as missing.
 *
 * Refresh it with:
 *   mysqldump -u root -p --no-data goldloan > schema/current.sql
 */
const DUMP = [
  path.join(ROOT, "schema", "current.sql"),
  path.join(ROOT, "..", "schema", "current.sql"),
  path.join(ROOT, "..", "goldloan.sql"),
  path.join(ROOT, "..", "GL-DML-180726.sql"),
].find((p) => fs.existsSync(p));

if (!DUMP) {
  console.log(
    "\n\x1b[33m⚠ Schema dump not found — skipping.\x1b[0m\n" +
      "  This test needs the .sql dump to verify column names.\n",
  );
  process.exit(0);
}

/* ── Parse the schema ────────────────────────────────────────────────────── */
const sql = fs.readFileSync(DUMP, "utf8").replace(/\r/g, "");
const schema = {};
for (const m of sql.matchAll(
  /CREATE TABLE (?:IF NOT EXISTS )?`([a-z_0-9]+)`\s*\(([\s\S]*?)\n\)/gi,
)) {
  const cols = new Set();
  for (const line of m[2].split("\n")) {
    const c = line.match(/^\s+`([a-z_0-9]+)`\s+[a-z]/i);   // /i — types may be upper or lower case
    if (c) cols.add(c[1]);
  }
  schema[m[1]] = cols;
}

/* ── Walk the source ─────────────────────────────────────────────────────── */
const SKIP = new Set(["node_modules", ".git"]);
const files = [];
(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name.startsWith(".")) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (!SKIP.has(e.name)) walk(p); }
    else if (e.name.endsWith(".js") && !e.name.endsWith(".test.js")) files.push(p);
  }
})(ROOT);

let passed = 0;
let failed = 0;
const findings = [];

for (const file of files) {
  const src = fs.readFileSync(file, "utf8");

  // Only look inside template literals that smell like SQL.
  for (const lit of src.match(/`[^`]*`/g) || []) {
    if (!/\bFROM\s+`?[a-z_]/i.test(lit) && !/\bJOIN\s+`?[a-z_]/i.test(lit)) continue;

    // alias -> table
    const alias = {};
    for (const m of lit.matchAll(/\b(?:FROM|JOIN)\s+`?([a-z_0-9]+)`?\s+(?:AS\s+)?([a-z][a-z0-9]{0,3})\b/gi)) {
      const t = m[1].toLowerCase();
      if (schema[t] && !/^(on|where|group|order|set|as|inner|left|join)$/i.test(m[2])) {
        alias[m[2].toLowerCase()] = t;
      }
    }
    if (!Object.keys(alias).length) continue;

    // Output aliases must not be mistaken for columns.
    const outputs = new Set(
      [...lit.matchAll(/\bAS\s+`?([a-z_0-9]+)`?/gi)].map((m) => m[1].toLowerCase()),
    );

    for (const m of lit.matchAll(/\b([a-z][a-z0-9]{0,3})\.`?([a-z_0-9]+)`?/g)) {
      const a = m[1].toLowerCase();
      const c = m[2].toLowerCase();
      if (!alias[a] || outputs.has(c)) continue;
      if (!schema[alias[a]].has(c)) {
        findings.push(
          `${path.relative(ROOT, file)} → ${alias[a]}.${c} does not exist  [1054]`,
        );
      }
    }
  }
}

const unique = [...new Set(findings)];

console.log(`\n\x1b[1m── SQL columns vs ${path.basename(DUMP)} ──\x1b[0m\n`);
console.log(`  ${Object.keys(schema).length} tables parsed, ${files.length} files scanned`);

if (unique.length) {
  failed = unique.length;
  console.log();
  unique.forEach((f) => console.log(`  \x1b[31m✗\x1b[0m ${f}`));
} else {
  passed = 1;
  console.log("  \x1b[32m✓ every qualified column reference resolves\x1b[0m");
}

console.log(
  `\n${failed === 0 ? "\x1b[32m" : "\x1b[31m"}${passed} passed, ${failed} failed\x1b[0m\n`,
);
process.exit(failed === 0 ? 0 : 1);

/**
 * ============================================================================
 * SCHEMA CONTRACT TEST
 * ============================================================================
 *
 *   node utils/Columns.test.js
 *
 * WHY THIS EXISTS
 *
 *   The first version of utils/Columns.js referenced four columns that do not
 *   exist in this database:
 *
 *     user.full_name        →  actually first_name + last_name
 *     user.photo            →  actually user_photo
 *     user.id_card          →  actually id_card_photo
 *     customer.customer_name→  actually first_name + last_name
 *     payment.customer_id   →  does not exist at all
 *     branch.phone_number   →  actually phone
 *
 *   Those were written from memory of what the columns "should" be called. The
 *   code parsed, the syntax check passed, and every unit test passed — because
 *   none of them touch a database. The failure would have appeared in
 *   production as ER_BAD_FIELD_ERROR on the user listing and the login path.
 *
 *   That is the whole hazard of replacing `SELECT *` with an explicit
 *   projection: `SELECT *` cannot name a column that isn't there, and a
 *   projection can. The safety has to come from somewhere, so it comes from
 *   here.
 *
 * HOW IT WORKS
 *   Parses the CREATE TABLE statements out of the SQL dump and asserts every
 *   column named in every projection actually exists.
 *
 * WHEN THE SCHEMA CHANGES
 *   Re-export the dump and this test tells you immediately which projections
 *   need updating, instead of a runtime error on a screen nobody opened.
 */

const fs = require("fs");
const path = require("path");
const Columns = require("./Columns");

// ---------------------------------------------------------------------------
// Locate the schema dump
// ---------------------------------------------------------------------------
const CANDIDATES = [
  path.join(__dirname, "..", "..", "GL-DML-180726.sql"),
  path.join(__dirname, "..", "..", "goldloan.sql"),
  path.join(__dirname, "..", "GL-DML-180726.sql"),
];

const dumpPath = CANDIDATES.find((p) => fs.existsSync(p));

if (!dumpPath) {
  console.log(
    "\n\x1b[33m⚠ Schema dump not found — skipping.\x1b[0m\n" +
      "  Looked in:\n" +
      CANDIDATES.map((c) => "    " + c).join("\n") +
      "\n  This test needs the .sql dump to verify projections.\n",
  );
  process.exit(0);
}

// ---------------------------------------------------------------------------
// Parse CREATE TABLE blocks
// ---------------------------------------------------------------------------
const sql = fs.readFileSync(dumpPath, "utf8").replace(/\r/g, "");

/** @type {Record<string, Set<string>>} */
const schema = {};

const tableRe = /CREATE TABLE (?:IF NOT EXISTS )?`([a-z_]+)`\s*\(([\s\S]*?)\n\)/gi;
let m;
while ((m = tableRe.exec(sql)) !== null) {
  const table = m[1];
  const body = m[2];
  const cols = new Set();

  for (const line of body.split("\n")) {
    // Column definitions start with a backticked name; keys/constraints don't.
    const c = line.match(/^\s+`([a-z_]+)`\s+[a-z]/i);
    if (c) cols.add(c[1]);
  }
  schema[table] = cols;
}

// ---------------------------------------------------------------------------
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

section(`Schema parsed from ${path.basename(dumpPath)}`);
check(
  `found ${Object.keys(schema).length} tables`,
  Object.keys(schema).length >= 20,
  `only found: ${Object.keys(schema).join(", ")}`,
);
["user", "customer", "loan", "payment", "gold", "branch"].forEach((t) =>
  check(`table "${t}" parsed with columns`, (schema[t]?.size || 0) > 3,
        `got ${schema[t]?.size || 0}`),
);

// ---------------------------------------------------------------------------
section("Every projected column exists");

/** projection name -> [table, columns] */
const PROJECTIONS = {
  USER_PUBLIC: ["user", Columns.USER_PUBLIC],
  USER_AUTH: ["user", Columns.USER_AUTH],
  USER_LIST: ["user", Columns.USER_LIST],
  CUSTOMER_PUBLIC: ["customer", Columns.CUSTOMER_PUBLIC],
  CUSTOMER_KYC: ["customer", Columns.CUSTOMER_KYC],
  CUSTOMER_LIST: ["customer", Columns.CUSTOMER_LIST],
  LOAN_PUBLIC: ["loan", Columns.LOAN_PUBLIC],
  LOAN_LIST: ["loan", Columns.LOAN_LIST],
  PAYMENT_PUBLIC: ["payment", Columns.PAYMENT_PUBLIC],
  GOLD_PUBLIC: ["gold", Columns.GOLD_PUBLIC],
  BRANCH_PUBLIC: ["branch", Columns.BRANCH_PUBLIC],
};

for (const [name, [table, cols]] of Object.entries(PROJECTIONS)) {
  const actual = schema[table];
  if (!actual) {
    check(`${name} → table "${table}"`, false, "table not found in dump");
    continue;
  }
  const missing = cols.filter((c) => !actual.has(c));
  check(
    `${name} (${cols.length} columns on \`${table}\`)`,
    missing.length === 0,
    missing.length ? `NOT IN SCHEMA: ${missing.join(", ")}` : "",
  );
}

// ---------------------------------------------------------------------------
section("Sensitive columns are not exposed");

const MUST_NOT_LEAK = {
  USER_PUBLIC: ["password_hash", "auth_subject_id", "aadhaar_number"],
  USER_LIST: ["password_hash", "auth_subject_id", "aadhaar_number"],
  CUSTOMER_PUBLIC: ["aadhar_card_number", "id_card_number"],
  CUSTOMER_LIST: ["aadhar_card_number", "id_card_number"],
};

for (const [name, banned] of Object.entries(MUST_NOT_LEAK)) {
  const cols = PROJECTIONS[name][1];
  const leaked = banned.filter((b) => cols.includes(b));
  check(
    `${name} excludes ${banned.join(", ")}`,
    leaked.length === 0,
    leaked.length ? `LEAKS: ${leaked.join(", ")}` : "",
  );
}

check(
  "USER_AUTH is the only projection carrying password_hash",
  Columns.USER_AUTH.includes("password_hash") &&
    !Columns.USER_PUBLIC.includes("password_hash") &&
    !Columns.USER_LIST.includes("password_hash"),
);

check(
  "CUSTOMER_KYC is the only projection carrying aadhar_card_number",
  Columns.CUSTOMER_KYC.includes("aadhar_card_number") &&
    !Columns.CUSTOMER_PUBLIC.includes("aadhar_card_number") &&
    !Columns.CUSTOMER_LIST.includes("aadhar_card_number"),
);

// ---------------------------------------------------------------------------
section("redact() strips secrets from legacy SELECT * rows");

const row = {
  user_id: 1,
  username: "kavi",
  password_hash: "$2b$10$abcdef",
  auth_subject_id: "uuid-here",
  refresh_token: "tok",
};
const clean = Columns.redact(row);
check("password_hash removed", clean.password_hash === undefined);
check("auth_subject_id removed", clean.auth_subject_id === undefined);
check("refresh_token removed", clean.refresh_token === undefined);
check("username retained", clean.username === "kavi");
check("handles arrays", Array.isArray(Columns.redact([row])));
check("handles null", Columns.redact(null) === null);

// ---------------------------------------------------------------------------
section("cols() renders valid SQL");

check(
  "backticks each column",
  Columns.cols(["a", "b"]) === "`a`, `b`",
  Columns.cols(["a", "b"]),
);
check(
  "applies a table alias",
  Columns.cols(["a"], "u") === "u.`a`",
  Columns.cols(["a"], "u"),
);

console.log(
  `\n${failed === 0 ? "\x1b[32m" : "\x1b[31m"}${passed} passed, ${failed} failed\x1b[0m\n`,
);
process.exit(failed === 0 ? 0 : 1);

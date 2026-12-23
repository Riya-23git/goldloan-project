/**
 * Migration runner.
 *
 *   node migrations/run.js            apply every pending NNN_*.sql in order
 *   node migrations/run.js --status   list applied / pending, change nothing
 *
 * Each file runs once; its name is stored in `schema_migrations`.
 * Statements end with ";" at the end of a line. A CREATE TRIGGER /
 * PROCEDURE with a BEGIN … END body is kept whole until its closing "END;".
 */
const fs = require("fs");
const path = require("path");
const dotenv = require("dotenv");

dotenv.config({ path: path.join(__dirname, "..", ".env") });
dotenv.config({
  path: path.join(__dirname, "..", `.env.${process.env.NODE_ENV || "development"}`),
});

const mariadb = require("mariadb");

const DIR = __dirname;

function splitStatements(sql) {
  const out = [];
  let buf = [];
  let depth = 0;
  for (const raw of sql.split(/\r?\n/)) {
    const line = raw.trim();
    if (!buf.length && (line === "" || line.startsWith("--"))) continue;
    buf.push(raw);
    if (/^BEGIN\b/i.test(line) || /\bFOR EACH ROW\s+BEGIN\b/i.test(line)) depth++;
    if (/^END\s*;$/i.test(line)) depth = Math.max(0, depth - 1);
    if (depth === 0 && line.endsWith(";")) {
      const stmt = buf.join("\n").trim().replace(/;\s*$/, "");
      if (stmt) out.push(stmt);
      buf = [];
    }
  }
  const tail = buf.join("\n").trim();
  if (tail) out.push(tail);
  return out;
}

async function main() {
  const statusOnly = process.argv.includes("--status");
  const conn = await mariadb.createConnection({
    host: process.env.DB_HOST || "localhost",
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASSWORD || "",
    database: process.env.DB_NAME || "goldloan",
  });

  try {
    await conn.query(
      `CREATE TABLE IF NOT EXISTS schema_migrations (
         name VARCHAR(150) NOT NULL PRIMARY KEY,
         applied_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
       ) ENGINE=InnoDB`,
    );
    const done = new Set(
      (await conn.query("SELECT name FROM schema_migrations")).map((r) => r.name),
    );
    const files = fs
      .readdirSync(DIR)
      .filter((f) => /^\d{3}_.+\.sql$/.test(f))
      .sort();

    for (const file of files) {
      if (done.has(file)) {
        console.log(`  applied  ${file}`);
        continue;
      }
      if (statusOnly) {
        console.log(`  PENDING  ${file}`);
        continue;
      }
      const statements = splitStatements(fs.readFileSync(path.join(DIR, file), "utf8"));
      console.log(`  running  ${file} (${statements.length} statements)`);
      // DDL auto-commits in MariaDB, so files must be re-runnable
      // (CREATE … IF NOT EXISTS, DROP TRIGGER IF EXISTS).
      for (const stmt of statements) await conn.query(stmt);
      await conn.query("INSERT INTO schema_migrations (name) VALUES (?)", [file]);
      console.log(`  done     ${file}`);
    }
  } finally {
    await conn.end();
  }
}

main().catch((err) => {
  console.error("Migration failed:", err.message);
  process.exit(1);
});

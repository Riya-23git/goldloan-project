// Simulates concurrent callers against the LAST_INSERT_ID pattern to prove
// no two get the same number.
const Module = require("module");
const orig = Module._load;
Module._load = function (r) { if (/(^|\/)Logger$/.test(r)) return {info(){},warn(){},error(){}}; return orig.apply(this, arguments); };
const { nextLoanNumber, buildPacketNumberCode, withDuplicateRetry } = require("./Sequence.js");

// Fake connection modelling MariaDB row-lock semantics: the UPDATE is atomic.
const makeDb = (start = 1) => {
  let counter = start;
  let lock = Promise.resolve();
  return {
    lastInsertId: null,
    async query(sql) {
      if (/INSERT IGNORE INTO sequence_counter/i.test(sql)) return { affectedRows: 1 };
      if (/UPDATE sequence_counter/i.test(sql)) {
        // serialise like a row lock
        let release; const prev = lock; lock = new Promise(r => release = r);
        await prev;
        await new Promise(r => setTimeout(r, Math.random() * 3));
        this.lastInsertId = counter;   // LAST_INSERT_ID(next_value)
        counter = counter + 1;         // ...+ 1
        release();
        return { affectedRows: 1 };
      }
      if (/SELECT LAST_INSERT_ID/i.test(sql)) return [{ value: this.lastInsertId }];
      return [];
    },
  };
};

let pass = 0, fail = 0;
const check = (n, c, d) => c ? (pass++, console.log("  \x1b[32m✓\x1b[0m", n)) : (fail++, console.log("  \x1b[31m✗\x1b[0m", n, d||""));

(async () => {
  console.log("\n\x1b[1m── Sequence — atomic numbering (#11) ──\x1b[0m");

  // Each concurrent caller needs its own connection (LAST_INSERT_ID is per-conn)
  const shared = makeDb(1);
  const conns = Array.from({length: 50}, () => ({
    query: (sql) => shared.query.call(conns._ctx = conns._ctx||{}, sql),
  }));

  // Simpler: model per-connection lastInsertId properly
  let counter = 1; let lock = Promise.resolve();
  const mkConn = () => {
    let mine = null;
    return { async query(sql) {
      if (/INSERT IGNORE/i.test(sql)) return { affectedRows: 1 };
      if (/UPDATE sequence_counter/i.test(sql)) {
        let rel; const prev = lock; lock = new Promise(r => rel = r); await prev;
        await new Promise(r => setTimeout(r, Math.random()*3));
        mine = counter; counter += 1; rel();
        return { affectedRows: 1 };
      }
      if (/SELECT LAST_INSERT_ID/i.test(sql)) return [{ value: mine }];
      return [];
    }};
  };

  const results = await Promise.all(
    Array.from({length: 50}, () => nextLoanNumber(mkConn(), 1, 1))
  );

  check("50 concurrent callers get 50 numbers", results.length === 50);
  check("NO DUPLICATES under concurrency  ← the race condition",
        new Set(results).size === 50,
        `got ${new Set(results).size} unique of ${results.length}`);
  check("numbering starts at 1, not 2 (no skipped first value)",
        Math.min(...results) === 1, `min was ${Math.min(...results)}`);
  check("no gaps in the sequence",
        Math.max(...results) === 50, `max was ${Math.max(...results)}`);

  console.log("\n\x1b[1m── Packet number code ──\x1b[0m");
  check("format is BRANCH/GL/YEAR/000042",
        buildPacketNumberCode("MDU", "2026-07-25", 42) === "MDU/GL/2026/000042",
        buildPacketNumberCode("MDU", "2026-07-25", 42));
  check("an invalid date falls back to the current year",
        /\/GL\/\d{4}\//.test(buildPacketNumberCode("X", "not-a-date", 1)));
  check("a missing branch code defaults to GL",
        buildPacketNumberCode(null, "2026-01-01", 7) === "GL/GL/2026/000007");

  console.log("\n\x1b[1m── Duplicate retry ──\x1b[0m");
  let attempts = 0;
  const val = await withDuplicateRetry(async () => {
    attempts++;
    if (attempts < 3) { const e = new Error("Duplicate entry '5'"); e.errno = 1062; throw e; }
    return "ok";
  });
  check("retries on ER_DUP_ENTRY and eventually succeeds", val === "ok" && attempts === 3);

  let rethrown = false;
  try { await withDuplicateRetry(async () => { throw new Error("connection lost"); }); }
  catch (e) { rethrown = e.message === "connection lost"; }
  check("a non-duplicate error is rethrown immediately, not retried", rethrown);

  console.log(`\n${fail===0?"\x1b[32m":"\x1b[31m"}${pass} passed, ${fail} failed\x1b[0m\n`);
  process.exit(fail ? 1 : 0);
})();

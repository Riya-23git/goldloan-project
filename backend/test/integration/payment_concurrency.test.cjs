// Integration test: prove FOR UPDATE serializes concurrent payments (#3).
// Two "cashiers" each try to record a 10000 principal payment on loan 1
// simultaneously. With FOR UPDATE, the final balance must reflect BOTH
// (70000 - 20000 = 50000). Without the lock, a lost update would leave 60000.
const mariadb = require('mariadb');

const pool = mariadb.createPool({
  socketPath: '/run/mysqld/mysqld.sock',
  user: 'root', database: 'goldloan', connectionLimit: 5,
});

async function resetLoan() {
  const c = await pool.getConnection();
  await c.query("UPDATE loan SET actual_loan_amount=70000, principle_payamount=70000 WHERE loan_id=1");
  c.release();
}

// One cashier's payment, wrapped in a transaction using FOR UPDATE.
async function payWithLock(amount, label, delayMs) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const rows = await conn.query("SELECT actual_loan_amount FROM loan WHERE loan_id=1 FOR UPDATE");
    const before = Number(rows[0].actual_loan_amount);
    // Simulate processing time while holding the lock
    await new Promise(r => setTimeout(r, delayMs));
    const after = before - amount;
    await conn.query("UPDATE loan SET actual_loan_amount=? WHERE loan_id=1", [after]);
    await conn.commit();
    console.log(`  [${label}] read ${before} → wrote ${after}`);
    return after;
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }
}

// The BROKEN pattern for contrast: read on a separate connection, no lock.
async function payWithoutLock(amount, label, delayMs) {
  const readConn = await pool.getConnection();
  const rows = await readConn.query("SELECT actual_loan_amount FROM loan WHERE loan_id=1");
  const before = Number(rows[0].actual_loan_amount);
  readConn.release();
  await new Promise(r => setTimeout(r, delayMs));
  const writeConn = await pool.getConnection();
  const after = before - amount;
  await writeConn.query("UPDATE loan SET actual_loan_amount=? WHERE loan_id=1", [after]);
  writeConn.release();
  console.log(`  [${label}] read ${before} → wrote ${after}`);
  return after;
}

async function finalBalance() {
  const c = await pool.getConnection();
  const rows = await c.query("SELECT actual_loan_amount FROM loan WHERE loan_id=1");
  c.release();
  return Number(rows[0].actual_loan_amount);
}

(async () => {
  let pass = 0, fail = 0;
  const check = (name, cond, detail='') => { if (cond) { console.log(`✓ ${name}`); pass++; } else { console.log(`✗ ${name} ${detail}`); fail++; } };

  console.log("\n=== #3: FOR UPDATE serializes concurrent payments ===");
  await resetLoan();
  // Both cashiers start at nearly the same time; cashier A holds the lock 300ms.
  await Promise.all([ payWithLock(10000, "A", 300), payWithLock(10000, "B", 50) ]);
  const withLock = await finalBalance();
  check("both payments applied (70000 - 20000 = 50000)", withLock === 50000, `got ${withLock}`);

  console.log("\n=== contrast: WITHOUT lock, an update is lost ===");
  await resetLoan();
  await Promise.all([ payWithoutLock(10000, "A", 300), payWithoutLock(10000, "B", 50) ]);
  const withoutLock = await finalBalance();
  check("unlocked pattern loses an update (proves the bug was real)", withoutLock === 60000, `got ${withoutLock}`);

  console.log(`\nRESULT: ${pass} passed, ${fail} failed`);
  await pool.end();
  process.exit(fail === 0 ? 0 : 1);
})();

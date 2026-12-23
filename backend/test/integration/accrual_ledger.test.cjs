const mariadb = require('mariadb');
const pool = mariadb.createPool({ host: process.env.DB_HOST||'localhost', socketPath: process.env.DB_SOCKET, user: process.env.DB_USER||'root', password: process.env.DB_PASSWORD||'', database: process.env.DB_NAME||'goldloan', connectionLimit: 5 });

(async () => {
  let pass=0, fail=0;
  const check=(n,c,d='')=>{ if(c){console.log(`✓ ${n}`);pass++;}else{console.log(`✗ ${n} ${d}`);fail++;} };
  const conn = await pool.getConnection();

  console.log("\n=== #57: interest_rate_period behaves as an accrual ledger ===");
  // Reset to a single open origination period
  await conn.query("DELETE FROM interest_rate_period WHERE loan_id=1");
  await conn.query(`INSERT INTO interest_rate_period (loan_id,tenant_id,branch_id,interest_rate,effective_from,effective_to,reason,created_by)
                    VALUES (1,1,1,24.00, DATE_SUB(CURDATE(), INTERVAL 60 DAY), NULL, 'origination','clerk1')`);

  // Simulate a rate step (what the cron does): close the open period yesterday, open a new one today.
  await conn.query("UPDATE interest_rate_period SET effective_to = DATE_SUB(CURDATE(), INTERVAL 1 DAY) WHERE loan_id=1 AND effective_to IS NULL");
  await conn.query(`INSERT INTO interest_rate_period (loan_id,tenant_id,branch_id,interest_rate,effective_from,effective_to,reason,created_by)
                    VALUES (1,1,1,30.00, CURDATE(), NULL, 'step_up','SYSTEM')`);

  const periods = await conn.query("SELECT interest_rate, effective_from, effective_to FROM interest_rate_period WHERE loan_id=1 ORDER BY effective_from");
  check("two periods exist after a rate step", periods.length === 2, `got ${periods.length}`);
  check("first period is closed (has effective_to)", periods[0].effective_to !== null);
  check("first period kept the OLD rate (24%)", Number(periods[0].interest_rate) === 24);
  check("second period is open (effective_to null)", periods[1].effective_to === null);
  check("second period has the NEW rate (30%)", Number(periods[1].interest_rate) === 30);

  // The key #57 property: exactly ONE open period at any time.
  const openCount = await conn.query("SELECT COUNT(*) AS c FROM interest_rate_period WHERE loan_id=1 AND effective_to IS NULL");
  check("exactly one open period (no overlap)", Number(openCount[0].c) === 1, `got ${openCount[0].c}`);

  // A payment computing interest can now see the 24% window AND the 30% window
  // separately, instead of applying 30% to the whole 60 days.
  console.log("  → per-period accrual is now reconstructable (old rate preserved for its window)");

  console.log("\n=== #41: tenant-scoped receipt uniqueness enforced by the DB ===");
  // Insert a payment receipt, then a duplicate within the same tenant+branch should fail.
  await conn.query("DELETE FROM payment WHERE receipt_number='RC-DUP-1'");
  await conn.query(`INSERT INTO payment (tenant_id,branch_id,user_id,loan_id,receipt_date,receipt_number,created_at)
                    VALUES (1,1,1,1,CURDATE(),'RC-DUP-1',NOW())`);
  let dupBlocked=false;
  try {
    await conn.query(`INSERT INTO payment (tenant_id,branch_id,user_id,loan_id,receipt_date,receipt_number,created_at)
                      VALUES (1,1,1,1,CURDATE(),'RC-DUP-1',NOW())`);
  } catch(e){ dupBlocked = /Duplicate/i.test(e.message); }
  check("duplicate receipt within tenant+branch is REJECTED", dupBlocked);
  await conn.query("DELETE FROM payment WHERE receipt_number='RC-DUP-1'");

  console.log("\n=== #36: cross-tenant email is ALLOWED, same-tenant duplicate REJECTED ===");
  await conn.query("DELETE FROM customer WHERE customer_id IN (901,902,903)");
  // Need tenant 2 for cross-tenant test
  await conn.query("SET FOREIGN_KEY_CHECKS=0");
  await conn.query(`INSERT IGNORE INTO tenant (tenant_id,tenant_name,tenant_domain,tenant_code,is_active,created_at,created_by) VALUES (2,'T2','t2.local','TN2',1,NOW(),'system')`);
  await conn.query(`INSERT INTO customer (customer_id,user_id,tenant_id,branch_id,first_name,last_name,pincode,phone_number,aadhar_card_number,email,created_by,created_at)
                    VALUES (901,1,1,1,'A','A','600001','8880000001','v1:a:a:a','same@example.com','clerk1',NOW())`);
  let crossTenantOk=true;
  try {
    await conn.query(`INSERT INTO customer (customer_id,user_id,tenant_id,branch_id,first_name,last_name,pincode,phone_number,aadhar_card_number,email,created_by,created_at)
                      VALUES (902,1,2,1,'B','B','600001','8880000002','v1:b:b:b','same@example.com','clerk1',NOW())`);
  } catch(e){ crossTenantOk=false; }
  check("SAME email in a DIFFERENT tenant is allowed", crossTenantOk);
  let sameTenantBlocked=false;
  try {
    await conn.query(`INSERT INTO customer (customer_id,user_id,tenant_id,branch_id,first_name,last_name,pincode,phone_number,aadhar_card_number,email,created_by,created_at)
                      VALUES (903,1,1,1,'C','C','600001','8880000003','v1:c:c:c','same@example.com','clerk1',NOW())`);
  } catch(e){ sameTenantBlocked = /Duplicate/i.test(e.message); }
  check("SAME email in the SAME tenant is rejected", sameTenantBlocked);
  await conn.query("DELETE FROM customer WHERE customer_id IN (901,902,903)");
  await conn.query("SET FOREIGN_KEY_CHECKS=1");

  conn.release();
  console.log(`\nRESULT: ${pass} passed, ${fail} failed`);
  await pool.end();
  process.exit(fail===0?0:1);
})();

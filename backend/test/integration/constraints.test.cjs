const mariadb = require('mariadb');
const pool = mariadb.createPool({ host: process.env.DB_HOST||'localhost', socketPath: process.env.DB_SOCKET, user: process.env.DB_USER||'root', password: process.env.DB_PASSWORD||'', database: process.env.DB_NAME||'goldloan', connectionLimit: 5 });
(async () => {
  let pass=0, fail=0;
  const check=(n,c,d='')=>{ if(c){console.log(`✓ ${n}`);pass++;}else{console.log(`✗ ${n} ${d}`);fail++;} };
  const conn = await pool.getConnection();

  console.log("\n=== #41: tenant-scoped receipt uniqueness ===");
  await conn.query("DELETE FROM payment WHERE receipt_number='RC-DUP-1'");
  const payIns = `INSERT INTO payment (tenant_id,branch_id,user_id,loan_id,dues,receipt_date,collection_date,created_by,receipt_number)
                  VALUES (1,1,1,1,0,CURDATE(),CURDATE(),'clerk1','RC-DUP-1')`;
  await conn.query(payIns);
  let dupBlocked=false;
  try { await conn.query(payIns); } catch(e){ dupBlocked=/Duplicate/i.test(e.message); }
  check("duplicate receipt within tenant+branch REJECTED", dupBlocked);
  await conn.query("DELETE FROM payment WHERE receipt_number='RC-DUP-1'");

  console.log("\n=== #36: cross-tenant email allowed, same-tenant rejected ===");
  await conn.query("SET FOREIGN_KEY_CHECKS=0");
  await conn.query("DELETE FROM customer WHERE customer_id IN (901,902,903)");
  await conn.query(`INSERT IGNORE INTO tenant (tenant_id,tenant_name,tenant_domain,tenant_code,is_active,created_at,created_by) VALUES (2,'T2','t2.local','TN2',1,NOW(),'system')`);
  const cust = (id,tid,phone,aad) => `INSERT INTO customer (customer_id,user_id,tenant_id,branch_id,first_name,last_name,pincode,phone_number,aadhar_card_number,email,created_by,created_at)
                    VALUES (${id},1,${tid},1,'X','Y','600001','${phone}','${aad}','same@example.com','clerk1',NOW())`;
  await conn.query(cust(901,1,'8880000001','v1:a:a:a'));
  let crossOk=true;
  try { await conn.query(cust(902,2,'8880000002','v1:b:b:b')); } catch(e){ crossOk=false; }
  check("SAME email in DIFFERENT tenant ALLOWED", crossOk);
  let sameBlocked=false;
  try { await conn.query(cust(903,1,'8880000003','v1:c:c:c')); } catch(e){ sameBlocked=/Duplicate/i.test(e.message); }
  check("SAME email in SAME tenant REJECTED", sameBlocked);
  await conn.query("DELETE FROM customer WHERE customer_id IN (901,902,903)");
  await conn.query("SET FOREIGN_KEY_CHECKS=1");

  console.log("\n=== #2: soft-delete with DEL status ===");
  await conn.query("UPDATE loan SET loan_status='DEL', deleted_at=NOW() WHERE loan_id=1");
  const s = await conn.query("SELECT loan_status, deleted_at FROM loan WHERE loan_id=1");
  check("loan_status='DEL' persisted (enum widened)", s[0].loan_status==='DEL' && s[0].deleted_at!==null);
  await conn.query("UPDATE loan SET loan_status='A', deleted_at=NULL WHERE loan_id=1");

  console.log("\n=== #31: atomic cron claim — only one worker wins the day ===");
  await conn.query("UPDATE tenant SET last_interest_run=NULL WHERE tenant_id=1");
  const claim = async () => {
    const r = await conn.query(`UPDATE tenant SET last_interest_run=CURDATE()
                                WHERE tenant_id=1 AND (last_interest_run IS NULL OR last_interest_run <> CURDATE())`);
    return r.affectedRows === 1;
  };
  const first = await claim();
  const second = await claim();
  check("first claim wins (affectedRows=1)", first === true);
  check("second claim is a no-op (already claimed today)", second === false);

  conn.release();
  console.log(`\nRESULT: ${pass} passed, ${fail} failed`);
  await pool.end();
  process.exit(fail===0?0:1);
})();

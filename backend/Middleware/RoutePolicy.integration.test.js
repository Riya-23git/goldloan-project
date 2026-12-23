/**
 * ROUTE POLICY — integration test against a REAL Express app.
 *
 * The previous unit test hand-built `req` objects with `path` set to the full
 * mounted path. Express does not do that — it strips the mount prefix — so the
 * test passed while the policy matched nothing in production.
 *
 * This drives an actual express app with actual mounts and actual HTTP.
 */
const Module = require("module");
const origLoad = Module._load;
Module._load = function (r) {
  if (/(^|\/)Logger$/.test(r)) return { info(){}, warn(){}, error(){}, debug(){} };
  if (/Logics\/AppError/.test(r))
    return { AppError: class extends Error { constructor(m,s){super(m); this.statusCode=s;} } };
  return origLoad.apply(this, arguments);
};

// express is a project dependency, but skip cleanly if node_modules is absent
// (e.g. a fresh clone) rather than failing the whole suite.
let express;
try {
  express = require("express");
} catch {
  console.log(
    "\n\x1b[33m⚠ express not installed — skipping route policy integration test.\x1b[0m\n" +
      "  Run `npm install` first. This test is what catches the req.path/mount\n" +
      "  bug class, so do not leave it skipped.\n",
  );
  process.exit(0);
}
const { enforceRoutePolicy } = require("./RequireRole.js");

let pass=0, fail=0;
const check=(n,c,d)=>c?(pass++,console.log("  \x1b[32m✓\x1b[0m",n)):(fail++,console.log("  \x1b[31m✗\x1b[0m",n,d||""));

const build = (role) => {
  const app = express();
  app.use(express.json());
  app.use((req,_r,next)=>{ req.role=role; req.userStatus="A"; req.user_id=1; next(); });

  const policy = enforceRoutePolicy();
  const mk = () => {
    const r = express.Router();
    r.all("/*", (_q,s)=>s.json({allowed:true}));
    return r;
  };
  // Mounted exactly as index.js does it
  for (const m of ["loan","payment","user","branch","tenant","customer","audit","statusType"]) {
    app.use(`/v1/${m}`, policy, mk());
  }
  app.use((err,_q,s,_n)=>s.status(err.statusCode||500).json({denied:true,msg:err.message}));
  return app;
};

const hit = (app, method, path) => new Promise((res) => {
  const srv = app.listen(0, async () => {
    const p = srv.address().port;
    const r = await fetch(`http://127.0.0.1:${p}${path}`, {method});
    const body = await r.json().catch(()=>({}));
    srv.close(); res({status:r.status, body});
  });
});

(async () => {
  console.log("\n\x1b[1m── Route policy under a REAL Express mount ──\x1b[0m");

  const opAllowed = async (m,p) => (await hit(build("OPERATOR"), m, p)).status === 200;
  const opDenied  = async (m,p) => (await hit(build("OPERATOR"), m, p)).status === 403;
  const asRole    = async (role,m,p) => (await hit(build(role), m, p)).status;

  check("OPERATOR DENIED loan approval", await opDenied("PUT","/v1/loan/updateLoanStatusAndLoanDateByLoanId/12"));
  check("OPERATOR DENIED delete payment", await opDenied("DELETE","/v1/payment/deletePayment/4"));
  check("OPERATOR DENIED delete loan",    await opDenied("DELETE","/v1/loan/deleteLoan/9"));
  check("OPERATOR DENIED add user",       await opDenied("POST","/v1/user/addUser"));
  check("OPERATOR DENIED add branch",     await opDenied("POST","/v1/branch/addBranch"));
  check("OPERATOR DENIED audit log",      await opDenied("GET","/v1/audit/logs"));
  check("OPERATOR DENIED master setup",   await opDenied("POST","/v1/statusType/add"));

  check("MANAGER ALLOWED loan approval", 200 === await asRole("MANAGER","PUT","/v1/loan/updateLoanStatusAndLoanDateByLoanId/12"));
  check("MANAGER DENIED add branch (ADMIN only)", 403 === await asRole("MANAGER","POST","/v1/branch/addBranch"));
  check("ADMIN ALLOWED add branch",      200 === await asRole("ADMIN","POST","/v1/branch/addBranch"));
  check("ADMIN DENIED create tenant (DEV only)", 403 === await asRole("ADMIN","POST","/v1/tenant/addTenant"));
  check("DEV ALLOWED create tenant",     200 === await asRole("DEV","POST","/v1/tenant/addTenant"));

  console.log("\n\x1b[1m── Day-to-day work still flows ──\x1b[0m");
  check("OPERATOR ALLOWED record payment", await opAllowed("POST","/v1/payment/addPayment"));
  check("OPERATOR ALLOWED create loan",    await opAllowed("POST","/v1/loan/addgoldloandocument"));
  check("OPERATOR ALLOWED read customer",  await opAllowed("GET","/v1/customer/getCustomer/3"));

  console.log(`\n${fail===0?"\x1b[32m":"\x1b[31m"}${pass} passed, ${fail} failed\x1b[0m\n`);
  process.exit(fail?1:0);
})();

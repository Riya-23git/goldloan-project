const service = require("../Service/bank/BankService");
const ops = require("../Service/bank/BankOpsService");
const pool = require("../Config/DbConfig");
const { getAllowedBranchIds, ALL_BRANCH_ROLES } = require("../Middleware/TenantGuard");

/** Session → service context. Tenant and branches come ONLY from the session. */
async function ctxOf(req) {
  const role = String(req.role || "").toUpperCase();
  return {
    tenantId: Number(req.tenant_id || req.session?.tenant_id),
    branchId: req.branch_id ? Number(req.branch_id) : null,
    branchIds: ALL_BRANCH_ROLES.includes(role) ? null : await getAllowedBranchIds(req),
    username: req.username || req.user?.username || "SYSTEM",
    role,
    ipAddress: req.headers["x-forwarded-for"]?.split(",")[0]?.trim() || req.ip || null,
  };
}

/** Wrap a handler: (ctx, req) => data. Errors go to the app error handler shape. */
const handle = (fn, status = 200) => async (req, res) => {
  try {
    const data = await fn(await ctxOf(req), req);
    res.status(status).json({ success: true, data });
  } catch (err) {
    const code = err.statusCode || 500;
    res.status(code).json({
      success: false,
      message: code === 500 ? "Something went wrong. Please try again." : err.message,
    });
    if (code === 500) console.error("[BankController]", err);
  }
};

module.exports = {
  summary: handle((ctx) => service.summary(ctx)),

  listBanks: handle((ctx) => service.listBanks(ctx)),
  createBank: handle((ctx, req) => service.createBank(ctx, req.body), 201),
  updateBank: handle((ctx, req) => service.updateBank(ctx, Number(req.params.id), req.body)),

  eligibleGold: handle((ctx, req) => service.listEligibleGold(ctx, { q: req.query.q, branchId: req.query.branch })),
  listPockets: handle((ctx, req) => service.listPockets(ctx, { status: req.query.status, q: req.query.q })),
  getPocket: handle((ctx, req) => service.getPocket(ctx, Number(req.params.id))),
  createPocket: handle((ctx, req) => service.createPocket(ctx, req.body), 201),
  addPocketItems: handle((ctx, req) => service.addPocketItems(ctx, Number(req.params.id), req.body.gold_ids)),
  removePocketItem: handle((ctx, req) =>
    service.removePocketItem(ctx, Number(req.params.id), Number(req.params.itemId), req.body?.reason)),
  sealPocket: handle((ctx, req) => service.sealPocket(ctx, Number(req.params.id), req.body)),
  verifyPocket: handle((ctx, req) => service.verifyPocket(ctx, Number(req.params.id), req.body || {})),
  movePocket: handle((ctx, req) => service.movePocket(ctx, Number(req.params.id), req.body)),

  listMovements: handle((ctx, req) =>
    service.listMovements(ctx, { pocketId: req.query.pocket, status: req.query.status })),
  verifyMovement: handle((ctx, req) => service.verifyMovement(ctx, Number(req.params.id), req.body || {})),

  listPledges: handle((ctx, req) =>
    service.listPledges(ctx, { status: req.query.status, bankId: req.query.bank, q: req.query.q })),
  getPledge: handle((ctx, req) => service.getPledge(ctx, Number(req.params.id))),
  createPledge: handle((ctx, req) => service.createPledge(ctx, req.body), 201),
  approvePledge: handle((ctx, req) => service.approvePledge(ctx, Number(req.params.id), req.body || {})),
  repledge: handle((ctx, req) => service.createRepledge(ctx, Number(req.params.id), req.body || {}), 201),

  // ── finance ──
  postInterest: handle((ctx, req) => ops.postInterest(ctx, Number(req.params.id), req.body || {})),
  addCharge: handle((ctx, req) => ops.addCharge(ctx, Number(req.params.id), req.body || {})),
  payBank: handle((ctx, req) => ops.payBank(ctx, Number(req.params.id), req.body || {})),
  reverseTxn: handle((ctx, req) => ops.reverseTxn(ctx, Number(req.params.id), Number(req.params.txnId), req.body || {})),
  closePledge: handle((ctx, req) => ops.closePledge(ctx, Number(req.params.id), req.body || {})),
  allocation: handle((ctx, req) => ops.allocation(ctx, Number(req.params.id))),
  payLedgers: handle(async (ctx) => {
    const conn = await pool.getConnection();
    try {
      return await conn.query(
        `SELECT l.ledgercode, l.ledger_name, g.group_name FROM ledger_details l JOIN group_details g ON g.groupcode = l.groupcode
          WHERE l.tenant_id = ? AND g.group_name IN ("Cash in Hand","Bank Accounts") ORDER BY g.group_name DESC, l.ledger_name`,
        [ctx.tenantId],
      );
    } finally { conn.release(); }
  }),

  // ── redemption ──
  findCustomers: handle((ctx, req) => ops.findCustomers(ctx, req.query.q)),
  customerGold: handle((ctx, req) => ops.customerGold(ctx, Number(req.params.id))),
  listRedemptions: handle((ctx, req) => ops.listRedemptions(ctx, { status: req.query.status })),
  getRedemption: handle((ctx, req) => ops.getRedemption(ctx, Number(req.params.id))),
  startRedemption: handle((ctx, req) => ops.startRedemption(ctx, req.body || {}), 201),
  redemptionPayBank: handle((ctx, req) => ops.redemptionPayBank(ctx, Number(req.params.id), req.body || {})),
  redemptionBankRelease: handle((ctx, req) => ops.redemptionBankRelease(ctx, Number(req.params.id), req.body || {})),
  redemptionRetrieve: handle((ctx, req) => ops.redemptionRetrieve(ctx, Number(req.params.id), req.body || {})),
  redemptionSealCheck: handle((ctx, req) => ops.redemptionSealCheck(ctx, Number(req.params.id), req.body || {})),
  redemptionRelease: handle((ctx, req) => ops.redemptionRelease(ctx, Number(req.params.id), req.body || {})),
  cancelRedemption: handle((ctx, req) => ops.cancelRedemption(ctx, Number(req.params.id), req.body || {})),

  // ── custody, documents, reports ──
  physicalCheck: handle((ctx, req) => ops.physicalCheck(ctx, Number(req.params.id), req.body || {})),
  uploadDocument: handle((ctx, req) => ops.uploadDocument(ctx, req.body || {}, req.file), 201),
  listDocuments: handle((ctx, req) => ops.listDocuments(ctx, req.query.entity, req.query.id)),
  reportList: handle(async () => Object.entries(ops.REPORTS).map(([key, title]) => ({ key, title }))),
  report: handle((ctx, req) => ops.report(ctx, req.params.type, { from: req.query.from, to: req.query.to })),
  cancelPledge: handle((ctx, req) => service.cancelPledge(ctx, Number(req.params.id), req.body?.reason)),

  trace: handle((ctx, req) => service.trace(ctx, req.query.q)),
};

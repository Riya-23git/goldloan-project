/**
 * ============================================================================
 * BANK PLEDGE MODULE — banks, pockets, pledges, custody, gold tracking
 * ============================================================================
 * Chain:  customer → gold → loan (packet) → pocket → bank pledge → bank
 *
 * Rules enforced here (the DB adds unique keys + insert-only triggers):
 *  - A gold item sits in only one active pocket. Only gold of an ACTIVE
 *    customer loan (status A/O) can go into a pocket.
 *  - A pocket can be edited only while DRAFT. Sealing freezes its contents.
 *  - Maker-checker: the person who verifies a pocket, approves a pledge or
 *    verifies a movement must not be the person who created it.
 *  - A pledge needs a bank that allows pooled collateral AND has an approval
 *    reference on file (written bank approval).
 *  - Pocket status changes only along ALLOWED_MOVES, and each change writes
 *    a custody_movement row.
 *  - Nothing is hard-deleted. Items are "removed" (removed_at set), pledges
 *    are "cancelled".
 *
 * Every function receives `ctx` = { tenantId, branchIds|null, username, role,
 * ipAddress }. branchIds null means every branch in the tenant (ADMIN/DEV).
 * ============================================================================
 */
const pool = require("../../Config/DbConfig");
const { AppError } = require("../../Logics/AppError");
const AuditHelper = require("../AuditHelper");

// ── helpers ─────────────────────────────────────────────────────────────────
const n = (v) => (v === null || v === undefined || v === "" ? 0 : Number(v));
const r3 = (v) => Math.round(n(v) * 1000) / 1000;
const r2 = (v) => Math.round(n(v) * 100) / 100;
const s = (v) => (v === null || v === undefined ? null : String(v).trim() || null);

const ACTIVE_LOAN_STATUSES = ["A", "O"];

/** Pocket status machine. key = current status, value = allowed next. */
const ALLOWED_MOVES = {
  SEALED: ["IN_VAULT"],
  IN_VAULT: ["DISPATCHED"],
  DISPATCHED: ["AT_BANK", "IN_VAULT"],
  AT_BANK: ["RELEASED_BY_BANK"],
  RELEASED_BY_BANK: ["RETRIEVED"],
  RETRIEVED: ["IN_VAULT", "CLOSED"],
};

const MOVEMENT_LABEL = {
  IN_VAULT: "MOVED_TO_VAULT",
  DISPATCHED: "DISPATCHED_TO_BANK",
  AT_BANK: "RECEIVED_BY_BANK",
  RELEASED_BY_BANK: "RELEASED_BY_BANK",
  RETRIEVED: "RETRIEVED_INTERNALLY",
  CLOSED: "POCKET_CLOSED",
};

const DEFAULT_LOCATION = {
  IN_VAULT: "VAULT",
  DISPATCHED: "IN_TRANSIT",
  AT_BANK: "BANK",
  RELEASED_BY_BANK: "BANK",
  RETRIEVED: "BRANCH",
  CLOSED: "BRANCH",
};

const branchFilter = (ctx, col) =>
  ctx.branchIds === null
    ? { sql: "", params: [] }
    : ctx.branchIds.length
      ? { sql: ` AND ${col} IN (${ctx.branchIds.map(() => "?").join(",")})`, params: ctx.branchIds }
      : { sql: " AND 1=0", params: [] };

const assertBranch = (ctx, branchId) => {
  if (ctx.branchIds !== null && !ctx.branchIds.includes(Number(branchId))) {
    throw new AppError("You do not have access to this branch", 403);
  }
};

const assertChecker = (ctx, maker, what) => {
  if (maker && String(maker).toUpperCase() === String(ctx.username).toUpperCase()) {
    throw new AppError(`Maker-checker: the person who created this ${what} cannot also verify or approve it`, 403);
  }
};

const audit = (conn, ctx, tableName, recordId, action, oldData, newData, remarks) =>
  AuditHelper.logAction(conn, {
    tableName,
    recordId,
    action,
    oldData,
    newData,
    changedBy: ctx.username,
    ipAddress: ctx.ipAddress,
    remarks,
  });

async function withTx(fn) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const out = await fn(conn);
    await conn.commit();
    return out;
  } catch (err) {
    try { await conn.rollback(); } catch (_) { /* ignore */ }
    if (err && err.code === "ER_DUP_ENTRY") {
      if (/uk_bpi_active_gold/.test(err.message)) {
        throw new AppError("One of the gold items is already in another active pocket", 409);
      }
      if (/uk_bpp_active_pocket/.test(err.message)) {
        throw new AppError("One of the pockets is already under another active bank pledge", 409);
      }
      if (/uk_pledge_bank_loan/.test(err.message)) {
        throw new AppError("This bank loan number is already recorded for this bank", 409);
      }
      if (/uk_bank_name_branch/.test(err.message)) {
        throw new AppError("This bank and branch already exist", 409);
      }
    }
    throw err;
  } finally {
    conn.release();
  }
}

async function withConn(fn) {
  const conn = await pool.getConnection();
  try {
    return await fn(conn);
  } finally {
    conn.release();
  }
}

/** Next number like PCK-2026-001, per tenant and year. Caller holds the tx. */
async function nextNumber(conn, tenantId, table, col, prefix) {
  const year = new Date().getFullYear();
  const like = `${prefix}-${year}-%`;
  const rows = await conn.query(
    `SELECT ${col} AS num FROM ${table}
      WHERE tenant_id = ? AND ${col} LIKE ?
      ORDER BY CAST(SUBSTRING_INDEX(${col}, '-', -1) AS UNSIGNED) DESC
      LIMIT 1 FOR UPDATE`,
    [tenantId, like],
  );
  const last = rows.length ? Number(String(rows[0].num).split("-").pop()) || 0 : 0;
  return `${prefix}-${year}-${String(last + 1).padStart(3, "0")}`;
}

// ============================================================================
// BANKS
// ============================================================================
async function listBanks(ctx) {
  return withConn((conn) =>
    conn.query(
      `SELECT b.*,
              (SELECT COUNT(*) FROM bank_pledge p
                WHERE p.bank_id = b.bank_id AND p.status IN ('ACTIVE','PART_RELEASED')) AS active_pledges
         FROM bank b WHERE b.tenant_id = ? ORDER BY b.bank_name, b.bank_branch`,
      [ctx.tenantId],
    ),
  );
}

const BANK_FIELDS = [
  "bank_name", "bank_branch", "ifsc", "contact_person", "contact_phone",
  "allows_pooled_collateral", "approval_ref", "approval_date",
  "allows_partial_release", "default_interest_rate", "interest_method", "status",
];

function cleanBank(body) {
  const out = {};
  for (const f of BANK_FIELDS) if (body[f] !== undefined) out[f] = body[f];
  for (const f of ["allows_pooled_collateral", "allows_partial_release"]) {
    if (out[f] !== undefined) out[f] = out[f] === true || out[f] === 1 || out[f] === "1" || out[f] === "true" ? 1 : 0;
  }
  for (const f of ["bank_name", "bank_branch", "ifsc", "contact_person", "contact_phone", "approval_ref"]) {
    if (out[f] !== undefined) out[f] = s(out[f]);
  }
  if (out.bank_branch === null) out.bank_branch = "";
  if (out.approval_date === "") out.approval_date = null;
  if (out.default_interest_rate === "") out.default_interest_rate = null;
  if (out.interest_method && !["D", "M"].includes(out.interest_method)) {
    throw new AppError("interest_method must be D (daily) or M (monthly)", 400);
  }
  if (out.allows_pooled_collateral && !out.approval_ref) {
    throw new AppError("Pooled collateral needs the bank's written approval reference", 400);
  }
  return out;
}

async function createBank(ctx, body) {
  const data = cleanBank(body);
  if (!data.bank_name) throw new AppError("Bank name is required", 400);
  return withTx(async (conn) => {
    const cols = Object.keys(data);
    const res = await conn.query(
      `INSERT INTO bank (tenant_id, created_by, ${cols.join(",")})
       VALUES (?, ?, ${cols.map(() => "?").join(",")})`,
      [ctx.tenantId, ctx.username, ...cols.map((c) => data[c])],
    );
    const id = Number(res.insertId);
    await audit(conn, ctx, "bank", id, "INSERT", null, data, "Bank added");
    return { bank_id: id };
  });
}

async function updateBank(ctx, bankId, body) {
  return withTx(async (conn) => {
    const [old] = await conn.query("SELECT * FROM bank WHERE bank_id = ? AND tenant_id = ? FOR UPDATE", [bankId, ctx.tenantId]);
    if (!old) throw new AppError("Bank not found", 404);
    const data = cleanBank({ ...old, ...body });
    const cols = Object.keys(data);
    await conn.query(
      `UPDATE bank SET ${cols.map((c) => `${c} = ?`).join(", ")}, updated_by = ? WHERE bank_id = ?`,
      [...cols.map((c) => data[c]), ctx.username, bankId],
    );
    await audit(conn, ctx, "bank", bankId, "UPDATE", old, data, "Bank updated");
    return { bank_id: Number(bankId) };
  });
}

// ============================================================================
// POCKETS
// ============================================================================

/** Gold of active customer loans that is not in any active pocket. */
async function listEligibleGold(ctx, { q, branchId } = {}) {
  const bf = branchFilter(ctx, "l.branch_id");
  const params = [ctx.tenantId, ...ACTIVE_LOAN_STATUSES, ...bf.params];
  let extra = "";
  if (branchId) { extra += " AND l.branch_id = ?"; params.push(branchId); }
  if (q) {
    extra += ` AND (CONCAT_WS(' ', c.first_name, c.last_name) LIKE ? OR c.phone_number LIKE ?
                   OR l.packet_number_code LIKE ? OR c.customer_code LIKE ?)`;
    const like = `%${q}%`;
    params.push(like, like, like, like);
  }
  return withConn((conn) =>
    conn.query(
      `SELECT g.gold_id, g.gold_name, g.gold_type, g.quantity, g.gross_weight, g.stone_weight,
              g.weight AS net_weight, g.purity, g.appraised_value,
              l.loan_id, l.packet_number_code, l.loan_amount, l.loan_date, l.branch_id,
              c.customer_id, c.customer_code,
              CONCAT_WS(' ', c.first_name, c.last_name) AS customer_name, c.phone_number
         FROM loan l
         JOIN loan_gold lg ON lg.loan_id = l.loan_id
         JOIN gold g ON g.gold_id = lg.gold_id
         JOIN customer c ON c.customer_id = l.customer_id
         LEFT JOIN bank_pocket_item bpi ON bpi.active_gold_id = g.gold_id
        WHERE l.tenant_id = ? AND l.loan_status IN (?, ?) AND l.deleted_at IS NULL
          AND bpi.pocket_item_id IS NULL ${bf.sql} ${extra}
          AND NOT EXISTS (SELECT 1 FROM gold_redemption gr WHERE gr.tenant_id = l.tenant_id AND gr.status IN ("OPEN","RELEASED")
                            AND FIND_IN_SET(g.gold_id, gr.gold_ids))
        ORDER BY l.loan_date, l.loan_id, g.gold_id
        LIMIT 500`,
      params,
    ),
  );
}

async function recalcPocket(conn, pocketId) {
  const [t] = await conn.query(
    `SELECT COUNT(*) AS items, COUNT(DISTINCT customer_id) AS customers,
            COALESCE(SUM(gross_weight),0) AS gross, COALESCE(SUM(stone_weight),0) AS stone,
            COALESCE(SUM(net_weight),0) AS net, COALESCE(SUM(appraised_value),0) AS value
       FROM bank_pocket_item WHERE pocket_id = ? AND removed_at IS NULL`,
    [pocketId],
  );
  await conn.query(
    `UPDATE bank_pocket SET total_items = ?, total_customers = ?, gross_weight = ?,
            stone_weight = ?, net_weight = ?, appraised_value = ? WHERE pocket_id = ?`,
    [n(t.items), n(t.customers), r3(t.gross), r3(t.stone), r3(t.net), r2(t.value), pocketId],
  );
}

async function addGoldToPocket(conn, ctx, pocket, goldIds) {
  const ids = [...new Set((goldIds || []).map(Number).filter(Boolean))];
  if (!ids.length) return 0;
  const rows = await conn.query(
    `SELECT g.gold_id, g.gross_weight, g.stone_weight, g.weight, g.purity, g.appraised_value,
            l.loan_id, l.customer_id, l.branch_id, l.loan_status
       FROM gold g
       JOIN loan_gold lg ON lg.gold_id = g.gold_id
       JOIN loan l ON l.loan_id = lg.loan_id AND l.deleted_at IS NULL
      WHERE g.tenant_id = ? AND g.gold_id IN (${ids.map(() => "?").join(",")})
        AND l.loan_status IN (?, ?)`,
    [ctx.tenantId, ...ids, ...ACTIVE_LOAN_STATUSES],
  );
  const found = new Map(rows.map((r) => [Number(r.gold_id), r]));
  const missing = ids.filter((id) => !found.has(id));
  if (missing.length) {
    throw new AppError(`Gold item(s) ${missing.join(", ")} are not on an active customer loan`, 400);
  }
  for (const id of ids) {
    const g = found.get(id);
    assertBranch(ctx, g.branch_id);
    if (Number(g.branch_id) !== Number(pocket.branch_id)) {
      throw new AppError(`Gold item ${id} belongs to another branch. One pocket holds gold of one branch only.`, 400);
    }
    await conn.query(
      `INSERT INTO bank_pocket_item
         (tenant_id, branch_id, pocket_id, gold_id, loan_id, customer_id,
          gross_weight, stone_weight, net_weight, purity, appraised_value, added_by)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
      [ctx.tenantId, g.branch_id, pocket.pocket_id, id, g.loan_id, g.customer_id,
        r3(g.gross_weight), r3(g.stone_weight), r3(g.weight), g.purity, r2(g.appraised_value), ctx.username],
    );
  }
  return ids.length;
}

async function createPocket(ctx, body) {
  const branchId = Number(body.branch_id || ctx.branchId);
  if (!branchId) throw new AppError("branch_id is required", 400);
  assertBranch(ctx, branchId);
  if (!Array.isArray(body.gold_ids) || !body.gold_ids.length) {
    throw new AppError("Select at least one gold item for the pocket", 400);
  }
  return withTx(async (conn) => {
    const pocketNumber = await nextNumber(conn, ctx.tenantId, "bank_pocket", "pocket_number", "PCK");
    const res = await conn.query(
      `INSERT INTO bank_pocket (tenant_id, branch_id, pocket_number, location, custodian, remarks, created_by)
       VALUES (?, ?, ?, 'BRANCH', ?, ?, ?)`,
      [ctx.tenantId, branchId, pocketNumber, ctx.username, s(body.remarks), ctx.username],
    );
    const pocket = { pocket_id: Number(res.insertId), branch_id: branchId };
    await addGoldToPocket(conn, ctx, pocket, body.gold_ids);
    await recalcPocket(conn, pocket.pocket_id);
    await audit(conn, ctx, "bank_pocket", pocket.pocket_id, "INSERT", null,
      { pocket_number: pocketNumber, gold_ids: body.gold_ids }, "Pocket created");
    return { pocket_id: pocket.pocket_id, pocket_number: pocketNumber };
  });
}

async function lockPocket(conn, ctx, pocketId) {
  const [p] = await conn.query(
    "SELECT * FROM bank_pocket WHERE pocket_id = ? AND tenant_id = ? FOR UPDATE",
    [pocketId, ctx.tenantId],
  );
  if (!p) throw new AppError("Pocket not found", 404);
  assertBranch(ctx, p.branch_id);
  return p;
}

async function addPocketItems(ctx, pocketId, goldIds) {
  return withTx(async (conn) => {
    const p = await lockPocket(conn, ctx, pocketId);
    if (p.status !== "DRAFT") throw new AppError("Items can be added only while the pocket is DRAFT (not sealed)", 409);
    const count = await addGoldToPocket(conn, ctx, p, goldIds);
    await recalcPocket(conn, p.pocket_id);
    await audit(conn, ctx, "bank_pocket", p.pocket_id, "UPDATE", null, { added_gold_ids: goldIds }, "Items added to pocket");
    return { added: count };
  });
}

async function removePocketItem(ctx, pocketId, pocketItemId, reason) {
  return withTx(async (conn) => {
    const p = await lockPocket(conn, ctx, pocketId);
    if (p.status !== "DRAFT") throw new AppError("Items can be removed only while the pocket is DRAFT", 409);
    const res = await conn.query(
      `UPDATE bank_pocket_item SET removed_at = NOW(), removed_by = ?, removal_reason = ?
        WHERE pocket_item_id = ? AND pocket_id = ? AND removed_at IS NULL`,
      [ctx.username, s(reason) || "Removed before sealing", pocketItemId, pocketId],
    );
    if (!res.affectedRows) throw new AppError("Item not found in this pocket", 404);
    await recalcPocket(conn, p.pocket_id);
    await audit(conn, ctx, "bank_pocket_item", pocketItemId, "SOFT_DELETE", null, { reason }, "Item removed from pocket");
    return { removed: 1 };
  });
}

async function insertMovement(conn, ctx, p, { toStatus, fromLocation, toLocation, pledgeId, seal, documentRef, remarks, movementType }) {
  await conn.query(
    `INSERT INTO custody_movement
       (tenant_id, branch_id, pocket_id, pledge_id, movement_type, from_location, to_location,
        from_status, to_status, seal_number, document_ref, remarks, moved_by)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [ctx.tenantId, p.branch_id, p.pocket_id, pledgeId || null, movementType, fromLocation, toLocation,
      p.status, toStatus, seal || p.seal_number, s(documentRef), s(remarks), ctx.username],
  );
}

async function sealPocket(ctx, pocketId, body) {
  const seal = s(body.seal_number);
  if (!seal) throw new AppError("Seal number is required", 400);
  return withTx(async (conn) => {
    const p = await lockPocket(conn, ctx, pocketId);
    if (p.status !== "DRAFT") throw new AppError("Only a DRAFT pocket can be sealed", 409);
    if (!n(p.total_items)) throw new AppError("Cannot seal an empty pocket", 409);
    await conn.query(
      "UPDATE bank_pocket SET status = 'SEALED', seal_number = ?, photo = COALESCE(?, photo), updated_by = ? WHERE pocket_id = ?",
      [seal, s(body.photo), ctx.username, p.pocket_id],
    );
    await insertMovement(conn, ctx, p, {
      toStatus: "SEALED", fromLocation: p.location, toLocation: p.location, seal,
      movementType: "SEALED", remarks: body.remarks, documentRef: body.document_ref,
    });
    await audit(conn, ctx, "bank_pocket", p.pocket_id, "UPDATE", { status: p.status }, { status: "SEALED", seal_number: seal }, "Pocket sealed");
    return { status: "SEALED" };
  });
}

async function verifyPocket(ctx, pocketId, body) {
  return withTx(async (conn) => {
    const p = await lockPocket(conn, ctx, pocketId);
    if (p.status === "DRAFT") throw new AppError("Seal the pocket before verifying it", 409);
    if (p.verified_by) throw new AppError("Pocket is already verified", 409);
    assertChecker(ctx, p.created_by, "pocket");
    if (body.seal_number && s(body.seal_number) !== p.seal_number) {
      throw new AppError("Seal number does not match the recorded seal. Do not verify; report it.", 409);
    }
    await conn.query(
      "UPDATE bank_pocket SET verified_by = ?, verified_at = NOW(), updated_by = ? WHERE pocket_id = ?",
      [ctx.username, ctx.username, p.pocket_id],
    );
    await audit(conn, ctx, "bank_pocket", p.pocket_id, "UPDATE", null, { verified_by: ctx.username }, "Pocket verified (checker)");
    return { verified_by: ctx.username };
  });
}

async function movePocket(ctx, pocketId, body) {
  const toStatus = String(body.to_status || "").toUpperCase();
  return withTx(async (conn) => {
    const p = await lockPocket(conn, ctx, pocketId);
    const allowed = ALLOWED_MOVES[p.status] || [];
    if (!allowed.includes(toStatus)) {
      throw new AppError(`A pocket in ${p.status} cannot move to ${toStatus || "(none)"}. Allowed: ${allowed.join(", ") || "none"}`, 409);
    }
    if (!p.verified_by) throw new AppError("A second person must verify the sealed pocket before it moves", 409);

    const [link] = await conn.query(
      `SELECT bp.pledge_id, bp.status FROM bank_pledge_pocket bpp
         JOIN bank_pledge bp ON bp.pledge_id = bpp.pledge_id
        WHERE bpp.active_pocket_id = ?`,
      [p.pocket_id],
    );
    if (["DISPATCHED", "AT_BANK"].includes(toStatus) && !(link && link.status === "ACTIVE")) {
      throw new AppError("Link the pocket to an APPROVED bank pledge before dispatching it to the bank", 409);
    }
    if (toStatus === "RELEASED_BY_BANK" && !s(body.document_ref)) {
      throw new AppError("Record the bank's release letter / reference (document_ref)", 400);
    }
    const toLocation = s(body.to_location) || DEFAULT_LOCATION[toStatus];
    await insertMovement(conn, ctx, p, {
      toStatus, fromLocation: p.location, toLocation, pledgeId: link?.pledge_id,
      seal: s(body.seal_number), documentRef: body.document_ref, remarks: body.remarks,
      movementType: MOVEMENT_LABEL[toStatus] || toStatus,
    });
    await conn.query(
      "UPDATE bank_pocket SET status = ?, location = ?, custodian = ?, updated_by = ? WHERE pocket_id = ?",
      [toStatus, toLocation, s(body.custodian) || ctx.username, ctx.username, p.pocket_id],
    );
    await audit(conn, ctx, "bank_pocket", p.pocket_id, "UPDATE",
      { status: p.status, location: p.location }, { status: toStatus, location: toLocation }, "Pocket moved");
    return { status: toStatus, location: toLocation };
  });
}

async function verifyMovement(ctx, movementId, body) {
  const decision = String(body.decision || "VERIFIED").toUpperCase();
  if (!["VERIFIED", "REJECTED"].includes(decision)) throw new AppError("decision must be VERIFIED or REJECTED", 400);
  return withTx(async (conn) => {
    const [m] = await conn.query(
      "SELECT * FROM custody_movement WHERE movement_id = ? AND tenant_id = ? FOR UPDATE",
      [movementId, ctx.tenantId],
    );
    if (!m) throw new AppError("Movement not found", 404);
    assertBranch(ctx, m.branch_id);
    if (m.verification_status !== "PENDING") throw new AppError("Movement is already verified", 409);
    assertChecker(ctx, m.moved_by, "movement");
    await conn.query(
      "UPDATE custody_movement SET verification_status = ?, verified_by = ?, verified_at = NOW() WHERE movement_id = ?",
      [decision, ctx.username, movementId],
    );
    await audit(conn, ctx, "custody_movement", movementId, "UPDATE", null, { verification_status: decision }, "Movement checked");
    return { verification_status: decision };
  });
}

async function listPockets(ctx, { status, q } = {}) {
  const bf = branchFilter(ctx, "p.branch_id");
  const params = [ctx.tenantId, ...bf.params];
  let extra = "";
  if (status) { extra += " AND p.status = ?"; params.push(status); }
  if (q) { extra += " AND (p.pocket_number LIKE ? OR p.seal_number LIKE ?)"; params.push(`%${q}%`, `%${q}%`); }
  return withConn((conn) =>
    conn.query(
      `SELECT p.*, br.branch_name, pl.pledge_id, pl.pledge_ref, pl.bank_loan_number, pl.status AS pledge_status,
              bk.bank_name
         FROM bank_pocket p
         LEFT JOIN branch br ON br.branch_id = p.branch_id
         LEFT JOIN bank_pledge_pocket bpp ON bpp.active_pocket_id = p.pocket_id
         LEFT JOIN bank_pledge pl ON pl.pledge_id = bpp.pledge_id
         LEFT JOIN bank bk ON bk.bank_id = pl.bank_id
        WHERE p.tenant_id = ? ${bf.sql} ${extra}
        ORDER BY p.pocket_id DESC LIMIT 500`,
      params,
    ),
  );
}

async function getPocket(ctx, pocketId) {
  return withConn(async (conn) => {
    const [p] = await conn.query(
      `SELECT p.*, br.branch_name FROM bank_pocket p LEFT JOIN branch br ON br.branch_id = p.branch_id
        WHERE p.pocket_id = ? AND p.tenant_id = ?`,
      [pocketId, ctx.tenantId],
    );
    if (!p) throw new AppError("Pocket not found", 404);
    assertBranch(ctx, p.branch_id);
    const items = await conn.query(
      `SELECT i.*, g.gold_name, g.gold_type, g.quantity, l.packet_number_code, l.loan_amount, l.loan_status,
              c.customer_code, CONCAT_WS(' ', c.first_name, c.last_name) AS customer_name, c.phone_number
         FROM bank_pocket_item i
         JOIN gold g ON g.gold_id = i.gold_id
         JOIN loan l ON l.loan_id = i.loan_id
         JOIN customer c ON c.customer_id = i.customer_id
        WHERE i.pocket_id = ? ORDER BY i.removed_at IS NOT NULL, c.customer_id, i.gold_id`,
      [pocketId],
    );
    const pledges = await conn.query(
      `SELECT bpp.link_id, bpp.linked_at, bpp.released_at, pl.pledge_id, pl.pledge_ref, pl.bank_loan_number,
              pl.bank_pocket_number, pl.status, bk.bank_name, bk.bank_branch
         FROM bank_pledge_pocket bpp
         JOIN bank_pledge pl ON pl.pledge_id = bpp.pledge_id
         JOIN bank bk ON bk.bank_id = pl.bank_id
        WHERE bpp.pocket_id = ? ORDER BY bpp.link_id DESC`,
      [pocketId],
    );
    const movements = await conn.query(
      "SELECT * FROM custody_movement WHERE pocket_id = ? ORDER BY movement_id DESC",
      [pocketId],
    );
    return { pocket: p, items, pledges, movements, allowed_moves: ALLOWED_MOVES[p.status] || [] };
  });
}

// ============================================================================
// BANK PLEDGES
// ============================================================================
/** Txns that still count: drops REVERSAL rows and the rows they reverse. */
function liveTxns(txns) {
  const reversed = new Set(txns.filter((t) => t.txn_type === "REVERSAL").map((t) => Number(t.reverses_txn_id)));
  return txns.filter((t) => t.txn_type !== "REVERSAL" && !reversed.has(Number(t.txn_id)));
}

function outstanding(pledge, allTxns, asOf = new Date()) {
  const txns = liveTxns(allTxns);
  const sum = (types) => txns.filter((t) => types.includes(t.txn_type)).reduce((a, t) => a + n(t.amount), 0);
  const principal = sum(["DISBURSAL"]) || n(pledge.principal);
  const principalPaid = sum(["PRINCIPAL_PAID"]);
  const charges = sum(["CHARGE", "PENAL"]);
  const chargesPaid = sum(["CHARGE_PAID"]);
  const interestPosted = sum(["INTEREST"]);
  const interestPaid = sum(["INTEREST_PAID"]);
  const balance = Math.max(0, principal - principalPaid);
  // Estimate of interest not yet posted: simple interest on today's balance
  // from the later of pledge date / last interest posting, at the pledge rate.
  // Daily method: rate/365 per day. Monthly: rate/12 per started month.
  const lastPosted = txns.filter((t) => t.txn_type === "INTEREST").map((t) => new Date(t.txn_date)).sort((a, b) => b - a)[0];
  const from = lastPosted || new Date(pledge.pledge_date);
  const days = Math.max(0, Math.floor((asOf - from) / 86400000));
  const rate = n(pledge.interest_rate) / 100;
  const accrued = pledge.interest_method === "M"
    ? balance * (rate / 12) * Math.ceil(days / 30)
    : balance * (rate / 365) * days;
  const interestDue = Math.max(0, interestPosted - interestPaid) + accrued;
  const unpaidPosted = Math.max(0, interestPosted - interestPaid);
  return {
    original_principal: r2(principal),
    principal_paid: r2(principalPaid),
    principal_outstanding: r2(balance),
    interest_posted: r2(interestPosted),
    interest_paid: r2(interestPaid),
    interest_accrued_estimate: r2(accrued),
    interest_unpaid_posted: r2(unpaidPosted),
    interest_due: r2(interestDue),
    charges_due: r2(Math.max(0, charges - chargesPaid)),
    settlement_amount: r2(balance + interestDue + Math.max(0, charges - chargesPaid)),
    days_since_interest: days,
  };
}

async function listPledges(ctx, { status, bankId, q } = {}) {
  const bf = branchFilter(ctx, "pl.branch_id");
  const params = [ctx.tenantId, ...bf.params];
  let extra = "";
  if (status) { extra += " AND pl.status = ?"; params.push(status); }
  if (bankId) { extra += " AND pl.bank_id = ?"; params.push(bankId); }
  if (q) {
    extra += " AND (pl.pledge_ref LIKE ? OR pl.bank_loan_number LIKE ? OR pl.bank_pocket_number LIKE ? OR pl.borrower_name LIKE ?)";
    const like = `%${q}%`;
    params.push(like, like, like, like);
  }
  return withConn(async (conn) => {
    const rows = await conn.query(
      `SELECT pl.*, bk.bank_name, bk.bank_branch,
              COUNT(DISTINCT bpp.pocket_id) AS pockets,
              COALESCE(SUM(p.net_weight),0) AS net_weight,
              COALESCE(SUM(p.total_customers),0) AS customers
         FROM bank_pledge pl
         JOIN bank bk ON bk.bank_id = pl.bank_id
         LEFT JOIN bank_pledge_pocket bpp ON bpp.pledge_id = pl.pledge_id AND bpp.released_at IS NULL
         LEFT JOIN bank_pocket p ON p.pocket_id = bpp.pocket_id
        WHERE pl.tenant_id = ? ${bf.sql} ${extra}
        GROUP BY pl.pledge_id ORDER BY pl.pledge_id DESC LIMIT 500`,
      params,
    );
    if (!rows.length) return rows;
    const txns = await conn.query(
      `SELECT * FROM bank_pledge_txn WHERE pledge_id IN (${rows.map(() => "?").join(",")})`,
      rows.map((r) => r.pledge_id),
    );
    return rows.map((r) => ({
      ...r,
      ...(["ACTIVE", "PART_RELEASED"].includes(r.status)
        ? outstanding(r, txns.filter((t) => t.pledge_id === r.pledge_id))
        : {}),
    }));
  });
}

const PLEDGE_FIELDS = [
  "borrower_name", "bank_loan_number", "bank_pocket_number", "pledge_date", "maturity_date",
  "principal", "disbursed_amount", "interest_rate", "interest_method", "processing_charges",
  "bank_valuation", "accepted_weight", "accepted_purity", "cost_allocation", "responsible_user", "remarks",
];

// ── Accounting (double entry into the existing voucher_entry ledger) ──────
// Bank loan = liability ledger per bank under "Secured Loans".
// Interest / penal → "Bank Interest", charges → "Bank Charges" (Indirect Expenses).
// Cash side = the ledger the user picks (default "Cash").
// Customer-loan ledgers and the customer interest engine are not touched.
async function findOrCreateGroup(conn, ctx, name, nature) {
  const [g] = await conn.query("SELECT groupcode FROM group_details WHERE tenant_id = ? AND group_name = ? LIMIT 1", [ctx.tenantId, name]);
  if (g) return Number(g.groupcode);
  const res = await conn.query(
    "INSERT INTO group_details (tenant_id, group_name, nature_of_group, primary_group, created_by) VALUES (?,?,?,'Y',?)",
    [ctx.tenantId, name, nature, ctx.username],
  );
  return Number(res.insertId);
}

async function findOrCreateLedger(conn, ctx, name, groupName, nature) {
  const [l] = await conn.query("SELECT ledgercode FROM ledger_details WHERE tenant_id = ? AND ledger_name = ? LIMIT 1", [ctx.tenantId, name]);
  if (l) return Number(l.ledgercode);
  const groupcode = await findOrCreateGroup(conn, ctx, groupName, nature);
  const res = await conn.query(
    "INSERT INTO ledger_details (tenant_id, ledger_name, groupcode, created_by) VALUES (?,?,?,?)",
    [ctx.tenantId, name.slice(0, 50), groupcode, ctx.username],
  );
  return Number(res.insertId);
}

async function bankLedger(conn, ctx, bankId) {
  const [b] = await conn.query("SELECT bank_id, bank_name, bank_branch, ledger_code FROM bank WHERE bank_id = ? FOR UPDATE", [bankId]);
  if (b.ledger_code) return Number(b.ledger_code);
  const name = `Bank Loan - ${b.bank_name}${b.bank_branch ? " " + b.bank_branch : ""}`.slice(0, 50);
  const code = await findOrCreateLedger(conn, ctx, name, "Secured Loans", "Liabilities");
  await conn.query("UPDATE bank SET ledger_code = ? WHERE bank_id = ?", [code, bankId]);
  return code;
}

async function payLedger(conn, ctx, code) {
  if (code) {
    const [l] = await conn.query("SELECT ledgercode FROM ledger_details WHERE tenant_id = ? AND ledgercode = ?", [ctx.tenantId, code]);
    if (!l) throw new AppError("Pick a valid cash / bank account", 400);
    return Number(code);
  }
  return findOrCreateLedger(conn, ctx, "Cash", "Cash in Hand", "Assets");
}

async function nextVoucher(conn, ctx, typeName) {
  const [t] = await conn.query("SELECT voucher_type_code FROM voucher_types WHERE tenant_id = ? AND voucher_type = ? LIMIT 1", [ctx.tenantId, typeName]);
  let code = t && Number(t.voucher_type_code);
  if (!code) {
    const res = await conn.query("INSERT INTO voucher_types (tenant_id, voucher_type, voucher_number, created_by) VALUES (?,?,1,?)", [ctx.tenantId, typeName, ctx.username]);
    code = Number(res.insertId);
  }
  const [m] = await conn.query(
    "SELECT COALESCE(MAX(voucher_number),0) + 1 AS nxt FROM voucher_entry WHERE tenant_id = ? AND voucher_type_code = ? FOR UPDATE",
    [ctx.tenantId, code],
  );
  return { code, type: typeName, number: Number(m.nxt) };
}

const TXN_ACCOUNTS = {
  //            voucher type  debit         credit
  DISBURSAL:     ["RECEIPT", "PAY",        "LOAN"],
  CHARGE:        ["JOURNAL", "CHARGES",    "LOAN"],
  PENAL:         ["JOURNAL", "INTEREST",   "LOAN"],
  INTEREST:      ["JOURNAL", "INTEREST",   "LOAN"],
  PRINCIPAL_PAID:["PAYMENT", "LOAN",       "PAY"],
  INTEREST_PAID: ["PAYMENT", "LOAN",       "PAY"],
  CHARGE_PAID:   ["PAYMENT", "LOAN",       "PAY"],
};

/**
 * Write one bank money row + its balanced voucher. Insert-only: a mistake is
 * fixed by posting a REVERSAL (opposite entry), never by editing.
 */
async function postTxn(conn, ctx, pl, { type, amount, date, reference, remarks, payLedgerCode, reversesTxn }) {
  const amt = r2(amount);
  if (!(amt > 0)) return null;
  const loanCode = await bankLedger(conn, ctx, pl.bank_id);
  let vType, dr, cr, pay = null;
  if (type === "REVERSAL") {
    const orig = TXN_ACCOUNTS[reversesTxn.txn_type];
    vType = "JOURNAL";
    const resolve = async (side) => side === "LOAN" ? loanCode
      : side === "PAY" ? (pay = Number(reversesTxn.pay_ledger_code) || await payLedger(conn, ctx, null))
      : side === "INTEREST" ? await findOrCreateLedger(conn, ctx, "Bank Interest", "Indirect Expenses", "Expenses")
      : await findOrCreateLedger(conn, ctx, "Bank Charges", "Indirect Expenses", "Expenses");
    dr = await resolve(orig[2]);
    cr = await resolve(orig[1]);
  } else {
    const map = TXN_ACCOUNTS[type];
    if (!map) throw new AppError(`Unknown bank transaction type ${type}`, 400);
    vType = map[0];
    const resolve = async (side) => side === "LOAN" ? loanCode
      : side === "PAY" ? (pay = await payLedger(conn, ctx, payLedgerCode))
      : side === "INTEREST" ? await findOrCreateLedger(conn, ctx, "Bank Interest", "Indirect Expenses", "Expenses")
      : await findOrCreateLedger(conn, ctx, "Bank Charges", "Indirect Expenses", "Expenses");
    dr = await resolve(map[1]);
    cr = await resolve(map[2]);
  }
  const v = await nextVoucher(conn, ctx, vType);
  const res = await conn.query(
    `INSERT INTO bank_pledge_txn (tenant_id, branch_id, pledge_id, txn_type, amount, txn_date, reference,
        voucher_number, pay_ledger_code, reverses_txn_id, remarks, created_by)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
    [ctx.tenantId, pl.branch_id, pl.pledge_id, type, amt, date, s(reference) || pl.bank_loan_number,
      v.number, pay, reversesTxn ? reversesTxn.txn_id : null, s(remarks), ctx.username],
  );
  const txnId = Number(res.insertId);
  const narration = `${type.replace(/_/g, " ")} · ${pl.pledge_ref} · bank loan ${pl.bank_loan_number}${remarks ? " · " + remarks : ""}`.slice(0, 300);
  for (const [code, side] of [[dr, "dr"], [cr, "cr"]]) {
    await conn.query(
      `INSERT INTO voucher_entry (tenant_id, branch_id, voucher_type_code, voucher_number, voucher_type, voucher_date,
          particular, amount, cr_dr, transaction_type, transaction_date, reference_details, source_type, source_id,
          narration, ledger_code, created_by)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [ctx.tenantId, pl.branch_id, v.code, v.number, v.type, date, pl.pledge_ref, amt, side, "bank",
        date, s(reference) || pl.bank_loan_number, "BANK_PLEDGE_TXN", txnId, narration, code, ctx.username],
    );
  }
  return { txn_id: txnId, voucher_number: v.number, voucher_type: v.type, amount: amt };
}

async function loadTxns(conn, pledgeId) {
  return conn.query("SELECT * FROM bank_pledge_txn WHERE pledge_id = ? ORDER BY txn_date, txn_id", [pledgeId]);
}

/** Pay everything owed on a pledge as of a date (interest is posted first). */
async function settleAll(conn, ctx, pl, { date, reference, payLedgerCode, remarks }) {
  let txns = await loadTxns(conn, pl.pledge_id);
  const b = outstanding(pl, txns, new Date(date));
  if (b.interest_accrued_estimate > 0) {
    await postTxn(conn, ctx, pl, { type: "INTEREST", amount: b.interest_accrued_estimate, date, reference, remarks: "Interest up to settlement" });
  }
  txns = await loadTxns(conn, pl.pledge_id);
  const after = outstanding(pl, txns, new Date(date));
  await postTxn(conn, ctx, pl, { type: "CHARGE_PAID", amount: after.charges_due, date, reference, payLedgerCode, remarks });
  await postTxn(conn, ctx, pl, { type: "INTEREST_PAID", amount: after.interest_unpaid_posted, date, reference, payLedgerCode, remarks });
  await postTxn(conn, ctx, pl, { type: "PRINCIPAL_PAID", amount: after.principal_outstanding, date, reference, payLedgerCode, remarks });
  return after.settlement_amount;
}

async function createPledge(ctx, body) {
  const bankId = Number(body.bank_id);
  const pocketIds = [...new Set((body.pocket_ids || []).map(Number).filter(Boolean))];
  if (!bankId) throw new AppError("Select a bank", 400);
  if (!pocketIds.length) throw new AppError("Select at least one sealed pocket", 400);
  for (const f of ["borrower_name", "bank_loan_number", "pledge_date"]) {
    if (!s(body[f])) throw new AppError(`${f.replace(/_/g, " ")} is required`, 400);
  }
  if (!(n(body.principal) > 0)) throw new AppError("Principal must be more than 0", 400);
  if (n(body.interest_rate) < 0 || n(body.interest_rate) > 60) throw new AppError("Interest rate looks wrong", 400);

  return withTx(async (conn) => {
    const [bank] = await conn.query("SELECT * FROM bank WHERE bank_id = ? AND tenant_id = ?", [bankId, ctx.tenantId]);
    if (!bank) throw new AppError("Bank not found", 404);
    if (bank.status !== "A") throw new AppError("This bank is inactive", 409);
    if (!bank.allows_pooled_collateral || !bank.approval_ref) {
      throw new AppError("This bank has no written approval for pooled customer collateral on file. Update the bank first.", 409);
    }
    const pockets = await conn.query(
      `SELECT * FROM bank_pocket WHERE tenant_id = ? AND pocket_id IN (${pocketIds.map(() => "?").join(",")}) FOR UPDATE`,
      [ctx.tenantId, ...pocketIds],
    );
    if (pockets.length !== pocketIds.length) throw new AppError("One or more pockets were not found", 404);
    for (const p of pockets) {
      assertBranch(ctx, p.branch_id);
      if (!["SEALED", "IN_VAULT", "RETRIEVED"].includes(p.status)) {
        throw new AppError(`Pocket ${p.pocket_number} is ${p.status}; only sealed pockets in the branch/vault can be pledged`, 409);
      }
      if (!p.verified_by) throw new AppError(`Pocket ${p.pocket_number} is not verified by a second person yet`, 409);
    }
    const branchId = Number(body.branch_id || pockets[0].branch_id);
    assertBranch(ctx, branchId);
    const pledgeRef = await nextNumber(conn, ctx.tenantId, "bank_pledge", "pledge_ref", "BPL");
    const data = {};
    for (const f of PLEDGE_FIELDS) if (body[f] !== undefined && body[f] !== "") data[f] = body[f];
    data.interest_method = data.interest_method || bank.interest_method || "D";
    if (data.interest_rate === undefined && bank.default_interest_rate !== null) data.interest_rate = bank.default_interest_rate;
    if (data.disbursed_amount === undefined) data.disbursed_amount = data.principal;
    const cols = Object.keys(data);
    const res = await conn.query(
      `INSERT INTO bank_pledge (tenant_id, branch_id, bank_id, pledge_ref, created_by, ${cols.join(",")})
       VALUES (?,?,?,?,?, ${cols.map(() => "?").join(",")})`,
      [ctx.tenantId, branchId, bankId, pledgeRef, ctx.username, ...cols.map((c) => data[c])],
    );
    const pledgeId = Number(res.insertId);
    for (const p of pockets) {
      await conn.query(
        "INSERT INTO bank_pledge_pocket (tenant_id, branch_id, pledge_id, pocket_id, linked_by) VALUES (?,?,?,?,?)",
        [ctx.tenantId, p.branch_id, pledgeId, p.pocket_id, ctx.username],
      );
    }
    await audit(conn, ctx, "bank_pledge", pledgeId, "INSERT", null, { pledge_ref: pledgeRef, bank_id: bankId, pocket_ids: pocketIds, ...data }, "Bank pledge drafted");
    return { pledge_id: pledgeId, pledge_ref: pledgeRef, status: "DRAFT" };
  });
}

async function lockPledge(conn, ctx, pledgeId) {
  const [pl] = await conn.query("SELECT * FROM bank_pledge WHERE pledge_id = ? AND tenant_id = ? FOR UPDATE", [pledgeId, ctx.tenantId]);
  if (!pl) throw new AppError("Bank pledge not found", 404);
  assertBranch(ctx, pl.branch_id);
  return pl;
}

async function approvePledge(ctx, pledgeId, body = {}) {
  return withTx(async (conn) => {
    const pl = await lockPledge(conn, ctx, pledgeId);
    if (pl.status !== "DRAFT") throw new AppError(`Only a DRAFT pledge can be approved (this one is ${pl.status})`, 409);
    assertChecker(ctx, pl.created_by, "bank pledge");
    const payCode = body.pay_ledger_code ? Number(body.pay_ledger_code) : null;

    if (pl.previous_pledge_id) {
      // Repledge: settle the old cycle, then move the pockets to this one.
      const old = await lockPledge(conn, ctx, pl.previous_pledge_id);
      if (!["ACTIVE", "PART_RELEASED"].includes(old.status)) {
        throw new AppError(`The previous pledge ${old.pledge_ref} is ${old.status}; it can no longer be renewed`, 409);
      }
      const plan = JSON.parse(pl.repledge_plan || "{}");
      await settleAll(conn, ctx, old, {
        date: pl.pledge_date, reference: `Renewed as ${pl.pledge_ref}`, payLedgerCode: payCode, remarks: `Closed by renewal ${pl.pledge_ref}`,
      });
      await conn.query(
        "UPDATE bank_pledge_pocket SET released_at = NOW(), released_by = ? WHERE pledge_id = ? AND released_at IS NULL",
        [ctx.username, old.pledge_id],
      );
      await conn.query(
        "UPDATE bank_pledge SET status = 'RENEWED', closed_at = NOW(), closed_by = ?, updated_by = ? WHERE pledge_id = ?",
        [ctx.username, ctx.username, old.pledge_id],
      );
      const ids = [...(plan.carry || []), ...(plan.add || [])].map(Number);
      if (!ids.length) throw new AppError("The renewal carries no pockets", 409);
      const pockets = await conn.query(
        `SELECT * FROM bank_pocket WHERE tenant_id = ? AND pocket_id IN (${ids.map(() => "?").join(",")}) FOR UPDATE`,
        [ctx.tenantId, ...ids],
      );
      for (const p of pockets) {
        if ((plan.add || []).map(Number).includes(Number(p.pocket_id))) {
          if (!["SEALED", "IN_VAULT", "RETRIEVED"].includes(p.status) || !p.verified_by) {
            throw new AppError(`Added pocket ${p.pocket_number} must be sealed, verified and in our custody`, 409);
          }
        }
        await conn.query(
          "INSERT INTO bank_pledge_pocket (tenant_id, branch_id, pledge_id, pocket_id, linked_by) VALUES (?,?,?,?,?)",
          [ctx.tenantId, p.branch_id, pl.pledge_id, p.pocket_id, ctx.username],
        );
        if (p.status === "AT_BANK") {
          await insertMovement(conn, ctx, p, {
            toStatus: "AT_BANK", fromLocation: p.location, toLocation: p.location, pledgeId: pl.pledge_id,
            movementType: "REPLEDGED", remarks: `Repledged from ${old.pledge_ref} to ${pl.pledge_ref}`,
          });
        }
      }
      await audit(conn, ctx, "bank_pledge", old.pledge_id, "UPDATE", { status: old.status }, { status: "RENEWED", renewed_as: pl.pledge_ref }, "Bank pledge renewed");
    }

    await conn.query(
      "UPDATE bank_pledge SET status = 'ACTIVE', approved_by = ?, approved_at = NOW(), updated_by = ? WHERE pledge_id = ?",
      [ctx.username, ctx.username, pledgeId],
    );
    await postTxn(conn, ctx, pl, { type: "DISBURSAL", amount: pl.principal, date: pl.pledge_date, remarks: "Bank loan principal", payLedgerCode: payCode });
    await postTxn(conn, ctx, pl, { type: "CHARGE", amount: pl.processing_charges, date: pl.pledge_date, remarks: "Processing charges" });
    await audit(conn, ctx, "bank_pledge", pledgeId, "UPDATE", { status: "DRAFT" }, { status: "ACTIVE", approved_by: ctx.username }, "Bank pledge approved (checker)");
    return { status: "ACTIVE" };
  });
}

/**
 * Repledge / renewal. type A: same pockets, new loan. B: same pockets + new
 * pockets. C: some pockets released, the rest (+ optional new) renewed.
 * Creates a DRAFT; an admin's approval settles the old cycle and moves pockets.
 */
async function createRepledge(ctx, oldId, body) {
  const type = String(body.repledge_type || "").toUpperCase();
  if (!["A", "B", "C"].includes(type)) throw new AppError("repledge_type must be A, B or C", 400);
  for (const f of ["bank_loan_number", "pledge_date"]) if (!s(body[f])) throw new AppError(`${f.replace(/_/g, " ")} is required`, 400);
  if (!(n(body.principal) > 0)) throw new AppError("New principal must be more than 0", 400);
  const add = [...new Set((body.add_pocket_ids || []).map(Number).filter(Boolean))];
  const release = [...new Set((body.release_pocket_ids || []).map(Number).filter(Boolean))];
  if (type === "A" && (add.length || release.length)) throw new AppError("Type A keeps the same pockets: nothing added or released", 400);
  if (type === "B" && !add.length) throw new AppError("Type B needs at least one added pocket", 400);
  if (type === "B" && release.length) throw new AppError("Type B does not release pockets; use type C", 400);
  if (type === "C" && !release.length) throw new AppError("Type C needs at least one released pocket", 400);

  return withTx(async (conn) => {
    const old = await lockPledge(conn, ctx, oldId);
    if (!["ACTIVE", "PART_RELEASED"].includes(old.status)) throw new AppError(`Only an active pledge can be renewed (this one is ${old.status})`, 409);
    const [pending] = await conn.query("SELECT pledge_ref FROM bank_pledge WHERE previous_pledge_id = ? AND status = 'DRAFT'", [old.pledge_id]);
    if (pending) throw new AppError(`A renewal draft ${pending.pledge_ref} already exists for this pledge`, 409);
    const [bank] = await conn.query("SELECT * FROM bank WHERE bank_id = ?", [old.bank_id]);
    if (!bank.allows_pooled_collateral || !bank.approval_ref) throw new AppError("The bank's pooled-collateral approval is no longer on file", 409);
    if (type === "C" && !bank.allows_partial_release) throw new AppError(`${bank.bank_name} does not allow partial release. Settle the loan fully or renew without releasing (type A/B).`, 409);

    const current = (await conn.query("SELECT pocket_id FROM bank_pledge_pocket WHERE pledge_id = ? AND released_at IS NULL", [old.pledge_id])).map((r) => Number(r.pocket_id));
    const bad = release.filter((id) => !current.includes(id));
    if (bad.length) throw new AppError("A released pocket is not under this pledge", 400);
    const carry = current.filter((id) => !release.includes(id));
    if (!carry.length && !add.length) throw new AppError("The new cycle must hold at least one pocket", 400);
    if (add.length) {
      const rows = await conn.query(
        `SELECT p.*, bpp.link_id FROM bank_pocket p LEFT JOIN bank_pledge_pocket bpp ON bpp.active_pocket_id = p.pocket_id
          WHERE p.tenant_id = ? AND p.pocket_id IN (${add.map(() => "?").join(",")})`,
        [ctx.tenantId, ...add],
      );
      if (rows.length !== add.length) throw new AppError("An added pocket was not found", 404);
      for (const p of rows) {
        assertBranch(ctx, p.branch_id);
        if (p.link_id) throw new AppError(`Pocket ${p.pocket_number} is already under a bank pledge`, 409);
        if (!["SEALED", "IN_VAULT", "RETRIEVED"].includes(p.status) || !p.verified_by) {
          throw new AppError(`Pocket ${p.pocket_number} must be sealed and verified before it is added`, 409);
        }
      }
    }
    const pledgeRef = await nextNumber(conn, ctx.tenantId, "bank_pledge", "pledge_ref", "BPL");
    const data = {
      borrower_name: s(body.borrower_name) || old.borrower_name,
      bank_loan_number: s(body.bank_loan_number),
      bank_pocket_number: s(body.bank_pocket_number) || old.bank_pocket_number,
      pledge_date: body.pledge_date,
      maturity_date: body.maturity_date || null,
      principal: r2(body.principal),
      disbursed_amount: r2(body.disbursed_amount || body.principal),
      interest_rate: body.interest_rate !== undefined && body.interest_rate !== "" ? n(body.interest_rate) : n(old.interest_rate),
      interest_method: body.interest_method || old.interest_method,
      processing_charges: r2(body.processing_charges || 0),
      bank_valuation: body.bank_valuation || null,
      accepted_weight: body.accepted_weight || null,
      accepted_purity: body.accepted_purity || null,
      cost_allocation: body.cost_allocation || old.cost_allocation,
      responsible_user: s(body.responsible_user),
      remarks: s(body.remarks),
    };
    const cols = Object.keys(data);
    const res = await conn.query(
      `INSERT INTO bank_pledge (tenant_id, branch_id, bank_id, pledge_ref, created_by, previous_pledge_id, repledge_type, repledge_plan, ${cols.join(",")})
       VALUES (?,?,?,?,?,?,?,?, ${cols.map(() => "?").join(",")})`,
      [ctx.tenantId, old.branch_id, old.bank_id, pledgeRef, ctx.username, old.pledge_id, type,
        JSON.stringify({ carry, add, release }), ...cols.map((c) => data[c])],
    );
    const id = Number(res.insertId);
    await audit(conn, ctx, "bank_pledge", id, "INSERT", null, { pledge_ref: pledgeRef, renews: old.pledge_ref, type, carry, add, release, ...data }, "Repledge drafted");
    return { pledge_id: id, pledge_ref: pledgeRef, status: "DRAFT", carry, add, release };
  });
}

async function cancelPledge(ctx, pledgeId, reason) {
  if (!s(reason)) throw new AppError("Give a reason for cancelling", 400);
  return withTx(async (conn) => {
    const pl = await lockPledge(conn, ctx, pledgeId);
    if (pl.status !== "DRAFT") throw new AppError("Only a DRAFT pledge can be cancelled. An active pledge is closed by settlement.", 409);
    await conn.query(
      "UPDATE bank_pledge_pocket SET released_at = NOW(), released_by = ? WHERE pledge_id = ? AND released_at IS NULL",
      [ctx.username, pledgeId],
    );
    await conn.query("UPDATE bank_pledge SET status = 'CANCELLED', remarks = ?, updated_by = ? WHERE pledge_id = ?",
      [s(reason), ctx.username, pledgeId]);
    await audit(conn, ctx, "bank_pledge", pledgeId, "UPDATE", { status: "DRAFT" }, { status: "CANCELLED", reason }, "Bank pledge cancelled");
    return { status: "CANCELLED" };
  });
}

async function getPledge(ctx, pledgeId) {
  return withConn(async (conn) => {
    const [pl] = await conn.query(
      `SELECT pl.*, bk.bank_name, bk.bank_branch, bk.ifsc, bk.allows_partial_release, bk.approval_ref
         FROM bank_pledge pl JOIN bank bk ON bk.bank_id = pl.bank_id
        WHERE pl.pledge_id = ? AND pl.tenant_id = ?`,
      [pledgeId, ctx.tenantId],
    );
    if (!pl) throw new AppError("Bank pledge not found", 404);
    assertBranch(ctx, pl.branch_id);
    const pockets = await conn.query(
      `SELECT p.*, bpp.linked_at, bpp.released_at AS unlinked_at
         FROM bank_pledge_pocket bpp JOIN bank_pocket p ON p.pocket_id = bpp.pocket_id
        WHERE bpp.pledge_id = ? ORDER BY bpp.link_id`,
      [pledgeId],
    );
    const items = pockets.length
      ? await conn.query(
        `SELECT i.*, p.pocket_number, g.gold_name, l.packet_number_code, c.customer_code,
                CONCAT_WS(' ', c.first_name, c.last_name) AS customer_name, c.phone_number
           FROM bank_pocket_item i
           JOIN bank_pocket p ON p.pocket_id = i.pocket_id
           JOIN gold g ON g.gold_id = i.gold_id
           JOIN loan l ON l.loan_id = i.loan_id
           JOIN customer c ON c.customer_id = i.customer_id
          WHERE i.pocket_id IN (${pockets.map(() => "?").join(",")}) AND i.removed_at IS NULL
          ORDER BY p.pocket_number, c.customer_id, i.gold_id`,
        pockets.map((p) => p.pocket_id),
      )
      : [];
    const txns = await conn.query(
      `SELECT t.*, l.ledger_name AS pay_ledger_name FROM bank_pledge_txn t
         LEFT JOIN ledger_details l ON l.ledgercode = t.pay_ledger_code
        WHERE t.pledge_id = ? ORDER BY t.txn_date, t.txn_id`,
      [pledgeId],
    );
    let plan = null;
    if (pl.repledge_plan) {
      const pj = JSON.parse(pl.repledge_plan);
      const ids = [...(pj.carry || []), ...(pj.add || []), ...(pj.release || [])];
      const rows = ids.length
        ? await conn.query(`SELECT pocket_id, pocket_number, revision, status, net_weight, total_customers FROM bank_pocket WHERE pocket_id IN (${ids.map(() => "?").join(",")})`, ids)
        : [];
      const pick = (list) => (list || []).map((id) => rows.find((r) => Number(r.pocket_id) === Number(id))).filter(Boolean);
      plan = { carry: pick(pj.carry), add: pick(pj.add), release: pick(pj.release) };
    }
    // Full renewal chain: walk back and forward.
    const history = [];
    let prev = pl.previous_pledge_id;
    while (prev) {
      const [h] = await conn.query("SELECT pledge_id, pledge_ref, bank_loan_number, status, pledge_date, principal, interest_rate, previous_pledge_id FROM bank_pledge WHERE pledge_id = ?", [prev]);
      if (!h) break;
      history.push(h);
      prev = h.previous_pledge_id;
    }
    const next = await conn.query("SELECT pledge_id, pledge_ref, bank_loan_number, status, pledge_date FROM bank_pledge WHERE previous_pledge_id = ?", [pledgeId]);
    return {
      pledge: pl,
      balance: ["ACTIVE", "PART_RELEASED"].includes(pl.status) ? outstanding(pl, txns) : null,
      plan,
      pockets,
      items,
      txns,
      history,
      renewed_as: next,
    };
  });
}

// ============================================================================
// GOLD TRACKING (global search, forward + reverse)
// ============================================================================
async function trace(ctx, q) {
  const term = s(q);
  if (!term || term.length < 2) throw new AppError("Type at least 2 characters to search", 400);
  const like = `%${term}%`;
  const bf = branchFilter(ctx, "l.branch_id");
  const asId = /^\d+$/.test(term) ? Number(term) : -1;
  return withConn(async (conn) => {
    const rows = await conn.query(
      `SELECT c.customer_id, c.customer_code, CONCAT_WS(' ', c.first_name, c.last_name) AS customer_name, c.phone_number,
              g.gold_id, g.gold_name, g.gold_type, g.quantity, g.gross_weight, g.weight AS net_weight, g.purity,
              l.loan_id, l.packet_number_code, l.loan_amount, l.loan_status, l.loan_date, l.branch_id,
              p.pocket_id, p.pocket_number, p.revision, p.status AS pocket_status, p.seal_number, p.location, p.custodian,
              pl.pledge_id, pl.pledge_ref, pl.bank_loan_number, pl.bank_pocket_number, pl.status AS pledge_status,
              pl.maturity_date, bk.bank_name, bk.bank_branch, bk.allows_partial_release
         FROM gold g
         JOIN loan_gold lg ON lg.gold_id = g.gold_id
         JOIN loan l ON l.loan_id = lg.loan_id AND l.deleted_at IS NULL
         JOIN customer c ON c.customer_id = l.customer_id
         LEFT JOIN bank_pocket_item i ON i.active_gold_id = g.gold_id
         LEFT JOIN bank_pocket p ON p.pocket_id = i.pocket_id
         LEFT JOIN bank_pledge_pocket bpp ON bpp.active_pocket_id = p.pocket_id
         LEFT JOIN bank_pledge pl ON pl.pledge_id = bpp.pledge_id
         LEFT JOIN bank bk ON bk.bank_id = pl.bank_id
        WHERE g.tenant_id = ? ${bf.sql}
          AND l.loan_status NOT IN ('DEL','R','RN') -- RN = old loan replaced by its renewal; the new loan carries the same gold
          AND (CONCAT_WS(' ', c.first_name, c.last_name) LIKE ? OR c.phone_number LIKE ? OR c.customer_code LIKE ?
               OR l.packet_number_code LIKE ? OR l.loan_id = ? OR g.gold_id = ?
               OR p.pocket_number LIKE ? OR p.seal_number LIKE ?
               OR pl.pledge_ref LIKE ? OR pl.bank_loan_number LIKE ? OR pl.bank_pocket_number LIKE ?
               OR g.gold_id IN (SELECT i2.gold_id FROM bank_pocket_item i2
                                  JOIN bank_pocket p2 ON p2.pocket_id = i2.pocket_id
                                 WHERE p2.tenant_id = ? AND (p2.pocket_number LIKE ? OR p2.seal_number LIKE ?)))
        ORDER BY c.customer_id, l.loan_id, g.gold_id
        LIMIT 300`,
      [ctx.tenantId, ...bf.params, like, like, like, like, asId, asId, like, like, like, like, like, ctx.tenantId, like, like],
    );

    // Pledge balances for every pledge that appears.
    const pledgeIds = [...new Set(rows.map((r) => r.pledge_id).filter(Boolean))];
    const balances = {};
    if (pledgeIds.length) {
      const pls = await conn.query(`SELECT * FROM bank_pledge WHERE pledge_id IN (${pledgeIds.map(() => "?").join(",")})`, pledgeIds);
      const txns = await conn.query(`SELECT * FROM bank_pledge_txn WHERE pledge_id IN (${pledgeIds.map(() => "?").join(",")})`, pledgeIds);
      for (const pl of pls) balances[pl.pledge_id] = outstanding(pl, txns.filter((t) => t.pledge_id === pl.pledge_id));
    }

    // Pocket history per gold item (every pocket it ever sat in).
    const goldIds = [...new Set(rows.map((r) => r.gold_id))];
    const history = goldIds.length
      ? await conn.query(
        `SELECT i.gold_id, i.added_at, i.removed_at, i.removal_reason, p.pocket_number, p.revision,
                pl.pledge_ref, pl.bank_loan_number, pl.status AS pledge_status, bk.bank_name
           FROM bank_pocket_item i
           JOIN bank_pocket p ON p.pocket_id = i.pocket_id
           LEFT JOIN bank_pledge_pocket bpp ON bpp.pocket_id = p.pocket_id
           LEFT JOIN bank_pledge pl ON pl.pledge_id = bpp.pledge_id
           LEFT JOIN bank bk ON bk.bank_id = pl.bank_id
          WHERE i.gold_id IN (${goldIds.map(() => "?").join(",")})
          ORDER BY i.added_at, bpp.linked_at`,
        goldIds,
      )
      : [];

    return rows.map((r) => {
      const where = !r.pocket_id
        ? "BRANCH (customer packet, not in a pocket)"
        : r.pledge_id && ["ACTIVE", "PART_RELEASED"].includes(r.pledge_status)
          ? `${r.bank_name} — loan ${r.bank_loan_number}${r.bank_pocket_number ? `, bank pocket ${r.bank_pocket_number}` : ""} (${r.location})`
          : `Pocket ${r.pocket_number} at ${r.location}`;
      const atBank = r.pocket_status && ["DISPATCHED", "AT_BANK"].includes(r.pocket_status);
      return {
        ...r,
        current_location: where,
        bank_balance: r.pledge_id ? balances[r.pledge_id] || null : null,
        redemption: !r.pocket_id
          ? "Can be released from the branch after the customer loan is closed"
          : atBank
            ? (r.allows_partial_release
              ? "With the bank: the bank allows partial release — pay the bank's release amount, collect the pocket, then release"
              : "With the bank: the bank does NOT allow partial release — settle the whole bank loan, or substitute collateral, before collecting")
            : "In our custody: open the sealed pocket with two people present, then release",
        history: history.filter((h) => h.gold_id === r.gold_id),
      };
    });
  });
}

// ============================================================================
// DASHBOARD + MOVEMENT REGISTER
// ============================================================================
async function summary(ctx) {
  const bfP = branchFilter(ctx, "branch_id");
  return withConn(async (conn) => {
    const [pk] = await conn.query(
      `SELECT COUNT(*) AS pockets, COALESCE(SUM(net_weight),0) AS net_weight,
              SUM(status IN ('DISPATCHED','AT_BANK')) AS at_bank,
              SUM(status = 'DISPATCHED') AS awaiting_ack,
              SUM(status = 'SEALED' AND verified_by IS NULL) AS awaiting_verify
         FROM bank_pocket WHERE tenant_id = ? AND status NOT IN ('CLOSED','SUPERSEDED') ${bfP.sql}`,
      [ctx.tenantId, ...bfP.params],
    );
    const [cu] = await conn.query(
      `SELECT COUNT(DISTINCT i.customer_id) AS customers
         FROM bank_pocket_item i
         JOIN bank_pledge_pocket bpp ON bpp.active_pocket_id = i.pocket_id
         JOIN bank_pledge pl ON pl.pledge_id = bpp.pledge_id AND pl.status IN ('ACTIVE','PART_RELEASED')
        WHERE i.tenant_id = ? AND i.removed_at IS NULL ${branchFilter(ctx, "i.branch_id").sql}`,
      [ctx.tenantId, ...bfP.params],
    );
    const pledges = await listPledges(ctx, {});
    const active = pledges.filter((p) => ["ACTIVE", "PART_RELEASED"].includes(p.status));
    const soon = new Date(Date.now() + 30 * 86400000);
    const [mv] = await conn.query(
      `SELECT COUNT(*) AS pending FROM custody_movement WHERE tenant_id = ? AND verification_status = 'PENDING' ${bfP.sql}`,
      [ctx.tenantId, ...bfP.params],
    );
    const [rd] = await conn.query(
      `SELECT COUNT(*) AS open FROM gold_redemption WHERE tenant_id = ? AND status = "OPEN" ${bfP.sql}`,
      [ctx.tenantId, ...bfP.params],
    );
    return {
      open_redemptions: n(rd.open),
      active_pockets: n(pk.pockets),
      pockets_at_bank: n(pk.at_bank),
      awaiting_bank_ack: n(pk.awaiting_ack),
      pockets_awaiting_verification: n(pk.awaiting_verify),
      gold_weight_in_pockets: r3(pk.net_weight),
      customers_linked: n(cu.customers),
      active_pledges: active.length,
      draft_pledges: pledges.filter((p) => p.status === "DRAFT").length,
      bank_principal: r2(active.reduce((a, p) => a + n(p.principal_outstanding), 0)),
      bank_outstanding: r2(active.reduce((a, p) => a + n(p.settlement_amount), 0)),
      accrued_interest: r2(active.reduce((a, p) => a + n(p.interest_accrued_estimate), 0)),
      upcoming_maturities: active.filter((p) => p.maturity_date && new Date(p.maturity_date) <= soon).length,
      movements_awaiting_check: n(mv.pending),
    };
  });
}

async function listMovements(ctx, { pocketId, status } = {}) {
  const bf = branchFilter(ctx, "m.branch_id");
  const params = [ctx.tenantId, ...bf.params];
  let extra = "";
  if (pocketId) { extra += " AND m.pocket_id = ?"; params.push(pocketId); }
  if (status) { extra += " AND m.verification_status = ?"; params.push(status); }
  return withConn((conn) =>
    conn.query(
      `SELECT m.*, p.pocket_number, pl.pledge_ref, pl.bank_loan_number
         FROM custody_movement m
         JOIN bank_pocket p ON p.pocket_id = m.pocket_id
         LEFT JOIN bank_pledge pl ON pl.pledge_id = m.pledge_id
        WHERE m.tenant_id = ? ${bf.sql} ${extra}
        ORDER BY m.movement_id DESC LIMIT 500`,
      params,
    ),
  );
}

module.exports = {
  ALLOWED_MOVES,
  listBanks, createBank, updateBank,
  listEligibleGold, createPocket, addPocketItems, removePocketItem,
  sealPocket, verifyPocket, movePocket, verifyMovement, listPockets, getPocket,
  listPledges, createPledge, approvePledge, cancelPledge, getPledge,
  trace, summary, listMovements,
  createRepledge,
  _outstanding: outstanding,
  // internals shared with BankOpsService
  _core: {
    n, r2, r3, s, withTx, withConn, audit, assertBranch, assertChecker, branchFilter, nextNumber,
    lockPocket, lockPledge, insertMovement, recalcPocket, outstanding, liveTxns, postTxn, settleAll, loadTxns,
    ALLOWED_MOVES, MOVEMENT_LABEL, DEFAULT_LOCATION,
  },
};

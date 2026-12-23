/**
 * ============================================================================
 * BANK PLEDGE — operations (phases 2–4)
 * ============================================================================
 *  Finance   : payment, interest posting, charges, reversal, close, cost split
 *  Redemption: the guided 10-step customer gold release
 *  Custody   : physical stock check (reconciliation)
 *  Documents : bank receipts, release letters, pocket photos (never deleted)
 *  Reports   : 10 registers
 *
 * Every money row goes through core.postTxn → bank_pledge_txn (insert-only)
 * + a balanced voucher in voucher_entry. The customer-loan interest engine is
 * not used or changed here.
 * ============================================================================
 */
const fs = require("fs");
const path = require("path");
const { AppError } = require("../../Logics/AppError");
const Bank = require("./BankService");

const {
  n, r2, r3, s, withTx, withConn, audit, assertBranch, assertChecker, branchFilter, nextNumber,
  lockPocket, lockPledge, insertMovement, recalcPocket, outstanding, liveTxns, postTxn, settleAll, loadTxns,
} = Bank._core;

const today = () => new Date().toISOString().slice(0, 10);
const LIVE = ["ACTIVE", "PART_RELEASED"];

// ============================================================================
// FINANCE
// ============================================================================

/** Post bank interest from the last posting up to `upto` (default today). */
async function postInterest(ctx, pledgeId, body = {}) {
  const upto = body.upto_date || today();
  return withTx(async (conn) => {
    const pl = await lockPledge(conn, ctx, pledgeId);
    if (!LIVE.includes(pl.status)) throw new AppError(`Interest can be posted only on an active pledge (this is ${pl.status})`, 409);
    const b = outstanding(pl, await loadTxns(conn, pl.pledge_id), new Date(upto));
    if (!(b.interest_accrued_estimate > 0)) throw new AppError("No new interest to post up to that date", 409);
    const t = await postTxn(conn, ctx, pl, {
      type: "INTEREST", amount: b.interest_accrued_estimate, date: upto, reference: body.reference,
      remarks: s(body.remarks) || `Interest ${b.days_since_interest} day(s) @ ${pl.interest_rate}% ${pl.interest_method === "M" ? "monthly" : "daily"}`,
    });
    await audit(conn, ctx, "bank_pledge_txn", t.txn_id, "INSERT", null, t, "Bank interest posted");
    return t;
  });
}

/** Penal interest or a bank charge the bank has levied. */
async function addCharge(ctx, pledgeId, body = {}) {
  const type = String(body.txn_type || "CHARGE").toUpperCase();
  if (!["CHARGE", "PENAL"].includes(type)) throw new AppError("txn_type must be CHARGE or PENAL", 400);
  if (!(n(body.amount) > 0)) throw new AppError("Amount must be more than 0", 400);
  return withTx(async (conn) => {
    const pl = await lockPledge(conn, ctx, pledgeId);
    if (!LIVE.includes(pl.status)) throw new AppError("Charges can be added only on an active pledge", 409);
    const t = await postTxn(conn, ctx, pl, { type, amount: body.amount, date: body.txn_date || today(), reference: body.reference, remarks: body.remarks });
    await audit(conn, ctx, "bank_pledge_txn", t.txn_id, "INSERT", null, t, `Bank ${type.toLowerCase()} added`);
    return t;
  });
}

/**
 * A payment to the bank. Interest is brought up to the payment date first,
 * then the money goes to charges → interest → principal (usual bank order),
 * unless `split` gives the bank's own split.
 */
async function recordPayment(conn, ctx, pl, body) {
  const amount = r2(body.amount);
  if (!(amount > 0)) throw new AppError("Payment amount must be more than 0", 400);
  const date = body.txn_date || today();
  let txns = await loadTxns(conn, pl.pledge_id);
  const pre = outstanding(pl, txns, new Date(date));
  if (pre.interest_accrued_estimate > 0) {
    await postTxn(conn, ctx, pl, { type: "INTEREST", amount: pre.interest_accrued_estimate, date, reference: body.reference, remarks: "Interest up to payment date" });
  }
  txns = await loadTxns(conn, pl.pledge_id);
  const b = outstanding(pl, txns, new Date(date));
  if (amount > b.settlement_amount + 0.005) {
    throw new AppError(`Payment ₹${amount} is more than the total due ₹${b.settlement_amount}`, 400);
  }
  let parts;
  if (body.split) {
    parts = { CHARGE_PAID: r2(body.split.charges), INTEREST_PAID: r2(body.split.interest), PRINCIPAL_PAID: r2(body.split.principal) };
    if (Math.abs(parts.CHARGE_PAID + parts.INTEREST_PAID + parts.PRINCIPAL_PAID - amount) > 0.005) throw new AppError("The split does not add up to the amount", 400);
    if (parts.CHARGE_PAID > b.charges_due + 0.005 || parts.INTEREST_PAID > b.interest_unpaid_posted + 0.005 || parts.PRINCIPAL_PAID > b.principal_outstanding + 0.005) {
      throw new AppError("The split pays more than is due on one of the heads", 400);
    }
  } else {
    let left = amount;
    const take = (due) => { const x = r2(Math.min(left, due)); left = r2(left - x); return x; };
    parts = { CHARGE_PAID: take(b.charges_due), INTEREST_PAID: take(b.interest_unpaid_posted), PRINCIPAL_PAID: take(b.principal_outstanding) };
  }
  const posted = [];
  for (const [type, amt] of Object.entries(parts)) {
    const t = await postTxn(conn, ctx, pl, { type, amount: amt, date, reference: body.reference, payLedgerCode: body.pay_ledger_code, remarks: body.remarks });
    if (t) posted.push(t);
  }
  const after = outstanding(pl, await loadTxns(conn, pl.pledge_id), new Date(date));
  return { posted, balance: after };
}

async function payBank(ctx, pledgeId, body = {}) {
  return withTx(async (conn) => {
    const pl = await lockPledge(conn, ctx, pledgeId);
    if (!LIVE.includes(pl.status)) throw new AppError("Payments can be recorded only on an active pledge", 409);
    const out = await recordPayment(conn, ctx, pl, body);
    await audit(conn, ctx, "bank_pledge", pl.pledge_id, "UPDATE", null, { payment: body.amount, posted: out.posted }, "Bank payment recorded");
    return out;
  });
}

/** Undo a wrong entry by posting its opposite. The original stays visible. */
async function reverseTxn(ctx, pledgeId, txnId, body = {}) {
  if (!s(body.reason)) throw new AppError("Give a reason for the reversal", 400);
  return withTx(async (conn) => {
    const pl = await lockPledge(conn, ctx, pledgeId);
    const [t] = await conn.query("SELECT * FROM bank_pledge_txn WHERE txn_id = ? AND pledge_id = ? FOR UPDATE", [txnId, pl.pledge_id]);
    if (!t) throw new AppError("Entry not found", 404);
    if (t.txn_type === "REVERSAL") throw new AppError("A reversal cannot itself be reversed; post the entry again instead", 409);
    if (t.txn_type === "DISBURSAL") throw new AppError("The loan disbursal cannot be reversed. Cancel or settle the pledge instead.", 409);
    const [done] = await conn.query("SELECT txn_id FROM bank_pledge_txn WHERE reverses_txn_id = ?", [t.txn_id]);
    if (done) throw new AppError("This entry is already reversed", 409);
    assertChecker(ctx, t.created_by, "entry");
    const r = await postTxn(conn, ctx, pl, { type: "REVERSAL", amount: t.amount, date: body.txn_date || today(), reference: `Reverses #${t.txn_id}`, remarks: s(body.reason), reversesTxn: t });
    await audit(conn, ctx, "bank_pledge_txn", r.txn_id, "INSERT", t, r, "Bank entry reversed");
    return r;
  });
}

/** Close a fully settled pledge; its pockets are freed to come back. */
async function closePledge(ctx, pledgeId, body = {}) {
  return withTx(async (conn) => {
    const pl = await lockPledge(conn, ctx, pledgeId);
    if (!LIVE.includes(pl.status)) throw new AppError(`Only an active pledge can be closed (this is ${pl.status})`, 409);
    if (body.settle) {
      await settleAll(conn, ctx, pl, { date: body.txn_date || today(), reference: body.reference, payLedgerCode: body.pay_ledger_code, remarks: "Full settlement" });
    }
    const b = outstanding(pl, await loadTxns(conn, pl.pledge_id), new Date(body.txn_date || today()));
    if (b.settlement_amount > 0.005) {
      throw new AppError(`₹${b.settlement_amount} is still due to the bank. Record the payment (or tick "settle in full") first.`, 409);
    }
    await conn.query("UPDATE bank_pledge_pocket SET released_at = NOW(), released_by = ? WHERE pledge_id = ? AND released_at IS NULL", [ctx.username, pl.pledge_id]);
    await conn.query(
      "UPDATE bank_pledge SET status = 'CLOSED', closed_at = NOW(), closed_by = ?, release_ref = ?, updated_by = ? WHERE pledge_id = ?",
      [ctx.username, s(body.release_ref), ctx.username, pl.pledge_id],
    );
    await audit(conn, ctx, "bank_pledge", pl.pledge_id, "UPDATE", { status: pl.status }, { status: "CLOSED" }, "Bank pledge closed");
    return { status: "CLOSED", note: "Record the pocket movements (released by bank → retrieved) for each pocket." };
  });
}

/** Bank interest + charges shared out to customers by the pledge's method. */
async function allocation(ctx, pledgeId) {
  return withConn(async (conn) => {
    const [pl] = await conn.query("SELECT * FROM bank_pledge WHERE pledge_id = ? AND tenant_id = ?", [pledgeId, ctx.tenantId]);
    if (!pl) throw new AppError("Bank pledge not found", 404);
    assertBranch(ctx, pl.branch_id);
    const txns = liveTxns(await loadTxns(conn, pledgeId));
    const cost = txns.filter((t) => ["INTEREST", "PENAL", "CHARGE"].includes(t.txn_type)).reduce((a, t) => a + n(t.amount), 0);
    const rows = await conn.query(
      `SELECT i.customer_id, CONCAT_WS(' ', c.first_name, c.last_name) AS customer_name, c.customer_code,
              SUM(i.net_weight) AS net_weight, COUNT(*) AS items,
              (SELECT SUM(l.loan_amount) FROM loan l WHERE l.loan_id IN
                 (SELECT DISTINCT i2.loan_id FROM bank_pocket_item i2 JOIN bank_pledge_pocket b2 ON b2.pocket_id = i2.pocket_id
                   WHERE b2.pledge_id = ? AND i2.customer_id = i.customer_id)) AS loan_amount
         FROM bank_pledge_pocket bpp
         JOIN bank_pocket_item i ON i.pocket_id = bpp.pocket_id
         JOIN customer c ON c.customer_id = i.customer_id
        WHERE bpp.pledge_id = ?
          AND (i.removed_at IS NULL OR (i.removed_at >= bpp.linked_at AND i.removal_reason NOT LIKE "Moved to%"))
        GROUP BY i.customer_id ORDER BY customer_name`,
      [pledgeId, pledgeId],
    );
    const base = rows.reduce((a, r) => a + (pl.cost_allocation === "LOAN_AMOUNT" ? n(r.loan_amount) : pl.cost_allocation === "EQUAL" ? 1 : n(r.net_weight)), 0) || 1;
    let given = 0;
    const out = rows.map((r, i) => {
      const w = pl.cost_allocation === "LOAN_AMOUNT" ? n(r.loan_amount) : pl.cost_allocation === "EQUAL" ? 1 : n(r.net_weight);
      // Last row takes the rounding remainder so the shares add up exactly.
      const share = i === rows.length - 1 ? r2(cost - given) : r2((cost * w) / base);
      given = r2(given + share);
      return { ...r, net_weight: r3(r.net_weight), basis: w, share_pct: r2((w / base) * 100), allocated_cost: share };
    });
    return { method: pl.cost_allocation, total_bank_cost: r2(cost), customers: out };
  });
}

// ============================================================================
// REDEMPTION — 10 steps
//   1 customer  2 gold items  3 pocket  4 bank pledge  5 settlement
//   6 bank payment  7 bank release  8 retrieval  9 seal check (2 people)
//   10 release to customer
// ============================================================================
const REDEMPTION_STEPS = [
  "Customer selected", "Gold items selected", "Pocket identified", "Bank pledge identified",
  "Bank settlement worked out", "Bank paid", "Bank release confirmed", "Pocket back with us",
  "Seal checked by two people", "Gold released to customer",
];

async function chainFor(conn, ctx, customerId, goldIds) {
  const rows = await conn.query(
    `SELECT g.gold_id, g.gold_name, g.weight AS net_weight, l.loan_id, l.loan_status, l.packet_number_code, l.branch_id,
            i.pocket_item_id, i.pocket_id, p.pocket_number, p.status AS pocket_status, p.seal_number,
            bpp.pledge_id
       FROM gold g
       JOIN loan_gold lg ON lg.gold_id = g.gold_id
       JOIN loan l ON l.loan_id = lg.loan_id AND l.deleted_at IS NULL AND l.loan_status NOT IN ('DEL','R','RN')
       LEFT JOIN bank_pocket_item i ON i.active_gold_id = g.gold_id
       LEFT JOIN bank_pocket p ON p.pocket_id = i.pocket_id
       LEFT JOIN bank_pledge_pocket bpp ON bpp.active_pocket_id = p.pocket_id
      WHERE g.tenant_id = ? AND l.customer_id = ? AND g.gold_id IN (${goldIds.map(() => "?").join(",")})`,
    [ctx.tenantId, customerId, ...goldIds],
  );
  if (rows.length !== goldIds.length) throw new AppError("Some gold items do not belong to this customer", 400);
  const pockets = new Set(rows.map((r) => r.pocket_id || 0));
  if (pockets.size > 1) throw new AppError("These items are in different pockets. Start one redemption per pocket.", 400);
  rows.forEach((r) => assertBranch(ctx, r.branch_id));
  return rows;
}

async function partialShare(conn, pl, goldRows) {
  // Bank's release amount for part of the collateral: this gold's share of the
  // total settlement by net weight. The bank's own figure can be entered later.
  const [w] = await conn.query(
    `SELECT COALESCE(SUM(i.net_weight),0) AS total FROM bank_pledge_pocket bpp
       JOIN bank_pocket_item i ON i.pocket_id = bpp.pocket_id AND i.removed_at IS NULL
      WHERE bpp.pledge_id = ? AND bpp.released_at IS NULL`,
    [pl.pledge_id],
  );
  const mine = goldRows.reduce((a, r) => a + n(r.net_weight), 0);
  const b = outstanding(pl, await loadTxns(conn, pl.pledge_id));
  const ratio = n(w.total) ? mine / n(w.total) : 1;
  return { share: r2(b.settlement_amount * ratio), ratio: r2(ratio * 100), balance: b };
}

async function startRedemption(ctx, body = {}) {
  const customerId = Number(body.customer_id);
  const goldIds = [...new Set((body.gold_ids || []).map(Number).filter(Boolean))];
  if (!customerId) throw new AppError("Step 1: choose the customer", 400);
  if (!goldIds.length) throw new AppError("Step 2: choose at least one gold item", 400);
  return withTx(async (conn) => {
    const rows = await chainFor(conn, ctx, customerId, goldIds);
    const [open] = await conn.query(
      `SELECT redemption_ref FROM gold_redemption WHERE tenant_id = ? AND status = 'OPEN' AND customer_id = ?
         AND (${goldIds.map(() => "FIND_IN_SET(?, gold_ids)").join(" OR ")})`,
      [ctx.tenantId, customerId, ...goldIds],
    );
    if (open) throw new AppError(`Redemption ${open.redemption_ref} is already open for some of these items`, 409);
    const first = rows[0];
    let mode = "BRANCH", pledge = null, required = null, settlement = null, step = 5;
    if (first.pocket_id) {
      mode = "POCKET";
      if (first.pledge_id) {
        const [pl] = await conn.query("SELECT bp.*, b.allows_partial_release FROM bank_pledge bp JOIN bank b ON b.bank_id = bp.bank_id WHERE bp.pledge_id = ?", [first.pledge_id]);
        if (LIVE.includes(pl.status)) {
          pledge = pl;
          const b = outstanding(pl, await loadTxns(conn, pl.pledge_id));
          settlement = b.settlement_amount;
          if (pl.allows_partial_release) {
            mode = "BANK_PARTIAL";
            required = (await partialShare(conn, pl, rows)).share;
          } else {
            mode = "BANK_FULL";
            required = b.settlement_amount;
          }
        }
      }
    }
    if (mode === "BRANCH") step = 9; // nothing to collect: go straight to the final check
    const ref = await nextNumber(conn, ctx.tenantId, "gold_redemption", "redemption_ref", "RDM");
    const res = await conn.query(
      `INSERT INTO gold_redemption (tenant_id, branch_id, redemption_ref, customer_id, loan_id, pocket_id, pledge_id, gold_ids, mode,
          step, settlement_amount, required_amount, remarks, created_by)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [ctx.tenantId, first.branch_id, ref, customerId, first.loan_id, first.pocket_id || null, pledge ? pledge.pledge_id : null,
        goldIds.join(","), mode, step, settlement, required, s(body.remarks), ctx.username],
    );
    const id = Number(res.insertId);
    await audit(conn, ctx, "gold_redemption", id, "INSERT", null, { ref, mode, gold_ids: goldIds }, "Redemption started");
    return { redemption_id: id, redemption_ref: ref, mode, required_amount: required };
  });
}

async function lockRedemption(conn, ctx, id) {
  const [r] = await conn.query("SELECT * FROM gold_redemption WHERE redemption_id = ? AND tenant_id = ? FOR UPDATE", [id, ctx.tenantId]);
  if (!r) throw new AppError("Redemption not found", 404);
  assertBranch(ctx, r.branch_id);
  if (r.status !== "OPEN") throw new AppError(`This redemption is ${r.status}`, 409);
  return r;
}

const needStep = (r, step, what) => {
  if (Number(r.step) < step - 1) throw new AppError(`Finish step ${step - 1} (${REDEMPTION_STEPS[step - 2]}) before ${what}`, 409);
  if (Number(r.step) >= step) throw new AppError(`Step ${step} is already done`, 409);
};

/** Step 6: pay the bank what it needs to release the gold. */
async function redemptionPayBank(ctx, id, body = {}) {
  return withTx(async (conn) => {
    const r = await lockRedemption(conn, ctx, id);
    if (!r.mode.startsWith("BANK")) throw new AppError("This gold is not with a bank; no bank payment is needed", 409);
    needStep(r, 6, "paying the bank");
    const pl = await lockPledge(conn, ctx, r.pledge_id);
    let out, paid;
    if (r.mode === "BANK_FULL") {
      paid = await settleAll(conn, ctx, pl, { date: body.txn_date || today(), reference: body.reference, payLedgerCode: body.pay_ledger_code, remarks: `Full settlement for ${r.redemption_ref}` });
      out = { balance: outstanding(pl, await loadTxns(conn, pl.pledge_id)) };
    } else {
      const amount = r2(body.amount || r.required_amount);
      if (amount + 0.005 < n(r.required_amount) && !s(body.bank_figure_note)) {
        throw new AppError(`The bank needs ₹${r.required_amount} to release this gold. If the bank's own figure is lower, enter it with a note.`, 400);
      }
      out = await recordPayment(conn, ctx, pl, { ...body, amount, remarks: `Release payment for ${r.redemption_ref}` });
      paid = amount;
    }
    await conn.query("UPDATE gold_redemption SET step = 6, paid_amount = ? WHERE redemption_id = ?", [paid, id]);
    await audit(conn, ctx, "gold_redemption", id, "UPDATE", { step: r.step }, { step: 6, paid }, "Redemption: bank paid");
    return { step: 6, balance: out.balance };
  });
}

/** Step 7: the bank confirms the release (letter / reference). */
async function redemptionBankRelease(ctx, id, body = {}) {
  if (!s(body.release_ref)) throw new AppError("Enter the bank's release letter / reference", 400);
  return withTx(async (conn) => {
    const r = await lockRedemption(conn, ctx, id);
    if (!r.mode.startsWith("BANK")) throw new AppError("This gold is not with a bank", 409);
    needStep(r, 7, "recording the bank release");
    const pl = await lockPledge(conn, ctx, r.pledge_id);
    const p = await lockPocket(conn, ctx, r.pocket_id);
    if (r.mode === "BANK_FULL") {
      const b = outstanding(pl, await loadTxns(conn, pl.pledge_id));
      if (b.settlement_amount > 0.005) throw new AppError(`₹${b.settlement_amount} is still due; the bank will not release the gold`, 409);
      await conn.query("UPDATE bank_pledge_pocket SET released_at = NOW(), released_by = ? WHERE pledge_id = ? AND released_at IS NULL", [ctx.username, pl.pledge_id]);
      await conn.query("UPDATE bank_pledge SET status = 'CLOSED', closed_at = NOW(), closed_by = ?, release_ref = ?, updated_by = ? WHERE pledge_id = ?",
        [ctx.username, s(body.release_ref), ctx.username, pl.pledge_id]);
    } else {
      // Partial: only this pocket leaves the pledge; the rest stays.
      await conn.query("UPDATE bank_pledge_pocket SET released_at = NOW(), released_by = ? WHERE pledge_id = ? AND pocket_id = ? AND released_at IS NULL",
        [ctx.username, pl.pledge_id, p.pocket_id]);
      await conn.query("UPDATE bank_pledge SET status = 'PART_RELEASED', updated_by = ? WHERE pledge_id = ?", [ctx.username, pl.pledge_id]);
    }
    if (p.status === "AT_BANK") {
      await insertMovement(conn, ctx, p, {
        toStatus: "RELEASED_BY_BANK", fromLocation: p.location, toLocation: "BANK", pledgeId: pl.pledge_id,
        movementType: "RELEASED_BY_BANK", documentRef: body.release_ref, remarks: `For ${r.redemption_ref}`,
      });
      await conn.query("UPDATE bank_pocket SET status = 'RELEASED_BY_BANK', updated_by = ? WHERE pocket_id = ?", [ctx.username, p.pocket_id]);
    }
    await conn.query("UPDATE gold_redemption SET step = 7, bank_release_ref = ?, bank_release_at = NOW() WHERE redemption_id = ?", [s(body.release_ref), id]);
    await audit(conn, ctx, "gold_redemption", id, "UPDATE", { step: r.step }, { step: 7, release_ref: body.release_ref }, "Redemption: bank release");
    return { step: 7 };
  });
}

/** Step 8: the pocket is physically back with us. */
async function redemptionRetrieve(ctx, id, body = {}) {
  return withTx(async (conn) => {
    const r = await lockRedemption(conn, ctx, id);
    if (r.mode === "BRANCH") throw new AppError("This gold was never pocketed", 409);
    if (r.mode === "POCKET") {
      if (Number(r.step) >= 8) throw new AppError("Step 8 is already done", 409);
    } else needStep(r, 8, "retrieving the pocket");
    const p = await lockPocket(conn, ctx, r.pocket_id);
    if (["DISPATCHED", "AT_BANK"].includes(p.status)) throw new AppError("The pocket is still with the bank. Record the bank release first.", 409);
    if (p.status === "RELEASED_BY_BANK") {
      await insertMovement(conn, ctx, p, {
        toStatus: "RETRIEVED", fromLocation: p.location, toLocation: s(body.to_location) || "BRANCH", pledgeId: r.pledge_id,
        movementType: "RETRIEVED_INTERNALLY", remarks: s(body.remarks) || `For ${r.redemption_ref}`, documentRef: body.document_ref,
      });
      await conn.query("UPDATE bank_pocket SET status = 'RETRIEVED', location = ?, custodian = ?, updated_by = ? WHERE pocket_id = ?",
        [s(body.to_location) || "BRANCH", ctx.username, ctx.username, p.pocket_id]);
    }
    await conn.query("UPDATE gold_redemption SET step = 8, retrieved_by = ?, retrieved_at = NOW() WHERE redemption_id = ?", [ctx.username, id]);
    await audit(conn, ctx, "gold_redemption", id, "UPDATE", null, { step: 8 }, "Redemption: pocket retrieved");
    return { step: 8 };
  });
}

/** Step 9: two different people check the seal before it is opened. */
async function redemptionSealCheck(ctx, id, body = {}) {
  return withTx(async (conn) => {
    const r = await lockRedemption(conn, ctx, id);
    if (r.mode === "BRANCH") throw new AppError("No pocket seal to check for this gold", 409);
    needStep(r, 9, "checking the seal");
    const p = await lockPocket(conn, ctx, r.pocket_id);
    if (s(body.seal_number) !== p.seal_number) {
      throw new AppError("The seal number does not match our record. Stop and report it — do not open the pocket.", 409);
    }
    if (!r.seal_checked_by_1) {
      await conn.query("UPDATE gold_redemption SET seal_checked_by_1 = ? WHERE redemption_id = ?", [ctx.username, id]);
      return { step: 8, waiting_for: "second person" };
    }
    if (String(r.seal_checked_by_1).toUpperCase() === String(ctx.username).toUpperCase()) {
      throw new AppError("Dual custody: a different person must do the second seal check", 403);
    }
    await conn.query("UPDATE gold_redemption SET step = 9, seal_checked_by_2 = ?, seal_checked_at = NOW() WHERE redemption_id = ?", [ctx.username, id]);
    await audit(conn, ctx, "gold_redemption", id, "UPDATE", null, { step: 9, by: [r.seal_checked_by_1, ctx.username] }, "Redemption: seal checked by two people");
    return { step: 9 };
  });
}

/**
 * Step 10: hand the gold over. Needs the customer's own loan closed.
 * Leftover gold in the pocket is moved to a new revision (same pocket number,
 * R+1) with a new seal; under a partial bank release it goes back to the same
 * bank pledge and must be verified and sent back.
 */
async function redemptionRelease(ctx, id, body = {}) {
  return withTx(async (conn) => {
    const r = await lockRedemption(conn, ctx, id);
    needStep(r, 10, "releasing the gold");
    const goldIds = String(r.gold_ids).split(",").map(Number);
    const loans = await conn.query(
      `SELECT DISTINCT l.loan_id, l.packet_number_code, l.loan_status FROM loan_gold lg JOIN loan l ON l.loan_id = lg.loan_id
        WHERE lg.gold_id IN (${goldIds.map(() => "?").join(",")}) AND l.loan_status NOT IN ('DEL','R','RN')`,
      goldIds,
    );
    const open = loans.filter((l) => l.loan_status !== "C");
    if (open.length) {
      throw new AppError(`Customer loan ${open.map((l) => l.packet_number_code).join(", ")} is not closed. Collect the customer's payment and close it first.`, 409);
    }
    let newPocket = null;
    if (r.pocket_id) {
      const p = await lockPocket(conn, ctx, r.pocket_id);
      if (!["RETRIEVED", "SEALED", "IN_VAULT"].includes(p.status)) throw new AppError(`Pocket is ${p.status}; it must be in our custody`, 409);
      const placeholders = goldIds.map(() => "?").join(",");
      await conn.query(
        `UPDATE bank_pocket_item SET removed_at = NOW(), removed_by = ?, removal_reason = ?
          WHERE pocket_id = ? AND removed_at IS NULL AND gold_id IN (${placeholders})`,
        [ctx.username, `Released to customer (${r.redemption_ref})`, p.pocket_id, ...goldIds],
      );
      const rest = await conn.query("SELECT * FROM bank_pocket_item WHERE pocket_id = ? AND removed_at IS NULL", [p.pocket_id]);
      if (rest.length) {
        const seal = s(body.new_seal_number);
        if (!seal) throw new AppError(`${rest.length} other item(s) stay in this pocket. Re-seal them and enter the new seal number.`, 400);
        const rev = n(p.revision) + 1;
        const res = await conn.query(
          `INSERT INTO bank_pocket (tenant_id, branch_id, pocket_number, revision, parent_pocket_id, seal_number, location, custodian, status, remarks, created_by)
           VALUES (?,?,?,?,?,?,?,?,'SEALED',?,?)`,
          [ctx.tenantId, p.branch_id, p.pocket_number, rev, p.pocket_id, seal, p.location, ctx.username, `Re-sealed after ${r.redemption_ref}`, ctx.username],
        );
        newPocket = { pocket_id: Number(res.insertId), pocket_number: p.pocket_number, revision: rev };
        await conn.query(
          `UPDATE bank_pocket_item SET removed_at = NOW(), removed_by = ?, removal_reason = ? WHERE pocket_id = ? AND removed_at IS NULL`,
          [ctx.username, `Moved to ${p.pocket_number} R${rev}`, p.pocket_id],
        );
        for (const i of rest) {
          await conn.query(
            `INSERT INTO bank_pocket_item (tenant_id, branch_id, pocket_id, gold_id, loan_id, customer_id, gross_weight, stone_weight,
               net_weight, purity, appraised_value, added_by) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
            [i.tenant_id, i.branch_id, newPocket.pocket_id, i.gold_id, i.loan_id, i.customer_id, i.gross_weight, i.stone_weight,
              i.net_weight, i.purity, i.appraised_value, ctx.username],
          );
        }
        await recalcPocket(conn, newPocket.pocket_id);
        await insertMovement(conn, ctx, { ...p, pocket_id: newPocket.pocket_id, status: "DRAFT" }, {
          toStatus: "SEALED", fromLocation: p.location, toLocation: p.location, seal, movementType: "RESEALED",
          remarks: `Leftover gold from ${p.pocket_number}${p.revision ? " R" + p.revision : ""} after ${r.redemption_ref}`,
        });
        if (r.mode === "BANK_PARTIAL" && r.pledge_id) {
          await conn.query("INSERT INTO bank_pledge_pocket (tenant_id, branch_id, pledge_id, pocket_id, linked_by) VALUES (?,?,?,?,?)",
            [ctx.tenantId, p.branch_id, r.pledge_id, newPocket.pocket_id, ctx.username]);
          await conn.query("UPDATE bank_pledge SET status = 'ACTIVE' WHERE pledge_id = ? AND status = 'PART_RELEASED'", [r.pledge_id]);
        }
      }
      await insertMovement(conn, ctx, p, {
        toStatus: rest.length ? "SUPERSEDED" : "CLOSED", fromLocation: p.location, toLocation: "CUSTOMER",
        movementType: "RETURNED_TO_CUSTOMER", remarks: `${goldIds.length} item(s) to customer, ${r.redemption_ref}`,
      });
      await conn.query("UPDATE bank_pocket SET status = ?, updated_by = ? WHERE pocket_id = ?", [rest.length ? "SUPERSEDED" : "CLOSED", ctx.username, p.pocket_id]);
      await recalcPocket(conn, p.pocket_id);
    }
    await conn.query(
      "UPDATE gold_redemption SET step = 10, status = 'RELEASED', released_by = ?, released_at = NOW(), new_pocket_id = ? WHERE redemption_id = ?",
      [ctx.username, newPocket ? newPocket.pocket_id : null, id],
    );
    await audit(conn, ctx, "gold_redemption", id, "UPDATE", null, { step: 10, new_pocket: newPocket }, "Gold released to customer");
    return { step: 10, status: "RELEASED", new_pocket: newPocket };
  });
}

async function cancelRedemption(ctx, id, body = {}) {
  if (!s(body.reason)) throw new AppError("Give a reason", 400);
  return withTx(async (conn) => {
    const r = await lockRedemption(conn, ctx, id);
    if (Number(r.step) >= 6 && r.mode.startsWith("BANK")) throw new AppError("The bank has already been paid; finish the redemption instead of cancelling", 409);
    await conn.query("UPDATE gold_redemption SET status = 'CANCELLED', remarks = ? WHERE redemption_id = ?", [s(body.reason), id]);
    await audit(conn, ctx, "gold_redemption", id, "UPDATE", null, { status: "CANCELLED", reason: body.reason }, "Redemption cancelled");
    return { status: "CANCELLED" };
  });
}

async function getRedemption(ctx, id) {
  return withConn(async (conn) => {
    const [r] = await conn.query(
      `SELECT r.*, CONCAT_WS(' ', c.first_name, c.last_name) AS customer_name, c.customer_code, c.phone_number,
              p.pocket_number, p.revision, p.status AS pocket_status, p.seal_number, p.location,
              pl.pledge_ref, pl.bank_loan_number, pl.bank_pocket_number, pl.status AS pledge_status, b.bank_name, b.allows_partial_release,
              np.pocket_number AS new_pocket_number, np.revision AS new_revision
         FROM gold_redemption r
         JOIN customer c ON c.customer_id = r.customer_id
         LEFT JOIN bank_pocket p ON p.pocket_id = r.pocket_id
         LEFT JOIN bank_pledge pl ON pl.pledge_id = r.pledge_id
         LEFT JOIN bank b ON b.bank_id = pl.bank_id
         LEFT JOIN bank_pocket np ON np.pocket_id = r.new_pocket_id
        WHERE r.redemption_id = ? AND r.tenant_id = ?`,
      [id, ctx.tenantId],
    );
    if (!r) throw new AppError("Redemption not found", 404);
    assertBranch(ctx, r.branch_id);
    const goldIds = String(r.gold_ids).split(",").map(Number);
    const items = await conn.query(
      `SELECT g.gold_id, g.gold_name, g.gross_weight, g.weight AS net_weight, g.purity, l.packet_number_code, l.loan_status
         FROM gold g JOIN loan_gold lg ON lg.gold_id = g.gold_id
         JOIN loan l ON l.loan_id = lg.loan_id AND l.loan_status NOT IN ('DEL','R','RN')
        WHERE g.gold_id IN (${goldIds.map(() => "?").join(",")})`,
      goldIds,
    );
    let balance = null;
    if (r.pledge_id) {
      const [pl] = await conn.query("SELECT * FROM bank_pledge WHERE pledge_id = ?", [r.pledge_id]);
      if (LIVE.includes(pl.status)) balance = outstanding(pl, await loadTxns(conn, pl.pledge_id));
    }
    const skip = r.mode === "BRANCH" ? [3, 4, 5, 6, 7, 8, 9] : r.mode === "POCKET" ? [4, 5, 6, 7] : [];
    const steps = REDEMPTION_STEPS.map((label, i) => ({
      no: i + 1, label, skipped: skip.includes(i + 1),
      done: Number(r.step) >= i + 1 || (r.status === "RELEASED"),
    }));
    return { redemption: r, items, balance, steps };
  });
}

async function listRedemptions(ctx, { status } = {}) {
  const bf = branchFilter(ctx, "r.branch_id");
  return withConn((conn) =>
    conn.query(
      `SELECT r.*, CONCAT_WS(' ', c.first_name, c.last_name) AS customer_name, c.customer_code,
              p.pocket_number, pl.bank_loan_number, b.bank_name
         FROM gold_redemption r
         JOIN customer c ON c.customer_id = r.customer_id
         LEFT JOIN bank_pocket p ON p.pocket_id = r.pocket_id
         LEFT JOIN bank_pledge pl ON pl.pledge_id = r.pledge_id
         LEFT JOIN bank b ON b.bank_id = pl.bank_id
        WHERE r.tenant_id = ? ${bf.sql} ${status ? "AND r.status = ?" : ""}
        ORDER BY r.redemption_id DESC LIMIT 500`,
      [ctx.tenantId, ...bf.params, ...(status ? [status] : [])],
    ),
  );
}

/** Customer's gold for the redemption picker (step 1–2). */
async function customerGold(ctx, customerId) {
  const bf = branchFilter(ctx, "l.branch_id");
  return withConn((conn) =>
    conn.query(
      `SELECT g.gold_id, g.gold_name, g.weight AS net_weight, l.loan_id, l.packet_number_code, l.loan_status,
              p.pocket_id, p.pocket_number, p.revision, p.status AS pocket_status, pl.bank_loan_number, b.bank_name,
              (SELECT r.redemption_ref FROM gold_redemption r WHERE r.status = 'OPEN' AND FIND_IN_SET(g.gold_id, r.gold_ids) LIMIT 1) AS open_redemption
         FROM gold g
         JOIN loan_gold lg ON lg.gold_id = g.gold_id
         JOIN loan l ON l.loan_id = lg.loan_id AND l.deleted_at IS NULL AND l.loan_status NOT IN ('DEL','R','RN','P')
         LEFT JOIN bank_pocket_item i ON i.active_gold_id = g.gold_id
         LEFT JOIN bank_pocket p ON p.pocket_id = i.pocket_id
         LEFT JOIN bank_pledge_pocket bpp ON bpp.active_pocket_id = p.pocket_id
         LEFT JOIN bank_pledge pl ON pl.pledge_id = bpp.pledge_id
         LEFT JOIN bank b ON b.bank_id = pl.bank_id
        WHERE g.tenant_id = ? AND l.customer_id = ? ${bf.sql}
          AND NOT EXISTS (SELECT 1 FROM gold_redemption r2 WHERE r2.status = 'RELEASED' AND FIND_IN_SET(g.gold_id, r2.gold_ids))
        ORDER BY p.pocket_id, g.gold_id`,
      [ctx.tenantId, customerId, ...bf.params],
    ),
  );
}

async function findCustomers(ctx, q) {
  const term = s(q);
  if (!term || term.length < 2) return [];
  const bf = branchFilter(ctx, "c.branch_id");
  const like = `%${term}%`;
  return withConn((conn) =>
    conn.query(
      `SELECT c.customer_id, c.customer_code, CONCAT_WS(' ', c.first_name, c.last_name) AS customer_name, c.phone_number
         FROM customer c
        WHERE c.tenant_id = ? ${bf.sql}
          AND (CONCAT_WS(' ', c.first_name, c.last_name) LIKE ? OR c.phone_number LIKE ? OR c.customer_code LIKE ?)
        ORDER BY customer_name LIMIT 20`,
      [ctx.tenantId, ...bf.params, like, like, like],
    ),
  );
}

// ============================================================================
// PHYSICAL CHECK (reconciliation)
// ============================================================================
async function physicalCheck(ctx, pocketId, body = {}) {
  return withTx(async (conn) => {
    const p = await lockPocket(conn, ctx, pocketId);
    if (["DISPATCHED", "AT_BANK"].includes(p.status)) throw new AppError("The pocket is with the bank; check it against the bank's statement instead", 409);
    if (["CLOSED", "SUPERSEDED"].includes(p.status)) throw new AppError("This pocket is closed", 409);
    const sealOk = s(body.seal_number) === p.seal_number;
    const countOk = body.item_count === undefined || body.item_count === "" || Number(body.item_count) === Number(p.total_items);
    const ok = sealOk && countOk;
    await conn.query(
      `INSERT INTO custody_movement (tenant_id, branch_id, pocket_id, movement_type, from_location, to_location, from_status, to_status,
         seal_number, remarks, moved_by, verification_status, verified_by, verified_at)
       VALUES (?,?,?,'PHYSICAL_CHECK',?,?,?,?,?,?,?,?,?,NOW())`,
      [ctx.tenantId, p.branch_id, p.pocket_id, p.location, p.location, p.status, p.status, s(body.seal_number),
        `${ok ? "Matched" : "MISMATCH"}: seal ${sealOk ? "ok" : `seen ${s(body.seal_number) || "none"}`}, items ${countOk ? "ok" : `counted ${body.item_count} vs ${p.total_items}`}${body.remarks ? " · " + s(body.remarks) : ""}`,
        ctx.username, ok ? "VERIFIED" : "REJECTED", ctx.username],
    );
    await audit(conn, ctx, "bank_pocket", p.pocket_id, "UPDATE", null, { physical_check: ok ? "MATCH" : "MISMATCH" }, "Physical stock check");
    return { match: ok, seal_ok: sealOk, count_ok: countOk };
  });
}

// ============================================================================
// DOCUMENTS
// ============================================================================
const UPLOAD_BASE = process.env.UPLOAD_BASE_PATH ? path.resolve(process.env.UPLOAD_BASE_PATH) : path.join(__dirname, "..", "..", "Uploads");
const DOC_TYPES = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" };
const ENTITY_TABLE = { BANK: ["bank", "bank_id"], POCKET: ["bank_pocket", "pocket_id"], PLEDGE: ["bank_pledge", "pledge_id"], MOVEMENT: ["custody_movement", "movement_id"], REDEMPTION: ["gold_redemption", "redemption_id"] };

function sniff(buf) {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (buf.slice(0, 4).toString() === "RIFF" && buf.slice(8, 12).toString() === "WEBP") return "image/webp";
  if (buf.slice(0, 5).toString() === "%PDF-") return "application/pdf";
  return null;
}

async function uploadDocument(ctx, body = {}, file) {
  const entity = String(body.entity_type || "").toUpperCase();
  const entityId = Number(body.entity_id);
  if (!ENTITY_TABLE[entity] || !entityId) throw new AppError("entity_type and entity_id are required", 400);
  if (!file) throw new AppError("Choose a file", 400);
  if (file.size > 5 * 1024 * 1024) throw new AppError("File is larger than 5 MB", 400);
  const mime = sniff(file.buffer);
  if (!mime) throw new AppError("Only JPG, PNG, WEBP or PDF files", 400);
  const docType = s(body.doc_type) || "OTHER";
  return withTx(async (conn) => {
    const [table, key] = ENTITY_TABLE[entity];
    const [row] = await conn.query(`SELECT * FROM ${table} WHERE ${key} = ? AND tenant_id = ?`, [entityId, ctx.tenantId]);
    if (!row) throw new AppError("Record not found", 404);
    if (row.branch_id) assertBranch(ctx, row.branch_id);
    const rel = path.posix.join(`tenant_${ctx.tenantId}`, "bank", entity.toLowerCase(), String(entityId),
      `${Date.now()}_${docType.replace(/[^A-Za-z0-9_-]/g, "")}.${DOC_TYPES[mime]}`);
    const abs = path.join(UPLOAD_BASE, ...rel.split("/"));
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, file.buffer, { flag: "wx" });
    const res = await conn.query(
      `INSERT INTO bank_document (tenant_id, branch_id, entity_type, entity_id, doc_type, file_path, original_name, mime_type, size_bytes, uploaded_by)
       VALUES (?,?,?,?,?,?,?,?,?,?)`,
      [ctx.tenantId, row.branch_id || ctx.branchId || 0, entity, entityId, docType, rel, String(file.originalname || "").slice(0, 200), mime, file.size, ctx.username],
    );
    if (entity === "POCKET" && docType === "PHOTO") {
      await conn.query("UPDATE bank_pocket SET photo = ? WHERE pocket_id = ?", [rel, entityId]);
    }
    await audit(conn, ctx, "bank_document", Number(res.insertId), "INSERT", null, { entity, entityId, docType, rel }, "Bank document uploaded");
    return { bank_document_id: Number(res.insertId), file_path: rel };
  });
}

async function listDocuments(ctx, entity, entityId) {
  return withConn((conn) =>
    conn.query(
      "SELECT * FROM bank_document WHERE tenant_id = ? AND entity_type = ? AND entity_id = ? ORDER BY bank_document_id DESC",
      [ctx.tenantId, String(entity).toUpperCase(), Number(entityId)],
    ),
  );
}

// ============================================================================
// REPORTS
// ============================================================================
const REPORTS = {
  "bank-wise": "Bank-wise pledges",
  "pocket-wise": "Pocket-wise gold",
  "customer-location": "Customer gold location",
  outstanding: "Bank loan outstanding",
  "interest-payments": "Bank interest & payments",
  movements: "Gold movement register",
  repledge: "Repledge history",
  redemptions: "Customer redemptions",
  reconciliation: "Physical stock reconciliation",
  settlement: "Bank settlement",
};

async function report(ctx, type, { from, to } = {}) {
  if (!REPORTS[type]) throw new AppError("Unknown report", 404);
  const f = from || "2000-01-01";
  const t = to || "2999-12-31";
  return withConn(async (conn) => {
    const bf = (col) => branchFilter(ctx, col);
    let rows;
    switch (type) {
      case "bank-wise": {
        const pledges = await Bank.listPledges(ctx, {});
        const by = new Map();
        for (const p of pledges) {
          const k = p.bank_id;
          if (!by.has(k)) by.set(k, { bank: `${p.bank_name}${p.bank_branch ? ", " + p.bank_branch : ""}`, active_loans: 0, pockets: 0, customers: 0, net_weight: 0, principal_outstanding: 0, interest_accrued: 0, settlement_amount: 0, closed_loans: 0 });
          const b = by.get(k);
          if (LIVE.includes(p.status)) {
            b.active_loans++; b.pockets += n(p.pockets); b.customers += n(p.customers); b.net_weight = r3(b.net_weight + n(p.net_weight));
            b.principal_outstanding = r2(b.principal_outstanding + n(p.principal_outstanding));
            b.interest_accrued = r2(b.interest_accrued + n(p.interest_accrued_estimate));
            b.settlement_amount = r2(b.settlement_amount + n(p.settlement_amount));
          } else if (["CLOSED", "RENEWED"].includes(p.status)) b.closed_loans++;
        }
        rows = [...by.values()];
        break;
      }
      case "pocket-wise":
        rows = (await Bank.listPockets(ctx, {})).map((p) => ({
          pocket: `${p.pocket_number}${p.revision ? " R" + p.revision : ""}`, status: p.status, seal: p.seal_number, branch: p.branch_name,
          location: p.location, customers: p.total_customers, items: p.total_items, gross_weight: r3(p.gross_weight),
          net_weight: r3(p.net_weight), value: r2(p.appraised_value), bank: p.bank_name || "", bank_loan: p.bank_loan_number || "", verified_by: p.verified_by || "",
        }));
        break;
      case "customer-location": {
        const b = bf("i.branch_id");
        rows = await conn.query(
          `SELECT c.customer_code, CONCAT_WS(' ', c.first_name, c.last_name) AS customer, c.phone_number AS mobile,
                  l.packet_number_code AS packet, g.gold_name AS item, i.net_weight,
                  CONCAT(p.pocket_number, IF(p.revision > 0, CONCAT(' R', p.revision), '')) AS pocket, p.status AS pocket_status, p.location,
                  bk.bank_name AS bank, pl.bank_loan_number AS bank_loan, pl.bank_pocket_number AS bank_pocket
             FROM bank_pocket_item i
             JOIN customer c ON c.customer_id = i.customer_id
             JOIN gold g ON g.gold_id = i.gold_id
             JOIN loan l ON l.loan_id = i.loan_id
             JOIN bank_pocket p ON p.pocket_id = i.pocket_id
             LEFT JOIN bank_pledge_pocket bpp ON bpp.active_pocket_id = p.pocket_id
             LEFT JOIN bank_pledge pl ON pl.pledge_id = bpp.pledge_id
             LEFT JOIN bank bk ON bk.bank_id = pl.bank_id
            WHERE i.tenant_id = ? AND i.removed_at IS NULL ${b.sql}
            ORDER BY customer, packet`,
          [ctx.tenantId, ...b.params],
        );
        break;
      }
      case "outstanding":
        rows = (await Bank.listPledges(ctx, {})).filter((p) => LIVE.includes(p.status)).map((p) => ({
          pledge: p.pledge_ref, bank: p.bank_name, bank_loan: p.bank_loan_number, pledge_date: p.pledge_date, maturity: p.maturity_date,
          rate: `${p.interest_rate}% ${p.interest_method === "M" ? "M" : "D"}`, principal: r2(p.principal),
          principal_outstanding: p.principal_outstanding, interest_due: p.interest_due, charges_due: p.charges_due, settlement: p.settlement_amount,
        }));
        break;
      case "interest-payments": {
        const b = bf("t.branch_id");
        rows = await conn.query(
          `SELECT t.txn_date, pl.pledge_ref, bk.bank_name AS bank, pl.bank_loan_number AS bank_loan, t.txn_type, t.amount,
                  t.reference, t.voucher_number, t.remarks, t.created_by
             FROM bank_pledge_txn t
             JOIN bank_pledge pl ON pl.pledge_id = t.pledge_id
             JOIN bank bk ON bk.bank_id = pl.bank_id
            WHERE t.tenant_id = ? AND t.txn_date BETWEEN ? AND ? ${b.sql}
            ORDER BY t.txn_date, t.txn_id`,
          [ctx.tenantId, f, t, ...b.params],
        );
        break;
      }
      case "movements": {
        const b = bf("m.branch_id");
        rows = await conn.query(
          `SELECT m.moved_at, CONCAT(p.pocket_number, IF(p.revision > 0, CONCAT(' R', p.revision), '')) AS pocket, m.movement_type,
                  m.from_location, m.to_location, m.from_status, m.to_status, m.seal_number, pl.bank_loan_number AS bank_loan,
                  m.document_ref, m.moved_by, m.verification_status, m.verified_by, m.remarks
             FROM custody_movement m JOIN bank_pocket p ON p.pocket_id = m.pocket_id
             LEFT JOIN bank_pledge pl ON pl.pledge_id = m.pledge_id
            WHERE m.tenant_id = ? AND DATE(m.moved_at) BETWEEN ? AND ? ${b.sql}
            ORDER BY m.movement_id`,
          [ctx.tenantId, f, t, ...b.params],
        );
        break;
      }
      case "repledge": {
        const b = bf("n.branch_id");
        rows = await conn.query(
          `SELECT n.pledge_ref AS new_pledge, n.repledge_type AS type, n.status, n.pledge_date, bk.bank_name AS bank,
                  o.pledge_ref AS old_pledge, o.bank_loan_number AS old_bank_loan, o.principal AS old_principal, o.interest_rate AS old_rate,
                  n.bank_loan_number AS new_bank_loan, n.principal AS new_principal, n.interest_rate AS new_rate, n.created_by, n.approved_by
             FROM bank_pledge n JOIN bank_pledge o ON o.pledge_id = n.previous_pledge_id
             JOIN bank bk ON bk.bank_id = n.bank_id
            WHERE n.tenant_id = ? ${b.sql} ORDER BY n.pledge_id`,
          [ctx.tenantId, ...b.params],
        );
        break;
      }
      case "redemptions":
        rows = (await listRedemptions(ctx, {})).map((r) => ({
          ref: r.redemption_ref, customer: r.customer_name, items: String(r.gold_ids).split(",").length, mode: r.mode,
          step: r.step, status: r.status, pocket: r.pocket_number || "", bank: r.bank_name || "", bank_loan: r.bank_loan_number || "",
          bank_paid: r.paid_amount, started: r.created_at, released: r.released_at, released_by: r.released_by,
        }));
        break;
      case "reconciliation": {
        const b = bf("p.branch_id");
        rows = await conn.query(
          `SELECT CONCAT(p.pocket_number, IF(p.revision > 0, CONCAT(' R', p.revision), '')) AS pocket, p.status, p.location, p.seal_number,
                  p.total_items AS system_items, p.net_weight AS system_net_weight,
                  (SELECT COUNT(*) FROM bank_pocket_item i WHERE i.pocket_id = p.pocket_id AND i.removed_at IS NULL) AS item_rows,
                  lc.moved_at AS last_check, lc.moved_by AS checked_by, lc.verification_status AS last_result, lc.remarks AS check_note
             FROM bank_pocket p
             LEFT JOIN custody_movement lc ON lc.movement_id = (SELECT MAX(m.movement_id) FROM custody_movement m WHERE m.pocket_id = p.pocket_id AND m.movement_type = 'PHYSICAL_CHECK')
            WHERE p.tenant_id = ? AND p.status NOT IN ('CLOSED','SUPERSEDED','DRAFT') ${b.sql}
            ORDER BY p.pocket_number, p.revision`,
          [ctx.tenantId, ...b.params],
        );
        rows = rows.map((r) => ({
          ...r,
          result: ["DISPATCHED", "AT_BANK"].includes(r.status) ? "With bank — match to bank statement"
            : !r.last_check ? "NOT CHECKED"
            : r.last_result === "VERIFIED" ? "OK" : "MISMATCH",
          totals_ok: Number(r.system_items) === Number(r.item_rows) ? "Yes" : "NO",
        }));
        break;
      }
      case "settlement": {
        const b = bf("pl.branch_id");
        const pls = await conn.query(
          `SELECT pl.*, bk.bank_name FROM bank_pledge pl JOIN bank bk ON bk.bank_id = pl.bank_id
            WHERE pl.tenant_id = ? AND pl.status IN ('CLOSED','RENEWED') ${b.sql} ORDER BY pl.closed_at`,
          [ctx.tenantId, ...b.params],
        );
        rows = [];
        for (const pl of pls) {
          const txns = liveTxns(await loadTxns(conn, pl.pledge_id));
          const sum = (ty) => r2(txns.filter((x) => ty.includes(x.txn_type)).reduce((a, x) => a + n(x.amount), 0));
          rows.push({
            pledge: pl.pledge_ref, bank: pl.bank_name, bank_loan: pl.bank_loan_number, status: pl.status, pledged: pl.pledge_date,
            closed: pl.closed_at, principal: r2(pl.principal), interest_charged: sum(["INTEREST", "PENAL"]), charges: sum(["CHARGE"]),
            principal_paid: sum(["PRINCIPAL_PAID"]), interest_paid: sum(["INTEREST_PAID"]), charges_paid: sum(["CHARGE_PAID"]),
            total_paid: sum(["PRINCIPAL_PAID", "INTEREST_PAID", "CHARGE_PAID"]), release_ref: pl.release_ref || "",
          });
        }
        break;
      }
      default:
        rows = [];
    }
    return { type, title: REPORTS[type], from: from || null, to: to || null, rows };
  });
}

module.exports = {
  REPORTS,
  postInterest, addCharge, payBank, reverseTxn, closePledge, allocation,
  startRedemption, redemptionPayBank, redemptionBankRelease, redemptionRetrieve, redemptionSealCheck, redemptionRelease,
  cancelRedemption, getRedemption, listRedemptions, customerGold, findCustomers,
  physicalCheck, uploadDocument, listDocuments, report,
};

/**
 * ============================================================================
 * SEQUENCE  —  atomic per-branch document numbering
 * ============================================================================
 *
 * THE PROBLEM THIS SOLVES  (weak-point #11)
 *
 *   Loan numbers were generated like this:
 *
 *     SELECT COALESCE(MAX(business_loan_id), 0) + 1
 *       FROM loan WHERE tenant_id = ? AND branch_id = ?
 *
 *   Read-then-write with no lock. Two clerks at the same branch creating a
 *   loan in the same moment both read the same MAX and both wrote the same
 *   business_loan_id. With no unique index on the column, the database
 *   accepted it — so the branch ended up with two different loans printed
 *   under one loan number, and the packet_number_code (GL/GL/2026/000042)
 *   collided too.
 *
 *   Receipt numbers had the same shape of bug: SELECT to check for a
 *   duplicate, then INSERT. Between those two statements another clerk could
 *   take the number. There IS a unique index there (uk_branch_receipt), so
 *   the second INSERT failed — but with a raw 500 and a rolled-back
 *   transaction rather than a handled retry, so the cashier saw a crash while
 *   holding the customer's cash.
 *
 * THE FIX
 *   A dedicated counter table incremented atomically. MariaDB's
 *   LAST_INSERT_ID(expr) trick makes the read-and-increment a SINGLE statement,
 *   so it is atomic under the row lock the UPDATE already takes:
 *
 *     UPDATE sequence_counter
 *        SET next_value = LAST_INSERT_ID(next_value + 1)
 *      WHERE ...
 *     SELECT LAST_INSERT_ID()   -- the value THIS connection just reserved
 *
 *   LAST_INSERT_ID() is per-connection, so concurrent callers each get their
 *   own reserved number with no gaps and no duplicates.
 *
 *   Belt and braces: migration 002 also adds the unique indexes that were
 *   missing, so even a code path that bypasses this module cannot write a
 *   duplicate.
 *
 * ----------------------------------------------------------------------------
 * IMPORTANT: pass the transaction's connection
 * ----------------------------------------------------------------------------
 *   Always call these with the same `conn` as the surrounding transaction.
 *   If the transaction rolls back, the reserved number rolls back with it.
 *   That does mean numbers can be consumed by failed attempts — which is the
 *   correct trade for a financial document. Never reuse a number to fill a gap.
 */

const logger = require("./Logger");

/**
 * Reserve the next value in a named sequence.
 *
 * @param {Object} conn        an open connection INSIDE the caller's transaction
 * @param {string} scope       sequence family, e.g. "loan" | "receipt"
 * @param {number} tenantId
 * @param {number} branchId
 * @returns {Promise<number>}  the reserved value (never returned twice)
 */
const nextValue = async (conn, scope, tenantId, branchId) => {
  if (!conn) throw new Error("nextValue requires a transaction connection");
  if (!scope) throw new Error("nextValue requires a scope");

  const tid = Number(tenantId) || 0;
  const bid = Number(branchId) || 0;

  // Create the counter row on first use. INSERT IGNORE is safe under
  // concurrency — the unique key means only one creator wins and the other
  // proceeds to the UPDATE below.
  await conn.query(
    `INSERT IGNORE INTO sequence_counter (scope, tenant_id, branch_id, next_value)
     VALUES (?, ?, ?, 1)`,
    [scope, tid, bid],
  );

  // Atomic read-and-increment in ONE statement, under the row lock the UPDATE
  // already takes.
  //
  // Note the placement of the +1: `LAST_INSERT_ID(next_value) + 1` stores the
  // CURRENT value for this connection and writes current+1 back to the column.
  // So we reserve the value that was there when we arrived, and the next
  // caller gets the one after.
  //
  // (Writing it as `LAST_INSERT_ID(next_value + 1)` would store the NEW value
  // instead, which skips the first number in every sequence.)
  const result = await conn.query(
    `UPDATE sequence_counter
        SET next_value = LAST_INSERT_ID(next_value) + 1
      WHERE scope = ? AND tenant_id = ? AND branch_id = ?`,
    [scope, tid, bid],
  );

  if (!result?.affectedRows) {
    throw new Error(
      `Sequence "${scope}" not found for tenant ${tid} branch ${bid}`,
    );
  }

  const rows = await conn.query(`SELECT LAST_INSERT_ID() AS value`);
  const reserved = Number(rows?.[0]?.value);

  if (!Number.isInteger(reserved) || reserved < 1) {
    throw new Error(`Sequence "${scope}" returned an invalid value`);
  }

  return reserved;
};

/**
 * Next business_loan_id for a branch.
 *
 * Seeded from the existing MAX(business_loan_id) by migration 002, so
 * numbering continues from where the old code left off rather than restarting
 * at 1 and colliding with historical loans.
 */
const nextLoanNumber = async (conn, tenantId, branchId) =>
  nextValue(conn, "loan", tenantId, branchId);

/**
 * Next voucher number for a branch. Used for double-entry accounting vouchers
 * so every entry gets a unique, gap-free number instead of the constant `1`
 * the old code wrote to every row.
 */
const nextVoucherNumber = async (conn, tenantId, branchId) =>
  nextValue(conn, "voucher", tenantId, branchId);

/**
 * Next receipt number for a branch.
 *
 * Returned as a zero-padded string because receipt_number is VARCHAR(30) and
 * the branch's physical receipt book is padded. Prefix is configurable.
 */
const nextReceiptNumber = async (conn, tenantId, branchId, prefix = "") => {
  const n = await nextValue(conn, "receipt", tenantId, branchId);
  const padded = String(n).padStart(6, "0");
  return prefix ? `${prefix}${padded}` : padded;
};

/**
 * Build the packet number code from a reserved loan number.
 * Kept here so the format lives next to the sequence that feeds it.
 */
const buildPacketNumberCode = (branchCode, loanDate, businessLoanId) => {
  const year = (() => {
    const d = new Date(loanDate);
    return Number.isNaN(d.getTime())
      ? new Date().getFullYear()
      : d.getFullYear();
  })();
  const serial = String(businessLoanId).padStart(6, "0");
  return `${branchCode || "GL"}/GL/${year}/${serial}`;
};

/**
 * Run `fn` and retry once if the database rejects it for a duplicate key.
 *
 * A safety net for any path still doing its own numbering: rather than
 * surfacing a 500 to a cashier mid-transaction, we retry with a fresh number.
 *
 * @param {Function} fn        async () => result
 * @param {number} [attempts]
 */
const withDuplicateRetry = async (fn, attempts = 3) => {
  let lastErr;
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn(i);
    } catch (err) {
      const isDuplicate =
        err?.code === "ER_DUP_ENTRY" ||
        err?.errno === 1062 ||
        /duplicate entry/i.test(err?.message || "");

      if (!isDuplicate) throw err;

      lastErr = err;
      logger.warn(
        `Duplicate key on attempt ${i + 1}/${attempts} — retrying with a new number`,
        { error: err.message },
      );
    }
  }
  throw lastErr;
};

module.exports = {
  nextValue,
  nextLoanNumber,
  nextVoucherNumber,
  nextReceiptNumber,
  buildPacketNumberCode,
  withDuplicateRetry,
};

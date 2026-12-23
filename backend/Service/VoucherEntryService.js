const pool = require("../Config/DbConfig");
const { AppError } = require("../Logics/AppError");
const { setAuditContext } = require("../utils/AuditUtils");

// ==========================================
// HELPER: SET AUDIT SESSION VARIABLES
// ==========================================

// ==========================================
// CREATE VOUCHER
// ==========================================
const addVoucher = async (
  details,
  tenant_id,
  auditContext = {},
  conn = null,
) => {
  const localConnection = !conn;
  if (!conn) conn = await pool.getConnection();

  try {
    if (!tenant_id) throw new AppError("tenant_id is required", 400);
    if (!details?.ledger_code)
      throw new AppError("ledger_code is required", 400);

    if (
      !details?.cr_dr ||
      !["cr", "dr"].includes(details.cr_dr.toLowerCase())
    ) {
      throw new AppError("cr_dr must be 'cr' or 'dr'", 400);
    }

    const amount = Number(details.amount);
    if (!amount || amount <= 0) {
      throw new AppError("Voucher amount must be greater than zero", 400);
    }

    await setAuditContext(
      conn,
      auditContext,
      "Created",
      details.voucher_number || "",
    );

    const result = await conn.query(
      `INSERT INTO voucher_entry (
        tenant_id,
        branch_id,
        voucher_type_code,
        voucher_number,
        voucher_type,
        voucher_date,
        particular,
        amount,
        cr_dr,
        transaction_type,
        transaction_date,
        reference_details,
        source_type,
        source_id,
        bank_name,
        narration,
        ledger_code,
        bill_no,
        created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        tenant_id,
        details.branch_id || null,
        details.voucher_type_code || null,
        details.voucher_number || null,
        details.voucher_type || null,
        details.voucher_date || null,
        details.particular || null,
        amount,
        details.cr_dr.toLowerCase(),
        details.transaction_type || null,
        details.transaction_date || null,
        details.reference_details || null,
        details.source_type || null,
        details.source_id || null,
        details.bank_name || null,
        details.narration || null,
        details.ledger_code,
        details.bill_no || null,
        auditContext?.username || details.created_by || "SYSTEM",
      ],
    );

    if (!result?.insertId) {
      throw new AppError("Failed to create voucher", 500);
    }

    return result.insertId.toString();
  } finally {
    if (localConnection && conn) conn.release();
  }
};

// ==========================================
// DOUBLE-ENTRY BATCH POST
// Posts multiple balanced lines under ONE voucher_number, atomically.
// Enforces the accounting invariant: sum(debits) === sum(credits). This is the
// correct fix for review finding #4 (the old flow only ever wrote credit legs
// with no debit side). Either every line commits or none do.
// ==========================================
const addVoucherBatch = async (payload, tenant_id, auditContext = {}) => {
  const conn = await pool.getConnection();
  try {
    if (!tenant_id) throw new AppError("tenant_id is required", 400);

    const header = payload?.header || {};
    const lines = Array.isArray(payload?.lines) ? payload.lines : [];

    if (lines.length < 2) {
      throw new AppError(
        "A voucher needs at least two lines (one debit and one credit).",
        400,
      );
    }

    // Validate + total each side using integer paise to avoid float drift.
    let drPaise = 0;
    let crPaise = 0;
    for (const [i, ln] of lines.entries()) {
      if (!ln.ledger_code) {
        throw new AppError(`Line ${i + 1}: ledger is required.`, 400);
      }
      const side = String(ln.cr_dr || "").toLowerCase();
      if (side !== "cr" && side !== "dr") {
        throw new AppError(`Line ${i + 1}: side must be 'cr' or 'dr'.`, 400);
      }
      const amt = Number(ln.amount);
      if (!amt || amt <= 0) {
        throw new AppError(`Line ${i + 1}: amount must be greater than zero.`, 400);
      }
      const paise = Math.round(amt * 100);
      if (side === "dr") drPaise += paise;
      else crPaise += paise;
    }

    if (drPaise !== crPaise) {
      const diff = Math.abs(drPaise - crPaise) / 100;
      throw new AppError(
        `Voucher is not balanced. Debit and credit differ by ₹${diff.toFixed(2)}.`,
        400,
      );
    }

    await conn.beginTransaction();
    try {
      await setAuditContext(
        conn,
        auditContext,
        "Created",
        header.voucher_number || "",
      );

      const createdBy = auditContext?.username || header.created_by || "SYSTEM";

      // voucher_type_code is NOT NULL. If the client didn't send one, resolve it
      // from the voucher_types master by the type name; fall back to 1.
      let typeCode = header.voucher_type_code;
      if (typeCode == null && header.voucher_type) {
        try {
          const t = await conn.query(
            `SELECT voucher_number AS code FROM voucher_types
              WHERE tenant_id = ? AND UPPER(voucher_type) = UPPER(?) LIMIT 1`,
            [tenant_id, header.voucher_type],
          );
          if (t?.[0]?.code != null) typeCode = t[0].code;
        } catch {
          /* master may be absent; fall through to default */
        }
      }
      if (typeCode == null) typeCode = 1;

      for (const ln of lines) {
        await conn.query(
          `INSERT INTO voucher_entry (
            tenant_id, branch_id, voucher_type_code, voucher_number, voucher_type,
            voucher_date, particular, amount, cr_dr, transaction_type,
            transaction_date, reference_details, source_type, source_id,
            bank_name, narration, ledger_code, bill_no, created_by
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            tenant_id,
            header.branch_id || null,
            typeCode,
            header.voucher_number || null,
            header.voucher_type || null,
            header.voucher_date || null,
            ln.particular || null,
            Number(ln.amount),
            String(ln.cr_dr).toLowerCase(),
            header.transaction_type || null,
            header.transaction_date || null,
            header.reference_details || null,
            header.source_type || null,
            header.source_id || null,
            header.bank_name || null,
            header.narration || null,
            ln.ledger_code,
            header.bill_no || null,
            createdBy,
          ],
        );
      }

      await conn.commit();
      return {
        voucher_number: header.voucher_number,
        lines: lines.length,
        total: (drPaise / 100).toFixed(2),
      };
    } catch (e) {
      await conn.rollback();
      throw e;
    }
  } finally {
    conn.release();
  }
};


// ==========================================
// GET ALL
// ==========================================
const getAllVouchers = async (tenant_id) => {
  const conn = await pool.getConnection();
  try {
    return await conn.query(
      `SELECT v.*, l.ledger_name, g.group_name
       FROM voucher_entry v
       JOIN ledger_details l ON v.ledger_code = l.ledgercode
       JOIN group_details g ON l.groupcode = g.groupcode
       WHERE v.tenant_id = ?
       ORDER BY v.voucher_date DESC, v.sno DESC`,
      [tenant_id],
    );
  } finally {
    conn.release();
  }
};

// ==========================================
// GET BY ID
// ==========================================
const getVoucher = async (sno, tenant_id) => {
  const conn = await pool.getConnection();
  try {
    const result = await conn.query(
      `SELECT v.*, l.ledger_name, g.group_name 
       FROM voucher_entry v
       JOIN ledger_details l ON v.ledger_code = l.ledgercode
       JOIN group_details g ON l.groupcode = g.groupcode
       WHERE v.sno = ? AND v.tenant_id = ?`,
      [sno, tenant_id],
    );

    if (!result || result.length === 0) {
      throw new AppError("Voucher not found", 404);
    }

    return result;
  } finally {
    conn.release();
  }
};

// ==========================================
// UPDATE
// ==========================================
const updateVoucher = async (sno, tenant_id, details, auditContext = {}) => {
  const conn = await pool.getConnection();

  try {
    await setAuditContext(conn, auditContext, "Updated", sno);

    const result = await conn.query(
      `UPDATE voucher_entry 
       SET voucher_type = ?, 
           voucher_date = ?, 
           particular = ?, 
           amount = ?, 
           cr_dr = ?, 
           source_type = ?, 
           source_id = ?, 
           narration = ?, 
           updated_by = ?
       WHERE sno = ? AND tenant_id = ?`,
      [
        details.voucher_type,
        details.voucher_date,
        details.particular,
        details.amount,
        details.cr_dr,
        details.source_type,
        details.source_id,
        details.narration,
        auditContext?.username || details.updated_by || "SYSTEM",
        sno,
        tenant_id,
      ],
    );

    if (result.affectedRows === 0) {
      throw new AppError("Voucher not found or not updated", 404);
    }

    return "Updated Successfully";
  } finally {
    conn.release();
  }
};

// ==========================================
// DELETE
// ==========================================
const deleteVoucher = async (sno, tenant_id, auditContext = {}) => {
  const conn = await pool.getConnection();

  try {
    await setAuditContext(conn, auditContext, "Deleted", sno);

    const result = await conn.query(
      `DELETE FROM voucher_entry WHERE sno = ? AND tenant_id = ?`,
      [sno, tenant_id],
    );

    if (result.affectedRows === 0) {
      throw new AppError("Voucher not found", 404);
    }

    return "Deleted Successfully";
  } finally {
    conn.release();
  }
};

// ==========================================
// DELETE BY SOURCE
// ==========================================
const deleteVoucherBySourceTypeAndSourceId = async (
  source_type,
  source_id,
  tenant_id,
  branch_id,
  auditContext = {},
  conn = null,
) => {
  console.log("data:", source_type, source_id, tenant_id, branch_id);
  let localConn = conn;
  if (!localConn) localConn = await pool.getConnection();

  try {
    await setAuditContext(localConn, auditContext, "Deleted", source_id);

    const result = await localConn.query(
      `DELETE FROM voucher_entry
       WHERE source_type = ?
         AND source_id = ?
         AND tenant_id = ?
         AND branch_id = ?`,
      [source_type, source_id, tenant_id, branch_id],
    );

    if (result.affectedRows === 0) {
      throw new AppError("Voucher source not found", 404);
    }

    return "Deleted Successfully";
  } finally {
    if (!conn && localConn) localConn.release();
  }
};

// ==========================================
module.exports = {
  addVoucher,
  addVoucherBatch,
  getAllVouchers,
  getVoucher,
  updateVoucher,
  deleteVoucher,
  deleteVoucherBySourceTypeAndSourceId,
};

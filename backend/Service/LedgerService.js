const pool = require("../Config/DbConfig");
const { AppError } = require("../Logics/AppError");

// ==========================================
// LEDGER DETAILS CRUD
// ==========================================

const addLedger = async (details, tenant_id) => {
  const conn = await pool.getConnection();
  try {
    const result = await conn.query(
      "INSERT INTO ledger_details (tenant_id, ledger_name, groupcode, created_by) VALUES (?, ?, ?, ?)",
      [tenant_id, details.ledger_name, details.groupcode, details.created_by]
    );
    if (!result?.insertId) {
      throw new AppError("Failed to create voucher", 500);
    }

   return result.insertId.toString();
  } finally {
    conn.release();
  }
};

const getAllLedgers = async (tenant_id) => {
  const conn = await pool.getConnection();
  try {
    const results = await conn.query(
      `SELECT l.*, g.group_name 
       FROM ledger_details l
       LEFT JOIN group_details g ON l.groupcode = g.groupcode
       WHERE l.tenant_id = ? 
       ORDER BY l.ledgercode DESC`,
      [tenant_id]
    );
    return results;
  } finally {
    conn.release();
  }
};
const getAllLedgersFully = async (tenant_id) => {
  const conn = await pool.getConnection();
  try {
    const results = await conn.query(
      `SELECT l.*, g.group_name,g.nature_of_group,g.primary_group 
       FROM ledger_details l
       LEFT JOIN group_details g ON l.groupcode = g.groupcode
       WHERE l.tenant_id = ? 
       ORDER BY l.ledgercode DESC`,
      [tenant_id]
    );
    return results;
  } finally {
    conn.release();
  }
};

const getLedger = async (ledgercode, tenant_id) => {
  const conn = await pool.getConnection();
  try {
    const result = await conn.query(
      `SELECT l.*, g.group_name 
       FROM ledger_details l
       LEFT JOIN group_details g ON l.groupcode = g.groupcode
       WHERE l.ledgercode = ? AND tenant_id=?`,
      [ledgercode, tenant_id]
    );
    if (!result || result.length === 0)
      throw new AppError("Ledger not found", 404);
    return result;
  } finally {
    conn.release();
  }
};

const updateLedger = async (ledgercode, tenant_id, details) => {
  const conn = await pool.getConnection();
  try {
    const result = await conn.query(
      `UPDATE ledger_details 
       SET ledger_name = ?, groupcode = ?, updated_by = ?
       WHERE ledgercode = ? AND tenant_id=?`,
      [
        details.ledger_name,
        details.groupcode,
        details.updated_by,
        ledgercode,
        tenant_id,
      ]
    );
    if (result.affectedRows === 0)
      throw new AppError("Ledger not found or not updated", 404);
    return 'Updated Successfully';
  } finally {
    conn.release();
  }
};

const deleteLedger = async (ledgercode, tenant_id) => {
  const conn = await pool.getConnection();
  try {
    const result = await conn.query(
      "DELETE FROM ledger_details WHERE ledgercode = ? AND tenant_id=?",
      [ledgercode, tenant_id]
    );
    if (result.affectedRows === 0)
      throw new AppError("Ledger ID not found", 404);
    return 'Deleted Successfully';
  } finally {
    conn.release();
  }
};
const getLedgerByTenantAndLedgerName = async (tenant_id, ledger_name) => {
  const conn = await pool.getConnection();
  try {
    const result = await conn.query(
      "select * FROM ledger_details WHERE ledger_name = ? AND tenant_id=?",
      [ledger_name, tenant_id]
    );
    if (!result || result.length === 0)
      throw new AppError("Ledger not found", 404);
    return result[0];
  } finally {
    conn.release();
  }
};

module.exports = {
  // Ledger
  addLedger,
  getAllLedgers,
  getAllLedgersFully,
  getLedger,
  updateLedger,
  deleteLedger,
  getLedgerByTenantAndLedgerName
};

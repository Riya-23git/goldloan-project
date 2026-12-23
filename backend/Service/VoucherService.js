const pool = require("../Config/DbConfig");
const { AppError } = require("../Logics/AppError");

// ==========================================
// VOUCHER TYPES CRUD
// ==========================================

const addVoucherType = async (details, tenant_id) => {
  const conn = await pool.getConnection();
  try {
    const result = await conn.query(
      "INSERT INTO voucher_types (tenant_id, voucher_type, voucher_number, created_by) VALUES (?, ?, ?, ?)",
      [
        tenant_id,
        details.voucher_type,
        details.voucher_number,
        details.created_by,
      ]
    );
    if (!result?.insertId) {
      throw new AppError("Failed to create voucher", 500);
    }

   return result.insertId.toString();
  } finally {
    conn.release();
  }
};

const getAllVoucherTypes = async (tenant_id) => {
  const conn = await pool.getConnection();
  try {
    const results = await conn.query(
      "SELECT * FROM voucher_types WHERE tenant_id = ? ORDER BY voucher_type_code DESC",
      [tenant_id]
    );
    return results;
  } finally {
    conn.release();
  }
};

const getVoucherType = async (voucher_type_code, tenant_id) => {
  const conn = await pool.getConnection();
  try {
    const result = await conn.query(
      "SELECT * FROM voucher_types WHERE voucher_type_code = ? AND tenant_id=?",
      [voucher_type_code, tenant_id]
    );
    if (!result || result.length === 0)
      throw new AppError("Voucher Type not found", 404);
    return result;
  } finally {
    conn.release();
  }
};

const updateVoucherType = async (voucher_type_code, tenant_id, details) => {
  const conn = await pool.getConnection();
  try {
    const result = await conn.query(
      `UPDATE voucher_types 
       SET voucher_type = ?, voucher_number = ?, updated_by = ?
       WHERE voucher_type_code = ? AND tenant_id=?`,
      [
        details.voucher_type,
        details.voucher_number,
        details.updated_by,
        voucher_type_code,
        tenant_id,
      ]
    );
    if (result.affectedRows === 0)
      throw new AppError("Voucher Type not found or not updated", 404);
    return 'Updated Successfully';
  } finally {
    conn.release();
  }
};

const deleteVoucherType = async (voucher_type_code, tenant_id) => {
  const conn = await pool.getConnection();
  try {
    const result = await conn.query(
      "DELETE FROM voucher_types WHERE voucher_type_code = ? AND tenant_id=?",
      [voucher_type_code, tenant_id]
    );
    if (result.affectedRows === 0)
      throw new AppError("Voucher Type ID not found", 404);
    return 'Deleted Successfully';
  } finally {
    conn.release();
  }
};
const getVoucherTypeByTenantAndVoucherType = async (
  tenant_id,
  voucher_type
) => {
  const conn = await pool.getConnection();
  try {
    const result = await conn.query(
      "select * from voucher_types where tenant_id=? and voucher_type=? limit 1",
      [tenant_id, voucher_type]
    );
    return result[0];
  } finally {
    conn.release();
  }
};

module.exports = {
  addVoucherType,
  getAllVoucherTypes,
  getVoucherType,
  updateVoucherType,
  deleteVoucherType,
  getVoucherTypeByTenantAndVoucherType,
};

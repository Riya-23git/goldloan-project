const pool = require("../Config/DbConfig");
const { AppError } = require("../Logics/AppError");

// ==========================================
// GROUP DETAILS CRUD
// ==========================================

const addGroup = async (details,tenant_id) => {
  const conn = await pool.getConnection();
  try {
    const result = await conn.query(
      "INSERT INTO group_details (tenant_id, group_name, nature_of_group, primary_group, created_by) VALUES (?, ?, ?, ?, ?)",
      [
        tenant_id,
        details.group_name,
        details.nature_of_group,
        details.primary_group,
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

const getAllGroups = async (tenant_id) => {
  const conn = await pool.getConnection();
  try {
    // Added tenant_id filter for security best practice
    const results = await conn.query(
      "SELECT * FROM group_details WHERE tenant_id = ? ORDER BY groupcode DESC",
      [tenant_id]
    );
    return results;
  } finally {
    conn.release();
  }
};

const getGroup = async (groupcode,tenant_id) => {
  const conn = await pool.getConnection();
  try {
    const result = await conn.query(
      "SELECT * FROM group_details WHERE groupcode = ? and tenant_id=?",
      [groupcode,tenant_id]
    );
    if (!result || result.length === 0)
      throw new AppError("Group not found", 404);
    return result;
  } finally {
    conn.release();
  }
};

const updateGroup = async (groupcode, details,tenant_id) => {
  const conn = await pool.getConnection();
  try {
    const result = await conn.query(
      `UPDATE group_details 
       SET group_name = ?, nature_of_group = ?, primary_group = ?, updated_by = ?
       WHERE groupcode = ? and tenant_id=?`,
      [
        details.group_name,
        details.nature_of_group,
        details.primary_group,
        details.updated_by,
        groupcode,
        tenant_id
      ]
    );
    if (result.affectedRows === 0)
      throw new AppError("Group not found or not updated", 404);
    return 'Updated Successfully';
  } finally {
    conn.release();
  }
};

const deleteGroup = async (groupcode,tenant_id) => {
  const conn = await pool.getConnection();
  try {
    const result = await conn.query(
      "DELETE FROM group_details WHERE groupcode = ? and tenant_id=?",
      [groupcode,tenant_id]
    );
    if (result.affectedRows === 0)
      throw new AppError("Group ID not found", 404);
    return 'Deleted Successfully';
  } finally {
    conn.release();
  }
};

module.exports = {
  // Group
  addGroup,
  getAllGroups,
  getGroup,
  updateGroup,
  deleteGroup,
};

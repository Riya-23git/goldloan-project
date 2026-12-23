const pool = require("../Config/DbConfig");
const { AppError } = require("../Logics/AppError");

const addLoginHistory = async (details) => {
  let conn;
  try {
    conn = await pool.getConnection();

    const result = await conn.query(
      `INSERT INTO login_history
       (tenant_id, branch_id, user_id, session_id, login_time, ip_address, device_info, browser_info)
       VALUES (?,?,?,?,NOW(),?,?,?)`,
      [
        details.tenant_id,
        details.branch_id,
        details.user_id,
        details.session_id,
        details.ip_address,
        details.device_info,
        details.browser_info,
      ]
    );

    if (!result.insertId) {
      throw new AppError("Query error", 500);
    }

    return result;
  } catch (err) {
    throw err instanceof AppError
      ? err
      : new AppError(err.message || "Database error", 500);
  } finally {
    if (conn) conn.release();
  }
};

const getAllLoginHistory = async () => {
  let conn;
  try {
    conn = await pool.getConnection();

    const results = await conn.query(
      "SELECT * FROM login_history ORDER BY log_id DESC"
    );

    return results;
  } catch (err) {
    throw new AppError("Failed to fetch login history", 500);
  } finally {
    if (conn) conn.release();
  }
};

const getLoginHistoryByUserId = async (user_id) => {
  let conn;
  try {
    conn = await pool.getConnection();

    const results = await conn.query(
      "SELECT * FROM login_history WHERE user_id=? ORDER BY log_id DESC",
      [user_id]
    );

    return results;
  } catch (err) {
    throw new AppError("Failed to fetch login history by user", 500);
  } finally {
    if (conn) conn.release();
  }
};

const getLoginHistoryByTenantId = async (tenant_id) => {
  let conn;
  try {
    conn = await pool.getConnection();

    const results = await conn.query(
      "SELECT * FROM login_history WHERE tenant_id=? ORDER BY log_id DESC",
      [tenant_id]
    );

    return results;
  } catch (err) {
    throw new AppError("Failed to fetch login history by tenant", 500);
  } finally {
    if (conn) conn.release();
  }
};

const getLoginHistoryBySessionId = async (session_id) => {
  let conn;
  try {
    conn = await pool.getConnection();

    const result = await conn.query(
      "SELECT * FROM login_history WHERE session_id=?",
      [session_id]
    );

    return result;
  } catch (err) {
    throw new AppError("Failed to fetch login history by session", 500);
  } finally {
    if (conn) conn.release();
  }
};

const logoutLoginHistory = async (session_id) => {
  let conn;
  try {
    conn = await pool.getConnection();

    const result = await conn.query(
      "UPDATE login_history SET logout_time = NOW() WHERE session_id=?",
      [session_id]
    );

    if (result.affectedRows === 0) {
      throw new AppError("Session not found", 404);
    }

    return result;
  } catch (err) {
    throw err instanceof AppError
      ? err
      : new AppError("Failed to update logout time", 500);
  } finally {
    if (conn) conn.release();
  }
};

const deleteLoginHistory = async (log_id) => {
  let conn;
  try {
    conn = await pool.getConnection();

    const result = await conn.query(
      "DELETE FROM login_history WHERE log_id=?",
      [log_id]
    );

    if (result.affectedRows === 0) {
      throw new AppError("LogId not found", 404);
    }

    return result;
  } catch (err) {
    throw err instanceof AppError
      ? err
      : new AppError("Failed to delete login history", 500);
  } finally {
    if (conn) conn.release();
  }
};

module.exports = {
  addLoginHistory,
  getAllLoginHistory,
  getLoginHistoryByUserId,
  getLoginHistoryByTenantId,
  getLoginHistoryBySessionId,
  logoutLoginHistory,
  deleteLoginHistory,
};

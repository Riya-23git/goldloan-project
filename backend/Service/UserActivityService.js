const pool = require("../Config/DbConfig");
const { AppError } = require("../Logics/AppError");

const addUserActivity = async (details) => {
  let conn;
  try {
    conn = await pool.getConnection();

    const result = await conn.query(
      `INSERT INTO user_activity
       (user_id, session_id, ip_address, browser, device)
       VALUES (?,?,?,?,?)`,
      [
        details.user_id,
        details.session_id,
        details.ip_address,
        details.browser,
        details.device,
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

const getAllUserActivity = async () => {
  let conn;
  try {
    conn = await pool.getConnection();

    const results = await conn.query(
      "SELECT * FROM user_activity ORDER BY user_activity_id DESC"
    );

    return results;
  } catch (err) {
    throw new AppError("Failed to fetch user activity", 500);
  } finally {
    if (conn) conn.release();
  }
};

const getUserActivityByUserId = async (user_id) => {
  let conn;
  try {
    conn = await pool.getConnection();

    const results = await conn.query(
      "SELECT * FROM user_activity WHERE user_id=? ORDER BY user_activity_id DESC",
      [user_id]
    );

    return results;
  } catch (err) {
    throw new AppError("Failed to fetch user activity by user", 500);
  } finally {
    if (conn) conn.release();
  }
};

const getUserActivityBySessionId = async (session_id) => {
  let conn;
  try {
    conn = await pool.getConnection();

    const result = await conn.query(
      "SELECT * FROM user_activity WHERE session_id=?",
      [session_id]
    );

    return result;
  } catch (err) {
    throw new AppError("Failed to fetch user activity by session", 500);
  } finally {
    if (conn) conn.release();
  }
};

const logoutUserActivity = async (session_id) => {
  let conn;
  try {
    conn = await pool.getConnection();

    const result = await conn.query(
      `UPDATE user_activity
       SET logout_time = NOW(),
           duration = TIMESTAMPDIFF(SECOND, login_time, NOW())
       WHERE session_id=?`,
      [session_id]
    );

    if (result.affectedRows === 0) {
      throw new AppError("Session not found", 404);
    }

    return result;
  } catch (err) {
    throw err instanceof AppError
      ? err
      : new AppError("Failed to update logout activity", 500);
  } finally {
    if (conn) conn.release();
  }
};

const deleteUserActivity = async (session_id) => {
  let conn;
  try {
    conn = await pool.getConnection();

    const result = await conn.query(
      "DELETE FROM user_activity WHERE session_id=?",
      [session_id]
    );

    if (result.affectedRows === 0) {
      throw new AppError("SessionId not found", 404);
    }

    return result;
  } catch (err) {
    throw err instanceof AppError
      ? err
      : new AppError("Failed to delete user activity", 500);
  } finally {
    if (conn) conn.release();
  }
};

module.exports = {
  addUserActivity,
  getAllUserActivity,
  getUserActivityByUserId,
  getUserActivityBySessionId,
  logoutUserActivity,
  deleteUserActivity,
};

// utils/dbQuery.js
const pool = require("../Config/DbConfig");

async function query(sql, params) {
  let conn;
  try {
    conn = await pool.getConnection();
    return await conn.query(sql, params);
  } finally {
    if (conn) conn.release(); // ✅ guaranteed
  }
}

module.exports = query;
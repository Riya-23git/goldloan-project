/**
 * One-off migration script.
 *
 * The old `user.password_hash` values were reversible CryptoJS AES strings
 * created/verified via Keycloak. Now that login checks bcrypt hashes
 * directly against the DB, those old values are useless. This script resets
 * every existing user's password to a temporary default so they can log in
 * and should then change their password.
 *
 * Usage:
 *   node resetUserPasswords.js                 # resets ALL users to the default below
 *   node resetUserPasswords.js someuser NewPass123!   # resets a single user to a chosen password
 *
 * Run this once after deploying the Keycloak removal changes.
 */
require("dotenv").config({
  path: `.env.${process.env.NODE_ENV || "development"}`,
});

const bcrypt = require("bcrypt");
const pool = require("./Config/DbConfig");

const DEFAULT_PASSWORD = "Welcome@123";

async function main() {
  const [argUsername, argPassword] = process.argv.slice(2);

  const conn = await pool.getConnection();
  try {
    if (argUsername) {
      const password = argPassword || DEFAULT_PASSWORD;
      const hash = await bcrypt.hash(password, 10);
      const result = await conn.query(
        `UPDATE user SET password_hash = ? WHERE username = ?`,
        [hash, argUsername],
      );
      console.log(
        `Updated ${result.affectedRows} row(s) for username "${argUsername}" -> new password: ${password}`,
      );
    } else {
      const hash = await bcrypt.hash(DEFAULT_PASSWORD, 10);
      const users = await conn.query(`SELECT user_id, username FROM user`);
      for (const u of users) {
        await conn.query(`UPDATE user SET password_hash = ? WHERE user_id = ?`, [
          hash,
          u.user_id,
        ]);
        console.log(`Reset password for ${u.username} (user_id ${u.user_id})`);
      }
      console.log(`\nAll users reset to default password: ${DEFAULT_PASSWORD}`);
      console.log("Have each user log in and change their password.");
    }
  } finally {
    conn.release();
    if (pool.end) await pool.end();
  }
}

main().catch((err) => {
  console.error("Failed to reset passwords:", err);
  process.exit(1);
});

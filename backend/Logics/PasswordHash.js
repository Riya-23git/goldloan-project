// ============================================================================
// PasswordHash.js
// Real one-way password hashing (bcrypt) — replaces the old reversible
// CryptoJS AES "encryptPassword/decryptPassword" scheme that was used with
// Keycloak in the loop. Passwords are now the sole source of truth locally,
// so they must never be recoverable, only verifiable.
// ============================================================================
const bcrypt = require("bcrypt");

const SALT_ROUNDS = 10;

/** Hash a plaintext password for storage in user.password_hash */
async function hashPassword(password) {
  return bcrypt.hash(password, SALT_ROUNDS);
}

/** Compare a plaintext password against a stored bcrypt hash */
async function comparePassword(password, hash) {
  if (!password || !hash) return false;
  return bcrypt.compare(password, hash);
}

module.exports = {
  hashPassword,
  comparePassword,
};

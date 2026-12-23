/**
 * ============================================================================
 * AADHAAR AT REST  (review item #37)
 * ============================================================================
 *
 * Aadhaar numbers were stored as plaintext 12-digit strings. The DPDP Act 2023
 * and UIDAI guidance expect them encrypted at rest and masked on display.
 *
 * This module provides:
 *   encryptAadhaar(plain)  → ciphertext string, safe to store
 *   decryptAadhaar(cipher) → plaintext (only when the app legitimately needs it)
 *   maskAadhaar(value)     → "XXXX XXXX 1234" for display
 *   isEncrypted(value)     → detect already-encrypted values (for backfill)
 *
 * KEY MANAGEMENT
 *   The key comes from AADHAAR_ENC_KEY (32 bytes, hex or base64) — it MUST live
 *   in the environment, never in the database or the repo, so a database dump
 *   does not reveal the numbers. If the key is absent the functions throw
 *   rather than silently storing plaintext.
 *
 * FORMAT
 *   AES-256-GCM. Stored as  v1:<iv_b64>:<tag_b64>:<ciphertext_b64>  so the
 *   version prefix lets us rotate the scheme later and lets isEncrypted() tell
 *   ciphertext from a legacy plaintext number.
 */

const crypto = require("crypto");

const ALGO = "aes-256-gcm";
const PREFIX = "v1:";

function getKey() {
  const raw = process.env.AADHAAR_ENC_KEY;
  if (!raw) {
    throw new Error(
      "AADHAAR_ENC_KEY is not set. Aadhaar encryption is required (#37); refusing to store plaintext.",
    );
  }
  // Accept hex (64 chars) or base64.
  let key;
  if (/^[0-9a-fA-F]{64}$/.test(raw)) key = Buffer.from(raw, "hex");
  else key = Buffer.from(raw, "base64");
  if (key.length !== 32) {
    throw new Error(
      "AADHAAR_ENC_KEY must decode to 32 bytes (256-bit). Got " + key.length,
    );
  }
  return key;
}

/** Normalise a raw Aadhaar to 12 digits, or null if it isn't one. */
function normaliseAadhaar(value) {
  if (value === null || value === undefined) return null;
  const digits = String(value).replace(/\D/g, "");
  return digits.length === 12 ? digits : null;
}

function isEncrypted(value) {
  return typeof value === "string" && value.startsWith(PREFIX);
}

function encryptAadhaar(plain) {
  if (plain === null || plain === undefined || plain === "") return null;
  if (isEncrypted(plain)) return plain; // already encrypted — idempotent

  const digits = normaliseAadhaar(plain);
  if (!digits) {
    throw new Error("Invalid Aadhaar number: expected 12 digits");
  }

  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGO, getKey(), iv);
  const enc = Buffer.concat([cipher.update(digits, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();

  return (
    PREFIX +
    iv.toString("base64") +
    ":" +
    tag.toString("base64") +
    ":" +
    enc.toString("base64")
  );
}

function decryptAadhaar(cipher) {
  if (cipher === null || cipher === undefined || cipher === "") return null;
  if (!isEncrypted(cipher)) {
    // Legacy plaintext row not yet backfilled — return as-is so reads keep
    // working during the migration window.
    return cipher;
  }

  const [, ivB64, tagB64, dataB64] = cipher.split(":");
  const iv = Buffer.from(ivB64, "base64");
  const tag = Buffer.from(tagB64, "base64");
  const data = Buffer.from(dataB64, "base64");

  const decipher = crypto.createDecipheriv(ALGO, getKey(), iv);
  decipher.setAuthTag(tag);
  const dec = Buffer.concat([decipher.update(data), decipher.final()]);
  return dec.toString("utf8");
}

/**
 * Mask for display: only the last 4 digits are shown. Accepts either a
 * plaintext number or a ciphertext (which it decrypts first).
 */
function maskAadhaar(value) {
  if (!value) return null;
  let digits;
  try {
    digits = isEncrypted(value)
      ? normaliseAadhaar(decryptAadhaar(value))
      : normaliseAadhaar(value);
  } catch {
    return "XXXX XXXX XXXX";
  }
  if (!digits) return "XXXX XXXX XXXX";
  return `XXXX XXXX ${digits.slice(-4)}`;
}

/**
 * One-off backfill helper. Encrypts every plaintext Aadhaar in place. Run once
 * from a maintenance script after 006 and after AADHAAR_ENC_KEY is set:
 *
 *   node -e "require('./utils/Aadhaar').backfillEncryptAadhaar()"
 *
 * It is safe to re-run: already-encrypted values are skipped.
 */
async function backfillEncryptAadhaar() {
  const pool = require("../Config/DbConfig");
  const targets = [
    { table: "customer", pk: "customer_id", col: "aadhar_card_number" },
    { table: "loan", pk: "loan_id", col: "nominee_aadhar" },
    { table: "user", pk: "user_id", col: "aadhaar_number" },
  ];
  let conn;
  try {
    conn = await pool.getConnection();
    for (const t of targets) {
      const rows = await conn.query(
        `SELECT ${t.pk} AS id, ${t.col} AS val FROM ${t.table}
          WHERE ${t.col} IS NOT NULL AND ${t.col} <> ''`,
      );
      let done = 0;
      for (const r of rows) {
        if (isEncrypted(r.val)) continue;
        const norm = normaliseAadhaar(r.val);
        if (!norm) continue; // skip malformed
        const enc = encryptAadhaar(norm);
        await conn.query(
          `UPDATE ${t.table} SET ${t.col} = ? WHERE ${t.pk} = ?`,
          [enc, r.id],
        );
        done++;
      }
      // eslint-disable-next-line no-console
      console.log(`[Aadhaar backfill] ${t.table}.${t.col}: encrypted ${done}`);
    }
  } finally {
    if (conn) conn.release();
  }
}

module.exports = {
  encryptAadhaar,
  decryptAadhaar,
  maskAadhaar,
  isEncrypted,
  normaliseAadhaar,
  backfillEncryptAadhaar,
};

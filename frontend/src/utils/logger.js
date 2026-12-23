/**
 * ============================================================================
 * LOGGER  —  console output that doesn't ship to production
 * ============================================================================
 *
 * THE PROBLEM THIS SOLVES  (weak-point #32)
 *
 *   105 `console.log` calls left in the frontend. Several dumped whole
 *   objects:
 *
 *     console.log("loanDetails:", loanDetails);
 *     console.log("📥 Login response:", response);
 *     console.log("passedState", passedState);
 *
 *   Those objects contain customer names, phone numbers, loan amounts and —
 *   in the login case — the full auth response. On a shared branch machine
 *   that is a real disclosure: anyone who opens devtools sees the last
 *   customer's details, and browser extensions can read the console.
 *
 *   Beyond privacy, it is noise. When a genuine error appears it is buried
 *   among a hundred debug lines, so nobody reads the console at all, which
 *   defeats the point of logging.
 *
 * ----------------------------------------------------------------------------
 * WHY NOT JUST DELETE THEM
 * ----------------------------------------------------------------------------
 *   Because they are useful in development. Deleting all 105 means the next
 *   person debugging the loan wizard adds them straight back.
 *
 *   This module keeps them during development and compiles them out of the
 *   production bundle. `import.meta.env.DEV` is a literal that Vite replaces
 *   at build time, so `if (false) { ... }` is dead-code-eliminated — the
 *   strings never reach the shipped JavaScript.
 *
 *   Errors and warnings are ALWAYS kept. Those you want in production.
 *
 * ----------------------------------------------------------------------------
 * USAGE
 * ----------------------------------------------------------------------------
 *   import { log } from "../utils/logger";
 *
 *   log.debug("loanDetails:", loanDetails);   // dev only, stripped in prod
 *   log.info("Branch changed", branchId);     // dev only
 *   log.warn("Falling back to cached rate");  // always
 *   log.error("Payment failed", err);         // always
 *
 *   // For anything containing customer data, be explicit:
 *   log.sensitive("payment payload", payload);  // dev only, and redacted
 */

const isDev = import.meta.env?.DEV ?? false;

/** Field names redacted even in development. */
const REDACT = [
  "password",
  "password_hash",
  "aadhar",
  "aadhaar",
  "pan",
  "token",
  "access_token",
  "refresh_token",
  "session_id",
  "authorization",
];

const shouldRedact = (key) => {
  const k = String(key).toLowerCase();
  return REDACT.some((r) => k.includes(r));
};

/**
 * Deep-copy with sensitive fields masked. Used by log.sensitive().
 */
const redact = (value, depth = 0) => {
  if (depth > 8 || value == null) return value;

  if (Array.isArray(value)) return value.map((v) => redact(v, depth + 1));

  if (typeof value === "object") {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = shouldRedact(k) ? "«redacted»" : redact(v, depth + 1);
    }
    return out;
  }

  return value;
};

/* eslint-disable no-console */
export const log = {
  /**
   * Development-only. The most common replacement for console.log.
   * Compiled out of the production bundle entirely.
   */
  debug: (...args) => {
    if (isDev) console.log(...args);
  },

  info: (...args) => {
    if (isDev) console.info(...args);
  },

  /**
   * Development-only AND redacted. Use for anything that might carry
   * customer data, credentials or tokens.
   */
  sensitive: (label, payload) => {
    if (isDev) console.log(label, redact(payload));
  },

  /** Always logged — you want these in production. */
  warn: (...args) => console.warn(...args),
  error: (...args) => console.error(...args),

  /** Grouped timing, dev only. */
  time: (label) => {
    if (isDev) console.time(label);
  },
  timeEnd: (label) => {
    if (isDev) console.timeEnd(label);
  },
};
/* eslint-enable no-console */

export { redact };
export default log;

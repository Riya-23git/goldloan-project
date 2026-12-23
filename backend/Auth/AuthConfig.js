/**
 * ============================================================================
 * AUTH CONFIG  —  cookie options and messages
 * ============================================================================
 *
 * FIX #7 (cookie hardening) — `secure` is driven by an explicit COOKIE_SECURE
 *   flag, defaulting to ON, rather than by NODE_ENV. The deployed box ran with
 *   NODE_ENV=development, which under the old code set secure:false on an HTTPS
 *   host, so auth cookies were sent in the clear. Cookie security must not
 *   depend on NODE_ENV.
 *
 *   Set COOKIE_SECURE=false ONLY for local plain-HTTP development.
 */

const cookieSecure = process.env.COOKIE_SECURE
  ? process.env.COOKIE_SECURE === "true"
  : true; // secure by default

// SameSite: cross-site cookies require "None" (which also requires Secure).
// For a same-site deployment prefer "Lax". Controlled by COOKIE_SAMESITE.
const sameSite = process.env.COOKIE_SAMESITE || (cookieSecure ? "None" : "Lax");

const CONFIG = {
  COOKIES: {
    OPTIONS: {
      httpOnly: true,
      secure: cookieSecure,
      sameSite,
      path: "/",
    },
    // A readable companion cookie for values the browser legitimately needs
    // (the CSRF token). httpOnly:false by design; carries no secret that grants
    // access on its own.
    READABLE_OPTIONS: {
      httpOnly: false,
      secure: cookieSecure,
      sameSite,
      path: "/",
    },
    EXPIRY: {
      ACCESS: Number(process.env.ACCESS_COOKIE_EXPIRE_TIME || 900) * 1000,
      REFRESH: Number(process.env.REFRESH_COOKIE_EXPIRE_TIME || 86400) * 1000,
    },
  },
  HOST_TENANT: JSON.parse(process.env.HOST_TENANT || "{}"),
};

const MESSAGES = {
  UNAUTHORIZED: "Session expired. Please login again.",
  INVALID_HOST: "Invalid host",
  LOGIN_SUCCESS: "Login successful",
  USER_NOT_FOUND: "User not found",
  INVALID_CREDENTIALS: "Invalid username or password",
};

module.exports = { CONFIG, MESSAGES, cookieSecure, sameSite };

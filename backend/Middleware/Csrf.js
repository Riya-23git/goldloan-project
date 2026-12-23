/**
 * ============================================================================
 * CSRF PROTECTION  (FIX #12)
 * ============================================================================
 *
 * The app authenticates with cookies and uses sameSite:"None" so the SPA on a
 * different origin can call the API. That combination means a cross-site form
 * POST would carry the auth cookies — a classic CSRF setup, and there was no
 * token anywhere.
 *
 * Defence: a per-session CSRF secret (minted in SessionService.createSession)
 * is delivered to the browser in a READABLE cookie (`csrf_token`) at login.
 * Every state-changing request must echo it back in the `X-CSRF-Token` header.
 * A cross-site attacker can cause the cookie to be SENT but cannot READ it, so
 * cannot populate the header. We compare the header against the value stored in
 * the session (not merely against the cookie), so the check cannot be satisfied
 * by an attacker who can only set cookies.
 *
 * Mount AFTER validateToken (which populates req.session).
 */

const crypto = require("crypto");
const { createDebugLogger } = require("../utils/Debugger");

const debug = createDebugLogger("Csrf", "DEBUG_AUTH");

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

// Endpoints reached before a session exists (login, the reset flow). These
// establish or precede the session, so there is no session secret to check yet;
// they are protected by rate limiters and their own tokens instead.
const EXEMPT_PATHS = [
  "/v1/auth/login",
  "/v1/auth/refresh-token",
  "/v1/auth/forgettenpassword",
  "/v1/auth/verify-otp",
  "/v1/auth/reset-password",
];

function timingSafeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ab.length !== bb.length) return false;
  return crypto.timingSafeEqual(ab, bb);
}

const csrfProtection = (req, res, next) => {
  if (SAFE_METHODS.has(req.method)) return next();
  if (EXEMPT_PATHS.some((p) => req.originalUrl.startsWith(p))) return next();

  const sessionToken = req.session?.csrf_token;
  if (!sessionToken) {
    // No session secret means either no session (validateToken should have
    // caught that) or a session minted before CSRF existed. Fail closed.
    debug.warn("Csrf", "no session csrf token", { path: req.originalUrl });
    return res
      .status(403)
      .json({ success: false, message: "CSRF validation failed" });
  }

  const header = req.headers["x-csrf-token"];
  if (!header || !timingSafeEqual(String(header), String(sessionToken))) {
    debug.warn("Csrf", "csrf token mismatch", { path: req.originalUrl });
    return res
      .status(403)
      .json({ success: false, message: "CSRF validation failed" });
  }

  return next();
};

module.exports = { csrfProtection };

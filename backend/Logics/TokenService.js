// ============================================================================
// TokenService.js — local JWT issuing & verification (no Keycloak)
// ============================================================================
//
// Access tokens are short-lived HS256 JWTs signed with JWT_SECRET. Refresh
// tokens are separate HS256 JWTs signed with a DISTINCT secret.
//
// FIX #16 — secret hygiene
//   * JWT_SECRET and SESSION_SECRET must both be set and must differ, so a
//     leak of one does not compromise the other. A dedicated
//     JWT_REFRESH_SECRET signs refresh tokens; if it is unset we derive one
//     from SESSION_SECRET rather than reuse JWT_SECRET, so an access-token
//     secret leak cannot forge refresh tokens.
//   * jwt.verify pins `algorithms: ["HS256"]`. Without this, a token with
//     `"alg":"none"` (or any other algorithm) would be accepted, which is a
//     classic JWT forgery.
//   * `iss`/`aud` are pinned so tokens minted by another service sharing the
//     secret cannot be replayed here.
//
// The token still carries `sub` (now the auth_subject_id), preferred_username
// and realm_access.roles, so downstream consumers are unchanged.
// ============================================================================

const jwt = require("jsonwebtoken");
const crypto = require("crypto");

const JWT_SECRET = process.env.JWT_SECRET;
const SESSION_SECRET = process.env.SESSION_SECRET;

if (!JWT_SECRET) {
  throw new Error(
    "JWT_SECRET is not set. Add JWT_SECRET to your environment before starting the server.",
  );
}
if (!SESSION_SECRET) {
  throw new Error(
    "SESSION_SECRET is not set. Add SESSION_SECRET to your environment before starting the server.",
  );
}
if (JWT_SECRET === SESSION_SECRET) {
  throw new Error(
    "JWT_SECRET and SESSION_SECRET must be different values. Rotate them so a leak of one does not compromise the other.",
  );
}

// Refresh tokens get their own secret. Prefer an explicit one; otherwise derive
// a distinct value from SESSION_SECRET so it never equals JWT_SECRET.
const REFRESH_SECRET =
  process.env.JWT_REFRESH_SECRET ||
  crypto.createHash("sha256").update(`refresh:${SESSION_SECRET}`).digest("hex");

const ISSUER = process.env.JWT_ISSUER || "gold-loan-app";
const AUDIENCE = process.env.JWT_AUDIENCE || "gold-loan-api";

const ACCESS_EXPIRES_IN = Number(process.env.ACCESS_COOKIE_EXPIRE_TIME || 900);
const REFRESH_EXPIRES_IN = Number(
  process.env.REFRESH_COOKIE_EXPIRE_TIME || 604800,
);

const SIGN_OPTS = { algorithm: "HS256", issuer: ISSUER, audience: AUDIENCE };
const VERIFY_OPTS = {
  algorithms: ["HS256"],
  issuer: ISSUER,
  audience: AUDIENCE,
};

/**
 * Build an access + refresh token pair for a DB user row.
 * `user` must have: auth_subject_id, username, role (name/email optional).
 */
function generateTokens(user) {
  const subject = user.auth_subject_id;
  if (!subject) {
    throw new Error("Cannot issue tokens: user has no auth_subject_id");
  }

  const displayName = [user.first_name, user.last_name]
    .filter(Boolean)
    .join(" ")
    .trim();

  const access_token = jwt.sign(
    {
      sub: subject,
      preferred_username: user.username,
      name: displayName || user.username,
      email: user.email || undefined,
      realm_access: { roles: [user.role] },
    },
    JWT_SECRET,
    { ...SIGN_OPTS, expiresIn: ACCESS_EXPIRES_IN },
  );

  const refresh_token = jwt.sign(
    { sub: subject, type: "refresh" },
    REFRESH_SECRET,
    { ...SIGN_OPTS, expiresIn: REFRESH_EXPIRES_IN },
  );

  return {
    access_token,
    refresh_token,
    expires_in: ACCESS_EXPIRES_IN,
    refresh_expires_in: REFRESH_EXPIRES_IN,
  };
}

/** Verify an access token. Throws on failure. */
function verifyAccessToken(token) {
  return jwt.verify(token, JWT_SECRET, VERIFY_OPTS);
}

/** Verify a refresh token and confirm it is one. */
function verifyRefreshToken(token) {
  const payload = jwt.verify(token, REFRESH_SECRET, VERIFY_OPTS);
  if (payload.type !== "refresh") {
    throw new Error("Not a refresh token");
  }
  return payload;
}

/** Decode without verifying. */
function decodeToken(token) {
  return jwt.decode(token);
}

/** Extract the fields downstream code reads from a decoded access token. */
function extractUserInfo(decoded) {
  return {
    userId: decoded?.sub,
    username: decoded?.preferred_username,
    displayName: decoded?.name,
    email: decoded?.email,
    role: decoded?.realm_access?.roles?.[0],
  };
}

module.exports = {
  generateTokens,
  verifyAccessToken,
  verifyRefreshToken,
  decodeToken,
  extractUserInfo,
  ACCESS_EXPIRES_IN,
  REFRESH_EXPIRES_IN,
};

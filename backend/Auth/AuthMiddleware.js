/**
 * ============================================================================
 * AUTH MIDDLEWARE  —  validateToken + attemptRefresh (no Keycloak)
 * ============================================================================
 *
 * FIX #10 — SESSION / TOKEN BINDING
 *   The old middleware trusted the session for identity (user_id, tenant_id,
 *   username, branch scope) and the access token for role, with nothing tying
 *   the two together. Presenting your own token alongside another user's
 *   session id let you assume their identity within a tenant.
 *
 *   We now assert BOTH:
 *     (a) the access token's `sub` equals the session's `auth_subject_id`, and
 *     (b) the user resolved from the token's `sub` in the database has the same
 *         user_id the session claims.
 *   Any mismatch is a hard 401.
 *
 * FIX #11 — the session id is read ONLY from the httpOnly cookie, never from a
 *   `session-id` header. A stolen session id can no longer be replayed by a
 *   script that could set a header but cannot read the httpOnly cookie.
 *
 * FIX #6  — there is no dev bypass. Every request resolves a real, active user.
 */

const { AppError } = require("../Logics/AppError");
const { createDebugLogger } = require("../utils/Debugger");
const logger = require("../utils/Logger");
const { getTenant } = require("../Service/TenantService");
const TokenService = require("../Logics/TokenService");
const { SessionService } = require("./SessionService");
const {
  getUserByAuthSubject,
  getActiveUserByAuthSubject,
} = require("./AuthQueries");
const { CONFIG } = require("./AuthConfig");

const debug = createDebugLogger("Auth", "DEBUG_AUTH");

const UNAUTHORIZED = "Session expired. Please login again.";

/**
 * Refresh an expired access token from the session's stored refresh token,
 * then re-run the same binding checks validateToken would.
 */
const attemptRefresh = async (req, res, next) => {
  try {
    // FIX #11 — cookie only.
    const session_id = req.cookies?.session_id;
    if (!session_id) return next(new AppError(UNAUTHORIZED, 401));

    const session = await SessionService.getSession(session_id);
    if (!session) return next(new AppError(UNAUTHORIZED, 401));

    const payload = TokenService.verifyRefreshToken(session.refresh_token);

    // FIX #10 — the refresh token must belong to the session's subject.
    if (
      session.auth_subject_id &&
      String(payload.sub) !== String(session.auth_subject_id)
    ) {
      logger.warn("Refresh token subject does not match session", {
        session_subject: session.auth_subject_id,
      });
      await SessionService.destroySession(session_id);
      return next(new AppError(UNAUTHORIZED, 401));
    }

    const userRow = await getUserByAuthSubject(payload.sub);
    if (!userRow) return next(new AppError(UNAUTHORIZED, 401));
    if (userRow.status !== "A" || Number(userRow.account_locked) === 1) {
      await SessionService.destroySession(session_id);
      return next(new AppError("Account is not active.", 403));
    }
    if (Number(userRow.user_id) !== Number(session.user_id)) {
      await SessionService.destroySession(session_id);
      return next(new AppError(UNAUTHORIZED, 401));
    }

    const tokens = TokenService.generateTokens(userRow);

    res.cookie("access_token", tokens.access_token, {
      ...CONFIG.COOKIES.OPTIONS,
      maxAge: CONFIG.COOKIES.EXPIRY.ACCESS,
    });
    res.cookie("refresh_token", tokens.refresh_token, {
      ...CONFIG.COOKIES.OPTIONS,
      maxAge: CONFIG.COOKIES.EXPIRY.REFRESH,
    });
    await SessionService.updateRefreshToken(session_id, tokens.refresh_token);

    req.access_token = tokens.access_token;
    req.tokenData = TokenService.verifyAccessToken(tokens.access_token);
    req.session = session;
    req.user = req.tokenData;
    req.user_id = session.user_id;
    req.tenant_id = session.tenant_id;
    req.branch_id = session.branch_id || null;
    req.username = session.username;
    req.role = String(userRow.role || "").toUpperCase();
    req.userStatus = userRow.status;
    req.user_table_id = userRow.user_id;
    req.auth_subject_id = userRow.auth_subject_id;

    debug.log("Auth", "token refreshed", { userId: session.user_id });
    return next();
  } catch (err) {
    debug.error("Auth", "refresh failed", err);
    return next(new AppError(UNAUTHORIZED, 401));
  }
};

const validateToken = async (req, res, next) => {
  try {
    // FIX #11 — session id from the httpOnly cookie only.
    const session_id = req.cookies?.session_id;
    if (!session_id) {
      return res.status(401).json({ success: false, message: UNAUTHORIZED });
    }

    const session = await SessionService.getSession(session_id);
    if (!session) {
      return res.status(401).json({ success: false, message: UNAUTHORIZED });
    }

    // Access token from cookie, or Bearer header (for API clients).
    let token = req.cookies?.access_token;
    if (!token && req.headers.authorization) {
      const [scheme, value] = req.headers.authorization.split(" ");
      if (scheme === "Bearer") token = value;
    }
    if (!token) {
      return res.status(401).json({ success: false, message: "Token missing" });
    }

    let tokenData;
    try {
      tokenData = TokenService.verifyAccessToken(token);
    } catch (err) {
      if (err.name === "TokenExpiredError") {
        return attemptRefresh(req, res, next);
      }
      debug.error("Auth", "invalid token", { name: err.name });
      return res.status(401).json({ success: false, message: "Invalid token" });
    }

    const subject = tokenData.sub;

    // FIX #10(a) — token subject must equal the session's subject.
    if (
      session.auth_subject_id &&
      String(subject) !== String(session.auth_subject_id)
    ) {
      logger.warn("Token subject does not match session subject", {
        session_user: session.user_id,
      });
      return res
        .status(401)
        .json({ success: false, message: "Authentication failed" });
    }

    // Authoritative DB lookup — the token says who; the DB says whether they
    // may. Pinned to the session's tenant.
    const userData = await getActiveUserByAuthSubject(
      subject,
      session.tenant_id,
    );
    if (!userData) {
      return res.status(401).json({
        success: false,
        message: "User not found or inactive in system",
      });
    }
    if (userData.status !== "A") {
      return res.status(403).json({
        success: false,
        message: "Account has been deactivated. Contact your administrator.",
      });
    }
    if (Number(userData.account_locked) === 1) {
      return res.status(403).json({
        success: false,
        message: "Account is locked. Contact your administrator.",
      });
    }

    // FIX #10(b) — the DB user resolved from the token must be the same user
    // the session was minted for. This is the check that actually stops the
    // identity swap.
    if (Number(userData.user_id) !== Number(session.user_id)) {
      logger.warn("Session user_id does not match token user", {
        session_user: session.user_id,
        token_user: userData.user_id,
      });
      return res
        .status(401)
        .json({ success: false, message: "Authentication failed" });
    }

    // Role: the database is authoritative. A stale token cannot grant a
    // privilege that has since been revoked.
    const dbRole = String(userData.role || "").toUpperCase();
    const tokenRoles = (tokenData.realm_access?.roles || []).map((r) =>
      String(r).toUpperCase(),
    );
    if (tokenRoles.length && !tokenRoles.includes(dbRole)) {
      logger.warn("Token/DB role mismatch — using database role", {
        user_id: userData.user_id,
        token_roles: tokenRoles,
        db_role: dbRole,
      });
    }

    req.tokenData = tokenData;
    req.user = tokenData;
    req.session = session;
    req.user_id = session.user_id;
    req.tenant_id = session.tenant_id;
    req.branch_id = session.branch_id || null;
    req.username = session.username;
    req.role = dbRole;
    req.userStatus = userData.status;
    req.user_table_id = userData.user_id;
    req.auth_subject_id = userData.auth_subject_id;

    return next();
  } catch (err) {
    debug.error("Auth", "middleware crash", err);
    return res
      .status(401)
      .json({ success: false, message: "Authentication failed" });
  }
};

module.exports = { validateToken, attemptRefresh, getTenant };

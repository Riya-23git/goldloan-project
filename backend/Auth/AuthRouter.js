/**
 * ============================================================================
 * AUTH ROUTER  —  login / logout / refresh / password-reset (no Keycloak)
 * ============================================================================
 *
 * Replaces KeycloakOperation/SSOAuth.js's router. Differences that matter:
 *
 *   FIX #1  /create-dev is GONE. There is no unauthenticated account-creation
 *           endpoint. Users are created through the authenticated /v1/user API,
 *           which is behind validateToken + role checks.
 *
 *   FIX #6  Login has no DEV bypass. Every account — DEV included — is resolved
 *           from the database and must belong to a tenant with branch
 *           assignments.
 *
 *   FIX #12 Login issues a readable csrf_token cookie alongside the httpOnly
 *           auth cookies.
 *
 *   Keycloak admin REST calls in the reset flow are gone; the password is reset
 *           locally (bcrypt) only.
 *
 *   Unknown-username and bad-password both run a bcrypt comparison and return
 *           the same 401, closing the timing side-channel (#34).
 */

const express = require("express");
const cookieParser = require("cookie-parser");
const bcrypt = require("bcrypt");
const { randomUUID, randomBytes } = require("crypto");

const pool = require("../Config/DbConfig");
const { AppError } = require("../Logics/AppError");
const logger = require("../utils/Logger");
const { createDebugLogger } = require("../utils/Debugger");

const passwordHash = require("../Logics/PasswordHash");
const TokenService = require("../Logics/TokenService");
const { updateUserPassword } = require("../Service/UserService");
const { getTenant } = require("../Service/TenantService");

const { SessionService } = require("../Auth/SessionService");
const { ContextService, AuditService } = require("../Auth/ContextService");
const { validateToken } = require("../Auth/AuthMiddleware");
const { CONFIG, MESSAGES } = require("../Auth/AuthConfig");
const {
  getUserByAuthSubject,
  getUserDataByUsername,
  registerFailedAttempt,
  resetFailedAttempts,
  getIp,
  getUserAgentInfo,
  getGeoInfo,
} = require("../Auth/AuthQueries");
const {
  canSendOTP,
  setOtpCooldown,
  sendOTP,
  verifyOTP,
} = require("../utils/Otp");
const {
  loginLimiter,
  loginPerAccountLimiter,
  passwordResetLimiter,
  otpVerifyLimiter,
} = require("../Middleware/RateLimiters");

const debug = createDebugLogger("AuthRouter", "DEBUG_AUTH");
const router = express.Router();
router.use(cookieParser());

// A fixed bcrypt hash to compare against when the username is unknown, so the
// miss path costs the same as the hit path (timing-safe). Value is irrelevant.
const DUMMY_HASH = "$2b$10$CwTycUXWue0Thq9StjUM0uJ8DvKZgZ3xJ3H3G7oQe3kQ0fXvY9Iu";

const validatePasswordStrength = (password) => {
  if (!password || password.length < 8) {
    return "Password must be at least 8 characters long";
  }
  if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
    return "Password must contain at least one letter and one number";
  }
  return null;
};

// ---------------------------------------------------------------------------
// GET /me
// ---------------------------------------------------------------------------
router.get("/me", validateToken, async (req, res) => {
  const user_id = req.session?.user_id;
  let conn;
  try {
    conn = await pool.getConnection();
    const [user] = await conn.query(
      `SELECT u.user_id, u.username, u.role, t.*
         FROM user u JOIN tenant t ON t.tenant_id = u.tenant_id
        WHERE u.user_id = ?`,
      [user_id],
    );
    if (!user) return res.status(404).json({ message: "User not found" });

    const branches =
      user.role === "ADMIN"
        ? await conn.query(
            `SELECT branch_id, branch_name, branch_code FROM branch WHERE tenant_id = ?`,
            [user.tenant_id],
          )
        : await conn.query(
            `SELECT b.branch_id, b.branch_name, b.branch_code
               FROM user_branch ub JOIN branch b ON b.branch_id = ub.branch_id
              WHERE ub.user_id = ?`,
            [user_id],
          );

    if (!branches.length) {
      return res.status(403).json({ message: "No branches assigned" });
    }

    res.json({
      user_id: Number(user.user_id),
      username: user.username,
      role: user.role,
      tenant_id: Number(user.tenant_id),
      tenant_code: user.tenant_code,
      tenant_name: user.tenant_name,
      tenant_app_name: user.tenant_app_name,
      tenant_app_logo: user.tenant_app_logo,
      tenant_app_font: user.tenant_app_font,
      tenant_app_themes: user.tenant_app_themes,
      payment_type: user.payment_type,
      branches: branches.map((b) => ({
        branch_id: Number(b.branch_id),
        branch_name: b.branch_name,
        branch_code: b.branch_code,
      })),
      default_branch_id: Number(user.head_branch),
      head_branch_id: Number(user.head_branch),
    });
  } catch (error) {
    debug.error("Route", "ME error", error);
    res.status(500).json({ message: "Failed to load user" });
  } finally {
    if (conn) conn.release();
  }
});

// ---------------------------------------------------------------------------
// POST /login
// ---------------------------------------------------------------------------
router.post(
  "/login",
  loginLimiter,
  loginPerAccountLimiter,
  async (req, res) => {
    let conn;
    try {
      const username = req.body?.username?.trim();
      const password = req.body?.password;

      if (!username || !password) {
        return res
          .status(400)
          .json({ success: false, message: "Username and password required" });
      }

      conn = await pool.getConnection();

      const userRows = await conn.query(
        `SELECT * FROM user WHERE username = ? LIMIT 1`,
        [username],
      );
      const userRow = userRows?.[0];

      // FIX #34 — always run a bcrypt comparison, even on a miss, so response
      // time does not reveal whether the username exists.
      const hashToCheck = userRow?.password_hash || DUMMY_HASH;
      const passwordOk = await bcrypt.compare(password, hashToCheck);

      if (!userRow || !userRow.password_hash || !passwordOk) {
        if (userRow) await registerFailedAttempt(username, conn);
        return res
          .status(401)
          .json({ success: false, message: MESSAGES.INVALID_CREDENTIALS });
      }

      if (Number(userRow.account_locked) === 1) {
        return res
          .status(403)
          .json({ success: false, message: "Account locked. Contact administrator." });
      }
      if (userRow.status !== "A") {
        return res
          .status(403)
          .json({ success: false, message: "User account is inactive" });
      }

      // FIX #6 — no DEV bypass. Build a real context for everyone.
      const userContext = await ContextService.build(userRow, conn);

      // Reset the failed-attempt counter on success.
      await resetFailedAttempts(userRow.user_id, conn);

      const tokens = TokenService.generateTokens({
        auth_subject_id: userRow.auth_subject_id,
        username: userRow.username,
        role: userRow.role,
        first_name: userRow.first_name,
        last_name: userRow.last_name,
        email: userRow.email,
      });

      const { sessionId, csrfToken } = await SessionService.createSession(
        userContext,
        tokens,
      );
      userContext.session_id = sessionId;

      // Auth cookies — httpOnly, secure.
      res.cookie("session_id", sessionId, {
        ...CONFIG.COOKIES.OPTIONS,
        maxAge: CONFIG.COOKIES.EXPIRY.REFRESH,
      });
      res.cookie("access_token", tokens.access_token, {
        ...CONFIG.COOKIES.OPTIONS,
        maxAge: CONFIG.COOKIES.EXPIRY.ACCESS,
      });
      res.cookie("refresh_token", tokens.refresh_token, {
        ...CONFIG.COOKIES.OPTIONS,
        maxAge: CONFIG.COOKIES.EXPIRY.REFRESH,
      });
      // FIX #12 — readable CSRF cookie.
      res.cookie("csrf_token", csrfToken, {
        ...CONFIG.COOKIES.READABLE_OPTIONS,
        maxAge: CONFIG.COOKIES.EXPIRY.REFRESH,
      });

      // Audit (best-effort; never blocks login).
      const ip = getIp(req);
      const geo = await getGeoInfo(ip);
      const ua = getUserAgentInfo(req);
      await AuditService.logLogin(
        userContext,
        req,
        geo,
        ua,
        userRow,
        {
          ip_address: ip,
          country: geo.country,
          state: geo.state,
          city: geo.city,
          isp: geo.isp,
          network_type: req.body.network_type || "Unknown",
        },
      );

      return res.status(200).json({
        success: true,
        message: MESSAGES.LOGIN_SUCCESS,
        // FIX #11 — session_id is NOT returned in the body; it lives only in
        // the httpOnly cookie. The CSRF token IS returned so a fresh SPA can
        // pick it up without reparsing cookies.
        csrf_token: csrfToken,
        tenant_code: userContext.tenant_code,
        tenant_name: userContext.tenant_name,
        tenant_domain: userContext.tenant_domain,
        tenant_app_logo: userContext.tenant_app_logo || null,
        tenant_app_name: userContext.tenant_app_name || null,
        tenant_app_themes: userContext.tenant_app_themes || "blue",
        tenant_app_font: userContext.tenant_app_font || "Poppins",
        username: userContext.username,
        displayName: userContext.displayName,
        preferred_username: userContext.username,
        profile_picture: userRow?.profile_picture || null,
        tenant_id: userContext.tenant_id,
        user_id: userContext.user_id,
        role: userContext.role,
        payment_type: userContext.payment_type || "standard",
        branch_id: userContext.default_branch_id,
        branch_name: userContext.default_branch_name,
        branch_code: userContext.default_branch_code,
        head_branch_id: userContext.head_branch_id,
        branches: userContext.branches,
        default_branch_id: userContext.default_branch_id,
        default_branch_name: userContext.default_branch_name,
        default_branch_code: userContext.default_branch_code,
      });
    } catch (err) {
      debug.error("Route", "Login failed", err);
      if (!conn) {
        return res.status(503).json({
          message: "Server temporarily unavailable. Please try again shortly.",
        });
      }
      // ContextService throws on "no tenant"/"no branches" — surface a clean
      // message rather than a raw error, but do not claim bad credentials.
      if (
        err.message === "No branches assigned" ||
        err.message === "User is not assigned to a tenant" ||
        err.message === "Tenant not found"
      ) {
        return res.status(403).json({ success: false, message: err.message });
      }
      return res
        .status(401)
        .json({ success: false, message: MESSAGES.INVALID_CREDENTIALS });
    } finally {
      if (conn) conn.release();
    }
  },
);

// ---------------------------------------------------------------------------
// POST /logout
// ---------------------------------------------------------------------------
router.post("/logout", async (req, res) => {
  const sessionId = req.cookies?.session_id;
  try {
    await AuditService.logLogout(sessionId, req.body?.reason);
    await SessionService.destroySession(sessionId);

    ["session_id", "access_token", "refresh_token", "csrf_token"].forEach(
      (name) => res.clearCookie(name, { ...CONFIG.COOKIES.OPTIONS }),
    );

    return res.status(200).json({ success: true, message: "Logout successful" });
  } catch (err) {
    debug.error("Route", "Logout failed", err);
    return res.status(500).json({ success: false, message: "Logout failed" });
  }
});

// ---------------------------------------------------------------------------
// POST /refresh-token
// ---------------------------------------------------------------------------
router.post("/refresh-token", async (req, res, next) => {
  const refreshToken = req.cookies.refresh_token;
  if (!refreshToken) return next(new AppError("No refresh token found", 401));

  try {
    const payload = TokenService.verifyRefreshToken(refreshToken);
    const userRow = await getUserByAuthSubject(payload.sub);
    if (!userRow) return next(new AppError("User not found", 404));
    if (userRow.status !== "A" || Number(userRow.account_locked) === 1) {
      return next(new AppError("Account is not active.", 403));
    }

    const tokens = TokenService.generateTokens(userRow);
    const tenant = await getTenant(userRow.tenant_id);

    res.cookie("access_token", tokens.access_token, {
      ...CONFIG.COOKIES.OPTIONS,
      maxAge: CONFIG.COOKIES.EXPIRY.ACCESS,
    });
    res.cookie("refresh_token", tokens.refresh_token, {
      ...CONFIG.COOKIES.OPTIONS,
      maxAge: CONFIG.COOKIES.EXPIRY.REFRESH,
    });

    return res.status(200).json({
      tenant_name: tenant?.tenant_name,
      tenant_domain: tenant?.tenant_domain,
      tenant_app_logo: tenant?.tenant_app_logo || [],
      tenant_app_themes: tenant?.tenant_app_themes,
      tenant_app_font: tenant?.tenant_app_font,
      username: userRow.username,
      userId: userRow.user_id,
      displayName:
        [userRow.first_name, userRow.last_name].filter(Boolean).join(" ") ||
        userRow.username,
      tenantId: userRow.tenant_id,
      role: userRow.role,
    });
  } catch (err) {
    debug.error("Route", "Refresh failed", err);
    next(new AppError("Session expired. Please login again.", 401));
  }
});

// ---------------------------------------------------------------------------
// Password reset flow
// ---------------------------------------------------------------------------

const generateSecureToken = () => randomBytes(32).toString("hex");

const maskContact = (contact, via) => {
  if (!contact) return "";
  if (via === "email") {
    const [name, domain] = contact.split("@");
    return `${name[0]}${"*".repeat(Math.max(0, name.length - 2))}${name.slice(-1)}@${domain}`;
  }
  return `${contact.slice(0, 3)}****${contact.slice(-4)}`;
};

// POST /forgettenpassword — start reset (send OTP or issue a bypass token).
router.post(
  "/forgettenpassword",
  passwordResetLimiter,
  async (req, res, next) => {
    try {
      const { username } = req.body;
      if (!username) {
        return res.status(400).json({ message: "Username is required" });
      }

      const userData = await getUserDataByUsername(username);

      // Do not reveal whether the account exists.
      if (!userData) {
        return res.status(200).json({
          message: "If this user exists, you will receive further instructions",
          step: "complete",
        });
      }

      const tenant_id = userData.tenant_id;
      const isOtpEnabled = userData.otp === 1 || userData.otp === true;

      if (isOtpEnabled) {
        const via = userData.otp_type;
        const contactValue =
          via === "email" ? userData.email : userData.phone_number;
        if (!contactValue) {
          return res.status(400).json({ message: "No contact value found for OTP" });
        }

        const canSend = await canSendOTP({ username, tenant_id, contact: contactValue });
        if (!canSend.allowed) {
          return res.status(429).json({
            message: canSend.message,
            retryAfter: canSend.retryAfter,
            step: "otp",
          });
        }

        await sendOTP({
          to: contactValue,
          username,
          via,
          message: "Your password reset OTP",
          length: 6,
          expiryMinutes: 10,
          tenant_id,
          timezone: userData.timezone,
        });
        await setOtpCooldown({ username, tenant_id });

        return res.status(200).json({
          message: "OTP sent successfully",
          step: "otp",
          username,
          otpEnabled: true,
          contactMasked: maskContact(contactValue, via),
          via,
        });
      }

      // OTP disabled → issue a one-time bypass token bound to a random secret.
      const bypassToken = generateSecureToken();
      const bypassKey = `bypass:${tenant_id}:${username}`;
      const { RedisService } = require("../Auth/SessionService");
      await RedisService.setEx(bypassKey, 900, {
        username,
        tenant_id,
        verified: true,
        otpDisabled: true,
        bypassToken,
        expiresAt: Date.now() + 15 * 60 * 1000,
      });

      return res.status(200).json({
        message: "OTP disabled - proceed to reset password",
        step: "reset-password",
        username,
        otpEnabled: false,
        tenant_id,
        bypassToken,
      });
    } catch (err) {
      debug.error("Route", "Forgot password failed", err);
      next(new AppError("Failed to process request", 500));
    }
  },
);

// POST /verify-otp
router.post("/verify-otp", otpVerifyLimiter, async (req, res, next) => {
  try {
    const { username, otp } = req.body;
    if (!username || !otp) {
      return res.status(400).json({ message: "Username and OTP are required" });
    }

    const userData = await getUserDataByUsername(username);
    if (!userData) return res.status(404).json({ message: "User not found" });
    if (!userData.otp) {
      return res
        .status(400)
        .json({ message: "OTP not enabled for this user. Use direct reset." });
    }

    const tenant_id = userData.tenant_id;
    const via = userData.otp_type;
    const contactValue =
      via === "email" ? userData.email : userData.phone_number;
    if (!contactValue) {
      return res.status(400).json({ message: "No contact value found" });
    }

    const verification = await verifyOTP({
      username,
      enteredOtp: otp,
      contact: contactValue,
      tenant_id,
    });

    if (!verification.success) {
      return res.status(verification.locked ? 403 : 400).json({
        message: verification.message,
        step: "otp",
        attemptsRemaining: verification.attemptsRemaining,
        locked: verification.locked,
      });
    }

    const bypassToken = generateSecureToken();
    const bypassKey = `bypass:${tenant_id}:${username}`;
    const { RedisService } = require("../Auth/SessionService");
    await RedisService.setEx(bypassKey, 900, {
      username,
      tenant_id,
      verified: true,
      otpVerified: true,
      bypassToken,
      expiresAt: Date.now() + 15 * 60 * 1000,
    });

    return res.status(200).json({
      message: "OTP verified successfully",
      step: "reset-password",
      bypassToken,
      username,
      tenant_id,
    });
  } catch (err) {
    debug.error("Route", "Verify OTP failed", err);
    next(new AppError("OTP verification failed", 500));
  }
});

// POST /reset-password — local bcrypt reset (no Keycloak).
router.post("/reset-password", passwordResetLimiter, async (req, res, next) => {
  try {
    const { username, newPassword, tenant_id, bypassToken } = req.body;
    if (!username || !newPassword) {
      return res
        .status(400)
        .json({ message: "Username and newPassword required" });
    }

    const strengthError = validatePasswordStrength(newPassword);
    if (strengthError) return res.status(400).json({ message: strengthError });

    const { RedisService } = require("../Auth/SessionService");
    const bypassKey = `bypass:${tenant_id}:${username}`;
    const bypassData = await RedisService.get(bypassKey);

    if (!bypassData) {
      return res.status(401).json({
        message: "Session expired. Please start the reset process again.",
        step: "otp",
      });
    }
    if (
      bypassData.bypassToken &&
      String(bypassToken) !== String(bypassData.bypassToken)
    ) {
      return res.status(403).json({ message: "Invalid verification token" });
    }
    if (Date.now() > bypassData.expiresAt) {
      await RedisService.del(bypassKey);
      return res.status(401).json({
        message: "Verification expired. Please request a new reset.",
        step: "otp",
      });
    }
    if (
      bypassData.tenant_id &&
      tenant_id &&
      Number(bypassData.tenant_id) !== Number(tenant_id)
    ) {
      return res.status(403).json({ message: "Tenant mismatch" });
    }

    const newHashedPassword = await passwordHash.hashPassword(newPassword);
    const result = await updateUserPassword(newHashedPassword, username);
    if (!result) {
      return res
        .status(400)
        .json({ message: "Error updating password in database" });
    }

    await RedisService.del(bypassKey, `reset_attempts:${tenant_id}:${username}`);
    return res.status(200).json({ message: "Password updated successfully" });
  } catch (err) {
    debug.error("Route", "Password reset failed", err);
    next(new AppError("Failed to reset password", 500));
  }
});

module.exports = { router, validateToken };

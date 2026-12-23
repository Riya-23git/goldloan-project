/**
 * ============================================================================
 * GOLDLOAN BACKEND - MAIN ENTRY POINT (index.js)
 * Production-Ready | Multi-Tenant | Resilient Cron | Connection Management
 * ============================================================================
 */

// ──────────────────────────────────────────────────────────────────────────
// 1) EARLY SETUP - Environment & Core Modules
// ──────────────────────────────────────────────────────────────────────────
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const cron = require("node-cron");
const moment = require("moment-timezone");

// Load environment variables BEFORE any other imports
const nodeEnv = (process.env.NODE_ENV || "development").toLowerCase();
const projectRoot = __dirname;

const envFiles = [`.env.${nodeEnv}`, ".env"];
let envLoaded = false;

for (const file of envFiles) {
  const envPath = path.join(projectRoot, file);
  if (fs.existsSync(envPath)) {
    require("dotenv").config({ path: envPath });
    envLoaded = true;
    console.log(`✅ Loaded environment from: ${file}`);
    break;
  }
}
if (!envLoaded) {
  require("dotenv").config();
  console.log("⚠️ Using default environment (no .env file found)");
}

// ──────────────────────────────────────────────────────────────────────────
// 2) CORE DEPENDENCIES
// ──────────────────────────────────────────────────────────────────────────
const logger = require("./utils/Logger");
const express = require("express");
const cors = require("cors");
const cookieParser = require("cookie-parser");

// Database & Cache
const pool = require("./Config/DbConfig");
const { redisClient: redis } = require("./Config/redis");

// Error Handling & Auth
const { AppError } = require("./Logics/AppError");
const errorHandler = require("./Logics/ErrorHandler");
const { validateToken } = require("./Middleware/ValidateToken");

// Cron Service (Resilient Multi-Tenant Interest Calculation)
const {
  runDailyInterestUpdate,
  updateTenantLastRunDate,
  claimTenantInterestRun,
  CONFIG: INTEREST_CONFIG,
} = require("./Cron/updateInterest");

// Services
const { getAllTenant } = require("./Service/TenantService");

// ──────────────────────────────────────────────────────────────────────────
// 3) ROUTERS
// ──────────────────────────────────────────────────────────────────────────
const tenantRouter = require("./Router/TenantRouter");
const userRouter = require("./Router/UserRouter");
const customerRouter = require("./Router/CustomerRouter");
const loanRouter = require("./Router/LoanRouter");
const documentRouter = require("./Router/DocumentRouter");
const goldRouter = require("./Router/GoldRouter");
const paymentRouter = require("./Router/paymentRouter"); // ⚠️ NO CACHE
const renewalRouter = require("./Router/RenewalRouter");
const dashboardRouter = require("./Router/DashboardRouter");
const branchRouter = require("./Router/BranchRouter");
const statusTypeRouter = require("./Router/StatusTypeRouter");
const statusTypeSubRouter = require("./Router/StatusTypeSubRouter");
const loginHistoryRouter = require("./Router/LoginHistoryRouter");
const userActivityRouter = require("./Router/UserActivityRouter");
const downloadLogRoute = require("./Router/LogRouter");
const groupRoute = require("./Router/GroupRouter");
const ledgerRoute = require("./Router/LedgerRouter");
const voucherRoute = require("./Router/VoucherRouter");
const voucherEntryRoute = require("./Router/VoucherEntryRouter");
const bankRouter = require("./Router/BankRouter");
const authRouter = require("./Auth/AuthRouter");
const { validateToken: authValidateToken } = require("./Auth/AuthMiddleware");
const { RedisService } = require("./Auth/SessionService");
const { csrfProtection } = require("./Middleware/Csrf");
const auditLogRouter = require("./Router/AuditLogRouter");

// Middleware
const clearCacheMiddleware = require("./Middleware/clearCacheMiddleware");
const cacheMiddleware = require("./Middleware/cacheMiddleware");
const query = require("./utils/dbQuery");

// ── 🔐 SECURITY MIDDLEWARE ────────────────────────────────────────────────
const helmet = require("helmet");
const { tenantGuard, guardRouterParams } = require("./Middleware/TenantGuard");
const { enforceRoutePolicy } = require("./Middleware/RequireRole");
const { apiLimiter } = require("./Middleware/RateLimiters");
// ── ⚡ Per-route cache TTLs (weak-point #25) ──
const { policyCache } = require("./Middleware/CachePolicy");
const {
  router: loanRoutesV2,
  deprecationNotice,
} = require("./Router/LoanRoutesV2");

// ──────────────────────────────────────────────────────────────────────────
// 4) HELPER FUNCTIONS
// ──────────────────────────────────────────────────────────────────────────

/**
 * Hash query params for compact cache keys
 */
const hashQuery = (queryObj) => {
  if (!queryObj) return "empty";
  return crypto
    .createHash("md5")
    .update(JSON.stringify(queryObj))
    .digest("hex")
    .slice(0, 12);
};

/**
 * Get geo info with Redis caching (fallback to local/unknown)
 */
const getGeoInfoCached = async (ip) => {
  try {
    // Check cache first
    const cached = await redis?.get(`geo:${ip}`);
    if (cached) return JSON.parse(cached);

    // Local IP detection
    const isLocal =
      ip === "127.0.0.1" ||
      ip === "::1" ||
      ip?.startsWith("192.168.") ||
      ip?.startsWith("10.");

    if (isLocal) {
      const localGeo = {
        country: "Local",
        state: "Local",
        city: "Local",
        isp: "Local Network",
        latitude: null,
        longitude: null,
        timezone: "Asia/Kolkata",
        source: "local",
      };
      await redis?.setEx(`geo:${ip}`, 86400, JSON.stringify(localGeo));
      return localGeo;
    }

    // External API (ipwho.is - no token required)
    const axios = require("axios");
    const { data } = await axios.get(`https://ipwho.is/${ip}`, {
      timeout: parseInt(process.env.GEO_API_TIMEOUT_MS) || 5000,
    });

    if (data?.success !== false) {
      const geo = {
        country: data.country,
        state: data.region,
        city: data.city,
        isp: data.connection?.isp,
        latitude: data.latitude,
        longitude: data.longitude,
        timezone: data.timezone?.id,
        source: "ipwho.is",
      };
      await redis?.setEx(`geo:${ip}`, 86400, JSON.stringify(geo));
      return geo;
    }
  } catch (err) {
    logger.debug(`Geo lookup failed for ${ip}: ${err.message}`);
  }

  // Fallback
  return {
    country: null,
    state: null,
    city: null,
    isp: null,
    latitude: null,
    longitude: null,
    timezone: null,
    source: "unknown",
  };
};

// ──────────────────────────────────────────────────────────────────────────
// 5) EXPRESS SERVER SETUP
// ──────────────────────────────────────────────────────────────────────────
const server = express();
const PORT = parseInt(process.env.PORT) || 3000;

// ──────────────────────────────────────────────────────────────────────────
// 🔐 TRUST PROXY
// Required for req.ip and X-Forwarded-For to be meaningful behind nginx /
// a load balancer. WITHOUT this every request appears to come from the proxy,
// which would make IP-based rate limiting throttle all users as one.
// Set TRUST_PROXY to the number of proxies in front of this app (usually 1).
// ──────────────────────────────────────────────────────────────────────────
server.set("trust proxy", Number(process.env.TRUST_PROXY) || 1);

// ──────────────────────────────────────────────────────────────────────────
// 🔐 SECURITY HEADERS (helmet)
// Previously absent entirely. Adds HSTS, X-Frame-Options (clickjacking),
// X-Content-Type-Options (MIME sniffing), Referrer-Policy and friends.
// ──────────────────────────────────────────────────────────────────────────
server.use(
  helmet({
    // The API serves uploaded images/PDFs cross-origin to the SPA, so the
    // strict defaults for these two need relaxing or the files won't load.
    crossOriginResourcePolicy: { policy: "cross-origin" },
    crossOriginEmbedderPolicy: false,

    // CSP is applied to the API's own responses. The SPA is served separately,
    // so a restrictive policy here is safe and blocks any injected content
    // from being useful if an endpoint ever reflects HTML.
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        objectSrc: ["'none'"],
        frameAncestors: ["'none'"],
        imgSrc: ["'self'", "data:", "blob:"],
        upgradeInsecureRequests: nodeEnv === "production" ? [] : null,
      },
    },

    hsts:
      nodeEnv === "production"
        ? { maxAge: 31536000, includeSubDomains: true, preload: true }
        : false,
  }),
);

// Do not advertise the stack.
server.disable("x-powered-by");

// ── Middleware Stack ──
server.use(cookieParser());
server.use(express.json({ limit: process.env.MAX_REQUEST_SIZE || "10mb" }));
server.use(
  express.urlencoded({
    extended: true,
    limit: process.env.MAX_REQUEST_SIZE || "10mb",
  }),
);

// Swagger UI — gated on an explicit flag, never on NODE_ENV.
//
// FIX #7 — the deployed box ran NODE_ENV=development, which under the old
// condition published the full API surface at /api-docs to the internet.
// Swagger now requires ENABLE_SWAGGER=true, which no deployed environment
// should set.
if (process.env.ENABLE_SWAGGER === "true") {
  const swaggerUi = require("swagger-ui-express");
  const swaggerFile = require("./swagger-output.json");
  server.use("/api-docs", swaggerUi.serve, swaggerUi.setup(swaggerFile));
}

// ── CORS Configuration ──
const corsOrigins = (process.env.CORS_ORIGINS || "http://localhost:5173")
  .split(",")
  .map((o) => o.trim())
  .filter(Boolean);

server.use(
  cors({
    origin: corsOrigins,
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: [
      "Content-Type",
      "Authorization",
      "x-client-id",
      "session-id",
      "X-Tenant-ID",
      "X-Branch-ID",
      // The SPA sends this on every POST/PUT/PATCH/DELETE (Csrf.js checks it).
      // Without it here the browser's CORS preflight blocks every write.
      "X-CSRF-Token",
    ],
  }),
);

// ── Request Logging Middleware ──
server.use((req, res, next) => {
  const start = Date.now();
  logger.info(`${req.method} ${req.originalUrl}`, {
    ip: req.ip,
    userAgent: req.get("user-agent"),
    tenantId: req.headers["x-tenant-id"],
  });

  res.on("finish", () => {
    const duration = Date.now() - start;
    const logLevel = res.statusCode >= 400 ? "warn" : "debug";
    logger[logLevel](
      `${res.statusCode} ${req.method} ${req.originalUrl} - ${duration}ms`,
    );
  });

  next();
});

// ── Static Files ──
// ── Static Files Serving (Images, PDFs, Documents) ──
const UPLOAD_BASE_PATH = process.env.UPLOAD_BASE_PATH
  ? path.resolve(process.env.UPLOAD_BASE_PATH) // Convert to absolute path
  : path.join(__dirname, "Uploads");

// Ensure upload directory exists
if (!fs.existsSync(UPLOAD_BASE_PATH)) {
  fs.mkdirSync(UPLOAD_BASE_PATH, { recursive: true });
  logger.info(`📁 Created upload directory: ${UPLOAD_BASE_PATH}`);
}

// Serve files at multiple possible routes for flexibility
const staticFileOptions = {
  maxAge: "1d",
  etag: true,
  lastModified: true,
  setHeaders: (res, filePath, stat) => {
    // Set proper content type based on extension
    const ext = path.extname(filePath).toLowerCase();
    const contentTypeMap = {
      ".jpg": "image/jpeg",
      ".jpeg": "image/jpeg",
      ".png": "image/png",
      ".gif": "image/gif",
      ".webp": "image/webp",
      ".svg": "image/svg+xml",
      ".pdf": "application/pdf",
      ".doc": "application/msword",
      ".docx":
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    };

    if (contentTypeMap[ext]) {
      res.setHeader("Content-Type", contentTypeMap[ext]);
      res.setHeader("Content-Disposition", "inline"); // Show in browser
    }
  },
  // Handle Windows path issues
  dotfiles: "ignore",
  index: false,
};

// 🔧 FIX #13 — the upload directory holds Aadhaar scans, customer photos and
// gold photos, and used to be served by express.static with NO auth at four
// public URLs. Anyone who knew (or guessed) a path could pull another
// customer's KYC documents.
//
// uploadsAuthGuard requires a valid session (the httpOnly cookie is sent on
// same-origin <img>/<a> requests) and enforces tenant isolation: the path must
// belong to the caller's own tenant folder (tenant_<id>/...). Cross-tenant
// roles (DEV) may read any tenant.
const { CROSS_TENANT_ROLES } = require("./Middleware/TenantGuard");

const uploadsAuthGuard = (req, res, next) => {
  authValidateToken(req, res, (err) => {
    if (err) return next(err);

    const role = String(req.role || "").toUpperCase();
    if (CROSS_TENANT_ROLES.includes(role)) return next();

    // Decode and normalise the requested path, then confirm it targets this
    // caller's tenant folder. req.path here is relative to the mount.
    let decoded;
    try {
      decoded = decodeURIComponent(req.path);
    } catch {
      return res.status(400).json({ message: "Bad path" });
    }

    const tenantId = Number(req.tenant_id);
    // Accept the file only if it lives under /tenant_<tenantId>/.
    const marker = `/tenant_${tenantId}/`;
    const normalised = decoded.replace(/\\/g, "/");
    if (!normalised.includes(marker)) {
      return res.status(403).json({ message: "Forbidden" });
    }
    return next();
  });
};

// Primary route (match your frontend expectations)
server.use(
  "/v1/p1/Uploads",
  uploadsAuthGuard,
  express.static(UPLOAD_BASE_PATH, staticFileOptions),
);

// Fallback routes for common patterns
server.use("/Uploads", uploadsAuthGuard, express.static(UPLOAD_BASE_PATH, staticFileOptions));
server.use("/uploads", uploadsAuthGuard, express.static(UPLOAD_BASE_PATH, staticFileOptions));
server.use("/static", uploadsAuthGuard, express.static(UPLOAD_BASE_PATH, staticFileOptions));

// Debug: Log static file requests (development only)
if (nodeEnv === "development") {
  server.use("/v1/p1/Uploads", (req, res, next) => {
    logger.debug(
      `🖼️ Static request: ${req.path} → ${path.join(UPLOAD_BASE_PATH, req.path)}`,
    );
    next();
  });
}
// ──────────────────────────────────────────────────────────────────────────
// 6) ROUTE REGISTRATION (Order Matters!)
// ──────────────────────────────────────────────────────────────────────────

// ──────────────────────────────────────────────────────────────────────────
// 🚦 GLOBAL RATE LIMIT
// Broad backstop across the whole API. Tight per-endpoint limits for login,
// OTP and password reset live in the SSOAuth router.
// ──────────────────────────────────────────────────────────────────────────
server.use("/v1", apiLimiter);

// ──────────────────────────────────────────────────────────────────────────
// 🔒 AUTHORIZATION STACK
//
// Order matters and is deliberate:
//   1. validateToken  — WHO is calling (JWT + Redis session + DB user lookup)
//   2. tenantGuard    — WHICH tenant/branch they may touch
//   3. routePolicy    — WHAT they may do there
//
// tenantGuard is applied globally rather than per-route. That single decision
// is what makes this fix tractable: it covers all ~150 endpoints without
// touching a single controller, and it cannot be forgotten on a new route
// the way per-route middleware was forgotten on the two loan endpoints.
// ──────────────────────────────────────────────────────────────────────────
const routePolicy = enforceRoutePolicy();

// ──────────────────────────────────────────────────────────────────────────
// ── Genuinely public routes ──
//
// ⚠️ /v1/tenant used to be mounted entirely PUBLIC — which meant addTenant,
// updateTenant and deleteTenant were reachable with no authentication at all.
//
// The login screen legitimately needs ONE unauthenticated lookup: resolving
// tenant branding (logo, theme, app name) from the hostname before anyone has
// a session. We allow exactly that route and nothing else.
// ──────────────────────────────────────────────────────────────────────────
const PUBLIC_TENANT_ROUTES = [
  "/getTenantByTenantNameAndTenantDomain",
];

server.use("/v1/tenant", (req, res, next) => {
  const isPublic = PUBLIC_TENANT_ROUTES.some(
    (p) => req.method === "GET" && req.path.startsWith(p),
  );
  if (isPublic) return clearCacheMiddleware(req, res, () => tenantRouter(req, res, next));
  return next();
});

// Everything else under /v1/tenant requires the full stack.
server.use(
  "/v1/tenant",
  authValidateToken,
  csrfProtection,
  tenantGuard,
  routePolicy,
  clearCacheMiddleware,
  guardRouterParams(tenantRouter),
);

// ──────────────────────────────────────────────────────────────────────────
// 🔐 AUTH ROUTER (login / logout / refresh / password reset)
//
// FIX #1 — the old SSOAuth router exposed POST /create-dev, an UNAUTHENTICATED
// endpoint that minted a cross-tenant DEV account and returned its credentials
// in the response body. That endpoint no longer exists. This router has no
// account-creation route at all; users are created through the authenticated
// /v1/user API.
//
// Each sensitive route carries its own rate limiter (login, OTP, reset). The
// login and reset routes precede session creation, so they are exempt from CSRF
// (see Middleware/Csrf.js); they are protected by their limiters and tokens.
//
// Mounted at the new /v1/auth and kept at the legacy /v1/ssoAuth so existing
// frontend builds continue to work during rollout.
// ──────────────────────────────────────────────────────────────────────────
// 🔧 FIX #28 — activity tracking, correctly placed BEFORE the routers so it
// actually runs. It records on response 'finish' (after the auth stack has
// populated req.user / req.session), counting completed requests.
server.use((req, res, next) => {
  res.on("finish", () => {
    try {
      const sessionId = req.cookies?.session_id;
      if (!sessionId) return;
      const userId = req.user_id || req.user?.user_id;

      query(
        `UPDATE user_activity
            SET last_activity_time = NOW(),
                api_calls_count = api_calls_count + 1,
                last_api_path = ?
          WHERE session_id = ?`,
        [req.originalUrl, sessionId],
      ).catch((err) =>
        logger.debug(`Activity MySQL update failed: ${err.message}`),
      );

      redis
        ?.incr(`api_count:${sessionId}`)
        .then(() => redis?.expire(`api_count:${sessionId}`, 86400))
        .catch((err) =>
          logger.debug(`Activity Redis update failed: ${err.message}`),
        );

      if (userId) {
        redis
          ?.hset(`user:${userId}:activity`, {
            last_seen: Date.now().toString(),
            last_path: req.originalUrl,
          })
          .catch((err) =>
            logger.debug(`User activity Redis update failed: ${err.message}`),
          );
      }
    } catch (err) {
      logger.debug(`Activity tracking error: ${err.message}`);
    }
  });
  next();
});

server.use("/v1/auth", authRouter.router);
server.use("/v1/ssoAuth", authRouter.router);

// Log download exposes server logs — ADMIN only, enforced by routePolicy.
server.use(
  "/v1/logs",
  authValidateToken,
  tenantGuard,
  routePolicy,
  downloadLogRoute,
);

// ── Protected Routes (Auth + Scope + Role + Cache) ──
const withAuthAndCache = (router) => [
  authValidateToken,
  csrfProtection,
  tenantGuard,
  routePolicy,
  clearCacheMiddleware,
  // ⚡ WEAK-POINT #25 — this was a flat 300s for all fifteen route groups.
  // Too long for /branch and /user (an admin edits a branch and doesn't see
  // it for five minutes, so they add it twice); far too short for
  // /statusType, which is master data hit on every form load and changed
  // maybe twice a year. See Middleware/CachePolicy.js for the tiers.
  policyCache(cacheMiddleware),
  // Checks tenant_id / branch_id in the URL PATH once the route has matched
  // (tenantGuard above only sees query/body — req.params is empty there).
  guardRouterParams(router),
];

server.use("/v1/user", withAuthAndCache(userRouter));
// Mounted at both paths. The rewritten screens use /v1/customers (plural,
// matching /v1/loans), while every existing screen calls /v1/customer. Two
// mounts of the same router is cheaper and safer than editing 30 call sites.
server.use("/v1/customer", withAuthAndCache(customerRouter));
server.use("/v1/customers", withAuthAndCache(customerRouter));
server.use("/v1/document", withAuthAndCache(documentRouter));
server.use("/v1/gold", withAuthAndCache(goldRouter));
server.use("/v1/renewal", withAuthAndCache(renewalRouter));
server.use("/v1/dashboard", withAuthAndCache(dashboardRouter));
server.use("/v1/branch", withAuthAndCache(branchRouter));
server.use("/v1/statusType", withAuthAndCache(statusTypeRouter));
server.use("/v1/statusTypeSub", withAuthAndCache(statusTypeSubRouter));
server.use("/v1/loginhistory", withAuthAndCache(loginHistoryRouter));
server.use("/v1/useractivity", withAuthAndCache(userActivityRouter));
server.use("/v1/group", withAuthAndCache(groupRoute));
server.use("/v1/ledger", withAuthAndCache(ledgerRoute));
server.use("/v1/voucher", withAuthAndCache(voucherRoute));
server.use("/v1/voucherentry", withAuthAndCache(voucherEntryRoute));

// ── ⚠️ FINANCIAL ROUTES — NO CACHING (Financial Integrity) ──
// Bank pledge / pocket / gold tracking: custody + money, so never cached.
server.use(
  "/v1/bank",
  authValidateToken,
  csrfProtection,
  tenantGuard,
  routePolicy,
  guardRouterParams(bankRouter),
);
// Auth + scope + role still apply; only the cache layer is omitted.
server.use(
  "/v1/payment",
  authValidateToken,
  csrfProtection,
  tenantGuard,
  routePolicy,
  guardRouterParams(paymentRouter), // Explicitly NO cacheMiddleware
);
// ── 🧭 WEAK-POINT #16: clean REST surface, mounted alongside the legacy one ──
// /v1/loans (plural) replaces the endpoints whose names encode their entire
// WHERE clause. Both work; the legacy router now emits Deprecation headers so
// remaining callers show up in the access log.
server.use(
  "/v1/loans",
  authValidateToken,
  csrfProtection,
  tenantGuard,
  routePolicy,
  guardRouterParams(loanRoutesV2), // NO cacheMiddleware — financial route
);

server.use(
  "/v1/loan",
  authValidateToken,
  csrfProtection,
  tenantGuard,
  routePolicy,
  deprecationNotice,
  guardRouterParams(loanRouter), // Explicitly NO cacheMiddleware
);
server.use(
  "/v1/audit",
  authValidateToken,
  csrfProtection,
  tenantGuard,
  routePolicy,
  guardRouterParams(auditLogRouter), // Explicitly NO cacheMiddleware
);

// ── Debug/Testing Routes (Before 404 Handler) ──
server.get("/hello", (req, res) => res.send("Hello, World!"));

// ── Health Check Endpoint ──
server.get("/v1/health", async (req, res) => {
  const uptime = process.uptime();
  const memory = process.memoryUsage();

  // Pool health (if method exists)
  const poolHealth = pool.getHealth?.() || null;

  res.json({
    status: poolHealth?.status === "critical" ? "degraded" : "healthy",
    timestamp: new Date().toISOString(),
    uptime_seconds: Math.round(uptime),
    memory: {
      heap_used_mb: Math.round(memory.heapUsed / 1024 / 1024),
      heap_total_mb: Math.round(memory.heapTotal / 1024 / 1024),
      rss_mb: Math.round(memory.rss / 1024 / 1024),
    },
    cron: {
      last_successful_tick: globalLastCronTick
        ? new Date(globalLastCronTick).toISOString()
        : null,
      minutes_since_last: globalLastCronTick
        ? ((Date.now() - globalLastCronTick) / 60000).toFixed(1)
        : null,
      global_lock: globalCronLock,
    },
    connection_pool:
      poolHealth ||
      (pool._pool
        ? {
            active:
              (pool._pool._allConnections?.length || 0) -
              (pool._pool._freeConnections?.length || 0),
            free: pool._pool._freeConnections?.length || 0,
            queued: pool._pool._connectionQueue?.length || 0,
          }
        : null),
    version: process.env.APP_VERSION || "1.0.0",
    environment: nodeEnv,
  });
});

// ── Debug: Timer Status ──
// 🔒 Was reachable with NO authentication middleware at all. The role check
// read req.user, which is undefined without validateToken — so the only thing
// standing between the internet and connection-pool internals was NODE_ENV.
server.get("/v1/debug/timer-status", authValidateToken, async (req, res) => {
  const role = String(req.role || "").toUpperCase();
  const isAdmin = role === "ADMIN" || role === "DEV";

  if (!isAdmin) {
    return res.status(403).json({ error: "Access denied - admin/dev only" });
  }

  const timerInfo = (() => {
    try {
      const timer = pool._idleCleanupTimer;
      if (!timer) return { exists: false, reason: "Timer not initialized" };
      return {
        exists: true,
        has_ref: timer.hasRef?.() ?? "unknown",
        is_destroyed: timer._destroyed ?? "unknown",
      };
    } catch (err) {
      return { exists: false, error: err.message };
    }
  })();

  const checkProcesslist = async () => {
    let conn;
    try {
      conn = await pool.getConnection();
      const rows = await conn.query(
        `SELECT 
          COUNT(*) as sleep_count,
          MAX(Time) as max_idle_sec,
          MIN(Time) as min_idle_sec,
          GROUP_CONCAT(Id) as connection_ids
         FROM information_schema.processlist 
         WHERE Command = 'Sleep' 
           AND db = ?
           AND User = ?`,
        [process.env.DB_NAME, process.env.DB_USER],
      );
      return rows[0] || {};
    } catch (err) {
      return { error: err.message };
    } finally {
      if (conn) conn.release();
    }
  };

  const response = {
    timer: timerInfo,
    env: {
      debug_db: process.env.DEBUG_DB,
      idle_timeout: process.env.DB_IDLE_TIMEOUT,
      minimum_idle: process.env.DB_MINIMUM_IDLE,
      idle_check_interval: process.env.DB_IDLE_CHECK_INTERVAL,
      node_env: nodeEnv,
    },
    note: "Check processlist below for actual Sleep connection status",
  };

  try {
    response.processlist = await checkProcesslist();
    if (response.processlist.sleep_count !== undefined) {
      logger.debug(
        `[DB:debug] Sleep connections: ${response.processlist.sleep_count}, max_idle: ${response.processlist.max_idle_sec}s`,
      );
    }
  } catch (err) {
    response.processlist = { error: err.message };
  }

  res.json(response);
});

// ── Debug: Cron Status ──
server.get("/v1/debug/cron-status", authValidateToken, (req, res) => {
  const isAdmin = String(req.role || "").toUpperCase() === "ADMIN";

  if (!isAdmin) {
    return res.status(403).json({ error: "Access denied - dev/admin only" });
  }

  res.json({
    global_lock: globalCronLock,
    last_successful_tick: globalLastCronTick,
    active_tenant_jobs: Array.from(tenantJobLocks.keys()),
    config: {
      batch_size: INTEREST_CONFIG?.BATCH_SIZE,
      job_timeout_ms: INTEREST_CONFIG?.JOB_TIMEOUT_MS,
      timezone: INTEREST_CONFIG?.TIMEZONE,
    },
    pool_stats: pool.getStats?.(),
    server_time: new Date().toISOString(),
    ist_time: moment().tz("Asia/Kolkata").format(),
  });
});

// ── Debug: Pool Inspection ──
server.get("/v1/debug/pool-inspect", authValidateToken, (req, res) => {
  const isAdmin = String(req.role || "").toUpperCase() === "ADMIN";

  if (!isAdmin) {
    return res.status(403).json({ error: "Access denied - dev/admin only" });
  }

  res.json({
    timestamp: new Date().toISOString(),
    health: pool.getHealth?.() || { status: "unknown" },
    stats: pool.getStats?.() || { error: "Stats not available" },
    config: {
      connectionLimit: process.env.DB_CONNECTION_LIMIT,
      idleTimeout: process.env.DB_IDLE_TIMEOUT,
      minimumIdle: process.env.DB_MINIMUM_IDLE,
      acquireTimeout: process.env.DB_ACQUIRE_TIMEOUT,
    },
    tip: 'High "queued" = increase connectionLimit. High "active" near limit = optimize queries or scale horizontally.',
  });
});

// ── Debug: Connection Log Viewer ──
server.get("/v1/debug/connection-log", authValidateToken, (req, res) => {
  const isAdmin = String(req.role || "").toUpperCase() === "ADMIN";

  if (!isAdmin) {
    return res.status(403).json({ error: "Access denied" });
  }

  try {
    if (!fs.existsSync(DB_STATS_LOG_FILE)) {
      return res.json({
        message: "No log file yet - wait for first monitoring cycle",
        log_file: DB_STATS_LOG_FILE,
        next_check_in_seconds: Math.round(DB_MONITOR_INTERVAL_MS / 1000),
      });
    }

    const logContent = fs.readFileSync(DB_STATS_LOG_FILE, "utf8");
    const lines = logContent.trim().split("\n").filter(Boolean);
    const recentLines = lines.slice(-50);

    const parsed = recentLines.map((line) => {
      try {
        const jsonStart = line.indexOf("{");
        return JSON.parse(line.substring(jsonStart));
      } catch {
        return { raw: line };
      }
    });

    res.json({
      log_file: DB_STATS_LOG_FILE,
      total_entries: lines.length,
      showing: recentLines.length,
      entries: parsed.reverse(),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Debug: Log File Management ──
server.get("/v1/debug/log-files", authValidateToken, (req, res) => {
  const isAdmin = String(req.role || "").toUpperCase() === "ADMIN";

  if (!isAdmin) {
    return res.status(403).json({ error: "Access denied" });
  }

  try {
    const logDir = path.join(__dirname, process.env.LOGS_DIR || "logs");
    const files = fs
      .readdirSync(logDir)
      .filter((f) => f.endsWith(".log") || f.includes(".log."))
      .map((f) => {
        const filePath = path.join(logDir, f);
        const stats = fs.statSync(filePath);
        return {
          name: f,
          size_bytes: stats.size,
          size_mb: (stats.size / 1024 / 1024).toFixed(2),
          created: stats.birthtime,
          modified: stats.mtime,
          is_rotated: f.includes(".log."),
        };
      })
      .sort((a, b) => b.modified - a.modified);

    const totalSize = files.reduce((sum, f) => sum + f.size_bytes, 0);

    res.json({
      log_directory: logDir,
      total_files: files.length,
      total_size_mb: (totalSize / 1024 / 1024).toFixed(2),
      config: {
        retention_days: parseInt(process.env.LOG_RETENTION_DAYS) || 14,
        max_size_mb: parseInt(process.env.LOG_MAX_SIZE_MB) || 20,
        max_files: parseInt(process.env.LOG_MAX_FILES) || 10,
        rotation_enabled: process.env.LOG_ROTATION_ENABLED !== "false",
        rotate_time: process.env.LOG_ROTATE_TIME || "00:00",
      },
      files: files.slice(0, 20), // Limit response size
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ──────────────────────────────────────────────────────────────────────────
// ⚠️ 404 HANDLER - MUST BE LAST ROUTE
// ──────────────────────────────────────────────────────────────────────────
server.use((req, res, next) => {
  logger.warn(`404 - ${req.method} ${req.originalUrl}`, {
    ip: req.ip,
    userAgent: req.get("user-agent"),
  });
  next(new AppError("Route not found", 404));
});

// ──────────────────────────────────────────────────────────────────────────
// 7) ACTIVITY TRACKING
//
// 🔧 FIX #28 — this middleware used to be registered AFTER the 404 handler,
// which calls next(err). Non-error middleware is skipped once an error is in
// flight, so this NEVER ran and user_activity.api_calls_count never
// incremented. It is now a pre-route middleware (see registerActivityTracking,
// mounted before the routers) that records on res 'finish', so it counts every
// completed request and sees req.user/session populated by the auth stack.
// ──────────────────────────────────────────────────────────────────────────

// ──────────────────────────────────────────────────────────────────────────
// 8) 🔥 RESILIENT MULTI-TENANT CRON JOB SETUP
// ──────────────────────────────────────────────────────────────────────────
const tenantJobLocks = new Map();
let globalCronLock = false;
let globalLastCronTick = Date.now();
let lastPoolCheck = 0;
const POOL_CHECK_INTERVAL_MS =
  parseInt(process.env.POOL_CHECK_INTERVAL_MS) || 5 * 60 * 1000;

/**
 * Monitor database connection pool health
 */
function monitorConnectionPool() {
  const now = Date.now();
  if (now - lastPoolCheck < POOL_CHECK_INTERVAL_MS) return;
  lastPoolCheck = now;

  try {
    const stats = pool.getStats?.() || null;
    if (!stats) return null;

    const active = stats.active;
    const ALERT_THRESHOLD =
      parseInt(process.env.CONNECTION_POOL_ALERT_THRESHOLD) || 50;

    logger.debug(
      `🔗 Pool stats: active=${active}, free=${stats.free}, queued=${stats.queued}`,
    );

    if (active > ALERT_THRESHOLD) {
      logger.warn(
        `⚠️ High connection count: ${active} active (threshold: ${ALERT_THRESHOLD})`,
        {
          pool_stats: stats,
          memory_mb: Math.round(process.memoryUsage().heapUsed / 1024 / 1024),
        },
      );
    }
    return stats;
  } catch (err) {
    logger.debug(`Pool monitoring error: ${err.message}`);
    return null;
  }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Process interest job for a single tenant with retry logic & isolation
 */
async function processTenantInterestJob(tenant, maxRetries = 3) {
  const tenantId = tenant.tenant_id;
  let lastError = null;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    // Skip if already running for this tenant
    if (tenantJobLocks.get(tenantId)) {
      logger.debug(
        `Tenant ${tenantId} job already running, skipping attempt ${attempt}`,
      );
      return;
    }

    try {
      tenantJobLocks.set(tenantId, true);

      const now = moment().tz(tenant.timezone);
      const todayDate = now.format("YYYY-MM-DD");

      // Skip if already processed today. Compare as strings so this works
      // whether the driver returns last_interest_run as a Date or a string
      // (#58 — a type mismatch here previously made === always false, so with
      // DB_DATE_STRINGS off the rate could step every run). The authoritative
      // guard is the atomic claim below; this is a cheap early-out.
      const lastRunStr = tenant.last_interest_run
        ? moment(tenant.last_interest_run).format("YYYY-MM-DD")
        : null;
      if (lastRunStr === todayDate) {
        logger.debug(
          `Tenant ${tenantId}: Already processed today (${todayDate}), skipping`,
        );
        return;
      }

      // Time window validation (midnight ± grace period)
      const isMidnightWindow =
        now.hour() === 0 && now.minute() >= 0 && now.minute() < 10;
      const isGracePeriod =
        now.hour() === 0 && now.minute() >= 10 && now.minute() < 30;
      const isEligibleWindow = isMidnightWindow || isGracePeriod;

      if (!isEligibleWindow) {
        return; // Not in processing window
      }

      const windowType = isMidnightWindow ? "midnight" : "grace";

      // 🔧 FIX #31 — claim the day ATOMICALLY before doing any work. Exactly one
      // worker across the cluster wins this claim; everyone else skips. This
      // replaces the old "check last_interest_run, run, then update" sequence,
      // whose gap let two workers both run the accrual and double-charge.
      const claimed = await claimTenantInterestRun(tenantId, todayDate);
      if (!claimed) {
        logger.debug(
          `Tenant ${tenantId}: interest run already claimed for ${todayDate} (another worker) — skipping`,
        );
        return;
      }

      logger.info(
        `🌙 Starting ${windowType} interest job for tenant ${tenantId} at ${now.format()} (${tenant.timezone}) [Attempt ${attempt}/${maxRetries}]`,
      );

      // Execute interest calculation. The day is already claimed, so a failure
      // here means we must RELEASE the claim so a retry can re-run it.
      let result;
      try {
        result = await runDailyInterestUpdate({
          tenantId: tenantId,
          branchId: null,
        });
      } catch (runErr) {
        // Roll the claim back so this day can be retried.
        await updateTenantLastRunDate(tenantId, null).catch(() => {});
        throw runErr;
      }

      {
        const updatedCount = result?.updated_loans?.length || 0;
        const maturedCount = result?.matured_count || 0;

        logger.info(
          `✅ Tenant ${tenantId} ${windowType} job succeeded: ${updatedCount} rate updates, ${maturedCount} matured loans`,
          {
            tenant_id: tenantId,
            processed: result?.processed_count,
            updated: updatedCount,
            matured: maturedCount,
            errors: result?.error_count,
            duration_ms: result?.duration_ms,
          },
        );
        return; // Success
      }
    } catch (err) {
      lastError = err;
      logger.warn(
        `⚠️ Tenant ${tenantId} attempt ${attempt}/${maxRetries} failed: ${err.message}`,
        {
          tenant_id: tenantId,
          attempt,
          error: err.message,
          stack: err.stack?.split("\n")[1]?.trim(),
        },
      );

      // Exponential backoff before retry
      if (attempt < maxRetries) {
        const backoffMs = 1000 * Math.pow(2, attempt - 1);
        logger.debug(
          `Tenant ${tenantId}: Waiting ${backoffMs}ms before retry...`,
        );
        await sleep(backoffMs);
      }
    } finally {
      tenantJobLocks.delete(tenantId);
    }
  }

  // All retries exhausted
  logger.error(
    `❌ Tenant ${tenantId} interest job failed after ${maxRetries} attempts: ${lastError?.message}`,
    {
      tenant_id: tenantId,
      timezone: tenant.timezone,
      error: lastError?.stack,
      recovery: "Job isolated - other tenants unaffected",
    },
  );
}

/**
 * Main cron scheduler - runs every N minutes in UTC with resilience
 */
cron.schedule(
  process.env.CRON_SCHEDULE || "*/5 * * * *",
  async () => {
    // Skip if previous tick still running
    if (globalCronLock) {
      logger.debug("⏭️ Previous cron tick still running, skipping this tick");
      return;
    }

    globalCronLock = true;
    const cronStartTime = Date.now();

    try {
      // Detect missed executions
      const now = Date.now();
      const gapMinutes = (now - globalLastCronTick) / 60000;
      if (gapMinutes > 10) {
        logger.warn(
          `⚠️ Possible missed cron execution - gap: ${gapMinutes.toFixed(1)} minutes since last successful tick`,
        );
      }

      // Monitor pool health
      monitorConnectionPool();

      logger.debug("🕐 Interest cron tick started (UTC)", {
        server_time: new Date().toISOString(),
        ist_time: moment().tz("Asia/Kolkata").format(),
      });

      // Fetch all tenants
      const tenants = await getAllTenant();
      if (!Array.isArray(tenants) || tenants.length === 0) {
        logger.debug("No active tenants found for interest processing");
        globalLastCronTick = Date.now();
        return;
      }

      // Filter eligible tenants (active + valid timezone)
      const eligibleTenants = tenants.filter(
        (tenant) =>
          tenant.is_active === 1 &&
          tenant.timezone &&
          moment.tz.zone(tenant.timezone),
      );

      if (eligibleTenants.length === 0) {
        logger.debug(
          "No eligible tenants (active + valid timezone) for interest processing",
        );
        globalLastCronTick = Date.now();
        return;
      }

      logger.info(
        `📋 Processing ${eligibleTenants.length} eligible tenants...`,
        {
          total_tenants: tenants.length,
          eligible: eligibleTenants.length,
          skipped: tenants.length - eligibleTenants.length,
        },
      );

      // Process tenants in parallel with error isolation
      const promises = eligibleTenants.map((tenant) =>
        processTenantInterestJob(tenant).catch((err) => {
          logger.error(
            `Unexpected error processing tenant ${tenant.tenant_id}: ${err.message}`,
            {
              tenant_id: tenant.tenant_id,
              error: err.stack,
            },
          );
        }),
      );

      const results = await Promise.allSettled(promises);
      const fulfilled = results.filter((r) => r.status === "fulfilled").length;
      const rejected = results.filter((r) => r.status === "rejected").length;

      if (rejected > 0) {
        logger.warn(
          `⚠️ ${rejected}/${eligibleTenants.length} tenant jobs had unhandled errors`,
        );
      }

      // Update last successful tick
      globalLastCronTick = Date.now();
      const durationSec = ((Date.now() - cronStartTime) / 1000).toFixed(2);

      logger.info(`✅ Cron tick completed in ${durationSec}s`, {
        tenants_processed: eligibleTenants.length,
        successful: fulfilled,
        failed: rejected,
        duration_seconds: parseFloat(durationSec),
        memory_mb: Math.round(process.memoryUsage().heapUsed / 1024 / 1024),
      });
    } catch (err) {
      logger.error(`🚨 Cron orchestration failed: ${err.message}`, {
        error: err.stack,
        recovery: "Next tick will resume processing",
      });
    } finally {
      globalCronLock = false;
    }
  },
  {
    timezone: process.env.CRON_TIMEZONE || "UTC",
    runOnInit: process.env.CRON_RUN_ON_INIT === "true",
  },
);

logger.info("📅 Resilient interest cron scheduler started (UTC timezone)", {
  service_config: {
    batch_size: INTEREST_CONFIG?.BATCH_SIZE,
    job_timeout_min: INTEREST_CONFIG?.JOB_TIMEOUT_MS / 60000,
    timezone: INTEREST_CONFIG?.TIMEZONE,
  },
  cron_schedule: process.env.CRON_SCHEDULE || "*/5 * * * *",
  server_timezone: process.env.CRON_TIMEZONE || "UTC",
});

// ──────────────────────────────────────────────────────────────────────────
// 9) ERROR HANDLER (Must be last middleware)
// ──────────────────────────────────────────────────────────────────────────
server.use(errorHandler);

// ──────────────────────────────────────────────────────────────────────────
// 10) START SERVER
// ──────────────────────────────────────────────────────────────────────────
const httpServer = server.listen(PORT, () => {
  logger.info(`🚀 Server started on port ${PORT} (${nodeEnv})`, {
    env_file_loaded: envLoaded,
    cors_origins: corsOrigins,
    upload_path: UPLOAD_BASE_PATH,
    node_version: process.version,
    memory_initial_mb: Math.round(process.memoryUsage().heapUsed / 1024 / 1024),
    pid: process.pid,
  });

  // Initial pool health check after startup
  setTimeout(
    () => monitorConnectionPool(),
    parseInt(process.env.INITIAL_POOL_CHECK_DELAY_MS) || 30 * 1000,
  );
});

// ──────────────────────────────────────────────────────────────────────────
// 📊 DATABASE CONNECTION MONITORING (Separate Log File)
// ──────────────────────────────────────────────────────────────────────────
const logsDir = path.join(__dirname, process.env.LOGS_DIR || "logs");
if (!fs.existsSync(logsDir)) {
  fs.mkdirSync(logsDir, { recursive: true });
}

const DB_STATS_LOG_FILE = path.join(
  logsDir,
  process.env.DB_STATS_LOG_FILENAME || "db-connections.log",
);

function appendToDBStatsLog(data) {
  try {
    const timestamp = new Date().toISOString();
    const logLine = `[${timestamp}] ${JSON.stringify(data)}\n`;
    fs.appendFileSync(DB_STATS_LOG_FILE, logLine);
  } catch (err) {
    console.error("[DB:log] Failed to write to log file:", err.message);
  }
}

async function logSleepConnectionStats() {
  let conn;
  try {
    conn = await pool.getConnection();

    // Fetch sleep connection stats
    const sleepStats = await conn.query(
      `SELECT 
        COUNT(*) as sleep_count,
        MAX(Time) as max_idle_seconds,
        MIN(Time) as min_idle_seconds,
        AVG(Time) as avg_idle_seconds,
        GROUP_CONCAT(Id) as connection_ids
       FROM information_schema.processlist 
       WHERE Command = 'Sleep' 
         AND db = ?
         AND User = ?`,
      [process.env.DB_NAME, process.env.DB_USER],
    );

    // Fetch full process list for context
    const fullProcessList = await conn.query(
      `
      SELECT Id, User, Host, db, Command, Time, State
      FROM information_schema.processlist 
      WHERE db = ?
      ORDER BY Time DESC
    `,
      [process.env.DB_NAME],
    );

    // Fetch pool-level stats
    const poolStats = { total: 0, free: 0, active: 0, queued: 0 };
    try {
      const statsQuery = await conn.query(
        `SELECT 
          COUNT(*) as total,
          SUM(CASE WHEN Command = 'Sleep' THEN 1 ELSE 0 END) as free,
          SUM(CASE WHEN Command != 'Sleep' THEN 1 ELSE 0 END) as active
         FROM information_schema.processlist 
         WHERE db = ? AND User = ?`,
        [process.env.DB_NAME, process.env.DB_USER],
      );
      const stats = statsQuery[0] || {};
      poolStats.total = stats.total || 0;
      poolStats.free = stats.free || 0;
      poolStats.active = stats.active || 0;
    } catch (err) {
      // Silent fail for optional stats
    }

    // (connection released in finally — see below)

    const stats = sleepStats[0] || {};
    const maxIdle = stats.max_idle_seconds || 0;

    // Thresholds from env
    const criticalThreshold =
      parseInt(process.env.DB_IDLE_CRITICAL_THRESHOLD) || 180;
    const warningThreshold =
      parseInt(process.env.DB_IDLE_WARNING_THRESHOLD) || 120;
    const attentionThreshold =
      parseInt(process.env.DB_IDLE_ATTENTION_THRESHOLD) || 60;

    // Determine status
    let status = "HEALTHY";
    if (maxIdle > criticalThreshold) status = "CRITICAL";
    else if (maxIdle > warningThreshold) status = "WARNING";
    else if (maxIdle > attentionThreshold) status = "ATTENTION";

    // Log to file
    appendToDBStatsLog({
      event: "connection_stats",
      status: status,
      sleep_count: stats.sleep_count || 0,
      max_idle_seconds: maxIdle,
      min_idle_seconds: stats.min_idle_seconds || 0,
      avg_idle_seconds: Math.round(stats.avg_idle_seconds || 0),
      connection_ids: stats.connection_ids || "none",
      pool_total: poolStats.total,
      pool_free: poolStats.free,
      pool_active: poolStats.active,
      pool_queued: poolStats.queued,
    });

    // Log to console (structured)
    logger.info(`📊 DB Stats: ${status}`, {
      sleep_count: stats.sleep_count,
      max_idle_seconds: maxIdle,
      connection_ids: stats.connection_ids,
    });

    // Alert on critical
    if (status === "CRITICAL") {
      logger.warn("⚠️ CRITICAL: Connections idle > 3 minutes", {
        max_idle_seconds: maxIdle,
        connection_ids: stats.connection_ids,
        action: "Check pool cleanup or increase wait_timeout",
      });

      appendToDBStatsLog({
        event: "ALERT",
        level: "CRITICAL",
        message: "Connections idle > 3 minutes",
        max_idle_seconds: maxIdle,
        connection_ids: stats.connection_ids,
      });
    }
  } catch (err) {
    logger.error("❌ Failed to log connection stats", { error: err.message });
    appendToDBStatsLog({
      event: "ERROR",
      message: "Failed to fetch connection stats",
      error: err.message,
    });
  } finally {
    if (conn) {
      try {
        conn.release();
      } catch (e) {
        /* already released */
      }
    }
  }
}

const DB_MONITOR_INTERVAL_MS =
  parseInt(process.env.DB_MONITOR_INTERVAL_MS) || 60000;
const connectionMonitorInterval = setInterval(
  logSleepConnectionStats,
  DB_MONITOR_INTERVAL_MS,
);
logger.info(
  `📊 DB connection monitoring started (${DB_MONITOR_INTERVAL_MS / 1000}s interval) → ${DB_STATS_LOG_FILE}`,
);

// Initial check on startup
if (process.env.DB_MONITOR_LOG_ON_STARTUP !== "false") {
  logSleepConnectionStats();
}

function stopConnectionMonitoring() {
  if (connectionMonitorInterval) {
    clearInterval(connectionMonitorInterval);
    logger.info("📊 DB connection monitoring stopped");
    appendToDBStatsLog({
      event: "SHUTDOWN",
      message: "Connection monitoring stopped - server shutdown",
      timestamp: new Date().toISOString(),
    });
  }
}

// ──────────────────────────────────────────────────────────────────────────
// 🛡️ SERVER-SIDE BACKUP CLEANUP (Kill long-idle connections)
// ──────────────────────────────────────────────────────────────────────────
const SERVER_CLEANUP_INTERVAL_MS =
  parseInt(process.env.SERVER_CLEANUP_INTERVAL_MS) || 60000;
const SERVER_CLEANUP_IDLE_THRESHOLD =
  parseInt(process.env.SERVER_CLEANUP_IDLE_THRESHOLD) || 90;

// 🔧 FIX #29 — two problems here:
//   1. conn.release() sat OUTSIDE any finally, so any throw in the KILL loop
//      leaked a pooled connection — every 60 seconds, forever.
//   2. it KILLs any sleeping connection owned by DB_USER. If the app shares a
//      DB account with anything else, it kills THEIR connections too. The
//      pool's own idleTimeout already reaps idle connections, so this manual
//      sweep is redundant and is now OPT-IN via DB_FORCE_KILL_IDLE=true.
if (process.env.DB_FORCE_KILL_IDLE === "true") {
  setInterval(async () => {
    let conn;
    try {
      conn = await pool.getConnection();

      const result = await conn.query(
        `SELECT GROUP_CONCAT(Id) as ids_to_kill
         FROM information_schema.processlist
         WHERE Command = 'Sleep'
           AND db = ?
           AND Time > ?
           AND Id != CONNECTION_ID()
           AND User = ?`,
        [
          process.env.DB_NAME,
          SERVER_CLEANUP_IDLE_THRESHOLD,
          process.env.DB_USER,
        ],
      );

      const ids = result[0]?.ids_to_kill;
      if (ids) {
        for (const id of ids.split(",")) {
          try {
            await conn.query(`KILL ${id}`);
            logger.info(`[DB:forced] 🔪 Killed idle connection #${id}`);
          } catch (killErr) {
            logger.debug(`[DB:forced] KILL ${id} failed: ${killErr.message}`);
          }
        }
      }
    } catch (err) {
      if (process.env.DEBUG_DB === "true") {
        logger.debug(`[DB:forced] ⚠️ Backup cleanup error: ${err.message}`);
      }
    } finally {
      if (conn) conn.release();
    }
  }, SERVER_CLEANUP_INTERVAL_MS);
}

// ──────────────────────────────────────────────────────────────────────────
// 11) GRACEFUL SHUTDOWN HANDLING
// ──────────────────────────────────────────────────────────────────────────
function gracefulShutdown(signal) {
  logger.info(`${signal} received, initiating graceful shutdown...`, {
    active_connections:
      pool.getStats?.()?.active || pool._pool?._allConnections?.length || 0,
    active_tenant_jobs: tenantJobLocks.size,
  });

  httpServer.close(() => {
    logger.info("HTTP server closed, cleaning up resources...");

    const shutdownTimeout = setTimeout(
      () => {
        logger.warn("⚠️ Shutdown timeout - forcing exit");
        cleanupAndExit();
      },
      parseInt(process.env.SHUTDOWN_TIMEOUT_MS) || 30000,
    );

    const checkInterval = setInterval(
      () => {
        if (tenantJobLocks.size === 0) {
          clearInterval(checkInterval);
          clearTimeout(shutdownTimeout);
          cleanupAndExit();
        }
      },
      parseInt(process.env.SHUTDOWN_CHECK_INTERVAL_MS) || 500,
    );
  });
}

function cleanupAndExit() {
  logger.info("🔌 Closing database connections...");
  stopConnectionMonitoring();

  // Cleanup pool if method exists
  if (pool?.cleanup) {
    pool.cleanup();
  }

  // Close pool with timeout
  const closePool = async () => {
    try {
      if (pool?.end) {
        await Promise.race([
          pool.end(),
          new Promise((_, reject) =>
            setTimeout(
              () => reject(new Error("Pool close timeout")),
              parseInt(process.env.POOL_CLOSE_TIMEOUT_MS) || 5000,
            ),
          ),
        ]);
        logger.info("✅ Database pool closed gracefully");
      }
    } catch (err) {
      logger.warn(`⚠️ Pool close issue (non-critical): ${err.message}`);
    }
  };

  // Close Redis
  const closeRedis = async () => {
    try {
      if (redis?.quit) {
        await redis.quit();
        logger.info("✅ Redis connection closed");
      }
    } catch (err) {
      logger.warn(`⚠️ Redis close issue (non-critical): ${err.message}`);
    }
  };

  Promise.allSettled([closePool(), closeRedis()])
    .then(() => {
      logger.info("👋 Graceful shutdown complete");
      process.exit(0);
    })
    .catch((err) => {
      logger.error("❌ Shutdown error", err);
      process.exit(1);
    });
}

process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));
process.on("SIGINT", () => gracefulShutdown("SIGINT"));

// ──────────────────────────────────────────────────────────────────────────
// 12) UNHANDLED ERROR HANDLERS (Resilience)
// ──────────────────────────────────────────────────────────────────────────
process.on("unhandledRejection", (reason, promise) => {
  // A rejected promise that nothing handled. Log it; in a future Node this
  // becomes an uncaughtException, so treat it as serious but don't force-exit
  // on every stray rejection.
  logger.error(`Unhandled Rejection at: ${promise}, reason: ${reason}`, {
    reason: reason?.stack || String(reason),
  });
});

// 🔧 FIX #30 — an uncaught exception means the process is in an UNKNOWN state:
// a handler threw somewhere we didn't expect, possibly mid-transaction. The old
// code logged "Application continuing - isolated error" and kept running, which
// can corrupt in-flight work and leak resources. The safe response is to log,
// attempt a graceful shutdown (close the server/pool), then EXIT so the process
// supervisor (PM2 / systemd / k8s) restarts a clean instance.
let shuttingDownFromCrash = false;
process.on("uncaughtException", (err) => {
  logger.error(`Uncaught Exception: ${err.message}`, { stack: err.stack });

  if (shuttingDownFromCrash) return; // avoid re-entrancy
  shuttingDownFromCrash = true;

  // Give the logger a moment, then exit non-zero. Attempt graceful shutdown but
  // never let it hang the exit.
  try {
    gracefulShutdown("uncaughtException");
  } catch {
    /* ignore — we are exiting regardless */
  }
  setTimeout(() => process.exit(1), 1000).unref();
});

// ──────────────────────────────────────────────────────────────────────────
// 13) PERIODIC MAINTENANCE TASKS
// ──────────────────────────────────────────────────────────────────────────
if (
  nodeEnv !== "development" ||
  process.env.ENABLE_MAINTENANCE_TASKS === "true"
) {
  // Redis stats monitoring
  setInterval(
    () => {
      if (redis) {
        redis
          .info("stats")
          .then((info) => {
            const keyspace = info.match(/keys=(\d+),expires=(\d+)/);
            if (keyspace) {
              logger.debug(
                `🗄️ Redis stats: keys=${keyspace[1]}, expires=${keyspace[2]}`,
              );
            }
          })
          .catch(() => {});
      }
    },
    parseInt(process.env.REDIS_STATS_INTERVAL_MS) || 10 * 60 * 1000,
  );
}

// Memory monitoring (Development)
if (nodeEnv === "development") {
  setInterval(
    () => {
      const mem = process.memoryUsage();
      const memMB = Math.round(mem.heapUsed / 1024 / 1024);
      const rssMB = Math.round(mem.rss / 1024 / 1024);
      const threshold = parseInt(process.env.MEMORY_ALERT_THRESHOLD_MB) || 500;

      if (memMB > threshold) {
        logger.warn(`⚠️ High memory usage: heap=${memMB}MB, rss=${rssMB}MB`);
      } else {
        logger.debug(`💾 Memory: heap=${memMB}MB, rss=${rssMB}MB`);
      }
    },
    parseInt(process.env.MEMORY_CHECK_INTERVAL_MS) || 5 * 60 * 1000,
  );
}

// ──────────────────────────────────────────────────────────────────────────
// 14) MODULE EXPORT (For Testing)
// ──────────────────────────────────────────────────────────────────────────
module.exports = {
  server,
  _internal: {
    tenantJobLocks,
    globalCronLock,
    lastSuccessfulCronTick: globalLastCronTick,
    processTenantInterestJob,
  },
};

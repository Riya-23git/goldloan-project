/**
 * =====================================================
 * DB CONFIG - OPTIMIZED & SAFE + .ENV BASED CONFIG
 * =====================================================
 */

require("dotenv").config({
  path: `.env.${process.env.NODE_ENV || "development"}`,
});

const mariadb = require("mariadb");

// ============================================================================
// 🔹 DEBUG CONFIGURATION
// ============================================================================
const DEBUG =
  process.env.DEBUG_DB === "true" || process.env.NODE_ENV === "development";

const colors = {
  reset: "\x1b[0m",
  cyan: "\x1b[36m",
  green: "\x1b[32m",
  yellow: "\x1b[33m",
  red: "\x1b[31m",
  gray: "\x1b[90m",
};

const ts = () => new Date().toISOString().split("T")[1].replace("Z", "");

const log = (type, msg, data = null) => {
  if (!DEBUG) return;
  const color = colors[type] || colors.reset;
  console.log(
    `${colors.gray}[${ts()}]${colors.reset} ` +
      `${color}[DB:${type.toUpperCase()}]${colors.reset} ` +
      `${msg}` +
      (data ? ` ${colors.gray}${JSON.stringify(data)}${colors.reset}` : ""),
  );
};

// ============================================================================
// 🔹 POOL CONFIG - MODULE SCOPE
// ============================================================================
const poolConfig = {
  // Connection
  host: process.env.DB_HOST || "localhost",
  user: process.env.DB_USER || "root",
  password: process.env.DB_PASSWORD || "",
  database: process.env.DB_NAME || "goldloan",
  port: Number(process.env.DB_PORT) || 3306,

  // Pool Behavior
  waitForConnections: process.env.DB_WAIT_FOR_CONNECTIONS !== "false",
  connectionLimit: Number(process.env.DB_CONNECTION_LIMIT) || 10,
  queueLimit: Number(process.env.DB_QUEUE_LIMIT) || 0,
  minimumIdle: Number(process.env.DB_MINIMUM_IDLE) || 2,

  // 🔥 Timeout Management
  connectTimeout: Number(process.env.DB_CONNECT_TIMEOUT) || 10000,
  acquireTimeout: Number(process.env.DB_ACQUIRE_TIMEOUT) || 10000,
  idleTimeout: Number(process.env.DB_IDLE_TIMEOUT) || 60000,
  idleConnectionCheckInterval:
    Number(process.env.DB_IDLE_CHECK_INTERVAL) || 30000,

  // Validation
  validateConnections: process.env.DB_VALIDATE_CONNECTIONS !== "false",
  connectionValidationQuery: process.env.DB_VALIDATION_QUERY || "SELECT 1",

  // Data Handling
  timezone: process.env.DB_TIMEZONE || "+00:00",
  supportBigNumbers: process.env.DB_SUPPORT_BIG_NUMBERS !== "false",
  bigNumberStrings: process.env.DB_BIG_NUMBER_STRINGS === "true",
  charset: process.env.DB_CHARSET || "utf8mb4",
  dateStrings: process.env.DB_DATE_STRINGS === "true",

  // Security
  allowPublicKeyRetrieval: process.env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL === "true",
  ssl: process.env.DB_SSL === "true" ? { rejectUnauthorized: false } : false,
};

// ============================================================================
// 🔹 POOL INITIALIZATION
// ============================================================================
log("init", "🔹 Initializing MariaDB Connection Pool...", {
  NODE_ENV: process.env.NODE_ENV,
  DEBUG_ENABLED: DEBUG,
});

let pool;

// ✅ Singleton pool
if (!global._mariaPool) {
  log("config", "Creating new pool instance", {
    ...poolConfig,
    password: "***REDACTED***",
  });

  global._mariaPool = mariadb.createPool(poolConfig);

  console.log(`${colors.green}✅ DB Pool Created${colors.reset}`);
  log("init", "✅ Pool instance created successfully", {
    connectionLimit: poolConfig.connectionLimit,
    idleTimeout: `${poolConfig.idleTimeout}ms`,
    minimumIdle: poolConfig.minimumIdle,
  });

  // ============================================================================
  // 🔹 MANUAL IDLE CONNECTION CLEANUP (CONFIGURABLE VIA .ENV)
  // ============================================================================
  
  // ✅ Read cleanup config from environment variables
  const CLEANUP_TIMER_ENABLED = process.env.DB_CLEANUP_TIMER_ENABLED !== 'false';
  
  if (CLEANUP_TIMER_ENABLED) {
    const IDLE_CHECK_INTERVAL = Number(process.env.DB_IDLE_CHECK_INTERVAL) || 30000;
    const IDLE_TIMEOUT = Number(process.env.DB_IDLE_TIMEOUT) || 60000;
    const MINIMUM_IDLE = Number(process.env.DB_MINIMUM_IDLE) || 2;

    console.log(
      `${colors.yellow}🔄 Starting cleanup timer (every ${IDLE_CHECK_INTERVAL / 1000}s, timeout ${IDLE_TIMEOUT / 1000}s, min_idle=${MINIMUM_IDLE})${colors.reset}`,
    );

    global._mariaPool._idleCleanupTimer = setInterval(() => {
      try {
        // ✅ MariaDB v3.x pool structure
        const poolInternal = global._mariaPool._pool;

        // Debug: Log what we can access
        if (!poolInternal) {
          // ✅ Only log this ONCE, not every interval
          if (!global._poolAccessWarned) {
            console.log(
              `${colors.gray}[DB:cleanup] ⚠️ Pool internals not accessible in mariadb v3.x - using server-side backup cleanup${colors.reset}`,
            );
            global._poolAccessWarned = true;
          }
          return;
        }

        // ✅ Try different property names (v3.x compatibility)
        const freeConns =
          poolInternal._freeConnections || poolInternal.freeConnections || [];

        if (!freeConns || freeConns.length === 0) {
          if (DEBUG) {
            console.log(
              `${colors.gray}[DB:cleanup] ⏭️ No free connections (freeConns: ${freeConns.length})${colors.reset}`,
            );
          }
          return;
        }

        const now = Date.now();
        let cleanedCount = 0;

        if (DEBUG) {
          console.log(
            `${colors.cyan}[DB:cleanup] 🔍 Checking ${freeConns.length} free connections...${colors.reset}`,
          );
        }

        // ✅ CHECK EACH CONNECTION
        for (let i = freeConns.length - 1; i >= 0; i--) {
          const conn = freeConns[i];

          if (!conn) {
            if (DEBUG) {
              console.log(
                `${colors.gray}[DB:cleanup] ⏭️ Connection ${i} is null${colors.reset}`,
              );
            }
            continue;
          }

          // Initialize _lastUsed if not exists
          if (!conn._lastUsed) {
            conn._lastUsed = now;
            continue;
          }

          const idleTime = now - conn._lastUsed;
          const idleSeconds = Math.round(idleTime / 1000);

          if (DEBUG) {
            console.log(
              `${colors.gray}[DB:cleanup] ⏱️ Connection #${conn.threadId || "unknown"} idle for ${idleSeconds}s${colors.reset}`,
            );
          }

          // ✅ DESTROY if idle > timeout AND we have more than minimum
          if (idleTime > IDLE_TIMEOUT && freeConns.length > MINIMUM_IDLE) {
            freeConns.splice(i, 1);

            if (conn.end && typeof conn.end === "function") {
              conn.end().catch(() => {});
            } else if (conn.destroy && typeof conn.destroy === "function") {
              conn.destroy();
            }

            cleanedCount++;
            console.log(
              `${colors.green}[DB:cleanup] 🗑️ DESTROYED #${conn.threadId || "unknown"} (idle ${idleSeconds}s, remaining: ${freeConns.length})${colors.reset}`,
            );
          }
        }

        if (cleanedCount > 0) {
          console.log(
            `${colors.green}[DB:cleanup] ✅ Cleaned ${cleanedCount} connections${colors.reset}`,
          );
        } else if (DEBUG) {
          console.log(
            `${colors.gray}[DB:cleanup] ⏭️ No connections to clean (count: ${freeConns.length}, min: ${MINIMUM_IDLE})${colors.reset}`,
          );
        }
      } catch (err) {
        console.log(
          `${colors.red}[DB:cleanup] ❌ Error: ${err.message}${colors.reset}`,
        );
        if (DEBUG) {
          console.log(
            `${colors.red}[DB:cleanup] Stack: ${err.stack}${colors.reset}`,
          );
        }
      }
    }, IDLE_CHECK_INTERVAL);

    // Track usage on EVERY acquire/release
    global._mariaPool.on("acquire", (conn) => {
      if (conn) {
        conn._lastUsed = Date.now();
      }
    });

    global._mariaPool.on("release", (conn) => {
      if (conn) {
        conn._lastUsed = Date.now();
      }
    });
  } else {
    console.log(
      `${colors.gray}[DB:cleanup] ⏭️ Pool cleanup timer disabled (using server-side backup in index.js)${colors.reset}`,
    );
  }
} else {
  log("init", "♻️ Reusing existing global pool instance");
}

pool = global._mariaPool;

// ============================================================================
// 🔹 POOL STATUS MONITORING (Development Only)
// ============================================================================
if (DEBUG && process.env.NODE_ENV !== "production") {
  const monitorInterval = Number(process.env.DB_MONITOR_INTERVAL) || 20000;
  log(
    "monitor",
    `📊 Starting pool status monitor (${monitorInterval / 1000}s interval)`,
  );

  setInterval(() => {
    try {
      const poolInternal = pool._pool;
      if (!poolInternal) return;

      const stats = {
        total: poolInternal._allConnections?.length || 0,
        free: poolInternal._freeConnections?.length || 0,
        queued: poolInternal._connectionQueue?.length || 0,
      };
      stats.active = stats.total - stats.free;

      console.log(
        `${colors.gray}[${ts()}] [DB:STATS] 📊 Pool: ` +
          `total=${stats.total}, ` +
          `active=${stats.active}, ` +
          `free=${stats.free}, ` +
          `queued=${stats.queued}${colors.reset}`,
      );

      // Alert on high usage
      const limit = poolConfig.connectionLimit;
      if (stats.active > limit * 0.8) {
        console.log(
          `${colors.yellow}[DB:WARN] ⚠️ High connection usage: ${stats.active}/${limit}${colors.reset}`,
        );
      }

      // Alert on queue buildup
      if (stats.queued > 0) {
        console.log(
          `${colors.red}[DB:CRIT] 🔴 Connection queue building: ${stats.queued} waiting${colors.reset}`,
        );
      }
    } catch (e) {
      // Silent fail for monitoring
    }
  }, monitorInterval);
}

// ============================================================================
// 🔹 DEBUG QUERY WRAPPER (Optional - for tracing queries)
// ============================================================================
if (DEBUG) {
  pool.debugQuery = async (sql, params = null) => {
    const start = Date.now();
    const sqlPreview = sql.substring(0, 150) + (sql.length > 150 ? "..." : "");

    log("query", "🔍 Executing", {
      sql: sqlPreview,
      params: params?.length || 0,
    });

    let conn;
    try {
      conn = await pool.getConnection();
      log("query", "✅ Connection obtained", { threadId: conn.threadId });

      const result = await conn.query(sql, params);
      const duration = Date.now() - start;

      log("query", "✨ Completed", {
        duration_ms: duration,
        rows: Array.isArray(result) ? result.length : result?.affectedRows,
      });

      if (duration > Number(process.env.DB_SLOW_QUERY_THRESHOLD) || 1000) {
        console.log(
          `${colors.yellow}[DB:SLOW] 🐌 Query took ${duration}ms: ${sqlPreview}${colors.reset}`,
        );
      }

      return result;
    } catch (err) {
      const duration = Date.now() - start;
      console.log(
        `${colors.red}[DB:ERROR] ❌ Query failed after ${duration}ms: ${err.message}${colors.reset}`,
      );
      log("query", "❌ Failed", {
        duration_ms: duration,
        error: err.message,
        code: err.code,
      });
      throw err;
    } finally {
      if (conn) {
        conn.release();
        log("query", "🔓 Connection released");
      }
    }
  };
  log("init", "🔧 Debug query wrapper enabled: pool.debugQuery(sql, params)");
}

// ============================================================================
// 🔹 EXPORT + HELPER METHODS
// ============================================================================

// ✅ Export pool stats for monitoring endpoints
pool.getStats = () => {
  const p = pool._pool;
  if (!p) return null;
  return {
    total: p._allConnections?.length || 0,
    free: p._freeConnections?.length || 0,
    queued: p._connectionQueue?.length || 0,
    active:
      (p._allConnections?.length || 0) - (p._freeConnections?.length || 0),
    config: {
      connectionLimit: poolConfig.connectionLimit,
      idleTimeout: poolConfig.idleTimeout,
      minimumIdle: poolConfig.minimumIdle,
    },
  };
};

// ✅ Export pool health summary
pool.getHealth = () => {
  const stats = pool.getStats();
  if (!stats) return { status: "unknown" };

  const { active, total, queued, config } = stats;
  const utilization =
    config.connectionLimit > 0
      ? Math.round((active / config.connectionLimit) * 100)
      : 0;

  let status = "healthy";
  if (queued > 0 || utilization > 90) status = "critical";
  else if (utilization > 70) status = "warning";

  return {
    status,
    ...stats,
    utilization_percent: utilization,
    timestamp: new Date().toISOString(),
  };
};

// ✅ Cleanup timer on graceful shutdown
pool.cleanup = () => {
  if (global._mariaPool._idleCleanupTimer) {
    clearInterval(global._mariaPool._idleCleanupTimer);
    log("init", "⏹️ Idle cleanup timer stopped");
  }
};

log("init", "✅ DbConfig.js loaded", {
  DEBUG,
  pool_created: !!pool,
  config_summary: {
    connectionLimit: poolConfig.connectionLimit,
    idleTimeout: `${poolConfig.idleTimeout}ms`,
    minimumIdle: poolConfig.minimumIdle,
  },
});

module.exports = pool;
module.exports.DEBUG = DEBUG;
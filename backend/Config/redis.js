const fs = require("fs");
const path = require("path");
require("dotenv").config();
const Redis = require("ioredis");

// ======================================================
// ENV CONFIG
// ======================================================

const USE_REDIS =
  process.env.USE_REDIS === "true";

const REDIS_URL =
  process.env.REDIS_URL || "redis://127.0.0.1:6380";

const REDIS_KEEP_ALIVE =
  Number(process.env.REDIS_KEEP_ALIVE) || 30000;

const REDIS_CONNECT_TIMEOUT =
  Number(process.env.REDIS_CONNECT_TIMEOUT) || 10000;

const REDIS_MAX_RETRIES =
  Number(process.env.REDIS_MAX_RETRIES) || 3;

const REDIS_RETRY_DELAY =
  Number(process.env.REDIS_RETRY_DELAY) || 50;

// ======================================================
// IN-MEMORY REDIS REPLACEMENT (used when USE_REDIS=false)
// ------------------------------------------------------
// A small, dependency-free stand-in that implements just
// enough of the ioredis client surface this app actually
// calls (get/set/setex/del/exists/ttl/expire/incr/hset/
// pipeline/scan/ping/quit/info/on) so sessions, caching,
// and rate-limit counters all really work with no Redis
// server installed. Data lives only in this process's
// memory and is lost on restart — fine for local dev, not
// meant for production.
// ======================================================

class InMemoryRedis {
  constructor() {
    this.store = new Map(); // key -> { value: string, expiresAt: number|null }

    // Persist to disk so sessions survive a backend restart.
    // Without this, every nodemon reload silently logged everyone out — the
    // tokens were still valid but the session they pointed at was gone.
    this._file = path.join(__dirname, "..", "logs", ".session-store.json");
    this._loadFromDisk();

    // Debounced flush: session writes are frequent, disk writes need not be.
    this._flushTimer = null;
  }

  _loadFromDisk() {
    try {
      if (!fs.existsSync(this._file)) return;
      const raw = JSON.parse(fs.readFileSync(this._file, "utf8"));
      const now = Date.now();
      let restored = 0;
      for (const [k, v] of Object.entries(raw || {})) {
        if (v && (v.expiresAt === null || v.expiresAt > now)) {
          this.store.set(k, v);
          restored++;
        }
      }
      if (restored) console.log(`\u267B\uFE0F  Restored ${restored} session(s) from disk`);
    } catch (err) {
      console.warn("Session store could not be read:", err.message);
    }
  }

  _scheduleFlush() {
    if (this._flushTimer) return;
    this._flushTimer = setTimeout(() => {
      this._flushTimer = null;
      try {
        const dir = path.dirname(this._file);
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
        const now = Date.now();
        const out = {};
        for (const [k, v] of this.store.entries()) {
          if (v.expiresAt === null || v.expiresAt > now) out[k] = v;
        }
        fs.writeFileSync(this._file, JSON.stringify(out), "utf8");
      } catch (err) {
        console.warn("Session store could not be written:", err.message);
      }
    }, 1000);
    if (this._flushTimer.unref) this._flushTimer.unref();
  }

  _isExpired(entry) {
    return entry.expiresAt !== null && entry.expiresAt <= Date.now();
  }

  _get(key) {
    const entry = this.store.get(key);
    if (!entry) return undefined;
    if (this._isExpired(entry)) {
      this.store.delete(key);
      return undefined;
    }
    return entry;
  }

  async get(key) {
    const entry = this._get(key);
    return entry ? entry.value : null;
  }

  // Supports both `set(key, value)` and ioredis-style
  // `set(key, value, "EX", seconds)`
  async set(key, value, ...args) {
    let ttlSeconds = null;
    for (let i = 0; i < args.length - 1; i++) {
      if (String(args[i]).toUpperCase() === "EX") {
        ttlSeconds = Number(args[i + 1]);
      }
    }
    const expiresAt = ttlSeconds ? Date.now() + ttlSeconds * 1000 : null;
    this.store.set(key, { value: String(value), expiresAt });
    this._scheduleFlush();
    return "OK";
  }

  async setex(key, ttlSeconds, value) {
    return this.set(key, value, "EX", ttlSeconds);
  }

  // Some call sites in this codebase use the camelCase
  // `setEx` directly on the raw client — support both.
  async setEx(key, ttlSeconds, value) {
    return this.setex(key, ttlSeconds, value);
  }

  async del(...keys) {
    let count = 0;
    for (const k of keys) {
      if (this.store.delete(k)) count++;
      this._scheduleFlush();
    }
    return count;
  }

  async exists(key) {
    return this._get(key) ? 1 : 0;
  }

  async ttl(key) {
    const entry = this._get(key);
    if (!entry) return -2; // key does not exist
    if (entry.expiresAt === null) return -1; // no expiry set
    return Math.max(0, Math.round((entry.expiresAt - Date.now()) / 1000));
  }

  async expire(key, ttlSeconds) {
    const entry = this._get(key);
    if (!entry) return 0;
    entry.expiresAt = Date.now() + ttlSeconds * 1000;
    return 1;
  }

  async incr(key) {
    const entry = this._get(key);
    const current = entry ? parseInt(entry.value, 10) || 0 : 0;
    const next = current + 1;
    this.store.set(key, {
      value: String(next),
      expiresAt: entry ? entry.expiresAt : null,
    });
    this._scheduleFlush();
    return next;
  }

  // Only ever used fire-and-forget in this codebase (never
  // read back), so a simple JSON-merged object is enough.
  async hset(key, fieldsOrField, maybeValue) {
    const entry = this._get(key);
    let hash = {};
    if (entry) {
      try {
        hash = JSON.parse(entry.value);
      } catch {
        hash = {};
      }
    }
    if (typeof fieldsOrField === "object") {
      Object.assign(hash, fieldsOrField);
    } else {
      hash[fieldsOrField] = maybeValue;
    }
    this.store.set(key, {
      value: JSON.stringify(hash),
      expiresAt: entry ? entry.expiresAt : null,
    });
    return 1;
  }

  // Single-pass "scan" — fine at local-dev data volumes.
  async scan(cursor, matchKeyword, pattern, countKeyword, count) {
    const regex = new RegExp(
      "^" +
        String(pattern)
          .replace(/[.+^${}()|[\]\\]/g, "\\$&")
          .replace(/\*/g, ".*") +
        "$",
    );
    const keys = [];
    for (const key of this.store.keys()) {
      if (this._get(key) && regex.test(key)) keys.push(key);
    }
    return ["0", keys];
  }

  pipeline() {
    const ops = [];
    const chain = {
      incr: (key) => {
        ops.push(["incr", key]);
        return chain;
      },
      expire: (key, ttlSeconds) => {
        ops.push(["expire", key, ttlSeconds]);
        return chain;
      },
      exec: async () => {
        const results = [];
        for (const [cmd, ...cmdArgs] of ops) {
          try {
            const result = await this[cmd](...cmdArgs);
            results.push([null, result]);
          } catch (err) {
            results.push([err, null]);
          }
        }
        return results;
      },
    };
    return chain;
  }

  async info() {
    let liveKeys = 0;
    for (const key of this.store.keys()) {
      if (this._get(key)) liveKeys++;
    }
    return `# In-Memory Redis Replacement\r\nkeys=${liveKeys},expires=0\r\n`;
  }

  async ping() {
    return "PONG";
  }

  async quit() {
    this.store.clear();
    return "OK";
  }

  disconnect() {
    this.store.clear();
  }

  on() {
    // no-op: nothing ever actually disconnects
  }
}

// ======================================================
// REDIS CLIENT
// ======================================================

let redisClient;

if (USE_REDIS) {

  redisClient = new Redis(REDIS_URL, {

    maxRetriesPerRequest: REDIS_MAX_RETRIES,

    retryStrategy: (times) => {

      const delay = Math.min(
        times * REDIS_RETRY_DELAY,
        2000
      );

      console.warn(
        `🔄 Redis retry attempt #${times}, reconnecting in ${delay}ms`
      );

      return delay;
    },

    connectTimeout: REDIS_CONNECT_TIMEOUT,

    keepAlive: REDIS_KEEP_ALIVE,

    lazyConnect: false,

    enableReadyCheck: true,

    autoResendUnfulfilledCommands: true,

    enableOfflineQueue: true,
  });

  // ======================================================
  // EVENTS
  // ======================================================

  redisClient.on("connect", () => {
    console.log("✅ Redis connected:", REDIS_URL);
  });

  redisClient.on("ready", () => {
    console.log("🚀 Redis ready");
  });

  redisClient.on("error", (err) => {
    console.error("❌ Redis error:", err.message);
  });

  redisClient.on("close", () => {
    console.warn("⚠️ Redis connection closed");
  });

  redisClient.on("reconnecting", (delay) => {
    console.log(`🔄 Redis reconnecting in ${delay}ms`);
  });

  redisClient.on("end", () => {
    console.warn("🛑 Redis connection ended");
  });

} else {

  console.log("⚠️ USE_REDIS=false — using in-memory store (no Redis server needed, data is lost on restart)");

  redisClient = new InMemoryRedis();
  redisClient.status = "ready";
}

// ======================================================
// HELPER FUNCTIONS
// ======================================================

const setEx = async (key, ttl, value) => {

  const val =
    typeof value === "object"
      ? JSON.stringify(value)
      : String(value);

  return redisClient.setex(key, ttl, val);
};

const get = async (key) => {

  const value = await redisClient.get(key);

  if (!value) return null;

  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
};

const del = async (...keys) => {

  if (!keys.length) return 0;

  return redisClient.del(...keys);
};

const exists = async (key) => {

  return (await redisClient.exists(key)) === 1;
};

const ttl = async (key) => {

  return redisClient.ttl(key);
};

const incr = async (key) => {
  return redisClient.incr(key);
};

const expire = async (key, ttlSeconds) => {
  return redisClient.expire(key, ttlSeconds);
};

const incrWithExpiry = async (key, expirySeconds) => {

  const pipeline = redisClient.pipeline();

  pipeline.incr(key);

  pipeline.expire(key, expirySeconds);

  const result = await pipeline.exec();

  return result?.[0]?.[1] || 0;
};

// ======================================================
// HEALTH CHECK
// ======================================================

const checkRedisHealth = async () => {

  try {

    const pong = await redisClient.ping();

    return {
      status: pong === "PONG" ? "healthy" : "unhealthy",
      connected: USE_REDIS ? redisClient.status === "ready" : true,
    };

  } catch (err) {

    return {
      status: "unhealthy",
      error: err.message,
      connected: false,
    };
  }
};

// ======================================================
// SHUTDOWN
// ======================================================

const gracefulShutdown = async () => {

  try {

    if (
      redisClient &&
      redisClient.status !== "end"
    ) {

      console.log("🛑 Closing Redis connection...");

      await redisClient.quit();

      console.log("✅ Redis connection closed");
    }

  } catch (err) {

    console.error(
      "❌ Redis graceful shutdown error:",
      err.message
    );
  }
};

process.on("SIGINT", gracefulShutdown);

process.on("SIGTERM", gracefulShutdown);

// ======================================================
// EXPORTS
// ======================================================

module.exports = {
  redisClient,

  setEx,
  get,
  del,
  exists,
  ttl,
  incr,
  expire,
  incrWithExpiry,

  checkRedisHealth,
  gracefulShutdown,
};

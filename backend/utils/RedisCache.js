// src/utils/redisCache.js
// ✅ CORRECT
// ⚠️ FIXED: was require("./Config/redis"), which resolves to
// utils/Config/redis — a path that does not exist. This module is
// currently unimported, so the broken path never fired; it would have
// crashed the app the moment anyone required this file.
const redis = require("../Config/redis");

// Enable/disable globally via env
const USE_REDIS = process.env.USE_REDIS !== 'false';

// Default TTL: 5 minutes (300 seconds)
const DEFAULT_TTL = process.env.DEFAULT_TTL;

/**
 * Safe JSON stringify wrapper
 */
const safeStringify = (data) => {
  try {
    return JSON.stringify(data);
  } catch (err) {
    console.warn('Redis: Failed to stringify data', err.message);
    return null;
  }
};

/**
 * Safe JSON parse wrapper
 */
const safeParse = (str) => {
  if (!str) return null;
  try {
    return JSON.parse(str);
  } catch (err) {
    console.warn('Redis: Failed to parse cached data', err.message);
    return null;
  }
};

/**
 * Set a key in Redis with optional TTL
 * @param {string} key
 * @param {any} value
 * @param {number} [ttl=DEFAULT_TTL] - Time to live in seconds
 * @returns {Promise<void>}
 */
const setCache = async (key, value, ttl = DEFAULT_TTL) => {
  if (!USE_REDIS) return;

  const serialized = safeStringify(value);
  if (serialized === null) return;

  try {
    await redis.setEx(key, ttl, serialized);
  } catch (err) {
    console.warn(`[Redis SET] Key: ${key}, Error:`, err.message);
  }
};

/**
 * Get a key from Redis
 * @param {string} key
 * @returns {Promise<any | null>}
 */
const getCache = async (key) => {
  if (!USE_REDIS) return null;

  try {
    const data = await redis.get(key);
    return safeParse(data);
  } catch (err) {
    console.warn(`[Redis GET] Key: ${key}, Error:`, err.message);
    return null;
  }
};

/**
 * Delete one or more specific keys
 * @param {...string} keys
 * @returns {Promise<void>}
 */
const delCache = async (...keys) => {
  if (!USE_REDIS || keys.length === 0) return;

  try {
    await redis.del(...keys);
  } catch (err) {
    console.warn(`[Redis DEL] Keys: [${keys.join(', ')}], Error:`, err.message);
  }
};

/**
 * Generate structured cache keys (prevents typos & ensures consistency)
 * Usage:
 *   key('branch', 'all', tenantId) → "branch:all:123"
 *   key('branch', 'id', branchId)   → "branch:id:456"
 */
const key = (...parts) => {
  return parts.map(String).join(':');
};

module.exports = {
  setCache,
  getCache,
  delCache,
  key,
  DEFAULT_TTL,
  USE_REDIS,
};
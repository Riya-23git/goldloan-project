/**
 * ============================================================================
 * GOLD RATE SERVICE  —  server-authoritative rate per gram
 * ============================================================================
 *
 * THE PROBLEM THIS SOLVES  (weak-point #14)
 *
 *   The frontend read the gold rate from localStorage:
 *
 *     const [goldRate, setGoldRate] = useState(localStorage.getItem("gold_rate"))
 *
 *   ...and sent it up with the loan. localStorage is trivially editable from
 *   devtools. Setting `gold_rate` to 100000 inflated every ornament's appraised
 *   value tenfold, and since the loan ceiling is derived from appraised value,
 *   it inflated the amount the branch could lend against the same jewellery.
 *
 *   It was also just fragile: a stale rate cached in one clerk's browser priced
 *   loans differently from the clerk at the next desk.
 *
 * THE FIX
 *   The rate is resolved here, on the server, and the client's value is never
 *   used for pricing. Logics/LoanPricing.js takes its rate from this service.
 *
 *   The frontend still displays a rate — it just fetches it rather than
 *   remembering it, and the server re-derives its own regardless.
 *
 * ----------------------------------------------------------------------------
 * RESOLUTION ORDER
 * ----------------------------------------------------------------------------
 *   1. Redis cache                    (fast path, TTL below)
 *   2. Tenant override in the DB      (a branch may pin a conservative rate)
 *   3. Live metals API                (metalpriceapi.com, per GoldTodayPrice)
 *   4. Last known good rate in Redis  (survives an API outage)
 *   5. GOLD_RATE environment floor    (last resort, logged loudly)
 *
 *   Step 4 matters: the previous code had `if (gold_price.status === 400)
 *   gold_price = 2273` — assigning to a const, which throws — so an API
 *   failure took the whole endpoint down rather than degrading.
 */

const { redisClient } = require("../Config/redis");
const pool = require("../Config/DbConfig");
const logger = require("../utils/Logger");
const { goldTodayPrice } = require("../Logics/GoldTodayPrice");

const CACHE_KEY = "goldrate:live";
const LAST_GOOD_KEY = "goldrate:lastgood";
const CACHE_TTL = Number(process.env.GOLD_RATE_TTL) || 900; // 15 min
const LAST_GOOD_TTL = 60 * 60 * 24 * 7; // a week

/**
 * Sanity band. A per-gram 22K rate outside this range is a unit error
 * (someone returned a per-ounce or per-kilo figure) rather than a market move.
 */
// A 22K per-gram rate in INR. The old band (1,000–100,000) was wide enough to
// admit ₹2,829/g — about a third of the real figure — which silently appraised
// every ornament at a third of its worth and refused loans for breaching LTV
// limits they were nowhere near. Narrow enough to catch a unit error, wide
// enough to survive years of price movement.
const MIN_PLAUSIBLE_RATE = 3000;
const MAX_PLAUSIBLE_RATE = 50000;

const isPlausible = (r) =>
  Number.isFinite(r) && r >= MIN_PLAUSIBLE_RATE && r <= MAX_PLAUSIBLE_RATE;

// ---------------------------------------------------------------------------

const readCache = async (key) => {
  try {
    const v = await redisClient.get(key);
    if (!v) return null;
    const n = Number(typeof v === "string" ? v : v?.rate ?? v);
    return isPlausible(n) ? n : null;
  } catch (err) {
    logger.warn("GoldRate: cache read failed", { key, error: err.message });
    return null;
  }
};

const writeCache = async (key, rate, ttl) => {
  try {
    await redisClient.set(key, String(rate), "EX", ttl);
  } catch (err) {
    logger.warn("GoldRate: cache write failed", { key, error: err.message });
  }
};

/**
 * A tenant may pin its own rate — useful when a branch values conservatively
 * or the market feed is unavailable. Stored on tenant.interest_schemes as
 * { gold_rate_override: 9200 }, so no schema change is needed.
 */
const getTenantOverride = async (tenantId) => {
  if (!tenantId) return null;
  let conn;
  try {
    conn = await pool.getConnection();
    const rows = await conn.query(
      `SELECT interest_schemes FROM tenant WHERE tenant_id = ? LIMIT 1`,
      [tenantId],
    );
    const raw = rows?.[0]?.interest_schemes;
    if (!raw) return null;

    let parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
    if (typeof parsed === "string") parsed = JSON.parse(parsed);

    const override = Number(parsed?.gold_rate_override);
    return isPlausible(override) ? override : null;
  } catch (err) {
    logger.warn("GoldRate: tenant override lookup failed", {
      tenant_id: tenantId,
      error: err.message,
    });
    return null;
  } finally {
    if (conn) conn.release();
  }
};

// ---------------------------------------------------------------------------

/**
 * The authoritative rate per gram for pricing.
 *
 * @param {number|null} tenantId
 * @returns {Promise<{ rate, source, fetched_at }>}
 */
const getGoldRate = async (tenantId = null) => {
  // 1. Tenant override wins outright — it is a deliberate business decision.
  const override = await getTenantOverride(tenantId);
  if (override) {
    return { rate: override, basis_karat: 22, source: "tenant_override", fetched_at: new Date().toISOString() };
  }

  // 2. Warm cache
  const cached = await readCache(CACHE_KEY);
  if (cached) {
    return { rate: cached, basis_karat: 22, source: "cache", fetched_at: null };
  }

  // 3. Live feed
  //
  // ⚠️ KARAT BASIS. goldTodayPrice() returns a 24K (pure) per-gram rate,
  //    because XAU is a troy ounce of pure gold. InterestEngine.appraiseGold()
  //    expects a rate on the 22K basis the trade quotes
  //    (DEFAULT_RATE_BASIS_KARAT = 22).
  //
  //    Passing the 24K figure straight through over-valued every ornament by
  //    24/22 ≈ 9%. Converting here keeps the conversion in ONE place, next to
  //    the fetch, rather than leaving each caller to remember it.
  try {
    const live24k = Number(await goldTodayPrice());
    const live = Number(((live24k * 22) / 24).toFixed(2));

    if (isPlausible(live)) {
      await writeCache(CACHE_KEY, live, CACHE_TTL);
      await writeCache(LAST_GOOD_KEY, live, LAST_GOOD_TTL);
      logger.info("GoldRate: live rate fetched", {
        rate_24k: live24k, rate_22k: live, basis: "22K",
      });
      return {
        rate: live,
        rate_24k: live24k,
        basis_karat: 22,
        source: "live_api",
        fetched_at: new Date().toISOString(),
      };
    }
    logger.warn("GoldRate: converted rate implausible", { live24k, live });
  } catch (err) {
    logger.error("GoldRate: live API failed", { error: err.message });
  }

  // 4. Last known good — degrade, do not fail
  const lastGood = await readCache(LAST_GOOD_KEY);
  if (lastGood) {
    logger.warn("GoldRate: serving last known good rate", { rate: lastGood });
    return { rate: lastGood, basis_karat: 22, source: "last_known_good", fetched_at: null };
  }

  // 5. Configured floor
  const envRate = Number(process.env.GOLD_RATE);
  if (isPlausible(envRate)) {
    logger.error(
      "GoldRate: falling back to GOLD_RATE env value — the price feed is down " +
        "and there is no cached rate. Loans priced now may be inaccurate.",
      { rate: envRate },
    );
    return { rate: envRate, basis_karat: 22, source: "env_fallback", fetched_at: null };
  }

  // Nothing usable. Refuse rather than price gold at zero.
  const err = new Error(
    "Gold rate unavailable — cannot price a loan. Check the price feed or set a tenant override.",
  );
  err.statusCode = 503;
  throw err;
};

/** Force a refresh (admin action / scheduled warm-up). */
const refreshGoldRate = async () => {
  try {
    await redisClient.del(CACHE_KEY);
  } catch {
    /* cache clear is best effort */
  }
  return getGoldRate(null);
};

module.exports = {
  getGoldRate,
  refreshGoldRate,
  isPlausible,
  MIN_PLAUSIBLE_RATE,
  MAX_PLAUSIBLE_RATE,
};

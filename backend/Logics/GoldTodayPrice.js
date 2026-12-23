/**
 * ============================================================================
 * GOLD TODAY PRICE — live 24K rate from the metals API
 * ============================================================================
 *
 * ⚠️  THIS RETURNS A 24K (PURE) PER-GRAM RATE.
 *
 *     XAU is a troy ounce of pure gold, so dividing by 31.1035 gives 24K per
 *     gram — NOT the 22K rate the trade quotes and NOT what
 *     InterestEngine.appraiseGold() expects by default
 *     (DEFAULT_RATE_BASIS_KARAT = 22).
 *
 *     Feeding a 24K rate into a 22K basis over-values every ornament by
 *     24/22 ≈ 9%. Service/GoldRateService.js now converts explicitly. Do not
 *     "fix" that by changing the basis — the trade quotes 22K, and the loan
 *     documents a customer signs quote 22K.
 *
 * ── WHY YOU PROBABLY SHOULD NOT RELY ON THIS AT ALL ───────────────────────
 *
 *   A gold loan branch sets its rate each morning from the local market, and
 *   that rate is what appears on the customer's paperwork. It is a business
 *   decision, not a commodity feed: branches deliberately quote below spot to
 *   leave margin, and a rate that moves during the day makes two loans written
 *   an hour apart inconsistent.
 *
 *   Set a fixed rate per tenant instead — GoldRateService reads
 *   `gold_rate_override` from tenant.interest_schemes and prefers it over
 *   everything else:
 *
 *     UPDATE tenant
 *        SET interest_schemes = JSON_SET(interest_schemes, '$.gold_rate_override', 9200)
 *      WHERE tenant_id = 1;
 *
 *   Use this API as a sanity check on that number, not as the source of truth.
 */

const { default: axios } = require("axios");
const { AppError } = require("./AppError");

/**
 * Grams in a troy ounce. XAU is quoted per troy ounce.
 */
const GRAMS_PER_TROY_OUNCE = 31.1035;

/**
 * Sanity band for a 24K per-gram rate in INR.
 *
 * The previous version returned whatever the API produced, with no check. A
 * malformed or inverted response gave ~₹2,829/g — roughly a third of the real
 * figure — and every ornament was appraised at a third of its worth, so loans
 * were refused for breaching LTV limits they were nowhere near.
 *
 * A wrong rate is worse than no rate: no rate fails loudly, a wrong rate
 * quietly misprices every loan written that day.
 */
const MIN_24K_PER_GRAM = 3000;
const MAX_24K_PER_GRAM = 60000;

/**
 * @returns {Promise<number>} 24K rate per gram in INR
 */
const goldTodayPrice = async () => {
  let response;
  try {
    response = await axios.get(
      "https://api.metalpriceapi.com/v1/latest",
      {
        params: {
          api_key: process.env.GOLD_APIKEY,
          base: process.env.CURRENCY || "INR",
          currencies: process.env.MATERIAL || "XAU",
        },
        timeout: 8000,
      },
    );
  } catch (err) {
    throw new AppError(`Gold price API unreachable: ${err.message}`, 502);
  }

  const data = response?.data;
  if (!data || data.success === false) {
    throw new AppError(data?.error?.message || "Gold price API returned an error", 502);
  }

  const rates = data.rates || {};

  // The API may return either INR-per-ounce (INRXAU) or ounces-per-INR (XAU)
  // depending on the plan and the base currency. Reading only one of them is
  // how the inverted value got through.
  let perOunce = null;

  if (Number.isFinite(Number(rates.INRXAU)) && Number(rates.INRXAU) > 0) {
    perOunce = Number(rates.INRXAU);
  } else if (Number.isFinite(Number(rates.XAU)) && Number(rates.XAU) > 0) {
    // XAU here is ounces per 1 INR — invert it.
    perOunce = 1 / Number(rates.XAU);
  }

  if (perOunce === null) {
    throw new AppError(
      `Gold price API returned no usable rate. Keys: ${Object.keys(rates).join(", ") || "none"}`,
      502,
    );
  }

  const perGram24k = perOunce / GRAMS_PER_TROY_OUNCE;

  if (perGram24k < MIN_24K_PER_GRAM || perGram24k > MAX_24K_PER_GRAM) {
    throw new AppError(
      `Gold price API returned an implausible rate: ₹${perGram24k.toFixed(2)}/g for 24K. ` +
        `Expected between ₹${MIN_24K_PER_GRAM} and ₹${MAX_24K_PER_GRAM}. ` +
        `Refusing it rather than mispricing loans — set a tenant gold_rate_override instead.`,
      502,
    );
  }

  return Number(perGram24k.toFixed(2));
};

module.exports = {
  goldTodayPrice,
  GRAMS_PER_TROY_OUNCE,
  MIN_24K_PER_GRAM,
  MAX_24K_PER_GRAM,
};

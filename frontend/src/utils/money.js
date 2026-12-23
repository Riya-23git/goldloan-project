/**
 * Money formatting (#66).
 *
 * Several screens formatted rupees as `₹${v.toFixed(0)}` — whole rupees, paise
 * discarded. On a collection sheet a cashier then reads a figure that is NOT
 * the payoff amount. Money that a user acts on must show paise.
 *
 * Use formatMoney for anything transactable (dues, balances, payoffs, EMIs).
 * Axis labels / summary chips that are explicitly approximate can round, but
 * never a figure someone collects or pays against.
 */

/** Exact rupees-and-paise with grouping: 12345.6 → "₹12,345.60". */
export function formatMoney(value, { symbol = "₹" } = {}) {
  const n = Number(value);
  if (!Number.isFinite(n)) return `${symbol}0.00`;
  return (
    symbol +
    n.toLocaleString("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
  );
}

/** Numeric string with exactly 2 decimals, no symbol — for form payloads. */
export function toAmount(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n.toFixed(2) : "0.00";
}

/**
 * ============================================================================
 * PRICING ADVISORIES
 * ============================================================================
 *
 * Renders the findings the server returns alongside a loan quote — the ones
 * that do NOT block the loan but the operator (and, for the effective rate, the
 * borrower) is entitled to see. Feed it the reshaped quote from
 * POST /v1/loan/quote.
 *
 * WHAT IT SHOWS
 *   1. #19 — the true reducing-balance effective APR of a flat-rate EMI. A
 *      "flat 24%" one-year EMI actually costs ~43% a year because principal is
 *      repaid monthly while interest is charged on the full original amount.
 *      RBI's Fair Practices Code requires this to be disclosed; showing only
 *      the flat rate understates the cost.
 *   2. Advisory findings the server attached — a clamped interest rate (#24), a
 *      gold item with no captured purity (#21), an amount capped by LTV, etc.
 *
 * WHY IT LIVES HERE, NOT IN THE FORM
 *   The numbers come from Logics/LoanPricing.js, computed server-side, and
 *   arrive in `quote.advisories` and the `effective_apr` / `flat_rate` fields.
 *   The client must not recompute any of them — that divergence is the whole
 *   class of bug the quote endpoint was built to end.
 */

import React from "react";
import "../../Styles/PricingAdvisories.css";

const pct = (v) =>
  v === null || v === undefined || Number.isNaN(Number(v))
    ? null
    : `${Number(v).toFixed(2)}%`;

export default function PricingAdvisories({ quote }) {
  if (!quote) return null;

  const advisories = Array.isArray(quote.advisories) ? quote.advisories : [];

  // Only show the effective-rate row when it is a flat-rate EMI AND the
  // effective figure is materially higher than the flat one — otherwise it is
  // just noise (a bullet loan has effective == flat).
  const showEffective =
    quote.isFlatRateEmi &&
    quote.effectiveApr != null &&
    quote.flatRate != null &&
    Number(quote.effectiveApr) - Number(quote.flatRate) > 0.5;

  if (!showEffective && advisories.length === 0) return null;

  return (
    <section className="pa" aria-labelledby="pa-heading">
      <h3 id="pa-heading" className="pa-heading">
        Before you proceed
      </h3>

      {showEffective && (
        <div className="pa-effective" role="note">
          <div className="pa-effective-rates">
            <span className="pa-flat">
              Flat <strong>{pct(quote.flatRate)}</strong> p.a.
            </span>
            <span className="pa-arrow" aria-hidden="true">
              →
            </span>
            <span className="pa-eff">
              Effective <strong>{pct(quote.effectiveApr)}</strong> p.a.
            </span>
          </div>
          <p className="pa-effective-note">
            This is a flat-rate EMI: interest is charged on the full original
            amount for the whole term while you repay principal monthly, so the
            effective annual rate is higher than the quoted flat rate. The
            borrower must be told the effective rate.
          </p>
        </div>
      )}

      {advisories.length > 0 && (
        <ul className="pa-list">
          {advisories.map((a, i) => (
            <li className="pa-item" key={`${a.field}-${i}`}>
              <span className="pa-badge" aria-hidden="true">
                !
              </span>
              <div className="pa-item-body">
                {a.field && <span className="pa-field">{a.field}</span>}
                <span className="pa-message">{a.message}</span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

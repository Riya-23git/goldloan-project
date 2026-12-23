/**
 * ============================================================================
 * ASSAY STRIP
 * ============================================================================
 *
 * The signature element of this interface, and the one component that could
 * only belong to a gold lender.
 *
 * WHAT IT SHOWS
 *   Every figure the loan rests on, in the order a clerk verifies them at the
 *   counter: gross weight → deductions → net → purity → rate → appraised
 *   value. Then the advance against that value, as a bar.
 *
 * WHY THE BAR MATTERS
 *   Loan-to-value decides whether a loan is legal under the RBI tiered bands
 *   (≤₹2.5L → 85%, ≤₹5L → 80%, >₹5L → 75%). Logics/InterestEngine.js computes
 *   this — `applied_ltv`, `capped_by`, `max_loan_amount` — and the previous
 *   interface displayed none of it. A loan sitting on the regulatory ceiling
 *   was indistinguishable from one at half the limit.
 *
 *   Here the fill is the advance, the notch is the ceiling, and headroom is
 *   legible without reading a digit.
 *
 * DATA SOURCE
 *   Feed this the response from POST /v1/loan/quote. Do not compute any of it
 *   client-side: that divergence is weak-point #10, and the quote endpoint
 *   exists precisely so the screen and the database run the same function.
 */

import React from "react";
import { Weight, Money } from "./index";
import "../../Styles/assay-strip.css";

/**
 * @param {Object}  props
 * @param {number}  props.grossWeight
 * @param {number}  props.stoneWeight   stone + slack, combined for display
 * @param {number}  props.netWeight
 * @param {number}  props.purityKarat
 * @param {number}  props.ratePerGram
 * @param {number}  props.appraisedValue
 * @param {number}  props.loanAmount     amount advanced
 * @param {number}  props.appliedLtv     percent, from the quote
 * @param {string}  [props.cappedBy]     which limit bound the amount
 * @param {number}  [props.maxLoanAmount]
 * @param {boolean} [props.compact]      omit the bar; for list rows
 */
export default function AssayStrip({
  grossWeight = 0,
  stoneWeight = 0,
  netWeight = 0,
  purityKarat = 0,
  ratePerGram = 0,
  appraisedValue = 0,
  loanAmount = 0,
  appliedLtv = 0,
  cappedBy,
  maxLoanAmount,
  compact = false,
}) {
  const advancePct = appraisedValue > 0 ? (loanAmount / appraisedValue) * 100 : 0;
  const headroom = Math.max(0, (maxLoanAmount ?? 0) - loanAmount);

  // Bar fill is clamped for rendering, but the true figure is still announced,
  // so an over-limit loan cannot be hidden by a full-looking bar.
  const fillPct = Math.min(100, Math.max(0, advancePct));
  const overLimit = appliedLtv > 0 && advancePct > appliedLtv + 0.01;

  return (
    <section className="assay" aria-labelledby="assay-heading">
      <h2 id="assay-heading" className="sr-only">
        Pledged gold and advance against value
      </h2>

      <dl className="assay-row">
        <div className="assay-cell">
          <dt>Gross</dt>
          <dd><Weight value={grossWeight} /></dd>
        </div>
        <div className="assay-cell">
          <dt>Stone &amp; slack</dt>
          <dd><Weight value={stoneWeight} /></dd>
        </div>
        <div className="assay-cell">
          <dt>Net</dt>
          <dd><Weight value={netWeight} /></dd>
        </div>
        <div className="assay-cell">
          <dt>Purity</dt>
          <dd><span className="num">{purityKarat}<span className="ui-unit">K</span></span></dd>
        </div>
        <div className="assay-cell">
          <dt>Rate</dt>
          <dd><span className="num">{Number(ratePerGram).toLocaleString("en-IN")}<span className="ui-unit">/g</span></span></dd>
        </div>
        <div className="assay-cell is-assay">
          <dt>Appraised</dt>
          <dd><Money value={appraisedValue} tone="assay" /></dd>
        </div>
      </dl>

      {!compact && appraisedValue > 0 && (
        <div className="assay-ltv">
          <div
            className="assay-track"
            role="meter"
            aria-valuenow={Number(advancePct.toFixed(1))}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={`Advance is ${advancePct.toFixed(1)} percent of appraised value`}
          >
            <div
              className={`assay-fill ${overLimit ? "is-over" : ""}`}
              style={{ width: `${fillPct}%` }}
            >
              <span>
                {advancePct.toFixed(1)}% advanced · <Money value={loanAmount} symbol size="sm" />
              </span>
            </div>

            {appliedLtv > 0 && (
              <div
                className="assay-ceiling"
                style={{ left: `${Math.min(100, appliedLtv)}%` }}
                data-label={`RBI ${appliedLtv}%`}
              />
            )}
          </div>

          <div className="assay-legend">
            <span>Advance against appraised value</span>
            <span>
              {overLimit ? (
                <strong className="is-over-text">Exceeds the {appliedLtv}% ceiling</strong>
              ) : headroom > 0 ? (
                <>Headroom <Money value={headroom} size="sm" /></>
              ) : (
                <>At the regulatory ceiling</>
              )}
              {cappedBy && <span className="assay-capped"> · limited by {cappedBy}</span>}
            </span>
          </div>
        </div>
      )}
    </section>
  );
}

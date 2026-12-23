/**
 * ============================================================================
 * CalculateEmi  —  interest helper DEPRECATED
 * ============================================================================
 *
 * WEAK-POINT #10: four disagreeing interest formulas.
 *
 * This file held one of them:
 *
 *     function calculateInterest(p, r, months) {
 *       const timeInYears = months / 12;
 *       return (p * r * timeInYears) / 100;
 *     }
 *
 * A month-based simple-interest calculation, which disagreed with:
 *   - Logics/InterestEngine.js     (compound monthly, slab-aware)
 *   - Service/LoanService.addLoan  (simple, n/365 for day-period loans)
 *   - Pages/GoldLoanForm.jsx       (EMI monthly, BP/BPM daily /365)
 *
 * All loan money now goes through Logics/LoanPricing.js, which is the single
 * implementation. calculateInterest() below delegates to it so that any
 * remaining caller gets the correct answer rather than the old one.
 *
 * TO REMOVE THIS FILE: check nothing imports calculateInterest, then delete.
 * parseGoldImages() is unrelated and still in use — it has moved down below.
 */

const LoanPricing = require("../Logics/LoanPricing");

/**
 * @deprecated Use LoanPricing.computeInterest().
 *
 * Kept signature-compatible: (principal, annualRate, months). Now computed on
 * the canonical daily basis, so it agrees with the rest of the system. Results
 * differ slightly from the old month-based version — that difference IS the
 * bug being fixed.
 */
function calculateInterest(p, r, months) {
  const { total_interest } = LoanPricing.computeInterest({
    principal: p,
    annualRate: r,
    days: LoanPricing.tenureToDays(months, "M"),
    paymentType: "BP",
  });
  return total_interest;
}

/**
 * Parse the gold_image column into an array.
 *
 * Stored as a JSON string, a bare string, or NULL depending on which code path
 * wrote the row. Unrelated to the interest deprecation above — still used.
 */
const parseGoldImages = (goldItems) => {
  return goldItems.map((item) => ({
    ...item,
    gold_image: (() => {
      if (!item.gold_image) return [];
      try {
        const img = JSON.parse(item.gold_image);
        return Array.isArray(img) ? img : [img];
      } catch {
        return [];
      }
    })(),
  }));
};

module.exports = { calculateInterest, parseGoldImages };

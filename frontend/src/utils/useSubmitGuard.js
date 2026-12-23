/**
 * ============================================================================
 * useSubmitGuard  —  one-click-means-one-request
 * ============================================================================
 *
 * THE PROBLEM THIS SOLVES  (weak-point #31)
 *
 *   Only GoldLoanForm had double-submit protection. LoanPayments — where a
 *   double-click creates a duplicate RECEIPT against real money — had none,
 *   and neither do LoanRenewal or LoanApproval.
 *
 *   A cashier double-clicking "Pay Amount" (which people do routinely when a
 *   page feels slow) fired two POSTs. The result: two receipts for one
 *   payment, the loan balance reduced twice, and the branch's cash drawer no
 *   longer reconciling against the receipt book. Someone then has to unpick it
 *   by hand.
 *
 *   The backend now has defences too — atomic receipt numbering plus the
 *   uk_branch_receipt unique index (weak-point #11) — but those turn a
 *   duplicate into an ERROR, not into nothing happening. The cashier still
 *   sees a failure while holding the customer's cash. Stopping the second
 *   request is the better fix, and the two work together.
 *
 * ----------------------------------------------------------------------------
 * WHY A REF AND NOT JUST STATE
 * ----------------------------------------------------------------------------
 *   This is the subtle part, and it's why the naive version doesn't work:
 *
 *     const [busy, setBusy] = useState(false);
 *     const submit = async () => {
 *       if (busy) return;        // ❌ still lets both through
 *       setBusy(true);
 *       ...
 *     };
 *
 *   setState is asynchronous. Two clicks 50ms apart both run before React
 *   re-renders, so BOTH read `busy === false` and both proceed. Disabling the
 *   button in JSX has the same flaw — the re-render that disables it hasn't
 *   happened yet when the second click lands.
 *
 *   A ref updates synchronously, so the second call sees the guard already
 *   set. The state exists purely to drive the button's appearance.
 *
 * ----------------------------------------------------------------------------
 * USAGE
 * ----------------------------------------------------------------------------
 *
 *   const { guard, isSubmitting } = useSubmitGuard();
 *
 *   const handleSubmit = guard(async (e) => {
 *     e.preventDefault();
 *     if (!isValid()) return;            // early returns release automatically
 *     await Api.post("/payment/addPayment", payload);
 *   });
 *
 *   <button type="submit" disabled={isSubmitting}>
 *     {isSubmitting ? "Recording…" : "Pay Amount"}
 *   </button>
 *
 *   The wrapper releases the guard in a `finally`, so a failed request does
 *   not leave the button locked for the rest of the session — which is the
 *   other way this gets implemented badly.
 */

import { useCallback, useRef, useState } from "react";

/**
 * @param {Object} [opts]
 * @param {number} [opts.cooldownMs=0]
 *   Extra delay after completion before another submit is accepted. Useful on
 *   screens where the success path navigates away — it stops a click landing
 *   in the gap between the request finishing and the route changing.
 */
export const useSubmitGuard = (opts = {}) => {
  const { cooldownMs = 0 } = opts;

  const busyRef = useRef(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const release = useCallback(() => {
    if (cooldownMs > 0) {
      setTimeout(() => {
        busyRef.current = false;
        setIsSubmitting(false);
      }, cooldownMs);
    } else {
      busyRef.current = false;
      setIsSubmitting(false);
    }
  }, [cooldownMs]);

  /**
   * Wrap a submit handler. The returned function is a no-op while one is
   * already in flight.
   */
  const guard = useCallback(
    (handler) =>
      async (...args) => {
        if (busyRef.current) {
          // Not an error — the user clicked twice. Log it, ignore it.
          console.warn("[submitGuard] duplicate submit blocked");
          return undefined;
        }

        busyRef.current = true;
        setIsSubmitting(true);

        try {
          return await handler(...args);
        } finally {
          // Always release: a failed request must not lock the button.
          release();
        }
      },
    [release],
  );

  return {
    guard,
    isSubmitting,
    /** Escape hatch for handlers that can't be wrapped. Pair with release(). */
    isBusy: () => busyRef.current,
    release,
  };
};

export default useSubmitGuard;

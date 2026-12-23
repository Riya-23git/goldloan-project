/**
 * ============================================================================
 * TOAST  —  notifications without window globals
 * ============================================================================
 *
 * THE PROBLEM THIS SOLVES  (weak-point #27)
 *
 *   Notifications were dispatched through globals assigned inside a component
 *   render:
 *
 *     // ToastMessage.jsx, inside ToastContainer()
 *     window.SuccessMSG = () => addToast("", "success");
 *     window.WarningMSG = (msg) => addToast(msg, "warning");
 *     window.FailedMSG  = (msg) => addToast(msg, "error");
 *
 *   ...and called as bare `window.FailedMSG("...")` in 277 places.
 *
 *   Four concrete problems with that:
 *
 *   1. NO IMPORT, SO NO SAFETY NET. Rename the global and 277 call sites fail
 *      silently at runtime — `window.FaildMSG is not a function` on whichever
 *      error path nobody tested. A bundler, linter and IDE can all see a
 *      broken import; none of them can see a broken window property.
 *
 *   2. ASSIGNED DURING RENDER. React may render a component more than once
 *      before commit, and in StrictMode does so deliberately. Writing to
 *      window as a side effect of render is exactly the pattern React 18's
 *      concurrent features are allowed to break.
 *
 *   3. UNDEFINED BEFORE FIRST RENDER. Anything firing a toast during app
 *      bootstrap — an interceptor, a context initialiser — hits `undefined`.
 *      The api.jsx 401 handler is on precisely that path.
 *
 *   4. UNTESTABLE. There is no way to assert "this shows an error" without a
 *      full DOM and a mounted ToastContainer.
 *
 *   Meanwhile `react-hot-toast` AND `react-toastify` were both in
 *   package.json, installed, shipped in the bundle, and used by nothing.
 *
 * ----------------------------------------------------------------------------
 * THE FIX
 * ----------------------------------------------------------------------------
 *   A tiny module with a subscriber queue. ToastContainer subscribes; callers
 *   import and call. No globals, no render side effects, and messages fired
 *   before mount are buffered rather than lost.
 *
 *   The visual component is unchanged — same Lottie tick, same styling.
 *
 * ----------------------------------------------------------------------------
 * USAGE
 * ----------------------------------------------------------------------------
 *   import { toast } from "../utils/toast";
 *
 *   toast.success();                       // the animated tick, no text
 *   toast.success("Loan approved");        // tick + message
 *   toast.warning("Check the amount");
 *   toast.error("Could not save the loan");
 *
 *   // From an API catch block:
 *   toast.fromError(err, "Could not save the loan");
 *
 * MIGRATION
 *   window.SuccessMSG / WarningMSG / FailedMSG still work — see the shims at
 *   the bottom of this file. They log a deprecation warning in development so
 *   stragglers are easy to find. Remove them once nothing calls them.
 */

/** Buffer for messages fired before ToastContainer mounts. */
const pending = [];

/** Active subscribers. Normally exactly one (ToastContainer). */
const subscribers = new Set();

/**
 * Deliver a toast to whoever is listening, or buffer it.
 * @param {string} message
 * @param {"success"|"warning"|"error"|"info"} type
 */
const emit = (message, type) => {
  const payload = { message: message ?? "", type };

  if (subscribers.size === 0) {
    // Nothing mounted yet. Keep it — the alternative is losing errors that
    // happen during bootstrap, which is when you most want to see them.
    // Capped so a boot loop cannot grow this without bound.
    if (pending.length < 20) pending.push(payload);
    return;
  }

  subscribers.forEach((fn) => {
    try {
      fn(payload);
    } catch (err) {
      // A broken subscriber must not take down the caller.
      console.error("[toast] subscriber threw:", err);
    }
  });
};

/**
 * Register a listener. Called by ToastContainer on mount.
 * @returns {Function} unsubscribe
 */
export const subscribe = (fn) => {
  subscribers.add(fn);

  // Flush anything buffered before mount.
  if (pending.length) {
    const queued = pending.splice(0, pending.length);
    queued.forEach((p) => {
      try {
        fn(p);
      } catch (err) {
        console.error("[toast] subscriber threw during flush:", err);
      }
    });
  }

  return () => subscribers.delete(fn);
};

/**
 * Pull a human-readable message out of an axios error.
 *
 * Most catch blocks in this codebase did some variant of
 * `err?.response?.data?.message || err.message` inline, with slightly
 * different fallbacks each time. This centralises it.
 */
const messageFromError = (err, fallback = "Something went wrong") => {
  if (!err) return fallback;

  const data = err.response?.data;

  // Server-side pricing rejections return a violations array (weak-point #8).
  // Showing the first violation is far more useful than a generic message.
  if (Array.isArray(data?.violations) && data.violations.length > 0) {
    return data.violations[0].message || data.message || fallback;
  }

  if (typeof data?.message === "string" && data.message.trim()) {
    return data.message;
  }
  if (typeof data === "string" && data.trim()) return data;

  if (err.code === "ERR_NETWORK") {
    return "Cannot reach the server. Check your connection.";
  }
  if (err.code === "ECONNABORTED") {
    return "The request timed out. Please try again.";
  }

  return err.message || fallback;
};

export const toast = {
  /** Animated tick. Message optional — the original showed no text. */
  success: (message = "") => emit(message, "success"),

  warning: (message) => emit(message, "warning"),

  error: (message) => emit(message, "error"),

  info: (message) => emit(message, "info"),

  /**
   * Show an error from a caught exception.
   * @param {Error} err
   * @param {string} [fallback]
   */
  fromError: (err, fallback) => emit(messageFromError(err, fallback), "error"),
};

export { messageFromError };

// ---------------------------------------------------------------------------
// Backward-compatibility shims
// ---------------------------------------------------------------------------

/**
 * Keeps any un-migrated `window.FailedMSG(...)` call working.
 *
 * Registered once at module load rather than during render, so it exists from
 * the moment the bundle evaluates — which already fixes problems 2 and 3 above
 * even for call sites that have not been converted.
 *
 * DELETE THIS BLOCK once `grep -rn "window.FailedMSG\|window.SuccessMSG\|
 * window.WarningMSG" src` comes back empty.
 */
if (typeof window !== "undefined") {
  const deprecate = (name, fn) =>
    (...args) => {
      if (import.meta.env?.DEV) {
        console.warn(
          `[toast] window.${name}() is deprecated. ` +
            `Use: import { toast } from "utils/toast"`,
        );
      }
      return fn(...args);
    };

  window.SuccessMSG = deprecate("SuccessMSG", toast.success);
  window.WarningMSG = deprecate("WarningMSG", toast.warning);
  window.FailedMSG = deprecate("FailedMSG", toast.error);
}

export default toast;

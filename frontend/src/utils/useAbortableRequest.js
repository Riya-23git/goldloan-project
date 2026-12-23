/**
 * ============================================================================
 * useAbortableRequest  (review item #47)
 * ============================================================================
 *
 * Components fired API calls in useEffect with no way to cancel them, so a fast
 * navigation left in-flight requests that resolved after unmount and called
 * setState on a dead component (the "Can't perform a React state update on an
 * unmounted component" warning, and wasted work / flicker).
 *
 * This hook hands you an AbortController-backed helper. Any request you make
 * through the returned `signal` (or `run`) is aborted automatically when the
 * component unmounts or when you start a newer request.
 *
 * Usage (imperative):
 *   const { signal, run } = useAbortableRequest();
 *   useEffect(() => {
 *     run(async (signal) => {
 *       const res = await Api.get("/customer/list", { signal });
 *       setRows(res.data);
 *     });
 *   }, [run]);
 *
 * axios rejects an aborted request with err.code === "ERR_CANCELED" /
 * err.name === "CanceledError"; `run` swallows those so you don't have to.
 */

import { useEffect, useRef, useCallback } from "react";

export default function useAbortableRequest() {
  const controllerRef = useRef(null);

  // Abort any outstanding request and start a fresh controller.
  const reset = useCallback(() => {
    if (controllerRef.current) controllerRef.current.abort();
    controllerRef.current = new AbortController();
    return controllerRef.current.signal;
  }, []);

  const run = useCallback(
    async (fn) => {
      const signal = reset();
      try {
        return await fn(signal);
      } catch (err) {
        // Swallow abort errors — they are expected on unmount / re-fetch.
        if (
          err?.name === "CanceledError" ||
          err?.code === "ERR_CANCELED" ||
          err?.name === "AbortError"
        ) {
          return undefined;
        }
        throw err;
      }
    },
    [reset],
  );

  // Abort whatever is in flight when the component unmounts.
  useEffect(() => {
    return () => {
      if (controllerRef.current) controllerRef.current.abort();
    };
  }, []);

  return {
    run,
    reset,
    get signal() {
      return controllerRef.current?.signal;
    },
  };
}

/** True if an error is an aborted-request error (safe to ignore). */
export function isAbortError(err) {
  return (
    err?.name === "CanceledError" ||
    err?.code === "ERR_CANCELED" ||
    err?.name === "AbortError"
  );
}

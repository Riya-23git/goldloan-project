/**
 * ============================================================================
 * useBreakpoint  —  responsive state without window.innerWidth everywhere
 * ============================================================================
 *
 * THE PROBLEM THIS SOLVES  (weak-point #29)
 *
 *   Layout decisions were made in JavaScript, in 35 places, by reading
 *   window.innerWidth against a magic number:
 *
 *     setMenuVisible(window.innerWidth >= 1300);
 *     if (menuVisible && window.innerWidth < 1300) { ... }
 *     if (window.innerWidth > 1300) setMenuVisible(true);
 *
 *   Three problems with that:
 *
 *   1. THE BREAKPOINT IS COPIED, NOT SHARED. 1300 appears as a literal in a
 *      dozen files. Note the inconsistency above — some use `>= 1300`, others
 *      `> 1300`, so at exactly 1300px different screens disagree about
 *      whether the menu should be open.
 *
 *   2. IT READS LAYOUT DURING RENDER. window.innerWidth forces the browser to
 *      flush pending layout work. Doing it inside a render or an effect that
 *      runs on every resize event is a guaranteed jank source.
 *
 *   3. IT DOESN'T MATCH THE CSS. The stylesheets have their own @media
 *      breakpoints, so the JS and the CSS can disagree about what "mobile"
 *      means — which is exactly the class of bug where the sidebar is open but
 *      the content area has already gone full width.
 *
 * ----------------------------------------------------------------------------
 * THE FIX
 * ----------------------------------------------------------------------------
 *   matchMedia instead of innerWidth. It does not force layout, it fires only
 *   when the breakpoint is actually crossed rather than on every resize pixel,
 *   and it uses the same media query syntax as the CSS — so the two can be
 *   kept in step.
 *
 * ----------------------------------------------------------------------------
 * USAGE
 * ----------------------------------------------------------------------------
 *   import { useBreakpoint, BREAKPOINTS } from "../utils/useBreakpoint";
 *
 *   // Before
 *   const [menuVisible, setMenuVisible] = useState(window.innerWidth >= 1300);
 *   useEffect(() => {
 *     const onResize = () => setMenuVisible(window.innerWidth >= 1300);
 *     window.addEventListener("resize", onResize);
 *     return () => window.removeEventListener("resize", onResize);
 *   }, []);
 *
 *   // After
 *   const isWide = useBreakpoint("desktop");
 *   const [menuVisible, setMenuVisible] = useState(isWide);
 *
 *   Or when you only need the value, never to override it:
 *     const isWide = useBreakpoint("desktop");
 *     ...
 *     {isWide && <Sidebar />}
 */

import { useState, useEffect } from "react";

/**
 * Named breakpoints. Keep these in step with the @media queries in
 * src/Styles/ — that is the whole point of naming them.
 *
 * `desktop` is 1300px because that is the number the existing code used. It
 * is an unusual choice (most systems break at 1280), but changing it here
 * would silently reflow every screen, so it is preserved. Change it
 * deliberately, in its own commit, with the CSS.
 */
export const BREAKPOINTS = {
  mobile: "(max-width: 767px)",
  tablet: "(min-width: 768px) and (max-width: 1299px)",
  desktop: "(min-width: 1300px)",

  /** Convenience: anything narrower than the desktop sidebar threshold. */
  compact: "(max-width: 1299px)",

  /** Respect the OS "reduce motion" setting — see item #30. */
  reducedMotion: "(prefers-reduced-motion: reduce)",
};

/**
 * @param {string} query  a key of BREAKPOINTS, or a raw media query string
 * @returns {boolean}
 */
export const useBreakpoint = (query) => {
  const mediaQuery = BREAKPOINTS[query] || query;

  const [matches, setMatches] = useState(() => {
    // SSR / test environments have no matchMedia.
    if (typeof window === "undefined" || !window.matchMedia) return false;
    return window.matchMedia(mediaQuery).matches;
  });

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return undefined;

    const mql = window.matchMedia(mediaQuery);
    const onChange = (e) => setMatches(e.matches);

    // Re-sync in case the viewport changed between render and effect.
    setMatches(mql.matches);

    // addListener is the deprecated form; still needed for older Safari.
    if (mql.addEventListener) {
      mql.addEventListener("change", onChange);
      return () => mql.removeEventListener("change", onChange);
    }
    mql.addListener(onChange);
    return () => mql.removeListener(onChange);
  }, [mediaQuery]);

  return matches;
};

/** Convenience wrappers. */
export const useIsMobile = () => useBreakpoint("mobile");
export const useIsDesktop = () => useBreakpoint("desktop");
export const useIsCompact = () => useBreakpoint("compact");
export const usePrefersReducedMotion = () => useBreakpoint("reducedMotion");

export default useBreakpoint;

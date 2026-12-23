/**
 * ============================================================================
 * ACCESSIBILITY HELPERS
 * ============================================================================
 *
 * THE PROBLEM THIS SOLVES  (weak-point #30)
 *
 *   35 aria-* attributes across a 36,000-line frontend, and specifically:
 *
 *   1. CLICKABLE DIVS. `<div onClick={...}>` is invisible to a keyboard. You
 *      cannot Tab to it, Enter does nothing, and a screen reader announces it
 *      as "group" rather than "button". Several of these are primary actions
 *      — closing an image preview, toggling a customer selector.
 *
 *   2. MODALS DON'T TRAP FOCUS. Open a dialog and Tab keeps walking through
 *      the page behind it. A keyboard user ends up typing into a form they
 *      cannot see. Escape doesn't close them either.
 *
 *   3. IMAGES WITHOUT ALT. 42 of them. A decorative image needs alt="" so
 *      screen readers skip it; a meaningful one needs a description. Omitting
 *      the attribute entirely makes the reader announce the filename, which
 *      is the worst of both.
 *
 *   This is not only a compliance matter. A gold loan branch is a
 *   keyboard-heavy environment — clerks entering receipts all day work far
 *   faster on Tab and Enter than on a mouse, and they cannot when the controls
 *   are divs.
 *
 * ----------------------------------------------------------------------------
 * USAGE
 * ----------------------------------------------------------------------------
 *
 *   import { clickable, useFocusTrap, useEscapeKey } from "../utils/a11y";
 *
 *   // 1. Make a div behave like a button for keyboard users
 *   <div {...clickable(closePreview, "Close image preview")}>×</div>
 *
 *   // 2. Trap focus inside a modal while it is open
 *   const dialogRef = useFocusTrap(isOpen);
 *   <div ref={dialogRef} role="dialog" aria-modal="true" aria-label="Add gold">
 *
 *   // 3. Close on Escape
 *   useEscapeKey(isOpen, onClose);
 *
 * A real <button> is always better than clickable(). Use it where the styling
 * allows — `border: none; background: none; padding: 0` gets you a bare button
 * that looks like a div but works properly.
 */

import { useEffect, useRef } from "react";

// ---------------------------------------------------------------------------
// 1. Clickable non-interactive elements
// ---------------------------------------------------------------------------

/**
 * Spread onto a div/span to give it button semantics.
 *
 * Adds: role, tabIndex, keyboard activation on Enter and Space, and an
 * accessible name.
 *
 * @param {Function} onActivate
 * @param {string} label        announced by screen readers — required in
 *                              practice, since the element often contains only
 *                              an icon
 * @param {Object} [opts]
 * @param {boolean} [opts.disabled]
 * @param {string} [opts.role]  override, e.g. "tab" or "menuitem"
 */
export const clickable = (onActivate, label, opts = {}) => {
  const { disabled = false, role = "button" } = opts;

  return {
    role,
    tabIndex: disabled ? -1 : 0,
    "aria-label": label,
    "aria-disabled": disabled || undefined,

    onClick: disabled
      ? undefined
      : (e) => onActivate(e),

    onKeyDown: disabled
      ? undefined
      : (e) => {
          // Enter and Space are what a real button responds to.
          // Space must preventDefault or the page scrolls.
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onActivate(e);
          }
        },
  };
};

/**
 * For an overlay whose only job is "click the backdrop to dismiss".
 *
 * Deliberately NOT focusable — a backdrop in the tab order is noise. Escape
 * is the keyboard route out, via useEscapeKey. Marked aria-hidden so a screen
 * reader ignores it entirely.
 */
export const dismissBackdrop = (onDismiss) => ({
  onClick: (e) => {
    // Only when the backdrop itself was clicked, not a child.
    if (e.target === e.currentTarget) onDismiss(e);
  },
  "aria-hidden": "true",
});

// ---------------------------------------------------------------------------
// 2. Focus management for modals
// ---------------------------------------------------------------------------

const FOCUSABLE = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled]):not([type='hidden'])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "[tabindex]:not([tabindex='-1'])",
].join(",");

/**
 * Trap Tab focus inside a container while `active` is true, and restore focus
 * to whatever was focused before when it closes.
 *
 * @param {boolean} active
 * @returns {React.RefObject} attach to the dialog container
 */
export const useFocusTrap = (active) => {
  const containerRef = useRef(null);
  const previouslyFocused = useRef(null);

  useEffect(() => {
    if (!active || !containerRef.current) return undefined;

    const container = containerRef.current;
    previouslyFocused.current = document.activeElement;

    // Move focus into the dialog so the first Tab stays inside it.
    const focusables = container.querySelectorAll(FOCUSABLE);
    (focusables[0] || container).focus?.();

    const onKeyDown = (e) => {
      if (e.key !== "Tab") return;

      const items = Array.from(container.querySelectorAll(FOCUSABLE)).filter(
        (el) => el.offsetParent !== null, // skip hidden
      );
      if (items.length === 0) return;

      const first = items[0];
      const last = items[items.length - 1];

      // Wrap around at both ends.
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);

    return () => {
      document.removeEventListener("keydown", onKeyDown);
      // Return focus where the user left it — otherwise it lands on <body>
      // and the next Tab starts from the top of the page.
      previouslyFocused.current?.focus?.();
    };
  }, [active]);

  return containerRef;
};

/**
 * Call `onEscape` when Escape is pressed while `active`.
 * Every dismissible overlay should have this.
 */
export const useEscapeKey = (active, onEscape) => {
  useEffect(() => {
    if (!active) return undefined;

    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onEscape();
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [active, onEscape]);
};

/**
 * Prevent the page behind a modal from scrolling while it is open.
 */
export const useScrollLock = (active) => {
  useEffect(() => {
    if (!active) return undefined;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [active]);
};

/** Everything a modal needs, in one call. */
export const useModalA11y = (isOpen, onClose) => {
  const ref = useFocusTrap(isOpen);
  useEscapeKey(isOpen, onClose);
  useScrollLock(isOpen);

  return {
    ref,
    dialogProps: {
      role: "dialog",
      "aria-modal": "true",
    },
  };
};

// ---------------------------------------------------------------------------
// 3. Screen-reader announcements
// ---------------------------------------------------------------------------

/**
 * Props for a live region — announces changes without moving focus.
 * Use on validation summaries and result counts.
 *
 * @param {"polite"|"assertive"} urgency
 *   polite    waits for a pause. Use for almost everything.
 *   assertive interrupts. Errors only.
 */
export const liveRegion = (urgency = "polite") => ({
  role: "status",
  "aria-live": urgency,
  "aria-atomic": "true",
});

/** Visually hidden but readable by screen readers. Pairs with .sr-only CSS. */
export const srOnly = {
  position: "absolute",
  width: "1px",
  height: "1px",
  padding: 0,
  margin: "-1px",
  overflow: "hidden",
  clip: "rect(0,0,0,0)",
  whiteSpace: "nowrap",
  border: 0,
};

export default {
  clickable,
  dismissBackdrop,
  useFocusTrap,
  useEscapeKey,
  useScrollLock,
  useModalA11y,
  liveRegion,
  srOnly,
};

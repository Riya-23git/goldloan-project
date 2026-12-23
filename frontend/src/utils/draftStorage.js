/**
 * ============================================================================
 * DRAFT STORAGE  —  don't lose half-finished work
 * ============================================================================
 *
 * THE PROBLEM THIS SOLVES  (weak-points #34 and #35)
 *
 *   The gold loan wizard is a three-step form: customer details, then gold
 *   particulars with weights and photographs, then document uploads. Filling
 *   it in properly takes several minutes with the customer standing there.
 *
 *   All of that lived in a single flat `useState` object with no persistence
 *   whatsoever. It was lost on:
 *
 *     - session expiry (the api.jsx 401 handler redirected mid-keystroke)
 *     - an accidental browser back
 *     - a tab close or refresh
 *     - a validation failure that navigated away
 *
 *   ...and the clerk started again from the top, in front of the customer.
 *
 * ----------------------------------------------------------------------------
 * DESIGN NOTES
 * ----------------------------------------------------------------------------
 *
 *   sessionStorage, not localStorage. A draft is scoped to the tab and the
 *   sitting. Surviving a browser restart a week later is not helpful — it just
 *   means stale half-loans resurfacing at random.
 *
 *   Drafts EXPIRE. Default 24 hours. An abandoned loan application should not
 *   be offered back the following week as though it were current.
 *
 *   Files are NOT stored. Uploaded photographs and documents are File objects,
 *   which cannot be serialised and would blow the ~5MB quota anyway. The draft
 *   records their names so the UI can say "you had 3 documents attached,
 *   please re-select them" rather than silently dropping them.
 *
 *   NOTHING SENSITIVE. Aadhaar numbers and KYC document numbers are stripped
 *   before writing. A draft is convenience storage on a shared branch machine;
 *   it must not become a copy of someone's identity documents sitting in a
 *   browser after they have left.
 *
 * ----------------------------------------------------------------------------
 * USAGE
 * ----------------------------------------------------------------------------
 *
 *   import { saveDraft, loadDraft, clearDraft, useDraft } from "../utils/draftStorage";
 *
 *   // Manual
 *   saveDraft("goldLoanForm", formData);
 *   const restored = loadDraft("goldLoanForm");
 *   clearDraft("goldLoanForm");            // on successful submit
 *
 *   // Or the hook — autosaves on change, debounced
 *   const { restored, clear } = useDraft("goldLoanForm", formData);
 */

import { useEffect, useRef, useState } from "react";

const PREFIX = "draft:";
const DEFAULT_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const AUTOSAVE_DEBOUNCE_MS = 800;

/**
 * Field names never written to a draft, at any nesting depth.
 * A branch PC is often shared; a draft must not outlive the customer's visit
 * as a copy of their identity documents.
 */
const SENSITIVE_KEYS = [
  "aadhar",
  "aadhaar",
  "aadhar_card_number",
  "aadhar_number",
  "nominee_aadhar",
  "pan",
  "pan_number",
  "doc_number",
  "password",
  "password_hash",
];

const isSensitive = (key) => {
  const k = String(key).toLowerCase();
  return SENSITIVE_KEYS.some((s) => k.includes(s));
};

/**
 * Prepare a value for storage: drop sensitive fields, replace File objects
 * with a descriptor, and leave everything else alone.
 */
const sanitise = (value, depth = 0) => {
  if (depth > 10) return null; // cycle / runaway guard

  if (value == null) return value;

  // File and Blob cannot be serialised. Record enough to prompt the user.
  if (typeof File !== "undefined" && value instanceof File) {
    return { __file__: true, name: value.name, size: value.size };
  }
  if (typeof Blob !== "undefined" && value instanceof Blob) {
    return { __file__: true, name: "attachment", size: value.size };
  }

  if (Array.isArray(value)) return value.map((v) => sanitise(v, depth + 1));

  if (typeof value === "object") {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (isSensitive(k)) continue;
      out[k] = sanitise(v, depth + 1);
    }
    return out;
  }

  return value;
};

/**
 * Save a draft. Never throws — losing a draft must not break the form.
 * @returns {boolean} whether it was written
 */
export const saveDraft = (key, data, ttlMs = DEFAULT_TTL_MS) => {
  try {
    const payload = {
      savedAt: Date.now(),
      expiresAt: Date.now() + ttlMs,
      data: sanitise(data),
    };
    sessionStorage.setItem(PREFIX + key, JSON.stringify(payload));
    return true;
  } catch (err) {
    // QuotaExceededError, private browsing, storage disabled — all non-fatal.
    console.warn(`[draft] could not save "${key}":`, err?.name || err);
    return false;
  }
};

/**
 * Load a draft, or null if absent/expired/corrupt.
 * Expired and corrupt entries are removed as a side effect.
 */
export const loadDraft = (key) => {
  try {
    const raw = sessionStorage.getItem(PREFIX + key);
    if (!raw) return null;

    const payload = JSON.parse(raw);

    if (!payload?.expiresAt || Date.now() > payload.expiresAt) {
      sessionStorage.removeItem(PREFIX + key);
      return null;
    }

    return payload.data ?? null;
  } catch (err) {
    console.warn(`[draft] could not load "${key}":`, err?.name || err);
    try {
      sessionStorage.removeItem(PREFIX + key);
    } catch {
      /* nothing further we can do */
    }
    return null;
  }
};

/** Metadata without deserialising the whole draft — for "saved 3 min ago". */
export const draftInfo = (key) => {
  try {
    const raw = sessionStorage.getItem(PREFIX + key);
    if (!raw) return null;
    const p = JSON.parse(raw);
    if (!p?.expiresAt || Date.now() > p.expiresAt) return null;
    return { savedAt: new Date(p.savedAt), ageMs: Date.now() - p.savedAt };
  } catch {
    return null;
  }
};

export const clearDraft = (key) => {
  try {
    sessionStorage.removeItem(PREFIX + key);
  } catch {
    /* ignore */
  }
};

/** Remove every draft. Call on logout. */
export const clearAllDrafts = () => {
  try {
    Object.keys(sessionStorage)
      .filter((k) => k.startsWith(PREFIX))
      .forEach((k) => sessionStorage.removeItem(k));
  } catch {
    /* ignore */
  }
};

/** Which fields were Files, so the UI can ask for them again. */
export const missingFiles = (draft) => {
  const found = [];
  const walk = (v, path = "") => {
    if (v == null || typeof v !== "object") return;
    if (v.__file__) {
      found.push({ path, name: v.name });
      return;
    }
    if (Array.isArray(v)) return v.forEach((x, i) => walk(x, `${path}[${i}]`));
    Object.entries(v).forEach(([k, x]) => walk(x, path ? `${path}.${k}` : k));
  };
  walk(draft);
  return found;
};

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

/**
 * Autosaving draft.
 *
 * @param {string} key
 * @param {Object} data     current form state — saved on change, debounced
 * @param {Object} [opts]
 * @param {boolean} [opts.enabled=true]  set false once submitted
 * @returns {{ restored, hasDraft, info, clear }}
 *
 *   restored  the draft found on mount, or null. Ask before applying it —
 *             silently overwriting a form the user has started is worse than
 *             losing the draft.
 */
export const useDraft = (key, data, opts = {}) => {
  const { enabled = true, ttlMs = DEFAULT_TTL_MS } = opts;

  // Read once on mount — before any autosave can overwrite it.
  const [restored] = useState(() => loadDraft(key));
  const [info] = useState(() => draftInfo(key));
  const timer = useRef(null);

  // `data` is an object, so its identity changes on EVERY render. Putting it
  // in the dependency array directly means this effect tears down and rebuilds
  // the timer on every render — on a form that re-renders per keystroke the
  // debounce would keep resetting and, in the worst case, never fire.
  //
  // Comparing the serialised value instead means the effect only re-runs when
  // the content actually changed. The stringify cost is trivial next to the
  // render it is attached to, and it is what we are about to store anyway.
  const serialised = JSON.stringify(sanitise(data));

  useEffect(() => {
    if (!enabled) return undefined;

    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      try {
        sessionStorage.setItem(
          PREFIX + key,
          JSON.stringify({
            savedAt: Date.now(),
            expiresAt: Date.now() + ttlMs,
            data: JSON.parse(serialised),
          }),
        );
      } catch (err) {
        console.warn(`[draft] could not save "${key}":`, err?.name || err);
      }
    }, AUTOSAVE_DEBOUNCE_MS);

    return () => clearTimeout(timer.current);
  }, [key, serialised, enabled, ttlMs]);

  return {
    restored,
    hasDraft: restored != null,
    info,
    clear: () => clearDraft(key),
  };
};

export default {
  saveDraft,
  loadDraft,
  clearDraft,
  clearAllDrafts,
  draftInfo,
  missingFiles,
  useDraft,
};

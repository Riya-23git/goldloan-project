/**
 * ============================================================================
 * useForm
 * ============================================================================
 *
 * Form state, validation, dirty tracking and draft persistence in one hook.
 *
 * WHY IT EXISTS
 *   The old forms each held 20–40 separate useState calls, hand-rolled their
 *   own validation, and reported failures as a single toast — "Please complete
 *   all steps and upload documents" — with no indication of which of fifteen
 *   fields was wrong. GoldLoanForm alone was 1,591 lines, most of it state
 *   plumbing.
 *
 * WHAT IT GIVES YOU
 *   - one state object, one setter
 *   - per-field validation that runs on blur and on submit, never on keystroke
 *     (validating as someone types tells them they're wrong before they have
 *     finished being right)
 *   - errors keyed by field, so <Field error={...}> shows them in place
 *   - autosaved drafts via utils/draftStorage, so a session timeout or a
 *     stray back button does not cost the clerk ten minutes of entry
 *   - a dirty flag, so navigating away can warn
 *
 * VALIDATION SHAPE
 *   A plain object of field → validator. Each validator returns a string
 *   (the error) or nothing. Keeping them as data rather than an if-chain means
 *   the rules are readable in one glance and testable without a DOM.
 *
 *     const rules = {
 *       phone_number: (v) => !v ? "Enter a phone number."
 *                          : !/^\d{10}$/.test(v) ? "Ten digits, no spaces." : null,
 *     };
 */

import { useState, useCallback, useRef, useEffect } from "react";
import { saveDraft, loadDraft, clearDraft } from "./draftStorage";

export function useForm({
  initial = {},
  rules = {},
  draftKey,
  onSubmit,
}) {
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState({});
  const [touched, setTouched] = useState({});
  const [dirty, setDirty] = useState(false);

  // A draft found on mount is OFFERED, never applied silently — overwriting a
  // form the clerk has already started is worse than losing the draft.
  const [draft] = useState(() => (draftKey ? loadDraft(draftKey) : null));
  const [draftHandled, setDraftHandled] = useState(!draftKey);

  const serialised = JSON.stringify(values);
  const saveTimer = useRef(null);

  useEffect(() => {
    if (!draftKey || !dirty) return undefined;
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => saveDraft(draftKey, JSON.parse(serialised)), 800);
    return () => clearTimeout(saveTimer.current);
  }, [draftKey, serialised, dirty]);

  /** Set one field. */
  const set = useCallback((name, value) => {
    setValues((v) => ({ ...v, [name]: value }));
    setDirty(true);
    // Clear the error as soon as they start fixing it — leaving it up while
    // they retype reads as though the new value is wrong too.
    setErrors((e) => (e[name] ? { ...e, [name]: undefined } : e));
  }, []);

  /** Merge several fields at once. */
  const patch = useCallback((partial) => {
    setValues((v) => ({ ...v, ...partial }));
    setDirty(true);
  }, []);

  /** Bind straight onto an input: <Input {...field("phone_number")} /> */
  const field = useCallback(
    (name) => ({
      name,
      value: values[name] ?? "",
      onChange: (e) => set(name, e?.target ? e.target.value : e),
      onBlur: () => {
        setTouched((t) => ({ ...t, [name]: true }));
        const rule = rules[name];
        if (rule) {
          const msg = rule(values[name], values);
          if (msg) setErrors((er) => ({ ...er, [name]: msg }));
        }
      },
    }),
    [values, rules, set],
  );

  /** Validate everything. Returns true when clean. */
  const validate = useCallback(
    (subset) => {
      const names = subset || Object.keys(rules);
      const next = {};
      for (const name of names) {
        const msg = rules[name]?.(values[name], values);
        if (msg) next[name] = msg;
      }
      setErrors(next);
      setTouched(Object.fromEntries(names.map((n) => [n, true])));
      return Object.keys(next).length === 0;
    },
    [rules, values],
  );

  /** Errors as a list, for a summary block at the top of a long form. */
  const errorList = Object.entries(errors)
    .filter(([, v]) => v)
    .map(([name, message]) => ({ name, message }));

  const submit = useCallback(
    async (e) => {
      e?.preventDefault?.();
      if (!validate()) return false;
      const result = await onSubmit?.(values);
      if (result !== false && draftKey) clearDraft(draftKey);
      setDirty(false);
      return result;
    },
    [validate, onSubmit, values, draftKey],
  );

  const reset = useCallback(
    (next = initial) => {
      setValues(next);
      setErrors({});
      setTouched({});
      setDirty(false);
      if (draftKey) clearDraft(draftKey);
    },
    [initial, draftKey],
  );

  return {
    values, errors, touched, dirty, errorList,
    set, patch, field, validate, submit, reset,
    setErrors,
    draft: draftHandled ? null : draft,
    applyDraft: () => { if (draft) setValues((v) => ({ ...v, ...draft })); setDraftHandled(true); },
    dismissDraft: () => { if (draftKey) clearDraft(draftKey); setDraftHandled(true); },
  };
}

/* ---------------------------------------------------------------------------
   Common validators
   ---------------------------------------------------------------------------
   Shared so "what counts as a valid phone number" is answered once. The old
   app validated phone numbers four different ways across four forms.
   --------------------------------------------------------------------------- */

export const required = (label) => (v) =>
  v === undefined || v === null || String(v).trim() === "" ? `Enter ${label}.` : null;

export const phone = (v) =>
  !v ? "Enter a phone number."
  : !/^[6-9]\d{9}$/.test(String(v).trim()) ? "Ten digits, starting 6–9." : null;

export const email = (v) =>
  !v ? null
  : !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v).trim()) ? "Check this email address." : null;

export const pincode = (v) =>
  !v ? null : !/^\d{6}$/.test(String(v).trim()) ? "Six digits." : null;

/** Aadhaar: format only. Never log or draft-store the value itself. */
export const aadhaar = (v) =>
  !v ? null : !/^\d{12}$/.test(String(v).replace(/\s/g, "")) ? "Twelve digits." : null;

export const positive = (label) => (v) => {
  const n = Number(String(v).replace(/,/g, ""));
  if (!v) return `Enter ${label}.`;
  if (!Number.isFinite(n)) return `${label} must be a number.`;
  if (n <= 0) return `${label} must be more than zero.`;
  return null;
};

export const combine = (...validators) => (v, all) => {
  for (const fn of validators) {
    const msg = fn(v, all);
    if (msg) return msg;
  }
  return null;
};

export default useForm;

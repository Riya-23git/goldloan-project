/**
 * ============================================================================
 * UI PRIMITIVES
 * ============================================================================
 *
 * The component vocabulary for the rewritten interface. Every screen is built
 * from these; no screen reaches for a raw <button> or a hardcoded colour.
 *
 * WHY ONE FILE
 *   These are small, they change together, and one import line beats fifteen.
 *   When any single primitive outgrows ~150 lines it moves to its own file.
 *
 * DESIGN RULES ENCODED HERE
 *   1. Accessibility is not opt-in. Buttons are buttons, labels are bound to
 *      inputs, modals trap focus. You cannot easily build an inaccessible
 *      screen out of these.
 *   2. Money is never a bare number. <Money> applies tabular figures and
 *      Indian digit grouping so columns align and misreading is harder.
 *   3. Destructive and financial actions guard themselves against double
 *      submission — see <Button busy> and utils/useSubmitGuard.
 */

import React, { forwardRef, useId } from "react";
import { useModalA11y } from "../../utils/a11y";
import "../../Styles/tokens.css";
import "../../Styles/ui-primitives.css";

/* ===========================================================================
   LAYOUT
   =========================================================================== */

/** Page shell. One per screen, directly inside the route component. */
export const Page = ({ title, subtitle, actions, children }) => (
  <div className="ui-page">
    <header className="ui-masthead">
      <div>
        <h1 className="ui-masthead-title">{title}</h1>
        {subtitle && <p className="ui-masthead-sub">{subtitle}</p>}
      </div>
      {actions && <div className="ui-masthead-actions">{actions}</div>}
    </header>
    {children}
  </div>
);

/**
 * Bordered container. `title` renders a header bar; omit it for a plain box.
 * `flush` removes body padding — use when the child is a Table.
 */
export const Panel = ({ title, aside, flush, children, className = "" }) => (
  <section className={`ui-panel ${className}`}>
    {title && (
      <div className="ui-panel-head">
        <h2 className="ui-panel-title">{title}</h2>
        {aside}
      </div>
    )}
    <div className={flush ? "" : "ui-panel-body"}>{children}</div>
  </section>
);

/** Two-column split: main content and a sidebar. Collapses on narrow screens. */
export const Split = ({ children, sidebar }) => (
  <div className="ui-split">
    <main>{children}</main>
    <aside className="stack">{sidebar}</aside>
  </div>
);

/** Responsive grid of equal columns. */
export const Grid = ({ cols = 3, children }) => (
  <div className="ui-grid" data-cols={cols}>{children}</div>
);

/* ===========================================================================
   MONEY & FIGURES
   ===========================================================================
   Money is a type, not a number. Rendering it through one component means
   grouping, alignment and sign conventions cannot drift between screens.
   =========================================================================== */

const groupINR = (n) => {
  const num = Number(n);
  if (!Number.isFinite(num)) return "—";
  // Indian grouping: last three digits, then pairs. 1234567 -> 12,34,567
  return num.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
};

/**
 * @param {number} value
 * @param {"debit"|"credit"|"assay"} [tone]  ledger sign. `assay` is reserved
 *        for appraised value and purity — see the gold rule in tokens.css.
 * @param {boolean} [symbol=true]
 * @param {"sm"|"md"|"lg"|"xl"} [size]
 */
export const Money = ({ value, tone, symbol = true, size = "md", className = "" }) => (
  <span className={`num ui-money ui-money-${size} ${tone ? `is-${tone}` : ""} ${className}`}>
    {symbol && <span className="ui-money-sym">₹</span>}
    {groupINR(value)}
  </span>
);

/** Weight in grams, to milligram precision — the trade quotes three decimals. */
export const Weight = ({ value, unit = "g" }) => (
  <span className="num">
    {Number.isFinite(Number(value)) ? Number(value).toFixed(3) : "—"}
    <span className="ui-unit">{unit}</span>
  </span>
);

/** A labelled figure. The building block of summary rows. */
export const Stat = ({ label, children, tone }) => (
  <div className={`ui-stat ${tone ? `is-${tone}` : ""}`}>
    <dt>{label}</dt>
    <dd>{children}</dd>
  </div>
);

/* ===========================================================================
   BUTTON
   ===========================================================================
   `busy` is load-bearing on financial screens, not cosmetic: this is what
   stops a double-click writing two receipts. Pair it with useSubmitGuard,
   whose ref-based guard catches the clicks that land before React re-renders.
   =========================================================================== */

export const Button = forwardRef(function Button(
  { variant = "secondary", size = "md", busy = false, busyLabel,
    disabled, block, icon, children, ...rest }, ref) {
  return (
    <button
      ref={ref}
      className={`ui-btn ui-btn-${variant} ui-btn-${size} ${block ? "is-block" : ""}`}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      {...rest}
    >
      {busy && <span className="ui-spinner" aria-hidden="true" />}
      {!busy && icon}
      <span>{busy ? busyLabel || children : children}</span>
    </button>
  );
});

/** Right-aligned button row. Primary action last, matching platform convention. */
export const Actions = ({ children, align = "right" }) => (
  <div className={`ui-actions is-${align}`}>{children}</div>
);

/* ===========================================================================
   FORM
   ===========================================================================
   Field owns the label/description/error wiring so no screen has to remember
   aria-describedby. Passing `error` is enough to make it announced correctly.
   =========================================================================== */

export const Field = ({ label, hint, error, required, children, htmlFor }) => {
  const auto = useId();
  const id = htmlFor || auto;
  const hintId = hint ? `${id}-hint` : undefined;
  const errId = error ? `${id}-err` : undefined;

  return (
    <div className={`ui-field ${error ? "has-error" : ""}`}>
      <label htmlFor={id}>
        {label}
        {required && <span className="ui-req" aria-label="required"> *</span>}
      </label>

      {typeof children === "function"
        ? children({
            id,
            "aria-describedby": [hintId, errId].filter(Boolean).join(" ") || undefined,
            "aria-invalid": error ? "true" : undefined,
            "aria-required": required || undefined,
          })
        : children}

      {hint && !error && <p className="ui-hint" id={hintId}>{hint}</p>}
      {error && <p className="ui-err" id={errId} role="alert">{error}</p>}
    </div>
  );
};

export const Input = forwardRef(function Input({ className = "", ...rest }, ref) {
  return <input ref={ref} className={`ui-input ${className}`} {...rest} />;
});

/** Money entry: right-aligned tabular figures with a fixed ₹ affix. */
export const MoneyInput = forwardRef(function MoneyInput({ className = "", ...rest }, ref) {
  return (
    <div className="ui-money-input">
      <span aria-hidden="true">₹</span>
      <input
        ref={ref}
        type="text"
        inputMode="decimal"
        className={`ui-input num is-money ${className}`}
        {...rest}
      />
    </div>
  );
});

export const Select = forwardRef(function Select({ options = [], placeholder, className = "", ...rest }, ref) {
  return (
    <select ref={ref} className={`ui-input ui-select ${className}`} {...rest}>
      {placeholder && <option value="">{placeholder}</option>}
      {options.map((o) => {
        const value = typeof o === "object" ? o.value : o;
        const label = typeof o === "object" ? o.label : o;
        return <option key={value} value={value}>{label}</option>;
      })}
    </select>
  );
});

/**
 * Segmented control. A real radiogroup, so arrow keys work and screen readers
 * announce it correctly — unlike the div-based toggles it replaces.
 */
export const Segmented = ({ name, value, onChange, options = [], label }) => {
  const id = useId();
  return (
    <div className="ui-seg" role="radiogroup" aria-label={label}>
      {options.map((o) => {
        const v = typeof o === "object" ? o.value : o;
        const l = typeof o === "object" ? o.label : o;
        const optId = `${id}-${v}`;
        return (
          <React.Fragment key={v}>
            <input
              type="radio" id={optId} name={name} value={v}
              checked={value === v}
              onChange={() => onChange?.(v)}
            />
            <label htmlFor={optId}>{l}</label>
          </React.Fragment>
        );
      })}
    </div>
  );
};

/* ===========================================================================
   STATUS
   =========================================================================== */

const LOAN_STATUS = {
  P:  { label: "Pending",  tone: "warn" },
  A:  { label: "Approved", tone: "credit" },
  RN: { label: "Renewed",  tone: "info" },
  C:  { label: "Closed",   tone: "neutral" },
  O:  { label: "Overdue",  tone: "debit" },
  R:  { label: "Rejected", tone: "debit" },
};

/** @param {"debit"|"credit"|"warn"|"info"|"neutral"} tone */
export const Pill = ({ tone = "neutral", children }) => (
  <span className={`ui-pill is-${tone}`}>{children}</span>
);

/** Renders a loan_status enum with its house colour and human label. */
export const LoanStatus = ({ status }) => {
  const s = LOAN_STATUS[status] || { label: status || "—", tone: "neutral" };
  return <Pill tone={s.tone}>{s.label}</Pill>;
};

/* ===========================================================================
   TABLE
   ===========================================================================
   Semantic <table> with scope attributes and a caption, so the data is
   navigable by screen reader. `align: "right"` on a column also switches it
   to tabular figures.
   =========================================================================== */

/**
 * @param {Array<{key,header,align?,width?,render?}>} columns
 * @param {Array<Object>} rows
 * @param {(row)=>string|number} rowKey
 */
export const Table = ({ columns = [], rows = [], rowKey, caption, empty, onRowClick }) => {
  if (!rows.length) {
    return <Empty>{empty || "Nothing to show yet."}</Empty>;
  }

  return (
    <div className="ui-table-wrap">
      <table className="ui-table">
        {caption && <caption className="sr-only">{caption}</caption>}
        <thead>
          <tr>
            {columns.map((c) => (
              <th
                key={c.key}
                scope="col"
                className={c.align === "right" ? "is-right" : ""}
                style={c.width ? { width: c.width } : undefined}
              >
                {c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr
              key={rowKey ? rowKey(row) : i}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
              className={onRowClick ? "is-clickable" : ""}
              tabIndex={onRowClick ? 0 : undefined}
              onKeyDown={
                onRowClick
                  ? (e) => {
                      if (e.key === "Enter") { e.preventDefault(); onRowClick(row); }
                    }
                  : undefined
              }
            >
              {columns.map((c) => (
                <td key={c.key} className={c.align === "right" ? "is-right num" : ""}>
                  {c.render ? c.render(row) : row[c.key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

/** An empty screen is an invitation to act, not a dead end. */
export const Empty = ({ children, action }) => (
  <div className="ui-empty">
    <p>{children}</p>
    {action}
  </div>
);

/* ===========================================================================
   MODAL
   ===========================================================================
   Focus is trapped while open, Escape closes, the page behind cannot scroll,
   and focus returns to the trigger on close. All of that comes from
   useModalA11y so no screen can forget it.
   =========================================================================== */

export const Modal = ({ open, onClose, title, children, footer, width = 520 }) => {
  const { ref, dialogProps } = useModalA11y(open, onClose);
  if (!open) return null;

  return (
    <div className="ui-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div
        ref={ref}
        {...dialogProps}
        aria-label={title}
        className="ui-modal"
        style={{ maxWidth: width }}
      >
        <div className="ui-modal-head">
          <h2>{title}</h2>
          <button className="ui-modal-x" onClick={onClose} aria-label="Close">×</button>
        </div>
        <div className="ui-modal-body">{children}</div>
        {footer && <div className="ui-modal-foot">{footer}</div>}
      </div>
    </div>
  );
};

/* ===========================================================================
   FEEDBACK
   =========================================================================== */

/** Inline explanation. Never used to apologise — it states what and what next. */
export const Note = ({ tone = "neutral", title, children }) => (
  <div className={`ui-note is-${tone}`} role={tone === "debit" ? "alert" : undefined}>
    <div>
      {title && <strong>{title}</strong>}
      {children}
    </div>
  </div>
);

/** Skeleton rows. Shown in place of a table while it loads. */
export const Loading = ({ rows = 3 }) => (
  <div className="ui-loading" role="status" aria-live="polite">
    <span className="sr-only">Loading</span>
    {Array.from({ length: rows }).map((_, i) => (
      <div key={i} className="ui-skel" />
    ))}
  </div>
);

export default {
  Page, Panel, Split, Grid,
  Money, Weight, Stat,
  Button, Actions,
  Field, Input, MoneyInput, Select, Segmented,
  Pill, LoanStatus,
  Table, Empty,
  Modal, Note, Loading,
};

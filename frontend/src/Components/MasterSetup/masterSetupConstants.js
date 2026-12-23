/**
 * ============================================================================
 * MASTER SETUP — shared constants
 * ============================================================================
 *
 * Pulled out of ThemeSelector.jsx during the split (weak-point #26) so the
 * extracted components can share them without importing from their parent,
 * which would create a circular dependency.
 */

const fonts = ["Arial", "Roboto", "Georgia", "Tahoma", "Verdana", "Nunito"];

// Payment Type Options
const PAYMENT_TYPE_OPTIONS = [
  { label: "EMI", value: "EMI" },
  { label: "Bullet Payment", value: "BP" },
  { label: "Bullet Payment Monthly", value: "BPM" },
];

// =====================
// SCHEME SETUP COMPONENT
// =====================

export { fonts, PAYMENT_TYPE_OPTIONS };

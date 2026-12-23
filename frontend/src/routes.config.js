/**
 * ============================================================================
 * ROUTE REGISTRY — v1 / v2 switching
 * ============================================================================
 *
 * This is what makes the rewrite reversible.
 *
 * Both versions of every migrated screen exist side by side. This file decides
 * which one a route renders, per screen, one line each. If a branch reports a
 * problem with a rewritten screen on Monday morning, flip its flag and deploy
 * — you are back on the old screen in minutes, with no revert, no rebuild of
 * unrelated work, and no coordination with whatever else shipped that week.
 *
 * That property is the whole reason for migrating screen by screen rather than
 * rewriting the app. Do not remove it until a screen has run in production
 * long enough that you would not want the old one back.
 *
 * ── HOW TO USE ─────────────────────────────────────────────────────────────
 *   Roll a screen out:   set its flag to true
 *   Roll it back:        set it to false
 *   Retire the old one:  delete the flag, delete Pages/<Screen>.jsx, and
 *                        point the import here at v2 unconditionally
 *
 * ── ENVIRONMENT OVERRIDE ───────────────────────────────────────────────────
 *   VITE_UI_V2=all   forces every migrated screen to v2 (useful in staging)
 *   VITE_UI_V2=none  forces every screen back to v1 (an emergency switch)
 *   unset            uses the per-screen flags below
 */

import { lazy } from "react";

/* ---------------------------------------------------------------------------
   Per-screen rollout flags
   ---------------------------------------------------------------------------
   Ordered by risk. The money screens are listed first because they are the
   ones to watch after a deploy.
   --------------------------------------------------------------------------- */
const V2 = {
  // Money — verify these against a real branch before enabling
  LoanPayment:      false,
  LoanApproval:     false,
  LoanRenewal:      false,

  // Registers — low risk, read-mostly
  GoldLoanDetails:  false,
  CustomerDetails:  false,
  UserDetails:      false,
  BranchDetails:    false,
  Payments:         false,

  // Forms
  GoldLoanForm:     false,
  CustomerForm:     false,
  UserForm:         false,
  BranchForm:       false,
  DashBoard:        false,
  LoginPage:        false,
  Reports:          false,
  Accounts:         false,
};

const override = import.meta.env?.VITE_UI_V2;

/** Is the rewritten version of this screen live? */
export const useV2 = (screen) => {
  if (override === "all") return true;
  if (override === "none") return false;
  return V2[screen] === true;
};

/* ---------------------------------------------------------------------------
   Lazily-loaded screens
   ---------------------------------------------------------------------------
   Both versions are lazy, so the unused one is never downloaded. Enabling a
   flag does not ship two copies of a screen to the browser.
   --------------------------------------------------------------------------- */

const v1 = {
  LoanPayment:     lazy(() => import("./Pages/LoanPayments")),
  LoanApproval:    lazy(() => import("./Pages/LoanApproval")),
  LoanRenewal:     lazy(() => import("./Pages/LoanRenewal")),
  GoldLoanDetails: lazy(() => import("./Pages/GoldLoanDetails")),
  CustomerDetails: lazy(() => import("./Pages/CustomerDetails")),
  UserDetails:     lazy(() => import("./Pages/UserDetails")),
  BranchDetails:   lazy(() => import("./Pages/BranchDetails")),
  Payments:        lazy(() => import("./Pages/Payment")),
  GoldLoanForm:    lazy(() => import("./Pages/GoldLoanForm")),
  CustomerForm:    lazy(() => import("./Pages/CustomerForm")),
  UserForm:        lazy(() => import("./Pages/UserForm")),
  BranchForm:      lazy(() => import("./Pages/BranchForm")),
  DashBoard:       lazy(() => import("./Pages/DashBoard")),
  LoginPage:       lazy(() => import("./Pages/LoginPage")),
  Reports:         lazy(() => import("./Pages/Reports")),
  Accounts:        lazy(() => import("./Pages/Accounts")),
};

const v2 = {
  LoanPayment:     lazy(() => import("./Pages/v2/LoanPayment")),
  LoanApproval:    lazy(() => import("./Pages/v2/LoanApproval")),
  LoanRenewal:     lazy(() => import("./Pages/v2/LoanRenewal")),
  GoldLoanDetails: lazy(() => import("./Pages/v2/GoldLoanDetails")),
  CustomerDetails: lazy(() => import("./Pages/v2/CustomerDetails")),
  UserDetails:     lazy(() => import("./Pages/v2/Registers").then(m => ({ default: m.UserDetails }))),
  BranchDetails:   lazy(() => import("./Pages/v2/Registers").then(m => ({ default: m.BranchDetails }))),
  Payments:        lazy(() => import("./Pages/v2/Registers").then(m => ({ default: m.Payments }))),
  GoldLoanForm:    lazy(() => import("./Pages/v2/GoldLoanForm")),
  CustomerForm:    lazy(() => import("./Pages/v2/RecordForms").then(m => ({ default: m.CustomerForm }))),
  UserForm:        lazy(() => import("./Pages/v2/RecordForms").then(m => ({ default: m.UserForm }))),
  BranchForm:      lazy(() => import("./Pages/v2/RecordForms").then(m => ({ default: m.BranchForm }))),
  DashBoard:       lazy(() => import("./Pages/v2/DashBoard")),
  LoginPage:       lazy(() => import("./Pages/v2/LoginPage")),
  Reports:         lazy(() => import("./Pages/v2/Reports")),
  Accounts:        lazy(() => import("./Pages/v2/Accounts")),
};

/**
 * Resolve a screen to the component that should render.
 *
 *   <Route path="/LoanPayment" element={<PrivateRoute>{screen("LoanPayment")}</PrivateRoute>} />
 */
export const screen = (name) => {
  const Component = useV2(name) ? v2[name] : v1[name];
  if (!Component) {
    throw new Error(`Unknown screen "${name}" in routes.config.js`);
  }
  return Component;
};

/** For a rollout dashboard, or just to check what is live. */
export const rolloutStatus = () =>
  Object.keys(V2).map((name) => ({ screen: name, v2: useV2(name) }));

export default { screen, useV2, rolloutStatus };

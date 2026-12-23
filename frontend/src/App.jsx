import React, { useContext, useEffect, lazy, Suspense } from "react";
import { Routes, Route, Navigate, useLocation } from "react-router-dom";
import Api from "./api/api";

import ErrorBoundary from "./Components/ErrorBoundary";
import ToastContainer from "./Components/ToastMessage";
import UserContext from "./Context/UserContext";

/**
 * ════════════════════════════════════════════════════════════════════════════
 * CODE SPLITTING  (weak-point #23)
 * ════════════════════════════════════════════════════════════════════════════
 *
 * Every one of these screens used to be a static import, so the initial bundle
 * contained all 26 routes plus ApexCharts, Recharts, jsPDF, xlsx, html2canvas,
 * rsuite, Bootstrap AND Tailwind — all downloaded, parsed and executed before
 * the login form could paint. A clerk on a branch connection waited for the
 * accounting module and the PDF generator to load before they could type a
 * username.
 *
 * React.lazy() splits each route into its own chunk, fetched on navigation.
 * The login path now pulls only what it needs.
 *
 * LoginPage is deliberately NOT lazy — it is the first thing every session
 * renders, so splitting it would add a round trip to the critical path.
 *
 * Two files were removed here as well (weak-point #19): Login.jsx and
 * TenantPage.jsx were imported but their routes were commented out, so they
 * were shipped to every user and rendered by nobody.
 */

// Eager — first paint.
import LoginPage from "./Pages/LoginPage";

// Lazy — fetched on navigation.
const ThemeSelector = lazy(() => import("./Components/ThemeSelector"));
const Accounts = lazy(() => import("./Pages/Accounts"));
const AccountsSuite = lazy(() => import("./Pages/accounts/AccountsSuite"));
const GoldLoanForm = lazy(() => import("./Pages/GoldLoanForm"));
// /LoanPayment  → the collection SHEET (which loans need collecting)
// /Collect       → collecting from ONE loan
// These were the same route, so the sheet's Collect button navigated back to
// the sheet — a loop that looked like the button doing nothing.
const LoanPayment = lazy(() => import("./Pages/LoanPayments"));
const CollectPayment = lazy(() => import("./Pages/CollectPayment"));
const LoanRenewal = lazy(() => import("./Pages/LoanRenewal"));
const LoanApproval = lazy(() => import("./Pages/LoanApproval"));
const DashBoard = lazy(() => import("./Pages/DashBoard"));
const CustomerDetails = lazy(() => import("./Pages/CustomerDetails"));
const CustomerForm = lazy(() => import("./Pages/CustomerForm"));
const GoldLoanDetails = lazy(() => import("./Pages/GoldLoanDetails"));
const Payment = lazy(() => import("./Pages/Payment"));
const Company = lazy(() => import("./Pages/Company"));
const AddCompany = lazy(() => import("./Pages/AddCompany"));
const UserDetails = lazy(() => import("./Pages/UserDetails"));
const UserForm = lazy(() => import("./Pages/UserForm"));
const BranchForm = lazy(() => import("./Pages/BranchForm"));
const BranchDetails = lazy(() => import("./Pages/BranchDetails"));
const LogDownload = lazy(() => import("./Pages/LogDownload"));
const Reports = lazy(() => import("./Pages/Reports"));
const BankPledge = lazy(() => import("./Pages/bank/BankPledge"));

/** Shown while a route chunk downloads. */
const RouteFallback = () => (
  <div
    className="d-flex align-items-center justify-content-center"
    style={{ minHeight: "60vh" }}
    role="status"
    aria-live="polite"
  >
    <span>Loading…</span>
  </div>
);

function App() {
  // 🔧 FIX #47 — cancel in-flight, auto-tracked GETs whenever the route
  // changes, so a page's pending reads can't resolve after it unmounts. This
  // covers the common navigate-away case app-wide without editing every page;
  // pages that need finer control use the useAbortableRequest hook.
  const location = useLocation();
  useEffect(() => {
    return () => {
      if (typeof Api.cancelPending === "function") Api.cancelPending();
    };
  }, [location.pathname]);

  // 🔧 FIX #42/#43 — PrivateRoute now enforces ROLE, not just "is logged in".
  //
  // Passing `roles` restricts the route to those roles. An authenticated user
  // whose role is not permitted is redirected to their own landing page rather
  // than being allowed through (previously ANY logged-in user could reach
  // /UserForm, /BranchForm, /AddCompany, /LoanApproval by typing the URL). An
  // unknown/undefined role is treated as UNPRIVILEGED (fail closed), not given
  // the admin surface.
  const ROLE_LANDING = {
    DEV: "/Company",
    ADMIN: "/DashBoard",
    MANAGER: "/DashBoard",
    OPERATOR: "/CustomerDetails",
    STAFF: "/CustomerDetails",
  };

  const PrivateRoute = ({ children, roles }) => {
    const { user, loading } = useContext(UserContext);

    if (loading) {
      return <div className="text-center p-5">Loading...</div>;
    }

    if (!user) return <Navigate to="/" replace />;

    if (Array.isArray(roles) && roles.length > 0) {
      const role = String(user.role || "").toUpperCase();
      const allowed = roles.map((r) => String(r).toUpperCase());
      if (!allowed.includes(role)) {
        // Not permitted — send them to their own landing page, never through.
        return <Navigate to={ROLE_LANDING[role] || "/"} replace />;
      }
    }

    return children;
  };
const PublicRoute = ({ children }) => {
  const { user, loading } = useContext(UserContext);

  if (loading) {
    return <div className="text-center p-5">Loading...</div>;
  }

  if (user) {
    // 🗺️ Role → Default Route Mapping
    const ROLE_ROUTES = {
      DEV: "/Company",
      ADMIN: "/DashBoard",
      MANAGER: "/DashBoard",
      STAFF: "/CustomerDetails",
      // Add more as needed
    };

    const redirectPath = ROLE_ROUTES[user.role] || "/DashBoard";
    return <Navigate to={redirectPath} replace />;
  }

  return children;
};

  return (
    <ErrorBoundary>
      <Suspense fallback={<RouteFallback />}>
        <Routes>
        {/* 🔓 Public Routes */}

        <Route
          path="/"
          element={
            <PublicRoute>
              <LoginPage />
            </PublicRoute>
          }
        />

        {/* 🔧 FIX #44 — /Register and /DevRegister were UNGUARDED public
            routes. Self-service registration has no place in this multi-tenant
            B2B app: users are created through the authenticated /UserForm
            (DEV/ADMIN/MANAGER only), and the backend /create-dev endpoint was
            removed entirely (#1). Both public routes are deleted. */}

        {/* 🔐 Private Routes */}
        <Route
          path="/DashBoard"
          element={
            <PrivateRoute>
              <DashBoard />
            </PrivateRoute>
          }
        />

        <Route
          path="/CustomerDetails"
          element={
            <PrivateRoute>
              <CustomerDetails />
            </PrivateRoute>
          }
        />
        <Route
          path="/UserDetails"
          element={
            <PrivateRoute roles={["DEV","ADMIN","MANAGER"]}>
              <UserDetails />
            </PrivateRoute>
          }
        />
        <Route
          path="/Accounts"
          element={
            <PrivateRoute>
              <AccountsSuite />
            </PrivateRoute>
          }
        />
        <Route
          path="/UserForm"
          element={
            <PrivateRoute roles={["DEV","ADMIN","MANAGER"]}>
              <UserForm />
            </PrivateRoute>
          }
        />
        <Route
          path="/BranchDetails"
          element={
            <PrivateRoute roles={["ADMIN"]}>
              <BranchDetails />
            </PrivateRoute>
          }
        />
        <Route
          path="/BranchForm"
          element={
            <PrivateRoute roles={["ADMIN"]}>
              <BranchForm />
            </PrivateRoute>
          }
        />

        <Route
          path="/CustomerForm"
          element={
            <PrivateRoute>
              <CustomerForm />
            </PrivateRoute>
          }
        />

        <Route
          path="/Company"
          element={
            <PrivateRoute roles={["DEV"]}>
              <Company />
            </PrivateRoute>
          }
        />
        <Route
          path="/AddCompany"
          element={
            <PrivateRoute roles={["DEV"]}>
              <AddCompany />
            </PrivateRoute>
          }
        />
        <Route
          path="/AddCompany/:tenant_id"
          element={
            <PrivateRoute roles={["DEV"]}>
              <AddCompany />
            </PrivateRoute>
          }
        />

        <Route
          path="/GoldLoanForm"
          element={
            <PrivateRoute>
              <GoldLoanForm />
            </PrivateRoute>
          }
        />

        <Route
          path="/GoldLoanDetails"
          element={
            <PrivateRoute>
              <GoldLoanDetails />
            </PrivateRoute>
          }
        />

        <Route
          path="/ThemeSelector"
          element={
            <PrivateRoute>
              <ThemeSelector />
            </PrivateRoute>
          }
        />

        <Route
          path="/LoanPayment"
          element={
            <PrivateRoute>
              <LoanPayment />
            </PrivateRoute>
          }
        />

        <Route
          path="/Collect"
          element={
            <PrivateRoute>
              <CollectPayment />
            </PrivateRoute>
          }
        />

        <Route
          path="/LoanRenewal"
          element={
            <PrivateRoute>
              <LoanRenewal />
            </PrivateRoute>
          }
        />

        <Route
          path="/LoanApproval"
          element={
            <PrivateRoute roles={["ADMIN","MANAGER"]}>
              <LoanApproval />
            </PrivateRoute>
          }
        />

        <Route
          path="/Payments"
          element={
            <PrivateRoute>
              <Payment />
            </PrivateRoute>
          }
        />
        <Route
          path="/Reports/*"
          element={
            <PrivateRoute>
              <Reports />
            </PrivateRoute>
          }
        />
        <Route
          path="/BankPledge/*"
          element={
            <PrivateRoute roles={["ADMIN","MANAGER","OPERATOR"]}>
              <BankPledge />
            </PrivateRoute>
          }
        />

        <Route
          path="/logs"
          element={
            <PrivateRoute>
              <LogDownload />
            </PrivateRoute>
          }
        />
      </Routes>
      </Suspense>

      <ToastContainer />
    </ErrorBoundary>
  );
}

export default App;

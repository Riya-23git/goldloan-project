import React from "react";
import ReactDOM from "react-dom/client";
import "./index.css";
import "bootstrap-icons/font/bootstrap-icons.css";
   import "bootstrap/dist/css/bootstrap.min.css";
   import "./Styles/Dashboard.css"
  //  import "./Components/MenuToggle.js";


// ── Design tokens ───────────────────────────────────────────────────────────
// MUST be imported globally, and FIRST.
//
// A codemod converted hardcoded hex values to var(--ds-*) across 13 component
// files, but tokens.css was only imported by Components/ui/index.jsx — a
// module those components never load. Every one of those variables resolved to
// nothing.
//
// The worst case was Components/ErrorBoundary.jsx: its error card became
// `background: var(--ds-surface)` with `color: var(--ds-bad)`, so when a page
// threw, the boundary rendered an INVISIBLE error card. The screen looked
// blank and the actual error was on the page all along, unreadable.
//
// Importing here means the tokens exist for every component regardless of
// which stylesheet it happens to pull in.

// ── Shared page layout ──────────────────────────────────────────────────────
// Must be global. `.LoanDetailsPage` etc. are used by several pages but were
// only DECLARED in LoanApproval.css / LoanPayment.css / LoanRenewal.css, so
// pages like Master Setup borrowed the rule from whichever page's stylesheet
// happened to be loaded.
//
// That held while every route was statically imported and Vite bundled all the
// CSS together. React.lazy() ended it: each route now loads only its own CSS,
// so Master Setup lost `display: flex` and rendered underneath the sidebar —
// which looked like a blank page until the window was made narrow enough for a
// media query to bring it back.

import "bootstrap/dist/css/bootstrap.min.css";

// Application CSS loads LAST so it wins the cascade over index.css and
// Bootstrap — this is the original position of design-system.css and the
// order the whole app was built against.
//
// all.css @imports design-system.css plus the 28 other live stylesheets. It
// exists because React.lazy() split the CSS per route, and 67 components use
// classes declared only in another page's stylesheet.
//
// ⚠️ Do not move this earlier. Tailwind's utilities come from index.css at the
//    top; MenuBar is styled entirely by them (w-[18%], flex, bg-[...]). Load
//    this before Bootstrap and Bootstrap wins instead — which is a different
//    bug, not a fix.
import "./Styles/all.css";

// ⚡ WEAK-POINT #24 — rsuite's stylesheet was imported in 16 component files.
// Bundlers dedupe it, but every one of those imports forces the component's
// chunk to depend on the full rsuite CSS, which defeats the code splitting
// added in App.jsx. Imported once, here.
import "rsuite/dist/rsuite.min.css";
// Design system loads LAST so it wins the cascade over index.css and Bootstrap.

import App from "./App";
import { ThemeProvider } from "./Components/ThemeContext";
import { BrowserRouter } from "react-router-dom";
import { UserProvider } from "./Context/UserContext";


const root = ReactDOM.createRoot(document.getElementById("root"));

root.render(
  // <React.StrictMode>
    <UserProvider>
      <ThemeProvider>
        <BrowserRouter>
          <App />
        </BrowserRouter>
      </ThemeProvider>
    </UserProvider>
  // </React.StrictMode>
);

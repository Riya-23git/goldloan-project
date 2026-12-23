import axios from "axios";
import { saveDraft } from "../utils/draftStorage";
import { toast } from "../utils/toast";

/**
 * Requests where a 401 means "those credentials are wrong", not "your session
 * ended". Redirecting on these turns a wrong-password message into a page
 * reload.
 */
const AUTH_ENDPOINTS = [
  "/ssoAuth/login",
  "/ssoAuth/refresh-token",
  "/ssoAuth/verify-otp",
  "/ssoAuth/reset-password",
  "/ssoAuth/forgettenpassword",
  "/ssoAuth/me",
];

const isAuthEndpoint = (url = "") =>
  AUTH_ENDPOINTS.some((e) => String(url).includes(e));

/**
 * Read a cookie by name. Used to pick up the readable `csrf_token` cookie the
 * backend sets at login (the session/auth cookies are httpOnly and are sent
 * automatically by the browser with withCredentials).
 */
const readCookie = (name) => {
  const match = document.cookie.match(
    new RegExp("(?:^|; )" + name.replace(/([.$?*|{}()[\]\\/+^])/g, "\\$1") + "=([^;]*)"),
  );
  return match ? decodeURIComponent(match[1]) : null;
};

/** Methods that change state and therefore need a CSRF token. */
const MUTATING_METHODS = new Set(["post", "put", "patch", "delete"]);

/** Only the keys we own. Never localStorage.clear(). */
const SESSION_KEYS = [
  // NOTE (#11): session_id is NO LONGER stored here. The session lives only in
  // an httpOnly cookie the browser sends automatically. This list is kept for
  // cleanup of legacy values that may still be present from an older build.
  "session_id",
  "uid",
  "tenant_code",
  "head_branch_id",
  "gold_rate",
];

/** Guard so several parallel 401s don't stack redirects or toasts. */
let expiryInFlight = false;

/**
 * Handle an expired session: preserve work, tell the user, then redirect.
 *
 * The delay is deliberate. An instant redirect gives no chance to read why it
 * happened; two seconds is enough to see the message and understand that the
 * work was saved, without feeling stuck.
 */
const handleSessionExpiry = () => {
  if (expiryInFlight) return;
  expiryInFlight = true;

  // 1. Record WHERE they were, so the app can offer to send them back.
  //
  //    Note: this does not save the form itself. The wizard autosaves its own
  //    draft continuously via useDraft (utils/draftStorage.js), so by the time
  //    a 401 arrives the work is already in sessionStorage. All that is needed
  //    here is a breadcrumb.
  try {
    saveDraft("__session_expiry__", {
      path: window.location.pathname,
      at: new Date().toISOString(),
    });
  } catch {
    /* never let this block the redirect */
  }

  // 2. Tell them what happened.
  try {
    toast.warning("Your session has expired. Any unsaved work has been kept.");
  } catch {
    /* toast may not be mounted yet during bootstrap */
  }

  // 3. Clear only our own keys. `selectedBranch` is deliberately kept — it is
  //    a preference, not a credential, and re-picking it every login is
  //    needless friction.
  SESSION_KEYS.forEach((k) => {
    try {
      localStorage.removeItem(k);
    } catch {
      /* private mode */
    }
  });

  // 4. Give them a moment to read the message.
  setTimeout(() => {
    expiryInFlight = false;
    window.location.href = "/";
  }, 2000);
};



class APIClient {
  constructor() {
    if (!APIClient.instance) {
      this.client = axios.create({
        baseURL: import.meta.env.VITE_BACKEND_URL,
        // #47 — a 50s timeout meant a dead backend hung the UI for nearly a
        // minute. 20s is ample for normal calls; use per-request overrides for
        // known-slow endpoints (reports, bulk uploads).
        timeout: Number(import.meta.env.VITE_API_TIMEOUT_MS) || 20000,
        withCredentials: true,
      });

      // ══════════════════════════════════════════════════════════════════
      // 🛡️ CSRF (weak-point #12)
      //
      // The backend now requires the X-CSRF-Token header on every
      // state-changing request, matched against a per-session secret. That
      // secret is delivered to us in a readable `csrf_token` cookie at login.
      // A cross-site attacker can cause the cookie to be SENT but cannot READ
      // it, so cannot populate this header — which is exactly what stops CSRF.
      //
      // We attach it on POST/PUT/PATCH/DELETE. Safe methods and the login/
      // reset endpoints (which precede the session) don't need it.
      // ══════════════════════════════════════════════════════════════════
      // ══════════════════════════════════════════════════════════════════
      // 🔧 FIX #47 — REQUEST REGISTRY for cancellation on navigation.
      //
      // Individual components can (and now should, via useAbortableRequest)
      // pass their own AbortSignal. But to cover the common "user navigates
      // away while a GET is loading" case WITHOUT editing all ~60 pages, the
      // client tracks in-flight GETs and exposes cancelPending(), which the
      // router calls on every route change. In-flight reads for the page being
      // left are aborted, so their late responses can't setState on an
      // unmounted component or waste bandwidth.
      //
      // Only idempotent GETs are auto-cancelled — never a POST/PUT/DELETE,
      // which may have already changed server state.
      // ══════════════════════════════════════════════════════════════════
      this._pending = new Map();

      this.client.interceptors.request.use((config) => {
        const method = String(config.method || "get").toLowerCase();
        if (MUTATING_METHODS.has(method) && !isAuthEndpoint(config.url)) {
          const csrf = readCookie("csrf_token");
          if (csrf) {
            config.headers = config.headers || {};
            config.headers["X-CSRF-Token"] = csrf;
          }
        }
        // Track GETs that did not bring their own signal.
        if (method === "get" && !config.signal) {
          const controller = new AbortController();
          config.signal = controller.signal;
          const key = Symbol("req");
          config.__reqKey = key;
          this._pending.set(key, controller);
        }
        return config;
      });

      this.client.interceptors.response.use(
        (response) => {
          // Untrack a completed GET.
          const key = response.config?.__reqKey;
          if (key) this._pending.delete(key);
          return response;
        },
        (error) => {
          const key = error.config?.__reqKey;
          if (key) this._pending.delete(key);
          if (error.response) {
            const { status, data } = error.response;
            const message = data?.message || error.message;

            switch (status) {
              case 400:
                console.error("Bad Request:", message);
                break;
              case 401:
                // ══════════════════════════════════════════════════════════
                // 🔑 SESSION EXPIRY  (weak-point #34)
                //
                // This used to be:
                //     localStorage.clear();
                //     window.location.href = "/";
                //
                // Two lines, four problems:
                //
                //   1. NO WARNING. A clerk halfway through a three-step loan
                //      entry — customer details typed, gold weighed and
                //      photographed, documents uploaded — was thrown to the
                //      login screen mid-keystroke with no explanation. Every
                //      field was gone.
                //
                //   2. NOTHING SAVED. There was no attempt to preserve the
                //      in-progress form, so the work had to be redone from
                //      the beginning.
                //
                //   3. localStorage.clear() IS INDISCRIMINATE. It wiped the
                //      user's branch selection and any draft, not just the
                //      session keys — so even after logging back in they had
                //      to re-pick their branch.
                //
                //   4. IT FIRED ON EVERY 401, including the login request
                //      itself. Type a wrong password and the page reloaded
                //      rather than showing "incorrect password".
                //
                // Now: skip auth endpoints, save any draft, clear only our
                // own keys, and hand off to a handler that can warn the user.
                // ══════════════════════════════════════════════════════════
                console.warn("Unauthorized:", message);

                // A 401 from the login/refresh call is a failed login, not an
                // expired session. Let the calling screen show the error.
                if (!isAuthEndpoint(error.config?.url)) {
                  handleSessionExpiry();
                }
                break;
              case 403:
                // 🔧 FIX #45 — a 403 used to be a silent console.warn, so a
                // user who clicked something they lacked permission for saw
                // NOTHING happen. Tell them. A CSRF failure also lands here;
                // the message distinguishes the two.
                console.warn("Forbidden:", message);
                try {
                  const isCsrf = /csrf/i.test(message || "");
                  toast.error(
                    isCsrf
                      ? "Your session needs refreshing. Please reload the page and try again."
                      : message ||
                          "You don't have permission to perform this action.",
                  );
                } catch {
                  /* toast may not be mounted */
                }
                break;
              case 404:
                console.warn("Not Found:", message);
                break;
              case 500:
                console.error("Server Error:", message);
                break;
              default:
                console.error("API Error:", message);
            }
          } else if (error.request) {
            console.error("No response from server");
          } else {
            console.error("Error in request setup:", error.message);
          }

          return Promise.reject(error);
        }
      );

      APIClient.instance = this;
    }

    return APIClient.instance;
  }

  setHeaders = (headers) => {
    // 🔧 FIX #46 — this used to REPLACE defaults.headers.common wholesale:
    //     this.client.defaults.headers.common = { ...headers };
    // which dropped Content-Type and anything set earlier. Merge instead.
    this.client.defaults.headers.common = {
      ...this.client.defaults.headers.common,
      ...headers,
    };
  };

  get = (url, config = {}) => this.client.get(url, config);
  post = (url, data, config = {}) => this.client.post(url, data, config);
  put = (url, data, config = {}) => this.client.put(url, data, config);
  delete = (url, config = {}) => this.client.delete(url, config);

  /**
   * #47 — abort every in-flight auto-tracked GET. The router calls this on
   * route change so a page's pending reads can't resolve after it unmounts.
   * Requests that passed their own signal are the caller's to manage.
   */
  cancelPending = () => {
    if (!this._pending) return;
    for (const controller of this._pending.values()) {
      try {
        controller.abort();
      } catch {
        /* already settled */
      }
    }
    this._pending.clear();
  };
}

const instance = new APIClient();
Object.freeze(instance);

export default instance;

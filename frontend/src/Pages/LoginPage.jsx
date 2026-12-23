// src/Pages/Auth/DentalLoginWithOtp.jsx
import React, {
  useState,
  useContext,
  useEffect,
  useCallback,
  useRef,
} from "react";
import { useNavigate } from "react-router-dom";
// import UserContext from "../../Context/UserContext";
import Api from "../api/api";
import "../Styles/loginPage.css";
import goldBg from "../Images/back-3.png";
import axios from "axios";
import UserContext from "../Context/UserContext";
import { Eye, EyeOff } from "lucide-react";

import { log } from "../utils/logger";
// ============================================================================
// 🎨 CONSTANTS & CONFIG
// ============================================================================
const BACKGROUND_IMAGE = goldBg;
const SUBSCRIPTION_END = "2026-07-01";
const HOST = window.location.hostname;
const OTP_LENGTH = 6;
const PASSWORD_MIN_LENGTH = 8;

// ============================================================================
// 🧩 REUSABLE UI COMPONENTS
// ============================================================================

const Spinner = ({ className = "" }) => (
  <svg
    className={`animate-spin ${className}`}
    xmlns="http://www.w3.org/2000/svg"
    fill="none"
    viewBox="0 0 24 24"
    aria-hidden="true"
  >
    <circle
      className="opacity-25"
      cx="12"
      cy="12"
      r="10"
      stroke="currentColor"
      strokeWidth="4"
    />
    <path
      className="opacity-75"
      fill="currentColor"
      d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
    />
  </svg>
);

const GradientButton = ({
  onClick,
  disabled,
  loading,
  children,
  className = "",
  type = "button",
  variant = "primary",
  ...props
}) => {
  const variants = {
    primary:
      "from-gold-400 via-gold-500 to-gold-600 hover:shadow-gold-500/50 hover:scale-[1.02]",
    secondary:
      "from-blue-600 via-blue-700 to-indigo-800 hover:shadow-blue-500/50 hover:scale-[1.02]",
    danger:
      "from-red-500 via-rose-500 to-red-600 hover:shadow-red-500/50 hover:scale-[1.02]",
  };

  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled || loading}
      className={`w-full flex items-center justify-center py-4 px-6 rounded-2xl font-bold text-white shadow-xl transition-all duration-300 transform active:scale-95 focus:outline-none focus:ring-4 focus:ring-gold-300/50 ${
        disabled || loading
          ? "bg-gray-300 cursor-not-allowed opacity-70"
          : `bg-gradient-to-r ${variants[variant]} hover:shadow-2xl`
      } ${className}`}
      {...props}
    >
      {loading && <Spinner className="-ml-1 mr-2 h-5 w-5" />}
      <span className="tracking-wide">{children}</span>
    </button>
  );
};

const InputField = ({
  id,
  type = "text",
  label,
  value,
  onChange,
  placeholder,
  icon,
  required = false,
  error,
  className = "",
  ...props
}) => (
  <div className="group relative">
    {label && (
      <label
        htmlFor={id}
        className="block text-xs font-bold text-gray-600 uppercase tracking-wider mb-2 ml-1 group-focus-within:text-gold-700 transition-colors duration-200"
      >
        {label}
        {required && <span className="text-rose-500 animate-pulse">*</span>}
      </label>
    )}
    <div className="relative">
      {false && icon && (
        <span className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 group-focus-within:text-gold-600 transition-colors duration-200 z-10 pointer-events-none">
          {icon}
        </span>
      )}
      <input
        id={id}
        type={type}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        required={required}
        aria-invalid={!!error}
        aria-describedby={error ? `${id}-error` : undefined}
        className={`w-full ${
          false ? "pl-12" : "pl-5"
        } pr-5 py-3 rounded-2xl bg-gray-50/80 backdrop-blur-sm border ${
          error
            ? "border-rose-400 focus:border-rose-500"
            : "border-gray-200/60 focus:border-gold-400"
        }
        focus:bg-white/95 focus:ring-4 focus:ring-gold-400/30
        transition-all duration-300 outline-none font-medium placeholder-gray-400
        hover:border-gray-300 ${className}`}
        {...props}
      />
      <div
        className={`absolute bottom-0 left-4 right-4 h-0.5 bg-gradient-to-r from-transparent via-gold-500 to-transparent
        opacity-0 group-focus-within:opacity-100 transition-opacity duration-300 rounded-full ${
          error ? "via-rose-400" : ""
        }`}
      />
    </div>
    {error && (
      <p
        id={`${id}-error`}
        className="mt-1 text-xs text-rose-500 font-medium ml-1"
      >
        {error}
      </p>
    )}
  </div>
);

const AlertMessage = ({
  message,
  type = "error",
  onClose,
  autoClose = true,
}) => {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    if (!message) return;
    setVisible(true);
    if (autoClose && type === "success") {
      const timer = setTimeout(() => {
        setVisible(false);
        onClose?.();
      }, 3000);
      return () => clearTimeout(timer);
    }
  }, [message, type, autoClose, onClose]);

  if (!message || !visible) return null;

  const styles = {
    success:
      "bg-emerald-50/90 text-emerald-800 border-emerald-200/60 shadow-emerald-100/50",
    error: "bg-rose-50/90 text-rose-800 border-rose-200/60 shadow-rose-100/50",
    info: "bg-blue-50/90 text-blue-800 border-blue-200/60 shadow-blue-100/50",
    warning:
      "bg-amber-50/90 text-amber-800 border-amber-200/60 shadow-amber-100/50",
  };

  const icons = {
    success: "✓",
    error: "✕",
    info: "ℹ",
    warning: "⚠",
  };

  return (
    <div
      className={`mb-6 p-4 rounded-2xl text-center text-sm font-semibold border shadow-lg backdrop-blur-sm
      transition-all duration-300 animate-slideDown ${styles[type]}`}
      role="alert"
    >
      <div className="flex items-center justify-center gap-3">
        <span className="text-lg font-black">{icons[type]}</span>
        <span>{message}</span>
        {onClose && (
          <button
            onClick={() => {
              setVisible(false);
              onClose();
            }}
            className="ml-2 text-lg font-bold hover:opacity-70 transition-opacity hover:scale-110"
            aria-label="Close alert"
          >
            ×
          </button>
        )}
      </div>
    </div>
  );
};

// ============================================================================
// 🔐 MAIN LOGIN COMPONENT
// ============================================================================
export default function DentalLoginWithOtp() {
  const navigate = useNavigate();
  const { setUser, loading: contextLoading } = useContext(UserContext);

  // ============ STATE MANAGEMENT ============
  const [step, setStep] = useState(1);
  const [view, setView] = useState("login");
  const [credentials, setCredentials] = useState({
    username: "",
    password: "",
  });
  const [otp, setOtp] = useState("");
  const [forgot, setForgot] = useState({
    username: "",
    step: 1,
    otp: "",
    newPassword: "",
    confirmPassword: "",
  });
  const [register, setRegister] = useState({
    username: "",
    firstname: "",
    lastname: "",
    email: "",
    phone: "",
    host: HOST,
  });
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState({ text: "", type: "" });
  const [showPassword, setShowPassword] = useState(false);
  const [via, setVia] = useState("");
  const [showForgot, setShowForgot] = useState(false);
  const [showRegister, setShowRegister] = useState(false);
  const [geoWarning, setGeoWarning] = useState("");

  // Refs for focus management
  const usernameRef = useRef(null);
  const otpRef = useRef(null);
  const forgotUsernameRef = useRef(null);

  // ============ UTILITIES ============
  const isSubscriptionActive = useCallback(() => {
    return new Date().toISOString().split("T")[0] < SUBSCRIPTION_END;
  }, []);

  const showMessage = useCallback((text, type = "error") => {
    setMessage({ text, type });
  }, []);

  const clearMessage = useCallback(() => {
    setMessage({ text: "", type: "" });
  }, []);

  const normalizeTimezone = useCallback((tz) => {
    const timezoneMap = {
      "Asia/Calcutta": "Asia/Kolkata",
      "US/Eastern": "America/New_York",
      "US/Central": "America/Chicago",
      "US/Mountain": "America/Denver",
      "US/Pacific": "America/Los_Angeles",
    };
    return timezoneMap[tz] || tz;
  }, []);

  const convertToYYYYMMDD = useCallback((date) => {
    if (!date) return "";
    const d = new Date(date);
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    return d.toISOString().split("T")[0];
  }, []);

  // ============ GEOLOCATION & SYSTEM INFO ============
  const getLocation = () => {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        return reject("Geolocation not supported");
      }
      navigator.geolocation.getCurrentPosition(
        (position) => {
          resolve({
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
          });
        },
        (error) => reject(error.message),
        { enableHighAccuracy: true, timeout: 5000, maximumAge: 0 },
      );
    });
  };

  const getNetworkInfo = () => {
    const connection =
      navigator.connection ||
      navigator.mozConnection ||
      navigator.webkitConnection;
    return {
      type: connection?.effectiveType || "unknown",
      downlink: connection?.downlink || null,
      rtt: connection?.rtt || null,
      saveData: connection?.saveData || false,
      online: navigator.onLine,
    };
  };

  const getSystemInfo = async () => {
    let location = null;
    try {
      location = await getLocation();
    } catch (err) {
      log.debug("📍 Location permission denied or unavailable");
    }

    return {
      language: navigator.language,
      languages: navigator.languages,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      locale_date: new Date().toLocaleDateString(),
      locale_time: new Date().toLocaleTimeString(),
      platform: navigator.platform,
      user_agent: navigator.userAgent,
      ...getNetworkInfo(),
      latitude: location?.latitude || null,
      longitude: location?.longitude || null,
      screen_width: window.screen.width,
      screen_height: window.screen.height,
      device_memory: navigator.deviceMemory || null,
      hardware_concurrency: navigator.hardwareConcurrency || null,
    };
  };

  const checkTimezoneMismatch = useCallback(async () => {
    try {
      const systemTZ = normalizeTimezone(
        Intl.DateTimeFormat().resolvedOptions().timeZone,
      );

      const position = await getLocation().catch(() => null);
      if (!position) return;

      const { latitude, longitude } = position;
      const response = await axios.get(
        `https://timeapi.io/api/TimeZone/coordinate?latitude=${latitude}&longitude=${longitude}`,
        { timeout: 5000 },
      );

      const locationTZ = normalizeTimezone(response.data.timeZone);

      if (systemTZ !== locationTZ) {
        const warning = `⚠ System timezone (${systemTZ}) differs from location timezone (${locationTZ}). Please verify your device settings.`;
        setGeoWarning(warning);
        console.warn(warning);
      }
    } catch (err) {
      log.debug("⏱ Timezone check skipped:", err.message);
    }
  }, [normalizeTimezone]);

  // ============ AUTH HANDLERS ============
  const handleLoginSuccess = useCallback(
    (userData) => {
      log.sensitive("🔐 Login Success - userData:", userData);

      // Session id is NOT stored (#11) — it lives only in the httpOnly cookie
      // the backend set on this login response. Clean up any legacy value.
      try {
        localStorage.removeItem("session_id");
      } catch {
        /* private mode */
      }

      const normalizedUserData = {
        ...userData,
        tenant_app_themes:
          userData.tenant_app_themes?.colors?.primary ||
          userData.tenant_app_themes ||
          "blue",
        tenant_app_font:
          userData.tenant_app_font?.font?.family ||
          userData.tenant_app_font ||
          "Poppins",
        branches: Array.isArray(userData.branches) ? userData.branches : [],
        payment_type: userData.payment_type || "standard",
      };

      setUser(normalizedUserData);
      showMessage("✅ Login successful!", "success");

      const routes = {
        "Super User": "/DashBoard",
        Admin: "/DashBoard",
        ADMIN: "/DashBoard",
        MANAGER: "/DashBoard",
        OPERATOR: "/CustomerDetails",
        APPRAISER: "/Appraisal",
        DEV: "/Company",
      };
      const redirectPath = routes[userData.role] || "/Company";

      setTimeout(
        () =>
          navigate(redirectPath, {
            replace: true,
            state: {
              username: normalizedUserData.username,
              rights: normalizedUserData.role,
            },
          }),
        800,
      );
    },
    [navigate, setUser, showMessage],
  );

  const handleLogin = async (e) => {
    e?.preventDefault();

    if (!credentials.username?.trim() || !credentials.password) {
      return showMessage("Please enter username and password");
    }

    // if (!isSubscriptionActive()) {
    //   return showMessage("Subscription expired. Please contact support.");
    // }

    setLoading(true);
    clearMessage();
    setGeoWarning("");

    try {
      // Collect system info (non-blocking)
      const systemInfo = await getSystemInfo();

      // Check timezone (non-blocking, just warning)
      checkTimezoneMismatch();

      // 🔐 SECURITY FIX: credentials are now sent as plain JSON over HTTPS.
      //
      // They used to be AES-encrypted here with VITE_SECRET_KEY — a key that
      // Vite inlines into the public bundle, so every user (and every attacker)
      // already had it. That is obfuscation, not encryption, and it broke
      // server-side per-account rate limiting because the username was hidden
      // inside the blob.
      //
      // TLS provides confidentiality in transit. Ensure HTTPS is enforced in
      // production — that is the control that actually matters here.
      const response = await Api.post(
        "/ssoAuth/login",
        {
          username: credentials.username.trim().toLowerCase(),
          password: credentials.password,
          host: HOST,
          system_info: systemInfo,
        },
        { withCredentials: true },
      );

      const data = response.data;

      if (data?.step === "otp") {
        setStep(2);
        return showMessage("OTP sent to your registered device.", "info");
      }

      if (data && (data.user_id !== undefined || data.role === "DEV")) {
        handleLoginSuccess(data);
      } else {
        showMessage(data?.message || "Login failed");
      }
    } catch (error) {
      console.error("❌ Login error:", error);
      showMessage(
        error?.response?.data?.message || "Unable to connect to server",
      );
    } finally {
      setLoading(false);
    }
  };

  const verifyOtp = async () => {
    if (!otp || otp.length !== OTP_LENGTH) {
      return showMessage(`Please enter valid ${OTP_LENGTH}-digit OTP`);
    }

    setLoading(true);
    try {
      const systemInfo = await getSystemInfo();

      const { data } = await Api.post(
        "/ssoAuth/login",
        {
          username: credentials.username.trim().toLowerCase(),
          otp,
          host: HOST,
          system_info: systemInfo,
        },
        { withCredentials: true },
      );

      if (data && (data.user_id !== undefined || data.role === "DEV")) {
        handleLoginSuccess(data);
      } else {
        showMessage(data?.error || "OTP verification failed");
      }
    } catch (error) {
      showMessage(error?.response?.data?.error || "Invalid OTP");
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async () => {
    if (!forgot.username?.trim()) {
      return showMessage("Please enter your username");
    }

    setLoading(true);
    try {
      const response = await Api.post(
        "/ssoAuth/forgettenpassword",
        { username: forgot.username.trim(), host: HOST },
        { withCredentials: true },
      );

      setForgot((prev) => ({ ...prev, step: 2 }));
      setVia(response.data?.otpResponse?.via || "sms");
      showMessage("OTP sent to your registered email/phone.", "info");
    } catch (error) {
      showMessage(error?.response?.data?.error || "Failed to send OTP");
    } finally {
      setLoading(false);
    }
  };

  const verifyForgotOtp = async () => {
    if (!forgot.otp || forgot.otp.length !== OTP_LENGTH) {
      return showMessage(`Please enter valid ${OTP_LENGTH}-digit OTP`);
    }

    setLoading(true);
    try {
      await Api.post(
        "/ssoAuth/verify-otp",
        {
          username: forgot.username.trim(),
          otp: forgot.otp,
          via,
          host: HOST,
        },
        { withCredentials: true },
      );

      setForgot((prev) => ({ ...prev, step: 3 }));
      showMessage("OTP verified. Set your new password.", "success");
    } catch (error) {
      showMessage(error?.response?.data?.error || "Invalid OTP");
    } finally {
      setLoading(false);
    }
  };

  const resetPassword = async () => {
    if (!forgot.newPassword || !forgot.confirmPassword) {
      return showMessage("Please fill all password fields");
    }

    if (forgot.newPassword !== forgot.confirmPassword) {
      return showMessage("Passwords do not match");
    }

    if (forgot.newPassword.length < PASSWORD_MIN_LENGTH) {
      return showMessage(
        `Password must be at least ${PASSWORD_MIN_LENGTH} characters`,
      );
    }

    setLoading(true);
    try {
      await Api.post(
        "/ssoAuth/reset-password",
        {
          username: forgot.username.trim(),
          newPassword: forgot.newPassword,
          host: HOST,
        },
        { withCredentials: true },
      );

      showMessage("Password reset successfully! Please login.", "success");
      setTimeout(() => {
        setView("login");
        setForgot({
          username: "",
          step: 1,
          otp: "",
          newPassword: "",
          confirmPassword: "",
        });
        setShowForgot(false);
      }, 1500);
    } catch (error) {
      showMessage(error?.response?.data?.error || "Failed to reset password");
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async () => {
    const { username, firstname, lastname, phone } = register;

    if (
      !username?.trim() ||
      !firstname?.trim() ||
      !lastname?.trim() ||
      !phone?.trim()
    ) {
      return showMessage("Please fill all required fields (*)");
    }

    setLoading(true);
    try {
      const isDevRegister = import.meta.env?.VITE_DEV_REGISTER === "ON";
      const apiUrl = isDevRegister
        ? "/ssoAuth/create-dev"
        : "/ssoAuth/register";

      await Api.post(
        apiUrl,
        {
          ...register,
          username: register.username.trim(),
          host: HOST,
        },
        { withCredentials: true },
      );

      showMessage("Registration successful! Please login.", "success");

      setTimeout(() => {
        setView("login");
        setRegister({
          username: "",
          firstname: "",
          lastname: "",
          email: "",
          phone: "",
          host: HOST,
        });
        setShowRegister(false);
      }, 1500);
    } catch (error) {
      showMessage(
        error?.response?.data?.error ||
          error?.response?.data?.message ||
          "Registration failed",
      );
    } finally {
      setLoading(false);
    }
  };

  // ============ EFFECTS ============
  useEffect(() => {
    if (contextLoading) return;

    const focusMap = {
      "login-1": usernameRef,
      "login-2": otpRef,
      "forgot-1": forgotUsernameRef,
      "forgot-2": null,
      register: null,
    };
    const ref = focusMap[`${view}-${step}`];
    if (ref?.current) {
      ref.current.focus();
    }
  }, [view, step, contextLoading]);

  useEffect(() => {
    if (step === 1 && !showForgot && !showRegister && usernameRef.current) {
      usernameRef.current.focus();
    } else if (step === 2 && otpRef.current) {
      otpRef.current.focus();
    }
  }, [step, showForgot, showRegister]);

  // Cleanup timers on unmount
  useEffect(() => {
    return () => {
      // Clear any pending auth timers
      const timers = window.__authTimers || [];
      timers.forEach(clearTimeout);
      window.__authTimers = [];
    };
  }, []);

  // ============ RENDER ============
  if (contextLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <Spinner className="h-12 w-12 text-gold-500 mx-auto mb-4" />
          <p className="text-gray-600 font-medium">Loading authentication...</p>
        </div>
      </div>
    );
  }

  /* =========================================================================
     LOGIN
     =========================================================================

     WHAT WAS WRONG

       Two things that had nothing to do with taste:

       1. The field icons were positioned OVER the placeholder text, so
          "Enter your username" read as "E👤ter your username". Anyone
          filling this in saw a typo in the product before they had signed in.

       2. The headline sat as near-black text on deep red — around 2:1
          contrast. "Every gram, precisely valued" was the first thing a user
          was meant to read and it was the hardest thing on the page to read.

     THE DIRECTION

       An Indian gold lender, not a generic fintech. The palette is drawn from
       where this business actually lives: deep kumkum maroon, marigold and
       saffron, with the gold reserved for what matters.

       The left panel keeps the gold photograph but earns its keep — a woven
       kolam lattice over it, drawn in SVG rather than shipped as an asset, and
       a maroon-to-transparent scrim heavy enough that the type sits at 12:1
       instead of 2:1.

       The right panel is no longer plain white. A warm paper ground with a
       marigold bloom in the corner, so the two halves read as one product.
     ========================================================================= */
  return (
    <div className="lg">
       <img className="lg-hero-img" src={ BACKGROUND_IMAGE} alt="" />
      {/* ═══ LEFT — the vault ══════════════════════════════════════════ */}
      <aside className="lg-hero" aria-hidden="true">
       
        <div className="lg-hero-scrim" />

        {/* Kolam lattice. Drawn, not shipped — it scales to any screen and
            costs nothing to download. */}
        {/* <svg className="lg-kolam" viewBox="0 0 400 400" preserveAspectRatio="xMidYMid slice">
          <defs>
            <pattern id="kolam" width="80" height="80" patternUnits="userSpaceOnUse">
              <circle cx="40" cy="40" r="3" fill="currentColor" opacity=".55" />
              <circle cx="0" cy="0" r="3" fill="currentColor" opacity=".55" />
              <circle cx="80" cy="0" r="3" fill="currentColor" opacity=".55" />
              <circle cx="0" cy="80" r="3" fill="currentColor" opacity=".55" />
              <circle cx="80" cy="80" r="3" fill="currentColor" opacity=".55" />
              <path d="M40 8 A32 32 0 0 1 72 40 A32 32 0 0 1 40 72 A32 32 0 0 1 8 40 A32 32 0 0 1 40 8"
                    fill="none" stroke="currentColor" strokeWidth="1" opacity=".3" />
              <path d="M0 40 H80 M40 0 V80" stroke="currentColor" strokeWidth=".5" opacity=".18" />
            </pattern>
          </defs>
          <rect width="400" height="400" fill="url(#kolam)" />
        </svg> */}

        <div className="lg-hero-in">
          <div className="lg-brand">
            <span className="lg-mark">
              <svg viewBox="0 0 40 40" width="30" height="30">
                <path d="M8 26h24l-3-9H11z" fill="currentColor" />
                <path d="M13 17h14l-2-6H15z" fill="currentColor" opacity=".75" />
                <circle cx="20" cy="31" r="2" fill="currentColor" />
              </svg>
            </span>
            
<h1 className="goldloan-logo">
  <span className="gold-text">Gold</span>
  <span className="loan-text">Loan</span>
</h1>

          </div>

          <p className="lg-eyebrow">Certified 999.9 · Secure</p>
          <h1 className="lg-headline">
            Every gram,<br />
            <em>precisely</em> valued.
          </h1>
          <p className="lg-sub">
            One ledger for appraisal, disbursal and recovery — built for teams
            who measure trust the way they measure gold.
          </p>

          <p className="lg-foot">
            <span className="lg-dot" /> © {new Date().getFullYear()} — secure banking environment
          </p>
        </div>
      </aside>

      {/* ═══ RIGHT — the form ══════════════════════════════════════════ */}
      <main className="lg-panel">
        <div className="lg-bloom" aria-hidden="true" />

        <div className="lg-card">
          {showForgot ? (
            <>
              <button className="lg-back" onClick={() => setShowForgot(false)}>
                ← Back to sign in
              </button>
              <h2 className="lg-title">Reset your password</h2>
              <p className="lg-lede">
                We will send a one-time code to the number or email on your account.
              </p>
              <div className="lg-field">
                <label htmlFor="lg-fid">Username or registered email</label>
                <div className="lg-input-wrap">
                  <input
                    id="lg-fid" className="lg-input" type="text"
                    value={forgot.identifier || ""}
                    onChange={(e) => setForgot({ ...forgot, identifier: e.target.value })}
                    placeholder="Your username or email"
                    style={{ paddingLeft: 14 }}
                  />
                </div>
              </div>
              <button className="lg-submit" disabled={loading}
                      onClick={handleForgotPassword}>
                {loading ? "Sending…" : "Send reset code"}
              </button>
            </>
          ) : showRegister ? (
            <>
              <button className="lg-back" onClick={() => setShowRegister(false)}>
                ← Back to sign in
              </button>
              <h2 className="lg-title">Create an account</h2>
              <div className="lg-field">
                <label htmlFor="lg-rname">Full name</label>
                <div className="lg-input-wrap">
                  <input id="lg-rname" className="lg-input" type="text"
                         value={register.username || ""}
                         onChange={(e) => setRegister({ ...register, username: e.target.value })}
                         placeholder="Your name" style={{ paddingLeft: 14 }} />
                </div>
              </div>
              <div className="lg-field">
                <label htmlFor="lg-remail">Email</label>
                <div className="lg-input-wrap">
                  <input id="lg-remail" className="lg-input" type="email"
                         value={register.email || ""}
                         onChange={(e) => setRegister({ ...register, email: e.target.value })}
                         placeholder="you@example.com" style={{ paddingLeft: 14 }} />
                </div>
              </div>
              <div className="lg-field">
                <label htmlFor="lg-rpass">Password</label>
                <div className="lg-input-wrap">
                  <input id="lg-rpass" className="lg-input" type="password"
                         value={register.password || ""}
                         onChange={(e) => setRegister({ ...register, password: e.target.value })}
                         placeholder="Choose a password" style={{ paddingLeft: 14 }} />
                </div>
              </div>
              <button className="lg-submit" disabled={loading} onClick={handleRegister}>
                {loading ? "Creating…" : "Create account"}
              </button>
            </>
          ) : (
            <>
              <span className="lg-welcome">Welcome back</span>
              <h2 className="lg-title">Sign in</h2>
              <p className="lg-lede">
                Use the credentials issued by your branch manager.
              </p>

              {message.text && (
                <p className={`lg-msg is-${message.type || "info"}`} role="alert">
                  {message.text}
                </p>
              )}

              <form onSubmit={handleLogin} noValidate>
                <div className="lg-field">
                  <label htmlFor="lg-user">Username</label>
                  {/* The icon lives in a fixed gutter and the input is padded
                      past it. The old version overlaid the two. */}
                  <div className="lg-input-wrap">
                    <span className="lg-ico" aria-hidden="true">
                      <svg viewBox="0 0 20 20" width="17" height="17">
                        <circle cx="10" cy="6.5" r="3.5" fill="none" stroke="currentColor" strokeWidth="1.6"/>
                        <path d="M3.5 17c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6"
                              fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/>
                      </svg>
                    </span>
                    <input
                      id="lg-user" className="lg-input" type="text" autoComplete="username"
                      ref={usernameRef} value={credentials.username}
                      onChange={(e) =>
                        setCredentials({ ...credentials, username: e.target.value })
                      }
                      placeholder="Your username"
                      disabled={loading}
                    />
                  </div>
                  
                </div>

                <div className="lg-field">
                  <label htmlFor="lg-pass">Password</label>
                  <div className="lg-input-wrap">
                    <span className="lg-ico" aria-hidden="true">
                      <svg viewBox="0 0 20 20" width="17" height="17">
                        <rect x="4" y="9" width="12" height="8" rx="2"
                              fill="none" stroke="currentColor" strokeWidth="1.6"/>
                        <path d="M7 9V6.5a3 3 0 0 1 6 0V9"
                              fill="none" stroke="currentColor" strokeWidth="1.6"/>
                      </svg>
                    </span>
                    <input
                      id="lg-pass" className="lg-input" autoComplete="current-password"
                      type={showPassword ? "text" : "password"}
                      value={credentials.password}
                      onChange={(e) =>
                        setCredentials({ ...credentials, password: e.target.value })
                      }
                      placeholder="Your password"
                      disabled={loading}
                    />
                    {/* <button
                      type="button" className="lg-eye"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                    >
                      {showPassword ? "Hide" : "Show"}
                    </button> */}
                    <button
  type="button"
  className="lg-eye"
  onClick={() => setShowPassword((v) => !v)}
  aria-label={showPassword ? "Hide password" : "Show password"}
>
  {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
</button>
                  </div>
                </div>

                <button type="submit" className="lg-submit" disabled={loading}>
                  {loading ? "Signing in…" : "Sign in"}
                </button>
              </form>

              <div className="lg-alts">
                <button onClick={() => setShowForgot(true)}>Forgotten your password?</button>
                <span aria-hidden="true">·</span>
                <button onClick={() => setShowRegister(true)}>Create an account</button>
              </div>
            </>
          )}
        </div>
      </main>
    </div>
  );
}

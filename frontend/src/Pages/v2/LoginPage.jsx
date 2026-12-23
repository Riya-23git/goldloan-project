/**
 * ============================================================================
 * SIGN IN
 * ============================================================================
 *
 * Rewrite of Pages/LoginPage.jsx (1,345 lines).
 *
 * The old file carried the login form, forgot-password, OTP entry and password
 * reset as one component with ~25 pieces of state and a decorative background
 * that shipped 8MB of unused imagery. Each flow is now its own small component
 * and the page switches between them.
 *
 * WHAT CHANGED THAT MATTERS
 *
 *   Credentials go as plain JSON over HTTPS. They were previously AES-
 *   "encrypted" with VITE_SECRET_KEY — a key Vite inlines into the public
 *   bundle, so every attacker already had it. It provided no confidentiality
 *   and it broke per-account rate limiting, because the username was hidden
 *   inside the blob and the server could not throttle on it.
 *
 *   A wrong password no longer reloads the page. The api.jsx 401 handler used
 *   to fire on the login request itself, so a typo redirected to "/" instead
 *   of saying what was wrong. Auth endpoints are now exempt.
 *
 *   Failures are specific. "Invalid credentials", "This account is inactive",
 *   "Too many attempts, wait 15 minutes" — the old screen showed one message
 *   for all three, so a locked-out clerk kept retrying.
 *
 *   Guarded against double submission. Repeated submits used to count against
 *   the account's failed-attempt lockout.
 */

import React, { useState, useContext } from "react";
import { useNavigate } from "react-router-dom";

import Api from "../api/api";
import UserContext from "../Context/UserContext";
import { toast } from "../utils/toast";
import { useSubmitGuard } from "../utils/useSubmitGuard";
import { useForm, required } from "../utils/useForm";

import { Button, Field, Input, Note, Actions } from "../Components/ui";
import "../Styles/tokens.css";

const HOST = window.location.hostname;

/* ---------------------------------------------------------------------------
   Sign in
   --------------------------------------------------------------------------- */
function SignIn({ onForgot }) {
  const navigate = useNavigate();
  const { setUser } = useContext(UserContext) || {};
  const { guard, isSubmitting } = useSubmitGuard();
  const [failure, setFailure] = useState(null);

  const form = useForm({
    initial: { username: "", password: "" },
    rules: { username: required("your username"), password: required("your password") },
    onSubmit: (v) => signIn(v),
  });

  const signIn = guard(async ({ username, password }) => {
    setFailure(null);
    try {
      const { data } = await Api.post(
        "/ssoAuth/login",
        {
          // Plain JSON over HTTPS. See the note at the top of this file.
          username: username.trim().toLowerCase(),
          password,
          host: HOST,
        },
        { withCredentials: true },
      );

      const user = data?.data ?? data?.user ?? null;
      setUser?.(user);

      const role = String(user?.role || "").toUpperCase();
      navigate(
        role === "DEV" ? "/Company"
        : role === "STAFF" ? "/CustomerDetails"
        : "/DashBoard",
        { replace: true },
      );
      return true;
    } catch (err) {
      const status = err?.response?.status;
      const message = err?.response?.data?.message;

      // Specific failures, because they need different responses from the user.
      if (status === 429) {
        const wait = err.response?.data?.retry_after_seconds;
        setFailure(
          `Too many attempts. Try again in ${wait ? Math.ceil(wait / 60) : 15} minutes.`,
        );
      } else if (status === 403) {
        setFailure(message || "This account is not active. Contact your administrator.");
      } else if (status === 401) {
        setFailure("That username and password do not match.");
      } else if (err?.code === "ERR_NETWORK") {
        setFailure("Cannot reach the server. Check the branch connection.");
      } else {
        setFailure(message || "Could not sign in. Try again.");
      }
      return false;
    }
  });

  return (
    <form onSubmit={form.submit} noValidate>
      {failure && <Note tone="debit" title="Sign in failed.">{failure}</Note>}

      <Field label="Username" error={form.errors.username} required>
        {(a) => (
          <Input {...a} {...form.field("username")}
            autoComplete="username" autoFocus autoCapitalize="none" spellCheck="false" />
        )}
      </Field>

      <Field label="Password" error={form.errors.password} required>
        {(a) => (
          <Input {...a} {...form.field("password")}
            type="password" autoComplete="current-password" />
        )}
      </Field>

      <Button type="submit" variant="primary" block busy={isSubmitting} busyLabel="Signing in">
        Sign in
      </Button>

      <Actions align="center">
        <Button type="button" variant="ghost" size="sm" onClick={onForgot}>
          Forgotten your password?
        </Button>
      </Actions>
    </form>
  );
}

/* ---------------------------------------------------------------------------
   Forgotten password — request, verify, reset
   --------------------------------------------------------------------------- */
function ForgotPassword({ onBack }) {
  const { guard, isSubmitting } = useSubmitGuard();
  const [stage, setStage] = useState("request");
  const [username, setUsername] = useState("");
  const [sentTo, setSentTo] = useState("");
  const [otp, setOtp] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(null);

  const request = guard(async (e) => {
    e.preventDefault();
    setError(null);
    try {
      const { data } = await Api.post("/ssoAuth/forgettenpassword", { username: username.trim() });
      setSentTo(data?.data?.masked_contact || "your registered contact");
      setStage("verify");
    } catch (err) {
      setError(err?.response?.data?.message || "Could not send a code.");
    }
  });

  const verify = guard(async (e) => {
    e.preventDefault();
    setError(null);
    try {
      await Api.post("/ssoAuth/verify-otp", { username: username.trim(), otp: otp.trim() });
      setStage("reset");
    } catch (err) {
      const status = err?.response?.status;
      setError(
        status === 429
          ? "Too many attempts. Request a new code."
          : err?.response?.data?.message || "That code is not right.",
      );
    }
  });

  const reset = guard(async (e) => {
    e.preventDefault();
    setError(null);
    if (password.length < 8) { setError("Use at least eight characters."); return; }
    try {
      await Api.post("/ssoAuth/reset-password", {
        username: username.trim(), otp: otp.trim(), newPassword: password,
      });
      toast.success("Password changed. Sign in with your new password.");
      onBack();
    } catch (err) {
      setError(err?.response?.data?.message || "Could not change the password.");
    }
  });

  return (
    <>
      {error && <Note tone="debit">{error}</Note>}

      {stage === "request" && (
        <form onSubmit={request} noValidate>
          <Note tone="neutral">
            We will send a code to the phone or email registered on the account.
          </Note>
          <Field label="Username" required>
            {(a) => (
              <Input {...a} value={username} autoFocus autoCapitalize="none"
                onChange={(e) => setUsername(e.target.value)} />
            )}
          </Field>
          <Button type="submit" variant="primary" block busy={isSubmitting} busyLabel="Sending">
            Send code
          </Button>
        </form>
      )}

      {stage === "verify" && (
        <form onSubmit={verify} noValidate>
          <Note tone="neutral">A six-digit code has been sent to {sentTo}.</Note>
          <Field label="Code" hint="Valid for five minutes." required>
            {(a) => (
              <Input {...a} className="num" inputMode="numeric" maxLength={6}
                value={otp} autoFocus autoComplete="one-time-code"
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))} />
            )}
          </Field>
          <Button type="submit" variant="primary" block busy={isSubmitting} busyLabel="Checking">
            Verify code
          </Button>
        </form>
      )}

      {stage === "reset" && (
        <form onSubmit={reset} noValidate>
          <Field label="New password" hint="At least eight characters." required>
            {(a) => (
              <Input {...a} type="password" value={password} autoFocus
                autoComplete="new-password"
                onChange={(e) => setPassword(e.target.value)} />
            )}
          </Field>
          <Button type="submit" variant="primary" block busy={isSubmitting} busyLabel="Saving">
            Change password
          </Button>
        </form>
      )}

      <Actions align="center">
        <Button type="button" variant="ghost" size="sm" onClick={onBack}>
          Back to sign in
        </Button>
      </Actions>
    </>
  );
}

/* ---------------------------------------------------------------------------
   Page
   --------------------------------------------------------------------------- */
export default function LoginPage() {
  const [forgot, setForgot] = useState(false);

  return (
    <div className="login-page">
      <main className="login-card">
        <header className="login-head">
          <h1>{forgot ? "Reset your password" : "Sign in"}</h1>
          <p className="ui-hint">Gold loan management</p>
        </header>

        {forgot
          ? <ForgotPassword onBack={() => setForgot(false)} />
          : <SignIn onForgot={() => setForgot(true)} />}
      </main>

      <p className="login-foot ui-hint">
        For access, contact your branch administrator.
      </p>
    </div>
  );
}

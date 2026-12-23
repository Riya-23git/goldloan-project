/**
 * ============================================================================
 * DEPRECATED — client-side credential encryption
 * ============================================================================
 *
 * WHY THIS WAS REMOVED
 *
 *   The old implementation was:
 *
 *     const SECRET_KEY = import.meta.env.VITE_SECRET_KEY;
 *     export const encryptData = (data) =>
 *       CryptoJS.AES.encrypt(JSON.stringify(data), SECRET_KEY).toString();
 *
 *   Anything prefixed VITE_ is inlined into the production bundle by Vite.
 *   VITE_SECRET_KEY was therefore readable by anyone who opened devtools,
 *   viewed source, or ran `strings` over the built assets.
 *
 *   Encrypting with a key the attacker also has is not encryption. It was
 *   obfuscation layered on top of TLS, which was already doing the real work.
 *
 *   Concretely, it provided NO protection against:
 *     - network interception          -> TLS already handles this
 *     - a malicious browser extension -> it reads the form before we encrypt
 *     - XSS on our own page           -> same
 *     - anyone reading the bundle     -> the key is right there
 *
 *   And it actively caused harm:
 *     - server-side rate limiting could not read the username to throttle
 *       per-account brute force, because it was inside the blob
 *     - malformed input made decryptData() throw, turning a bad request
 *       into a 500
 *     - it created a false sense of security that discouraged real controls
 *
 * WHAT REPLACES IT
 *
 *   Credentials are sent as plain JSON over HTTPS. Confidentiality in transit
 *   is TLS's job. Confidentiality at rest is bcrypt's job (already in use on
 *   the `user.password_hash` column). Brute-force resistance is the rate
 *   limiter's job (Middleware/RateLimiters.js).
 *
 *   REQUIRED: HTTPS must be enforced in production. If the app is served over
 *   plain HTTP anywhere, fix that - it is the actual vulnerability this code
 *   was pretending to address.
 *
 * ACTION REQUIRED
 *   1. Delete VITE_SECRET_KEY from GLFrontend-1807/.env
 *   2. Delete SECRET_KEY / decryptData from GLBackend-1807/utils/Exists.js
 *      once no client is sending the legacy `payload` field
 *   3. Delete this file
 */

/**
 * @deprecated No-op. Sending credentials as plain JSON over HTTPS is correct.
 * Retained only so any straggling import does not break the build.
 */
export const encryptData = (data) => {
  if (import.meta.env.DEV) {
    console.warn(
      "[Encrypt.js] encryptData() is deprecated and is now a no-op. " +
        "Send credentials as plain JSON over HTTPS.",
    );
  }
  return data;
};

export default { encryptData };

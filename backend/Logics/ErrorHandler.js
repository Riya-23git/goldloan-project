const logger = require("../utils/Logger");

const isProduction = process.env.NODE_ENV === "production";

// Signals that a message is a raw driver / infrastructure error we must never
// surface to a client, regardless of environment.
const LEAKY_PATTERNS = [
  /\bER_[A-Z_]+\b/, // MariaDB/MySQL error codes
  /\bSQLSTATE\b/i,
  /Unknown column/i,
  /Duplicate entry/i,
  /ECONNREFUSED|ETIMEDOUT|ENOTFOUND/,
  /at [\w.]+ \(.*:\d+:\d+\)/, // stack-trace fragments
];

const looksLeaky = (msg) =>
  typeof msg === "string" && LEAKY_PATTERNS.some((re) => re.test(msg));

const errorHandler = (err, req, res, next) => {
  const statusCode = err.statusCode || 500;
  const rawMessage = err.message || "Something went wrong on the server";

  // Full detail always goes to the server log.
  const logDetails = `
======== ERROR LOG ========
URL: ${req.method} ${req.originalUrl}
Status: ${statusCode}
Message: ${rawMessage}
Stack: ${err.stack || "No stack available"}
===========================
  `;

  if (statusCode >= 500) {
    logger.error(logDetails);
  } else if (statusCode >= 400) {
    logger.warn(logDetails);
  } else {
    logger.info(logDetails);
  }

  // 🔧 FIX #60 — do not echo raw error text to the client.
  //   * 5xx: always a generic message in production (a 500 is never something
  //     the client needs the internals of). In dev we keep the detail to aid
  //     debugging.
  //   * 4xx: intentional AppError messages are client-facing and kept — UNLESS
  //     the text looks like a leaked driver error, in which case it is
  //     replaced even at 4xx.
  let clientMessage;
  if (statusCode >= 500) {
    clientMessage = isProduction
      ? "An internal error occurred. Please try again later."
      : rawMessage;
  } else if (looksLeaky(rawMessage)) {
    clientMessage = "Request could not be processed.";
  } else {
    clientMessage = rawMessage;
  }

  res.status(statusCode).json({
    success: false,
    statusCode,
    message: clientMessage,
  });
};

module.exports = errorHandler;

/**
 * ============================================================================
 * LOGGER
 * ============================================================================
 *
 * MOVED from logs/Logger.js.
 *
 * This is source code, but it used to live in `logs/` alongside the runtime
 * log FILES. That arrangement is a trap: every packaging rule, .gitignore and
 * deploy script sensibly treats a directory called "logs" as disposable — so
 * excluding it silently deleted the logger, and the app died on startup with
 * MODULE_NOT_FOUND because 28 files require it.
 *
 * Source now lives in utils/ with the rest of the shared code. The `logs/`
 * directory holds only log output and can be wiped freely.
 *
 * LOG_DIR is still resolved from the app root, so log files continue to land
 * in the same place; only the location of the CODE changed.
 */

require("dotenv").config();

const fs = require("fs");
const path = require("path");
const winston = require("winston");
const DailyRotateFile = require("winston-daily-rotate-file");

const env = process.env;

// ======================================================
// CONFIG
// ======================================================

const LOG_LEVEL =
  env.LOG_LEVEL || (env.NODE_ENV === "development" ? "debug" : "info");

const LOG_DIR = path.join(process.cwd(), env.LOGS_DIR || "logs");

// ======================================================
// CREATE LOG DIRECTORY
// ======================================================

if (!fs.existsSync(LOG_DIR)) {
  fs.mkdirSync(LOG_DIR, { recursive: true });
}

// ======================================================
// FORMAT
// ======================================================

const customFormat = winston.format.combine(
  winston.format.timestamp({
    format: () =>
      new Date().toLocaleString("en-IN", {
        timeZone: env.LOG_TIMEZONE || "Asia/Kolkata",
      }),
  }),

  winston.format.errors({ stack: true }),

  winston.format.printf(({ timestamp, level, message, stack, ...meta }) => {
    let log = `[${timestamp}] [${level.toUpperCase()}] ${message}`;

    // Stack trace
    if (stack) {
      log += `\n${stack}`;
    }

    // Metadata
    if (Object.keys(meta).length > 0) {
      log += `\n${JSON.stringify(meta, null, 2)}`;
    }

    return log;
  }),
);

// ======================================================
// LOGGER
// ======================================================

const logger = winston.createLogger({
  level: LOG_LEVEL,

  format: customFormat,

  transports: [
    // ======================================================
    // CONSOLE
    // ======================================================
    new winston.transports.Console({
      level: LOG_LEVEL,
    }),

    // ======================================================
    // MAIN SERVER LOG
    // ======================================================
    new DailyRotateFile({
      filename: path.join(LOG_DIR, "server.log"),

      auditFile: path.join(LOG_DIR, "audit.json"),

      datePattern: "YYYY-MM-DD",

      zippedArchive: env.LOG_ZIPPED_ARCHIVE !== "false",

      maxSize: env.LOG_MAX_SIZE || "20m",

      maxFiles: env.LOG_RETENTION || "14d",

      level: LOG_LEVEL,
    }),

    // ======================================================
    // ERROR LOG ONLY
    // ======================================================
    new DailyRotateFile({
      filename: path.join(LOG_DIR, "error.log"),

      auditFile: path.join(LOG_DIR, "audit.json"),

      datePattern: "YYYY-MM-DD",

      zippedArchive: env.LOG_ZIPPED_ARCHIVE !== "false",

      maxSize: env.LOG_MAX_SIZE || "20m",

      maxFiles: env.LOG_RETENTION || "30d",

      level: "error",
    }),
  ],

  exitOnError: false,
});

// ======================================================
// FORMAT CONSOLE ARGUMENTS
// ======================================================

function formatArgs(args) {
  return args
    .map((arg) => {
      if (arg instanceof Error) {
        return arg.stack || arg.message;
      }

      if (typeof arg === "object") {
        return JSON.stringify(arg, null, 2);
      }

      return String(arg);
    })
    .join(" ");
}

// ======================================================
// OPTIONAL CONSOLE OVERRIDE
// ======================================================

if (env.OVERRIDE_CONSOLE !== "false") {
  console.log = (...args) => logger.info(formatArgs(args));

  console.info = (...args) => logger.info(formatArgs(args));

  console.warn = (...args) => logger.warn(formatArgs(args));

  console.error = (...args) => logger.error(formatArgs(args));

  console.debug = (...args) => logger.debug(formatArgs(args));
}

// ======================================================
// HANDLE UNCAUGHT ERRORS
// ======================================================

process.on("uncaughtException", (err) => {
  logger.error(`Uncaught Exception: ${err.message}`, {
    stack: err.stack,
  });
});

process.on("unhandledRejection", (reason) => {
  logger.error(`Unhandled Rejection: ${reason}`);
});

// ======================================================
// EXPORT
// ======================================================

module.exports = logger;

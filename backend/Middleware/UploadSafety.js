/**
 * ============================================================================
 * UPLOAD SAFETY  (review items #54 path traversal, #55 stored XSS, #56 size)
 * ============================================================================
 *
 * The upload middlewares built file paths from raw client input and took the
 * file extension from the client-supplied filename, writing into a directory
 * that express.static serves. That combination allowed:
 *
 *   #54  tenant_id = "1/../../../../var/www"  → write outside the upload root
 *   #55  originalname = "x.html" (or .js)     → served, same-origin, executes
 *   #56  MAX_PHOTO_SIZE unset → NaN → size > NaN is always false → no limit
 *
 * These helpers close all three:
 *   safeTenantSegment(id)      → "tenant_<int>" or throws (no traversal)
 *   resolveWithin(base, ...p)  → a path guaranteed to stay under base
 *   extensionFor(buffer, mime) → an extension from a SNIFFED, allow-listed type
 *   maxFileBytes()             → a real byte limit that never silently disables
 *   randomName(ext)            → collision-free, non-guessable filename
 */

const path = require("path");
const crypto = require("crypto");
const { AppError } = require("../Logics/AppError");

// ── Size ────────────────────────────────────────────────────────────────────
//
// #56 — MAX_PHOTO_SIZE is interpreted as MEGABYTES. If it is missing or
// non-numeric we fall back to a safe default (10 MB) instead of NaN, which
// silently disabled the check.
const DEFAULT_MAX_MB = 10;
function maxFileBytes() {
  const mb = Number(process.env.MAX_PHOTO_SIZE);
  const safeMb = Number.isFinite(mb) && mb > 0 ? mb : DEFAULT_MAX_MB;
  return safeMb * 1024 * 1024;
}

/** Throw if any file exceeds the limit. Works on a multer req.files map. */
function assertFileSizes(files) {
  const limit = maxFileBytes();
  const bags = Array.isArray(files) ? files : Object.values(files || {}).flat();
  for (const file of bags) {
    if (!file) continue;
    if (typeof file.size === "number" && file.size > limit) {
      throw new AppError(
        `File ${file.originalname || ""} exceeds the ${Math.round(
          limit / 1024 / 1024,
        )}MB limit`,
        400,
      );
    }
  }
}

// ── Path safety ───────────────────────────────────────────────────────────
//
// #54 — a tenant segment is ALWAYS "tenant_<positive integer>". Anything else
// (slashes, dots, letters) is rejected, so it cannot climb out of the root.
function safeTenantSegment(tenantId) {
  const n = Number.parseInt(tenantId, 10);
  if (!Number.isInteger(n) || n <= 0 || String(n) !== String(tenantId).trim()) {
    throw new AppError("Invalid tenant identifier for upload", 400);
  }
  return `tenant_${n}`;
}

/**
 * Join segments under `base` and verify the result does not escape it. Even if
 * a segment somehow contains traversal, the final resolved path is checked to
 * still live under base.
 */
function resolveWithin(base, ...segments) {
  const resolvedBase = path.resolve(base);
  const target = path.resolve(resolvedBase, ...segments.map(String));
  const rel = path.relative(resolvedBase, target);
  if (rel.startsWith("..") || path.isAbsolute(rel)) {
    throw new AppError("Resolved upload path escapes the upload root", 400);
  }
  return target;
}

// ── Content-type / extension allow-list ─────────────────────────────────────
//
// #55 — the extension is derived from the SNIFFED magic bytes, from a strict
// allow-list, NOT from the client filename or the client MIME header. A file
// claiming image/jpeg but starting with "<html>" is rejected, and nothing can
// land as .html/.js/.svg.
const MAGIC = [
  { ext: "jpg", mime: "image/jpeg", test: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { ext: "png", mime: "image/png", test: (b) => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 },
  { ext: "webp", mime: "image/webp", test: (b) => b.slice(0, 4).toString("ascii") === "RIFF" && b.slice(8, 12).toString("ascii") === "WEBP" },
  { ext: "pdf", mime: "application/pdf", test: (b) => b.slice(0, 5).toString("ascii") === "%PDF-" },
  // DOCX/XLSX/PPTX are ZIP containers (PK\x03\x04). DOC is the OLE compound
  // format (D0 CF 11 E0). Neither executes as HTML in a browser, so both are
  // safe to serve; we still pin the extension so nothing lands as .html/.js.
  { ext: "docx", mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", test: (b) => b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04 },
  { ext: "doc", mime: "application/msword", test: (b) => b[0] === 0xd0 && b[1] === 0xcf && b[2] === 0x11 && b[3] === 0xe0 },
];

/**
 * Sniff the buffer and return { ext, mime } from the allow-list, or throw. When
 * `allow` is given, only those extensions are permitted (e.g. photos ⇒ images
 * only, no PDF).
 */
function detectType(buffer, allow = null) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) {
    throw new AppError("Unrecognised or empty file", 400);
  }
  const match = MAGIC.find((m) => {
    try {
      return m.test(buffer);
    } catch {
      return false;
    }
  });
  if (!match) {
    throw new AppError("Unsupported file type (content not recognised)", 400);
  }
  if (allow && !allow.includes(match.ext)) {
    throw new AppError(`File type .${match.ext} is not allowed here`, 400);
  }
  return match;
}

/** Extension chosen by content sniffing (see detectType). */
function extensionFor(buffer, allow = null) {
  return detectType(buffer, allow).ext;
}

/** Non-guessable, collision-free filename with a safe extension. */
function randomName(ext, prefix = "f") {
  const safeExt = String(ext).replace(/[^a-z0-9]/gi, "").slice(0, 5) || "bin";
  return `${prefix}_${crypto.randomUUID()}.${safeExt}`;
}

const IMAGE_ONLY = ["jpg", "png", "webp"];
const IMAGE_OR_PDF = ["jpg", "png", "webp", "pdf"];
const DOCUMENT_TYPES = ["jpg", "png", "webp", "pdf", "docx", "doc"];

module.exports = {
  maxFileBytes,
  assertFileSizes,
  safeTenantSegment,
  resolveWithin,
  detectType,
  extensionFor,
  randomName,
  IMAGE_ONLY,
  IMAGE_OR_PDF,
  DOCUMENT_TYPES,
};

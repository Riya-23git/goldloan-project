const express = require("express");
const router = express.Router();
const auditController = require("../Controller/AuditLogController");
const { validateToken } = require("../Auth/AuthMiddleware");

// ──────────────────────────────────────────────────────────────
// 🛡️ ALL ROUTES REQUIRE AUTHENTICATION
// ──────────────────────────────────────────────────────────────

// Get audit logs with filters and pagination
router.get(
  "/logs",
  //

  auditController.getAuditLogs,
);

// Get audit log by ID
router.get(
  "/logs/:id",

  auditController.getAuditLogById,
);

// Get audit summary/statistics
router.get(
  "/summary",

  auditController.getAuditSummary,
);

// Get history for a specific record
router.get(
  "/record/:tableName/:recordId",

  auditController.getRecordHistory,
);

// Export audit logs to CSV
router.get(
  "/export",

  auditController.exportAuditLogs,
);

module.exports = router;

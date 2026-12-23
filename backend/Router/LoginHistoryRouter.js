const express = require("express");
const {
  addLoginHistory,
  getAllLoginHistory,
  getLoginHistoryByUserId,
  getLoginHistoryByTenantId,
  logoutLoginHistory,
  deleteLoginHistory,
} = require("../Controller/LoginHistoryController");

const router = express.Router();

const { validateToken } = require("../Middleware/ValidateToken");

/**
 * Add login history (on login)
 */
router.post(
  "/addLoginHistory",
  validateToken,
  addLoginHistory
);

/**
 * Get all login history
 */
router.get(
  "/getAllLoginHistory",
  validateToken,
  getAllLoginHistory
);

/**
 * Get login history by user
 */
router.get(
  "/getLoginHistoryByUserId/:user_id",
  validateToken,
  getLoginHistoryByUserId
);

/**
 * Get login history by tenant
 */
router.get(
  "/getLoginHistoryByTenantId/:tenant_id",
  validateToken,
  getLoginHistoryByTenantId
);

/**
 * Update logout time
 */
router.put(
  "/logout/:session_id",
  validateToken,
  logoutLoginHistory
);

/**
 * Delete login history
 */
router.delete(
  "/deleteLoginHistory/:log_id",
  validateToken,
  deleteLoginHistory
);

module.exports = router;

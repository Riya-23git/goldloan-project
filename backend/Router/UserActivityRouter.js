const express = require("express");
const {
  addUserActivity,
  getAllUserActivity,
  getUserActivityByUserId,
  logoutUserActivity,
  deleteUserActivity,
} = require("../Controller/UserActivityController");

const router = express.Router();

const { validateToken } = require("../Middleware/ValidateToken");

/**
 * Add user activity (on login)
 */
router.post(
  "/addUserActivity",
  validateToken,
  addUserActivity
);

/**
 * Get all user activity
 */
router.get(
  "/getAllUserActivity",
  validateToken,
  getAllUserActivity
);

/**
 * Get activity by user
 */
router.get(
  "/getUserActivityByUserId/:user_id",
  validateToken,
  getUserActivityByUserId
);

/**
 * Logout user activity
 */
router.put(
  "/logout/:session_id",
  validateToken,
  logoutUserActivity
);

/**
 * Delete user activity
 */
router.delete(
  "/deleteUserActivity/:session_id",
  validateToken,
  deleteUserActivity
);

module.exports = router;

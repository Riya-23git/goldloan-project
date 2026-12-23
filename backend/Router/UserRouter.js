const axios = require("axios");
const {
  addUser,
  getAllUser,
  getUser,
  loginUser,
  sessionActivityLogin,
  sessionActivityLogout,
  updateUser,
  deleteUser,
  getAllUserByTenantId,
  getUserByTenantIdAndUserName,
  getAllUserByTenantIdAndBranchId,
} = require("../Controller/UserController");
const express = require("express");
const multer = require("multer");
const { extractToken } = require("../Middleware/ExtractToken");
const { managerCheck } = require("../Middleware/ManagerCheck");
const { adminCheck } = require("../Middleware/AdminCheck");
const { validateToken } = require("../Middleware/ValidateToken");
const { uploadUserFile } = require("../Middleware/UploadUserFiles");
const pool = require("../Config/DbConfig");

const upload = multer({ storage: multer.memoryStorage() });

const router = express.Router();

router.post(
  "/addUser",
  validateToken,
  (req, res, next) => {
    upload.fields([{ name: "user_photo" }, { name: "id_card_photo" }])(
      req,
      res,
      (err) => {
        if (err) {
          console.error("❌ Multer Error:", err);
          return next(new AppError("File upload failed", 400)); // Ensures error is passed to errorHandler.js
        }
        next();
      }
    );
  },
  uploadUserFile,
  addUser
);
router.post("/sessionActivityLogin", validateToken, sessionActivityLogin);
router.post("/sessionActivityLogout", validateToken, sessionActivityLogout);
// router.post("/loginUser", validateToken, loginUser);
router.get("/getAllUsers", validateToken, getAllUser);
router.get("/getUser/:user_id", validateToken, getUser);
router.get(
  "/getUserByTenantIdAndUserName/:tenant_id/:full_name",
  validateToken,
  getUserByTenantIdAndUserName
);
router.put(
  "/updateUser/:user_id",
  upload.fields([{ name: "user_photo" }, { name: "id_card_photo" }]),
  uploadUserFile,
  updateUser
);
router.delete("/deleteUser/:user_id", validateToken, managerCheck, deleteUser);
router.get(
  "/getAllUsersByTenantId/:tenant_id",
  validateToken,
  getAllUserByTenantId
);
router.get(
  "/getAllUsersByTenantIdAndBranchId/:tenant_id/:branch_id",
  validateToken,
  getAllUserByTenantIdAndBranchId
);

router.post("/check-username", async (req, res) => {
  const { username } = req.body;

  console.log("Checking username:", username);

  if (!username) return res.status(400).json({ message: "username required" });

  const uname = username.trim();

  // --------------------------
  // DB check (local auth — no Keycloak)
  // --------------------------
  let existsInDB = false,
    conn;

  try {
    conn = await pool.getConnection();

    const rows = await conn.query(
      `SELECT user_id FROM user WHERE username = ? LIMIT 1`,
      [uname]
    );

    existsInDB = rows && rows.length > 0;
  } catch (err) {
    console.log("DB error:", err);
  } finally {
    if (conn) conn.release();
  }

  // --------------------------
  // Final response
  // --------------------------
  res.json({
    existsInDB,
    existsAnywhere: existsInDB,
  });
});

module.exports = router;

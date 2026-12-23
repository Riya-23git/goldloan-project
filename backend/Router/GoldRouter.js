const express = require("express");
const {
  addGold,
  getAllGold,
  getGold,
  updateGold,
  deleteGold,
  getAllGoldByUserId,
  getAllGoldByTenantId,
} = require("../Controller/GoldController");
const router = express.Router();

// const {upload}=require('../Logics/Upload');
const multer = require("multer");
const { adminCheck } = require("../Middleware/AdminCheck");
const { validateToken } = require("../Middleware/ValidateToken");
const { UploadGoldPhoto } = require("../Middleware/UploadGoldPhoto");

const upload = multer({ storage: multer.memoryStorage() });

router.post(
  "/addGold",validateToken,
  upload.fields([{ name: "gold_image", maxCount: 20 }]),
  UploadGoldPhoto,
  addGold
);
router.get("/getAllGold",adminCheck, getAllGold);
router.get("/getGold/:gold_id",validateToken, getGold);
router.put(
  "/updateGold/:gold_id",validateToken,
  upload.fields([{ name: "gold_image" }]),
  UploadGoldPhoto,
  updateGold
);
router.delete("/deleteGold/:gold_id",validateToken, deleteGold);

router.get("/getAllGoldByUserId/:user_id",validateToken, getAllGoldByUserId);
router.get("/getAllGoldByTenantId/:tenant_id",validateToken, getAllGoldByTenantId);

module.exports = router;

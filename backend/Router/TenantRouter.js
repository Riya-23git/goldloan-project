const express = require("express");
const multer = require("multer");
const {
  addTenant,
  getAllTenant,
  getTenant,
  updateTenant,
  deleteTenant,
  getTenantByTenantnameAndId,
  getTenantByTenantNameAndTenantDomain,
  updateTenantCustomize,
} = require("../Controller/TenantController");
const { extractToken } = require("../Middleware/ExtractToken");
const { adminCheck } = require("../Middleware/AdminCheck");
const { validateToken } = require("../Middleware/ValidateToken");
const { uploadTenantLogo } = require("../Middleware/UploadTenantLogo");
const cacheMiddleware = require("../Middleware/cacheMiddleware");
const clearCacheMiddleware = require("../Middleware/clearCacheMiddleware");
const router = express.Router();
const upload = multer({ storage: multer.memoryStorage() });

router.post(
  "/addTenant",
  validateToken,
//  cacheMiddleware(process.env.REDIS_DATA_TTL),
  clearCacheMiddleware,
  (req, res, next) => {
    upload.fields([{ name: "tenant_app_logo" }])(req, res, (err) => {
      if (err) {
        console.error("❌ Multer Error:", err);
        return next(new AppError("File upload failed", 400)); // Ensures error is passed to errorHandler.js
      }
      next();
    });
  },
  addTenant
);
router.get("/getAllTenant", validateToken,cacheMiddleware(process.env.REDIS_DATA_TTL),
  clearCacheMiddleware, getAllTenant);
router.get("/getTenant/:tenant_id", validateToken,cacheMiddleware(process.env.REDIS_DATA_TTL),
  clearCacheMiddleware, getTenant);
router.put(
  "/updateTenant/:tenant_id",
  validateToken,clearCacheMiddleware,
  upload.fields([{ name: "tenant_app_logo" }]),
  uploadTenantLogo,
  
  updateTenant
);
router.put(
  "/updateTenantCustomize/:tenant_id",
  validateToken,clearCacheMiddleware,
  upload.fields([{ name: "tenant_app_logo" }]),
  uploadTenantLogo,
  updateTenantCustomize
);

router.delete(
  "/deleteTenant/:tenant_id",
  validateToken,
  clearCacheMiddleware,
  deleteTenant
);
router.get(
  "/:tenant_name/:tenant_id",
  validateToken,
  cacheMiddleware(process.env.REDIS_DATA_TTL),
  getTenantByTenantnameAndId
);
router.get(
  // "/getTenantByTenantNameAndTenantDomain/:tenant_name/:tenant_domain",
  "/getTenantByTenantNameAndTenantDomain/:tenant_name/:tenant_domain(*)",
  getTenantByTenantNameAndTenantDomain
);

module.exports = router;

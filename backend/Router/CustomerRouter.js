const express = require("express");
const router = express.Router();
const multer = require("multer");
const path=require('path')
const {
  addCustomer,
  getAllCustomer,
  getCustomer,
  updateCustomer,
  deleteCustomer,
  getAllCustomerByUserId,
  getAllCustomerByTenantId,
  getCustomerByCustomerIdAndTenantId,
  getCustomerByTenantIdAndBranchIdAndCustomerId,
  getAllCustomerByTenantIdAndBranchId,
  getCustomerByAadharNumberAndTenantId
,listCustomers} = require("../Controller/CustomerController");
const { validateToken } = require("../Middleware/ValidateToken");
const { adminCheck } = require("../Middleware/AdminCheck");
const { uploadCustomerFile } = require("../Middleware/UploadCustomerFiles");

const upload = multer({ storage: multer.memoryStorage() });

router.post(
  "/addCustomer",
  validateToken,
  (req, res, next) => {
    upload.fields([{ name: "customer_photo" }, { name: "id_card_photo" }])(req, res, (err) => {
      if (err) {
        console.error("❌ Multer Error:", err);
        return next(new AppError("File upload failed", 400)); // Ensures error is passed to errorHandler.js
      }
      next();
    });
  },
  uploadCustomerFile,
  addCustomer
);


router.get("/getAllCustomer", validateToken, adminCheck, getAllCustomer);

router.get("/getCustomer/:customer_id", validateToken, getCustomer);

router.get("/getCustomerByAadharNumberAndTenantId/:aadhar_card_number/:tenant_id", validateToken,getCustomerByAadharNumberAndTenantId);

router.put(
  "/updateCustomer/:customer_id",
  validateToken,
  upload.fields([{ name: "customer_photo" }, { name: "id_card_photo" }]), // Keep names consistent
  uploadCustomerFile,
  updateCustomer
);

router.delete("/deleteCustomer/:customer_id", validateToken, deleteCustomer);
router.get("/getAllCustomerByUserId/:user_id", validateToken, getAllCustomerByUserId);
router.get("/getAllCustomerByTenantId/:tenant_id", validateToken, getAllCustomerByTenantId);
router.get("/getAllCustomerByTenantIdAndBranchId/:tenant_id/:branch_id", validateToken, getAllCustomerByTenantIdAndBranchId);
router.get("/getCustomerByCustomerIdAndTenantId/:tenant_id/:branch_id/:customer_id/:loan_id", validateToken, getCustomerByCustomerIdAndTenantId);
router.get("/getCustomerByTenantIdAndBranchIdAndCustomerId/:tenant_id/:branch_id/:customer_id", validateToken, getCustomerByTenantIdAndBranchIdAndCustomerId);

router.get("/", listCustomers);

module.exports = router;

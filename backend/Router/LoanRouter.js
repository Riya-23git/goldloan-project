const express = require("express");
const {
  quoteLoan,
  addLoan,
  getAllLoan,
  getLoan,
  updateLoan,
  deleteLoan,
  getAllLoanByTenantId,
  getAllLoanByUserId,
  getAllLoanByCustomerId,
  deleteLoanGoldByGoldId,
  getLoanApprovalByTenantId,
  getLoanByTenantId,
  getLoanByTenantIdAndBranchId,
  getAllLoanByTenantIdAndBranchId,
  getLoanApprovalByTenantIdAndBranchIdAndLoanId,
  getAllLoanByTenantIdAndLoanStatusPending,
  getAllLoanByTenantIdAndBranchIdAndStatusApproved,
  getAllLoanByTenantIdAndStatusApproved,
  getAllLoanByTenantIdAndLoanStatusApprovedOrRejected,
  getAllLoanByTenantIdAndBranchIdAndLoanStatusApprovedOrRejected,
  getLoanApprovalByTenantIdAndBranchIdAndLoanIdAndLoanStatusApprovedOrRejected,
  updateLoanStatusAndLoanDateByLoanId,
  getLoanByTenantIdAndBranchIdAndLoanId,
  getLoanAndBranchByCustomerIdAndTenantId,
  getAllLoanPendingByTenantIdAndBranchId,
  getAllLoanDetailsByTenantId,
  getAllLoanDetailsByTenantIdAndBranchId,
  getNomineeByAadharNumberAndTenantId,
  getAllLoanBillDetailsByTenantIdAndBranchIdAndLoanId,
  getAllDataByCustomerIdAndLoanId,
  runDailyInterestUpdateBySpecifiedController,
  runDailyInterestUpdateBySpecifiedController2,
  addGoldLoanDocument,
  updateComplete
} = require("../Controller/LoanController");
const { adminCheck } = require("../Middleware/AdminCheck");
const { validateToken } = require("../Middleware/ValidateToken");
const { ownershipGuard } = require("../Middleware/OwnershipGuard");
const multer = require("multer");
const { UploadGoldPhoto } = require("../Middleware/UploadGoldPhoto");
const { uploadDocumentFile } = require("../Middleware/UploadDocumentFile");
// const { getAllDataByCustomerIdAndLoanId } = require("../Service/LoanService");
const router = express.Router();

const upload = require('../Middleware/MulterConfig')

// 💰 Price a loan without creating it. The frontend calls this instead of
// computing its own numbers, which is what fixes weak-point #10 — the
// screen and the database now run the identical function.
router.post("/quote", validateToken, quoteLoan);

router.post("/addLoan", validateToken, addLoan);
router.post(
  "/addgoldloandocument",
  validateToken,
   upload.any(),
  UploadGoldPhoto,
  uploadDocumentFile,
  addGoldLoanDocument // ✅ Use renamed controller function
);
router.get("/getAllLoan", validateToken, adminCheck, getAllLoan);
router.get("/getLoan/:loan_id", validateToken, getLoan);
router.get(
  "/getLoanByTenantId/:tenant_id/:loan_id",
  validateToken,
  getLoanByTenantId
);
router.get(
  "/getAllLoanPendingByTenantIdAndBranchId/:tenant_id/:branch_id",
  validateToken,
  getAllLoanPendingByTenantIdAndBranchId
);
router.get(
  "/getLoanByTenantIdAndBranchId/:tenant_id/:branch_id/:loan_id",
  validateToken,
  getLoanByTenantIdAndBranchId
);
router.get(
  "/getLoanByTenantIdAndBranchIdAndLoanId/:tenant_id/:branch_id/:loan_id",
  validateToken,
  getLoanByTenantIdAndBranchIdAndLoanId
);
router.put("/updateLoan/:loan_id", validateToken, ownershipGuard("loan", "loan_id"), updateLoan);
router.post(
  "/updatecomplete", 
  validateToken,
  upload.any(),
  UploadGoldPhoto,           // Handles gold + gold images (add/update/delete)
  uploadDocumentFile,        // Handles documents (add/delete)
  updateComplete
);
router.put(
  "/updateLoanStatusAndLoanDateByLoanId/:loan_id",
  validateToken,
  ownershipGuard("loan", "loan_id"),
  updateLoanStatusAndLoanDateByLoanId
);
router.delete("/deleteLoan/:loan_id", validateToken, ownershipGuard("loan", "loan_id"), deleteLoan);
router.get("/getAllLoanByUserId/:user_id", validateToken, getAllLoanByUserId);
router.get(
  "/getAllLoanByTenantId/:tenant_id",
  validateToken,
  getAllLoanByTenantId
);
router.get(
  "/getAllLoanDetailsByTenantId/:tenant_id",
  validateToken,
  getAllLoanDetailsByTenantId
);

// 🔒 SECURITY FIX: both of these routes were registered WITHOUT validateToken.
// The middleware argument was simply missing, so full loan detail and billing
// data (customer names, Aadhaar, amounts, gold particulars) was served to
// completely unauthenticated callers.
router.get(
  "/getAllLoanDetailsByTenantIdAndBranchId/:tenant_id/:branch_id",
  validateToken,
  getAllLoanDetailsByTenantIdAndBranchId
);
router.get(
  "/getAllLoanBillDetailsByTenantIdAndBranchIdAndLoanId/:tenant_id/:branch_id/:loan_id",
  validateToken,
  getAllLoanBillDetailsByTenantIdAndBranchIdAndLoanId
);
router.get(
  "/getAllLoanByTenantIdAndLoanStatusPending/:tenant_id",
  validateToken,
  getAllLoanByTenantIdAndLoanStatusPending
);
router.get(
  "/getAllLoanByTenantIdAndLoanStatusApprovedOrRejected/:tenant_id",
  validateToken,
  getAllLoanByTenantIdAndLoanStatusApprovedOrRejected
);
router.get(
  "/getAllLoanByTenantIdAndBranchIdAndLoanStatusApprovedOrRejected/:tenant_id/:branch_id",
  validateToken,
  getAllLoanByTenantIdAndBranchIdAndLoanStatusApprovedOrRejected
);
router.get(
  "/getLoanAndBranchByCustomerIdAndTenantId/:tenant_id/:customer_id",
  validateToken,
  getLoanAndBranchByCustomerIdAndTenantId
);
router.get(
  "/getNomineeByAadharNumberAndTenantId/:nominee_aadhar/:tenantId",
  validateToken,
  getNomineeByAadharNumberAndTenantId
);
router.get(
  "/getLoanApprovalByTenantIdAndBranchIdAndLoanIdAndLoanStatusApprovedOrRejected/:tenant_id/:branch_id/:loan_id",
  validateToken,
  getLoanApprovalByTenantIdAndBranchIdAndLoanIdAndLoanStatusApprovedOrRejected
);
router.get(
  "/getAllLoanByTenantIdAndBranchId/:tenant_id/:branch_id",
  validateToken,
  getAllLoanByTenantIdAndBranchId
);
router.get(
  "/getAllPaymentByTenantIdAndBranchIdAndStatusApproved/:tenant_id/:branch_id",
  validateToken,
  getAllLoanByTenantIdAndBranchIdAndStatusApproved
);
router.get(
  "/getAllPaymentByTenantIdAndStatusApproved/:tenant_id",
  validateToken,
  getAllLoanByTenantIdAndStatusApproved
);
router.get(
  "/getLoanApprovalByTenantId/:tenant_id/:loan_id",
  validateToken,
  getLoanApprovalByTenantId
);
router.get(
  "/getLoanApprovalByTenantIdAndBranchIdAndLoanId/:tenant_id/:branch_id/:loan_id",
  validateToken,
  getLoanApprovalByTenantIdAndBranchIdAndLoanId
);
router.get(
  "/getAllLoanByCustomerId/:customer_id",
  validateToken,
  getAllLoanByCustomerId
);
router.get(
  "/getAllDataByCustomerIdAndLoanId/:tenant_id/:branch_id/:customer_id/:loan_id",
  validateToken,
  getAllDataByCustomerIdAndLoanId
);
router.delete(
  "/deleteLoanGoldByLoanIdAndGoldId/:loan_id/:gold_id",
  validateToken,
  deleteLoanGoldByGoldId
);
router.put(
  "/runDailyInterestUpdateBySpecified",
  validateToken,
  runDailyInterestUpdateBySpecifiedController
);
router.put(
  "/runDailyInterestUpdateBySpecified2",
  validateToken,
  runDailyInterestUpdateBySpecifiedController2
);

module.exports = router;

const express = require("express");
const {
  addPayment,
  getAllPayment,
  getPayment,
  updatePayment,
  deletePayment,
  getAllPaymentByLoanId,
  getAllPaymentByTenantId,
  getAllPaymentByUserId,
  getPaymentByTenantIdAndBranchIdAndLoanId,
  getPaymentHistoryByTenantIdAndBranchIdAndLoanId,
  getReceiptDateByLoanId,
  getRenewalPaymentByTenantIdAndBranchIdAndLoanId,
  getRenewalReceiptDateByLoanId,
  getRenewalPaymentHistoryByTenantIdAndBranchIdAndLoanId,
  getAllPaymentIdByTenantIdAndBranchId,
  deletePaymentController,
} = require("../Controller/PaymentController");
const { ownershipGuard } = require("../Middleware/OwnershipGuard");
const router = express.Router();

router.post("/addPayment", addPayment);
router.get("/getAllPayment", getAllPayment);
router.get("/getPayment/:payment_id", getPayment);
router.put("/updatePayment/:payment_id", ownershipGuard("payment", "payment_id"), updatePayment);
router.delete("/deletePayment/:payment_id", ownershipGuard("payment", "payment_id"), deletePaymentController);
router.get("/getAllPaymentByUserId/:user_id", getAllPaymentByUserId);
router.get("/getAllPaymentByTenantId/:tenant_id", getAllPaymentByTenantId);
router.get(
  "/getAllPaymentIdByTenantIdAndBranchId/:tenant_id/:branch_id",
  getAllPaymentIdByTenantIdAndBranchId
);
router.get("/getAllPaymentByLoanId/:loan_id", getAllPaymentByLoanId);
router.get(
  "/getPaymentByTenantIdAndBranchIdAndLoanId/:tenant_id/:branch_id/:loan_id",
  getPaymentByTenantIdAndBranchIdAndLoanId
);
router.get(
  "/getRenewalPaymentByTenantIdAndBranchIdAndLoanId/:tenant_id/:branch_id/:loan_id",
  getRenewalPaymentByTenantIdAndBranchIdAndLoanId
);
router.get(
  "/getPaymentHistoryByTenantIdAndBranchIdAndLoanId/:tenant_id/:branch_id/:loan_id",
  getPaymentHistoryByTenantIdAndBranchIdAndLoanId
);
router.get(
  "/getRenewalPaymentHistoryByTenantIdAndBranchIdAndLoanId/:tenant_id/:branch_id/:loan_id",
  getRenewalPaymentHistoryByTenantIdAndBranchIdAndLoanId
);
router.get(
  "/getReceiptDateByLoanId/:tenant_id/:branch_id/:loan_id",
  getReceiptDateByLoanId
);
router.get(
  "/getRenewalReceiptDateByLoanId/:tenant_id/:branch_id/:loan_id",
  getRenewalReceiptDateByLoanId
);

module.exports = router;

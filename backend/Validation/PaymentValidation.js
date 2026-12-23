const {AppError} = require("../Logics/AppError");
const {
  getLoan,
  getLoanByTenantIdAndBranchIdAndUserIdAndLoanId,
} = require("../Service/LoanService");
const paymentService = require("../Service/PaymentService");
const { getTenant } = require("../Service/TenantService");
const { getUser } = require("../Service/UserService");
const tenantValidation = require("./TenantValidation");
const userValidation = require("./UserValidation");
const loanValidation = require("./LoanValidation");

const addPaymentValidation = async (details) => {
  const paytmentStatus = ["P", "C"];
  // console.log(details);

  const requiredFields = [
    "tenant_id",
    "user_id",
    "branch_id",
    "loan_id",
    "receipt_date",
    "collection_date",
    "payment_status",
    "created_by",
  ];

  const missingFields = requiredFields.filter(
    (field) => details[field] == null
  );

  if (missingFields.length > 0) {
    throw new AppError(
      `Missing required fields: ${missingFields.join(", ")}`,
      400
    );
  }

  // const loan=await getLoanByTenantIdAndBranchIdAndUserIdAndLoanId(details.tenant_id,details.branch_id,details.user_id,details.loan_id)

  // if(loan.length==0) throw new AppError("LoanId not found",404)

  await tenantValidation.getTenantValidation(details.tenant_id);
  await userValidation.getUserValidation(details.user_id);
  await tenantValidation.getBranchValidation(details.branch_id);
  await loanValidation.getLoanValidation(details.loan_id);

  // if (details.payment_status && !paytmentStatus.includes(details.payment_status))
  // throw new AppError("PaymentStatus value error", 400);
};

const getPaymentValidation = async (payment_id) => {
  if (!payment_id) throw new AppError("PaymentId is required", 400);
  await paymentService.getPayment(payment_id);
};

const updatePaymentValidation = async (payment_id, details) => {
  await getPaymentValidation(payment_id);

  const requiredFields = [
    "tenant_id",
    "user_id",
    "branch_id",
    "loan_id",
    "dues",
    "monthly_due",
    "due_amount",
    "od_amount",
    "other_amount",
    "receipt_date",
    "collection_date",
    "payment_status",
    "updated_by",
  ];

  const missingFields = requiredFields.filter(
    (field) => details[field] == null
  );

  if (missingFields.length > 0) {
    throw new AppError(
      `Missing required fields: ${missingFields.join(", ")}`,
      400
    );
  }

  //   const loan=await getLoanByTenantIdAndBranchIdAndUserIdAndLoanId(details.tenant_id,details.branch_id,details.user_id,details.loan_id)

  // if(loan.length==0) throw new AppError("LoanId not found",404)
  await tenantValidation.getTenantValidation(details.tenant_id);
  await userValidation.getUserValidation(details.user_id);
  await tenantValidation.getBranchValidation(details.branch_id);
  await loanValidation.getLoanValidation(details.loan_id);
};

const deletePaymentValidation = async (payment_id) => {
  await getPaymentValidation(payment_id);
};

module.exports = {
  addPaymentValidation,
  getPaymentValidation,
  updatePaymentValidation,
  deletePaymentValidation,
};

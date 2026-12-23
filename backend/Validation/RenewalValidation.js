const { AppError } = require("../Logics/AppError");
const {
  getLoan,
  getLoanByTenantIdAndBranchIdAndUserIdAndLoanId,
} = require("../Service/LoanService");
const { getRenewal } = require("../Service/RenewalService");
const { getTenant } = require("../Service/TenantService");
const tenantValidation = require("./TenantValidation");
const userValidation = require("./UserValidation");
const loanValidation = require("./LoanValidation");
const { de } = require("date-fns/locale");

const addRenewalValidation = async (details) => {
  const status = ["A","OD","P"];
  // console.log(details);
  const requiredFields = [
    "tenant_id",
    "user_id",
    "branch_id",
    "loan_id",
    "renewal_principal",
    "renewal_tenure",
    "renewal_interest",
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

  if (details.status !== null && !status.includes(details.status))
    throw new AppError("Status not found", 400);
};

const getRenewalValidation = async (renewal_id) => {
  if (!renewal_id) throw new AppError("RenewalId not found", 400);
  await getRenewal(renewal_id);
};

const updateRenewalValidation = async (renewal_id, details) => {
  await getRenewalValidation(renewal_id);

  const requiredFields = [
    "tenant_id",
    "user_id",
    "branch_id",
    "loan_id",
    "renewal_date",
    "previous_amount",
    "renewed_amount",
    "renewal_tenure",
    "renewal_interest_rate",
    "renewal_fee",
    "approved_by",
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

  //  const loan=await getLoanByTenantIdAndBranchIdAndUserIdAndLoanId(details.tenant_id,details.branch_id,details.user_id,details.loan_id)

  // if(loan.length==0) throw new AppError("LoanId not found",404)

  await tenantValidation.getTenantValidation(details.tenant_id);
  await userValidation.getUserValidation(details.user_id);
  await tenantValidation.getBranchValidation(details.branch_id);
  await loanValidation.getLoanValidation(details.loan_id);
};

const deleteRenewalValidation = async (renewal_id) => {
  await getRenewalValidation(renewal_id);
};

module.exports = {
  addRenewalValidation,
  updateRenewalValidation,
  deleteRenewalValidation,
  getRenewalValidation,
};

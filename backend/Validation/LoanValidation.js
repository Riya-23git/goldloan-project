const { AppError } = require("../Logics/AppError");
const goldService = require("../Service/GoldService");
const tenantValidation = require("./TenantValidation");
const userValidation = require("./UserValidation");
const customerValidation = require("./CustomerValidation");
const goldValidation = require("./GoldValidation");
const loan_goldService = require("../Service/Loan_GoldService");
const { getLoan } = require("../Service/LoanService");
const {
  getCustomerByTenantIdAndBranchIdAndUseerIdAndCustomerId,
} = require("../Service/CustomerService");

const loanStatus = ["P", "A", "R","RN","O"];
const addLoanValidation = async (details) => {
  // console.log(details);

  const requiredFields = [
    "tenant_id",
    "user_id",
    "branch_id",
    "customer_id",
    "loan_amount",
    "loan_tenure",
    "interest_rate",
    "gold_ids",
    "created_by",
    'scheme_details'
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

  // const customer=await getCustomerByTenantIdAndBranchIdAndUseerIdAndCustomerId(details.tenant_id,details.branch_id,details.user_id,details.customer_id)

  // if(customer.length==0) throw new AppError("Customer not exits",404)
  await tenantValidation.getTenantValidation(details.tenant_id);
  await userValidation.getUserValidation(details.user_id);
  await tenantValidation.getBranchValidation(details.branch_id);
  await customerValidation.getCustomerValidation(details.customer_id);

  if (!loanStatus.includes(details.loan_status))
    throw new AppError("LoanStatus Invalid", 400);

  for (const id of details.gold_ids) {
    await goldValidation.getGoldValidation(id);
  }

  for (const id of details.gold_ids) {
    const loan_gold = await loan_goldService.getLoanByGoldId(id);
    if (loan_gold.length > 0)
      throw new AppError(`GoldId ${id} already exists`, 404);
  }
};

const getLoanValidation = async (loan_id) => {
  if (!loan_id) throw new AppError("LoanId Required", 400);
  const loan = await getLoan(loan_id);
  if (loan.length == 0) throw new AppError("Loan Does Not Exists");
};

const updateLoanValidation = async (loan_id, details) => {
  await getLoanValidation(loan_id);

  const requiredFields = [
    "tenant_id",
    "user_id",
    "branch_id",
    "customer_id",
    "loan_amount",
    "loan_tenure",
    "interest_rate",
    "loan_status",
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

  // const customer=await getCustomerByTenantIdAndBranchIdAndUseerIdAndCustomerId(details.tenant_id,details.branch_id,details.user_id,details.customer_id)

  // if(customer.length==0) throw new AppError("Customer not exits",404)

  await tenantValidation.getTenantValidation(details.tenant_id);
  await userValidation.getUserValidation(details.user_id);
  await tenantValidation.getBranchValidation(details.branch_id);
  await customerValidation.getCustomerValidation(details.customer_id);

  if (details.loan_status && !loanStatus.includes(details.loan_status))
    throw new AppError("LoanStatus Invalid", 400);
};

const updateLoanStatusAndLoanDateValidation = async (loan_id, details) => {
  await getLoanValidation(loan_id);

  const requiredFields = [
    "tenant_id",
    "user_id",
    "branch_id",
    "customer_id",
    "loan_status",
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

  // const customer=await getCustomerByTenantIdAndBranchIdAndUseerIdAndCustomerId(details.tenant_id,details.branch_id,details.user_id,details.customer_id)

  // if(customer.length==0) throw new AppError("Customer not exits",404)

  await tenantValidation.getTenantValidation(details.tenant_id);
  await userValidation.getUserValidation(details.user_id);
  await tenantValidation.getBranchValidation(details.branch_id);
  await customerValidation.getCustomerValidation(details.customer_id);

  if (details.loan_status && !loanStatus.includes(details.loan_status))
    throw new AppError("LoanStatus Invalid", 400);
};

const deleteLoanValidation = async (loan_id) => {
  await getLoanValidation(loan_id);
};

const deleteLoanGoldByGoldId = async (gold_id) => {
  const result = await loan_goldService.getLoanByGoldId(gold_id);
  if (result.length == 0) throw new AppError("GoldId not found", 400);
};

module.exports = {
  addLoanValidation,
  getLoanValidation,
  updateLoanValidation,
  deleteLoanValidation,
  deleteLoanGoldByGoldId,
  updateLoanStatusAndLoanDateValidation,
};

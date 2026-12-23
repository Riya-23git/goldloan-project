const { AppError } = require("../Logics/AppError");
const {
  getCustomerByEmailOrPhoneNumber,
  getCustomer,
  getCustomerByEmailExcludeCustomerId,
  getCustomerByPhoneNumberExcludeCustomerId,
  getCustomerByCustomerIdAndTenantId,
  getCustomerByPhoneNumber,
  getCustomerByEmail,
  getCustomerByAadharNumberAndTenantId,
} = require("../Service/CustomerService");
const userValidation = require("./UserValidation");
const userService = require("../Service/UserService");
const tenantValidation = require("./TenantValidation");

const addCustomerValidation = async (details) => {
  // console.log(details);

  const requiredFields = [
    "tenant_id",
    "user_id",
    "branch_id",
    "first_name",
    "last_name",
    "gender",
    "phone_number",
    "pincode",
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

  // const user=await userService.getUserByTenantIdAndBranchIdAndUserId(details.tenant_id,details.branch_id,details.user_id)

  // if(user.length==0) throw new AppError("User not Exists",404)

  await tenantValidation.getTenantValidation(details.tenant_id);
  await userValidation.getUserValidation(details.user_id);
  await tenantValidation.getBranchValidation(details.branch_id);

  if (details.phone_number === details.alternate_phone_number) {
    throw new AppError("Two Mobile Numbers Same", 400);
  }

  await getCustomerByPhoneNumber(details.phone_number);

  if (details.alter_phone_number !== null) {
    await getCustomerByPhoneNumber(details.alter_phone_number);
  }

  if (details.email) {
    const customerEmail = await getCustomerByEmail(details.email);
    if (customerEmail.length > 0)
      throw new AppError("Email already exists", 409);
  }
};

const getCustomerValidation = async (customer_id) => {
  if (!customer_id) throw new AppError("CustomerId is required", 400);
  await getCustomer(customer_id);
};

const getCustomerByAadharNumberAndTenantIdValidation = async (
  aadhar_card_number,
  tenant_id
) => {
  if (!tenant_id || !aadhar_card_number)
    throw new AppError("Aadhar and TentantId is required", 400);
  await tenantValidation.getTenantValidation(tenant_id);
  const customer = await getCustomerByAadharNumberAndTenantId(
    aadhar_card_number,
    tenant_id
  );
};

const getCustomerByCustomerIdAndTenantIdValidation = async (
  tenant_id,
  branch_id,
  customer_id,
  loan_id
) => {
  // console.log(customer_id, tenant_id);
  if (!tenant_id || !branch_id || !customer_id || !loan_id)
    throw new AppError("CustomerId and tenantId is required", 400);
};

const updateCustomerValidation = async (customer_id, details) => {
  await getCustomerValidation(customer_id);

  const requiredFields = [
    "tenant_id",
    "user_id",
    "branch_id",
    "first_name",
    "last_name",
    "gender",
    "phone_number",
    "pincode",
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

  await tenantValidation.getTenantValidation(details.tenant_id);
  await userValidation.getUserValidation(details.user_id);
  await tenantValidation.getBranchValidation(details.branch_id);

  if (details.phone_number === details.alternate_phone_number) {
    throw new AppError("Two Mobile Numbers Same", 400);
  }

  await getCustomerByPhoneNumberExcludeCustomerId(
    customer_id,
    details.phone_number
  );

  if (
    details.alter_phone_number !== null &&
    details.alter_phone_number !== ""
  ) {
    console.log("Validating alternate phone number...");
    await getCustomerByPhoneNumberExcludeCustomerId(
      customer_id,
      details.alter_phone_number
    );
  }

  const user2 = await getCustomerByEmailExcludeCustomerId(
    customer_id,
    details.email || null
  );

  if (user2.length > 0) {
    throw new AppError("Email already exists", 409); // Ensure correct error code
  }
};

const deleteCustomerValidation = async (customer_id) => {
  await getCustomerValidation(customer_id);
};

module.exports = {
  addCustomerValidation,
  updateCustomerValidation,
  deleteCustomerValidation,
  getCustomerValidation,
  getCustomerByCustomerIdAndTenantIdValidation,
  getCustomerByAadharNumberAndTenantIdValidation,
};

const { AppError } = require("../Logics/AppError");
const {
  getBranch,
  getBranchByTenantIdAndBranchName,
  getBranchByEmailOrPhoneNumber,
  getBranchByTenantIdAndBranchId,
  getExcludedBranchByTenantIdAndBranchName,
} = require("../Service/BranchService");
const tenantValidate = require("./TenantValidation");
const passwordHash = require("../Logics/PasswordHash");
const { getTenant } = require("../Service/TenantService");

const addBranchValidation = async (details) => {
  const requiredFields = [
    "tenant_id",
    "branch_name",
    "branch_code",
    "address",
    "state",
    "city",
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
  // const tenant=await getTenant(details.tenant_id)
  // if(tenant.length==0) throw new AppError("TenantId not exists",404)
  await tenantValidate.getTenantValidation(details.tenant_id);

  const branch1 = await getBranchByTenantIdAndBranchName(
    details.tenant_id,
    details.branch_name
  );
  if (branch1.length > 0)
    throw new AppError("tenant_id and name Already Exists", 404);

  const branch2 = await getBranchByEmailOrPhoneNumber(
    details.email,
    details.phone || details.phone_number
  );
  if (branch2.length > 0)
    throw new AppError("Email And Phonenumber Already Exists", 409);
};

const getBranchValidation = async (branch_id) => {
  if (!branch_id) throw new AppError("BranchId is required", 400);
  const Branch = await getBranch(branch_id);
  if (Branch.length == 0) throw new AppError("Branch not exists", 404);
};

const getTenantAndBranchValidation = async (tenant_id, branch_id) => {
  if (!branch_id) throw new AppError("BranchId is required", 400);
  const branch1 = await getBranchByTenantIdAndBranchId(tenant_id, branch_id);
  if (branch1.length == 0)
    throw new AppError("tenant_id Or branch_id Not Exists", 404);
};

const updateBranchValidation = async (branch_id, details) => {
  await getBranchValidation(branch_id);
  const requiredFields = [
    "tenant_id",
    "branch_name",
    "branch_code",
    "address",
    "state",
    "city",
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

  const tenant = await getTenant(details.tenant_id);
  if (tenant.length == 0) throw new AppError("TenantId not exists", 404);

  // const Branch1=await getBranchByEmailAndPhoneNumberExcludeBranchId(details.email,details.phone_number,branch_id)
  // if(Branch1.length>0) throw new AppError("Email Or phonenumber already exists",409)

  const Branch2 = await getExcludedBranchByTenantIdAndBranchName(
    details.tenant_id,
    details.branch_name,
    branch_id
  );
  if (Branch2.length > 0)
    throw new AppError("TenantId And Branchname Already exists", 404);
};

const deleteBranchValidation = async (branch_id) => {
  await getBranchValidation(branch_id);
};

const getAllBranchByTenantIdValidation = async (tenant_id) => {
  if (!tenant_id) throw new AppError("TenantId is required", 400);
  const tenant = await getTenant(tenant_id);
  if (tenant.length == 0) throw new AppError("Tenant not found", 404);
};

module.exports = {
  addBranchValidation,
  getBranchValidation,
  updateBranchValidation,
  deleteBranchValidation,
  getAllBranchByTenantIdValidation,
  getTenantAndBranchValidation,
};

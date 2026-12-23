const {AppError} = require("../Logics/AppError");
const { getGold } = require("../Service/GoldService");
const tenantValidation = require("./TenantValidation");
const userValidation = require("./UserValidation");
const userService = require("../Service/UserService");

const addGoldValidation = async (details, gold_image) => {
  // console.log(details, gold_image);
  const requiredFields = [
    "tenant_id",
    "user_id",
    "branch_id",
    "weight",
    "quantity",
    "purity",
    "referred_by",
    "gold_rate",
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

  // if (gold_image == null) throw new AppError("Gold Image is required", 400);

  // const user=await userService.getUserByTenantIdAndBranchIdAndUserId(details.tenant_id,details.branch_id,details.user_id)

  // if(user.length==0) throw new AppError("User not Exists",404)

  await tenantValidation.getTenantValidation(details.tenant_id);
  await userValidation.getUserValidation(details.user_id);
  await tenantValidation.getBranchValidation(details.branch_id);
};

const getGoldValidation = async (gold_id) => {
  if (!gold_id) throw new AppError("GoldId not found", 400);
  await getGold(gold_id);
};

const updateGoldValidation = async (gold_id, details, gold_image) => {
  await getGoldValidation(gold_id);
  const requiredFields = [
    "tenant_id",
    "user_id",
    "branch_id",
    "weight",
    "gross_weight",
    "stone_weight",
    "percentage_deduction",
    "purity",
    "quantity",
    "referred_by",
    "gold_rate",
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

  // if (gold_image == null) throw new AppError("Gold Image is required",400);

  // const user=await userService.getUserByTenantIdAndBranchIdAndUserId(details.tenant_id,details.branch_id,details.user_id)

  // if(user.length==0) throw new AppError("User not Exists",404)
  await tenantValidation.getTenantValidation(details.tenant_id);
  await userValidation.getUserValidation(details.user_id);
  await tenantValidation.getBranchValidation(details.branch_id);
};

const deleteGoldValidation = async (gold_id) => {
  await getGoldValidation(gold_id);
};

module.exports = {
  addGoldValidation,
  getGoldValidation,
  updateGoldValidation,
  deleteGoldValidation,
};

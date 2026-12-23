const {AppError} = require("../Logics/AppError");
const {
  getUser,
  getUserByTenantIdAndFullname,
  getUserByEmailAndPhoneNumber,
  isUserIdExists,
  getUserByTenantIdAndBranchIdAndUsername,
  getUserByTenantIdAndUserName,
} = require("../Service/UserService");
const passwordHash = require("../Logics/PasswordHash");
const { getTenant } = require("../Service/TenantService");
const { getBranch } = require("../Service/BranchService");

const addUserValidation = async (details) => {
  const requiredFields = [
    // "tenant_id",
    // "branch_id",
    // "full_name",
    // "email",
    "phone_number",
    "role",
    // "status",
    // "password_hash",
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

  // getTenant returns a single object or null (not an array). Reading
  // `.length` on null threw a 500 "Cannot read properties of null"; this now
  // gives a clear 400/404 instead — which is what surfaces to the user as a
  // failed add when tenant_id is missing or wrong.
  if (details.tenant_id == null) {
    throw new AppError("Missing required field: tenant_id", 400);
  }
  const tenant = await getTenant(details.tenant_id);
  if (!tenant) throw new AppError("TenantId not exists", 404);

  // const branch = await getBranch(details.tenant_id);
  // if (branch.length == 0) throw new AppError("BranchId not exists", 404);

  // const user1 = await getUserByTenantIdAndBranchIdAndUsername(
  //   details.tenant_id,
  //   details.branch_id,
  //   details.full_name
  // );
  // if (user1.length > 0)
  //   throw new AppError("Username is already exists", 404);

  // const user2 = await getUserByEmailAndPhoneNumber(
  //   details.email,
  //   details.phone_number
  // );
  // if (user2.length > 0)
  //   throw new AppError("Email and phonenumber already exists", 409);
};

const loginValidation = async (details) => {
  const user = await getUserByTenantIdAndFullname(
    details.full_name,
    details.tenant_id
  );
  if (user.length === 0) throw new AppError("User not found", 404);

  if (details.full_name == null || details.password == null)
    throw new AppError("Username and password required", 400);

  // const user=await getUserByTenantIdAndUsername(details.tenant_id,details.full_name)
};

/**
 * 🐛 FIXED. This previously read:
 *
 *     const password2 = passwordHash.decryptPassword(dbPassword);
 *     if (userPassword != password2) throw ...
 *
 * Two bugs in three lines:
 *
 *   1. decryptPassword no longer exists — PasswordHash.js was migrated from
 *      reversible AES to bcrypt and this call site was missed. It threw
 *      TypeError, so this validator always failed.
 *
 *   2. Even with the old code it was conceptually wrong going forward: bcrypt
 *      is a ONE-WAY hash. There is no decrypting it and comparing strings.
 *      You verify by hashing the candidate with the stored salt, which is
 *      what bcrypt.compare does.
 *
 * Also note the plain `!=` comparison was not constant-time. comparePassword
 * delegates to bcrypt.compare, which is.
 */
const isMatch = async (userPassword, dbPassword) => {
  const ok = await passwordHash.comparePassword(userPassword, dbPassword);
  if (!ok) throw new AppError("Email and password invalid", 404);
  return;
};

const getUserValidation = async (user_id) => {
  if (!user_id) throw new AppError("UserId is required", 400);
  const user = await getUser(user_id);
  if (user.length == 0) throw new AppError("User not exists", 404);
};

const updateUserValidation = async (user_id, details) => {
  console.log('user_id:',user_id,details)
  await getUserValidation(user_id);

  const requiredFields = [
    "tenant_id",
    "email",
    "phone_number",
    "role",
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
  console.log('tenant:',tenant)
  if (tenant.length == 0) throw new AppError("TenantId not exists", 404);

  // const user1 = await getUserByEmailAndPhoneNumberExcludeUserId(
  //   details.email,
  //   details.phone_number,
  //   user_id
  // );
  // if (user1.length > 0)
  //   throw new AppError("Email or phonenumber already exists",404);

  const user2 = await getUserByTenantIdAndUserName(
    details.tenant_id,
    details.username
  );
  if (user2.length == 0) throw new AppError("Tenantid and username not exists or Inactive ",404);

  if (user2[0].username !== details.username)
    throw new AppError("Cannot change a username", 404);
};

const deleteUserValidation = async (user_id) => {
  await getUserValidation(user_id);
};

const getAllUserByTenantIdValidation = async (tenant_id) => {
  if (!tenant_id) throw new AppError("Tenant_id is required", 400);
  const tenant = await getTenant(tenant_id);
  if (tenant.length == 0) throw new AppError("Tenant not exists", 404);
};

module.exports = {
  addUserValidation,
  loginValidation,
  isMatch,
  getUserValidation,
  updateUserValidation,
  deleteUserValidation,
  getAllUserByTenantIdValidation,
};

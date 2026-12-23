const userService = require("../Service/UserService");

const passwordHash = require("../Logics/PasswordHash");
const { AppError } = require("../Logics/AppError");
const userValidate = require("../Validation/UserValidation");
const logger = require("../utils/Logger");

const addUser = async (req, res, next) => {
  let details = req.body;
  //console.log(details)
  try {
    if (!details.password) {
      throw new AppError("Password is required", 400);
    }
    details.password_hash = await passwordHash.hashPassword(details.password);
    await userValidate.addUserValidation(details);
    const result = await userService.addUser(details,req);
    logger.info("User Added Successfully");
    res.status(200).send({
      success: true,
      data: Number(result.insertId),
    });
  } catch (err) {
    next(err);
  }
};

// const loginUser = async (req, res, next) => {
//   let details = req.body;
//   //console.log(details)
//   try {
//     await userValidate.loginValidation(details);
//     // const result = await userService.loginUser(details.full_name);
//     // await userValidate.isMatch(details.password,result[0].password_hash)

//     const user = await userService.login(details.full_name, details.password);
//     logger.info("User Loggedin Successfully");
//     res.status(200).send({ success: true, data: user });
//   } catch (err) {
//     next(err);
//   }
// };

const getAllUser = async (req, res, next) => {
  try {
    const results = await userService.getAllUser();
    logger.info("getAllUser Fetched Successfully");
    res.status(200).send({ success: true, data: results });
  } catch (err) {
    next(err);
  }
};

const getUser = async (req, res, next) => {
  const { user_id } = req.params;
  try {
    await userValidate.getUserValidation(user_id);
    const result = await userService.getUser(user_id);
    logger.info("getUser Fetched Successfully");
    res.status(200).send({ success: true, data: result });
  } catch (err) {
    next(err);
  }
};

const getUserByTenantIdAndUserName = async (req, res, next) => {
  const { tenant_id, username } = req.params;
  try {
    const result = await userService.getUserByTenantIdAndUserName(
      tenant_id,
      username
    );
    //console.log(result)
    logger.info("getUserByTenantIdAndUserName Fetched Successfully");
    res.status(200).send({ success: true, data: result });
  } catch (err) {
    next(err);
  }
};

const getAllUserByTenantIdAndBranchId = async (req, res, next) => {
  const { tenant_id, branch_id } = req.params;
  try {
    const result = await userService.getAllUserByTenantIdAndBranchId(
      tenant_id,
      branch_id
    );
    //console.log(result)
    logger.info("getAllUserByTenantIdAndBranchId Fetched Successfully");
    res.status(200).send({ success: true, data: result });
  } catch (err) {
    next(err);
  }
};

const sessionActivityLogin = async (req, res, next) => {
  let details = req.body;
  try {
    await userValidate.getUserValidation(details.user_id);
    const result = await userService.sessionActivityLogin(details);
    logger.info("sessionActivityLogin Loggedin Successfully");
    res.status(200).send({ success: true, data: Number(result.insertId) });
  } catch (err) {
    next(err);
  }
};

const sessionActivityLogout = async (req, res, next) => {
  let details = req.body;
  try {
    await userValidate.getUserValidation(details.user_id);
    const result = await userService.sessionActivityLogout(details);
    logger.info("sessionActivityLogin Loggedout Successfully");
    res.status(200).send({ success: true, data: Number(result.insertId) });
  } catch (err) {
    next(err);
  }
};

const updateUser = async (req, res, next) => {
  const { user_id } = req.params;
  const details = req.body;

  try {
    await userValidate.updateUserValidation(user_id, details);
    await userService.updateUser(user_id, details);
    logger.info("User Updated Successfully");
    res.status(200).send({ success: true, data: "User Updated Succesfully" });
  } catch (err) {
    next(err);
  }
};

const deleteUser = async (req, res, next) => {
  const { user_id } = req.params;

  try {
    await userValidate.deleteUserValidation(user_id);
    await userService.deleteUser(user_id);
    logger.info("User Deleted Successfully");
    res.status(200).send({ success: true, data: "User Deleted Succesfully" });
  } catch (err) {
    next(err);
  }
};

const getAllUserByTenantId = async (req, res, next) => {
  const { tenant_id } = req.params;
  try {
    await userValidate.getAllUserByTenantIdValidation(tenant_id);
    const results = await userService.getAllUserByTenantId(tenant_id);
    logger.info("getAllUserByTenantId Fetched Successfully");
    res.status(200).send({ success: true, data: results });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  addUser,
  getAllUser,
  getUser,
  updateUser,
  deleteUser,
  // loginUser,
  sessionActivityLogin,
  sessionActivityLogout,
  getAllUserByTenantId,
  getUserByTenantIdAndUserName,
  getAllUserByTenantIdAndBranchId,
};

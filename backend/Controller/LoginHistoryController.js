const loginHistoryService = require("../Service/LoginHistoryService");
// const loginHistoryValidation = require("../Validation/LoginHistoryValidation");
const logger = require("../utils/Logger");

const addLoginHistory = async (req, res, next) => {
  const details = req.body;

  try {
    // await loginHistoryValidation.addLoginHistoryValidation(details);

    const result = await loginHistoryService.addLoginHistory(details);
    logger.info("Login History Added Successfully");

    res.status(200).send({
      success: true,
      data: Number(result.insertId),
    });
  } catch (err) {
    next(err);
  }
};

const getAllLoginHistory = async (req, res, next) => {
  try {
    const results = await loginHistoryService.getAllLoginHistory();
    logger.info("getAllLoginHistory Fetched Successfully");

    res.status(200).send({
      success: true,
      data: results,
    });
  } catch (err) {
    next(err);
  }
};

const getLoginHistoryByUserId = async (req, res, next) => {
  const { user_id } = req.params;

  try {
    // await loginHistoryValidation.getLoginHistoryValidation(user_id);

    const results =
      await loginHistoryService.getLoginHistoryByUserId(user_id);

    logger.info("getLoginHistoryByUserId Fetched Successfully");

    res.status(200).send({
      success: true,
      data: results,
    });
  } catch (err) {
    next(err);
  }
};

const getLoginHistoryByTenantId = async (req, res, next) => {
  const { tenant_id } = req.params;

  try {
    // await loginHistoryValidation.getLoginHistoryValidation(tenant_id);

    const results =
      await loginHistoryService.getLoginHistoryByTenantId(tenant_id);

    logger.info("getLoginHistoryByTenantId Fetched Successfully");

    res.status(200).send({
      success: true,
      data: results,
    });
  } catch (err) {
    next(err);
  }
};

const logoutLoginHistory = async (req, res, next) => {
  const { session_id } = req.params;

  try {
    // await loginHistoryValidation.logoutValidation(session_id);

    await loginHistoryService.logoutLoginHistory(session_id);

    logger.info("Logout Updated Successfully");

    res.status(200).send({
      success: true,
      data: "Logout Updated Successfully",
    });
  } catch (err) {
    next(err);
  }
};

const deleteLoginHistory = async (req, res, next) => {
  const { log_id } = req.params;

  try {
    // await loginHistoryValidation.deleteLoginHistoryValidation(log_id);

    await loginHistoryService.deleteLoginHistory(log_id);

    logger.info("Login History Deleted Successfully");

    res.status(200).send({
      success: true,
      data: "Login History Deleted Successfully",
    });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  addLoginHistory,
  getAllLoginHistory,
  getLoginHistoryByUserId,
  getLoginHistoryByTenantId,
  logoutLoginHistory,
  deleteLoginHistory,
};

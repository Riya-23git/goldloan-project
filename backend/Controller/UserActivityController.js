const userActivityService = require("../Service/UserActivityService");
// const userActivityValidation = require("../Validation/UserActivityValidation");
const logger = require("../utils/Logger");

const addUserActivity = async (req, res, next) => {
  const details = req.body;

  try {
    // await userActivityValidation.addUserActivityValidation(details);

    const result = await userActivityService.addUserActivity(details);
    logger.info("User Activity Added Successfully");

    res.status(200).send({
      success: true,
      data: Number(result.insertId),
    });
  } catch (err) {
    next(err);
  }
};

const getAllUserActivity = async (req, res, next) => {
  try {
    const results = await userActivityService.getAllUserActivity();
    logger.info("getAllUserActivity Fetched Successfully");

    res.status(200).send({
      success: true,
      data: results,
    });
  } catch (err) {
    next(err);
  }
};

const getUserActivityByUserId = async (req, res, next) => {
  const { user_id } = req.params;

  try {
    // await userActivityValidation.getUserActivityValidation(user_id);

    const results =
      await userActivityService.getUserActivityByUserId(user_id);

    logger.info("getUserActivityByUserId Fetched Successfully");

    res.status(200).send({
      success: true,
      data: results,
    });
  } catch (err) {
    next(err);
  }
};

const logoutUserActivity = async (req, res, next) => {
  const { session_id } = req.params;

  try {
    // await userActivityValidation.logoutValidation(session_id);

    await userActivityService.logoutUserActivity(session_id);

    logger.info("User Logout Updated Successfully");

    res.status(200).send({
      success: true,
      data: "Logout Updated Successfully",
    });
  } catch (err) {
    next(err);
  }
};

const deleteUserActivity = async (req, res, next) => {
  const { session_id } = req.params;

  try {
    // await userActivityValidation.deleteUserActivityValidation(session_id);

    await userActivityService.deleteUserActivity(session_id);

    logger.info("User Activity Deleted Successfully");

    res.status(200).send({
      success: true,
      data: "User Activity Deleted Successfully",
    });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  addUserActivity,
  getAllUserActivity,
  getUserActivityByUserId,
  logoutUserActivity,
  deleteUserActivity,
};

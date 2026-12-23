const statusTypeSubService = require("../Service/StatusTypeSubService");
const statusTypeService = require("../Service/StatusTypeService");
const statusTypeSubValidation = require("../Validation/StatusTypeSubValidation");
const {AppError} = require("../Logics/AppError");
const logger = require("../utils/Logger");

const addStatusTypeSub = async (req, res, next) => {
  const { status_type, tenant_id } = req.params;
  const details = req.body;

  try {
    await statusTypeSubValidation.addStatusTypeSubValidation(
      status_type,
      tenant_id,
      details
    );

    const statusTypeId =
      await statusTypeService.getStatusTypeIdByStatusTypeAndTenantId(
        status_type,
        tenant_id
      );

    console.log("validation done");
    const isStatusExists =
      await statusTypeSubService.getStatusTypeSubByStatusTypeIdAndStatusTypeSub(
        statusTypeId[0].status_type_id,
        details.status_type_sub,
        tenant_id
      );

    //console.log("isStatusExists", isStatusExists);
    if (isStatusExists.length > 0)
      return next(new AppError(`${status_type} Already Exists`, 409));

    const result = await statusTypeSubService.addStatusTypeSub(
      statusTypeId[0].status_type_id,
      tenant_id,
      details
    );
    if (result)
      logger.info("StatusTypeSub Added Successfully")
      return res.status(200).send({
        success: true,
        data: result.toString(),
      });
  } catch (err) {
    next(err);
  }
};

const getAllStatusTypeSubByStatusTypeAndTenantId = async (req, res,next) => {
  const { tenant_id, status_type } = req.params;

  try {
    await statusTypeSubValidation.getAllStatusTypeSubByStatusTypeAndTenantIdValidation(
      status_type,
      tenant_id
    );
    const statusTypeId =
      await statusTypeService.getStatusTypeIdByStatusTypeAndTenantId(
        status_type
      );
    const results = await statusTypeSubService.getStatusTypeSub(
      tenant_id,
      statusTypeId[0].status_type_id
    );
    logger.info("getAllStatusTypeSubByStatusTypeAndTenantId Fetched Successfully")
    res.status(200).send(results);
  } catch (err) {
    next(err);
  }
};

const getStatusTypeSubByStatusTypeSubIdAndTenantId = async (req, res,next) => {
  const { status_type_sub_id, tenant_id } = req.params;

  try {
    await statusTypeSubValidation.getStatusTypeSubByStatusTypeSubIdAndTenantIdValidation(
      tenant_id,
      status_type_sub_id
    );
    const results =
      await statusTypeSubService.getStatusTypeSubByStatusTypeSubIdAndTenantId(
        tenant_id,
        status_type_sub_id
      );
      logger.info("getStatusTypeSubByStatusTypeSubIdAndTenantId Fetched Successfully")
    res.status(200).send(results);
  } catch (err) {
    next(err);
  }
};

const updateStatusTypeSub = async (req, res,next) => {
  const { status_type_sub_id, tenant_id } = req.params;
  const details = req.body;
  try {
    await statusTypeSubValidation.updateStatusTypeSubValidation(
      status_type_sub_id,
      details,
      tenant_id
    );
    // const statusTypeSub =
    //   await statusTypeSubService.getAllStatusTypeSubByStatusTypeIdAndTenantId(
    //     tenant_id,
    //     status_type_sub_id
    //   );
    //console.log(statusTypeSub);
    // if(statusTypeSub[0].status_type_sub===details.status_type_sub) throw new AppError('StatusTypeSubject Already Exists',404)
    const result = await statusTypeSubService.updateStatusTypeSub(
      tenant_id,
      details
    );
    logger.info("StatusTypeSub updated Successfully")
    res.status(200).send({ success: true });
  } catch (err) {
    next(err);
  }
};

const deleteStatusTypeSub = async (req, res,next) => {
  const { status_type_sub_id, tenant_id } = req.params;
  await statusTypeSubValidation.getStatusTypeSubByStatusTypeSubIdAndTenantIdValidation(
    tenant_id,
    status_type_sub_id
  );
  try {
    const result = await statusTypeSubService.deleteStatusTypeSub(
      tenant_id,
      status_type_sub_id
    );
    logger.info("StatusTypeSub Deleted Successfully")
    res.status(200).send({ success: true });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  addStatusTypeSub,
  getAllStatusTypeSubByStatusTypeAndTenantId,
  getStatusTypeSubByStatusTypeSubIdAndTenantId,
  updateStatusTypeSub,
  deleteStatusTypeSub,
};

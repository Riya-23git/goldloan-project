const {AppError} = require("../Logics/AppError");
const statusTypeService = require("../Service/StatusTypeService");
const statausTypeValidation=require('../Validation/StatusTypeValidation')
const logger = require("../utils/Logger");

const addStatusType = async (req, res, next) => {
  const details = req.body;

  try {
    await statausTypeValidation.addStatusTypeValidation(details)
    const result = await statusTypeService.addStatusType(
     details
    );
    if(result)
      {
        logger.info("StatusType Added Successfully")
        return res.status(201).send({message:"StatusType created",statusType_id: JSON.stringify(Number(result))})
      } 
  } catch (err) {
    throw new AppError(err.message,404)
  }
};

const getAllStatusTypesByTenantId = async (req, res) => {
    const {tenant_id}=req.params
  try {
    await statausTypeValidation.getAllStatusTypeByTenantIdValidation(tenant_id)
    const results = await statusTypeService.getAllStatusTypeByTenantId(tenant_id);
    logger.info("getAllStatusTypesByTenantId Fetched Successfully")
    res.status(200).send(results);
  } catch (err) {
    throw new AppError(err.message,404)
  }
};

const getStatusTypeByTenantId = async (req, res) => {
  const { status_type_id,tenant_id } = req.params;
  try {
    await statausTypeValidation.getStatusTypeValidation(tenant_id, statusType_id)
    const results = await statusTypeService.getStatusTypeByStatusTypeIdAndTenantId(status_type_id,tenant_id);
    logger.info("getStatusTypeByTenantId Fetched Successfully")
    res.status(200).send(results);
  } catch (err) {
    throw new AppError(err.message,404)
  }
};
const getStatusTypeIdByStatustype = async (req, res) => {
  const { status_type } = req.params;
  try {
    await statausTypeValidation.getStatusTypeIdByStatusTypeValidation(status_type)
    const results = await statusTypeService.getStatusTypeIdByStatustype(status_type);
    logger.info("getStatusTypeIdByStatustype Fetched Successfully")
    res.status(200).send(results);
  } catch (err) {
    throw new AppError(err.message,404)
  }
};

const updateStatusTypeByTenantId = async (req, res) => {
    const details=req.body
    const {status_type_id}=req.pararms
  try {
    await statausTypeValidation.updateStatusTypeByTenantIdValidation(status_type_id,details)
    const result = await statusTypeService.updateStatusTypeByTenantId(status_type_id,details)
    logger.info("StatusType updated Successfully")
    res.status(200).send({ message: "StatusType updated Successfully" });
  } catch (err) {
    throw new AppError(err.message,404)
  }
};

const deleteStatusTypeByTenantId = async (req, res) => {
    const {status_type_id,tenant_id}=req.pararms
  try {
    await statausTypeValidation.deleteStatusTypeByTenantIdValidation(status_type_id,tenant_id)
    const result = await statusTypeService.deleteStatusTypeByStatusTypeIdAndTenantId(id,tenant_id);
    logger.info("StatusType Deleted Successfully")
    res.status(200).send({ message: "StatusType Deleted Successfully" });
  } catch (err) {
    throw new AppError(err.message,404)
  }
};



module.exports = {
  addStatusType,
  getAllStatusTypesByTenantId,
  getStatusTypeByTenantId,
  updateStatusTypeByTenantId,
  deleteStatusTypeByTenantId,
  getStatusTypeIdByStatustype
};

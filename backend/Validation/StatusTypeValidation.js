const {AppError} = require("../Logics/AppError");
const tenantValidation = require("../Validation/TenantValidation");
const statusTypeService = require("../Service/StatusTypeService");

const addStatusTypeValidation = async (details) => {
  const requiredFields = ["status_type", "tenant_id"];

  const missingFields = requiredFields.filter(
    (field) => details[field] == null
  );

  if (missingFields.length > 0) {
    throw new AppError(
      `Missing required fields: ${missingFields.join(", ")}`,
      400
    );
  }
};

const getStatusTypeValidation = async (tenant_id, statusType_id) => {
  if (!statusType_id) throw new AppError("StatustypeId Required",400);
  if (!tenant_id) throw new AppError("TenantId Required",400);
  await tenantValidation.getTenantValidation(tenant_id);
  await statusTypeService.getStatusTypeByStatusTypeIdAndTenantId(statusType_id,tenant_id);
};
const getStatusTypeIdByStatusTypeValidation = async (statusType) => {
  if (!statusType) throw new AppError("StatusType Required",400);
};

const getAllStatusTypeByTenantIdValidation = async (tenant_id) => {
  if (!tenant_id) throw new AppError("TenantId Required",400);
  await tenantValidation.getTenantValidation(tenant_id);
};

//getStatusByStatusType no need of tenant_id
const getStatusByStatusTypeAndTenantIdValidation = async (
  status_type,tenant_id=1
) => {
  const requiredFields = ["status_type", "tenant_id"];

  const missingFields = requiredFields.filter(
    (field) => details[field] == null
  );

  if (missingFields.length > 0) {
    throw new AppError(
      `Missing required fields: ${missingFields.join(", ")}`,
      400
    );
  }

  const result = await statusTypeService.getStatusTypeIdByStatusTypeAndTenantId(
    status_type
  );
  if (result.length == 0) throw new AppError("Status type not exists", 404);
};

const updateStatusTypeByTenantIdValidation = async (id, details) => {
  const requiredFields = ["status_type", "tenant_id"];

  const missingFields = requiredFields.filter(
    (field) => details[field] == null
  );

  if (missingFields.length > 0) {
    throw new AppError(
      `Missing required fields: ${missingFields.join(", ")}`,
      400
    );
  }

  const result = await statusTypeService.getStatusTypeByStatusTypeIdAndTenantId(
    id,
    details.tenant_id
  );
};

const deleteStatusTypeByTenantIdValidation = async (id,tenant_id) => {
  await statusTypeService.getStatusTypeByStatusTypeIdAndTenantId(id,tenant_id)
};

module.exports = {
  addStatusTypeValidation,
  getStatusTypeValidation,
  getAllStatusTypeByTenantIdValidation,
  getStatusByStatusTypeAndTenantIdValidation,
  updateStatusTypeByTenantIdValidation,
  deleteStatusTypeByTenantIdValidation,
  getStatusTypeIdByStatusTypeValidation
};

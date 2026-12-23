const {AppError} = require("../Logics/AppError");
const tenantValidation = require("../Validation/TenantValidation");
const statusTypeSubService = require("../Service/StatusTypeSubService");
const statusTypeService = require("../Service/StatusTypeService");
const statusTypeValidation = require("../Validation/StatusTypeValidation");

const addStatusTypeSubValidation = async (status_type, tenant_id, details) => {
  // console.log(details, status_type, tenant_id);

  const requiredFields = ["status_type_sub", "status_type_sub_ref"];

  const missingFields = requiredFields.filter(
    (field) => details[field] == null
  );

  if (missingFields.length > 0) {
    throw new AppError(
      `Missing required fields: ${missingFields.join(", ")}`,
      400
    );
  }

  if (tenant_id == null) throw new AppError("TenantId is required",400);
  if (status_type == null) throw new AppError("StatusType is required",400);

  await statusTypeValidation.getStatusTypeIdByStatusTypeValidation(
    status_type
  );
  await tenantValidation.getTenantValidation(tenant_id);
};

const getAllStatusTypeSubByStatusTypeAndTenantIdValidation = async (
  status_type,
  tenant_id
) => {
  if (!tenant_id || status_type === null)
    throw new AppError("TenantId and statusType Required", 409);
  await tenantValidation.getTenantValidation(tenant_id);
  await statusTypeValidation.getStatusTypeIdByStatusTypeValidation(
    status_type
  );
};

const getAllStatusTypeSubByStatusTypeValidation = async (
  tenant_id,
  status_type
) => {
  if (!tenant_id || status_type == null)
    throw new AppError("TenantId and status_type Required",400);
  await tenantValidation.getTenantValidation(tenant_id);
  await statusTypeValidation.getStatusByStatusTypeAndTenantIdValidation(
    tenant_id,
    status_type
  );
};

const getStatusTypeSubByStatusTypeSubIdAndTenantIdValidation = async (
  tenant_id,
  status_type_sub_id
) => {
  if (!status_type_sub_id) throw new AppError("StatustypesubId Required",400);
  if (!tenant_id) throw new AppError("TenantId Required",400);
  await tenantValidation.getTenantValidation(tenant_id);
  await statusTypeSubService.getStatusTypeSubByStatusTypeSubIdAndTenantId(
    tenant_id,
    status_type_sub_id
  );
};

const getStatusByStatusTypeAndTenantIdValidation = async (
  status_type,
  tenant_id
) => {
  if (tenant_id == null) throw new AppError("TenantId is required",400);
  if (status_type == null) throw new AppError("Statustype is required",400);

  const result = await fetchStatusTypeIdByStatusTypeAndTenantId(
    status_type,
    tenant_id
  );
  if (result.length == 0) throw new AppError("Tenant not exists", 404);
};

const updateStatusTypeSubValidation = async (id, details, tenant_id) => {
  if (id == null || details.status_type_sub == null || tenant_id == null)
    throw new AppError("Fields are required", 400);

  if (tenant_id == null) throw new AppError("TenantId is required",400);
  if (details.status_type_sub == null)
    throw new AppError("Statustypesub is required",400);
  if (id == null) throw new AppError("StatustypesubId is required",400);

  await getStatusTypeSubByStatusTypeSubIdAndTenantIdValidation(tenant_id, id);
};

const deleteStatusTypeSubValidation = async (id, tenant_id) => {
  await statusTypeService.getStatusTypeByStatusTypeIdAndTenantId(id, tenant_id);
};

module.exports = {
  addStatusTypeSubValidation,
  getStatusByStatusTypeAndTenantIdValidation,
  updateStatusTypeSubValidation,
  deleteStatusTypeSubValidation,
  getStatusTypeSubByStatusTypeSubIdAndTenantIdValidation,
  getAllStatusTypeSubByStatusTypeAndTenantIdValidation,
};

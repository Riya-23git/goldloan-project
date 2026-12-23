const {AppError} = require("../Logics/AppError");
const {
  getTenantByTenantNameAndTenantDomain,
  getTenant,
} = require("../Service/TenantService");
const {getBranch}=require('../Service/BranchService')

const addTenantValidation = async (details) => {

  if (!details?.tenant_name||!details?.tenant_domain||!details?.created_by) {
    throw new AppError(
      `tenant_name,tenant_domain,created_by is required`,
      400
    );
  }

  const result = await getTenantByTenantNameAndTenantDomain(
    details.tenant_name,
    details.tenant_domain
  );
  if (result.length > 0) throw new AppError("Tenant already exists", 404);
};

const getTenantValidation = async (tenant_id) => {
  if (!tenant_id) throw new AppError("TenantId Required",400);
  const tenant = await getTenant(tenant_id);
  if (tenant.length > 0) return tenant;
  if (tenant.length === 0) throw new AppError("No tenant exists", 404);
};

// const getTenantValidation = async (tenant_id) => {
//   if (!tenant_id) throw new AppError("TenantId Required");

//   const tenant = await getTenant(tenant_id);
//   console.log("Tenant Query Result:", tenant);

//   // Ensure tenant is not undefined/null before checking length
//   if (Array.isArray(tenant) && tenant.length > 0) {
//     return tenant;
//   }

//   throw new AppError("Tenant Not Exists");
// };

const getBranchValidation = async (branch_id) => {
  if (!branch_id) throw new AppError("BranchId Required",400);
  const branch = await getBranch(branch_id);
  if (branch.length == 0) throw new AppError("BranchId Not Exists",404);
};

const getTenantByTenatnameAndTenantDomainValidation = async (
  tenant_name,
  tenant_domain
) => {
  if (!tenant_name || !tenant_domain)
    throw new AppError("Tenantname is required", 400);

  // const result = await getTenantByTenantNameAndTenantDomain(
  //   tenant_name,
  //   tenant_domain
  // );
  // if (result.length === 0) throw new AppError("Tenant not exists", 404);
};

const getTenantByTenantnameAndIdValidation = async (tenant_name, tenant_id) => {
  if (!tenant_name || !tenant_id)
    throw new AppError("Tenantname and TenantId are required", 400);
  // Existence (404) is checked by TenantService.getTenantByTenantnameAndId.
};

const updateTenantValidation = async (id, details) => {
  await getTenantValidation(id);
  if (details.updated_by === null)
    throw new AppError("Fields are required", 400);
};

const deleteTenantValidation = async (id) => {
  await getTenantValidation(id);
};

module.exports = {
  addTenantValidation,
  getTenantValidation,
  getBranchValidation,
  updateTenantValidation,
  deleteTenantValidation,
  getTenantByTenantnameAndIdValidation,
  getTenantByTenatnameAndTenantDomainValidation,
};

const { insertDefaultStatusTypeSub, initializeTenantDefaults } = require("../Service/StatusTypeSubService");
const tenantService = require("../Service/TenantService");
const tenantValidate = require("../Validation/TenantValidation");
const logger = require("../utils/Logger");

const addTenant = async (req, res, next) => {
  const details = req.body;
  
  try {
    await tenantValidate.addTenantValidation(details);
    const tenant = await tenantService.addTenant(details);
    logger.info("Tenant Added Successfully")
    await insertDefaultStatusTypeSub(tenant.insertId,details.created_by)
    await initializeTenantDefaults(tenant.insertId,details.created_by)
    logger.info("Default StatusTypeSubject Added Successfully")
    res.status(200).send({
      success: true,
      data: tenant.toString(),
    });
  } catch (err) {
    next(err);
  }
};

const getAllTenant = async (req,res,next) => {
  try {
    const tenants = await tenantService.getAllTenant();
    logger.info("getAllTenant Fetched Successfully")
    res.status(200).send({ success: true, data: tenants });
  } catch (err) {
    next(err);
  }
};

const getTenant = async (req, res, next) => {
  const { tenant_id } = req.params;
  try {
    await tenantValidate.getTenantValidation(tenant_id);
    const tenant = await tenantService.getTenant(tenant_id);
    logger.info("Tenant Fetched Successfully")
    res.status(200).send({ success: true, data: tenant });
  } catch (err) {
    next(err);
  }
};

const updateTenant = async (req, res, next) => {
  const { tenant_id } = req.params;
  const details = req.body;
  // console.log(details)

  try {
    await tenantValidate.updateTenantValidation(tenant_id, details);
    await tenantService.updateTenant(tenant_id, details);
    logger.info("Tenant Updated Successfully")
    res
      .status(200)
      .send({ success: true, data: "Tenant Updated Successfully" });
  } catch (err) {
    next(err);
  }
};

const updateTenantCustomize = async (req, res, next) => {
  const { tenant_id } = req.params;
  const details = req.body;

  try {
    await tenantValidate.updateTenantValidation(tenant_id, details);
    await tenantService.updateTenantCustomize(tenant_id, details);
    logger.info("TenantCustomize Updated Successfully")
    res
      .status(200)
      .send({ success: true, data: "Tenant Updated Successfully" });
  } catch (err) {
    next(err);
  }
};

const deleteTenant = async (req, res, next) => {
  const { tenant_id } = req.params;
  try {
    await tenantValidate.deleteTenantValidation(tenant_id);
    await tenantService.deleteTenant(tenant_id);
    logger.info("Tenant Deleted Successfully")
    res
      .status(200)
      .send({ success: true, data: "Tenant Deleted Successfully" });
  } catch (err) {
    next(err);
  }
};

const getTenantByTenantnameAndId = async (req, res, next) => {
  const { tenant_name,tenant_id } = req.params;
  try {
    await tenantValidate.getTenantByTenantnameAndIdValidation(tenant_name,tenant_id);
    const tenant = await tenantService.getTenantByTenantnameAndId(tenant_name,tenant_id);
    logger.info("getTenantByTenantnameAndId Fetched Successfully")
    res.status(200).send({ success: true, data: tenant });
  } catch (err) {
    next(err);
  }
};

const getTenantByTenantNameAndTenantDomain = async (req,res,next) => {
  const {tenant_name,tenant_domain} = req.params;
  // console.log(tenant_name,tenant_domain)
  try {
    await tenantValidate.getTenantByTenatnameAndTenantDomainValidation(tenant_name,tenant_domain);
    const tenant=await tenantService.getTenantByTenantNameAndTenantDomain(tenant_name,tenant_domain);
    // logger.info("getTenantByTenantNameAndTenantDomain Fetched Successfully")
    res.status(200).send({ success: true, data: tenant });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  addTenant,
  getAllTenant,
  getTenant,
  updateTenant,
  deleteTenant,
  getTenantByTenantnameAndId,
  getTenantByTenantNameAndTenantDomain,
  updateTenantCustomize
};

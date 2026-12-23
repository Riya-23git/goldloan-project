const branchService = require("../Service/BranchService");

const branchValidate = require("../Validation/BranchValidation");
const tenantValidate = require("../Validation/TenantValidation");
const logger = require("../utils/Logger");

const addBranch = async (req, res,next) => {
  let details=req.body

  try {  
    await branchValidate.addBranchValidation(details)
    const result = await branchService.addBranch(details);
    logger.info("Branch Added Successfully")
    res.status(200).send({
      success: true,
      data: Number(result),
    });
  } catch (err) {
    next(err)
  }
};


const getAllBranch = async (req,res,next) => {
  try {
    const results = await branchService.getAllBranch();
    logger.info("AllBranch Fetched Successfully")
    res.status(200).send({ success: true, data: results });
  } catch (err) {
    next(err)
  }
};

const getBranch = async (req, res,next) => {
  const { branch_id } = req.params;
  try {
    await branchValidate.getBranchValidation(branch_id)
    const result = await branchService.getBranch(branch_id);
    logger.info("Branch Fetched Successfully")
    res.status(200).send({ success: true, data: result });
  } catch (err) {
    next(err)
  }
};

const getBranchByTenantIdAndBranchId = async (req, res,next) => {
  const { tenant_id,branch_id } = req.params;
  try {
    await branchValidate.getTenantAndBranchValidation(tenant_id,branch_id)
    const result = await branchService.getBranchByTenantIdAndBranchId(tenant_id,branch_id);
    logger.info("getBranchByTenantIdAndBranchId Fetched Successfully")
    res.status(200).send({ success: true, data: result });
  } catch (err) {
    next(err)
  }
};

const getBranchByTenantIdAndBranchName = async (req, res,next) => {
  const { tenant_id,branch_name } = req.params;
  try {
    // await branchValidate.getTenantAndBranchValidation(tenant_id,branch_name)
    const result = await branchService.getBranchByTenantIdAndBranchName(tenant_id,branch_name);
    logger.info("getBranchByTenantIdAndBranchName Fetched Successfully")
    res.status(200).send({ success: true, data: result });
  } catch (err) {
    next(err)
  }
};

const getAllBranchByTenantIdAndUserId = async (req, res,next) => {
  const { tenant_id,user_id } = req.params;
  try {
    // await branchValidate.getTenantAndBranchValidation(tenant_id,branch_name)
    const result = await branchService.getAllBranchByTenantIdAndUserId(tenant_id,user_id);
    logger.info("getAllBranchByTenantIdAndUserId Fetched Successfully")
    res.status(200).send({ success: true, data: result });
  } catch (err) {
    next(err)
  }
};

const updateBranch = async (req, res,next) => {
  const { branch_id } = req.params;
  const details=req.body
  
  try {
    await branchValidate.updateBranchValidation(branch_id,details)
    await branchService.updateBranch(branch_id,details);
    logger.info("updatedBranch Successfully")
    res.status(200).send({ success: true, data: "Branch Updated Succesfully" });
  } catch (err) {
    next(err)
  }
};

const deleteBranch = async (req, res,next) => {
  const { branch_id } = req.params;
  
  try {
    await branchValidate.deleteBranchValidation(branch_id)
    await branchService.deleteBranch(branch_id);
    logger.info("Deleted Branch Successfully")
    res.status(200).send({ success: true, data: "Branch Deleted Succesfully" });
  } catch (err) {
    next(err)
  }
};

const getAllBranchByTenantId = async (req,res,next) => {
  const {tenant_id}=req.params
  try {
    await branchValidate.getAllBranchByTenantIdValidation(tenant_id)
    const results = await branchService.getAllBranchByTenantId(tenant_id);
    logger.info("getAllBranchByTenantId Fetch Successfully")
    res.status(200).send({ success: true, data: results });
  } catch (err) {
    next(err)
  }
};

module.exports = {
  addBranch,
  getAllBranch,
  getBranch,
  updateBranch,
  deleteBranch,
  getAllBranchByTenantId,
  getBranchByTenantIdAndBranchId,
  getBranchByTenantIdAndBranchName,
  getAllBranchByTenantIdAndUserId
};

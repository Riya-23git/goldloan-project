const { relativePath } = require("../Logics/RelativePath");
const renewalService = require("../Service/RenewalService");
const axios = require("axios");
const { addRenewalValidation,updateRenewalValidation, deleteRenewalValidation } = require("../Validation/RenewalValidation");
const tenantValidation=require('../Validation/TenantValidation')
const loanValidation=require('../Validation/LoanValidation')
const logger = require("../utils/Logger");

const addRenewal = async (req, res, next) => {
  const details = req.body;

  /* 🔒 SCOPE AND ACTOR FROM THE SESSION, NOT THE BODY.
     Same treatment as addPayment. tenant_id, branch_id and user_id decide
     WHOSE loan is being renewed — a client that can set them can renew another
     tenant's loan. They are overwritten here, so nothing sent can be trusted
     and no caller has to know to send them.

     addRenewalValidation requires: tenant_id, user_id, branch_id, loan_id,
     renewal_principal, renewal_tenure, renewal_interest, created_by.
     Four of those are server-owned; the rest come from the screen. */
  details.tenant_id = req.scopedTenantId || req.tenant_id || details.tenant_id;
  details.branch_id = req.scopedBranchId || req.branch_id || details.branch_id;
  details.user_id = req.user_id || req.user?.user_id || details.user_id;

  const actor = req.user?.username || req.username || "SYSTEM";
  details.created_by = actor;
  details.updated_by = actor;
  details.approved_by = details.approved_by || actor;

  if (!details.tenant_id || !details.branch_id) {
    return res.status(401).send({
      success: false,
      message: "Your session has no branch scope. Sign in again.",
    });
  }

  try {
    await addRenewalValidation(details)
    const result = await renewalService.addRenewal(details);
    logger.info("LoanRenewal Added Successfully")
    res.status(200).send({
      success: true,
      data: Number(result.insertId),
    });
  } catch (err) {
    next(err)
  }
};

const getAllRenewal = async (req,res,next) => {
  try {
    const results = await renewalService.getAllRenewal();
     logger.info("getAllRenewal Fetched Successfully")
    res.status(200).send({success:true,data:results});
  } catch (err) {
    next(err)
  }
};

const getAllRenewalByTenantIdAndBranchIdLoanId = async (req,res,next) => {
  const {tenant_id,branch_id,loan_id}=req.params
  try {
    await tenantValidation.getTenantValidation(tenant_id)
    await tenantValidation.getBranchValidation(branch_id)
    await loanValidation.getLoanValidation(loan_id)
    const results = await renewalService.getAllRenewalByTenantIdAndBranchIdLoanId(tenant_id,branch_id,loan_id);
     logger.info("getAllRenewalByTenantIdAndBranchIdLoanId Fetched Successfully")
    res.status(200).send({success:true,data:results});
  } catch (err) {
    next(err)
  }
};

const getAllRenewalByTenantId = async (req,res,next) => {
  const{tenant_id}=req.params
  try {
    await tenantValidation.getTenantValidation(tenant_id)
    const results = await renewalService.getLoanRenewalByTenantId(tenant_id);
     logger.info("getAllRenewalByTenantId Fetched Successfully")
    res.status(200).send({success:true,data:results});
  } catch (err) {
    next(err)
  }
};

const getAllRenewalByTenantIdByBranchId = async (req,res,next) => {
  const{tenant_id,branch_id}=req.params
  try {
    await tenantValidation.getTenantValidation(tenant_id)
    await tenantValidation.getBranchValidation(branch_id)
    const results = await renewalService.getAllRenewalByTenantIdByBranchId(tenant_id,branch_id);
     logger.info("getAllRenewalByTenantIdByBranchId Fetched Successfully")
    res.status(200).send({success:true,data:results});
  } catch (err) {
    next(err)
  }
};

const getLoanRenewalByTenantIdAndBranchId = async (req,res,next) => {
  const{tenant_id,branch_id}=req.params
  try {
    await tenantValidation.getTenantValidation(tenant_id)
    await tenantValidation.getBranchValidation(branch_id)
    const results = await renewalService.getLoanRenewalByTenantIdAndBranchId(tenant_id,branch_id);
     logger.info("getLoanRenewalByTenantIdAndBranchId Fetched Successfully")
    res.status(200).send({success:true,data:results});
  } catch (err) {
    next(err)
  }
};

const getLatestRenewalDetailsByloanId = async (req,res,next) => {
  const{tenant_id,branch_id,loan_id}=req.params
  try {
    await tenantValidation.getTenantValidation(tenant_id)
    await tenantValidation.getBranchValidation(branch_id)
    await loanValidation.getLoanValidation(loan_id)
    const results = await renewalService.getLatestRenewalDetailsByloanId(tenant_id,branch_id,loan_id);
    logger.info("getLoanRenewalByTenantIdAndBranchId Fetched Successfully")
    res.status(200).send({success:true,data:results});
  } catch (err) {
    next(err)
  }
};

const getLoanRenewalByTenantId = async (req,res,next) => {
  const{tenant_id}=req.params
  try {
    await tenantValidation.getTenantValidation(tenant_id)
   
    const results = await renewalService.getLoanRenewalByTenantId(tenant_id);
     logger.info("getLoanRenewalByTenantId Fetched Successfully")
    res.status(200).send({success:true,data:results});
  } catch (err) {
    next(err)
  }
};

const getAllLoanRenewalByTenantIdAndBranchIdAndLoanStatusApprovedAndOverdue = async (req,res,next) => {
  const{tenant_id,branch_id}=req.params
  try {
    await tenantValidation.getTenantValidation(tenant_id)
    await tenantValidation.getBranchValidation(branch_id)
    const results = await renewalService.getAllLoanRenewalByTenantIdAndBranchIdAndLoanStatusApprovedAndOverdue(tenant_id,branch_id);
    const formattedResult = results.map(row => {
      return Object.fromEntries(
          Object.entries(row).map(([key, value]) => [
              key, typeof value === 'bigint' ? value.toString() : value
          ])
      );
  });
   logger.info("getAllLoanRenewalByTenantIdAndBranchIdAndLoanStatusApprovedAndOverdue Fetched Successfully")
    res.status(200).json({success:true,data:formattedResult});
  } catch (err) {
    next(err)
  }
};

const getLoanRenewalByTenantIdAndBranchIdAndLoanId = async (req,res,next) => {
  const{tenant_id,branch_id,loan_id}=req.params
  try {
    await tenantValidation.getTenantValidation(tenant_id)
    await tenantValidation.getBranchValidation(branch_id)
    await loanValidation.getLoanValidation(loan_id)
    const results = await renewalService.getLoanRenewalByTenantIdAndBranchIdAndLoanId(tenant_id,branch_id,loan_id);
   logger.info("getLoanRenewalByTenantIdAndBranchIdAndLoanId Fetched Successfully")
    res.status(200).json({success:true,data:results});
  } catch (err) {
    next(err)
  }
};

const getRenewal = async (req,res,next) => {
  const {id}=req.params
  
  try {
    await getRenewalValidation(id)
    const results = await renewalService.getRenewal(id);
     logger.info("getRenewal Fetched Successfully")
    res.status(200).send({success:true,data:results});
  } catch (err) {
    next(err)
  }
};

const updateRenewal = async (req,res,next) => {
  const{id}=res.params
  const details=req.body

  try {
    await updateRenewalValidation(id,details)

    await renewalService.updateRenewal(id, details);

     logger.info("LoanRenewal Updated Successfully")
    res.status(200).send({success:true, data: "Renewal updated Successfully" });
  } catch (err) {
    next(err)
  }
};

const deleteRenewal = async (req,res,next) => {
  const { id } = req.params;
  try {
    await deleteRenewalValidation(id)
    await renewalService.deleteRenewal(id);
     logger.info("LoanRenewal Deleted Successfully")
    res.status(200).send({success:true, data: "Renewal deleted Successfully" });
  } catch (err) {
    next(err)
  }
};

module.exports = {
  addRenewal,
  getAllRenewal,
  getRenewal,
  updateRenewal,
  deleteRenewal,
  getAllRenewalByTenantId,
  getAllRenewalByTenantIdByBranchId,
  getAllRenewalByTenantIdAndBranchIdLoanId,
  getAllLoanRenewalByTenantIdAndBranchIdAndLoanStatusApprovedAndOverdue,
  getLoanRenewalByTenantIdAndBranchIdAndLoanId,
  getLoanRenewalByTenantId,
  getLoanRenewalByTenantIdAndBranchId,
  getLatestRenewalDetailsByloanId
};

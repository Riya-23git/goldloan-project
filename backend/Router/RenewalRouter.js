const express=require('express')
const {addRenewal,getAllRenewal,getRenewal,updateRenewal,deleteRenewal,getAllRenewalByTenantIdAndBranchIdLoanId,getAllRenewalByTenantId,getAllRenewalByTenantIdByBranchId, getAllLoanRenewalByTenantIdAndBranchIdAndLoanStatusApprovedAndOverdue, getLoanRenewalByTenantIdAndBranchIdAndLoanId,getLoanRenewalByTenantId,getLoanRenewalByTenantIdAndBranchId,getLatestRenewalDetailsByloanId}=require('../Controller/RenewalController')

const router=express.Router()

router.post('/addRenewal',addRenewal)
router.get('/getAllRenewal',getAllRenewal)
router.get('/getRenewal/:renewal_id',getRenewal)
router.put('/updateRenewal/:renewal_id',updateRenewal)
router.delete('/deleteRenewal/:renewal_id',deleteRenewal)
router.get("/getAllRenewalByTenantId/:tenant_id", getAllRenewalByTenantId);
router.get("/getLoanRenewalByTenantId/:tenant_id", getLoanRenewalByTenantId);
router.get("/getLoanRenewalByTenantIdAndBranchId/:tenant_id/:branch_id", getLoanRenewalByTenantIdAndBranchId);
router.get("/getAllRenewalByTenantIdByBranchId/:tenant_id/:branch_id", getAllRenewalByTenantIdByBranchId);
router.get("/getAllRenewalByTenantIdAndBranchIdLoanId/:tenant_id/:branch_id/:loan_id", getAllRenewalByTenantIdAndBranchIdLoanId);
router.get("/getAllLoanRenewalByTenantIdAndBranchIdAndLoanStatusApprovedAndOverdue/:tenant_id/:branch_id", getAllLoanRenewalByTenantIdAndBranchIdAndLoanStatusApprovedAndOverdue);
router.get("/getLoanRenewalByTenantIdAndBranchIdAndLoanId/:tenant_id/:branch_id/:loan_id", getLoanRenewalByTenantIdAndBranchIdAndLoanId);
router.get("/getLatestRenewalDetailsByloanId/:tenant_id/:branch_id/:loan_id", getLatestRenewalDetailsByloanId);

module.exports=router
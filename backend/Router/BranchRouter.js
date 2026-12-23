const express=require('express')
// const {addBranch,getAllBranch,getBranch,updateBranch,deleteBranch,getBranchByBranchnameAndId,getBranchByBranchNameAndBranchDomain}=require('./BranchController')
const branchController=require('../Controller/BranchController')
const { extractToken } = require('../Middleware/ExtractToken')
const { adminCheck } = require('../Middleware/AdminCheck')
const router=express.Router()

router.post('/addBranch',branchController.addBranch)
router.get('/getAllBranch',adminCheck,branchController.getAllBranch)
router.get('/getBranch/:branch_id',branchController.getBranch)
router.get('/getBranchByTenantIdAndBranchId/:tenant_id/:branch_id',branchController.getBranchByTenantIdAndBranchId)
router.get('/getBranchByTenantIdAndBranchName/:tenant_id/:branch_name',branchController.getBranchByTenantIdAndBranchName)
router.get('/getAllBranchByTenantIdAndUserId/:tenant_id/:user_id',branchController.getAllBranchByTenantIdAndUserId)
router.put('/updateBranch/:branch_id',branchController.updateBranch)
router.delete('/deleteBranch/:branch_id',branchController.deleteBranch)
router.get('/:tenant_id',branchController.getAllBranchByTenantId)

module.exports=router
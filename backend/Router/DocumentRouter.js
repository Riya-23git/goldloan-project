const express=require('express')
const {addDocument,getAllDocument,getDocument,updateDocument,deleteDocument,getAllDocumentByLoanId,getAllDocumentByTenantId,getAllDocumentByUserId}=require('../Controller/DocumentController')
const router=express.Router()

const fs = require("fs");
const sharp = require("sharp");
const path = require("path");
// const {upload}=require('../Logics/Upload');
const multer = require("multer");
const { uploadDocumentFile } = require('../Middleware/UploadDocumentFile');
const { validateToken } = require('../Middleware/ValidateToken');

const upload = multer({ storage: multer.memoryStorage() });

router.post(
  "/addDocument",validateToken,
  upload.fields([{ name: "document_file" }]),
  uploadDocumentFile,
  addDocument
);
router.get('/getAllDocument',getAllDocument)
router.get('/getDocument/:document_id',getDocument)
router.put(
  "/updateDocument/:document_id",validateToken,
  upload.fields([{ name: "document_file" }]),
  uploadDocumentFile,
  updateDocument
);
router.delete('/deleteDocument/:document_id',deleteDocument)
router.get("/getAllDocumentByUserId/:user_id", getAllDocumentByUserId);
router.get("/getAllDocumentByTenantId/:tenant_id", getAllDocumentByTenantId);
router.get("/getAllDocumentByLoanId/:loan_id", getAllDocumentByLoanId);

module.exports=router
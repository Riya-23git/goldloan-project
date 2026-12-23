const { relativePath } = require("../Logics/RelativePath");
const documentService = require("../Service/DocumentService");
const documentValidation = require("../Validation/DocumentValidation");
const logger = require("../utils/Logger");

const addDocument = async (req,res,next) => {
  
  const details = req.body;
  //console.log('document',details)

  let document_file = req.uploadedFiles?.document_file || null;
  
  try {
    await documentValidation.addDocumentValidation(details,document_file)
    const result = await documentService.addDocument(details, document_file);
    logger.info("Document Added Successfully")
    res.status(200).send({
      success: true,
      data: Number(result.insertId),
    });
  } catch (err) {
    next(err)
  }
};

const getAllDocument = async (req,res,next) => {
  try {
    const results = await documentService.getAllDocument();
    logger.info("getAllDocument Fetched Successfully")
    res.status(200).send({success:true,data:results});
  } catch (err) {
    next(err)
  }
};

const getAllDocumentByTenantId = async (req,res,next) => {
  const {tenant_id}=req.params
  try {
    await documentValidation.getDocumentValidation(tenant_id)
    const results = await documentService.getAllDocumentByTenantId(tenant_id);
    logger.info("getAllDocumentByTenantId Fetched Successfully")
    res.status(200).send({success:true,data:results});
  } catch (err) {
    next(err)
  }
};

const getAllDocumentByUserId = async (req,res,next) => {
  const {user_id}=req.params
  try {
    await documentValidation.getDocumentValidation(user_id)
    const results = await documentService.getAllDocumentByUserId(user_id);
    logger.info("getAllDocumentByUserId Fetched Successfully")
    res.status(200).send({success:true,data:results});
  } catch (err) {
    next(err)
  }
};

const getAllDocumentByLoanId = async (req,res,next) => {
  const {loan_id}=req.params
  try {
    await documentValidation.getDocumentValidation(loan_id)
    const results = await documentService.getAllDocumentByLoanId(loan_id);
    logger.info("getAllDocumentByLoanId Fetched Successfully")
    res.status(200).send({success:true,data:results});
  } catch (err) {
    next(err)
  }
};

const getDocument = async (req,res,next) => {
  const { document_id } = req.params;

  try {
    await documentValidation.getDocumentValidation(document_id)
    const result = await documentService.getDocument(document_id);
    logger.info("getDocument Fetched Successfully")
    res.status(200).send({success:true,data:result});
  } catch (err) {
    next(err)
  }
};

const updateDocument = async (req,res,next) => {
  const { document_id } = req.params;

  const details = req.body;

    const document_file = req.file
    ? path.join("images", req.file.filename)
    : null;

  try {
    await documentValidation.updateDocumentValidation(document_id,details)
    
    await documentService.updateDocument(document_id, details,document_file);
    logger.info("Update Document Successfully")
    res.status(200).send({success:true,data:"Document Updated Successfully"});
  } catch (err) {
    next(err)
  }
};

const deleteDocument = async (req,res,next) => {
  const { document_id } = req.params;
 
  try {
    await documentValidation.deleteDocumentValidation(document_id)
    await documentService.deleteDocument(document_id);
    logger.info("Deleted Document Successfully")
    res.status(200).send({success:true,data:"Document Deleted Successfully"});
  } catch (err) {
    next(err)
  }
};

module.exports = {
  addDocument,
  getAllDocument,
  getDocument,
  updateDocument,
  deleteDocument,
  getAllDocumentByLoanId,
  getAllDocumentByTenantId,
  getAllDocumentByUserId
};

const {AppError} = require("../Logics/AppError");
const documentService = require("../Service/DocumentService");
const { getLoan, getLoanByTenantIdAndBranchIdAndUserIdAndLoanId } = require("../Service/LoanService");
const { getTenant } = require("../Service/TenantService");
const { getUser } = require("../Service/UserService");
const tenantValidation = require("./TenantValidation");
const userValidation = require("./UserValidation");
// const loanValidation = require("./LoanValidation");

const addDocumentValidation = async (details, document_file) => {
  // console.log(details,document_file)
    const requiredFields = [
      "tenant_id", "user_id", "branch_id", 
      "created_by"
    ];
    
    const missingFields = requiredFields.filter(field => details[field] == null);
  
  if (missingFields.length > 0) {
    throw new AppError(`Missing required fields: ${missingFields.join(", ")}`, 400);
  }

    // if(document_file==null) throw new AppError("DocumentFile is required",400)

  // if (!documentStatus.includes(details.status))
  //   throw new AppError("LoanStatus value error", 400);

  // const loan=await getLoanByTenantIdAndBranchIdAndUserIdAndLoanId(details.tenant_id,details.branch_id,details.user_id,details.loan_id)

  // if(loan.length==0) throw new AppError("LoanId not found",404)

  await tenantValidation.getTenantValidation(details.tenant_id)
        await userValidation.getUserValidation(details.user_id)
        await tenantValidation.getBranchValidation(details.branch_id)
        // await loanValidation.getLoanValidation(details.loan_id)
};

const getDocumentValidation = async (document_id) => {
  if (!document_id) throw new AppError("DocumentId required", 400);
  const document=documentService.getDocument(document_id)
  if(document.length==0) throw new AppError("Document not found",400)
};

const updateDocumentValidation = async (document_id, details) => {
  await getDocumentValidation(document_id)
  const requiredFields = [
    "tenant_id", "user_id", "branch_id", "loan_id", 
    "updated_by"
  ];
  
  const missingFields = requiredFields.filter(field => details[field] == null);

if (missingFields.length > 0) {
  throw new AppError(`Missing required fields: ${missingFields.join(", ")}`, 400);
}

  //   const loan=await getLoanByTenantIdAndBranchIdAndUserIdAndLoanId(details.tenant_id,details.branch_id,details.user_id,details.loan_id)

  // if(loan.length==0) throw new AppError("LoanId not found",404)
  await tenantValidation.getTenantValidation(details.tenant_id)
        await userValidation.getUserValidation(details.user_id)
        await tenantValidation.getBranchValidation(details.branch_id)
        await loanValidation.getLoanValidation(details.loan_id)
};

const deleteDocumentValidation = async (document_id) => {
  await getDocumentValidation(document_id)
};

module.exports = {
  addDocumentValidation,
  getDocumentValidation,
  updateDocumentValidation,
  deleteDocumentValidation,
};

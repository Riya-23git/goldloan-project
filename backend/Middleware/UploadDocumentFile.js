const fs = require("fs"); // ✅ Use promises for async file ops
const path = require("path");
const documentValidation = require("../Validation/DocumentValidation");
const { relativePath } = require("../Logics/RelativePath");
const { PDFDocument } = require("pdf-lib");
const {
  safeTenantSegment,
  resolveWithin,
  extensionFor,
  randomName,
  DOCUMENT_TYPES,
} = require("./UploadSafety");

const MAX_FILE_SIZE_MB = parseInt(process.env.MAX_FILE_SIZE, 10) || 10;
const MAX_SIZE = MAX_FILE_SIZE_MB * 1024 * 1024;

const ALLOWED_MIME_TYPES = [
  "application/pdf", "image/jpeg", "image/png", "image/jpg", "image/webp",
  "application/msword", "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
];

async function compressPDF(buffer) {
  try {
    const pdfDoc = await PDFDocument.load(buffer, { ignoreEncryption: true });
    return await pdfDoc.save({ useObjectStreams: false, compress: true });
  } catch (err) {
    console.warn("⚠️ PDF compression failed:", err.message);
    return buffer;
  }
}

const normalizeFiles = (files) => {
  if (!files) return [];
  if (Array.isArray(files)) return files;
  if (typeof files === "object") {
    return Object.values(files).flat().filter(Boolean);
  }
  return [];
};

const parseDocsFromArrayNotation = (body) => {
  const items = {};
  for (const key in body) {
    const match = key.match(/^newDocuments\[(\d+)\]\[([^\]]+)\]$/);
    if (match) {
      const [, indexStr, field] = match;
      const index = parseInt(indexStr, 10);
      if (!items[index]) items[index] = {};
      const value = body[key];
      const numericFields = ['tenant_id', 'branch_id', 'user_id'];
      items[index][field] = numericFields.includes(field) && !isNaN(value) ? Number(value) : value;
    }
  }
  return Object.keys(items).map(k => parseInt(k, 10)).sort((a, b) => a - b).map(idx => items[idx]);
};

/**
 * ✅ Helper: Convert relative web path to absolute filesystem path
 */
const webPathToAbsolute = (relativePath) => {
  const UPLOAD_BASE_PATH = process.env.UPLOAD_BASE_PATH
    ? path.resolve(process.env.UPLOAD_BASE_PATH)
    : path.join(__dirname, "..", "..", "Uploads");
  
  // Handle paths like "Uploads/tenant_1/..." or "/tenant_1/..."
  const cleanPath = relativePath.replace(/^\/+/, '').replace(/^Uploads[\/\\]/i, '');
  return path.join(UPLOAD_BASE_PATH, cleanPath);
};

/**
 * ✅ Helper: Delete file from filesystem (with error handling)
 */
const deleteFileFromDisk = async (filePath) => {
  try {
    if (!filePath || typeof filePath !== 'string') return false;
    
    const absolutePath = webPathToAbsolute(filePath);
    
    // Check if file exists before attempting deletion
    await fs.access(absolutePath);
    await fs.unlink(absolutePath);
    
    console.log(`🗑️ Deleted file from disk: ${absolutePath}`);
    return true;
  } catch (err) {
    if (err.code === 'ENOENT') {
      console.warn(`⚠️ File not found (already deleted?): ${filePath}`);
      return true; // Treat as success - file doesn't exist anyway
    }
    console.error(`❌ Failed to delete file ${filePath}:`, err.message);
    return false;
  }
};

const uploadDocumentFile = async (req, res, next) => {
  try {
    const ensureFolder = (folderPath) => {
      if (!fs.existsSync) fs.mkdirSync(folderPath, { recursive: true });
      else require('fs').mkdirSync(folderPath, { recursive: true });
    };

    const saveFile = async (buffer, folder, name) => {
      ensureFolder(folder);
      const filePath = path.join(folder, name);
      require('fs').writeFileSync(filePath, buffer);
      return await relativePath(filePath);
    };

    // ========================================================================
    // 🔹 STEP 1: Parse Input Data
    // ========================================================================
    const allFiles = normalizeFiles(req.files);
    console.log(`🔍 uploadDocumentFile: Found ${allFiles.length} total files`);

    const documentFiles = allFiles.filter(f => 
      f.fieldname === 'document_file' || f.fieldname?.startsWith('document_file')
    );
    console.log(`🔍 Document files: ${documentFiles.length}`);

    // ✅ Parse documentsToDelete (CRITICAL: array of document_id numbers)
    let documentsToDelete = [];
    if (req.body?.documentsToDelete) {
      if (typeof req.body.documentsToDelete === "string") {
        try {
          documentsToDelete = JSON.parse(req.body.documentsToDelete);
        } catch (e) {
          console.error("❌ Failed to parse documentsToDelete:", e.message);
        }
      } else if (Array.isArray(req.body.documentsToDelete)) {
        documentsToDelete = req.body.documentsToDelete;
      }
    }
    // Ensure all IDs are valid numbers
    documentsToDelete = documentsToDelete
      .map(id => Number(id))
      .filter(id => !isNaN(id) && id > 0);
    
    console.log(`🗑️ Documents to delete (IDs): ${documentsToDelete.join(', ') || 'none'}`);

    // Parse new documents metadata
    let newDocumentsMeta = [];
    if (req.body?.newDocuments) {
      if (typeof req.body.newDocuments === "string") {
        try { newDocumentsMeta = JSON.parse(req.body.newDocuments); } catch (e) {}
      } else if (Array.isArray(req.body.newDocuments)) {
        newDocumentsMeta = req.body.newDocuments;
      }
    }
    if (newDocumentsMeta.length === 0) {
      newDocumentsMeta = parseDocsFromArrayNotation(req.body);
    }
    // Legacy fallback
    if (newDocumentsMeta.length === 0 && req.body?.documents) {
      if (typeof req.body.documents === "string") {
        try { newDocumentsMeta = JSON.parse(req.body.documents); } catch (e) {}
      } else if (Array.isArray(req.body.documents)) {
        newDocumentsMeta = req.body.documents;
      }
    }
    console.log(`📄 New documents metadata: ${newDocumentsMeta.length}`);

    // Extract context IDs from loanData or body
    let loanDataContext = {};
    if (req.body?.loanData && typeof req.body.loanData === "string") {
      try { loanDataContext = JSON.parse(req.body.loanData); } catch (e) {}
    }

    const extractId = (key, defaultValue = null) => {
      if (req.body?.[key]) return req.body[key];
      if (loanDataContext?.[key]) return loanDataContext[key];
      if (newDocumentsMeta?.[0]?.[key]) return newDocumentsMeta[0][key];
      if (req.goldProcessingData?.[key]) return req.goldProcessingData[key];
      return defaultValue;
    };

    const tenant_id = extractId('tenant_id', '1');
    const branch_id = extractId('branch_id', '1');
    const user_id = extractId('user_id', '1');
    const loan_id = loanDataContext?.loan_id || req.body?.loan_id;
    const updated_by = req.body?.updated_by || req.body?.created_by || 'system';

    if (!tenant_id) {
      const error = new Error("Missing tenant_id");
      error.statusCode = 400;
      return next(error);
    }

    const UPLOAD_BASE_PATH = process.env.UPLOAD_BASE_PATH
      ? path.resolve(process.env.UPLOAD_BASE_PATH)
      : path.join(__dirname, "..", "..", "Uploads");
    const tenantPath = resolveWithin(UPLOAD_BASE_PATH, safeTenantSegment(tenant_id), "Documents", "Files");

    // ========================================================================
    // 🔹 STEP 2: Handle Document Deletions (DB + Filesystem)
    // ========================================================================
    const deletedDocumentPaths = [];

    if (documentsToDelete.length > 0 && loan_id) {
      console.log(`🔄 Processing deletion of ${documentsToDelete.length} documents for loan_id=${loan_id}`);
      
      // Get current file paths from database BEFORE deletion (for filesystem cleanup)
      const conn = require("../Config/DbConfig"); // Adjust path as needed
      const dbConn = await conn.getConnection();
      
      try {
        const [rows] = await dbConn.query(
          `SELECT document_id, document_file FROM document 
           WHERE document_id IN (?) AND tenant_id = ? AND loan_id = ?`,
          [documentsToDelete, tenant_id, loan_id]
        );
        
        console.log(`📋 Found ${rows.length} documents to delete in DB`);
        
        // Delete files from filesystem FIRST (before DB deletion)
        for (const row of rows) {
          if (row.document_file) {
            const deleted = await deleteFileFromDisk(row.document_file);
            if (deleted) {
              deletedDocumentPaths.push(row.document_file);
            }
          }
        }
        
        // ✅ Mark documents as deleted in database (soft delete) OR hard delete
        // Option A: Soft delete (recommended)
        await dbConn.query(
          `UPDATE document SET is_deleted = 1, deleted_at = NOW(), updated_by = ? 
           WHERE document_id IN (?) AND tenant_id = ?`,
          [updated_by, documentsToDelete, tenant_id]
        );
        
        // Option B: Hard delete (uncomment if you prefer)
        // await dbConn.query(
        //   `DELETE FROM document WHERE document_id IN (?) AND tenant_id = ?`,
        //   [documentsToDelete, tenant_id]
        // );
        
        console.log(`✅ Documents marked deleted in DB: ${documentsToDelete.join(', ')}`);
        
      } catch (dbErr) {
        console.error("❌ Database error during document deletion:", dbErr.message);
        // Continue anyway - don't block the request for deletion errors
      } finally {
        dbConn.release();
      }
    }

    // ========================================================================
    // 🔹 STEP 3: Process New Document Uploads
    // ========================================================================
    const processedNewDocuments = [];

    for (let i = 0; i < newDocumentsMeta.length; i++) {
      const docMeta = newDocumentsMeta[i];
      if (!docMeta || typeof docMeta !== "object") continue;

      // Find files for this metadata entry (support generic or indexed fieldnames)
      const fileMatches = documentFiles.filter(f => {
        if (f.fieldname === 'document_file') return true;
        const match = f.fieldname.match(/^document_file_(\d+)$/);
        return match && parseInt(match[1], 10) === i;
      });

      for (const file of fileMatches) {
        if (file.size > MAX_SIZE) {
          const error = new Error(`File "${file.originalname}" exceeds ${MAX_FILE_SIZE_MB}MB`);
          error.statusCode = 413;
          return next(error);
        }
        if (!ALLOWED_MIME_TYPES.includes(file.mimetype)) {
          const error = new Error(`Unsupported type: ${file.mimetype}`);
          error.statusCode = 400;
          return next(error);
        }

        let finalBuffer = file.buffer;
        // #55 — sniff content against the document allow-list; the extension
        // is pinned from the sniff so nothing can be served as .html/.js/.svg.
        const sniffedExt = extensionFor(file.buffer, DOCUMENT_TYPES);

        if (sniffedExt === "pdf") {
          finalBuffer = await compressPDF(file.buffer);
        }

        const safeName = randomName(sniffedExt, "docs");
        const savedPath = await saveFile(finalBuffer, tenantPath, safeName);

        console.log(`✅ Saved new document: ${savedPath}`);

        processedNewDocuments.push({
          ...docMeta,
          tenant_id, branch_id, user_id, loan_id, created_by: updated_by,
          filePath: savedPath,
          file_name: file.originalname,
          mime_type: file.mimetype,
          file_size: file.size
        });
      }
    }

    // ========================================================================
    // 🔹 STEP 4: Attach Data for Service Layer
    // ========================================================================
    req.documentProcessingData = {
      newDocuments: processedNewDocuments,        // Documents to INSERT
      documentsToDelete: documentsToDelete,        // Document IDs to DELETE (for reference)
      deletedDocumentPaths: deletedDocumentPaths,  // File paths that were deleted (for logging)
      tenantPath,
      tenant_id, branch_id, user_id, loan_id, created_by: updated_by,
      uploadedCount: processedNewDocuments.length,
      deletedCount: documentsToDelete.length
    };

    req.uploadedFiles = {
      ...req.uploadedFiles,
      document_file: processedNewDocuments.map(d => d.filePath)
    };

    console.log('✅ Document middleware completed', {
      newDocs: processedNewDocuments.length,
      deletedDocs: documentsToDelete.length,
      deletedFiles: deletedDocumentPaths.length
    });

    next();

  } catch (error) {
    console.error("❌ uploadDocumentFile error:", error.message, error.stack);
    if (!error.statusCode) error.statusCode = 500;
    next(error);
  }
};

module.exports = { uploadDocumentFile };
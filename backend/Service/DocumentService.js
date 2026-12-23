const pool = require("../Config/DbConfig");
const { AppError } = require("../Logics/AppError");

const addDocument = async (details, document_file) => {
  //console.log(details,document_file)
  const conn = await pool.getConnection();
  const result = await conn.query(
    "Insert into document (tenant_id,branch_id,user_id,loan_id,document_file,created_by) values (?,?,?,?,?,?)",
    [
      details.tenant_id,
      details.branch_id,
      details.user_id,
      details.loan_id,
      document_file,
      details.created_by,
    ]
  );
  conn.release();
  if (result.insertId === undefined || result.insertId === null)
    throw new AppError("Query error", 500);

  return result;
};

const getAllDocument = async () => {
  const conn = await pool.getConnection();

  const results = await conn.query(
    "select * from document order by document_id desc  "
  );
  conn.release();
  return results;
};

const getAllDocumentByLoanId = async (loan_id) => {
  const conn = await pool.getConnection();

  const results = await conn.query(
    "select * from document where loan_id=? order by document_id desc  ",
    [loan_id]
  );
  conn.release();
  return results;
};

const getAllDocumentByTenantId = async (tenant_id) => {
  const conn = await pool.getConnection();

  const results = await conn.query(
    "select * from document where tenant_id=? order by document_id desc",
    [tenant_id]
  );
  conn.release();
  return results;
};

const getAllDocumentByUserId = async (user_id) => {
  const conn = await pool.getConnection();

  const results = await conn.query(
    "select * from document where user_id=? order by document_id desc  ",
    [user_id]
  );
  conn.release();
  return results;
};

const getDocument = async (document_id) => {
  const conn = await pool.getConnection();

  const result = await conn.query(
    "select * from document where document_id =?",
    [document_id]
  );
  conn.release();
  return result;
};

const getDocumentByTenantIdAndUserIdAndLoanId = async (
  tenant_id,
  user_id,
  loan_id
) => {
  const conn = await pool.getConnection();

  const result = await conn.query(
    "select * from document where tenant_id =? and user_id=? and loan_id=?",
    [tenant_id, user_id, loan_id]
  );
  conn.release();
  return result;
};

// services/DocumentService.js
const fs = require("fs").promises;
const path = require("path");
const logger = require("../utils/Logger");

/**
 * ✅ Helper: Convert relative web path to absolute filesystem path
 */
const webPathToAbsolute = (relativePath) => {
  const UPLOAD_BASE_PATH = process.env.UPLOAD_BASE_PATH
    ? path.resolve(process.env.UPLOAD_BASE_PATH)
    : path.join(__dirname, "..", "..", "Uploads");
  
  // Handle paths like "Uploads/tenant_1/..." or "/tenant_1/..."
  const cleanPath = relativePath
    ?.replace(/^\/+/, '')
    ?.replace(/^Uploads[\/\\]/i, '');
  
  return path.join(UPLOAD_BASE_PATH, cleanPath);
};

/**
 * ✅ Helper: Delete old file from filesystem safely
 */
const deleteOldFile = async (oldFilePath) => {
  try {
    if (!oldFilePath || typeof oldFilePath !== 'string') return false;
    
    const absolutePath = webPathToAbsolute(oldFilePath);
    
    // Check if file exists
    await fs.access(absolutePath);
    await fs.unlink(absolutePath);
    
    logger.info(`🗑️ Deleted old file: ${absolutePath}`);
    return true;
  } catch (err) {
    if (err.code === 'ENOENT') {
      logger.warn(`⚠️ Old file not found (already deleted?): ${oldFilePath}`);
      return true; // Treat as success
    }
    logger.error(`❌ Failed to delete old file ${oldFilePath}:`, err.message);
    return false; // Don't throw - don't block the update
  }
};

/**
 * Update a single document record with file replacement + filesystem cleanup
 * @param {number} document_id - The document ID to update
 * @param {Object} details - Updated document fields
 * @param {string|null} newFilePath - New relative file path (if file uploaded)
 * @returns {Promise<Object>} - Update result
 */
const updateDocument = async (document_id, details, newFilePath) => {
  const conn = await pool.getConnection();

  try {
    logger.info("🔄 Starting document update", { document_id, tenant_id: details.tenant_id });

    // =========================
    // STEP 1: Fetch current document (for old file cleanup)
    // =========================
    const [currentDoc] = await conn.query(
      `SELECT document_id, document_file, tenant_id, branch_id 
       FROM document 
       WHERE document_id = ? AND tenant_id = ?`,
      [document_id, details.tenant_id]
    );

    if (!currentDoc || currentDoc.length === 0) {
      throw new AppError("Document not found", 404);
    }

    const oldDocument = currentDoc[0];
    
    // Parse existing document_file (stored as JSON array)
    let oldDocuments = [];
    if (oldDocument.document_file) {
      try {
        oldDocuments = typeof oldDocument.document_file === 'string'
          ? JSON.parse(oldDocument.document_file)
          : (Array.isArray(oldDocument.document_file) 
              ? oldDocument.document_file 
              : [oldDocument.document_file]);
      } catch (e) {
        logger.warn(`⚠️ Could not parse old document_file JSON: ${e.message}`);
        oldDocuments = [oldDocument.document_file];
      }
    }

    // =========================
    // STEP 2: Prepare new documents array
    // =========================
    let newDocuments = [];
    
    if (newFilePath) {
      // New file uploaded: create entry with metadata
      newDocuments = [{
        file_path: newFilePath,
        file_name: details.file_name || path.basename(newFilePath),
        mime_type: details.mime_type || null,
        file_size: details.file_size || null,
        uploaded_at: new Date().toISOString()
      }];
    }

    // =========================
    // STEP 3: Decide final documents array
    // =========================
    let finalDocuments;

    if (details.appendDocuments === "true" || details.appendDocuments === true) {
      // Append mode: keep old files + add new ones
      finalDocuments = [...oldDocuments, ...newDocuments];
      logger.info(`📎 Append mode: ${oldDocuments.length} old + ${newDocuments.length} new = ${finalDocuments.length} total`);
    } else if (newDocuments.length > 0) {
      // Replace mode with new file: use only new file, mark old for deletion
      finalDocuments = newDocuments;
      logger.info(`🔄 Replace mode: ${oldDocuments.length} old file(s) will be deleted`);
    } else {
      // No new file: keep existing files unchanged
      finalDocuments = oldDocuments;
      logger.info(`✅ No new file: keeping ${oldDocuments.length} existing file(s)`);
    }

    const documentJson = finalDocuments.length > 0 
      ? JSON.stringify(finalDocuments) 
      : JSON.stringify([]);

    // =========================
    // STEP 4: Update database record
    // =========================
    const updateQuery = `
      UPDATE document 
      SET 
        tenant_id = ?,
        branch_id = ?,
        user_id = ?,
        loan_id = ?,
        document_file = ?,
        document_name = ?,
        document_type = ?,
        updated_by = ?,
        updated_at = CURRENT_TIMESTAMP
      WHERE document_id = ? 
        AND tenant_id = ? 
        AND branch_id = ?
    `;

    const updateValues = [
      details.tenant_id || oldDocument.tenant_id,
      details.branch_id || oldDocument.branch_id,
      details.user_id || null,
      details.loan_id || null,
      documentJson,
      details.document_name || null,
      details.document_type || null,
      details.updated_by || 'system',
      document_id,
      details.tenant_id || oldDocument.tenant_id,
      details.branch_id || oldDocument.branch_id
    ];

    const result = await conn.query(updateQuery, updateValues);

    if (result.affectedRows === 0) {
      throw new AppError("Document not updated - may have been deleted or tenant mismatch", 404);
    }

    logger.info(`💾 Document record updated: ${result.affectedRows} row(s) affected`);

    // =========================
    // STEP 5: Delete old files from filesystem (AFTER successful DB update)
    // =========================
    if (newDocuments.length > 0 && details.appendDocuments !== true && details.appendDocuments !== "true") {
      // Only delete old files if we're in REPLACE mode (not append)
      for (const oldFile of oldDocuments) {
        const oldFilePath = typeof oldFile === 'string' 
          ? oldFile 
          : (oldFile?.file_path || oldFile?.path);
        
        if (oldFilePath) {
          await deleteOldFile(oldFilePath);
        }
      }
    }

    // =========================
    // STEP 6: Return result
    // =========================
    return {
      success: true,
      document_id,
      files_deleted: (newDocuments.length > 0 && details.appendDocuments !== true) 
        ? oldDocuments.length 
        : 0,
      files_added: newDocuments.length,
      total_files: finalDocuments.length,
      updated_at: new Date().toISOString()
    };

  } catch (err) {
    logger.error("❌ Document update failed", {
      document_id,
      error: err.message,
      stack: err.stack
    });
    
    if (err instanceof AppError) throw err;
    throw new AppError(`Failed to update document: ${err.message}`, 500);
    
  } finally {
    conn.release();
    logger.debug("🔌 Database connection released");
  }
};



const deleteDocument = async (document_id) => {
  const conn = await pool.getConnection();

  const result = await conn.query("delete from document where document_id =?", [
    document_id,
  ]);
  conn.release();
  if (result.affectedRows == 0) throw new AppError("DocumentId not found", 404);
  return result;
};

module.exports = {
  addDocument,
  getAllDocument,
  getDocument,
  updateDocument,
  deleteDocument,
  getDocumentByTenantIdAndUserIdAndLoanId,
  getAllDocumentByLoanId,
  getAllDocumentByTenantId,
  getAllDocumentByUserId,
};

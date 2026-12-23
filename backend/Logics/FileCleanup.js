// logics/FileCleanup.js
const fs = require('fs').promises;
const path = require('path');
const logger = require("../utils/Logger");

/**
 * Cleanup uploaded files on error (best-effort)
 * @param {Object} uploadedFiles - { gold_image: [], document_file: [] }
 */
const cleanupUploadedFiles = async (uploadedFiles) => {
  try {
    const allPaths = [
      ...(uploadedFiles.gold_image || []),
      ...(uploadedFiles.document_file || [])
    ].filter(p => p && typeof p === 'string');

    if (allPaths.length === 0) return;

    for (const relativePath of allPaths) {
      try {
        // Convert relative web path to absolute filesystem path
        const absolutePath = path.join(
          process.env.UPLOAD_BASE_PATH || path.join(__dirname, '..', '..', 'Uploads'),
          relativePath.replace(/^\/+/, '')
        );
        
        await fs.access(absolutePath);
        await fs.unlink(absolutePath);
        logger.debug(`🗑️ Deleted orphaned file: ${absolutePath}`);
      } catch (err) {
        if (err.code !== 'ENOENT') {
          logger.warn(`⚠️ Could not delete ${relativePath}: ${err.message}`);
        }
      }
    }
    logger.info(`🧹 Cleaned up ${allPaths.length} uploaded files after error`);
  } catch (error) {
    logger.error("❌ Cleanup error:", error.message);
  }
};

module.exports = { cleanupUploadedFiles };
// Middleware/multerConfig.js
const multer = require('multer');

// Configure multer to parse multipart/form-data
const upload = multer({
  storage: multer.memoryStorage(), // Store files in memory (buffer)
  limits: {
    fileSize: 50 * 1024 * 1024, // 50MB per file
    files: 50 // Max 50 files total
  },
  fileFilter: (req, file, cb) => {
    // Accept common image/document types
    const allowed = [
      'image/jpeg', 'image/jpg', 'image/png', 'image/webp',
      'application/pdf', 'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    ];
    if (allowed.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error(`Unsupported file type: ${file.mimetype}`), false);
    }
  }
});

module.exports = upload;
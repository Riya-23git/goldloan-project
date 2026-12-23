const fs = require("fs");
const path = require("path");
const { compressImage } = require("../Logics/ImageCompress");
const { relativePath } = require("../Logics/RelativePath");
const customerValidation = require("../Validation/CustomerValidation");
const { AppError } = require("../Logics/AppError");
const { PDFDocument } = require("pdf-lib");
const {
  assertFileSizes,
  safeTenantSegment,
  resolveWithin,
  extensionFor,
  randomName,
  IMAGE_ONLY,
  IMAGE_OR_PDF,
} = require("./UploadSafety");

// ========================
// 📌 MAX SIZE ALLOWED (10MB)
// ========================
const MAX_FILE_SIZE = process.env.MAX_PHOTO_SIZE * 1024 * 1024; // 10MB

// ========================
// 📌 PDF COMPRESS FUNCTION
// ========================
async function compressPDF(buffer) {
  try {
    const pdfDoc = await PDFDocument.load(buffer);
    const compressed = await pdfDoc.save({
      useObjectStreams: true,
      compress: true,
    });
    return compressed;
  } catch (err) {
    console.log("PDF compression failed → using original file.");
    return buffer;
  }
}

// ========================
// 📌 MAIN UPLOAD FUNCTION
// ========================
const uploadCustomerFile = async (req, res, next) => {
  try {
    const { customer_id } = req.params;

    // Validation
    try {
      if (customer_id) {
        await customerValidation.updateCustomerValidation(
          customer_id,
          req.body
        );
      } else {
        await customerValidation.addCustomerValidation(req.body);
      }
    } catch (error) {
      return next(error);
    }

    // No files → continue
    if (!req.files || Object.keys(req.files).length === 0) {
      return next();
    }

    // File size check (#56 — safe limit that never silently disables).
    try {
      assertFileSizes(req.files);
    } catch (e) {
      return next(e);
    }

    // Folder
    const ensureFolderExists = (folderPath) => {
      if (!fs.existsSync(folderPath)) {
        fs.mkdirSync(folderPath, { recursive: true });
      }
    };

    // Save file
    const saveFile = async (buffer, outputPath, fileName) => {
      ensureFolderExists(outputPath);
      const filePath = path.join(outputPath, fileName);
      fs.writeFileSync(filePath, buffer);
      return await relativePath(filePath);
    };

    const uploadedFiles = {};
    const customerPhoto = req.files?.["customer_photo"]?.[0] || null;
    const idProof = req.files?.["id_card_photo"]?.[0] || null;
    const UPLOAD_BASE_PATH =
      process.env.UPLOAD_BASE_PATH || "D:/BRIGHTON/Goldloan/Backend/Uploads";

    // Tenant path (#54 — validated integer segment, verified to stay in root).
    const tenantPath = resolveWithin(
      UPLOAD_BASE_PATH,
      safeTenantSegment(req.body.tenant_id),
      "Customer",
    );

    // =====================
    // 📌 CUSTOMER PHOTO
    // =====================
    if (customerPhoto) {
      try {
        // Compress to around 1MB
        const compressedImage = await compressImage(customerPhoto.buffer, 80);

        // #55 — the extension comes from sniffing the ORIGINAL upload's bytes
        // (images only), never the client filename; compressImage emits JPEG.
        extensionFor(customerPhoto.buffer, IMAGE_ONLY); // reject non-images
        uploadedFiles.customer_photo = await saveFile(
          compressedImage,
          resolveWithin(tenantPath, "Photos"),
          randomName("jpg", "customerPhoto"),
        );
      } catch (error) {
        return next(error);
      }
    }

    // =====================
    // 📌 ID PROOF (PDF / DOC)
    // =====================
    if (idProof) {
      try {
        let finalBuffer = idProof.buffer;

        // #55 — sniff the actual content (image or PDF); reject anything else,
        // and derive the extension from the sniff, not the client filename.
        const ext = extensionFor(idProof.buffer, IMAGE_OR_PDF);

        // Only compress if file is actually a PDF (by content, not header).
        if (ext === "pdf") {
          finalBuffer = await compressPDF(idProof.buffer); // Reduce 10MB → ~3MB
        }

        uploadedFiles.id_card_photo = await saveFile(
          finalBuffer,
          resolveWithin(tenantPath, "Files"),
          randomName(ext, "idProof"),
        );
      } catch (error) {
        return next(error);
      }
    }

    req.body.customer_photo = uploadedFiles.customer_photo || null;
    req.body.id_card_photo = uploadedFiles.id_card_photo || null;

    next();
  } catch (error) {
    next(error);
  }
};

module.exports = { uploadCustomerFile };

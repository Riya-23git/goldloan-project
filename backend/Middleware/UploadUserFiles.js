const fs = require("fs");
const path = require("path");
const { compressImage } = require("../Logics/ImageCompress");
const { relativePath } = require("../Logics/RelativePath");
const userValidation = require("../Validation/UserValidation");
const { AppError } = require("../Logics/AppError");
const { PDFDocument } = require("pdf-lib");
const { assertFileSizes, safeTenantSegment, resolveWithin, extensionFor, randomName, IMAGE_ONLY, IMAGE_OR_PDF } = require("./UploadSafety");

// Max upload size limit: 10MB
const MAX_SIZE = process.env.MAX_PHOTO_SIZE * 1024 * 1024;

// Compress PDF helper
async function compressPDF(buffer) {
  try {
    const pdfDoc = await PDFDocument.load(buffer);
    const compressed = await pdfDoc.save({ compress: true });
    return compressed;
  } catch (err) {
    console.log("⚠ PDF compression failed → using original.");
    return buffer;
  }
}

const uploadUserFile = async (req, res, next) => {
  try {
    const { user_id } = req.params;

    // Validation
    try {
      if (user_id) {
        await userValidation.updateUserValidation(user_id, req.body);
      } else {
        await userValidation.addUserValidation(req.body);
      }
    } catch (error) {
      console.error("❌ Validation Error:", error);
      return next(error);
    }

    if (!req.files || Object.keys(req.files).length === 0) {
      return next();
    }

    // Check file size limit (#56 — safe limit)
    try { assertFileSizes(req.files); } catch (e) { return next(e); }
    {
    }

    // Ensure directory exists
    const ensureFolderExists = (folderPath) => {
      if (!fs.existsSync(folderPath)) {
        fs.mkdirSync(folderPath, { recursive: true });
      }
    };

    // Save file helper
    const saveFile = async (buffer, outputPath, name) => {
      try {
        ensureFolderExists(outputPath);
        const filePath = path.join(outputPath, name);
        fs.writeFileSync(filePath, buffer);
        return await relativePath(filePath);
      } catch (err) {
        console.error("❌ Error saving file:", err);
        throw new AppError("Failed to save file", 400);
      }
    };

    const uploadedFiles = {};
    const userPhoto = req.files?.["user_photo"]?.[0] || null;
    const idProof = req.files?.["id_card_photo"]?.[0] || null;

    // const tenantPath = path.join(
    //   __dirname,
    //   "..",
    //   "uploads",
    //   `tenant_${req.body.tenant_id}`,
    //   "User"
    // );

      const UPLOAD_BASE_PATH =
          process.env.UPLOAD_BASE_PATH || "D:/BRIGHTON/Goldloan/Backend/Uploads";
    
        // Tenant path
        const tenantPath = resolveWithin(UPLOAD_BASE_PATH, safeTenantSegment(req.body.tenant_id), "User");

    // ============================
    // 📌 USER PHOTO (COMPRESS)
    // ============================
    if (userPhoto) {
      try {
        extensionFor(userPhoto.buffer, IMAGE_ONLY); // #55 reject non-images
        const compressedImage = await compressImage(userPhoto.buffer, 80); // reduce to ~1MB

        uploadedFiles.user_photo = await saveFile(
          compressedImage,
          resolveWithin(tenantPath, "Photos"),
          randomName("jpg", "userPhoto")
        );
      } catch (error) {
        return next(error);
      }
    }

    // ============================
    // 📌 ID PROOF (PDF / IMAGE)
    // ============================
    if (idProof) {
      try {
        let finalBuffer = idProof.buffer;

        const ext = extensionFor(idProof.buffer, IMAGE_OR_PDF); // #55
        if (ext === "pdf") {
          finalBuffer = await compressPDF(idProof.buffer);
        }

        uploadedFiles.id_card_photo = await saveFile(
          finalBuffer,
          resolveWithin(tenantPath, "Files"),
          randomName(ext, "idProof")
        );
      } catch (error) {
        return next(error);
      }
    }

    // Attach to request
    req.body.user_photo = uploadedFiles.user_photo || null;
    req.body.id_card_photo = uploadedFiles.id_card_photo || null;

    next();
  } catch (error) {
    console.error("❌ Error in uploadUserFile middleware:", error);
    next(error);
  }
};

module.exports = { uploadUserFile };

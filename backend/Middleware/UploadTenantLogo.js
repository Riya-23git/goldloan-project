const tenantValidation = require("../Validation/TenantValidation");
const fs = require("fs");
const path = require("path");
const { compressImage } = require("../Logics/ImageCompress");
const { relativePath } = require("../Logics/RelativePath");
const { assertFileSizes, safeTenantSegment, resolveWithin, extensionFor, randomName, IMAGE_ONLY } = require("./UploadSafety");

const MAX_SIZE = process.env.MAX_PHOTO_SIZE * 1024 * 1024;

const uploadTenantLogo = async (req, res, next) => {
  try {
    const { tenant_id } = req.params;

    // Validate
    if (tenant_id) {
      await tenantValidation.updateTenantValidation(tenant_id, req.body);
    } else {
      await tenantValidation.addTenantValidation(req.body);
    }

    if (!req.files || !req.files.tenant_app_logo) return next();

    const file = req.files.tenant_app_logo[0];

    try { assertFileSizes(req.files); } catch (e) { return next(e); }
    extensionFor(file.buffer, IMAGE_ONLY); // #55 — images only

    const ensureFolder = (folder) => {
      if (!fs.existsSync(folder)) fs.mkdirSync(folder, { recursive: true });
    };

    const saveFile = async (buffer, folder, name) => {
      ensureFolder(folder);
      const filePath = path.join(folder, name);
      fs.writeFileSync(filePath, buffer);
      return await relativePath(filePath);
    };

    // const basePath = path.join(
    //   __dirname,
    //   "..",
    //   "uploads",
    //   `tenant_${req.body.tenant_id}`,
    //   "Logo"
    // );

    const UPLOAD_BASE_PATH =
          process.env.UPLOAD_BASE_PATH || "D:/BRIGHTON/Goldloan/Backend/Uploads";
    
        // Tenant path
const basePath = resolveWithin(UPLOAD_BASE_PATH, safeTenantSegment(req.body.tenant_id), "Logo");

    // Compress the logo
    const compressed = await compressImage(file.buffer, 80); // ~300–800KB

    req.body.tenant_app_logo = await saveFile(
      compressed,
      basePath,
      randomName("jpg", "logo")
    );

    console.log('req.body.tenant_app_logo:',req.body.tenant_app_logo)

    next();
  } catch (error) {
    console.log("❌ Error uploading tenant logo:", error);
    return res.status(500).json({
      error: "File upload failed",
      details: error.message,
    });
  }
};

module.exports = { uploadTenantLogo };

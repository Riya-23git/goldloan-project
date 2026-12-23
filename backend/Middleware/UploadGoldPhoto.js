// Middleware/UploadGoldPhoto.js
const fs = require("fs");
const path = require("path");
const { compressImage } = require("../Logics/ImageCompress");
const { relativePath } = require("../Logics/RelativePath");
const {
  safeTenantSegment,
  resolveWithin,
  extensionFor,
  randomName,
  IMAGE_ONLY,
} = require("./UploadSafety");

const ALLOWED_MIME_TYPES = ["image/jpeg", "image/jpg", "image/png", "image/webp"];
const MAX_PHOTO_SIZE_MB = parseInt(process.env.MAX_PHOTO_SIZE, 10) || 10;
const MAX_SIZE = MAX_PHOTO_SIZE_MB * 1024 * 1024;

/**
 * Parse gold_items from array notation: gold_items[0][field_name]=value
 */
const parseGoldItemsFromArrayNotation = (body) => {
  const items = {};
  for (const key in body) {
    const match = key.match(/^gold_items\[(\d+)\]\[([^\]]+)\]$/);
    if (match) {
      const [, indexStr, field] = match;
      const index = parseInt(indexStr, 10);
      if (!items[index]) items[index] = {};
      
      const value = body[key];
      const numericFields = [
        'gold_id', 'tenant_id', 'branch_id', 'user_id', 'quantity',
        'weight', 'stone_weight', 'gross_weight', 'slack', 
        'percentage_deduction', 'purity', 'gold_rate', 'bank_gold_rate', 'appraised_value'
      ];
      items[index][field] = numericFields.includes(field) && !isNaN(value) ? Number(value) : value;
    }
  }
  return Object.keys(items)
    .map(k => parseInt(k, 10))
    .sort((a, b) => a - b)
    .map(idx => items[idx]);
};

/**
 * Normalize multer's req.files to a flat array
 */
const normalizeFiles = (files) => {
  if (!files) return [];
  if (Array.isArray(files)) return files;
  if (typeof files === "object") {
    return Object.values(files).flat().filter(Boolean);
  }
  return [];
};

/**
 * ✅ FIXED: Strictly group files by gold item index
 * Prevents cross-contamination between items
 */
const groupFilesByGoldIndex = (goldFiles, itemCount) => {
  const groups = {};
  for (let i = 0; i < itemCount; i++) groups[i] = [];
  
  goldFiles.forEach(file => {
    // Match: gold_image_0, gold_image_0_1, gold_image_new_1_2, etc.
    const match = file.fieldname.match(/^gold_image_(?:new_)?(\d+)/);
    const idx = match ? parseInt(match[1], 10) : 0;
    
    // Clamp to valid range to prevent out-of-bounds errors
    const safeIdx = Math.max(0, Math.min(idx, itemCount - 1));
    groups[safeIdx].push(file);
  });
  
  return groups;
};

const UploadGoldPhoto = async (req, res, next) => {
  try {
    const ensureFolder = (folderPath) => {
      if (!fs.existsSync(folderPath)) {
        fs.mkdirSync(folderPath, { recursive: true });
      }
    };

    const saveFile = async (buffer, folder, name) => {
      ensureFolder(folder);
      const filePath = path.join(folder, name);
      fs.writeFileSync(filePath, buffer);
      return await relativePath(filePath);
    };

    // ✅ Normalize & Filter files
    const allFiles = normalizeFiles(req.files);
    console.log(`🔍 UploadGoldPhoto: Found ${allFiles.length} total files`);

    const goldFiles = allFiles.filter(f => 
      f.fieldname === 'gold_image' || f.fieldname?.startsWith('gold_image')
    );
    console.log(`🔍 Gold files detected: ${goldFiles.length}`);

    // ✅ Parse gold_items
    let goldItems = []; 
    if (req.body.gold_items && typeof req.body.gold_items === "string") {
      try {
        const parsed = JSON.parse(req.body.gold_items);
        if (Array.isArray(parsed)) goldItems = parsed;
      } catch (e) { /* ignore */ }
    }
    
    if (goldItems.length === 0) {
      goldItems = parseGoldItemsFromArrayNotation(req.body);
    }
    if (goldItems.length === 0 && Array.isArray(req.body.gold_items)) {
      goldItems = req.body.gold_items;
    }

    console.log(`✅ Final gold items count: ${goldItems.length}`);

    // ✅ Extract IDs
    const extractId = (key, defaultValue = null) => {
      if (req.body[key]) return req.body[key];
      if (goldItems[0]?.[key]) return goldItems[0][key];
      const arrKey = `gold_items[0][${key}]`;
      if (req.body[arrKey]) return req.body[arrKey];
      return defaultValue;
    };

    const tenant_id = extractId('tenant_id', '1');
    const branch_id = extractId('branch_id', '1');
    const user_id = extractId('user_id', '1');

    if (!tenant_id) {
      const error = new Error("Missing tenant_id in request body");
      error.statusCode = 400;
      return next(error);
    }

    const UPLOAD_BASE_PATH = process.env.UPLOAD_BASE_PATH
      ? path.resolve(process.env.UPLOAD_BASE_PATH)
      : path.join(__dirname, "..", "..", "Uploads");

    const tenantPath = resolveWithin(UPLOAD_BASE_PATH, safeTenantSegment(tenant_id), "Gold", "Photos");

    // ✅ PRE-GROUP FILES BY ITEM INDEX (Prevents duplication)
    const filesPerItem = groupFilesByGoldIndex(goldFiles, goldItems.length);
    console.log(`📦 File distribution:`, 
      Object.fromEntries(Object.entries(filesPerItem).map(([k,v]) => [`item_${k}`, v.length]))
    );

    // ========================================================================
    // ✅ Process Each Gold Item
    // ========================================================================
    const processedItems = [];
    const allSavedPaths = [];

    for (let i = 0; i < goldItems.length; i++) {
      const goldItem = goldItems[i];
      const goldId = goldItem.gold_id ? Number(goldItem.gold_id) : null;
      const itemFiles = filesPerItem[i] || [];

      console.log(`⚙️ Processing Item ${i} (gold_id: ${goldId}): ${itemFiles.length} files`);

      // ✅ Parse existing images
      let existingImages = [];
      if (goldItem.gold_image && typeof goldItem.gold_image === "string") {
        try { existingImages = JSON.parse(goldItem.gold_image); } catch {}
      }
      if (Array.isArray(goldItem.gold_image)) {
        existingImages = [...goldItem.gold_image];
      }
      if (goldItem._oldImages && Array.isArray(goldItem._oldImages)) {
        existingImages = [...new Set([...existingImages, ...goldItem._oldImages])];
      }
      existingImages = [...new Set(existingImages.filter(img => typeof img === "string"))];

      // ✅ Handle deletions
      const imagesToDelete = goldItem._deletedImages?.filter(img => typeof img === "string") || [];
      const imagesToKeep = existingImages.filter(img => !imagesToDelete.includes(img));

      // ✅ Save new uploads (ONLY files assigned to this item)
      const newImagePaths = [];
      for (const file of itemFiles) {
        if (file.size > MAX_SIZE) {
          const error = new Error(`File ${file.originalname} exceeds ${MAX_PHOTO_SIZE_MB}MB`);
          error.statusCode = 413;
          return next(error);
        }
        if (!ALLOWED_MIME_TYPES.includes(file.mimetype)) {
          const error = new Error(`Unsupported type: ${file.mimetype}`);
          error.statusCode = 400;
          return next(error);
        }
        
        // #55 — sniff content (images only) instead of trusting the client
        // MIME header or filename; derive extension + random name from that.
        const sniffedExt = extensionFor(file.buffer, IMAGE_ONLY);

        const compressed = await compressImage(file.buffer, 80);
        const fileName = randomName(sniffedExt, "gold");
        const savedPath = await saveFile(compressed, tenantPath, fileName);
        
        newImagePaths.push(savedPath);
        allSavedPaths.push(savedPath);
      }

      processedItems.push({
        gold_id: goldId,
        gold_: { 
          ...goldItem, 
          gold_image: undefined, 
          _oldImages: undefined, 
          _deletedImages: undefined 
        },
        images: {
          toKeep: imagesToKeep,
          toAdd: newImagePaths,
          toDelete: imagesToDelete
        },
        isNew: !goldId
      });
    }

    // ✅ Attach data for service
    req.goldProcessingData = {
      items: processedItems,
      tenantPath,
      tenant_id, branch_id, user_id
    };

    req.uploadedFiles = { 
      ...req.uploadedFiles, 
      gold_image: allSavedPaths 
    };

    console.log('✅ Gold processing ready:', {
      items: processedItems.length,
      totalNewImages: allSavedPaths.length
    });

    next();

  } catch (error) {
    console.error("❌ UploadGoldPhoto error:", { message: error.message, stack: error.stack });
    if (!error.statusCode) error.statusCode = 500;
    next(error);
  }
};

module.exports = { UploadGoldPhoto };
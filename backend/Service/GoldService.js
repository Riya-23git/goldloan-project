const pool = require("../Config/DbConfig");
const { AppError } = require("../Logics/AppError");
const safe = (v) => (v === undefined ? null : v);

// ✅ Add Gold
const addGold = async (details, gold_images = []) => {
  const conn = await pool.getConnection();
  try {
    // Convert array → JSON string
    const imageJson = JSON.stringify(gold_images || []);

    const result = await conn.query(
      `
      INSERT INTO gold (
        tenant_id,
        branch_id,
        user_id,
        gold_name,
        quantity,
        weight,
        gross_weight,
        stone_weight,
        slack,
        percentage_deduction,
        purity,
        referred_by,
        gold_image,       -- JSON array stored here
        gold_rate,
        bank_gold_rate,
        appraised_value,
        gold_type,
        hallmark,
        comments,
        created_by
      ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
      `,
      [
        details.tenant_id,
        details.branch_id,
        details.user_id,
        details.gold_name,
        details.quantity,
        details.weight,
        details.gross_weight,
        details.stone_weight,
        details.slack,
        details.percentage_deduction,
        details.purity,
        details.referred_by,
        imageJson, // ✅ store JSON array here
        details.gold_rate,
        details.bank_gold_rate,
        details.appraised_value,
        details.gold_type,
        details.hallmark,
        details.comments,
        details.created_by,
      ]
    );

    if (!result.insertId) throw new AppError("Query error", 500);

    return result;
  } catch (err) {
    throw new AppError(`Failed to add gold: ${err.message}`, 500);
  } finally {
    conn.release();
  }
};

// ✅ Get All Gold
const getAllGold = async () => {
  const conn = await pool.getConnection();
  try {
    const results = await conn.query("SELECT * FROM gold");

    return results.map((result) => ({
      ...result,
      weight: result.weight?.toString(),
      purity: result.purity?.toString(),
      gold_rate: result.gold_rate?.toString(),
      gold_image: JSON.parse(result.gold_image),
      appraised_value: result.appraised_value?.toString(),
    }));
  } catch (err) {
    throw new AppError(`Failed to fetch all gold: ${err.message}`, 500);
  } finally {
    conn.release();
  }
};

// ✅ Get Gold by ID
const getGold = async (gold_id) => {
  const conn = await pool.getConnection();
  try {
    const results = await conn.query("SELECT * FROM gold WHERE gold_id = ?", [
      gold_id,
    ]);

    if (results.length === 0) throw new AppError("Gold ID not found", 404);

    return results.map((result) => ({
      ...result,
      weight: result.weight?.toString(),
      purity: result.purity?.toString(),
      gold_rate: result.gold_rate?.toString(),
      bank_gold_rate: result.bank_gold_rate?.toString(),
      gold_image: JSON.parse(result.gold_image),
      appraised_value: result.appraised_value?.toString(),
    }));
  } catch (err) {
    throw new AppError(`Failed to fetch gold: ${err.message}`, 500);
  } finally {
    conn.release();
  }
};

// ✅ Update Gold
const updateGold = async (gold_id, details, newImages = []) => {
  const conn = await pool.getConnection();
  try {
    // Fetch existing record
    const oldRow = await conn.query(
      `SELECT gold_image FROM gold 
       WHERE gold_id = ? AND tenant_id = ? AND branch_id = ?`,
      [gold_id, details.tenant_id, details.branch_id]
    );

    if (!oldRow[0]) {
      throw new AppError("Gold item not found", 404);
    }

    // Decide final image list:
    // Option A: Always replace (recommended for simplicity)
    // const finalImages = newImages.length > 0 ? newImages : JSON.parse(oldRow.gold_image || "[]");

    // Option B: Keep old + add new (only if frontend sends a flag like `appendImages: true`)
    // const finalImages = details.appendImages
    //   ? [...JSON.parse(oldRow[0].gold_image || "[]"), ...newImages]
    //   : (newImages.length > 0 ? newImages : JSON.parse(oldRow.gold_image || "[]"));
    // Normalize old images safely
    let oldImages = [];

    if (details.old_gold_image) {
      if (Array.isArray(details.old_gold_image)) {
        oldImages = details.old_gold_image;
      } else if (typeof details.old_gold_image === "string") {
        oldImages = [details.old_gold_image];
      }
    }

    // Decide final image list
    let finalImages;

    if (details.appendImages === "true" || details.appendImages === true) {
      // keep old + add new
      finalImages = [...oldImages, ...newImages];
    } else {
      // replace only if new images exist
      finalImages = newImages.length > 0 ? newImages : oldImages;
    }

    const imageJson = JSON.stringify(finalImages);

    const result = await conn.query(
      `
      UPDATE gold 
      SET 
        tenant_id = ?,
        branch_id = ?,
        user_id = ?,
        gold_name = ?,
        quantity = ?,
        weight = ?,
        gross_weight = ?,
        stone_weight = ?,
        slack = ?,
        percentage_deduction = ?,
        purity = ?,
        referred_by = ?,
        gold_image = ?,
        gold_rate = ?,
        bank_gold_rate = ?,
        appraised_value = ?,
        gold_type = ?,
        hallmark = ?,
        comments = ?,
        updated_by = ?
      WHERE gold_id = ? AND tenant_id = ? AND branch_id = ?
      `,
     [
  safe(details.tenant_id),
  safe(details.branch_id),
  safe(details.user_id),
  safe(details.gold_name),
  safe(details.quantity),
  safe(details.weight),
  safe(details.gross_weight),
  safe(details.stone_weight),
  safe(details.slack),
  safe(details.percentage_deduction),
  safe(details.purity),
  safe(details.referred_by),
  safe(imageJson),
  safe(details.gold_rate),
  safe(details.bank_gold_rate),
  safe(details.appraised_value),
  safe(details.gold_type),
  safe(details.hallmark),
  safe(details.comments),
  safe(details.updated_by),   // FIXED
  gold_id,
  safe(details.tenant_id),
  safe(details.branch_id),
]
    );

    if (result.affectedRows === 0) {
      throw new AppError(
        "Gold item not updated – check permissions or existence",
        404
      );
    }

    return result;
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new AppError(`Failed to update gold: ${err.message}`, 500);
  } finally {
    conn.release();
  }
};

// ✅ Delete Gold
const deleteGold = async (id) => {
  const conn = await pool.getConnection();
  try {
    const result = await conn.query("DELETE FROM gold WHERE gold_id = ?", [id]);

    if (result.affectedRows === 0)
      throw new AppError("Gold delete failed", 500);
    return result;
  } catch (err) {
    throw new AppError(`Failed to delete gold: ${err.message}`, 500);
  } finally {
    conn.release();
  }
};

// ✅ Get All Gold by Tenant
const getAllGoldByTenantId = async (tenant_id) => {
  const conn = await pool.getConnection();
  try {
    const results = await conn.query("SELECT * FROM gold WHERE tenant_id = ?", [
      tenant_id,
    ]);

    return results.map((result) => ({
      ...result,
      weight: result.weight,
      purity: result.purity,
      gold_rate: result.gold_rate,
      bank_gold_rate: result.bank_gold_rate,
      gold_image: JSON.parse(result.gold_image),
      appraised_value: result.appraised_value,
    }));
  } catch (err) {
    throw new AppError(`Failed to fetch gold by tenant: ${err.message}`, 500);
  } finally {
    conn.release();
  }
};

// ✅ Get All Gold by User
const getAllGoldByUserId = async (user_id) => {
  const conn = await pool.getConnection();
  try {
    const results = await conn.query(
      "SELECT * FROM gold WHERE user_id = ? ORDER BY gold_id DESC",
      [user_id]
    );

    return results.map((result) => ({
      ...result,
      weight: result.weight,
      purity: result.purity,
      gold_rate: result.gold_rate,
      bank_gold_rate: result.bank_gold_rate,
      gold_image: JSON.parse(result.gold_image),
      appraised_value: result.appraised_value,
    }));
  } catch (err) {
    throw new AppError(`Failed to fetch gold by user: ${err.message}`, 500);
  } finally {
    conn.release();
  }
};

// ✅ Get Gold by Tenant + User + Loan
const getGoldByTenantIdAndUserIdAndLoanId = async (
  tenant_id,
  user_id,
  loan_id
) => {
  const conn = await pool.getConnection();
  try {
    const result = await conn.query(
      "SELECT * FROM gold WHERE tenant_id = ? AND user_id = ? AND loan_id = ?",
      [tenant_id, user_id, loan_id]
    );

    if (result.length === 0) throw new AppError("Loan ID not found", 404);
    return result;
  } catch (err) {
    throw new AppError(
      `Failed to fetch gold by tenant/user/loan: ${err.message}`,
      500
    );
  } finally {
    conn.release();
  }
};

module.exports = {
  addGold,
  getAllGold,
  getGold,
  updateGold,
  deleteGold,
  getGoldByTenantIdAndUserIdAndLoanId,
  getAllGoldByTenantId,
  getAllGoldByUserId,
};

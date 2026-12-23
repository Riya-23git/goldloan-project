const pool = require("../Config/DbConfig");
const { AppError } = require("../Logics/AppError");

// ======================================================
// ADD BRANCH
// ======================================================
const addBranch = async (details) => {
  let conn;
  try {
    conn = await pool.getConnection();

    const result = await conn.query(
      `
      INSERT INTO branch 
      (tenant_id, branch_name, branch_code, address, city, state, pincode, email, phone, created_by) 
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
      [
        details.tenant_id,
        details.branch_name,
        details.branch_code,
        details.address,
        details.city,
        details.state,
        details.pincode,
        details.email || null,
        details.phone || null,
        details.created_by,
      ]
    );

    const insertedId = Number(result.insertId);

    console.log("INSERTED CUSTOMER ID:", insertedId);

    const branchCode = "BR" + String(insertedId).padStart(4, "0");

    // --------------------------------------------------
    // 4) Update customer_code in database
    // --------------------------------------------------
    const updateQuery = `
      UPDATE branch
      SET branch_code = ?
      WHERE branch_id = ?
    `;
    await conn.query(updateQuery, [branchCode, insertedId]);

    console.log("UPDATED CUSTOMER CODE:", branchCode);
    // await delCache(
      // key("branch", "all", details.tenant_id)
      // Add other keys if needed
    // );
    return insertedId;
  } catch (err) {
    throw new AppError(err.message, 500);
  } finally {
    if (conn) conn.release();
  }
};

// ======================================================
// GET ALL BRANCHES
// ======================================================
const getAllBranch = async () => {
  let conn;
  try {
    conn = await pool.getConnection();
    return await conn.query("SELECT * FROM branch ORDER BY branch_id DESC");
  } catch (err) {
    throw new AppError(err.message, 500);
  } finally {
    if (conn) conn.release();
  }
};

// ======================================================
// GET ALL BRANCHES BY TENANT
// ======================================================
// src/Controllers/BranchController.js (or wherever this function lives)

const getAllBranchByTenantId = async (tenant_id) => {
  let conn;
  // const cacheKey = key("branch", "all", tenant_id);
  try {
    // const cached = await getCache(cacheKey);
    // if (cached) return cached;
    
    conn = await pool.getConnection();
    
    // ✅ Fetch branches with tenant's head_branch for comparison
    const branches = await conn.query(
      `SELECT 
         b.*,
         t.head_branch,
         -- ✅ Add computed boolean field: is_head_branch
         CASE 
           WHEN b.branch_id = t.head_branch THEN 1 
           ELSE 0 
         END AS is_head_branch
       FROM branch b 
       LEFT JOIN tenant t ON t.tenant_id = b.tenant_id 
       WHERE b.tenant_id = ? 
       ORDER BY b.branch_id ASC`,
      [tenant_id]
    );

    // ✅ Optional: Transform result to ensure is_head_branch is a proper boolean
    const formattedBranches = branches.map(branch => ({
      ...branch,
      is_head_branch: branch.is_head_branch === 1 || branch.is_head_branch === true,
      // Clean up: remove the raw head_branch ID if you don't need it on frontend
      // head_branch: undefined, 
    }));

    // await setCache(cacheKey, formattedBranches, DEFAULT_TTL);
    return formattedBranches;
    
  } catch (err) {
    throw new AppError(err.message, 500);
  } finally {
    if (conn) conn.release();
  }
};

// ======================================================
// GET A SINGLE BRANCH
// ======================================================
const getBranch = async (branch_id) => {
  let conn;
  try {
    conn = await pool.getConnection();

    const results = await conn.query(
      "SELECT * FROM branch WHERE branch_id = ?",
      [branch_id]
    );

    if (results.length === 0) throw new AppError("Branch not found", 404);

    return results;
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new AppError(err.message, 500);
  } finally {
    if (conn) conn.release();
  }
};

// ======================================================
// GET BRANCH BY TENANT + BRANCH ID
// ======================================================
const getBranchByTenantIdAndBranchId = async (tenant_id, branch_id) => {
  let conn;
  try {
    conn = await pool.getConnection();
    return await conn.query(
      "SELECT * FROM branch WHERE tenant_id = ? AND branch_id = ?",
      [tenant_id, branch_id]
    );
  } catch (err) {
    throw new AppError(err.message, 500);
  } finally {
    if (conn) conn.release();
  }
};

// ======================================================
// GET BRANCHES BY USER (user_branch table)
// ======================================================
const getBranchByTenantIdAndUserId = async (tenant_id, user_id) => {
  let conn;
  try {
    conn = await pool.getConnection();
    return await conn.query(
      "SELECT * FROM user_branch WHERE tenant_id = ? AND user_id = ?",
      [tenant_id, user_id]
    );
  } catch (err) {
    throw new AppError(err.message, 500);
  } finally {
    if (conn) conn.release();
  }
};

// ======================================================
// GET BRANCH BY NAME
// ======================================================
const getBranchByTenantIdAndBranchName = async (tenant_id, branch_name) => {
  let conn;
  try {
    conn = await pool.getConnection();
    return await conn.query(
      "SELECT branch_name FROM branch WHERE tenant_id = ? AND branch_name = ?",
      [tenant_id, branch_name]
    );
  } catch (err) {
    throw new AppError(err.message, 500);
  } finally {
    if (conn) conn.release();
  }
};
const getExcludedBranchByTenantIdAndBranchName = async (tenant_id, branch_name,branch_id) => {
  let conn;
  try {
    conn = await pool.getConnection();
    return await conn.query(
      "SELECT branch_name FROM branch WHERE tenant_id = ? AND branch_name = ? and branch_id <> ?",
      [tenant_id, branch_name,branch_id]
    );
  } catch (err) {
    throw new AppError(err.message, 500);
  } finally {
    if (conn) conn.release();
  }
};

const getAllBranchByTenantIdAndUserId = async (tenant_id, user_id) => {
  let conn;
  try {
    conn = await pool.getConnection();
    return await conn.query(
      "SELECT b.* FROM branch b join user_branch ub on ub.branch_id=b.branch_id WHERE ub.tenant_id = ? AND ub.user_id = ?",
      [tenant_id, user_id]
    );
  } catch (err) {
    throw new AppError(err.message, 500);
  } finally {
    if (conn) conn.release();
  }
};

// ======================================================
// EMAIL / PHONE CHECK
// ======================================================
const getBranchByEmailOrPhoneNumber = async (email, phone) => {
  let conn;
  try {
    conn = await pool.getConnection();
    return await conn.query(
      "SELECT * FROM branch WHERE email = ? OR phone = ?",
      [email, phone]
    );
  } catch (err) {
    throw new AppError(err.message, 500);
  } finally {
    if (conn) conn.release();
  }
};

// ======================================================
// EMAIL / PHONE CHECK (EXCLUDE BRANCH)
// ======================================================
const getBranchByEmailOrPhoneNumberExcludebranchId = async (
  branch_id,
  email,
  phone
) => {
  let conn;
  try {
    conn = await pool.getConnection();
    return await conn.query(
      "SELECT * FROM branch WHERE branch_id != ? AND (email = ? OR phone = ?)",
      [branch_id, email, phone]
    );
  } catch (err) {
    throw new AppError(err.message, 500);
  } finally {
    if (conn) conn.release();
  }
};

// ======================================================
// UPDATE BRANCH
// ======================================================
const updateBranch = async (branch_id, details) => {
  let conn;
  try {
    conn = await pool.getConnection();

    const result = await conn.query(
      `
      UPDATE branch SET 
        tenant_id = ?, 
        branch_name = ?, 
        branch_code = ?, 
        address = ?, 
        city = ?, 
        state = ?, 
        pincode = ?, 
        email = ?, 
        phone = ?, 
        updated_by = ?
      WHERE branch_id = ?
      `,
      [
        details.tenant_id,
        details.branch_name,
        details.branch_code,
        details.address,
        details.city,
        details.state,
        details.pincode,
        details.email || null,
        details.phone || null,
        details.updated_by,
        branch_id,
      ]
    );

    if (result.affectedRows === 0)
      throw new AppError("Branch not found for update", 404);
    // await delCache(
    //   key("branch", "all", details.tenant_id)
      // Add other keys if needed
    // );
    return result;
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new AppError(err.message, 500);
  } finally {
    if (conn) conn.release();
  }
};

// ======================================================
// DELETE BRANCH
// ======================================================
const deleteBranch = async (branch_id) => {
  let conn;
  try {
    conn = await pool.getConnection();

    const result = await conn.query("DELETE FROM branch WHERE branch_id = ?", [
      branch_id,
    ]);

    if (result.affectedRows === 0)
      throw new AppError("Branch not found for deletion", 404);

    return result;
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new AppError(err.message, 500);
  } finally {
    if (conn) conn.release();
  }
};

module.exports = {
  addBranch,
  getAllBranch,
  getBranch,
  updateBranch,
  deleteBranch,
  getAllBranchByTenantId,
  getBranchByTenantIdAndBranchName,
  getBranchByEmailOrPhoneNumber,
  getBranchByEmailOrPhoneNumberExcludebranchId,
  getBranchByTenantIdAndBranchId,
  getBranchByTenantIdAndUserId,
  getAllBranchByTenantIdAndUserId,
  getExcludedBranchByTenantIdAndBranchName
};

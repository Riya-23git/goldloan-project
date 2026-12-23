const pool = require("../Config/DbConfig");
const { AppError } = require("../Logics/AppError");
const { mergeWithExistingData } = require("../utils/Exists");

// ======================================================
// ADD TENANT
// ======================================================
const addTenant = async (details) => {
  let conn;
  console.log("details:", details);

  try {
    conn = await pool.getConnection();

    // Helper: convert undefined to null for SQL compatibility
    const safe = (val) => (val === undefined ? null : val);

    const result = await conn.query(
      "INSERT INTO tenant (tenant_name, tenant_domain,tenant_code, tenant_app_name, tenant_app_logo, tenant_app_themes, tenant_app_font, otp, otp_type, is_active, interest_schemes, created_by) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
      [
        details.tenant_name,
        details.tenant_domain,
        details.tenant_code,
        safe(details?.tenant_app_name),
        safe(details?.tenant_app_logo), // ← was undefined, now null
        safe(details?.tenant_app_themes),
        safe(details?.tenant_app_font),
        safe(details?.otp),
        safe(details?.otp_type),
        safe(details?.is_active),
        details?.interest_schemes
          ? JSON.stringify(details.interest_schemes)
          : null,
        details.created_by,
      ],
    );

    if (!result.insertId) throw new AppError("Query error", 500);
    const fullTenantName = `${details.tenant_name}_${result.insertId}`;

    await conn.query("update tenant set tenant_name=? WHERE tenant_id=?", [
      fullTenantName,
      result.insertId,
    ]);

    return result;
  } catch (err) {
    console.error("Error adding tenant:", err.message);
    throw err;
  } finally {
    if (conn) conn.release();
  }
};

// ======================================================
// GET ALL TENANTS
// ======================================================
const getAllTenant = async () => {
  let conn;
  try {
    conn = await pool.getConnection();

    const rows = await conn.query(
      "SELECT * FROM tenant ORDER BY tenant_id DESC",
    );

    return rows.map((t) => {
      try {
        t.interest_schemes = t.interest_schemes
          ? JSON.parse(t.interest_schemes)
          : [];
      } catch {
        t.interest_schemes = [];
      }
      return t;
    });
  } catch (err) {
    throw err;
  } finally {
    if (conn) conn.release();
  }
};

// ======================================================
// GET TENANT BY ID
// ======================================================
const getTenant = async (tenant_id) => {
  let conn;
  try {
    conn = await pool.getConnection();

    const rows = await conn.query("SELECT * FROM tenant WHERE tenant_id = ?", [
      tenant_id,
    ]);

    if (rows.length === 0) return null;

    const tenant = rows[0];

    // console.log(tenant)

    // ✅ Parse interest_schemes JSON
    try {
      tenant.interest_schemes = tenant.interest_schemes
        ? JSON.parse(tenant.interest_schemes)
        : [];
    } catch (err) {
      tenant.interest_schemes = [];
    }

    // ✅ Parse SET payment_type → Array
    // tenant.payment_type =
    //   tenant.payment_type && typeof tenant.payment_type === "string"
    //     ? tenant.payment_type.split(",")
    //     : [];

    return tenant;
  } catch (err) {
    throw new AppError(err.message, 500);
  } finally {
    if (conn) conn.release();
  }
};

// ======================================================
// GET BRANCH BY ID
// ======================================================
const getBranch = async (branch_id) => {
  let conn;
  try {
    conn = await pool.getConnection();

    return await conn.query("SELECT * FROM branch WHERE branch_id=?", [
      branch_id,
    ]);
  } catch (err) {
    throw err;
  } finally {
    if (conn) conn.release();
  }
};

// ======================================================
// GET TENANT BY NAME & ID
// ======================================================
const getTenantByTenantnameAndId = async (tenant_name, id) => {
  let conn;
  try {
    conn = await pool.getConnection();

    const result = await conn.query(
      "SELECT * FROM tenant WHERE tenant_name=? AND tenant_id=?",
      [tenant_name, id],
    );

    if (result.length === 0) throw new AppError("Tenant not found", 404);

    return result;
  } catch (err) {
    throw err;
  } finally {
    if (conn) conn.release();
  }
};
const checkTenantExistsByTenantCode = async (
  method,
  tenant_code,
  id = null,
) => {
  let conn;
  try {
    conn = await pool.getConnection();
    let result;

    if (method === "post") {
      result = await conn.query("SELECT 1 FROM tenant WHERE tenant_code=?", [
        tenant_code,
      ]);
      if (result.length === 0) throw new AppError("Tenant not found", 404);
    } else if (method === "put") {
      result = await conn.query(
        "SELECT 1 FROM tenant WHERE tenant_code=? AND tenant_id!=?",
        [tenant_code, id],
      );
      if (result.length > 0) throw new AppError("Tenant not found", 404);
    }

    console.log("checkTenantExistsByTenantCode result:", result);

    return result;
  } catch (err) {
    throw err;
  } finally {
    if (conn) conn.release();
  }
};

// ======================================================
// UPDATE TENANT
// ======================================================
const updateTenant = async (id, details) => {
  let conn;

  try {
    conn = await pool.getConnection();

    // =========================
    // GET EXISTING TENANT
    // =========================
    const existingTenant = await getTenant(id);

    if (!existingTenant) {
      throw new AppError("Tenant not found", 404);
    }

    await checkTenantExistsByTenantCode("put", details.tenant_code, id);

    // =========================
    // MERGE FUNCTION
    // =========================
    const mergeWithExistingData = (existingData, updatedData) => {
      const finalData = {};

      Object.keys(existingData).forEach((key) => {
        const newValue = updatedData[key];

        finalData[key] =
          newValue !== undefined && newValue !== null && newValue !== ""
            ? newValue
            : existingData[key];
      });

      return finalData;
    };

    // =========================
    // MERGED PAYLOAD
    // =========================
    const payload = mergeWithExistingData(existingTenant, details);

    const cleanTenantName = payload.tenant_name
      ?.trim()
      .replace(/\s+/g, "")
      .replace(/[^A-Z0-9_]/gi, "");

    // ✅ Remove existing _number from end
    const baseTenantName = cleanTenantName.replace(/_\d+$/, "");

    // ✅ Add current tenant id
    payload.tenant_name = `${baseTenantName}_${id}`;

    console.log("payload:", payload);

    // =========================
    // PAYMENT TYPE
    // =========================
    let paymentTypeValue = null;

    if (Array.isArray(payload.payment_type)) {
      paymentTypeValue = payload.payment_type.join(",");
    } else {
      paymentTypeValue = payload.payment_type ?? null;
    }

    // =========================
    // INTEREST SCHEMES
    // =========================
    const interestSchemesValue = Array.isArray(payload.interest_schemes)
      ? JSON.stringify(payload.interest_schemes)
      : (payload.interest_schemes ?? JSON.stringify([]));

    // =========================
    // TENANT THEMES
    // =========================
    const tenantThemes =
      typeof payload.tenant_app_themes === "string"
        ? payload.tenant_app_themes
        : JSON.stringify(
            payload.tenant_app_themes ?? {
              background: null,
              primary: null,
              secondary: null,
              tertiary: null,
            },
          );

    // =========================
    // CHECK TENANT CODE
    // =========================
    if (payload.tenant_code) {
      const normalizedCode = payload.tenant_code.trim().toUpperCase();

      const existing = await conn.query(
        `
        SELECT tenant_id
        FROM tenant
        WHERE tenant_code = ?
        AND tenant_id != ?
      `,
        [normalizedCode, id],
      );

      if (existing.length > 0) {
        throw new AppError("Tenant code already exists", 409);
      }
    }

    // =========================
    // SQL QUERY
    // =========================
    const query = `
      UPDATE tenant
      SET
        tenant_name = ?,
        tenant_domain = ?,
        tenant_app_name = ?,
        tenant_app_logo = ?,
        tenant_app_font = ?,
        tenant_app_themes = ?,
        updated_by = ?,
        otp = ?,
        otp_type = ?,
        is_active = ?,
        payment_type = ?,
        interest_schemes = ?,
        timezone = ?,
        head_branch = ?,
        tenant_code = ?
      WHERE tenant_id = ?
    `;

    // =========================
    // QUERY VALUES
    // =========================
    const values = [
      payload.tenant_name ?? null,
      payload.tenant_domain ?? null,
      payload.tenant_app_name ?? null,
      payload.tenant_app_logo ?? null,
      payload.tenant_app_font ?? null,
      tenantThemes,
      payload.updated_by ?? null,
      payload.otp ?? 0,
      payload.otp_type ?? "sms",
      payload.is_active ?? 1,
      paymentTypeValue,
      interestSchemesValue,
      payload.timezone ?? null,
      payload.head_branch ?? null,
      payload.tenant_code ? payload.tenant_code.trim().toUpperCase() : null,
      id,
    ];

    // =========================
    // EXECUTE QUERY
    // =========================
    const result = await conn.query(query, values);

    if (result.affectedRows === 0) {
      throw new AppError("Tenant update failed", 500);
    }

    return result;
  } catch (err) {
    throw err;
  } finally {
    if (conn) conn.release();
  }
};

// ======================================================
// UPDATE TENANT CUSTOMIZATION (THEME / LOGO / FONT)
// ======================================================
const updateTenantCustomize = async (id, details) => {
  let conn;
  try {
    const tenant = await getTenant(id);
    conn = await pool.getConnection();

    // 🔹 Base fields
    const fields = [
      "tenant_app_name = ?",
      "tenant_app_logo = ?",
      "tenant_app_font = ?",
      "tenant_app_themes = ?",
      "is_active = ?",
      "timezone = ?",
      "updated_by = ?",
    ];

    const values = [
      details.tenant_app_name || tenant.tenant_app_name,
      details.tenant_app_logo || tenant.tenant_app_logo || null,
      details.tenant_app_font || tenant.tenant_app_font,
      details.tenant_app_themes || tenant.tenant_app_themes,
      details?.is_active ?? tenant.is_active,
      details?.timezone || tenant.timezone,
      details.updated_by || tenant.updated_by,
    ];

    // 🔥 Conditionally add head_branch
    if (details.head_branch !== undefined) {
      fields.push("head_branch = ?");
      values.push(details.head_branch);
    }

    // 🔹 Final query
    const query = `
      UPDATE tenant 
      SET ${fields.join(", ")}
      WHERE tenant_id = ?
    `;

    values.push(id);

    const result = await conn.query(query, values);

    if (result.affectedRows === 0) {
      throw new AppError("Query error", 500);
    }

    return result;
  } catch (err) {
    throw err;
  } finally {
    if (conn) conn.release();
  }
};

// ======================================================
// DELETE TENANT
// ======================================================
const deleteTenant = async (id) => {
  let conn;
  try {
    conn = await pool.getConnection();

    const result = await conn.query("DELETE FROM tenant WHERE tenant_id=?", [
      id,
    ]);

    if (result.affectedRows === 0) throw new AppError("Query error", 500);

    return result;
  } catch (err) {
    throw err;
  } finally {
    if (conn) conn.release();
  }
};

// ======================================================
// GET TENANT BY NAME + DOMAIN
// ======================================================
const getTenantByTenantNameAndTenantDomain = async (
  tenant_name,
  tenant_domain,
) => {
  let conn;
  try {
    conn = await pool.getConnection();

    const result = await conn.query(
      "SELECT * FROM tenant WHERE tenant_name=? AND tenant_domain=? AND is_active=?",
      [tenant_name, tenant_domain, 1],
    );

    return result;
  } catch (err) {
    throw new AppError(err.message, 404);
  } finally {
    if (conn) conn.release();
  }
};

module.exports = {
  addTenant,
  getAllTenant,
  getTenant,
  getBranch,
  updateTenant,
  deleteTenant,
  getTenantByTenantNameAndTenantDomain,
  getTenantByTenantnameAndId,
  updateTenantCustomize,
};

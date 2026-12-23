const pool = require("../Config/DbConfig");

// ==================== CONFIGURATION ====================

// Only these 4 tables are accessible via this module
const ALLOWED_TABLES = [
  "group_details",
  "ledger_details",
  "voucher_types",
  "voucher_entry",
];

// Schema definition: Allowed columns per table
// This prevents SQL injection via column names and ensures data integrity
const TABLE_SCHEMA = {
  group_details: [
    "groupcode",
    "tenant_id",
    "group_name",
    "nature_of_group",
    "primary_group",
    "created_by",
    "updated_by",
    "created_at",
    "updated_at",
  ],
  ledger_details: [
    "ledgercode",
    "tenant_id",
    "ledger_name",
    "groupcode",
    "created_by",
    "updated_by",
    "created_at",
    "updated_at",
  ],
  voucher_types: [
    "voucher_type_code",
    "tenant_id",
    "voucher_type",
    "voucher_number",
    "created_by",
    "updated_by",
    "created_at",
    "updated_at",
  ],
  voucher_entry: [
    "sno",
    "tenant_id",
    "voucher_number",
    "voucher_type",
    "voucher_date",
    "particular",
    "amount",
    "cr_dr",
    "transaction_type",
    "transaction_date",
    "reference_details",
    "bank_name",
    "narration",
    "ledger_code",
    "bill_no",
    "created_by",
    "updated_by",
    "created_at",
    "updated_at",
  ],
};

// All these tables are multi-tenant
const MULTI_TENANT_TABLES = ALLOWED_TABLES;

// Fields that should never be updated directly (audit/integrity)
const PROTECTED_FIELDS = ["tenant_id", "created_at", "created_by"];
// Fields that shouldn't change after creation (e.g., voucher numbers)
const IMMUTABLE_FIELDS = [
  "voucher_number",
  "sno",
  "ledgercode",
  "groupcode",
  "voucher_type_code",
];

// ==================== HELPERS ====================

const isValidIdentifier = (name) => /^[a-zA-Z0-9_]+$/.test(name);

const validateTable = (table) => {
  if (!ALLOWED_TABLES.includes(table)) {
    throw new Error(
      `Access Denied: Table '${table}' is not authorized for accounting operations.`
    );
  }
};

const validateColumns = (table, columns, operation = "read") => {
  const allowed = TABLE_SCHEMA[table];
  if (!allowed) throw new Error(`Schema undefined for table: ${table}`);

  for (const col of columns) {
    if (!isValidIdentifier(col)) {
      throw new Error(`Invalid column format: ${col}`);
    }
    if (!allowed.includes(col)) {
      throw new Error(
        `Unauthorized column '${col}' for ${operation} on ${table}`
      );
    }
  }
};

const releaseConnection = async (conn) => {
  if (conn) {
    try {
      await conn.release();
    } catch (e) {
      console.error("Conn release error:", e);
    }
  }
};

// ==================== CRUD FUNCTIONS ====================

/**
 * CREATE a new record
 * @param {string} table - One of the 4 allowed tables
 * @param {object} data - The data object
 * @param {number} tenantId - The tenant ID (auto-injected if missing)
 * @param {string} createdBy - The user creating the record
 */
exports.create = async (table, data, tenantId, createdBy) => {
  let conn;
  try {
    validateTable(table);

    // Force tenant isolation
    if (!tenantId) throw new Error("Tenant ID is required");
    data.tenant_id = parseInt(tenantId);

    // Validate columns
    const keys = Object.keys(data);
    validateColumns(table, keys, "create");

    // Set audit fields
    data.created_by = createdBy || "SYSTEM";
    if (!keys.includes("created_by")) keys.push("created_by");

    const placeholders = keys.map(() => "?").join(",");
    const values = keys.map((k) => data[k]);

    const sql = `INSERT INTO ${table} (${keys.join(
      ","
    )}) VALUES (${placeholders})`;

    conn = await pool.getConnection();
    const result = await conn.query(sql, values);

    return { id: result.insertId, affectedRows: result.affectedRows };
  } finally {
    await releaseConnection(conn);
  }
};

/**
 * GET ALL records (filtered by tenant)
 * @param {string} table
 * @param {number} tenantId
 * @param {object} options - { columns, limit, offset, orderBy }
 */
exports.getAll = async (table, tenantId, options = {}) => {
  let conn;
  try {
    validateTable(table);
    if (!tenantId) throw new Error("Tenant ID is required");

    const {
      columns = ["*"],
      limit = 100,
      offset = 0,
      orderBy = "created_at",
    } = options;

    if (columns[0] !== "*") {
      validateColumns(table, columns, "read");
    }
    if (orderBy && !isValidIdentifier(orderBy))
      throw new Error("Invalid order by column");

    let sql = `SELECT ${columns.join(", ")} FROM ${table} WHERE tenant_id = ?`;
    const values = [tenantId];

    if (orderBy) {
      // Ensure order by column exists in schema if not '*'
      if (
        columns[0] !== "*" &&
        !columns.includes(orderBy) &&
        orderBy !== "created_at"
      ) {
        // Optional: strict check, or allow sorting by non-selected cols if they exist in table
        if (!TABLE_SCHEMA[table].includes(orderBy))
          throw new Error("Invalid sort column");
      }
      sql += ` ORDER BY ${orderBy} DESC`;
    }

    sql += ` LIMIT ? OFFSET ?`;
    values.push(parseInt(limit), parseInt(offset));

    conn = await pool.getConnection();
    const rows = await conn.query(sql, values);
    return rows;
  } finally {
    await releaseConnection(conn);
  }
};

/**
 * GET BY ID (with tenant check)
 */
exports.getById = async (table, id, tenantId) => {
  let conn;
  try {
    validateTable(table);
    if (!tenantId) throw new Error("Tenant ID is required");

    // Determine PK name based on table
    let pkField = "";
    if (table === "group_details") pkField = "groupcode";
    else if (table === "ledger_details") pkField = "ledgercode";
    else if (table === "voucher_types") pkField = "voucher_type_code";
    else if (table === "voucher_entry") pkField = "sno";

    const sql = `SELECT * FROM ${table} WHERE ${pkField} = ? AND tenant_id = ?`;

    conn = await pool.getConnection();
    const rows = await conn.query(sql, [id, tenantId]);

    return rows[0] || null;
  } finally {
    await releaseConnection(conn);
  }
};

/**
 * UPDATE record
 * Prevents updating immutable fields (like voucher_number) and tenant_id
 */
exports.update = async (table, id, data, tenantId, updatedBy) => {
  let conn;
  try {
    validateTable(table);
    if (!tenantId) throw new Error("Tenant ID is required");

    // Determine PK
    let pkField = "";
    if (table === "group_details") pkField = "groupcode";
    else if (table === "ledger_details") pkField = "ledgercode";
    else if (table === "voucher_types") pkField = "voucher_type_code";
    else if (table === "voucher_entry") pkField = "sno";

    const keys = Object.keys(data);

    // Security: Block protected and immutable fields
    const forbidden = [...PROTECTED_FIELDS, ...IMMUTABLE_FIELDS, pkField];
    for (const key of keys) {
      if (forbidden.includes(key)) {
        throw new Error(`Cannot update protected/immutable field: ${key}`);
      }
    }

    validateColumns(table, keys, "update");

    const setClause = keys.map((key) => `${key} = ?`).join(",");
    const values = keys.map((k) => data[k]);

    // Add updated_at and updated_by
    const sql = `UPDATE ${table} SET ${setClause}, updated_at = CURRENT_TIMESTAMP, updated_by = ? 
                 WHERE ${pkField} = ? AND tenant_id = ?`;

    const queryParams = [...values, updatedBy || "SYSTEM", id, tenantId];

    conn = await pool.getConnection();
    const result = await conn.query(sql, queryParams);

    if (result.affectedRows === 0) {
      throw new Error("Record not found or access denied (Tenant mismatch)");
    }

    return { affectedRows: result.affectedRows };
  } finally {
    await releaseConnection(conn);
  }
};

/**
 * DELETE record
 * Note: For voucher_entry, consider soft-delete or checking if linked elsewhere before deleting
 */
exports.remove = async (table, id, tenantId) => {
  let conn;
  try {
    validateTable(table);
    if (!tenantId) throw new Error("Tenant ID is required");

    let pkField = "";
    if (table === "group_details") pkField = "groupcode";
    else if (table === "ledger_details") pkField = "ledgercode";
    else if (table === "voucher_types") pkField = "voucher_type_code";
    else if (table === "voucher_entry") pkField = "sno";

    // Safety Check: Prevent deleting Ledger if it has Voucher Entries
    if (table === "ledger_details") {
      const checkSql = `SELECT COUNT(*) as count FROM voucher_entry WHERE ledger_code = ? AND tenant_id = ?`;
      conn = await pool.getConnection();
      const checkRows = await conn.query(checkSql, [id, tenantId]);
      if (checkRows[0].count > 0) {
        throw new Error(
          "Cannot delete ledger: It has associated voucher entries."
        );
      }
      // Re-get connection for delete since we might have returned early or need fresh state
      // Actually, we can reuse conn if we didn't return, but simpler to logic flow:
      // We already have conn, but let's just proceed carefully.
      // Better pattern: Use transaction if complex, here simple sequential is ok.
    } else {
      conn = await pool.getConnection();
    }

    const sql = `DELETE FROM ${table} WHERE ${pkField} = ? AND tenant_id = ?`;
    const result = await conn.query(sql, [id, tenantId]);

    if (result.affectedRows === 0) {
      throw new Error("Record not found or access denied");
    }

    return { deleted: true };
  } finally {
    await releaseConnection(conn);
  }
};

/**
 * SPECIAL: Get Ledger Balance (Debit - Credit)
 * Essential for accounting views
 */
exports.getLedgerBalance = async (ledgerCode, tenantId, uptoDate = null) => {
  let conn;
  try {
    if (!tenantId) throw new Error("Tenant ID required");

    let dateCondition = "";
    let params = [tenantId, ledgerCode];

    if (uptoDate) {
      dateCondition = "AND voucher_date <= ?";
      params.push(uptoDate);
    }

    const sql = `
      SELECT 
        SUM(CASE WHEN cr_dr = 'Dr' THEN amount ELSE 0 END) as total_debit,
        SUM(CASE WHEN cr_dr = 'Cr' THEN amount ELSE 0 END) as total_credit
      FROM voucher_entry
      WHERE tenant_id = ? AND ledger_code = ? ${dateCondition}
    `;

    conn = await pool.getConnection();
    const rows = await conn.query(sql, params);

    const debit = parseFloat(rows[0].total_debit || 0);
    const credit = parseFloat(rows[0].total_credit || 0);

    return {
      debit,
      credit,
      balance: debit - credit, // Positive = Debit Balance, Negative = Credit Balance
      type: debit - credit >= 0 ? "Debit" : "Credit",
    };
  } finally {
    await releaseConnection(conn);
  }
};

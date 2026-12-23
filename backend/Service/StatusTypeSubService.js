const pool = require("../Config/DbConfig");
const { AppError } = require("../Logics/AppError");

const addStatusTypeSub = async (status_type_id, tenant_id, details) => {
  const conn = await pool.getConnection();

  try {
    const result = await conn.query(
      "INSERT INTO statustypesub(tenant_id,status_type_id,status_type_sub,status_type_sub_ref,created_by) VALUES(?,?,?,?,?)",
      [
        tenant_id,
        status_type_id,
        details.status_type_sub,
        details.status_type_sub_ref,
        details.created_by,
      ]
    );
    return Number(result.insertId);
  } catch (err) {
    console.log(err.message);
    return err.meesage;
  } finally {
    conn.release();
  }
};

async function insertDefaultStatusTypeSub(tenantId, createdBy) {
  const conn = await pool.getConnection();

  // Define multiple default records
  const defaultValues = [
    { statusTypeId: 2, statusTypeSub: "Father", statusTypeSubRef: "Father" },
    { statusTypeId: 2, statusTypeSub: "Mother", statusTypeSubRef: "Mother" },
    { statusTypeId: 2, statusTypeSub: "Brother", statusTypeSubRef: "Brother" },
    { statusTypeId: 4, statusTypeSub: "Cash", statusTypeSubRef: "Cash" },
    { statusTypeId: 4, statusTypeSub: "Card", statusTypeSubRef: "Card" },
    { statusTypeId: 4, statusTypeSub: "UPI", statusTypeSubRef: "UPI" },
    { statusTypeId: 1, statusTypeSub: "Bangle", statusTypeSubRef: "Bangle" },
    { statusTypeId: 1, statusTypeSub: "Ring", statusTypeSubRef: "Ring" },
    {
      statusTypeId: 1,
      statusTypeSub: "Necklace",
      statusTypeSubRef: "Necklace",
    },
    {
      statusTypeId: 3,
      statusTypeSub: "Newspaper",
      statusTypeSubRef: "Newspaper",
    },
    { statusTypeId: 3, statusTypeSub: "Ads", statusTypeSubRef: "Ads" },
  ];

  const sql = `INSERT INTO statustypesub (tenant_id, status_type_id, status_type_sub, status_type_sub_ref, created_by) 
                 VALUES (?, ?, ?, ?, ?)`;

  try {
    // Insert all default values for the given tenant
    for (const item of defaultValues) {
      await conn.query(sql, [
        tenantId,
        item.statusTypeId,
        item.statusTypeSub,
        item.statusTypeSubRef,
        createdBy,
      ]);
    }
    console.log(`Default status types inserted for Tenant ID: ${tenantId}`);
  } catch (err) {
    console.error("Error inserting default records:", err.message);
  } finally {
    if (conn) conn.release();
  }
}

// Insert default group details
async function insertDefaultGroups(tenantId, createdBy) {
  const conn = await pool.getConnection();

  const defaultGroups = [
    { group_name: 'DIRECT EXPENSES', nature_of_group: '', primary_group: 'EXPENSE' },
    { group_name: 'DIRECT INCOMES', nature_of_group: '', primary_group: 'INCOME' },
    { group_name: 'PURCHASE', nature_of_group: '', primary_group: 'EXPENSE' },
    { group_name: 'INDIRECT EXPENSES', nature_of_group: '', primary_group: 'EXPENSE' },
    { group_name: 'SALEACCOUNT', nature_of_group: '', primary_group: 'INCOME' },
    { group_name: 'SUNDRY DEBITORS', nature_of_group: 'CURRENT ASSETS', primary_group: 'ASSET' },
    { group_name: 'CASH', nature_of_group: 'CURRENT ASSETS', primary_group: 'ASSET' },
  ];

  const sql = `INSERT INTO group_details (tenant_id, group_name, nature_of_group, primary_group, created_by) 
               VALUES (?, ?, ?, ?, ?)`;

  try {
    for (const item of defaultGroups) {
      await conn.query(sql, [
        tenantId,
        item.group_name,
        item.nature_of_group,
        item.primary_group,
        createdBy,
      ]);
    }
    console.log(`Default groups inserted for Tenant ID: ${tenantId}`);
    
    // Return inserted groupcodes for ledger mapping
    const rows = await conn.query(
      `SELECT groupcode, group_name FROM group_details WHERE tenant_id = ? AND group_name IN (?)`,
      [tenantId, defaultGroups.map(g => g.group_name)]
    );
    return rows.reduce((acc, row) => {
      acc[row.group_name] = row.groupcode;
      return acc;
    }, {});
  } catch (err) {
    console.error("Error inserting default groups:", err.message);
    throw err;
  } finally {
    if (conn) conn.release();
  }
}

// Insert default ledger details (requires groupcodes mapping)
async function insertDefaultLedgers(tenantId, createdBy, groupCodeMap) {
  const conn = await pool.getConnection();

  const defaultLedgers = [
    { ledger_name: 'LOANAMOUNT', group_name: 'DIRECT EXPENSES' },
    { ledger_name: 'INTEREST', group_name: 'DIRECT INCOMES' },
    { ledger_name: 'OVERDUE', group_name: 'DIRECT INCOMES' },
    { ledger_name: 'DOCUMENTCHARGES', group_name: 'DIRECT INCOMES' },
    { ledger_name: 'OTHERS', group_name: 'DIRECT INCOMES' },
    { ledger_name: 'PRINCIPLE', group_name: 'DIRECT INCOMES' },
    { ledger_name: 'SALARY', group_name: 'DIRECT EXPENSES' },
    { ledger_name: 'MISC', group_name: 'DIRECT EXPENSES' },
  ];

  const sql = `INSERT INTO ledger_details (tenant_id, ledger_name, groupcode, created_by) 
               VALUES (?, ?, ?, ?)`;

  try {
    for (const item of defaultLedgers) {
      const groupcode = groupCodeMap[item.group_name];
      if (!groupcode) {
        console.warn(`Group '${item.group_name}' not found for ledger '${item.ledger_name}'`);
        continue;
      }
      await conn.query(sql, [
        tenantId,
        item.ledger_name,
        groupcode,
        createdBy,
      ]);
    }
    console.log(`Default ledgers inserted for Tenant ID: ${tenantId}`);
  } catch (err) {
    console.error("Error inserting default ledgers:", err.message);
    throw err;
  } finally {
    if (conn) conn.release();
  }
}

// Insert default voucher types
async function insertDefaultVoucherTypes(tenantId, createdBy) {
  const conn = await pool.getConnection();

  const defaultVoucherTypes = [
    { voucher_type: 'LOAN', voucher_number: 2 },
    { voucher_type: 'PAYMENT', voucher_number: 2 },
    { voucher_type: 'EMPLOYEE', voucher_number: 3 },
    { voucher_type: 'OFFICE', voucher_number: 4 },
  ];

  const sql = `INSERT INTO voucher_types (tenant_id, voucher_type, voucher_number, created_by) 
               VALUES (?, ?, ?, ?)`;

  try {
    for (const item of defaultVoucherTypes) {
      await conn.query(sql, [
        tenantId,
        item.voucher_type,
        item.voucher_number,
        createdBy,
      ]);
    }
    console.log(`Default voucher types inserted for Tenant ID: ${tenantId}`);
  } catch (err) {
    console.error("Error inserting default voucher types:", err.message);
    throw err;
  } finally {
    if (conn) conn.release();
  }
}

// Master function to initialize all defaults for a new tenant
async function initializeTenantDefaults(tenantId, createdBy) {
  try {
    // Step 1: Insert groups and get mapping
    const groupCodeMap = await insertDefaultGroups(tenantId, createdBy);
    
    // Step 2: Insert ledgers using group mapping
    await insertDefaultLedgers(tenantId, createdBy, groupCodeMap);
    
    // Step 3: Insert voucher types
    await insertDefaultVoucherTypes(tenantId, createdBy);
    
    console.log(`✅ All default data initialized for Tenant ID: ${tenantId}`);
    return true;
  } catch (err) {
    console.error("❌ Failed to initialize tenant defaults:", err.message);
    return false;
  }
}

const getAllStatusTypeSubByStatusTypeIdAndTenantId = async (
  tenant_id,
  status_type_id
) => {
  const conn = await pool.getConnection();
  try {
    const result = await conn.query(
      "select * from statustypesub where status_type_id =? and tenant_id=?",
      [status_type_id, tenant_id]
    );
    return result;
  } catch (err) {
    throw new AppError(err.message, 404);
  } finally {
    conn.release();
  }
};

const getStatusTypeSubByStatusTypeSubIdAndTenantId = async (
  tenant_id,
  status_type_sub_id
) => {
  const conn = await pool.getConnection();
  try {
    const result = await conn.query(
      "select * from statustypesub where status_type_sub_id =? and tenant_id=?",
      [status_type_sub_id, tenant_id]
    );
    return result;
  } catch (err) {
    throw new AppError(err.message, 404);
  } finally {
    conn.release();
  }
};

const updateStatusTypeSub = async (tenant_id, details) => {
  const conn = await pool.getConnection();
  console.log(tenant_id, details);
  try {
    const result = await conn.query(
      `
      UPDATE statustypesub
      SET 
        status_type_sub = ?,
        status_type_sub_ref = ?
      WHERE status_type_sub_id = ?
        AND tenant_id = ?
      `,
      [
        details.status_type_sub,
        details.status_type_sub_ref,
        Number(details.status_type_sub_id),
        Number(tenant_id),
      ]
    );

    // ✅ Ensure update actually happened
    if (result.affectedRows === 0) {
      throw new AppError("Status Type Sub not found", 404);
    }

    return result;
  } catch (err) {
    throw err instanceof AppError ? err : new AppError(err.message, 500);
  } finally {
    conn.release();
  }
};

const getAllStatusTypeSub = async (tenant_id) => {
  const conn = await pool.getConnection();
  try {
    const results = await conn.query(
      "select * from statustypesub where tenant_id=?",
      [tenant_id]
    );
    conn.release();
    return results;
  } catch (err) {
    throw new AppError(err.message, 404);
  } finally {
    conn.release();
  }
};

const getStatusTypeSub = async (tenant_id, status_type_id) => {
  const conn = await pool.getConnection();
  try {
    const result = await conn.query(
      "select * from statustypesub where status_type_id =? and tenant_id=?",
      [status_type_id, tenant_id]
    );
    return result;
  } catch (err) {
    throw new AppError(err.message, 404);
  } finally {
    conn.release();
  }
};

const getAllStatusTypeSubByStatusTypeAndTenantId = async (
  tenant_id,
  status_type_id,
  status_type_sub
) => {
  const conn = await pool.getConnection();
  try {
    const result = await conn.query(
      "select * from statustypesub where status_type_id=? and status_type_sub=? and tenant_id=?",
      [status_type_id, status_type_sub, tenant_id]
    );

    return result;
  } catch (err) {
    console.log(err.message);
    throw new AppError(err.message, 404);
  } finally {
    conn.release();
  }
};

const getStatusTypeSubByStatusTypeIdAndStatusTypeSub = async (
  status_type_id,
  status_type_sub,
  tenant_id
) => {
  const conn = await pool.getConnection();
  try {
    const result = await conn.query(
      "select * from statustypesub where status_type_id=? and status_type_sub=? and tenant_id=?",
      [status_type_id, status_type_sub, tenant_id]
    );

    return result;
  } catch (err) {
    console.log(err.message);
    throw new AppError(err.message, 404);
  } finally {
    conn.release();
  }
};

const deleteStatusTypeSub = async (tenant_id, id) => {
  const conn = await pool.getConnection();
  try {
    const result = await conn.query(
      "delete from statustypesub where status_type_sub_id =? and tenant_id=?",
      [id, tenant_id]
    );
    conn.release();
    return result;
  } catch (err) {
    throw new AppError(err.message, 404);
  } finally {
    conn.release();
  }
};

const deleteStatusTypeByStatus = async (tenant_id, status) => {
  const conn = await pool.getConnection();
  try {
    const result = await conn.query(
      "delete from statustypesub where status_type_sub =? and tenant_id=?",
      [status, tenant_id]
    );
    return result;
  } catch (err) {
    throw new AppError(err.message, 404);
  } finally {
    conn.release();
  }
};

module.exports = {
  addStatusTypeSub,
  getAllStatusTypeSub,
  getStatusTypeSub,
  updateStatusTypeSub,
  deleteStatusTypeSub,
  getStatusTypeSubByStatusTypeIdAndStatusTypeSub,
  deleteStatusTypeByStatus,
  getAllStatusTypeSubByStatusTypeIdAndTenantId,
  getStatusTypeSubByStatusTypeSubIdAndTenantId,
  getAllStatusTypeSubByStatusTypeAndTenantId,
  insertDefaultStatusTypeSub,
  initializeTenantDefaults
};

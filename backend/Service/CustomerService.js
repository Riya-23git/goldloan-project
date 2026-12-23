const pool = require("../Config/DbConfig");
// 🔒 WEAK-POINT #17 — projections. `SELECT * FROM customer` returned
// aadhar_card_number with every row, including in list endpoints.
const { cols, CUSTOMER_PUBLIC } = require("../utils/Columns");
const { AppError } = require("../Logics/AppError");
const { parseGoldImages } = require("../utils/CalculateEmi");
// const { generateCustomerCode } = require("../utils/CodeGenerate");
const {
  getNextCustomerNumber,
  generateCustomerCodeNew,
} = require("../utils/ShortForm");
const { getGoldDetailsByLoan } = require("./Loan_GoldService");
const loanService = require("./LoanService");
const paymentService = require("./PaymentService");
const { getTenant, getBranch } = require("./TenantService");
const { encryptAadhaar, maskAadhaar } = require("../utils/Aadhaar");

const setAuditContext = async (
  conn,
  auditContext = {},
  action = "",
  refId = "",
) => {
  const username = auditContext?.username || "SYSTEM";
  const ipAddress = auditContext?.ipAddress || null;
  const userAgent = auditContext?.userAgent || null;
  const sessionId = auditContext?.sessionId || null;
  const remarks = auditContext?.remarks || `VoucherEntry ${refId} ${action}`;

  await conn.query(
    `SET 
      @audit_username = ?, 
      @audit_ip = ?, 
      @audit_user_agent = ?, 
      @audit_session_id = ?, 
      @audit_remarks = ?`,
    [username, ipAddress, userAgent, sessionId, remarks],
  );
};

const addCustomer = async (
  details,
  customer_photo,
  id_card_photo,
  auditContext,
) => {
  const conn = await pool.getConnection();

  try {
    await conn.beginTransaction();

    // ✅ Parse KYC safely
    const kyc =
      typeof details.kyc === "string" ? JSON.parse(details.kyc) : details.kyc;

    // ------------------------------------------
    // 1) Get next business_customer_id (LOCKED)
    // ------------------------------------------
    const rows = await conn.query(
      `
      SELECT business_customer_id 
      FROM customer 
      WHERE tenant_id = ? AND branch_id = ?
      ORDER BY business_customer_id DESC
      LIMIT 1
      FOR UPDATE
      `,
      [details.tenant_id, details.branch_id],
    );

    const lastId = rows?.[0]?.business_customer_id ?? 0;
    const nextBusinessId = lastId + 1;

    // ------------------------------------------
    // 2) Get tenant & branch codes (JOIN)
    // ------------------------------------------
    const info = await conn.query(
      `
      SELECT t.tenant_code , b.branch_code
      FROM tenant t
      JOIN branch b ON b.tenant_id = t.tenant_id
      WHERE t.tenant_id = ? AND b.branch_id = ?
      `,
      [details.tenant_id, details.branch_id],
    );

    if (!info || info.length === 0) {
      throw new Error("Invalid tenant or branch");
    }

    const tenantCode = info[0].tenant_code;
    const branchCode = info[0].branch_code;

    // ------------------------------------------
    // 3) Generate customer_code
    // ------------------------------------------
    const customerCode = `${tenantCode}-${branchCode}-CUS${String(
      nextBusinessId,
    ).padStart(4, "0")}`;

    // ------------------------------------------
    // 4) Build dynamic insert
    // ------------------------------------------
    let columns = [
      "user_id",
      "tenant_id",
      "branch_id",
      "first_name",
      "last_name",
      "pincode",
      "email",
      "phone_number",
      "aadhar_card_number",
      "created_by",
      "country",
      "state",
      "city",
      "district",
      "address",
      "date_of_birth",
      "gender",
      "alter_phone_number",
      "id_card_number",
      "loan_status",
      "business_customer_id",
      "customer_code",
    ];

    let values = [
      details.user_id,
      details.tenant_id,
      details.branch_id,
      details.first_name,
      details.last_name,
      details.pincode,
      details.email || null,
      details.phone_number,
      encryptAadhaar(details.aadhar_card_number), // #37
      details.created_by,
      details.country || null,
      details.state || null,
      details.city || null,
      details.district || null,
      details.address || null,
      details.date_of_birth || null,
      details.gender,
      details.alter_phone_number || null,
      details.id_card_number || null,
      null,
      nextBusinessId,
      customerCode,
    ];

    if (customer_photo) {
      columns.push("customer_photo");
      values.push(customer_photo);
    }

    if (id_card_photo) {
      columns.push("id_card_photo");
      values.push(id_card_photo);
    }

    const placeholders = columns.map(() => "?").join(",");

    const insertQuery = `
      INSERT INTO customer (${columns.join(", ")})
      VALUES (${placeholders})
    `;

    // ------------------------------------------
    // 5) Insert customer (single query ✅)
    // ------------------------------------------
    const insertResult = await conn.query(insertQuery, values);
    const customerId = Number(insertResult.insertId);

    // ------------------------------------------
    // 6) Insert CUSTOMER_KYC
    // ------------------------------------------
    if (kyc?.doc_type && kyc?.doc_number) {
      await setAuditContext(conn, auditContext, "Created", "NEW");
      await conn.query(
        `
        INSERT INTO customer_kyc (
          customer_id,
          doc_type,
          doc_number,
          verified
        ) VALUES (?, ?, ?, ?)
        `,
        [customerId, kyc.doc_type, kyc.doc_number, kyc.verified ?? 0],
      );
    }

    await conn.commit();

    return customerId;
  } catch (err) {
    await conn.rollback();
    console.error("DB ERROR:", err.message);
    throw new AppError(err.message, 400);
  } finally {
    conn.release();
  }
};

const getAllCustomer = async () => {
  const conn = await pool.getConnection();
  const results = await conn.query(
    "Select * from customer order by customer_id Desc",
  );
  conn.release();
  const customers = results.map((result) => ({
    ...result,
    phone_number: result.phone_number ? result.phone_number.toString() : null,
    id_card_number: result.id_card_number
      ? result.id_card_number.toString()
      : null,
    customer_id: result.customer_id ? result.customer_id.toString() : null,
  }));
  return customers;
};

const getAllCustomerByUserId = async (user_id) => {
  const conn = await pool.getConnection();
  const results = await conn.query(
    "Select * from customer where user_id=? order by customer_id Desc",
    [user_id],
  );
  conn.release();
  const customers = results.map((result) => ({
    ...result,
    phone_number: result.phone_number ? result.phone_number.toString() : null,
    id_card_number: result.id_card_number
      ? result.id_card_number.toString()
      : null,
    customer_id: result.customer_id ? result.customer_id.toString() : null,
  }));
  return customers;
};

const getAllCustomerByTenantId = async (tenant_id) => {
  let conn;

  try {
    conn = await pool.getConnection();

    // 1️⃣ Fetch unique customer list (NO join → NO duplicates)
    const customers = await conn.query(
      `
      SELECT 
        c.*,
        CONCAT(c.first_name, ' ', c.last_name) AS full_name
      FROM customer c
      WHERE c.tenant_id = ?
      ORDER BY c.customer_id DESC
      `,
      [tenant_id],
    );

    const finalResults = [];

    // 2️⃣ Loop each unique customer
    for (const customer of customers) {
      // Fetch all loan IDs for this customer
      const loans = await conn.query(
        `SELECT loan_id FROM loan WHERE customer_id = ?`,
        [customer.customer_id],
      );

      let allGoldItems = [];

      // 3️⃣ For each loan → fetch gold items
      for (const loan of loans) {
        const goldItems = await getGoldDetailsByLoan(loan.loan_id);

        const goldItemsArray = Array.isArray(goldItems)
          ? goldItems
          : [goldItems];

        // 🚀 Convert gold_image string → array
        const fixedGoldItems = parseGoldImages(goldItemsArray);

        // Merge all gold items into one final list
        allGoldItems = [...allGoldItems, ...fixedGoldItems];
      }

      // 4️⃣ Push ONE clean customer object
      finalResults.push({
        ...customer,
        phone_number: customer.phone_number
          ? String(customer.phone_number)
          : null,
        id_card_number: customer.id_card_number
          ? String(customer.id_card_number)
          : null,
        customer_id: customer.customer_id ? String(customer.customer_id) : null,
        full_name:
          customer.full_name || `${customer.first_name} ${customer.last_name}`,

        gold_items: allGoldItems, // all gold items combined
        gold_count: allGoldItems.length, // ⭐ count of golds per customer
      });
    }

    return finalResults;
  } catch (err) {
    console.error("Error in getAllCustomerByTenantId:", err);
    throw err;
  } finally {
    if (conn) conn.release();
  }
};

const getAllCustomerByTenantIdAndBranchId = async (tenant_id, branch_id) => {
  let conn;

  try {
    conn = await pool.getConnection();

    // 1️⃣ Fetch customers + optional KYC
    const customers = await conn.query(
      `
      SELECT
        c.customer_id,
        c.business_customer_id,
        c.first_name,
        c.last_name,
        c.gender,
        c.phone_number,
        c.id_card_number,
        c.branch_id,
        c.tenant_id,
        c.customer_photo,
        c.id_card_photo,
        c.aadhar_card_number,
        c.email,
        c.date_of_birth,
        c.alter_phone_number,
        c.pincode,
        c.country,
        c.city,c.district,
        c.state,
        c.address,
        CONCAT(c.first_name, ' ', c.last_name) AS full_name,
        kyc.doc_type,
        kyc.doc_number,
        kyc.verified AS kyc_verified
      FROM customer c
      LEFT JOIN customer_kyc kyc 
        ON kyc.customer_id = c.customer_id
      WHERE c.tenant_id = ?
        AND c.branch_id = ?
      ORDER BY c.customer_id DESC
      `,
      [tenant_id, branch_id],
    );

    const finalResults = [];

    // 2️⃣ Loop customers
    for (const customer of customers) {
      const loans = await conn.query(
        `SELECT loan_id FROM loan WHERE customer_id = ?`,
        [customer.customer_id],
      );

      let customerLoans = [];
      let totalGoldCount = 0;

      // 3️⃣ Loan → gold → payment
      for (const loan of loans) {
        const loanDetails = await loanService.getLoanByTenantId(
          tenant_id,
          loan.loan_id,
        );
        const loanInfo = loanDetails?.[0];
        if (!loanInfo) continue;

        const goldItems = await getGoldDetailsByLoan(loan.loan_id);
        const goldArray = Array.isArray(goldItems) ? goldItems : [];
        const fixedGoldItems = parseGoldImages(goldArray);
        totalGoldCount += fixedGoldItems.length;

        let paymentDetails = [];
        try {
          paymentDetails =
            await paymentService.getPaymentByTenantIdAndBranchIdAndLoanId(
              tenant_id,
              branch_id,
              loan.loan_id,
            );
        } catch {
          paymentDetails = [];
        }

        customerLoans.push({
          ...loanInfo,
          loan_id: String(loanInfo.loan_id),
          gold_items: fixedGoldItems,
          gold_count: fixedGoldItems.length,
          payment: paymentDetails.length ? paymentDetails : null,
        });
      }

      // 4️⃣ Always return customer
      finalResults.push({
        ...customer,
        // #37 — never return the raw (encrypted) Aadhaar to the client; show a
        // masked form. Full decryption is a deliberate server-side action, not
        // a default in a list/detail payload.
        aadhar_card_number: customer.aadhar_card_number
          ? maskAadhaar(customer.aadhar_card_number)
          : null,
        customer_id: String(customer.customer_id),
        phone_number: customer.phone_number
          ? String(customer.phone_number)
          : null,
        id_card_number: customer.id_card_number
          ? String(customer.id_card_number)
          : null,

        kyc: {
          doc_type: customer.doc_type || null,
          doc_number: customer.doc_number || null,
          verified: customer.kyc_verified ?? 0,
        },

        loans: customerLoans,
        loan_count: customerLoans.length,
        gold_count: totalGoldCount,
      });
    }

    return finalResults;
  } catch (err) {
    console.error("Error in getAllCustomerByTenantIdAndBranchId:", err);
    throw err;
  } finally {
    if (conn) conn.release();
  }
};

//Different From Other Get's
const getCustomer = async (customer_id) => {
  const conn = await pool.getConnection();
  const results = await conn.query(
    "select * from customer where customer_id =?",
    [customer_id],
  );
  conn.release();
  if (results.length == 0) throw new AppError("CustomerId not found", 404);
  const customers = results.map((result) => ({
    ...result,
    phone_number: result.phone_number ? result.phone_number.toString() : null,
    id_card_number: result.id_card_number
      ? result.id_card_number.toString()
      : null,
    customer_id: result.customer_id ? result.customer_id.toString() : null,
  }));
  return customers;
};

const getCustomerByEmailOrPhoneNumber = async (email, phone_number) => {
  const conn = await pool.getConnection();
  const result = await conn.query(
    "select * from customer where email=? or phone_number=?",
    [email, phone_number],
  );
  conn.release();

  return result;
};

const getCustomerByPhoneNumber = async (phone_number) => {
  const conn = await pool.getConnection();
  try {
    const result1 = await conn.query(
      "select count(customer_id) from customer where phone_number=?",
      [phone_number],
    );

    const result2 = await conn.query(
      "select count(customer_id) from customer where alter_phone_number=?",
      [phone_number],
    );

    if (result1 > 0 || result2 > 0) {
      throw new AppError("PhoneNumber Already Exists", 404);
    }

    return true;
  } catch (err) {
    throw new AppError(err.message, 404);
  } finally {
    conn.release();
  }

  conn.release();

  return result;
};

const getCustomerByEmail = async (email) => {
  const conn = await pool.getConnection();
  const result = await conn.query("select * from customer where email=?", [
    email,
  ]);
  conn.release();

  return result;
};

const getCustomerByCustomerIdAndTenantId = async (
  tenant_id,
  branch_id,
  customer_id,
  loan_id,
) => {
  let conn;

  try {
    conn = await pool.getConnection();

    const customers = await conn.query(
      `
      SELECT 
      c.customer_id,
        CONCAT(c.first_name, ' ', c.last_name) AS customer_name,
        c.phone_number,
        c.aadhar_card_number,
        c.date_of_birth,
        c.city,c.district,
        l.loan_status,
        c.customer_photo
      FROM customer c
      INNER JOIN loan l 
        ON l.customer_id = c.customer_id
      WHERE l.tenant_id = ?
        AND l.branch_id = ?
        AND l.customer_id = ?
        AND l.loan_id = ?
      `,
      [tenant_id, branch_id, customer_id, loan_id],
    );

    if (!customers || customers.length === 0) return null;

    // #37 — mask Aadhaar before returning.
    const c0 = customers[0];
    if (c0 && c0.aadhar_card_number) {
      c0.aadhar_card_number = maskAadhaar(c0.aadhar_card_number);
    }
    return c0; // return single customer
  } catch (err) {
    console.error("Error in getCustomerByCustomerIdAndTenantId:", err);
    throw err;
  } finally {
    if (conn) conn.release();
  }
};

const getCustomerByTenantIdAndBranchIdAndCustomerId = async (
  tenant_id,
  branch_id,
  customer_id,
) => {
  const conn = await pool.getConnection();
  const result = await conn.query(
    "select * from customer where tenant_id=? and branch_id=? and customer_id=?",
    [tenant_id, branch_id, customer_id],
  );
  conn.release();

  return result;
};

const getCustomerByTenantIdAndBranchIdAndUseerIdAndCustomerId = async (
  tenant_id,
  branch_id,
  user_id,
  customer_id,
) => {
  const conn = await pool.getConnection();
  const result = await conn.query(
    "select * from customer where tenant_id=? and branch_id=? and user_id=? and customer_id=?",
    [tenant_id, branch_id, user_id, customer_id],
  );
  conn.release();

  return result;
};

//fetch customer by email or phonenumber exclude id member
const getCustomerByPhoneNumberExcludeCustomerId = async (
  customer_id,
  phone_number,
) => {
  const conn = await pool.getConnection();
  try {
    const rows = await conn.query(
      `SELECT COUNT(customer_id) AS count
       FROM customer 
       WHERE customer_id != ? 
         AND (phone_number = ? OR alter_phone_number = ?)`,
      [customer_id, phone_number, phone_number],
    );

    const count = Number(rows[0].count); // safely convert BigInt to number

    if (count === 0) {
      return true; // No duplicate found
    } else {
      throw new AppError(
        "Phone number or alternate phone number already exists",
        404,
      );
    }
  } catch (err) {
    throw err; // Optional: you can add logging or handle specific error types
  } finally {
    conn.release();
  }
};

const getCustomerByEmailExcludeCustomerId = async (customer_id, email) => {
  const conn = await pool.getConnection();
  const result = await conn.query(
    // Existence check only.
    `SELECT customer_id FROM customer WHERE customer_id != ? AND (email = ?)`,
    [customer_id, email],
  );
  conn.release();

  return result;
};

const getCustomerByAadharNumberAndTenantId = async (
  aadhar_number,
  tenant_id,
) => {
  const conn = await pool.getConnection();
  const result = await conn.query(
    `
    SELECT 
  b.branch_name, 
  CONCAT(c.first_name, ' ', c.last_name) AS customer_name
FROM 
  customer c 
  INNER JOIN branch b ON b.branch_id = c.branch_id 
WHERE 
  c.aadhar_card_number = ? AND c.tenant_id = ?
`,
    [aadhar_number, tenant_id],
  );
  conn.release();

  return result;
};

const updateCustomer = async (
  customer_id,
  details,
  customer_photo,
  id_card_photo,
  auditContext,
) => {
  const conn = await pool.getConnection();
  console.log("auditContext:", auditContext);

  try {
    await conn.beginTransaction();

    // ✅ Parse KYC safely
    const kyc =
      typeof details.kyc === "string" ? JSON.parse(details.kyc) : details.kyc;

    let updates = [
      "user_id=?",
      "tenant_id=?",
      "branch_id=?",
      "first_name=?",
      "last_name=?",
      "pincode=?",
      "email=?",
      "phone_number=?",
      "aadhar_card_number=?",
      "updated_by=?",
      "country=?",
      "city=?",
      "state=?",
      "district=?",
      "address=?",
      "date_of_birth=?",
      "gender=?",
      "alter_phone_number=?",
      "id_card_number=?",
      "loan_status=?",
    ];

    let values = [
      details.user_id,
      details.tenant_id,
      details.branch_id,
      details.first_name,
      details.last_name,
      details.pincode,
      details.email || null,
      details.phone_number,
      encryptAadhaar(details.aadhar_card_number), // #37
      details.updated_by,
      details.country || null,
      details.city || null,
      details.state || null,
      details.district || null,
      details.address || null,
      details.date_of_birth
        ? new Date(details.date_of_birth).toISOString().split("T")[0]
        : null,
      details.gender,
      details.alter_phone_number || null, // ✅ FIXED
      details.id_card_number || null,
      details.loan_status || null,
    ];

    if (customer_photo) {
      updates.push("customer_photo=?");
      values.push(customer_photo);
    }

    if (id_card_photo) {
      updates.push("id_card_photo=?");
      values.push(id_card_photo);
    }

    values.push(customer_id);

    const query = `
      UPDATE customer
      SET ${updates.join(", ")}
      WHERE customer_id = ?
    `;
    await setAuditContext(conn, auditContext, "Updated", customer_id || "");
    const result = await conn.query(query, values);
    if (result.affectedRows === 0)
      throw new AppError("Customer update failed", 404);

    // --------------------------------------------------
    // ✅ UPSERT CUSTOMER_KYC
    // --------------------------------------------------
    if (kyc?.doc_type && kyc?.doc_number) {
      const existing = await conn.query(
        `SELECT customer_id FROM customer_kyc WHERE customer_id = ?`,
        [customer_id],
      );

      if (existing.length > 0) {
        // ✅ UPDATE ONLY
        await conn.query(
          `
      UPDATE customer_kyc
      SET
        doc_type = ?,
        doc_number = ?,
        verified = ?
      WHERE customer_id = ?
      `,
          [kyc.doc_type, kyc.doc_number, kyc.verified ?? 0, customer_id],
        );
      }
    }

    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback();
    console.error("UPDATE CUSTOMER ERROR:", err);
    throw new AppError(err.message, 400);
  } finally {
    conn.release();
  }
};

const deleteCustomer = async (customer_id, auditContext) => {
  const conn = await pool.getConnection();

  await setAuditContext(conn, auditContext, "Deleted", customer_id || "");

  const result = await conn.query("delete from customer where customer_id =?", [
    customer_id,
  ]);
  conn.release();
  if (result.affectedRows == 0) throw new AppError("Query error", 500);
  return result;
};

module.exports = {
  addCustomer,
  getAllCustomer,
  getCustomer,
  getCustomerByEmailOrPhoneNumber,
  updateCustomer,
  deleteCustomer,
  getAllCustomerByUserId,
  getAllCustomerByTenantId,
  getAllCustomerByTenantIdAndBranchId,
  getCustomerByPhoneNumberExcludeCustomerId,
  getCustomerByEmailExcludeCustomerId,
  getCustomerByCustomerIdAndTenantId,
  getCustomerByTenantIdAndBranchIdAndCustomerId,
  getCustomerByPhoneNumber,
  getCustomerByEmail,
  getCustomerByTenantIdAndBranchIdAndUseerIdAndCustomerId,
  getCustomerByAadharNumberAndTenantId,
};

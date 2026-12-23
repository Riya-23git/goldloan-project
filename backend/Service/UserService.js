const pool = require("../Config/DbConfig");
// 🔒 WEAK-POINT #17 — explicit column projections. `SELECT * FROM user`
// returned password_hash and auth_subject_id, and those rows were passed
// straight to res.send() in several places.
const { cols, USER_PUBLIC, USER_AUTH, redact } = require("../utils/Columns");
const { randomUUID } = require("crypto");
const { AppError } = require("../Logics/AppError");

// =============================
// ADD USER
// =============================
const addUser = async (details, req) => {
  let conn;

  try {
    // 🔹 [DEBUG] Function entry
    console.log("🚀 [addUser] Starting user creation flow");
    console.log("📥 [addUser] Input details:", {
      username: details.username,
      email: details.email,
      role: details.role,
      tenant_id: details.tenant_id,
      branch_ids: details.branch_ids,
      hasPassword: !!details.password_hash,
    });

    conn = await pool.getConnection();
    console.log("🔗 [addUser] Database connection acquired");

    // 🔥 START TRANSACTION
    await conn.beginTransaction();
    console.log("🔄 [addUser] Transaction started");

    // --- Step 1: Generate local user identifier ---
    // (Previously this called out to Keycloak to create a user there and
    //  used the Keycloak user id. Keycloak is removed, so we just generate
    //  our own unique id locally — the `auth_subject_id` column name is kept
    //  as-is to avoid a DB migration; it's just an internal user UUID now.)
    const authSubjectId = randomUUID();
    console.log("🔑 [addUser] Generated local user id:", authSubjectId);
    details.auth_subject_id = authSubjectId;

    // --- Step 2: Prepare SQL Insert ---
    console.log("📝 [addUser] Preparing SQL INSERT...");
    const safe = (val) => (val === undefined ? null : val);

    const sql = `
      INSERT INTO user 
      (tenant_id, first_name, last_name, email, phone_number, role, status,
       password_hash, created_by, auth_subject_id, username, user_photo, id_card_photo, 
       aadhaar_number, address, district, city, state, country, pincode)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
    `;

    const values = [
      safe(details.tenant_id),
      safe(details.first_name?.toUpperCase()),
      safe(details.last_name?.toUpperCase()),
      safe(details.email),
      safe(details.phone_number),
      safe(details.role),
      safe(details.status) || "A",
      safe(details.password_hash),
      safe(details.created_by),
      safe(details.auth_subject_id),
      safe(details.username),
      safe(details.user_photo),
      safe(details.id_card_photo),
      safe(details.aadhaar_number),
      safe(details.address),
      safe(details.district),
      safe(details.city),
      safe(details.state),
      safe(details.country),
      safe(details.pincode),
    ];

    console.log("📊 [addUser] Values array length:", values.length);
    if (values.length !== 20) {
      console.error("❌ [addUser] Value count mismatch!");
      throw new Error(`Value count mismatch: Expected 20, got ${values.length}`);
    }

    // ✅ Insert User
    console.log("💾 [addUser] Executing SQL INSERT...");
    const result = await conn.query(sql, values);
    // console.log("✅ [addUser] SQL INSERT result:", {
    //   insertId: result.insertId,
    //   affectedRows: result.affectedRows,
    // });

    // --- Step 3: Process Branch Mapping (SKIP for ADMIN role) ---
    const userRole = details.role?.toUpperCase();
    const isNewUser = result.insertId;
    
    // 🚫 Skip branch mapping for ADMIN and other global-access roles
    const SKIP_BRANCH_ROLES = ["ADMIN", "DEV"];
    const shouldSkipBranchMapping = SKIP_BRANCH_ROLES.includes(userRole.toUpperCase());

    if (shouldSkipBranchMapping) {
      console.log("⏭️ [addUser] Skipping branch mapping for role:", userRole);
    } else {
      let branchIds = details.branch_ids;
      console.log("🔗 [addUser] Raw branch_ids:", branchIds, typeof branchIds);

      // ✅ Convert string "1,7" → [1,7]
      if (typeof branchIds === "string") {
        branchIds = branchIds.split(",").map((id) => Number(id.trim()));
        console.log("🔗 [addUser] Parsed branchIds:", branchIds);
      }

      // ✅ Insert User-Branch Mapping
      if (isNewUser && branchIds?.length) {
        console.log(`🔗 [addUser] Inserting ${branchIds.length} branch mappings...`);
        for (const bid of branchIds) {
          console.log("🔗 [addUser] Mapping branch:", bid);
          await conn.query(
            `INSERT INTO user_branch (tenant_id, branch_id, user_id, created_by)
             VALUES (?, ?, ?, ?)`,
            [details.tenant_id, bid, Number(result.insertId), details.created_by],
          );
        }
        console.log("✅ [addUser] Branch mappings completed");
      } else {
        console.log("⚠️ [addUser] Skipping branch mapping:", {
          hasInsertId: !!isNewUser,
          branchIdsLength: branchIds?.length,
        });
      }
    }

    // 🔥 COMMIT if everything succeeds
    console.log("✅ [addUser] All steps successful, committing transaction...");
    await conn.commit();
    console.log("🎉 [addUser] Transaction committed successfully");

    return result;

  } catch (err) {
    // ❌ ROLLBACK if ANY error occurs
    console.error("💥 [addUser] ERROR caught:", {
      name: err.name,
      message: err.message,
      stack: err.stack,
      isAppError: err instanceof AppError,
      statusCode: err.statusCode,
    });

    if (conn) {
      console.log("🔄 [addUser] Rolling back transaction...");
      await conn.rollback();
      console.log("🔄 [addUser] Rollback completed");
    }

    console.error("🛑 [addUser] Transaction failed, rolled back");
    throw err;

  } finally {
    if (conn) {
      console.log("🔓 [addUser] Releasing database connection");
      conn.release();
    }
    console.log("🏁 [addUser] Function execution completed");
  }
};

const addUserBranch = async (details) => {
  let conn;
  try {
    conn = await pool.getConnection();

    const result = await conn.query(
      `INSERT INTO user_branch 
        (tenant_id, branch_id, user_id, created_by)
       VALUES (?,?,?,?)`,
      [
        details.tenant_id || null,
        details.branch_id || null,
        details.user_id,
        details.created_by,
      ],
    );

    return result;
  } catch (err) {
    throw err;
  } finally {
    if (conn) conn.release();
  }
};

const updateUserBranch = async (tenant_id, user_id, branch_ids, updated_by) => {
  let conn;
  try {
    conn = await pool.getConnection();

    // 1) DELETE OLD MAPPINGS
    await conn.query(
      `DELETE FROM user_branch WHERE tenant_id = ? AND user_id = ?`,
      [tenant_id, user_id],
    );

    // 2) INSERT NEW MAPPINGS
    if (branch_ids && branch_ids.length > 0) {
      for (const branch_id of branch_ids) {
        if (!branch_id || branch_id === "," || isNaN(branch_id)) continue; // ⛔ ignore invalid values

        await conn.query(
          `INSERT INTO user_branch (tenant_id, branch_id, user_id, created_by)
           VALUES (?, ?, ?, ?)`,
          [tenant_id, branch_id, user_id, updated_by],
        );
      }
    }

    return true;
  } catch (err) {
    throw err;
  } finally {
    if (conn) conn.release();
  }
};

// =============================
// SESSION LOGIN ACTIVITY
// =============================
const sessionActivityLogin = async (details) => {
  let conn;
  try {
    conn = await pool.getConnection();

    const result = await conn.query(
      `INSERT INTO user_activity (user_id, ip_address, browser, device, login_time)
       VALUES (?,?,?,?,?)`,
      [
        details.user_id,
        details.ip_address,
        details.browser,
        details.device,
        details.login_time,
      ],
    );

    if (!result.insertId) throw new AppError("Query error", 500);
    return result;
  } catch (err) {
    throw err;
  } finally {
    if (conn) conn.release();
  }
};

// =============================
// SESSION LOGOUT ACTIVITY
// =============================
const sessionActivityLogout = async (details) => {
  let conn;
  try {
    conn = await pool.getConnection();

    const result = await conn.query(
      `UPDATE user_activity 
       SET logout_time=?, duration=? 
       WHERE user_id=? AND logout_time IS NULL`,
      [details.logout_time, details.duration, details.user_id],
    );

    return result;
  } catch (err) {
    throw err;
  } finally {
    if (conn) conn.release();
  }
};

// =============================
// LOGIN (USERNAME + PASSWORD)
// =============================
// const login = async (full_name, password) => {
//   let conn;
//   try {
//     conn = await pool.getConnection();

//     const result = await conn.query(
//       "SELECT * FROM user WHERE full_name=? AND password_hash=?",
//       [full_name, password]
//     );

//     if (result.length === 0)
//       throw new AppError("Username and password invalid", 404);

//     return result;
//   } catch (err) {
//     throw err;
//   } finally {
//     if (conn) conn.release();
//   }
// };

// =============================
// LOGIN (USERNAME ONLY)
// =============================
// const loginUser = async (full_name) => {
//   let conn;
//   try {
//     conn = await pool.getConnection();

//     const result = await conn.query("SELECT * FROM user WHERE full_name=?", [
//       full_name,
//     ]);

//     if (result.length === 0) throw new AppError("Username is not found", 404);

//     return result;
//   } catch (err) {
//     throw err;
//   } finally {
//     if (conn) conn.release();
//   }
// };

// =============================
// GET ALL USERS
// =============================
const getAllUser = async () => {
  let conn;
  try {
    conn = await pool.getConnection();
    return await conn.query(
      `SELECT ${cols(USER_PUBLIC)} FROM user ORDER BY user_id DESC`,
    );
  } catch (err) {
    throw err;
  } finally {
    if (conn) conn.release();
  }
};

// =============================
// GET USER BY ID
// =============================
const getUser = async (user_id) => {
  let conn;
  try {
    conn = await pool.getConnection();
    return await conn.query(
      `SELECT ${cols(USER_PUBLIC)} FROM user WHERE user_id=?`,
      [user_id],
    );
  } catch (err) {
    throw err;
  } finally {
    if (conn) conn.release();
  }
};

// =============================
// GET USER BY KEYCLOAK ID
// =============================
const getUserByAuthSubject = async (auth_subject_id) => {
  // console.log("auth_subject_id:", auth_subject_id);
  let conn;
  try {
    conn = await pool.getConnection();
    // console.log("conn:", conn);
    return await conn.query(`SELECT ${cols(USER_PUBLIC)} FROM user WHERE auth_subject_id=?`, [
      auth_subject_id,
    ]);
  } catch (err) {
    throw err;
  } finally {
    if (conn) conn.release();
  }
};

// =============================
// GET USER BY TENANT + USERNAME
// =============================
const getUserByTenantIdAndUserName = async (tenant_id, username) => {
  let conn;
  try {
    conn = await pool.getConnection();

    return await conn.query(
      // USER_AUTH: this is the login path and genuinely needs the hash.
      // The caller must not return this row to the client.
      `SELECT ${cols(USER_AUTH)} FROM user WHERE tenant_id=? AND username=? AND status='A'`,
      [tenant_id, username],
    );
  } catch (err) {
    throw err;
  } finally {
    if (conn) conn.release();
  }
};

const getAllUserByTenantIdAndBranchId = async (tenant_id, branch_id) => {
  let conn;
  try {
    conn = await pool.getConnection();

    const query = `
      SELECT 
        u.user_id,
        u.first_name,
        u.auth_subject_id,
        u.last_name,
        u.username,
        u.role,
        u.status,
        u.user_photo,
        u.id_card_photo,
        u.phone_number,
        u.aadhaar_number,
        u.email,
        u.address,
        u.pincode,

        JSON_ARRAYAGG(
          JSON_OBJECT(
            'branch_id', b.branch_id,
            'branch_name', b.branch_name
          )
        ) AS branches

      FROM user u
      JOIN user_branch ub ON ub.user_id = u.user_id
      JOIN branch b ON b.branch_id = ub.branch_id

      WHERE ub.tenant_id = ?
        AND (? IS NULL OR ub.branch_id = ?)

      GROUP BY u.user_id
    `;

    return await conn.query(query, [tenant_id, "branch_id", branch_id]);
  } catch (err) {
    throw err;
  } finally {
    if (conn) conn.release();
  }
};

// =============================
// GET USERS BY TENANT + BRANCH
// =============================
const getAllUserByTenantIdAndBranchIdAndUserId = async (
  tenant_id,
  branch_id,
) => {
  let conn;
  try {
    conn = await pool.getConnection();

    return await conn.query(
      `SELECT ${cols(USER_PUBLIC)} FROM user WHERE tenant_id=? AND branch_id=? AND status='A'`,
      [tenant_id, branch_id],
    );
  } catch (err) {
    throw err;
  } finally {
    if (conn) conn.release();
  }
};

// =============================
// UPDATE USER
// =============================
const updateUser = async (user_id, details) => {
  let conn;
  try {
    conn = await pool.getConnection();

    const result = await conn.query(
      `UPDATE user SET 
          tenant_id=?, first_name=?, last_name=?, email=?, phone_number=?, 
          user_photo=?, id_card_photo=?, role=?, status=?, updated_by=?, auth_subject_id=?, 
          username=?, aadhaar_number=?, address=?, district=?,city=?, state=?, country=?, pincode=?
       WHERE user_id=?`,
      [
        details.tenant_id,
        details.first_name || null,
        details.last_name || null,
        details.email,
        details.phone_number,
        details.user_photo,
        details.id_card_photo,
        details.role,
        details.status,
        details.updated_by,
        details.auth_subject_id,
        details.username,
        details.aadhaar_number,
        details.address,
        details.district,
        details.city,
        details.state,
        details.country,
        details.pincode,
        user_id,
      ],
    );

    if (result.affectedRows === 0) throw new AppError("Query error", 500);

    // ⭐ UPDATE USER BRANCH MAPPINGS
    await updateUserBranch(
      details.tenant_id,
      user_id,
      details.branch_ids || [],
      details.updated_by,
    );

    return result;
  } catch (err) {
    throw err;
  } finally {
    if (conn) conn.release();
  }
};
const updateUserPassword = async (password, username) => {
  let conn;
  try {
    conn = await pool.getConnection();

    const result = await conn.query(
      `UPDATE user SET 
          password_hash=?
       WHERE username=?`,
      [password, username],
    );

    if (result.affectedRows === 0) throw new AppError("Query error", 500);

    return result.affectedRows;
  } catch (err) {
    throw err;
  } finally {
    if (conn) conn.release();
  }
};

// =============================
// DELETE USER
// =============================
const deleteUser = async (user_id) => {
  let conn;
  try {
    conn = await pool.getConnection();

    const result = await conn.query("DELETE FROM user WHERE user_id=?", [
      user_id,
    ]);

    if (result.affectedRows === 0) throw new AppError("Query error", 500);

    return result;
  } catch (err) {
    throw err;
  } finally {
    if (conn) conn.release();
  }
};

// =============================
// GET USER BY TENANT
// =============================
const getAllUserByTenantId = async (tenant_id) => {
  let conn;
  try {
    conn = await pool.getConnection();
    return await conn.query(`SELECT ${cols(USER_PUBLIC)} FROM user WHERE tenant_id=?`, [
      tenant_id,
    ]);
  } catch (err) {
    throw err;
  } finally {
    if (conn) conn.release();
  }
};

// =============================
// GET USER BY USER_ID + TENANT_ID
// =============================
const getUserByUserIdAndTenantId = async (user_id, tenant_id) => {
  let conn;
  try {
    conn = await pool.getConnection();

    const result = await conn.query(
      `SELECT ${cols(USER_PUBLIC)} FROM user WHERE user_id=? AND tenant_id=?`,
      [user_id, tenant_id],
    );

    if (result.length === 0) throw new AppError("User not found", 409);

    return result;
  } catch (err) {
    throw err;
  } finally {
    if (conn) conn.release();
  }
};

// =============================
// GET USER BY FULLNAME
// =============================
// const getUserByFullname = async (full_name) => {
//   let conn;
//   try {
//     conn = await pool.getConnection();

//     return await conn.query("SELECT * FROM user WHERE full_name=?", [
//       full_name,
//     ]);
//   } catch (err) {
//     throw err;
//   } finally {
//     if (conn) conn.release();
//   }
// };

// =============================
// GET USER BY TENANT + FULLNAME
// =============================
// const getUserByTenantIdAndFullname = async (tenant_id, full_name) => {
//   let conn;
//   try {
//     conn = await pool.getConnection();

//     return await conn.query(
//       "SELECT * FROM user WHERE full_name=? AND tenant_id=?",
//       [full_name, tenant_id]
//     );
//   } catch (err) {
//     throw err;
//   } finally {
//     if (conn) conn.release();
//   }
// };

// =============================
// GET USER BY EMAIL + PHONE (DUPLICATE CHECK)
// =============================
const getUserByEmailAndPhoneNumber = async (email, phone_number) => {
  let conn;
  try {
    conn = await pool.getConnection();

    return await conn.query(
      // Existence check only — no need to pull the whole row.
      "SELECT user_id FROM user WHERE email=? OR phone_number=?",
      [email, phone_number],
    );
  } catch (err) {
    throw err;
  } finally {
    if (conn) conn.release();
  }
};

// =============================
// DUPLICATE CHECK EXCLUDE USER_ID
// =============================
const getUserByEmailAndPhoneNumberExcludeUserId = async (
  email,
  phone_number,
  id,
) => {
  let conn;
  try {
    conn = await pool.getConnection();

    return await conn.query(
      "SELECT user_id FROM user WHERE user_id<>? AND (email=? OR phone_number=?)",
      [id, email, phone_number],
    );
  } catch (err) {
    throw err;
  } finally {
    if (conn) conn.release();
  }
};

// =============================
// GET USER BY TENANT + BRANCH + USERNAME
// =============================
const getUserByTenantIdAndBranchIdAndUsername = async (
  tenant_id,
  branch_id,
  username,
) => {
  let conn;
  try {
    conn = await pool.getConnection();

    return await conn.query(
      "SELECT user_id FROM user WHERE tenant_id=? AND branch_id=? AND username=?",
      [tenant_id, branch_id, username],
    );
  } catch (err) {
    throw err;
  } finally {
    if (conn) conn.release();
  }
};

module.exports = {
  addUser,
  getAllUser,
  getUser,
  updateUser,
  deleteUser,
  // loginUser,
  sessionActivityLogin,
  sessionActivityLogout,
  // login,
  getAllUserByTenantId,
  getUserByUserIdAndTenantId,
  getUserByEmailAndPhoneNumber,
  getUserByTenantIdAndBranchIdAndUsername,
  // getUserByFullname,
  getUserByEmailAndPhoneNumberExcludeUserId,
  // getUserByTenantIdAndFullname,
  getAllUserByTenantIdAndBranchIdAndUserId,
  getUserByTenantIdAndUserName,
  getUserByAuthSubject,
  getAllUserByTenantIdAndBranchId,
  updateUserPassword,
};

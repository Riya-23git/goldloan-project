const pool = require("../Config/DbConfig");
const { AppError } = require("../Logics/AppError");

// Function to add multiple gold_ids to a loan.
// externalConn: a caller inside a transaction (LoanWrite.addLoan during a
// renewal) passes its own connection. Inserting on a separate connection
// waited on the uncommitted loan row and failed with "Lock wait timeout".
async function addLoanGold(goldIds, externalConn = null) {
  const conn = externalConn || (await pool.getConnection());
  const ownsConn = !externalConn;

  const placeholders = goldIds.map(() => "(?, ?)").join(", ");
  const flatValues = goldIds.flat();

  const sql = `INSERT INTO loan_gold (loan_id, gold_id) VALUES ${placeholders}`;

  try {
    const result = await conn.query(sql, flatValues);
    return result;
  } catch (err) {
    console.error("Error inserting loan_gold:", err);
    throw new AppError(err.message, 404);
  } finally {
    if (ownsConn) conn.release();
  }
}

// // Example usage
// addLoanGold(1, [101, 102, 103]); // Adds gold IDs 101, 102, 103 to loan ID 1

async function getGoldByLoan(loanId) {
  const conn = await pool.getConnection();
  const sql = "SELECT gold_id FROM loan_gold WHERE loan_id = ?";
  try {
    const rows = await conn.query(sql, [loanId]);
    //console.log("Gold IDs for Loan:", rows);
    return rows;
  } catch (err) {
    console.error("Error fetching gold_ids:", err);
    throw new AppError(err.message, 404);
  } finally {
    conn.release();
  }
}

const getGoldDetailsByLoan = async (loan_id) => {
  const conn = await pool.getConnection();
  try {
    const rows = await conn.query(
      `SELECT 
        g.*
      FROM loan_gold lg
      INNER JOIN gold g ON g.gold_id = lg.gold_id
      WHERE lg.loan_id = ?`,
      [loan_id]
    );

    // console.log('Gold rows:', rows); // ✅ Should show all rows
    return rows; // returns array of all gold items
  } catch (error) {
    console.error("Error fetching gold details:", error);
    throw error;
  } finally {
    conn.release();
  }
};

// Example usage
//   getGoldByLoan(1);

async function updateLoanGold(loanId, oldGoldId, newGoldId) {
  const conn = await pool.getConnection();

  const sql =
    "UPDATE loan_gold SET gold_id = ? WHERE loan_id = ? AND gold_id = ?";
  try {
    const result = await conn.query(sql, [newGoldId, loanId, oldGoldId]);
    //console.log("Updated Rows:", result.affectedRows);
    return result;
  } catch (err) {
    console.error("Error updating loan_gold:", err);
    throw new AppError(err.message, 404);
  } finally {
    conn.release();
  }
}

async function deleteGoldFromLoan(loanId, goldId) {
  const conn = await pool.getConnection();
  const sql = "DELETE FROM loan_gold WHERE loan_id = ? AND gold_id = ?";
  try {
    const result = await conn.query(sql, [loanId, goldId]);
    //console.log("Deleted Rows:", result.affectedRows);
    return result;
  } catch (err) {
    console.error("Error deleting gold_id:", err);
    throw new AppError(err.message, 404);
  } finally {
    conn.release();
  }
}

async function deleteAllGoldFromLoan(loanId) {
  const conn = await pool.getConnection();
  const sql = "DELETE FROM loan_gold WHERE loan_id = ?";
  try {
    const result = await conn.query(sql, [loanId]);
    //console.log("Deleted Rows:", result.affectedRows);
    return result;
  } catch (err) {
    console.error("Error deleting all gold_ids:", err);
    throw new AppError(err.message, 404);
  } finally {
    conn.release();
  }
}

const getLoanByGoldId = async (gold_id) => {
  const conn = await pool.getConnection();

  const result = await conn.query(
    "SELECT loan_id FROM loan_gold WHERE gold_id=?",
    [gold_id]
  );
  conn.release();

  return result;
};

const getLoanByGoldExcludeId = async (loan_id, gold_id) => {
  const conn = await pool.getConnection();

  const result = await conn.query(
    "SELECT loan_id FROM loan_gold WHERE loan_id!=? and gold_id=? ",
    [loan_id, gold_id]
  );
  conn.release();

  return result;
};

module.exports = {
  addLoanGold,
  getGoldByLoan,
  updateLoanGold,
  deleteGoldFromLoan,
  deleteAllGoldFromLoan,
  getLoanByGoldId,
  getLoanByGoldExcludeId,
  getGoldDetailsByLoan,
};

//   // Example usage
//   deleteAllGoldFromLoan(1); // Removes all gold_ids associated with loan_id 1

//   // Example usage
//   deleteGoldFromLoan(1, 102); // Removes gold_id 102 from loan_id 1

//   // Example usage
//   updateLoanGold(1, 101, 105); // Change gold_id 101 to 105 for loan_id 1

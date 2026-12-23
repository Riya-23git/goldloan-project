const pool = require("../Config/DbConfig");
const { AppError } = require("../Logics/AppError");
const { serializeBigInt } = require("../utils/BuildUserContext");
const { normalizeRows } = require("../utils/Convertion");
const { formatYMD } = require("../utils/Date");

const addRenewal = async (details) => {
  const conn = await pool.getConnection();
  const loanService = require("./LoanService");

  try {
    // 🔧 FIX #5 — the whole renewal is now ONE transaction.
    //
    // Previously this method had NO transaction at all. It created the new
    // loan (on its own separate connection), inserted the renewal row, and
    // flipped the old loan's status — three independent writes. A failure
    // after the first left TWO live loans against the same gold, the old
    // loan never settled and no payment recorded. Now every write below shares
    // this connection and commits or rolls back together.
    await conn.beginTransaction();

    // 1️⃣ Fetch old loan (locked) & branch info
    const oldLoanRows = await conn.query(
      `SELECT l.*, b.branch_code
         FROM loan l
         LEFT JOIN branch b ON l.branch_id = b.branch_id
        WHERE l.loan_id = ? AND l.tenant_id = ?
        FOR UPDATE`,
      [details.loan_id, details.tenant_id],
    );

    if (oldLoanRows.length === 0) {
      throw new AppError("Original loan not found", 404);
    }

    const oldLoan = oldLoanRows[0];

    // A loan that is already renewed or closed cannot be renewed again.
    if (["RN", "C", "CL"].includes(String(oldLoan.loan_status))) {
      throw new AppError(
        `Loan cannot be renewed from status '${oldLoan.loan_status}'`,
        400,
      );
    }

    // 2️⃣ Only proceed if renewal is approved — we need new_loan_id
    if (details.status !== "A" && details.status !== "P") {
      throw new AppError("Renewal must be approved to create a new loan", 400);
    }

    // 3️⃣ Build the new loan.
    const renewalUnit = (details.renewal_tenure_unit || "M").toUpperCase();
    const renewalTenure = Number(details.renewal_tenure) || 1;

    // 🔧 FIX #25 — the next due date was hardcoded to +30 days regardless of
    // the renewal tenure unit. Derive it from the actual unit/tenure instead.
    const renewalStart = new Date(details.renewal_date);
    const nextDue = new Date(renewalStart);
    if (renewalUnit === "D") {
      nextDue.setDate(nextDue.getDate() + (renewalTenure > 30 ? 30 : renewalTenure));
    } else if (renewalUnit === "Y") {
      nextDue.setFullYear(nextDue.getFullYear() + renewalTenure);
    } else {
      nextDue.setMonth(nextDue.getMonth() + renewalTenure);
    }
    const next_due_date = formatYMD(nextDue);

    // Gold items carried over from the old loan.
    const goldsRaw = await conn.query(
      `SELECT gold_id FROM loan_gold WHERE loan_id = ?`,
      [details.loan_id],
    );
    const gold_ids = normalizeRows(goldsRaw)
      .filter((row) => row?.gold_id != null)
      .map((row) => Number(row.gold_id));

    const newLoanDetails = {
      tenant_id: oldLoan.tenant_id,
      branch_id: oldLoan.branch_id,
      user_id: details.user_id,
      customer_id: oldLoan.customer_id,
      branch_code: oldLoan.branch_code,
      payment_type: oldLoan.payment_type,
      nominee_name: oldLoan.nominee_name,
      nominee_relation: oldLoan.nominee_relation,
      nominee_aadhar: oldLoan.nominee_aadhar,
      referral_by: oldLoan.referral_by,
      referral_from: oldLoan.referral_from,
      appraised_value: oldLoan.appraised_value,
      gold_rate: oldLoan.gold_rate,
      loan_amount:
        Number(details.renewal_principal) + Number(details.balance_amount),
      loan_tenure: renewalTenure,
      interest_rate: details.renewal_interest,
      interest_calculation_period: renewalUnit,
      appraiser_fee: details.appraiser_fee || 0,
      document_charges: details.document_charges || 0,
      customize_fine: oldLoan.customize_fine || 0,
      loan_date: formatYMD(details.renewal_date),
      next_due_date,
      loan_status: "A",
      scheme_details: oldLoan.scheme_details,
      principle_payamount: 0,
      created_by: details.created_by,
      gold_ids,
    };

    let no_of_due = 0;
    if (renewalUnit === "D") no_of_due = Math.ceil(renewalTenure / 30);
    else if (renewalUnit === "Y") no_of_due = renewalTenure * 12;
    else no_of_due = renewalTenure;
    no_of_due = Math.max(1, no_of_due);

    // 🔧 FIX #5 — create the new loan ON THIS transaction connection.
    const newLoan = await loanService.addLoan(newLoanDetails, no_of_due, conn);
    const new_loan_id = newLoan.loan_id;

    // 4️⃣ Insert the renewal record.
    const renewalResult = await conn.query(
      `INSERT INTO renewal (
        old_loan_id, new_loan_id, tenant_id, branch_id, user_id,
        renewal_date, renewed_amount, renewal_tenure, renewal_interest_rate,
        renewal_fee, approved_by, status, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        details.loan_id,
        new_loan_id,
        details.tenant_id,
        details.branch_id,
        details.user_id,
        formatYMD(details.renewal_date),
        Number(details.renewal_principal) + Number(details.balance_amount),
        renewalTenure,
        details.renewal_interest,
        Number(details.document_charges || 0) + Number(details.appraiser_fee || 0),
        details.approved_by || null,
        details.status === "A" ? "A" : "OD",
        details.created_by,
      ],
    );

    const renewalId = Number(renewalResult.insertId);

    // 5️⃣ Settle the old loan: mark it renewed. Scoped by tenant so a bad
    // loan_id cannot touch another tenant's row.
    const upd = await conn.query(
      `UPDATE loan SET loan_status = 'RN', updated_by = ?, updated_at = NOW()
        WHERE loan_id = ? AND tenant_id = ?`,
      [details.created_by || "SYSTEM", details.loan_id, details.tenant_id],
    );
    if (!upd.affectedRows) {
      throw new AppError("Failed to update original loan status", 500);
    }

    await conn.commit();

    return {
      renewal_id: renewalId,
      new_loan_id,
      packet_number_code: newLoan.packet_number_code,
    };
  } catch (error) {
    await conn.rollback();
    if (error instanceof AppError) throw error;
    throw new AppError("Failed to process renewal", 500);
  } finally {
    conn.release();
  }
};

const getAllRenewal = async () => {
  const conn = await pool.getConnection();
  const results = await conn.query(
    "select * from renewal order by renewal_id desc "
  );
  conn.release();

  const renewal = results.map((result) => ({
    ...result,
    previous_amount: result.previous_amount,
    renewed_amount: result.renewed_amount,
    renewal_interest_rate: result.renewal_interest_rate,
    renewal_fee: result.renewal_fee,
  }));

  return renewal;
};

const getAllRenewalByTenantId = async (tenant_id) => {
  //console.log(tenant_id);

  const conn = await pool.getConnection();
  const results = await conn.query("select * from renewal where tenant_id=? ", [
    tenant_id,
  ]);
  conn.release();

  const renewal = results.map((result) => ({
    ...result,
    previous_amount: result.previous_amount.toString(),
    renewed_amount: result.renewed_amount.toString(),
    renewal_interest_rate: result.renewal_interest_rate.toString(),
    renewal_fee: result.renewal_fee.toString(),
  }));

  return renewal;
};

const getAllRenewalByTenantIdByBranchId = async (tenant_id, branch_id) => {
  //console.log(tenant_id);

  const conn = await pool.getConnection();
  const results = await conn.query(
    "select * from renewal where tenant_id=? and branch_id=? ",
    [tenant_id, branch_id]
  );
  conn.release();

  const renewal = results.map((result) => ({
    ...result,
    previous_amount: result.previous_amount.toString(),
    renewed_amount: result.renewed_amount.toString(),
    renewal_interest_rate: result.renewal_interest_rate.toString(),
    renewal_fee: result.renewal_fee.toString(),
  }));

  return renewal;
};

const getAllRenewalByTenantIdAndBranchIdLoanId = async (
  tenant_id,
  branch_id,
  loan_id
) => {
  const conn = await pool.getConnection();
  try {
    const TIMEZONE = process.env.TIMEZONE || "Asia/Kolkata";

    const formatYMD = (date) => {
      if (!date) return null;
      const d = new Date(date);
      return isNaN(d)
        ? null
        : d.toLocaleDateString("en-CA", { timeZone: TIMEZONE });
    };

    const results = await conn.query(
      `SELECT * FROM renewal 
       WHERE tenant_id = ? AND branch_id = ? AND new_loan_id = ? 
       ORDER BY renewal_id DESC`,
      [tenant_id, branch_id, loan_id]
    );

    // Format all date fields (adjust field names as needed)
    return results.map((row) => ({
      ...row,
      renewal_date: row.renewal_date ? formatYMD(row.renewal_date) : null,
      next_renewal_date: row.next_renewal_date
        ? formatYMD(row.next_renewal_date)
        : null,
      created_at: row.created_at ? formatYMD(row.created_at) : null,
    }));
  } catch (err) {
    console.error("Error in getAllRenewalByTenantIdAndBranchIdLoanId:", err);
    throw new AppError(err.message, 404);
  } finally {
    if (conn) conn.release();
  }
};

const getRenewal = async (renewal_id) => {
  const conn = await pool.getConnection();

  const result = await conn.query("select * from renewal where renewal_id =?", [
    renewal_id,
  ]);
  conn.release();

  if (result.length == 0) throw new AppError("renewalId not found", 404);

  const renewal = result.map((r) => ({
    ...r,
    previous_amount: r.previous_amount.toString(),
    renewed_amount: r.renewed_amount.toString(),
    renewal_interest_rate: r.renewal_interest_rate.toString(),
    renewal_fee: r.renewal_fee.toString(),
  }));

  return renewal;
};

// const getLatestRenewalDetailsByloanId = async (tenant_id, branch_id, loan_id) => {
//   const conn = await pool.getConnection();

//   const query = `
//     SELECT
//       r.old_loan_id,
//       DATE_FORMAT(r.renewal_date, '%Y-%m-%d') AS renewal_date,
//       DATE_FORMAT(
//         DATE_ADD(r.renewal_date, INTERVAL r.renewal_tenure MONTH),
//         '%Y-%m-%d'
//       ) AS renewal_end_date,
//       r.renewal_tenure,
//       r.renewal_interest_rate,
//       r.renewed_amount
//     FROM renewal r
//     INNER JOIN (
//         SELECT loan_id, MAX(renewal_date) AS latest_renewal_date
//         FROM renewal
//         WHERE status = 'A'
//         GROUP BY loan_id
//     ) latest ON r.old_loan_id = latest.loan_id AND r.renewal_date = latest.latest_renewal_date
//     WHERE r.status = 'A'
//       AND r.tenant_id = ?
//       AND r.branch_id = ?
//       AND r.old_loan_id = ?
//   `;

//   const [result] = await conn.query(query, [tenant_id, branch_id, loan_id]);

//   conn.release();

//   if (result.length === 0) throw new AppError("Renewal not found", 404);

//   return result[0]; // Return single latest renewal
// };

const getLatestRenewalDetailsByloanId = async (
  tenant_id,
  branch_id,
  loan_id
) => {
  const conn = await pool.getConnection();

  try {
    // Fetch latest renewal
    const [renewal] = await conn.query(
      `SELECT 
         r.old_loan_id,
         r.renewal_date,
         r.renewal_tenure AS loan_tenure,
         r.renewal_interest_rate AS interest_rate,
         r.renewed_amount AS loan_amount,
         l.payment_type,
         l.loan_status,
         CONCAT(c.first_name, ' ', c.last_name) AS customer_name
       FROM renewal r
       JOIN loan l ON r.old_loan_id = l.loan_id
       JOIN customer c ON c.customer_id = l.customer_id
       WHERE r.status = 'A'
         AND r.tenant_id = ?
         AND r.branch_id = ?
         AND r.old_loan_id = ?
       ORDER BY r.renewal_date DESC
       LIMIT 1`,
      [tenant_id, branch_id, loan_id]
    );

    if (!renewal) return null;

    const P = parseFloat(renewal.loan_amount);
    const n = parseInt(renewal.loan_tenure || 12);
    const annualRate = parseFloat(renewal.interest_rate || 0);
    const loanType = renewal.payment_type;

    let totalInterest = 0;
    let totalAmount = 0;
    let monthlyPayment = 0;
    let monthlyInterest = 0;

    if (loanType === "E") {
      // Simple Interest Calculation for EMI type
      const T = n / 12; // time in years
      totalInterest = (P * annualRate * T) / 100; // I = P*R*T/100
      totalAmount = P + totalInterest; // A = P + I
      monthlyPayment = totalAmount / n; // monthly payment = A / n
    } else if (loanType === "BP") {
      // Bullet Payment (interest paid at end)
      const T = n / 12;
      totalInterest = (P * annualRate * T) / 100;
      totalAmount = P + totalInterest;
    } else if (loanType === "BPM") {
      // Bullet Payment with monthly interest
      const T = n / 12;
      totalInterest = (P * annualRate * T) / 100;
      totalAmount = P + totalInterest;
      // monthlyInterest = totalInterest / n;
      monthlyInterest = totalInterest;
    }
    const formatDate = (date) =>
      date ? new Date(date).toISOString().split("T")[0] : null;

    // Amount paid after latest renewal
    const [amountPaidResult] = await conn.query(
      `SELECT COALESCE(SUM(total), 0) AS amount_paid
       FROM payment
       WHERE loan_id = ? AND payment_status = 'P' AND receipt_date >= ?`,
      [loan_id, renewal.renewal_date]
    );

    return {
      ...renewal,
      loan_date: formatDate(renewal.renewal_date),
      tenure_end_date: formatDate(
        new Date(
          new Date(renewal.renewal_date).setMonth(
            new Date(renewal.renewal_date).getMonth() + n
          )
        )
      ),
      total_interest: parseFloat(totalInterest.toFixed(2)),
      total_amount: parseFloat(totalAmount.toFixed(2)),
      monthly_payment: parseFloat(monthlyPayment.toFixed(2)),
      monthly_interest: parseFloat(monthlyInterest.toFixed(2)),
      amount_paid: amountPaidResult.amount_paid || 0,
      balance_amount: parseFloat(
        (totalAmount - (amountPaidResult.amount_paid || 0)).toFixed(2)
      ),
    };
  } catch (error) {
    console.error("Error in getLatestRenewalDetailsByloanId:", error);
    throw error;
  } finally {
    conn.release();
  }
};

// const getLatestRenewalDetailsByloanId = async (tenant_id, branch_id, loan_id = null) => {
//   const conn = await pool.getConnection();

//   try {
//     // Base query with optional loan_id filter
//     const query = `
//       SELECT
//         l.loan_id,
//         l.loan_amount AS original_loan_amount,
//         l.interest_rate AS original_interest_rate,
//         l.loan_tenure AS original_tenure,
//         l.payment_type,
//         l.loan_status,
//         COALESCE(r.renewed_amount, l.loan_amount) AS current_amount,
//         COALESCE(r.renewal_tenure, l.loan_tenure) AS current_tenure,
//         COALESCE(r.renewal_interest_rate, l.interest_rate) AS current_interest_rate,
//         DATE_FORMAT(l.loan_date, '%Y-%m-%d') AS loan_date,
//         DATE_FORMAT(DATE_ADD(l.loan_date, INTERVAL l.loan_tenure MONTH), '%Y-%m-%d') AS tenure_end_date,
//         DATE_FORMAT(r.renewal_date, '%Y-%m-%d') AS latest_renewal_date,
//         DATE_FORMAT(DATE_ADD(r.renewal_date, INTERVAL r.renewal_tenure MONTH), '%Y-%m-%d') AS renewal_end_date,
//         COALESCE(SUM(p.total), 0) AS total_paid,
//         COUNT(p.payment_id) AS total_payment_count,
//         CASE
//           WHEN l.payment_type = 'E' THEN
//             ROUND(
//               (COALESCE(r.renewed_amount, l.loan_amount) * ((COALESCE(r.renewal_interest_rate, l.interest_rate) / 1200) * POWER(1 + (COALESCE(r.renewal_interest_rate, l.interest_rate) / 1200), COALESCE(r.renewal_tenure, l.loan_tenure)))) /
//               (POWER(1 + (COALESCE(r.renewal_interest_rate, l.interest_rate) / 1200), COALESCE(r.renewal_tenure, l.loan_tenure)) - 1) * COALESCE(r.renewal_tenure, l.loan_tenure),
//               2
//             )
//           ELSE
//             ROUND(
//               COALESCE(r.renewed_amount, l.loan_amount) + (COALESCE(r.renewed_amount, l.loan_amount) * COALESCE(r.renewal_interest_rate, l.interest_rate) * COALESCE(r.renewal_tenure, l.loan_tenure) / 12 / 100),
//               2
//             )
//         END AS total_amount_due,
//         ROUND(
//           CASE
//             WHEN l.payment_type = 'E' THEN
//               (COALESCE(r.renewed_amount, l.loan_amount) * ((COALESCE(r.renewal_interest_rate, l.interest_rate) / 1200) * POWER(1 + (COALESCE(r.renewal_interest_rate, l.interest_rate) / 1200), COALESCE(r.renewal_tenure, l.loan_tenure)))) /
//               (POWER(1 + (COALESCE(r.renewal_interest_rate, l.interest_rate) / 1200), COALESCE(r.renewal_tenure, l.loan_tenure)) - 1)
//             ELSE
//               (COALESCE(r.renewed_amount, l.loan_amount) * COALESCE(r.renewal_interest_rate, l.interest_rate) / 12 / 100)
//           END,
//           2
//         ) AS monthly_due,
//         ROUND(
//           (CASE
//             WHEN l.payment_type = 'E' THEN
//               (COALESCE(r.renewed_amount, l.loan_amount) * ((COALESCE(r.renewal_interest_rate, l.interest_rate) / 1200) * POWER(1 + (COALESCE(r.renewal_interest_rate, l.interest_rate) / 1200), COALESCE(r.renewal_tenure, l.loan_tenure)))) /
//               (POWER(1 + (COALESCE(r.renewal_interest_rate, l.interest_rate) / 1200), COALESCE(r.renewal_tenure, l.loan_tenure)) - 1) * COALESCE(r.renewal_tenure, l.loan_tenure)
//             ELSE
//               COALESCE(r.renewed_amount, l.loan_amount) + (COALESCE(r.renewed_amount, l.loan_amount) * COALESCE(r.renewal_interest_rate, l.interest_rate) * COALESCE(r.renewal_tenure, l.loan_tenure) / 12 / 100)
//           END
//           - COALESCE(SUM(p.total), 0), 2
//         ) AS balance_amount
//       FROM loan l
//       LEFT JOIN (
//         SELECT r1.*
//         FROM renewal r1
//         INNER JOIN (
//           SELECT loan_id, MAX(renewal_date) AS latest_date
//           FROM renewal
//           WHERE status = 'A'
//           GROUP BY loan_id
//         ) r2 ON r1.old_loan_id = r2.old_loan_id AND r1.renewal_date = r2.latest_date
//       ) r ON r.old_loan_id = l.loan_id
//       LEFT JOIN payment p ON p.loan_id = l.loan_id AND p.payment_status = 'P'
//       WHERE l.tenant_id = ? AND l.branch_id = ?
//       ${loan_id ? "AND l.loan_id = ?" : ""}
//       GROUP BY l.loan_id, l.loan_amount, l.interest_rate, l.loan_tenure, l.payment_type, l.loan_status,
//                r.renewed_amount, r.renewal_tenure, r.renewal_interest_rate, r.renewal_date
//     `;

//     const params = loan_id ? [tenant_id, branch_id, loan_id] : [tenant_id, branch_id];
//     const results = await conn.query(query, params);

//     return results;
//   } catch (error) {
//     console.error("Error fetching tenant-branch payment summary:", error);
//     throw error;
//   } finally {
//     conn.release();
//   }
// };

// const getLoanRenewalByTenantIdAndBranchId = async (tenant_id, branch_id) => {
//   const conn = await pool.getConnection();
//   try {
//     const result = await conn.query(
//       `
// WITH LatestRenewal AS (
//     -- Get the latest renewal details for each loan within the specified tenant and branch
//     SELECT
//         r.old_loan_id,
//         MAX(r.renewal_date) AS latest_renewal_date,
//         MAX(r.renewal_tenure) AS latest_renewal_tenure
//     FROM
//         renewal r
//     INNER JOIN loan l ON r.old_loan_id = l.loan_id
//     WHERE
//         l.tenant_id = ? -- Tenant ID filter
//         AND l.branch_id = ? -- Branch ID filter
//         AND l.payment_type = 'BP' -- Filter for Bullet Payment
//     GROUP BY
//         r.old_loan_id
// ),
// LoanDueDates AS (
//     -- Determine the due date for each loan (using renewal or loan details)
//     SELECT
//         l.loan_id,
//         l.tenant_id,
//         l.branch_id,
//         CASE
//             WHEN lr.latest_renewal_date IS NOT NULL THEN DATE_ADD(lr.latest_renewal_date, INTERVAL lr.latest_renewal_tenure MONTH)
//             ELSE DATE_ADD(l.loan_date, INTERVAL l.loan_tenure MONTH)
//         END AS due_date,
//         lr.latest_renewal_date IS NOT NULL AS has_renewal
//     FROM
//         loan l
//     LEFT JOIN
//         LatestRenewal lr ON l.loan_id = lr.loan_id
//     WHERE
//         l.tenant_id = ? -- Tenant ID filter
//         AND l.branch_id = ? -- Branch ID filter
//         AND l.payment_type = 'BP' -- Filter for Bullet Payment
// ),
// OverdueLoans AS (
//     -- Check if the loan is overdue
//     SELECT
//         ldd.loan_id,
//         ldd.tenant_id,
//         ldd.branch_id,
//         ldd.due_date,
//         ldd.has_renewal,
//         CASE
//             WHEN ldd.due_date < CURDATE() THEN 1
//             ELSE 0
//         END AS is_overdue
//     FROM
//         LoanDueDates ldd
// ),
// InterestPaidStatus AS (
//     -- Check if the interest amount has been paid (based on renewal or loan)
//     SELECT
//         ol.loan_id,
//         ol.tenant_id,
//         ol.branch_id,
//         ol.is_overdue,
//         CASE
//             WHEN ol.has_renewal = 1 THEN
//                 EXISTS (
//                     SELECT 1
//                     FROM payment p
//                     INNER JOIN loan l ON p.loan_id = l.loan_id
//                     WHERE p.loan_id = ol.loan_id
//                       AND p.payment_status = 'C'
//                       AND p.total > 0
//                       AND l.tenant_id = ? -- Tenant ID filter
//                       AND l.branch_id = ? -- Branch ID filter
//                       AND l.payment_type = 'BP' -- Filter for Bullet Payment
//                 )
//             ELSE
//                 EXISTS (
//                     SELECT 1
//                     FROM payment p
//                     INNER JOIN loan l ON p.loan_id = l.loan_id
//                     WHERE p.loan_id = ol.loan_id
//                       AND p.payment_status = 'C'
//                       AND p.total > 0
//                       AND l.tenant_id = ? -- Tenant ID filter
//                       AND l.branch_id = ? -- Branch ID filter
//                       AND l.payment_type = 'BP' -- Filter for Bullet Payment
//                 )
//         END AS interest_paid
//     FROM
//         OverdueLoans ol
// )
// -- Final query to get loan IDs where the loan is overdue and interest has not been paid
// SELECT
//     ips.loan_id,
//     ips.tenant_id,
//     ips.branch_id
// FROM
//     InterestPaidStatus ips
// WHERE
//     ips.is_overdue = 1
//     AND ips.interest_paid = 0;
//       `,
//       [
//         tenant_id, branch_id, // For LatestRenewal
//         tenant_id, branch_id, // For LoanDueDates
//         tenant_id, branch_id, // For first EXISTS in InterestPaidStatus
//         tenant_id, branch_id  // For second EXISTS in InterestPaidStatus
//       ]
//     );

//     return result; // Return the query result
//   } catch (error) {
//     console.error("Error executing query:", error);
//     throw error; // Re-throw the error for further handling
//   } finally {
//     conn.release(); // Release the connection back to the pool
//   }
// };

// const getLoanRenewalByTenantId = async (tenant_id) => {
//   const conn = await pool.getConnection();
//   const result = await conn.query(
//    `WITH LatestRenewal AS (
//     -- Get the latest renewal details for each loan within the specified tenant and branch
//     SELECT
//         r.old_loan_id,
//         MAX(r.renewal_date) AS latest_renewal_date,
//         MAX(r.renewal_tenure) AS latest_renewal_tenure
//     FROM
//         renewal r
//     INNER JOIN loan l ON r.old_loan_id = l.loan_id
//     WHERE
//         l.tenant_id = ? -- Replace with the desired tenant_id

//     GROUP BY
//         r.old_loan_id
// ),
// LoanDueDates AS (
//     -- Determine the due date for each loan (using renewal or loan details)
//     SELECT
//         l.loan_id,
//         CASE
//             WHEN lr.latest_renewal_date IS NOT NULL THEN DATE_ADD(lr.latest_renewal_date, INTERVAL lr.latest_renewal_tenure MONTH)
//             ELSE DATE_ADD(l.loan_date, INTERVAL l.loan_tenure MONTH)
//         END AS due_date,
//         lr.latest_renewal_date IS NOT NULL AS has_renewal
//     FROM
//         loan l
//     LEFT JOIN
//         LatestRenewal lr ON l.loan_id = lr.loan_id
//     WHERE
//         l.tenant_id = ? -- Replace with the desired tenant_id

// ),
// OverdueLoans AS (
//     -- Check if the loan is overdue
//     SELECT
//         ldd.loan_id,
//         ldd.due_date,
//         ldd.has_renewal,
//         CASE
//             WHEN ldd.due_date < CURDATE() THEN 1
//             ELSE 0
//         END AS is_overdue
//     FROM
//         LoanDueDates ldd
// ),
// InterestPaidStatus AS (
//     -- Check if the interest amount has been paid (based on renewal or loan)
//     SELECT
//         ol.loan_id,
//         ol.is_overdue,
//         CASE
//             WHEN ol.has_renewal = 1 THEN
//                 EXISTS (
//                     SELECT 1
//                     FROM payment p
//                     INNER JOIN loan l ON p.loan_id = l.loan_id
//                     WHERE p.loan_id = ol.loan_id
//                       AND p.payment_status = 'C'
//                       AND p.total > 0
//                       AND l.tenant_id = ? -- Replace with the desired tenant_id

//                 )
//             ELSE
//                 EXISTS (
//                     SELECT 1
//                     FROM payment p
//                     INNER JOIN loan l ON p.loan_id = l.loan_id
//                     WHERE p.loan_id = ol.loan_id
//                       AND p.payment_status = 'C'
//                       AND p.total > 0
//                       AND l.tenant_id = ? -- Replace with the desired tenant_id

//                 )
//         END AS interest_paid
//     FROM
//         OverdueLoans ol
// )
// -- Final query to get loan IDs where the loan is overdue and interest has not been paid
// SELECT
//     ips.loan_id
// FROM
//     InterestPaidStatus ips
// WHERE
//     ips.is_overdue = 1
//     AND ips.interest_paid = 0;`,
//     [tenant_id]
//   );
//   conn.release();

//   return renewal;
// };

// const getLoanRenewalByTenantIdAndBranchId = async (tenant_id, branch_id) => {
//   const conn = await pool.getConnection();
//   try {
//     const results = await conn.query(
//       `
//       WITH LatestRenewal AS (
//           SELECT
//               r.old_loan_id,
//               MAX(r.renewal_date) AS latest_renewal_date,
//               MAX(r.renewal_tenure) AS latest_renewal_tenure
//           FROM
//               renewal r
//           INNER JOIN loan l ON r.old_loan_id = l.loan_id
//           WHERE
//               l.tenant_id = ?
//               AND l.branch_id = ?
//           GROUP BY r.old_loan_id
//       )
//       SELECT
//           l.loan_id,
//           l.tenant_id,
//           l.branch_id,
//           CONCAT(c.first_name, ' ', c.last_name) AS customer_name,
//           DATE_FORMAT(l.loan_date, '%Y-%m-%d') AS loan_date,
//           DATE_FORMAT(lr.latest_renewal_date, '%Y-%m-%d') AS latest_renewal_date,
//           COALESCE(lr.latest_renewal_tenure, l.loan_tenure) AS loan_tenure,
//           CASE
//               WHEN lr.latest_renewal_date IS NOT NULL THEN
//                   DATE_FORMAT(DATE_ADD(lr.latest_renewal_date, INTERVAL lr.latest_renewal_tenure MONTH), '%Y-%m-%d')
//               ELSE
//                   DATE_FORMAT(DATE_ADD(l.loan_date, INTERVAL l.loan_tenure MONTH), '%Y-%m-%d')
//           END AS due_date,
//           l.loan_amount,
//           l.interest_rate,
//           l.payment_type,
//           l.loan_status
//       FROM
//           loan l
//       LEFT JOIN LatestRenewal lr ON l.loan_id = lr.loan_id
//       LEFT JOIN customer c ON l.customer_id = c.customer_id
//       WHERE
//           l.tenant_id = ?
//           AND l.branch_id = ?
//           AND l.loan_status = 'A'
//       ORDER BY
//           l.loan_id DESC;
//       `,
//       [tenant_id, branch_id, tenant_id, branch_id]
//     );

//     // 💰 Add financial calculations
//     const loans = await Promise.all(
//       results.map(async (result) => {
//         const P = parseFloat(result.actual_loan_amount);
//         const n = parseInt(result.loan_tenure || 12); // months
//         const annualRate = parseFloat(result.interest_rate || 0); // %
//         const loanType = result.payment_type;

//         let totalInterest = 0;
//         let totalAmount = 0;
//         let monthlyPayment = 0;
//         let monthlyInterest = 0;

//         if (loanType === "E") {
//           // EMI (Simple Interest)
//           const T = n / 12;
//           totalInterest = (P * annualRate * T) / 100;
//           totalAmount = P + totalInterest;
//           monthlyPayment = totalAmount / n;
//         } else if (loanType === "BP") {
//           // Bullet Payment — interest paid at end
//           const T = n / 12;
//           totalInterest = (P * annualRate * T) / 100;
//           totalAmount = P + totalInterest;
//         } else if (loanType === "BPM") {
//           // Bullet Payment — monthly interest
//           const T = n / 12;
//           totalInterest = (P * annualRate * T) / 100;
//           totalAmount = P + totalInterest;
//           // monthlyInterest = totalInterest / n;
//           monthlyInterest = totalInterest;
//         }

//         return {
//           ...result,
//           total_interest: parseFloat(totalInterest.toFixed(2)),
//           total_amount: parseFloat(totalAmount.toFixed(2)),
//           monthly_payment: parseFloat(monthlyPayment.toFixed(2)),
//           monthly_interest: parseFloat(monthlyInterest.toFixed(2)),
//           // gold_items: await loanGoldservice.getGoldByLoan(result.loan_id),
//         };
//       })
//     );

//     return loans;
//   } catch (error) {
//     console.error("Error executing query:", error);
//     throw error;
//   } finally {
//     conn.release();
//   }
// };

const getLoanRenewalByTenantIdAndBranchId = async (tenant_id, branch_id) => {
  const conn = await pool.getConnection();
  try {
    // 🔹 Fetch loan + renewal + period info
    const results = await conn.query(
      `
      WITH LatestRenewal AS (
        SELECT
          r.old_loan_id,
          r.new_loan_id,
          MAX(r.renewal_date) AS latest_renewal_date,
          MAX(r.renewal_tenure) AS latest_renewal_tenure
        FROM renewal r
        INNER JOIN loan l ON r.new_loan_id = l.loan_id
        WHERE l.tenant_id = ? AND l.branch_id = ?
        GROUP BY r.old_loan_id
      )
      SELECT
        l.loan_id,
        l.business_loan_id,
        l.tenant_id,
        l.branch_id,
        l.customer_id,
        l.loan_amount,
        l.actual_loan_amount,
        l.interest_rate,
        l.payment_type,
        l.loan_status,
        l.monthly_due,
        l.loan_tenure,
        l.interest_calculation_period,
        COALESCE(lr.latest_renewal_tenure, l.loan_tenure) AS effective_tenure_value,
        lr.latest_renewal_date,
        l.loan_date,
        CONCAT(c.first_name, ' ', c.last_name) AS customer_name,
        c.customer_photo,
        c.phone_number
      FROM loan l
      LEFT JOIN LatestRenewal lr ON l.loan_id = lr.old_loan_id
      LEFT JOIN customer c ON l.customer_id = c.customer_id
      WHERE
        l.tenant_id = ?
        AND l.branch_id = ?
        AND l.loan_status ='C'
      `,
      [tenant_id, branch_id, tenant_id, branch_id]
    );

    const toNumber = (val) => (typeof val === "bigint" ? Number(val) : val);

    // 🔹 Helper: Convert tenure to months
    const getMonthsFromTenure = (tenure, period) => {
      const t = parseInt(tenure) || 0;
      const p = (period || "M").toUpperCase();
      let months = 0;
      if (p === "D") {
        months = Math.ceil(t / 30);
      } else if (p === "M") {
        months = t;
      } else if (p === "Y") {
        months = t * 12;
      }
      return Math.max(1, months);
    };

    // 🔹 Process each loan
    const loans = [];

    // (removed PII log)

    for (const row of results) {
      // Resolve effective values
      const useRenewal = !!row.latest_renewal_date;

      const effectiveStartDate = useRenewal
        ? new Date(row.latest_renewal_date)
        : new Date(row.loan_date);

      const effectiveTenureValue = useRenewal
        ? parseInt(row.latest_renewal_tenure) || row.loan_tenure
        : row.loan_tenure;

      // ⚠️ Renewal doesn't store period → assume 'M' for renewed loans
      const effectivePeriod = useRenewal
        ? "M"
        : row.interest_calculation_period;

      const n_months = getMonthsFromTenure(
        effectiveTenureValue,
        effectivePeriod
      );

      // Due date = start date + n_months
      const dueDate = new Date(effectiveStartDate);
      dueDate.setMonth(dueDate.getMonth() + n_months);



      // Skip if tenure not ended
      // if (dueDate > new Date()) {
      //   continue; // not eligible yet
      // }

      // Fetch total paid for this loan
      const paymentResult = await conn.query(
        `SELECT COALESCE(SUM(total), 0) AS total_paid FROM payment WHERE loan_id = ? AND payment_status = 'P'`,
        [row.loan_id]
      );

      const total_paid = toNumber(paymentResult[0].total_paid) || 0;
      const monthly_due = toNumber(row.monthly_due) || 0;
      const expected_total = monthly_due * n_months;



      // Only include if fully paid
      // if (total_paid < expected_total) {
      //   continue;
      // }

      // Financial summary
      const P = parseFloat(row.actual_loan_amount || row.loan_amount) || 0;
      const r = parseFloat(row.interest_rate) || 0;
      const T = n_months / 12;
      const totalInterest = (P * r * T) / 100;
      const totalAmount = P + totalInterest;

      const formatDate = (date) =>
        date ? new Date(date).toISOString().split("T")[0] : null;

      loans.push({
        loan_id: toNumber(row.loan_id),
        business_loan_id: toNumber(row.business_loan_id),
        tenant_id: toNumber(row.tenant_id),
        branch_id: toNumber(row.branch_id),
        customer_name: row.customer_name || "",
        customer_photo: row.customer_photo || "",
        phone_number: row.phone_number || "",
        loan_date: formatDate(row.loan_date),
        loan_tenure: toNumber(row.loan_tenure),
        effective_tenure: n_months, // 👈 now in months!
        due_date: formatDate(dueDate),
        loan_amount: P,
        actual_loan_amount: P,
        interest_rate: r,
        payment_type: row.payment_type || "E",
        loan_status: row.loan_status || "ADMIN",
        monthly_due: monthly_due,
        total_paid: total_paid,
        expected_total: expected_total,

        expected_total_interest: parseFloat(totalInterest.toFixed(2)),
        expected_total_amount: parseFloat(totalAmount.toFixed(2)),
      });
    }

    // Sort by loan_id DESC (as in original)
    loans.sort((a, b) => b.loan_id - a.loan_id);

    return loans;
  } catch (error) {
    console.error("Error in getLoanRenewalByTenantIdAndBranchId:", error);
    throw error;
  } finally {
    conn.release();
  }
};

const getLoanRenewalByTenantId = async (tenant_id) => {
  const conn = await pool.getConnection();
  try {
    const result = await conn.query(
      `
      WITH LatestRenewal AS (
        SELECT
          r.old_loan_id,
          MAX(r.renewal_date) AS latest_renewal_date,
          MAX(r.renewal_tenure) AS latest_renewal_tenure
        FROM renewal r
        INNER JOIN loan l ON r.old_loan_id = l.loan_id
        WHERE l.tenant_id = ? AND l.payment_type = 'BP'
        GROUP BY r.old_loan_id
      ),
      LoanDueDates AS (
        SELECT
          l.loan_id,
          CASE
            WHEN lr.latest_renewal_date IS NOT NULL THEN DATE_ADD(lr.latest_renewal_date, INTERVAL lr.latest_renewal_tenure MONTH)
            ELSE DATE_ADD(l.loan_date, INTERVAL l.loan_tenure MONTH)
          END AS due_date,
          lr.latest_renewal_date IS NOT NULL AS has_renewal
        FROM loan l
        LEFT JOIN LatestRenewal lr ON l.loan_id = lr.loan_id
        WHERE l.tenant_id = ? AND l.payment_type = 'BP'
      ),
      OverdueLoans AS (
        SELECT
          ldd.loan_id,
          ldd.due_date,
          ldd.has_renewal,
          CASE
            WHEN ldd.due_date < CURDATE() THEN 1
            ELSE 0
          END AS is_overdue
        FROM LoanDueDates ldd
      ),
      InterestPaidStatus AS (
        SELECT
          ol.loan_id,
          ol.is_overdue,
          CASE
            WHEN ol.has_renewal = 1 THEN
              EXISTS (
                SELECT 1
                FROM payment p
                INNER JOIN loan l ON p.loan_id = l.loan_id
                WHERE p.loan_id = ol.loan_id
                  AND p.payment_status = 'C'
                  AND p.total > 0
                  AND l.tenant_id = ?
                  AND l.payment_type = 'BP'
              )
            ELSE
              EXISTS (
                SELECT 1
                FROM payment p
                INNER JOIN loan l ON p.loan_id = l.loan_id
                WHERE p.loan_id = ol.loan_id
                  AND p.payment_status = 'C'
                  AND p.total > 0
                  AND l.tenant_id = ?
                  AND l.payment_type = 'BP'
              )
          END AS interest_paid
        FROM OverdueLoans ol
      )
      SELECT ips.loan_id
      FROM InterestPaidStatus ips
      WHERE ips.is_overdue = 1 AND ips.interest_paid = 0;
      `,
      [tenant_id, tenant_id, tenant_id, tenant_id] // Params for all placeholders
    );

    return result;
  } catch (error) {
    console.error("Error executing query:", error);
    throw error;
  } finally {
    conn.release();
  }
};

const updateRenewal = async (renewal_id, details) => {
  const conn = await pool.getConnection();
  const result = await conn.query(
    "update renewal set old_loan_id=?,branch_id=?, tenant_id=?, renewal_date=?, previous_amount=?, renewed_amount=?,renewal_tenure=?, renewal_interest_rate=?, renewal_fee=?, approved_by=?,status=?, updated_by=? where renewal_id=?",
    [
      details.loan_id,
      details.tenant_id,
      details.branch_id,
      details.renewal_date,
      details.renewed_amount,
      details.renewal_tenure,
      details.renewal_interest_rate,
      details.renewal_fee,
      details.approved_by,
      details.referred_by,
      details.status,
      details.updated_by,
      renewal_id,
    ]
  );
  conn.release();

  if (result.affectedRows == 0) throw new AppError("Query error", 500);

  return result;
};

const deleteRenewal = async (renewal_id) => {
  const conn = await pool.getConnection();
  const result = await conn.query("delete from renewal where renewal_id =?", [
    renewal_id,
  ]);
  conn.release();

  if (result.affectedRows == 0) throw new AppError("Query error", 500);

  return result;
};

const getAllLoanRenewalByTenantIdAndBranchIdAndLoanStatusApprovedAndOverdue =
  async (tenant_id, branch_id) => {
    const conn = await pool.getConnection();

    const results = await conn.query(
      `SELECT 
    l.loan_id,
    l.branch_id,
    l.payment_type,
    DATE_FORMAT(l.loan_date, '%Y-%m-%d') AS loan_date,
    DATE_FORMAT(DATE_ADD(l.loan_date, INTERVAL l.loan_tenure MONTH), '%Y-%m-%d') AS tenure_end_date,

    -- Customer Details
    CONCAT(c.first_name, ' ', c.last_name) AS customer_name,
    c.phone_number,
    c.aadhar_card_number,

    -- Nominee Details
    l.nominee_name,
    l.nominee_relation,
    l.nominee_aadhar,

    -- Loan & Financial Details
    l.loan_amount AS original_loan_amount,
    l.interest_rate AS original_interest_rate,
    l.loan_tenure,

    -- Monthly Due Calculation
    CASE 
        WHEN l.payment_type = 'E' THEN 
            -- EMI Calculation
            ROUND(
                (l.loan_amount * (l.interest_rate / 1200) * POWER(1 + (l.interest_rate / 1200), l.loan_tenure)) / 
                (POWER(1 + (l.interest_rate / 1200), l.loan_tenure) - 1), 2
            ) 
        ELSE 
            -- Tenure Interest divided by tenure (monthly interest for Bullet Loan)
            ROUND(
                (l.loan_amount * l.interest_rate * l.loan_tenure) / (12 * 100) / l.loan_tenure, 2
            )
    END AS monthly_due,

    -- Total Amount Payable (Based on Monthly Due)
    CASE 
        WHEN l.payment_type = 'E' THEN 
            -- EMI-based total amount (monthly_due * tenure)
            ROUND(
                (
                    (l.loan_amount * (l.interest_rate / 1200) * POWER(1 + (l.interest_rate / 1200), l.loan_tenure)) / 
                    (POWER(1 + (l.interest_rate / 1200), l.loan_tenure) - 1)
                ) * l.loan_tenure, 2
            )
        ELSE 
            -- Bullet Loan Calculation (Loan + Interest)
            ROUND(
                l.loan_amount + (l.loan_amount * l.interest_rate * l.loan_tenure) / (12 * 100), 2
            )
    END AS total_amount,

    -- Amount Paid (Sum of 'total' where status is 'P' from latest renewal_date to today)
    COALESCE(SUM(CASE 
        WHEN p.payment_status = 'P' 
        AND p.receipt_date >= COALESCE((SELECT MAX(r.renewal_date) 
                                        FROM renewal r 
                                        WHERE r.old_loan_id = l.loan_id AND r.status = 'A'), l.loan_date) 
        THEN p.total 
        ELSE 0 
    END), 0) AS amount_paid,

    -- Gold & Valuation
    l.appraised_value,  
    l.gold_rate,  
    COUNT(DISTINCT lg.gold_id) AS gold_count,  

    -- Fees & Charges
    l.appraiser_fee,
    l.document_charges,
    l.customize_fine,

    -- Referral & Additional Info
    l.referral_by,
    l.referral_from,

    -- Due Details
    l.no_of_due,
    l.loan_status,

    -- Latest Paid Date (Only after renewal)
    (SELECT DATE_FORMAT(MAX(p2.collection_date), '%Y-%m-%d') 
     FROM payment p2 
     WHERE p2.loan_id = l.loan_id 
     AND p2.payment_status = 'P'
     AND p2.collection_date >= COALESCE((SELECT MAX(r.renewal_date) 
                                         FROM renewal r 
                                         WHERE r.old_loan_id = l.loan_id AND r.status = 'A'), l.loan_date)
    ) AS last_payment_date,

    -- Last Paid Amount (Latest payment amount after renewal)
    (SELECT p3.total 
     FROM payment p3 
     WHERE p3.loan_id = l.loan_id 
     AND p3.payment_status = 'P'
     AND p3.collection_date >= COALESCE((SELECT MAX(r.renewal_date) 
                                         FROM renewal r 
                                         WHERE r.old_loan_id = l.loan_id AND r.status = 'A'), l.loan_date)
     ORDER BY p3.collection_date DESC
     LIMIT 1
    ) AS last_paid_amount,

    -- Additional Charges (SUM of od_amount + other_amount)
    COALESCE(SUM(p.od_amount), 0) + COALESCE(SUM(p.other_amount), 0) AS additional_charges

FROM loan l
LEFT JOIN customer c ON l.customer_id = c.customer_id
LEFT JOIN loan_gold lg ON l.loan_id = lg.loan_id  
LEFT JOIN payment p ON l.loan_id = p.loan_id AND p.payment_status = 'P'
LEFT JOIN renewal r ON l.loan_id = r.old_loan_id AND r.status = 'A' 

WHERE l.tenant_id = ?  
AND l.branch_id = ?   
AND l.loan_id = ?

GROUP BY l.loan_id, c.first_name, c.last_name, c.phone_number, c.aadhar_card_number, 
         l.nominee_name, l.nominee_relation, l.nominee_aadhar, 
         l.loan_amount, l.interest_rate, l.loan_tenure, 
         l.appraised_value, l.gold_rate, l.appraiser_fee, l.document_charges, l.customize_fine,
         l.referral_by, l.referral_from, l.no_of_due, l.loan_status;

`,
      [tenant_id, branch_id]
    );
    conn.release();
    //console.log(results);
    return results;
  };

const getLoanRenewalByTenantIdAndBranchIdAndLoanId = async (
  tenant_id,
  branch_id,
  loan_id
) => {
  const conn = await pool.getConnection();

  try {
    const rows = await conn.query(
      `
      SELECT
        l.*,
        CONCAT(c.first_name, ' ', c.last_name) AS customer_name,
        c.phone_number,
        c.aadhar_card_number,
        c.customer_photo,
        r.renewal_date AS latest_renewal_date,
        r.renewal_tenure AS latest_renewal_tenure,
        r.renewal_interest_rate AS latest_renewal_interest_rate,
        r.renewed_amount AS latest_renewed_amount
      FROM loan l
      LEFT JOIN customer c ON l.customer_id = c.customer_id
      LEFT JOIN (
        SELECT *
        FROM renewal
        WHERE old_loan_id = ? AND status = 'A'
        ORDER BY renewal_date DESC
        LIMIT 1
      ) r ON l.loan_id = r.old_loan_id
      WHERE l.tenant_id = ?
        AND l.branch_id = ?
        AND l.loan_id = ?
        AND l.loan_status = 'C'
      `,
      [loan_id, tenant_id, branch_id, loan_id]
    );

    if (!rows || rows.length === 0) return null;

    const loan = rows[0]; // ✅ FIX

    const toNumber = (val) => (typeof val === "bigint" ? Number(val) : val);

    const formatDate = (date) => {
      if (!date) return null;
      const d = new Date(date);
      return isNaN(d.getTime()) ? null : d.toISOString().split("T")[0];
    };

    const getMonthsFromTenure = (tenure, period) => {
      const t = parseInt(tenure) || 0;
      const p = (period || "M").toUpperCase();
      if (p === "D") return Math.max(1, Math.ceil(t / 30));
      if (p === "Y") return Math.max(1, t * 12);
      return Math.max(1, t);
    };

    const useRenewal = !!loan.latest_renewal_date;

    const effectiveStartDate = useRenewal
      ? new Date(loan.latest_renewal_date)
      : new Date(loan.loan_date);

    const effectiveTenureValue = useRenewal
      ? parseInt(loan.latest_renewal_tenure) || loan.loan_tenure
      : loan.loan_tenure;

    const effectivePeriod = useRenewal ? "M" : loan.interest_calculation_period;

    const previous_loan_tenure = loan.loan_tenure;
    const n = getMonthsFromTenure(effectiveTenureValue, effectivePeriod);

    const effectiveInterestRate = useRenewal
      ? parseFloat(loan.latest_renewal_interest_rate) ||
        parseFloat(loan.interest_rate)
      : parseFloat(loan.interest_rate);

    const effectiveLoanAmount = useRenewal
      ? parseFloat(loan.latest_renewed_amount) || parseFloat(loan.loan_amount)
      : parseFloat(loan.loan_amount);

    const P = effectiveLoanAmount || 0;
    const r = effectiveInterestRate || 0;
    const T = n / 12;

    let totalInterest = 0;
    let totalAmount = 0;
    let monthlyPayment = 0;
    let monthlyInterest = 0;

    if (loan.payment_type === "E") {
      totalInterest = (P * r * T) / 100;
      totalAmount = P + totalInterest;
      monthlyPayment = totalAmount / n;
    } else if (loan.payment_type === "BP") {
      totalInterest = (P * r * T) / 100;
      totalAmount = P + totalInterest;
    } else if (loan.payment_type === "BPM") {
      totalInterest = (P * r * T) / 100;
      totalAmount = P + totalInterest;
      monthlyInterest = totalInterest;
    }

    const tenureEndDate = new Date(effectiveStartDate);
    tenureEndDate.setMonth(tenureEndDate.getMonth() + n);

    const sinceDate = useRenewal ? loan.latest_renewal_date : loan.loan_date;

    const amountPaidRows = await conn.query(
      `SELECT COALESCE(SUM(p.total),0) AS amount_paid
       FROM payment p
       WHERE p.loan_id = ? AND p.payment_status='P'
       AND p.receipt_date >= ?`,
      [loan_id, sinceDate]
    );
    const amountPaidResult = amountPaidRows[0];

    const lastPaymentRows = await conn.query(
      `SELECT 
         MAX(p.collection_date) AS last_payment_date,
         (SELECT p2.total FROM payment p2
          WHERE p2.loan_id=? AND p2.payment_status='P'
          ORDER BY p2.collection_date DESC LIMIT 1) AS last_paid_amount
       FROM payment p
       WHERE p.loan_id=? AND p.payment_status='P'`,
      [loan_id, loan_id]
    );
    const lastPaymentResult = lastPaymentRows[0];

    const goldCountRows = await conn.query(
      `SELECT COUNT(*) AS gold_count FROM loan_gold WHERE loan_id=?`,
      [loan_id]
    );
    const goldCountResult = goldCountRows[0];

    const goldRows = await conn.query(
      `SELECT g.bank_gold_rate,g.appraised_value
       FROM loan_gold lg
       JOIN gold g ON g.gold_id=lg.gold_id
       WHERE lg.loan_id=? LIMIT 1`,
      [loan_id]
    );
    const gold = goldRows[0] || {};

    const additionalChargesRows = await conn.query(
      `SELECT COALESCE(SUM(p.od_amount),0)+COALESCE(SUM(p.other_amount),0) AS additional_charges
       FROM payment p
       WHERE p.loan_id=? AND p.payment_status='P'`,
      [loan_id]
    );
    const additionalChargesResult = additionalChargesRows[0];

    const monthlyDueStored = toNumber(loan.monthly_due) || 0;
    const expected_total =
      loan.payment_type === "E" ? monthlyDueStored * n : totalAmount;

    const total_paid = toNumber(amountPaidResult.amount_paid) || 0;
    const is_fully_paid = total_paid >= expected_total;

    return {
      loan_id: toNumber(loan.loan_id),
      business_loan_id: toNumber(loan.business_loan_id),
      branch_id: toNumber(loan.branch_id),
      customer_id: toNumber(loan.customer_id),

      customer_name: loan.customer_name || "",
      phone_number: loan.phone_number || "",
      aadhar_card_number: loan.aadhar_card_number || "",
      customer_photo: loan.customer_photo || "",

      loan_date: formatDate(loan.loan_date),
      renewal_date: useRenewal ? formatDate(loan.latest_renewal_date) : null,
      tenure_end_date: formatDate(tenureEndDate),

      bank_gold_rate: parseFloat(gold.bank_gold_rate) || 0,
      appraised_value: parseFloat(gold.appraised_value) || 0,

      loan_amount: P,
      actual_loan_amount: parseFloat(loan.actual_loan_amount) || P,
      interest_rate: r,
      loan_tenure: n,
      previous_loan_tenure,

      payment_type: loan.payment_type,
      loan_status: loan.loan_status,
      nominee_name: loan.nominee_name,

      total_interest: parseFloat(totalInterest.toFixed(2)),
      total_amount: parseFloat(totalAmount.toFixed(2)),
      monthly_payment: parseFloat(monthlyPayment.toFixed(2)),
      monthly_interest: parseFloat(monthlyInterest.toFixed(2)),

      monthly_due: monthlyDueStored,
      expected_total: parseFloat(expected_total.toFixed(2)),
      total_paid,
      is_fully_paid,

      last_payment_date: formatDate(lastPaymentResult.last_payment_date),
      last_paid_amount: toNumber(lastPaymentResult.last_paid_amount) || 0,

      gold_count: toNumber(goldCountResult.gold_count) || 0,
      additional_charges:
        toNumber(additionalChargesResult.additional_charges) || 0,
    };
  } catch (error) {
    console.error(
      "Error in getLoanRenewalByTenantIdAndBranchIdAndLoanId:",
      error
    );
    throw error;
  } finally {
    conn.release();
  }
};

module.exports = {
  addRenewal,
  getAllRenewal,
  getRenewal,
  updateRenewal,
  deleteRenewal,
  getAllRenewalByTenantId,
  getAllRenewalByTenantIdByBranchId,
  getAllRenewalByTenantIdAndBranchIdLoanId,
  getAllLoanRenewalByTenantIdAndBranchIdAndLoanStatusApprovedAndOverdue,
  getLoanRenewalByTenantIdAndBranchIdAndLoanId,
  getLoanRenewalByTenantId,
  getLoanRenewalByTenantIdAndBranchId,
  getLatestRenewalDetailsByloanId,
};

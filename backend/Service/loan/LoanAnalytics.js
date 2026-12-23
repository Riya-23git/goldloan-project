/**
 * ============================================================================
 * LOAN ANALYTICS — dashboard and reports
 * ============================================================================
 *
 * Extracted from the 4,408-line Service/LoanService.js (weak-point #15).
 *
 * That file held ~80 exported functions covering CRUD, dashboard aggregation,
 * reporting, PDF bill data and voucher posting in one place. Nobody could hold
 * it in their head, merge conflicts were constant, and a change to a report
 * query sat inches away from the code that writes loan records.
 *
 * The split is by DOMAIN, not by size:
 *   loan/LoanShared.js     imports + shared helpers
 *   loan/LoanQuery.js      reads  — lookups, listings, bill/EMI detail
 *   loan/LoanWrite.js      writes — create, update, delete, status changes
 *   loan/LoanAnalytics.js  aggregation — dashboard metrics and reports
 *
 * Service/LoanService.js is now a barrel that re-exports all of them, so every
 * existing `require("../../Service/LoanService")` keeps working unchanged. No
 * controller needed editing.
 *
 * Aggregation queries only. Heavy, cacheable, and never on a write path.
 */

const {
  AppError,
  LoanPricing,
  debug,
  debugLog,
  ledgerService,
  loanGoldservice,
  logger,
  path,
  pool,
  safe,
  safeDate,
  voucherEntryService,
  voucherService,
} = require("./LoanShared");

const getBestBranchesRanked = async (tenantId) => {
  const conn = await pool.getConnection();
  try {
    // Fetch branch performance data
    const branchPerformance = await conn.query(
      `
      SELECT 
        b.branch_id, 
        u.username,
        u.phone_number,
        b.branch_name,
        COUNT(l.loan_id) AS total_loans,
        SUM(l.loan_amount) AS total_loan_amount,
        (SUM(CASE WHEN l.loan_status = 'A' THEN 1 ELSE 0 END) / COUNT(l.loan_id)) * 100 AS approval_rate,
        (SUM(CASE WHEN l.loan_status = 'P' THEN 1 ELSE 0 END) / COUNT(l.loan_id)) * 100 AS default_rate,
        (COUNT(DISTINCT l.customer_id) / COUNT(l.loan_id)) * 100 AS customer_retention
      FROM loan l
      JOIN branch b ON l.branch_id = b.branch_id
      JOIN user_branch ub ON ub.branch_id = b.branch_id
      JOIN user u ON ub.user_id=l.user_id
      WHERE l.tenant_id = ?
      GROUP BY b.branch_id, b.branch_name
    `,
      [tenantId],
    );

    const safeBranchPerformance = branchPerformance.map((branch) => ({
      ...branch,
      total_loans: Number(branch.total_loans), // Convert BigInt to Number
      total_loan_amount: Number(branch.total_loan_amount), // Convert BigInt to Number
      approval_rate: Number(branch.approval_rate || 0), // Prevent NaN if NULL
      default_rate: Number(branch.default_rate || 0),
      customer_retention: Number(branch.customer_retention || 0),
    }));

    // Apply weighted scoring
    const rankedBranches = safeBranchPerformance.map((branch) => ({
      ...branch,
      branch_score:
        Number(branch.total_loans) * 0.3 +
        Number(branch.total_loan_amount) * 0.3 +
        Number(branch.approval_rate) * 0.2 +
        Number(branch.customer_retention) * 0.2 -
        Number(branch.default_rate) * 0.2, // Deduct points for high default rate
    }));

    // Sort branches by score
    rankedBranches.sort((a, b) => b.branch_score - a.branch_score);

    return rankedBranches;
  } catch (error) {
    console.error("Error fetching ranked branches:", error.message);
    throw new AppError(error.message, 404);
  } finally {
    conn.release();
  }
};

const getDefaulters = async (tenantId) => {
  const conn = await pool.getConnection();
  try {
    const rows = await conn.query(
      `SELECT 
    b.branch_name AS branch_name,
    l.loan_amount AS loan,
    l.loan_id,l.business_loan_id,
    CONCAT(c.first_name, ' ', c.last_name) AS customer_name,
    DATE_FORMAT(p.collection_date, '%Y-%m-%d') AS date,

    -- Due date: latest renewal + tenure or loan date + tenure
    CASE 
        WHEN r.latest_renewal_date IS NOT NULL 
        THEN DATE_ADD(r.latest_renewal_date, INTERVAL r.renewal_tenure MONTH)
        ELSE DATE_ADD(l.loan_date, INTERVAL l.loan_tenure MONTH)
    END AS due_date,

    -- Overdue days
    DATEDIFF(CURDATE(), 
        CASE 
            WHEN r.latest_renewal_date IS NOT NULL 
            THEN DATE_ADD(r.latest_renewal_date, INTERVAL r.renewal_tenure MONTH)
            ELSE DATE_ADD(l.loan_date, INTERVAL l.loan_tenure MONTH)
        END
    ) AS overdue_days,

    -- Total paid and balance (with payment summary)
    IFNULL(lp.total_paid, 0) AS total_paid,
    (l.loan_amount - IFNULL(lp.total_paid, 0)) AS balance

FROM loan l
LEFT JOIN branch b ON l.branch_id = b.branch_id
LEFT JOIN customer c ON l.customer_id = c.customer_id
LEFT JOIN payment p ON l.loan_id = p.loan_id

-- Latest renewal data per loan
LEFT JOIN (
    SELECT r1.new_loan_id, 
           r1.renewal_date AS latest_renewal_date, 
           r1.renewal_tenure
    FROM renewal r1
    WHERE r1.status = 'A'
      AND r1.renewal_date = (
          SELECT MAX(r2.renewal_date)
          FROM renewal r2 
          WHERE r2.old_loan_id = r1.new_loan_id AND r2.status = 'A'
      )
) r ON l.loan_id = r.new_loan_id

-- Total payments made per loan
LEFT JOIN (
    SELECT loan_id, SUM(total) AS total_paid
    FROM payment
    GROUP BY loan_id
) lp ON l.loan_id = lp.loan_id

WHERE l.tenant_id = ?
  AND l.loan_status = 'A'

  -- Overdue more than 180 days
  AND DATEDIFF(CURDATE(), 
        CASE 
            WHEN r.latest_renewal_date IS NOT NULL 
            THEN DATE_ADD(r.latest_renewal_date, INTERVAL r.renewal_tenure MONTH)
            ELSE DATE_ADD(l.loan_date, INTERVAL l.loan_tenure MONTH)
        END
    ) > 180

ORDER BY overdue_days DESC;

`,
      [tenantId],
    );
    return rows;
  } catch (err) {
    throw new AppError(err.message, 404);
  } finally {
    conn.release();
  }
};

const getDefaultersByBranchId = async (
  tenantId,
  branchId,
  start_date = "2026-01-01",
  end_date = "2026-02-25",
) => {
  const conn = await pool.getConnection();

  try {
    const rows = await conn.query(
      `
      SELECT
        l.loan_id,
        l.business_loan_id,
        DATE_FORMAT(l.next_due_date, '%Y-%m-%d') AS next_due_date,
        l.monthly_due,
        b.branch_name,
        CONCAT(c.first_name, ' ', c.last_name) AS customer_name
      FROM loan l
      JOIN branch b ON l.branch_id = b.branch_id
      JOIN customer c ON l.customer_id = c.customer_id
      WHERE 
        l.tenant_id = ? 
        AND l.branch_id = ?
        AND l.loan_status = 'O'
        AND l.next_due_date IS NOT NULL
        AND l.next_due_date < CURDATE()
      ORDER BY l.next_due_date ASC
      `,
      [tenantId, branchId, start_date, end_date],
    );

    return rows.map((row) => {
      const dueDate = new Date(row.next_due_date);
      const today = new Date();

      return {
        ...row,
        days_overdue: Math.floor((today - dueDate) / (1000 * 60 * 60 * 24)),
      };
    });
  } finally {
    conn.release();
  }
};

const getExpenseByBranchId = async (
  tenant_id,
  branch_id,
  start_date,
  end_date,
) => {
  try {
    const rows = await pool.query(
      `
      SELECT 
          loan_date,

          SUM(IFNULL(loan_amount,0)) AS total_loan_amount

      FROM loan

      WHERE tenant_id = ?
        AND branch_id = ?
        AND loan_date BETWEEN ? AND ?
        AND loan_status IN ('A','RN','O','R')

      GROUP BY loan_date
      ORDER BY loan_date ASC
      `,
      [tenant_id, branch_id, start_date, end_date],
    );

    return rows;
  } catch (err) {
    console.error("Expense Fetch Error:", err.message);
    throw err;
  }
};

const getIncomeByBranchId = async (
  tenant_id,
  branch_id,
  start_date,
  end_date,
) => {
  try {
    const rows = await pool.query(
      `
      SELECT 
          receipt_date,

          SUM(IFNULL(due_amount,0)) AS total_due_amount,
          SUM(IFNULL(od_amount,0)) AS total_od_amount,
          SUM(IFNULL(other_amount,0)) AS total_other_amount,

          SUM(
              IFNULL(due_amount,0) +
              IFNULL(od_amount,0) +
              IFNULL(other_amount,0)
          ) AS total_income

      FROM payment

      WHERE tenant_id = ?
        AND branch_id = ?
        AND receipt_date BETWEEN ? AND ?
        AND payment_status = 'P'

      GROUP BY receipt_date
      ORDER BY receipt_date ASC
      `,
      [tenant_id, branch_id, start_date, end_date],
    );

    return rows;
  } catch (err) {
    console.error("Income Fetch Error:", err.message);
    throw err;
  }
};

const getIncomeExpenseFullReport = async (
  tenant_id,
  branch_id,
  fromDate,
  toDate,
) => {
  const conn = await pool.getConnection();

  try {
    await conn.beginTransaction();

    /* =====================================================
       1️⃣ SUMMARY + BREAKDOWN QUERY
    ====================================================== */

    const summaryRows = await conn.query(
      `
      SELECT 

        /* TOTALS */
        COALESCE(SUM(CASE WHEN gd.primary_group = 'INCOME' THEN ve.amount ELSE 0 END),0) AS total_income,
        COALESCE(SUM(CASE WHEN gd.primary_group = 'EXPENSE' THEN ve.amount ELSE 0 END),0) AS total_expense,

        COALESCE(SUM(CASE 
                WHEN gd.primary_group = 'INCOME' THEN ve.amount 
                WHEN gd.primary_group = 'EXPENSE' THEN -ve.amount 
            END),0) AS profit_or_loss,

        /* INCOME BREAKDOWN */
        COALESCE(SUM(CASE WHEN ld.ledger_name = 'INTEREST' THEN ve.amount ELSE 0 END),0) AS interest,
        COALESCE(SUM(CASE WHEN ld.ledger_name = 'DOCUMENTCHARGES' THEN ve.amount ELSE 0 END),0) AS document_charges,
        COALESCE(SUM(CASE WHEN ld.ledger_name = 'OVERDUE' THEN ve.amount ELSE 0 END),0) AS fine,
        COALESCE(SUM(CASE WHEN ld.ledger_name = 'PRINCIPLE' THEN ve.amount ELSE 0 END),0) AS principle,
        COALESCE(SUM(CASE WHEN ld.ledger_name = 'OTHERS' THEN ve.amount ELSE 0 END),0) AS others,

        /* EXPENSE BREAKDOWN */
        COALESCE(SUM(CASE WHEN ld.ledger_name = 'SALARY' THEN ve.amount ELSE 0 END),0) AS salary,
        COALESCE(SUM(CASE WHEN ld.ledger_name = 'BONUS' THEN ve.amount ELSE 0 END),0) AS bonus,
        COALESCE(SUM(CASE WHEN ld.ledger_name = 'LOANAMOUNT' THEN ve.amount ELSE 0 END),0) AS loanamount,
        COALESCE(SUM(CASE WHEN ld.ledger_name = 'MISC' THEN ve.amount ELSE 0 END),0) AS miscellaneous

      FROM voucher_entry ve
      JOIN ledger_details ld ON ve.ledger_code = ld.ledgercode
      JOIN group_details gd ON ld.groupcode = gd.groupcode

      WHERE ve.tenant_id = ?
        AND ve.branch_id = ?
        AND ve.voucher_date BETWEEN ? AND ?
      `,
      [tenant_id, branch_id, fromDate, toDate],
    );

    const summaryData = summaryRows[0] || {};

    /* =====================================================
       2️⃣ FULL DETAILS QUERY (Income + Expense Combined)
       Handles:
       - source_type = loan_id
       - source_type = payment_id → loan → business_loan_id
    ====================================================== */

    const detailRows = await conn.query(
      `
      SELECT 
          ve.sno,
          ve.voucher_number,
          DATE_FORMAT(ve.voucher_date, '%Y-%m-%d') as voucher_date,
          ve.amount,
          ve.source_type,
          ve.source_id,
          gd.primary_group,
          ld.ledger_name,

          /* Loan Details (Works for both loan & payment) */
          l.loan_id,
          l.loan_amount,
          DATE_FORMAT(l.loan_date, '%Y-%m-%d') as loan_date,
          l.business_loan_id,

          /* Payment Details */
          p.payment_id,
          p.total AS payment_total,
          DATE_FORMAT(p.receipt_date, '%Y-%m-%d') as receipt_date,
          p.dues,
          p.due_amount,
          p.od_amount,
          p.other_amount,
          p.receipt_number

      FROM voucher_entry ve
      JOIN ledger_details ld ON ve.ledger_code = ld.ledgercode
      JOIN group_details gd ON ld.groupcode = gd.groupcode

      /* Join Payment First */
      LEFT JOIN payment p 
          ON ve.source_type = 'payment_id'
          AND ve.source_id = p.payment_id

      /* Join Loan for BOTH cases */
      LEFT JOIN loan l 
          ON (
                (ve.source_type = 'loan_id' AND ve.source_id = l.loan_id)
                OR
                (ve.source_type = 'payment_id' AND p.loan_id = l.loan_id)
             )

      WHERE ve.tenant_id = ?
        AND ve.branch_id = ?
        AND ve.voucher_date BETWEEN ? AND ?

      ORDER BY ve.voucher_date DESC
      `,
      [tenant_id, branch_id, fromDate, toDate],
    );

    await conn.commit();

    /* =====================================================
       3️⃣ Separate Income & Expense (Case Safe)
    ====================================================== */

    const incomeDetails = detailRows.filter(
      (row) => row.primary_group?.toUpperCase() === "INCOME",
    );

    const expenseDetails = detailRows.filter(
      (row) => row.primary_group?.toUpperCase() === "EXPENSE",
    );

    /* =====================================================
       4️⃣ FINAL STRUCTURED RESPONSE
    ====================================================== */

    return {
      summary: {
        total_income: Number(summaryData.total_income || 0),
        total_expense: Number(summaryData.total_expense || 0),
        profit_or_loss: Number(summaryData.profit_or_loss || 0),

        income_breakdown: {
          interest: Number(summaryData.interest || 0),
          document_charges: Number(summaryData.document_charges || 0),
          fine: Number(summaryData.fine || 0),
          principle: Number(summaryData.principle || 0),
          others: Number(summaryData.others || 0),
        },

        expense_breakdown: {
          salary: Number(summaryData.salary || 0),
          bonus: Number(summaryData.bonus || 0),
          loanamount: Number(summaryData.loanamount || 0),
          miscellaneous: Number(summaryData.miscellaneous || 0),
        },
      },

      income_details: incomeDetails,
      expense_details: expenseDetails,
    };
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
};

const getLoanAnalytics = async (tenantId) => {
  const conn = await pool.getConnection();
  try {
    const rows = await conn.query(
      `SELECT 
    DATE_FORMAT(loan_date, '%b') AS month,  -- Formats month as JAN, FEB, etc.
    YEAR(loan_date) AS year,                -- Keeps track of different years
    SUM(loan_amount) AS total_amount_disbursed
FROM loan
WHERE loan_status IN ('A', 'OD')
AND loan_date >= DATE_SUB(CURDATE(), INTERVAL 12 MONTH)
AND tenant_id = ?
GROUP BY year, MONTH(loan_date)
ORDER BY year ASC, MONTH(loan_date) ASC;  -- Ensures correct order
`,
      [tenantId],
    );
    //console.log(rows);
    return rows;
  } finally {
    conn.release();
  }
};

const getLoanAnalyticsByBranchId = async (tenantId, branch_id, year = 2025) => {
  const conn = await pool.getConnection();
  try {
    const rows = await conn.query(
      `SELECT 
          DATE_FORMAT(loan_date, '%b') AS month,
          MONTH(loan_date) AS month_no,
          YEAR(loan_date) AS year,
          SUM(loan_amount) AS total_amount_disbursed
       FROM loan
       WHERE loan_status IN ('A', 'OD')
         AND tenant_id = ?
         AND branch_id = ?
         AND YEAR(loan_date) = ?
       GROUP BY year, month_no
       ORDER BY year ASC, month_no ASC;
      `,
      [tenantId, branch_id, year],
    );

    return rows;
  } catch (err) {
    console.log(err.message);
    throw new AppError(err.message, 404);
  } finally {
    conn.release();
  }
};

const getRepaymentTrends = async (tenantId) => {
  const conn = await pool.getConnection();
  try {
    const rows = await conn.query(
      `SELECT 
    DATE_FORMAT(collection_date, '%b') AS month,
    SUM(CASE WHEN DATEDIFF(receipt_date, collection_date) <= 0 THEN due_amount ELSE 0 END) AS repaid,
    SUM(CASE WHEN DATEDIFF(receipt_date, collection_date) > 0 THEN due_amount ELSE 0 END) AS pending
FROM payment 
WHERE tenant_id = ?
GROUP BY month
ORDER BY MONTH(collection_date);
`,
      [tenantId],
    );
    return rows;
  } catch (err) {
    throw new AppError(err.message, 404);
  } finally {
    conn.release();
  }
};

const getRepaymentTrendsByBranchId = async (
  tenantId,
  branch_id,
  start_date = "2026-01-01",
  end_date = "2026-02-28",
) => {
  const conn = await pool.getConnection();
  try {
    const rows = await conn.query(
      `
      SELECT 
        DATE_FORMAT(collection_date, '%b') AS month,
        SUM(
          CASE 
            WHEN DATEDIFF(receipt_date, collection_date) <= 0 
              THEN due_amount 
            ELSE 0 
          END
        ) AS repaid,
        SUM(
          CASE 
            WHEN DATEDIFF(receipt_date, collection_date) > 0 
              THEN due_amount 
            ELSE 0 
          END
        ) AS pending
      FROM payment 
      WHERE tenant_id = ?
        AND branch_id = ?
        AND collection_date BETWEEN ? AND ?
      GROUP BY MONTH(collection_date), month
      ORDER BY MONTH(collection_date)
      `,
      [tenantId, branch_id, start_date, end_date],
    );

    return rows;
  } catch (err) {
    console.log(err.message);
    throw new AppError(err.message, 404);
  } finally {
    conn.release();
  }
};

const getTopBorrowers = async (tenantId) => {
  const conn = await pool.getConnection();
  try {
    // Fetch top borrowers (highest loan amount per customer)
    const topBorrowers = await conn.query(
      `SELECT c.customer_id, c.first_name,c.last_name, SUM(l.loan_amount) AS total_loan
      FROM loan l
      JOIN customer c ON l.customer_id = c.customer_id
      WHERE l.tenant_id = ?
      GROUP BY c.customer_id, c.first_name
      ORDER BY total_loan DESC
      LIMIT 10`,
      [tenantId],
    );

    return topBorrowers;
  } catch (error) {
    console.error("Error fetching top borrowers:", error.message);
    throw new AppError(error.message, 404);
  } finally {
    conn.release();
  }
};

const getTopBorrowersByBranchId = async (tenantId, branch_id) => {
  const conn = await pool.getConnection();
  try {
    // Fetch top borrowers (highest loan amount per customer)
    const topBorrowers = await conn.query(
      `SELECT c.customer_id, c.first_name,c.last_name, SUM(l.loan_amount) AS total_loan
      FROM loan l
      JOIN customer c ON l.customer_id = c.customer_id
      WHERE l.tenant_id = ? and l.branch_id=?
      GROUP BY c.customer_id, c.first_name
      ORDER BY total_loan DESC
      LIMIT 10`,
      [tenantId, branch_id],
    );

    return topBorrowers;
  } catch (error) {
    console.error("Error fetching top borrowers:", error.message);
    throw new AppError(error.message, 404);
  } finally {
    conn.release();
  }
};

const getTopLoanAgents = async (tenantId) => {
  const conn = await pool.getConnection();
  try {
    // Fetch agent performance data with cleaner grouping
    const agentPerformance = await conn.query(
      `
      SELECT 
        u.user_id, 
        Concat(u.first_name,'',u.last_name) AS agent_name,
        b.branch_name,
        COUNT(DISTINCT l.loan_id) AS total_loans_approved,
        COALESCE(SUM(l.loan_amount), 0) AS total_loan_amount,
        COALESCE(
          (SUM(CASE WHEN l.loan_status = 'A' THEN 1 ELSE 0 END) * 100.0 / 
          NULLIF(COUNT(DISTINCT l.loan_id), 0)), 
          0
        ) AS approval_rate
      FROM loan l
      INNER JOIN user u ON l.user_id = u.user_id
      JOIN user_branch ub ON ub.user_id = u.user_id
      INNER JOIN branch b ON b.branch_id = ub.branch_id

      WHERE l.tenant_id = ? and l.loan_status='A'
      GROUP BY u.user_id, u.first_name, b.branch_name
      ORDER BY u.user_id;
      `,
      [tenantId],
    );

    //console.log(agentPerformance);

    // Ensure safe type conversion and score calculation
    const rankedAgents = agentPerformance.map((agent) => {
      const totalLoans = Number(agent.total_loans_approved);
      const totalAmount = Number(agent.total_loan_amount);
      const approvalRate = Number(agent.approval_rate || 0);

      return {
        ...agent,
        total_loans_approved: totalLoans,
        total_loan_amount: totalAmount,
        approval_rate: approvalRate.toFixed(2),
        agent_score: (
          totalLoans * 0.4 +
          totalAmount * 0.4 +
          approvalRate * 0.2
        ).toFixed(2),
      };
    });

    // Sort agents by score
    rankedAgents.sort((a, b) => b.agent_score - a.agent_score);

    return rankedAgents;
  } catch (error) {
    console.error("Error fetching top agents:", error.message);
    throw new AppError(error.message, 404);
  } finally {
    conn.release();
  }
};

const getTopLoanAgentsByBranchId = async (tenantId, branchId) => {
  const conn = await pool.getConnection();
  try {
    // Fetch agent performance data
    const agentPerformance = await conn.query(
      `
       SELECT 
    u.user_id, 
    Concat(u.first_name,'',u.last_name) AS agent_name,
    b.branch_name,
    COUNT(l.loan_id) AS total_loans_approved,
    COALESCE(SUM(l.loan_amount), 0) AS total_loan_amount,
    COALESCE(
        (SUM(CASE WHEN l.loan_status = 'A' THEN 1 ELSE 0 END) * 100.0 / 
         NULLIF(COUNT(l.loan_id), 0)), 
        0
    ) AS approval_rate
FROM loan l
JOIN user u ON l.user_id = u.user_id
JOIN user_branch ub ON ub.user_id=u.user_id
JOIN branch b ON ub.branch_id = b.branch_id
WHERE l.tenant_id = ? and l.branch_id=? and l.loan_status='A'
GROUP BY u.user_id, u.first_name, b.branch_name;
      `,
      [tenantId, branchId],
    );

    // Ensure safe type conversion and avoid null values
    const rankedAgents =
      agentPerformance.length > 0
        ? agentPerformance.map((agent) => ({
            user_id: agent.user_id,
            agent_name: agent.agent_name,
            branch_name: agent.branch_name,
            total_loans_approved: Number(agent.total_loans_approved) || 0,
            total_loan_amount: Number(agent.total_loan_amount) || 0,
            approval_rate: Number(agent.approval_rate) || 0,
            agent_score:
              (Number(agent.total_loans_approved) || 0) * 0.4 +
              (Number(agent.total_loan_amount) || 0) * 0.4 +
              (Number(agent.approval_rate) || 0) * 0.2,
          }))
        : [];

    // Sort agents by score in descending order
    rankedAgents.sort((a, b) => b.agent_score - a.agent_score);

    return rankedAgents;
  } catch (error) {
    console.error("Error fetching top agents:", error);
    throw new AppError(error.message, 404);
  } finally {
    conn.release();
  }
};

const getUpcomingClosures = async (tenantId) => {
  const conn = await pool.getConnection();
  try {
    const rows = await conn.query(
      `SELECT 
            loan_id, 
            customer_id, 
            loan_amount, 
            loan_date, 
            loan_tenure, 
            DATE_ADD(loan_date, INTERVAL loan_tenure MONTH) AS expected_closure_date, 
            loan_status 
        FROM loan
        WHERE tenant_id=? AND
            DATE_ADD(loan_date, INTERVAL loan_tenure MONTH) BETWEEN CURDATE() AND DATE_ADD(CURDATE(), INTERVAL 30 DAY)
            AND loan_status = 'A'
        ORDER BY expected_closure_date ASC`,
      [tenantId],
    );
    // console.log(rows);
    return rows;
  } finally {
    conn.release();
  }
};

// const getUpcomingClosuresByBranchId = async (tenantId, branch_id) => {
//   const conn = await pool.getConnection();
//   try {
//     const rows = await conn.query(
//       `SELECT
//             loan_id,
//             customer_id,
//             loan_amount,
//             loan_date,
//             loan_tenure,
//             DATE_ADD(loan_date, INTERVAL loan_tenure MONTH) AS expected_closure_date,
//             loan_status
//         FROM loan
//         WHERE  tenant_id=? AND branch_id=? AND
//             DATE_ADD(loan_date, INTERVAL loan_tenure MONTH) BETWEEN CURDATE() AND DATE_ADD(CURDATE(), INTERVAL 30 DAY)
//             AND loan_status = 'A'
//         ORDER BY expected_closure_date ASC`,
//       [tenantId, branch_id]
//     );
//     //console.log(rows);
//     return rows;
//   } finally {
//     conn.release();
//   }
// };

const getUpcomingClosuresByBranchId = async (
  tenantId,
  branch_id,
  start_date = "2026-01-01",
  end_date = "2026-02-20",
) => {
  const conn = await pool.getConnection();
  try {
    const rows = await conn.query(
      `
      SELECT
        l.loan_id,
        l.business_loan_id,
        l.loan_amount,
        DATE_FORMAT(l.loan_date, '%Y-%m-%d') AS loan_date,
        l.loan_tenure,
        l.interest_calculation_period,

        b.branch_name,
        CONCAT(c.first_name, ' ', c.last_name) AS customer_name,
        c.customer_photo,

        DATE_FORMAT(
          CASE
            WHEN l.interest_calculation_period = 'M'
              THEN DATE_ADD(l.loan_date, INTERVAL l.loan_tenure MONTH)
            WHEN l.interest_calculation_period = 'D'
              THEN DATE_ADD(l.loan_date, INTERVAL l.loan_tenure DAY)
            WHEN l.interest_calculation_period = 'Y'
              THEN DATE_ADD(l.loan_date, INTERVAL l.loan_tenure YEAR)
          END,
          '%Y-%m-%d'
        ) AS expected_closure_date,

        l.loan_status
      FROM loan l
      JOIN customer c ON l.customer_id = c.customer_id
      JOIN branch b ON l.branch_id = b.branch_id
      WHERE l.tenant_id = ?
        AND l.branch_id = ?
        AND l.loan_status = 'A'
        AND
        CASE
          WHEN l.interest_calculation_period = 'M'
            THEN DATE_ADD(l.loan_date, INTERVAL l.loan_tenure MONTH)
          WHEN l.interest_calculation_period = 'D'
            THEN DATE_ADD(l.loan_date, INTERVAL l.loan_tenure DAY)
          WHEN l.interest_calculation_period = 'Y'
            THEN DATE_ADD(l.loan_date, INTERVAL l.loan_tenure YEAR)
        END
      ORDER BY expected_closure_date ASC
      `,
      [tenantId, branch_id, start_date, end_date],
    );

    return rows;
  } finally {
    conn.release();
  }
};

const getUpcomingEMIs = async (tenantId) => {
  const conn = await pool.getConnection();

  try {
    // 🔹 SIMPLE QUERY (NO DATE LOGIC)
    const rows = await conn.query(
      `
      SELECT
        l.loan_id,l.business_loan_id,
        l.loan_date,
        l.loan_amount,
        b.branch_name,
        CONCAT(c.first_name, ' ', c.last_name) AS agent,
        r.latest_renewal_date
      FROM loan l
      JOIN branch b ON l.branch_id = b.branch_id
      JOIN customer c ON l.customer_id = c.customer_id
      LEFT JOIN (
        SELECT
          new_loan_id,
          MAX(renewal_date) AS latest_renewal_date
        FROM renewal
        WHERE status = 'A'
        GROUP BY new_loan_id
      ) r ON l.loan_id = r.new_loan_id
      WHERE l.tenant_id = ?
        AND l.loan_status = 'A'
      `,
      [tenantId],
    );

    // 🔹 BUSINESS LOGIC IN CODE
    const today = new Date();
    const DAY = 1000 * 60 * 60 * 24;

    const addMonths = (date, months) => {
      const d = new Date(date);
      d.setMonth(d.getMonth() + months);
      return d;
    };

    const getNextEMIDate = (loanDate, renewalDate) => {
      const baseDate = renewalDate || loanDate;

      const monthsPassed =
        (today.getFullYear() - baseDate.getFullYear()) * 12 +
        (today.getMonth() - baseDate.getMonth());

      return addMonths(baseDate, monthsPassed + 1);
    };

    // 🔹 CALCULATE UPCOMING EMIs (NEXT 7 DAYS)
    const upcomingEMIs = rows
      .map((row) => {
        const nextDueDate = getNextEMIDate(
          row.loan_date,
          row.latest_renewal_date,
        );

        return {
          loan_id: row.loan_id,
          branch_name: row.branch_name,
          agent: row.agent,
          loan: row.loan_amount,
          next_due_date: nextDueDate,
          days_left: Math.ceil((nextDueDate - today) / DAY),
        };
      })
      .filter((item) => item.days_left >= 0 && item.days_left <= 7)
      .sort((a, b) => a.next_due_date - b.next_due_date);

    return upcomingEMIs;
  } catch (err) {
    console.error("Upcoming EMI Error:", err);
    throw new AppError(err.message, 500);
  } finally {
    conn.release();
  }
};

const getUpcomingEMIsByBranchId = async (tenantId, branchId) => {
  const conn = await pool.getConnection();

  try {
    const rows = await conn.query(
      `
      SELECT
        l.loan_id,
        l.business_loan_id,
        DATE_FORMAT(l.next_due_date, '%Y-%m-%d') AS next_due_date,
        l.monthly_due,
        b.branch_name,
        CONCAT(c.first_name, ' ', c.last_name) AS customer_name
      FROM loan l
      JOIN branch b ON l.branch_id = b.branch_id
      JOIN customer c ON l.customer_id = c.customer_id
      WHERE 
        l.tenant_id = ? 
        AND l.branch_id = ?
        AND l.loan_status = 'A'
        AND l.next_due_date IS NOT NULL

      ORDER BY l.next_due_date ASC
      `,
      [tenantId, branchId],
    );
    // AND l.next_due_date BETWEEN CURDATE() AND DATE_ADD(CURDATE(), INTERVAL 7 DAY)

    return rows;
  } finally {
    conn.release();
  }
};

const overViewMetrics = async (tenantId) => {
  const conn = await pool.getConnection();
  try {
    const rows = await conn.query(
      `SELECT 
    COUNT(CASE WHEN loan_status IN ('A','P') THEN 1 END) AS total_disbursed_count, -- Total disbursed loans (active)
    
    COUNT(CASE WHEN loan_status = 'A' THEN 1 END) AS active_loans_count, -- Active loans
    
    COUNT(CASE WHEN loan_status = 'P' THEN 1 END) AS pending_approvals_count, -- Pending approvals
    
    COUNT(CASE WHEN DATE_ADD(loan_date, INTERVAL loan_tenure MONTH) < CURDATE() THEN 1 END) AS loan_default_count -- Overdue loans
FROM loan
WHERE tenant_id = ?;

`,
      [tenantId],
    );

    const formattedRows = rows.map((row) => {
      return Object.fromEntries(
        Object.entries(row).map(([key, value]) => [
          key,
          typeof value === "bigint" ? Number(value) : value,
        ]),
      );
    });

    return formattedRows || {};
  } finally {
    conn.release();
  }
};

const overViewMetricsByBranchId = async (
  tenantId,
  branchId,
  fromDate = "2026-01-01",
  toDate = "2026-01-31",
) => {
  const conn = await pool.getConnection();

  try {
    // 1️⃣ COUNTS
    const countRows = await conn.query(
      `
      SELECT
        COUNT(*) AS total_loans_count,
        COUNT(CASE WHEN loan_status = 'A' THEN 1 END) AS active_loans_count,
        COUNT(CASE WHEN loan_status = 'P' THEN 1 END) AS pending_approvals_count,
        COUNT(CASE WHEN loan_status = 'C' THEN 1 END) AS completed_count,
        COUNT(
          CASE
            WHEN loan_status = 'A'
             AND DATE_ADD(loan_date, INTERVAL loan_tenure DAY) < CURDATE()
            THEN 1
          END
        ) AS overdue_loans_count
      FROM loan
      WHERE tenant_id = ?
        AND branch_id = ?
        AND DATE(created_at) BETWEEN ? AND ?;
      `,
      [tenantId, branchId, fromDate, toDate],
    );

    // BigInt → Number
    const counts = {};
    for (const k in countRows[0]) {
      counts[k] = Number(countRows[0][k]);
    }

    // 2️⃣ LOAN LIST
    const loanRows = await conn.query(
      `
      SELECT
        l.loan_id,l.business_loan_id,
        CONCAT(c.first_name, ' ', c.last_name) AS customer_name,
        c.phone_number,
        c.customer_photo,
        l.loan_status,
        l.loan_date,
        l.created_at
      FROM loan l
      JOIN customer c ON c.customer_id = l.customer_id
      WHERE l.tenant_id = ?
        AND l.branch_id = ?
        AND DATE(l.created_at) BETWEEN ? AND ?
      ORDER BY l.created_at DESC;
      `,
      [tenantId, branchId, fromDate, toDate],
    );

    return {
      counts,
      loans: loanRows,
    };
  } finally {
    conn.release();
  }
};

module.exports = {
  getBestBranchesRanked,
  getDefaulters,
  getDefaultersByBranchId,
  getExpenseByBranchId,
  getIncomeByBranchId,
  getIncomeExpenseFullReport,
  getLoanAnalytics,
  getLoanAnalyticsByBranchId,
  getRepaymentTrends,
  getRepaymentTrendsByBranchId,
  getTopBorrowers,
  getTopBorrowersByBranchId,
  getTopLoanAgents,
  getTopLoanAgentsByBranchId,
  getUpcomingClosures,
  getUpcomingClosuresByBranchId,
  getUpcomingEMIs,
  getUpcomingEMIsByBranchId,
  overViewMetrics,
  overViewMetricsByBranchId,
};

/**
 * ============================================================================
 * LOAN QUERY — read paths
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
 * Read-only. Nothing here writes to the database.
 */

const {
  AppError,
  LoanPricing,
  debug,
  debugLog,
  ledgerService,
  loanGoldservice,
  logger,
  parseGoldImages,
  path,
  pool,
  safe,
  safeDate,
  voucherEntryService,
  voucherService,
} = require("./LoanShared");

const getAllLoan = async () => {
  const conn = await pool.getConnection();

  const results = await conn.query("select * from loan order by loan_id desc ");
  conn.release();
  const loan = await results.map(async (result) => ({
    ...result,
    gold_ids: await loanGoldservice.getGoldByLoan(result.loan_id),
    interest_rate: result.interest_rate,
  }));
  //console.log(loan);
  return loan;
};

const getLoan = async (loan_id) => {
  const conn = await pool.getConnection();

  const results = await conn.query("select * from loan where loan_id =?", [
    loan_id,
  ]);
  conn.release();
  if (results.length == 0) throw new AppError("LoanId not Exists", 404);
  //console.log(results);
  return results;
};

const getLoanByGold = async (gold_id) => {
  const conn = await pool.getConnection();

  const result2 = await loanGoldservice.getLoanByGoldId(gold_id);
  const results = await getLoan(result2[0].loan_id);
  conn.release();
  if (results.length == 0) throw new AppError("LoanId not Exists", 404);
  const loan = results.map(async (result) => ({
    ...result,
    interest_rate: result.interest_rate,
    gold_ids: await loanGoldservice.getGoldByLoan(result.loan_id),
  }));
  return loan;
};

const getLoanByTenantIdAndUserIdAndCustomerIdAndGoldId = async (
  tenant_id,
  user_id,
  customer_id,
  gold_id,
) => {
  const conn = await pool.getConnection();

  const result = await conn.query(
    "select * from loan where tenant_id =? and user_id=? and customer_id=?",
    [tenant_id, user_id, customer_id],
  );

  conn.release();

  if (result.length == 0) throw new AppError("Id not found", 404);

  const result2 = await loanGoldservice.getLoanByGoldId(result[0].loan_id);
  if (!result2.includes(gold_id))
    throw new AppError("Gold_id Not Found in Loan", 404);
  return { loan: result, gold: result2 };
};

const getAllLoanByTenantId = async (tenant_id) => {
  const conn = await pool.getConnection();
  try {
    const results = await conn.query(
      `SELECT 
          l.loan_id,
          l.branch_id,
          l.customer_id,
          l.loan_amount,
          l.interest_rate,
          l.loan_tenure,
          l.payment_type,
          l.interest_calculation_period,
          DATE_FORMAT(l.loan_date, '%Y-%m-%d') AS loan_date,
          CONCAT(c.first_name, ' ', c.last_name) AS customer_name,
          c.phone_number,
          c.aadhar_card_number,
          l.loan_status
      FROM loan l
      INNER JOIN customer c ON c.customer_id = l.customer_id
      WHERE l.tenant_id = ? AND l.deleted_at IS NULL`,
      [tenant_id],
    );

    const loans = await Promise.all(
      results.map(async (result) => {
        const P = Number(result.loan_amount);
        const n = Number(result.loan_tenure);
        const r = Number(result.interest_rate);
        const type = result.payment_type;

        // PERIOD NORMALIZATION
        let period = (
          result.interest_calculation_period || "month"
        ).toLowerCase();
        if (period === "D") period = "day";
        if (period === "m") period = "month";
        if (period === "y") period = "year";

        // 🔧 WEAK-POINT #10 — this was a FIFTH copy of the interest maths,
        // used for the read/display path. It disagreed with the write path,
        // so a loan could be listed with different figures from the ones
        // stored against it.
        //
        // Now routed through the same LoanPricing.computeInterest() that
        // prices the loan at creation. One formula, everywhere.
        const daysCount = LoanPricing.tenureToDays(
          n,
          period === "day" ? "D" : period === "year" ? "Y" : "M",
        );
        const monthsForPayment = LoanPricing.instalmentCount(daysCount);

        const _priced = LoanPricing.computeInterest({
          principal: P,
          annualRate: r,
          days: daysCount,
          paymentType: type,
          scheme: result.scheme_details,
        });

        const totalInterest = _priced.total_interest;
        const totalAmount = _priced.total_payable;

        const perDayInterest = _priced.daily_interest;
        const perMonthInterest = +(totalInterest / monthsForPayment).toFixed(2);
        const perYearInterest = +(P * (r / 100)).toFixed(2);

        // The old BPM branch assigned the FULL-TERM interest as the monthly
        // figure (the correct line was sitting commented out right above it),
        // so bullet+monthly loans displayed a monthly due many times too high.
        const monthlyPayment = type === "E" ? _priced.monthly_due : 0;
        const monthlyInterest = type === "BPM" ? _priced.monthly_due : 0;

        // SAFE DATES
        const loanDate = safeDate(result.loan_date);
        const endDate = new Date(loanDate);

        if (period === "day") endDate.setDate(endDate.getDate() + n);
        if (period === "month") endDate.setMonth(endDate.getMonth() + n);
        if (period === "year") endDate.setFullYear(endDate.getFullYear() + n);

        return {
          ...result,
          loan_date: loanDate,
          tenure_end_date: endDate,

          interest_period: period,
          time_in_years: timeInYears,
          emi_months: monthsForPayment,

          total_interest: totalInterest,
          total_amount: totalAmount,

          monthly_payment: monthlyPayment,
          monthly_interest: monthlyInterest,

          per_day_interest: perDayInterest,
          per_month_interest: perMonthInterest,
          per_year_interest: perYearInterest,

          gold_items: await loanGoldservice.getGoldByLoan(result.loan_id),
        };
      }),
    );

    return loans;
  } catch (error) {
    throw new AppError(error.message, 404);
  } finally {
    conn.release();
  }
};

const { getElapsedDays, TIMEZONE } = require("../../utils/Date");
const { calculatePaymentByType } = require("../../utils/Convertion");
const {
  getAllRenewalByTenantIdAndBranchIdLoanId,
} = require("../RenewalService");

const getAllLoanByCustomerId = async (customer_id) => {
  const conn = await pool.getConnection();
  let results;
  try {
    results = await conn.query(
      "select * from loan where customer_id=? order by loan_id desc ",
      [customer_id],
    );
  } finally {
    conn.release();
  }
  // Wait for every gold lookup; returning the bare .map() sent an array of
  // unresolved Promises, which serialise to {}.
  return Promise.all(
    results.map(async (result) => ({
      ...result,
      interest_rate: result.interest_rate,
      gold_ids: await loanGoldservice.getGoldByLoan(result.loan_id),
    })),
  );
};

const getAllLoanByUserId = async (user_id) => {
  const conn = await pool.getConnection();

  const results = await conn.query(
    "select * from loan where user_id=? order by loan_id desc ",
    [user_id],
  );
  conn.release();
  const loan = results.map(async (result) => ({
    ...result,
    interest_rate: result.interest_rate,
    gold_ids: await loanGoldservice.getGoldByLoan(result.loan_id),
  }));
  return loan;
};

const getLoanApprovalByTenantId = async (tenant_id, loan_id) => {
  const conn = await pool.getConnection();
  try {
    const results = await conn.query(
      `SELECT 
    l.loan_id,l.business_loan_id,
    DATE_FORMAT(l.loan_date, '%Y-%m-%d') AS loan_date,
    DATE_FORMAT(DATE_ADD(l.loan_date, INTERVAL l.loan_tenure MONTH), '%Y-%m-%d') AS tenure_end_date,
    CONCAT(c.first_name, ' ', c.last_name) AS customer_name,
    c.phone_number,
    c.aadhar_card_number,
    l.loan_amount,
    l.interest_rate,
    l.loan_tenure,
   
    round((l.loan_amount * l.interest_rate * l.loan_tenure / 100),2 )AS interest_amount,
  
   round((l.loan_amount + (l.loan_amount * l.interest_rate * l.loan_tenure / 100)),2)  AS total_payable_amount
FROM customer c
LEFT JOIN loan l ON l.customer_id = c.customer_id
WHERE l.tenant_id = ? and l.loan_id=?;
`,
      [tenant_id, loan_id],
    );

    // Fix: Use Promise.all to resolve async operations inside map
    const loans = await Promise.all(
      results.map(async (result) => ({
        ...result,
        interest_rate: result.interest_rate,
        gold_ids: await loanGoldservice.getGoldByLoan(result.loan_id), // Await the async call
      })),
    );

    //console.log("Loans Data:", JSON.stringify(loans, null, 2)); // Debug final resolved data
    return loans;
  } catch (error) {
    console.error("Error in getAllLoanByTenantId:", error);
    throw new AppError(error.message, 404);
  } finally {
    conn.release();
  }
};

const getLoanByTenantId = async (tenant_id, loan_id) => {
  const conn = await pool.getConnection();

  const results = await conn.query(
    "SELECT * FROM loan WHERE tenant_id = ? AND loan_id = ? AND deleted_at IS NULL",
    [tenant_id, loan_id],
  );
  conn.release();
  if (results.length == 0) throw new AppError("LoanId not Exists", 404);

  return results;
};

const getLoanByTenantIdAndBranchId = async (
  tenant_id,
  branch_id,
  loan_id,
  connection = null,
) => {
  const conn = connection ?? (await pool.getConnection());

  const results = await conn.query(
    "SELECT * FROM loan WHERE tenant_id = ? AND branch_id=? AND loan_id = ? AND deleted_at IS NULL",
    [tenant_id, branch_id, loan_id],
  );
  // Only release a connection we acquired ourselves — never the caller's
  // transaction connection.
  if (!connection) conn.release();

  return results;
};

const getAllLoanByTenantIdAndBranchId = async (tenant_id, branch_id) => {
  let conn;
  try {
    conn = await pool.getConnection();

    const results = await conn.query(
      `
  SELECT 
    l.loan_id,
    l.business_loan_id,
    c.customer_photo,
    l.branch_id,
    l.customer_id,
    l.loan_amount,
    l.principle_payamount,
    l.actual_loan_amount,
    l.interest_rate,
    l.next_due_date,
    l.loan_tenure,
    l.payment_type,
    l.interest_calculation_period,
    DATE_FORMAT(l.loan_date, '%Y-%m-%d') AS loan_date,
    CONCAT(c.first_name, ' ', c.last_name) AS customer_name,
    c.phone_number,
    c.aadhar_card_number,

    CASE 
  WHEN r.new_loan_id = l.loan_id THEN 1
  ELSE 0
END AS renewed,

CASE
  WHEN r.new_loan_id = l.loan_id THEN r.old_loan_id
  ELSE NULL
END AS old_loan_id,


    l.loan_status,
    COUNT(p.payment_id) AS paymentCount
  FROM loan l
  INNER JOIN customer c ON c.customer_id = l.customer_id
  LEFT JOIN payment p ON p.loan_id = l.loan_id
  LEFT JOIN renewal r ON r.new_loan_id = l.loan_id
  WHERE l.tenant_id = ? AND l.branch_id = ?
  GROUP BY l.loan_id
  `,
      [tenant_id, branch_id],
    );

    const loans = await Promise.all(
      results.map(async (result) => {
        const P = Number(result.actual_loan_amount || result.loan_amount || 0);
        const n = Number(result.loan_tenure || 0);
        const r = Number(result.interest_rate || 0);
        const type = result.payment_type;

        /* ---------- Normalize Period ---------- */
        let period = (
          result.interest_calculation_period || "month"
        ).toLowerCase();

        if (period === "d" || period === "day") period = "day";
        else if (period === "m" || period === "month") period = "month";
        else if (period === "y" || period === "year") period = "year";
        else period = "month"; // fallback safety

        /* ---------- Full Tenure in Days ---------- */
        let fullTenureInDays = 0;
        switch (period) {
          case "day":
            fullTenureInDays = n;
            break;
          case "month":
            fullTenureInDays = Math.ceil(n * 30);
            break;
          case "year":
            fullTenureInDays = Math.ceil(n * 365);
            break;
        }

        /* ---------- Dates ---------- */
        const loanDateStr = result.loan_date; // "YYYY-MM-DD"
        const loanDate = new Date(loanDateStr + "T00:00:00Z");
        const todayStr = new Date().toLocaleDateString("en-CA", {
          timeZone: TIMEZONE,
        });
        const elapsedDays = getElapsedDays(loanDateStr);
        const cappedElapsedDays = Math.min(elapsedDays, fullTenureInDays);

        // Full end date
        let fullEndDate = new Date(loanDate);
        if (period === "day") fullEndDate.setDate(fullEndDate.getDate() + n);
        if (period === "month")
          fullEndDate.setMonth(fullEndDate.getMonth() + n);
        if (period === "year")
          fullEndDate.setFullYear(fullEndDate.getFullYear() + n);

        /* ---------- Interest Calculations ---------- */
        const annualRate = r / 100;
        const dailyRate = annualRate / 365;

        // 🔹 Interest till TODAY
        const interestTillToday = +(P * dailyRate * cappedElapsedDays).toFixed(
          2,
        );
        const totalAmountToday = +(P + interestTillToday).toFixed(2);

        // 🔹 Full tenure
        const fullTimeInYears = fullTenureInDays / 365;
        const fullTenureInterest = +(P * annualRate * fullTimeInYears).toFixed(
          2,
        );
        const fullTotalAmount = +(P + fullTenureInterest).toFixed(2);

        const perDayInterest = +(P * dailyRate).toFixed(4);
        const perMonthInterest = +(perDayInterest * 30).toFixed(2);
        const perYearInterest = +(P * annualRate).toFixed(2);

        /* ---------- Payment Logic ---------- */
        const monthsForPayment =
          period === "month"
            ? n
            : period === "year"
              ? n * 12
              : Math.ceil(n / 30);

        let monthlyPayment = 0;
        if (type === "E") {
          monthlyPayment =
            monthsForPayment > 0
              ? +(fullTotalAmount / monthsForPayment).toFixed(2)
              : 0;
        }

        return {
          ...result,
          loan_date: loanDate,
          tenure_end_date: fullEndDate,
          current_date: todayStr,
          next_due_date: result.next_due_date,

          // 🔸 TODAY-BASED
          elapsed_days: cappedElapsedDays,
          interest_till_today: interestTillToday,
          total_amount_due_today: totalAmountToday,

          // 🔸 FULL TENURE
          interest_period: period,
          full_tenure_days: fullTenureInDays,
          total_interest_full: fullTenureInterest,
          total_amount_full: fullTotalAmount,

          // Rates
          per_day_interest: perDayInterest,
          per_month_interest: perMonthInterest,
          per_year_interest: perYearInterest,

          // Payment
          monthly_payment: monthlyPayment,
          emi_months: monthsForPayment,

          gold_items: await loanGoldservice.getGoldByLoan(result.loan_id),
        };
      }),
    );

    return loans;
  } catch (error) {
    throw new AppError(error.message, 500);
  } finally {
    if (conn) conn.release();
  }
};

const getLoanApprovalByTenantIdAndBranchIdAndLoanId = async (
  tenant_id,
  branch_id,
  loan_id,
) => {
  const conn = await pool.getConnection();
  try {
    const results = await conn.query(
      `SELECT 
    l.loan_id,l.business_loan_id,
    l.branch_id,
    l.created_at,
    DATE_FORMAT(l.loan_date, '%Y-%m-%d') AS loan_date,
    DATE_FORMAT(DATE_ADD(l.loan_date, INTERVAL l.loan_tenure MONTH), '%Y-%m-%d') AS tenure_end_date,
    CONCAT(c.first_name, ' ', c.last_name) AS customer_name,
    c.phone_number,
    c.aadhar_card_number,
    l.loan_amount,
    l.payment_type,
    l.interest_rate,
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

    -- Total Payable Amount
    ROUND(
        l.loan_amount + 
        CASE 
            WHEN l.payment_type = 'E' THEN 
                -- EMI Total Interest
                ROUND(
                    ((l.loan_amount * (l.interest_rate / 1200) * POWER(1 + (l.interest_rate / 1200), l.loan_tenure)) / 
                    (POWER(1 + (l.interest_rate / 1200), l.loan_tenure) - 1)) * l.loan_tenure - l.loan_amount, 2
                ) 
            ELSE 
                -- Bullet Loan Total Interest
                ROUND((l.loan_amount * l.interest_rate * l.loan_tenure) / (12 * 100), 2)
        END, 2
    ) AS total_payable_amount

FROM loan l
LEFT JOIN customer c ON l.customer_id = c.customer_id
WHERE l.tenant_id = ? 
    AND l.branch_id = ?
    AND l.loan_id = ?
    AND l.loan_status = 'P';
`,
      [tenant_id, branch_id, loan_id],
    );

    // Fix: Use Promise.all to resolve async operations inside map
    const loans = await Promise.all(
      results.map(async (result) => ({
        ...result,
        interest_rate: result.interest_rate,
        gold_ids: await loanGoldservice.getGoldByLoan(result.loan_id), // Await the async call
      })),
    );

    //console.log("Loans Data:", JSON.stringify(loans, null, 2)); // Debug final resolved data
    return loans;
  } catch (error) {
    console.error("Error in getAllLoanByTenantId:", error);
    throw new AppError(error.message, 404);
  } finally {
    conn.release();
  }
};

const getAllLoanPendingByTenantIdAndBranchId = async (tenant_id, branch_id) => {
  const conn = await pool.getConnection();
  try {
    const results = await conn.query(
      `SELECT 
        l.*, 
        CONCAT(c.first_name, ' ', c.last_name) AS customer_name,
        c.phone_number,
        c.aadhar_card_number
      FROM loan l
      JOIN customer c ON c.customer_id = l.customer_id
      WHERE 
        l.tenant_id = ? 
        AND l.branch_id = ? 
        AND l.loan_status = 'P';`,
      [tenant_id, branch_id],
    );

    const loans = await Promise.all(
      results.map(async (result) => {
        const P = parseFloat(result.loan_amount);
        const n = parseInt(result.loan_tenure || 12);
        const r = parseFloat(result.interest_rate || 0);
        const loanType = result.payment_type; // ✅ Corrected field name

        // Simple interest model
        const totalInterest = (P * r) / 100;
        const totalAmount = P + totalInterest;

        let monthlyPayment = 0;
        let monthlyInterest = 0;

        if (loanType === "E") {
          // EMI-based
          monthlyPayment = totalAmount / n;
        } else if (loanType === "BP") {
          // Bullet Payment - no monthly pay
          monthlyPayment = 0;
        } else if (loanType === "BPM") {
          // Bullet Payment with monthly interest
          // monthlyInterest = totalInterest / n;
          monthlyInterest = totalInterest;
        }

        return {
          ...result,
          total_interest: totalInterest,
          total_amount: totalAmount,
          monthly_payment: parseFloat(monthlyPayment.toFixed(2)),
          monthly_interest: parseFloat(monthlyInterest.toFixed(2)),
          gold_items: await loanGoldservice.getGoldByLoan(result.loan_id),
        };
      }),
    );

    return loans;
  } catch (error) {
    console.error("Error in getAllLoanPendingByTenantIdAndBranchId:", error);
    throw new AppError(error.message, 404);
  } finally {
    conn.release();
  }
};

const getAllLoanByTenantIdAndLoanStatusPending = async (tenant_id) => {
  const conn = await pool.getConnection();
  try {
    const results = await conn.query(
      `SELECT 
          l.loan_id,
          l.business_loan_id,
          l.branch_id,
          l.loan_status,
          DATE_FORMAT(l.loan_date, '%Y-%m-%d') AS loan_date,
          DATE_FORMAT(DATE_ADD(l.loan_date, INTERVAL l.loan_tenure MONTH), '%Y-%m-%d') AS tenure_end_date,
          CONCAT(c.first_name, ' ', c.last_name) AS customer_name,
          c.phone_number,
          c.aadhar_card_number
      FROM loan l
      INNER JOIN customer c ON c.customer_id = l.customer_id
      WHERE l.tenant_id = ? and l.loan_status ='P'`,
      [tenant_id],
    );

    // Fix: Use Promise.all to resolve async operations inside map
    const loans = await Promise.all(
      results.map(async (result) => ({
        ...result,
        interest_rate: result.interest_rate,
        gold_ids: await loanGoldservice.getGoldByLoan(result.loan_id), // Await the async call
      })),
    );

    //console.log("Loans Data:", JSON.stringify(loans, null, 2)); // Debug final resolved data
    return loans;
  } catch (error) {
    console.error("Error in getAllLoanByTenantId:", error);
    throw new AppError(error.message, 404);
  } finally {
    conn.release();
  }
};

const getLoanByTenantIdAndBranchIdAndUserIdAndLoanId = async (
  tenant_id,
  branch_id,
  user_id,
  loan_id,
) => {
  const conn = await pool.getConnection();
  try {
    const results = await conn.query(
      `select * from loan where tenant_id=? and branch_id=? and user_id=? and loan_id=?`,
      [tenant_id, branch_id, user_id, loan_id],
    );

    // Fix: Use Promise.all to resolve async operations inside map
    const loans = await Promise.all(
      results.map(async (result) => ({
        ...result,
        interest_rate: result.interest_rate,
        gold_ids: await loanGoldservice.getGoldByLoan(result.loan_id), // Await the async call
      })),
    );

    //console.log("Loans Data:", JSON.stringify(loans, null, 2)); // Debug final resolved data
    return loans;
  } catch (error) {
    console.error("Error in getAllLoanByTenantId:", error);
    throw new AppError(error.message, 404);
  } finally {
    conn.release();
  }
};

const getLoanByTenantIdAndBranchIdAndLoanId = async (
  tenant_id,
  branch_id,
  loan_id,
) => {
  const conn = await pool.getConnection();
  try {
    const results = await conn.query(
      `select * from loan where tenant_id=? and branch_id=? and loan_id=?`,
      [tenant_id, branch_id, loan_id],
    );

    // Fix: Use Promise.all to resolve async operations inside map
    const loans = await Promise.all(
      results.map(async (result) => ({
        ...result,
        interest_rate: result.interest_rate,
        gold_ids: await loanGoldservice.getGoldByLoan(result.loan_id), // Await the async call
      })),
    );

    //console.log("Loans Data:", JSON.stringify(loans, null, 2)); // Debug final resolved data
    return loans;
  } catch (error) {
    console.error("Error in getAllLoanByTenantId:", error);
    throw new AppError(error.message, 404);
  } finally {
    conn.release();
  }
};

const getEMILoanDetails = async (tenant_id, branch_id, loan_id) => {
  const conn = await pool.getConnection();
  try {
    const results = await conn.query(
      `SELECT 
        l.loan_id,l.business_loan_id,
        l.branch_id,
        DATE_FORMAT(l.loan_date, '%Y-%m-%d') AS loan_date,
        DATE_FORMAT(DATE_ADD(l.loan_date, INTERVAL l.loan_tenure MONTH), '%Y-%m-%d') AS tenure_end_date,
        CONCAT(c.first_name, ' ', c.last_name) AS customer_name,
        c.phone_number,
        c.aadhar_card_number,
        l.loan_amount,
        l.payment_type,
        l.interest_rate,
        l.loan_tenure,
        -- EMI Calculation
        ROUND((l.loan_amount * (l.interest_rate / 1200) * POWER(1 + (l.interest_rate / 1200), l.loan_tenure)) /
          (POWER(1 + (l.interest_rate / 1200), l.loan_tenure) - 1), 2) AS emi_amount,
        ROUND(l.loan_tenure * ((l.loan_amount * (l.interest_rate / 1200) * POWER(1 + (l.interest_rate / 1200), l.loan_tenure)) /
          (POWER(1 + (l.interest_rate / 1200), l.loan_tenure) - 1)), 2) AS total_payable_amount
      FROM loan l
      LEFT JOIN customer c ON l.customer_id = c.customer_id
      WHERE l.tenant_id = ? AND l.branch_id = ? AND l.loan_id = ? AND l.loan_status = 'A'`,
      [tenant_id, branch_id, loan_id],
    );
    return results;
  } catch (error) {
    console.error("Error in getEMILoanDetails:", error);
    throw new AppError(error.message, 404);
  } finally {
    conn.release();
  }
};

const getBulletPaymentLoanDetails = async (tenant_id, branch_id, loan_id) => {
  const conn = await pool.getConnection();
  try {
    const results = await conn.query(
      `SELECT 
    l.loan_id,l.business_loan_id,
    l.branch_id,
    DATE_FORMAT(l.loan_date, '%Y-%m-%d') AS loan_date,
    DATE_FORMAT(DATE_ADD(l.loan_date, INTERVAL l.loan_tenure MONTH), '%Y-%m-%d') AS tenure_end_date,
    CONCAT(c.first_name, ' ', c.last_name) AS customer_name,
    c.phone_number,
    c.aadhar_card_number,
    l.loan_amount,
    l.payment_type,
    l.interest_rate,
    l.loan_tenure,
    -- Correct Simple Interest Calculation for Bullet Payment
    ROUND((l.loan_amount * (l.interest_rate / 100) * (l.loan_tenure / 12)), 2) AS interest_amount,
    ROUND(l.loan_amount + (l.loan_amount * (l.interest_rate / 100) * (l.loan_tenure / 12)), 2) AS total_payable_amount
FROM loan l
LEFT JOIN customer c ON l.customer_id = c.customer_id
WHERE l.tenant_id = ? 
    AND l.branch_id = ? 
    AND l.loan_id = ? 
    AND l.loan_status = 'P';`,
      [tenant_id, branch_id, loan_id],
    );
    return results;
  } catch (error) {
    console.error("Error in getBulletPaymentLoanDetails:", error);
    throw new AppError(error.message, 404);
  } finally {
    conn.release();
  }
};

const getAllLoanByTenantIdAndBranchIdAndLoanStatusApprovedOrRejected = async (
  tenant_id,
  branch_id,
) => {
  const conn = await pool.getConnection();
  try {
    const results = await conn.query(
      `SELECT 
          l.loan_id,
          l.business_loan_id,
          l.branch_id,
          l.customer_id,
          l.loan_status,
          DATE_FORMAT(l.loan_date, '%Y-%m-%d') AS loan_date,
          DATE_FORMAT(DATE_ADD(l.loan_date, INTERVAL l.loan_tenure MONTH), '%Y-%m-%d') AS tenure_end_date,
          CONCAT(c.first_name, ' ', c.last_name) AS customer_name,
          c.phone_number,
          c.aadhar_card_number
      FROM loan l
      INNER JOIN customer c ON c.customer_id = l.customer_id
      WHERE l.tenant_id = ? and l.branch_id=? and l.loan_status in ('A')`,
      [tenant_id, branch_id],
    );

    // Fix: Use Promise.all to resolve async operations inside map
    const loans = await Promise.all(
      results.map(async (result) => ({
        ...result,
        interest_rate: result.interest_rate,
        gold_ids: await loanGoldservice.getGoldByLoan(result.loan_id), // Await the async call
      })),
    );

    return loans;
  } catch (error) {
    console.error("Error in getAllLoanByTenantId:", error);
    throw new AppError(error.message, 404);
  } finally {
    conn.release();
  }
};

const getAllLoanByTenantIdAndLoanStatusApprovedOrRejected = async (
  tenant_id,
) => {
  const conn = await pool.getConnection();
  try {
    const results = await conn.query(
      `SELECT 
          l.loan_id,
          l.business_loan_id,
          l.branch_id,
          l.customer_id,
          l.loan_status,
          DATE_FORMAT(l.loan_date, '%Y-%m-%d') AS loan_date,
          DATE_FORMAT(DATE_ADD(l.loan_date, INTERVAL l.loan_tenure MONTH), '%Y-%m-%d') AS tenure_end_date,
          CONCAT(c.first_name, ' ', c.last_name) AS customer_name,
          c.phone_number,
          c.aadhar_card_number
      FROM loan l
      INNER JOIN customer c ON c.customer_id = l.customer_id
      WHERE l.tenant_id = ? and l.loan_status in ('A')`,
      [tenant_id],
    );

    // Fix: Use Promise.all to resolve async operations inside map
    const loans = await Promise.all(
      results.map(async (result) => ({
        ...result,
        interest_rate: result.interest_rate,
        gold_ids: await loanGoldservice.getGoldByLoan(result.loan_id), // Await the async call
      })),
    );

    //console.log("Loans Data:", JSON.stringify(loans, null, 2)); // Debug final resolved data
    return loans;
  } catch (error) {
    console.error("Error in getAllLoanByTenantId:", error);
    throw new AppError(error.message, 404);
  } finally {
    conn.release();
  }
};

// ---- SAFE DATE PARSER ----

const getLoanApprovalByTenantIdAndBranchIdAndLoanIdAndLoanStatusApprovedOrRejected =
  async (tenant_id, branch_id, loan_id) => {
    const conn = await pool.getConnection();
    try {
      const results = await conn.query(
        `SELECT 
    l.loan_id,l.business_loan_id,
    l.branch_id,
    l.customer_id,
    l.loan_status,
    
    -- Latest Renewal Date if available
    r.latest_renewal_date,

    -- Approved Date: Latest Renewal Date if available, else Loan Date
    DATE_FORMAT(
        COALESCE(r.latest_renewal_date, l.loan_date),
        '%Y-%m-%d'
    ) AS loan_approved_date,

    -- Tenure End Date based on Renewal or Loan
    DATE_FORMAT(
        DATE_ADD(
            COALESCE(r.latest_renewal_date, l.loan_date),
            INTERVAL COALESCE(r.renewal_tenure, l.loan_tenure) MONTH
        ),
        '%Y-%m-%d'
    ) AS loan_end_date,

    CONCAT(c.first_name, ' ', c.last_name) AS customer_name,
    c.phone_number,
    c.aadhar_card_number,
    l.loan_amount,
    l.payment_type,
    l.interest_rate,
    l.loan_tenure,

    -- Monthly Due Calculation
    CASE 
        WHEN l.payment_type = 'E' THEN 
            ROUND(
                (l.loan_amount * (l.interest_rate / 1200) * POWER(1 + (l.interest_rate / 1200), l.loan_tenure)) / 
                (POWER(1 + (l.interest_rate / 1200), l.loan_tenure) - 1), 2
            ) 
        ELSE 
            ROUND(
                (l.loan_amount * l.interest_rate * l.loan_tenure) / (12 * 100) / l.loan_tenure, 2
            )
    END AS monthly_due,

    -- Total Payable Amount
    ROUND(
        l.loan_amount + 
        CASE 
            WHEN l.payment_type = 'E' THEN 
                ROUND(
                    ((l.loan_amount * (l.interest_rate / 1200) * POWER(1 + (l.interest_rate / 1200), l.loan_tenure)) / 
                    (POWER(1 + (l.interest_rate / 1200), l.loan_tenure) - 1)) * l.loan_tenure - l.loan_amount, 2
                ) 
            ELSE 
                ROUND((l.loan_amount * l.interest_rate * l.loan_tenure) / (12 * 100), 2)
        END, 2
    ) AS total_payable_amount

FROM loan l
LEFT JOIN customer c ON l.customer_id = c.customer_id

-- Get Latest Renewal Info
LEFT JOIN (
    SELECT 
        loan_id,
        MAX(renewal_date) AS latest_renewal_date,
        -- Corresponding renewal_tenure for that latest renewal
        SUBSTRING_INDEX(
            GROUP_CONCAT(renewal_tenure ORDER BY renewal_date DESC), ',', 1
        ) AS renewal_tenure
    FROM renewal
    WHERE status = 'A'
    GROUP BY loan_id
) r ON r.new_loan_id = l.loan_id

WHERE l.tenant_id = ? 
  AND l.branch_id = ?
  AND l.loan_id = ?
  AND l.loan_status IN ('A');
`,
        [tenant_id, branch_id, loan_id],
      );

      // Fix: Use Promise.all to resolve async operations inside map
      const loans = await Promise.all(
        results.map(async (result) => ({
          ...result,
          interest_rate: result.interest_rate,
          gold_ids: await loanGoldservice.getGoldByLoan(result.loan_id), // Await the async call
        })),
      );

      // console.log("Loans Data:", JSON.stringify(loans, null, 2)); // Debug final resolved data
      return loans;
    } catch (error) {
      console.error("Error in getAllLoanByTenantId:", error);
      throw new AppError(error.message, 404);
    } finally {
      conn.release();
    }
  };

const getLoanAndBranchByCustomerIdAndTenantId = async (
  tenant_id,
  customer_id,
) => {
  const conn = await pool.getConnection();
  try {
    const results = await conn.query(
      `SELECT 
         l.loan_id,l.business_loan_id,
         l.loan_status,
         l.loan_date,
         DATE_ADD(l.loan_date, INTERVAL l.loan_tenure MONTH) AS loan_end_date,
         l.loan_amount,
         b.branch_name,
         CONCAT(c.first_name, ' ', c.last_name) AS customer_name
       FROM loan l
       INNER JOIN customer c ON c.customer_id = l.customer_id
       INNER JOIN branch b ON b.branch_id = c.branch_id
       WHERE l.tenant_id = ? AND l.customer_id = ?
       ORDER BY l.loan_id DESC`,
      [tenant_id, customer_id],
    );

    const loan = results.map((result) => ({
      ...result,
      loan_id: result.loan_id?.toString?.(), // Convert BigInt to string
      loan_amount: result.loan_amount?.toString?.(), // Convert BigInt if needed
    }));

    return loan;
  } catch (err) {
    console.error("Error fetching loan and branch details:", err);
    throw err;
  } finally {
    conn.release();
  }
};

const getAllLoanDetailsByTenantId = async (tenant_id) => {
  const conn = await pool.getConnection();
  try {
    // 1. Fetch all loans with customer details
    const results = await conn.query(
      `SELECT 
          l.loan_id,
          l.business_loan_id,
          l.loan_amount,
          l.loan_tenure,
          l.interest_rate,
          l.loan_status,
          l.principle_payamount,
          l.actual_loan_amount,
          CONCAT(c.first_name, ' ', c.last_name) AS customer_name,
          c.customer_photo,
          c.customer_id
      FROM loan l
      INNER JOIN customer c ON c.customer_id = l.customer_id
      WHERE l.tenant_id = ? AND l.deleted_at IS NULL`,
      [tenant_id],
    );

    // 2. For each loan, fetch gold details using JOIN
    const loans = await Promise.all(
      results.map(async (loan) => {
        const goldItems = await conn.query(
          `SELECT 
              g.gold_id,
              g.gold_name,
              g.weight,
              g.gold_image,
              g.purity*24 as purity,
              g.appraised_value
           FROM loan_gold lg
           JOIN gold g ON lg.gold_id = g.gold_id
           WHERE lg.loan_id = ?`,
          [loan.loan_id],
        );

        return {
          ...loan,
          golds: goldItems,
        };
      }),
    );

    //console.log("Loans with Gold Details:", JSON.stringify(loans, null, 2));
    return loans;
  } catch (error) {
    console.error("Error in getAllLoanDetailsByTenantId:", error);
    throw new AppError(error.message, 500);
  } finally {
    conn.release();
  }
};

const getAllLoanDetailsByTenantIdAndBranchId = async (tenant_id, branch_id) => {
  const conn = await pool.getConnection();

  try {
    // 1. Fetch all loans with customer details
    const loans = await conn.query(
      `SELECT 
          l.loan_id,
          l.business_loan_id,
          l.loan_amount,
          l.loan_tenure,
          l.interest_rate,
          l.loan_date,
          l.payment_type,
          l.interest_calculation_period,
          l.loan_status,
          l.scheme_details,
          l.principle_payamount,
          l.actual_loan_amount,
          c.customer_id,
          CONCAT(c.first_name, ' ', c.last_name) AS customer_name,
          c.customer_photo
       FROM loan l
       INNER JOIN customer c ON c.customer_id = l.customer_id
       WHERE l.tenant_id = ? AND l.branch_id = ?`,
      [tenant_id, branch_id],
    );

    // 2. Attach gold items to each loan
    const finalResults = [];

    for (const loan of loans) {
      const goldItems = await loanGoldservice.getGoldDetailsByLoan(
        loan.loan_id,
      );

      const goldItemsArray = Array.isArray(goldItems)
        ? goldItems
        : goldItems
          ? [goldItems]
          : [];

      let interest = loan.interest_rate;

      // Convert gold_image JSON string → array
      const fixedGoldItems = parseGoldImages(goldItemsArray);

      // ✅ Safe scheme-based interest fetch: skip if scheme_details is null/empty
      if (
        loan?.payment_type !== "E" &&
        loan?.scheme_details &&
        typeof loan.scheme_details === "string" &&
        loan.scheme_details.trim() !== ""
      ) {
        try {
          const data = JSON.parse(loan.scheme_details);
          if (data?.tiers?.[0]?.interest_rate) {
            interest = data.tiers[0].interest_rate;
          }
        } catch (parseError) {
          console.warn(
            `Failed to parse scheme_details for loan ${loan.loan_id}:`,
            parseError,
          );
          // Fallback to default loan.interest_rate (already set)
        }
      }

      finalResults.push({
        ...loan,
        starting_interest: interest,
        gold_items: fixedGoldItems,
        gold_count: fixedGoldItems.length,
      });
    }

    return finalResults;
  } catch (error) {
    console.error("Error in getAllLoanDetailsByTenantIdAndBranchId:", error);
    throw new AppError(error.message, 500);
  } finally {
    conn.release();
  }
};

const getNomineeByAadharNumberAndTenantId = async (
  aadhar_number,
  tenant_id,
) => {
  const conn = await pool.getConnection();
  const result = await conn.query(
    `SELECT nominee_name AS customer_name FROM loan l WHERE nominee_aadhar = ? AND tenant_id=?`,
    [aadhar_number, tenant_id],
  );
  conn.release();

  return result;
};

// const getAllLoanByTenantId = async (tenant_id) => {
//   const conn = await pool.getConnection();
//   try {
//     const results = await conn.query(
//       `SELECT
//           l.loan_id,l.business_loan_id,
//           l.branch_id,
//           DATE_FORMAT(l.loan_date, '%Y-%m-%d') AS loan_date,
//           DATE_FORMAT(DATE_ADD(l.loan_date, INTERVAL l.loan_tenure MONTH), '%Y-%m-%d') AS tenure_end_date,
//           CONCAT(c.first_name, ' ', c.last_name) AS customer_name,
//           c.phone_number,
//           c.aadhar_card_number,
//           c.customer_id
//       FROM loan l
//       INNER JOIN customer c ON c.customer_id = l.customer_id
//       WHERE l.tenant_id = ? and l.payment_type = 'BP' and l.loan_status = 'A'`,
//       [tenant_id]
//     );

//     // Fix: Use Promise.all to resolve async operations inside map
//     const loans = await Promise.all(
//       results.map(async (result) => ({
//         ...result,
//         interest_rate: result.interest_rate,
//         gold_ids: await loanGoldservice.getGoldByLoan(result.loan_id), // Await the async call
//       }))
//     );

//     //console.log("Loans Data:", JSON.stringify(loans, null, 2)); // Debug final resolved data
//     return loans;
//   } catch (error) {
//     console.error("Error in getAllLoanByTenantId:", error);
//     throw new AppError(error.message, 404);
//   } finally {
//     conn.release();
//   }
// };

const getAllLoanBillDetailsByTenantIdAndBranchIdAndLoanId = async (
  tenant_id,
  branch_id,
  loan_id,
) => {
  let conn;
  try {
    conn = await pool.getConnection();

    const results = await conn.query(
      `SELECT 
    l.loan_id,
    l.business_loan_id AS current_business_loan_id,
    l.branch_id,
    l.customer_id,
    l.loan_amount,
    l.principle_payamount,
    l.actual_loan_amount,
    l.interest_rate,
    l.loan_tenure,
    l.payment_type,
    l.interest_calculation_period,
    l.packet_number_code,   
    l.next_due_date,
    l.scheme_details,
    
    -- Renewal flags
    CASE WHEN r.new_loan_id = l.loan_id THEN 1 ELSE 0 END AS renewed,
    CASE WHEN r.new_loan_id = l.loan_id THEN r.old_loan_id ELSE NULL END AS old_loan_id,
    
    -- Previous business loan id
    CASE 
        WHEN r.new_loan_id = l.loan_id THEN old_loan.business_loan_id 
        ELSE NULL 
    END AS previous_business_loan_id,

    -- ✅ Payment flag (FIXED POSITION)
    CASE 
        WHEN pay.payment_count > 0 THEN 1 
        ELSE 0 
    END AS has_payment,

    DATE_FORMAT(l.loan_date, '%Y-%m-%d') AS loan_date,
    CONCAT(c.first_name, ' ', c.last_name) AS customer_name,
    c.phone_number AS customer_phone,
    c.alter_phone_number AS customer_phone2,
    c.aadhar_card_number AS customer_aadhar,
    c.customer_photo AS customer_photo,
    c.address AS customer_address,
    c.state AS customer_state,
    c.district AS customer_district,
    c.city AS customer_city,
    c.pincode AS customer_pincode,
    c.country AS customer_country,
    c.email AS customer_email,
    b.branch_name AS branch_name,
    b.branch_code AS branch_code,
    b.address AS branch_address,
    b.state AS branch_state,
    b.pincode AS branch_pincode,
    b.email AS branch_email,
    l.loan_status

FROM loan l
INNER JOIN customer c ON c.customer_id = l.customer_id
INNER JOIN branch b ON b.branch_id = l.branch_id
LEFT JOIN renewal r ON r.new_loan_id = l.loan_id
LEFT JOIN loan old_loan ON old_loan.loan_id = r.old_loan_id

-- ✅ Payment join
LEFT JOIN (
    SELECT loan_id, 
           COUNT(*) AS payment_count
    FROM payment
    WHERE payment_status = 'P'
    GROUP BY loan_id
) pay ON pay.loan_id = l.loan_id

WHERE l.tenant_id = ? 
  AND l.branch_id = ? 
  AND l.loan_id = ?`,
      [tenant_id, branch_id, loan_id],
    );
    if (results.length === 0) return [];

    const TIMEZONE = process.env.TIMEZONE || "Asia/Kolkata";

    const getElapsedDays = (startDate) => {
      const start = new Date(startDate);
      const today = new Date(
        new Date().toLocaleString("en-US", { timeZone: TIMEZONE }) + " GMT",
      );
      return Math.max(0, Math.floor((today - start) / (1000 * 60 * 60 * 24)));
    };

    const loans = await Promise.all(
      results.map(async (result) => {
        const P = Number(result.actual_loan_amount || result.loan_amount || 0);
        const n = Number(result.loan_tenure || 0);
        const r = Number(result.interest_rate || 0);
        const type = result.payment_type || "BPM";

        /* ---------- PERIOD ---------- */
        let period = (
          result.interest_calculation_period || "month"
        ).toLowerCase();
        if (period === "d") period = "day";
        if (period === "m") period = "month";
        if (period === "y") period = "year";

        /* ---------- TENURE DAYS ---------- */
        let tenureDays = 0;
        if (period === "day") tenureDays = n;
        if (period === "month") tenureDays = n * 30;
        if (period === "year") tenureDays = n * 365;

        /* ---------- DATES ---------- */
        const loanDate = new Date(result.loan_date + "T00:00:00Z");
        const endDate = new Date(loanDate);
        if (period === "day") endDate.setDate(endDate.getDate() + n);
        if (period === "month") endDate.setMonth(endDate.getMonth() + n);
        if (period === "year") endDate.setFullYear(endDate.getFullYear() + n);

        const elapsedDays = Math.min(
          getElapsedDays(result.loan_date),
          tenureDays,
        );

        /* ---------- INTEREST ---------- */
        const annualRate = r / 100;
        const dailyRate = annualRate / 365;

        const interestTillToday = +(P * dailyRate * elapsedDays).toFixed(2);
        const totalAmountToday = +(P + interestTillToday).toFixed(2);

        const fullYears = tenureDays / 365;
        const totalInterest = +(P * annualRate * fullYears).toFixed(2);
        const totalAmount = +(P + totalInterest).toFixed(2);

        const months =
          period === "month"
            ? n
            : period === "year"
              ? n * 12
              : Math.ceil(n / 30);

        const perDayInterest = +(P * dailyRate).toFixed(4);
        const perMonthInterest = +(totalInterest / months).toFixed(2);
        const perYearInterest = +(P * annualRate).toFixed(2);

        /* ---------- PAYMENT (SWITCH BASED) ---------- */
        const { monthlyPayment, monthlyInterest, bulletAmount } =
          calculatePaymentByType({
            paymentType: type,
            totalAmount,
            totalInterest,
            months,
          });

        /* ---------- GOLD ITEMS ---------- */
        const gold_items = await loanGoldservice.getGoldDetailsByLoan(
          result.loan_id,
        );

        return {
          ...result,

          loan_date: loanDate,
          tenure_end_date: endDate,
          current_date: new Date(),
          next_due_date: result.next_due_date ? result.next_due_date : null,

          elapsed_days: elapsedDays,
          interest_till_today: interestTillToday,
          total_amount_due_today: totalAmountToday,

          interest_period: period,
          full_tenure_days: tenureDays,
          total_interest_full: totalInterest,
          total_amount_full: totalAmount,

          per_day_interest: perDayInterest,
          per_month_interest: perMonthInterest,
          per_year_interest: perYearInterest,

          emi_months: months,
          monthly_payment: monthlyPayment,
          monthly_interest: monthlyInterest,
          bullet_amount: bulletAmount,

          has_paid: result.has_payment,
          scheme_details: JSON.parse(result.scheme_details),

          gold_items: Array.isArray(gold_items) ? gold_items : [],
        };
      }),
    );

    return loans;
  } catch (error) {
    throw new AppError(error.message, 500);
  } finally {
    if (conn) conn.release();
  }
};

// const getLoanAndFGoldIdsByTenantIdAndBranchId = async (tenant_id, branch_id) => {
//   const conn = await pool.getConnection();
//   try {
//     const results = await conn.query(
//       `SELECT
//           l.loan_id,l.business_loan_id,
//           l.branch_id,
//           l.customer_id,
//           DATE_FORMAT(l.loan_date, '%Y-%m-%d') AS loan_date,
//           DATE_FORMAT(DATE_ADD(l.loan_date, INTERVAL l.loan_tenure MONTH), '%Y-%m-%d') AS tenure_end_date,
//           CONCAT(c.first_name, ' ', c.last_name) AS customer_name,
//           c.phone_number,
//           l.loan_status,
//           c.aadhar_card_number
//       FROM loan l
//       INNER JOIN customer c ON c.customer_id = l.customer_id
//       WHERE l.tenant_id = ? and l.branch_id=? and l.loan_status='A'`,
//       [tenant_id, branch_id]
//     );

//     // Fix: Use Promise.all to resolve async operations inside map
//     const loans = await Promise.all(
//       results.map(async (result) => ({
//         ...result,
//         interest_rate: result.interest_rate,
//         gold_ids: await loanGoldservice.getGoldByLoan(result.loan_id), // Await the async call
//       }))
//     );

//     console.log("Loans Data:", JSON.stringify(loans, null, 2)); // Debug final resolved data
//     console.log(loans)
//     return loans;
//   } catch (error) {
//     console.error("Error in getAllLoanByTenantId:", error);
//     throw new AppError(error.message, 404);
//   } finally {
//     conn.release();
//   }
// };

const getAllDataByCustomerIdAndLoanId = async (
  tenant_id,
  branch_id,
  customer_id,
  loan_id,
) => {
  if (!tenant_id || !branch_id || !customer_id || !loan_id) {
    throw new AppError(
      "tenant_id, branch_id, customer_id and loan_id are required",
      400,
    );
  }

  console.log("test:", tenant_id, branch_id, customer_id, loan_id);

  const conn = await pool.getConnection();

  try {
    /* ===============================
       1️⃣ CUSTOMER + LOAN
    =============================== */
    const result = await conn.query(
      `
      SELECT
    c.customer_id,
    c.first_name,
    c.last_name,
    c.phone_number,
    c.aadhar_card_number,
    c.address,
    c.customer_photo,
    c.id_card_photo,
    c.date_of_birth,

    l.loan_id,
    l.business_loan_id,
    l.payment_type,
    l.loan_amount,
    l.actual_loan_amount,
    l.loan_tenure,
    l.interest_rate,
    l.interest_calculation_period,
    l.scheme_details,
    DATE_FORMAT(l.loan_date, '%Y-%m-%d') AS loan_date,
    l.next_due_date,
    l.loan_status,
    l.nominee_name,
    l.document_charges,
    l.nominee_aadhar,
    l.nominee_relation,
    l.packet_number_code,

    r.old_loan_id

FROM customer c
INNER JOIN loan l
    ON l.customer_id = c.customer_id
   AND l.tenant_id = c.tenant_id
   AND l.branch_id = c.branch_id

LEFT JOIN renewal r
    ON r.new_loan_id = l.loan_id

WHERE c.tenant_id = ?
  AND c.branch_id = ?
  AND c.customer_id = ?
  AND l.loan_id = ?

LIMIT 1;

      `,
      [tenant_id, branch_id, customer_id, loan_id],
    );

    const loanRow = result[0];

    if (!loanRow) {
      throw new AppError("Customer / Loan not found", 404);
    }

    /* ===============================
       2️⃣ GOLD ITEMS (via loan_gold)
    =============================== */
    const goldItemsResult = await conn.query(
      `
  SELECT
    g.gold_id,
    g.gold_name,
    g.gold_type,
    g.quantity,
    g.weight,
    g.gross_weight,
    g.stone_weight,
    g.slack,
    g.percentage_deduction,
    g.purity,
    g.hallmark,
    g.gold_rate,
    g.bank_gold_rate,
    g.appraised_value,
    g.gold_image,
    g.comments
  FROM loan_gold lg
  INNER JOIN gold g
    ON g.gold_id = lg.gold_id
  WHERE lg.loan_id = ?
    AND g.tenant_id = ?
    AND g.branch_id = ?
  `,
      [loan_id, tenant_id, branch_id],
    );

    // ✅ Parse gold_image properly
    const goldItems = goldItemsResult.map((item) => {
      let images = [];

      if (typeof item.gold_image === "string") {
        try {
          images = JSON.parse(item.gold_image);
        } catch (err) {
          images = [];
        }
      }

      return {
        ...item,
        gold_image: images, // now ARRAY ✔
      };
    });

    /* ===============================
       3️⃣ DOCUMENTS
    =============================== */
    const documents = await conn.query(
      `
      SELECT
        d.document_id,
        d.document_file,
        d.created_at,
        l.loan_date
      FROM document d
      INNER JOIN loan l on l.loan_id=d.loan_id
      WHERE d.tenant_id = ?
        AND d.branch_id = ?
        AND d.loan_id = ?
      ORDER BY d.created_at DESC
      `,
      [tenant_id, branch_id, loan_id],
    );

    /* ===============================
       4️⃣ FINAL RESPONSE
    =============================== */
    return {
      customer: {
        customer_id: loanRow.customer_id,
        first_name: loanRow.first_name,
        last_name: loanRow.last_name,
        date_of_birth: loanRow.date_of_birth,
        phone_number: loanRow.phone_number,
        aadhar_card_number: loanRow.aadhar_card_number,
        address: loanRow.address,
        customer_photo: loanRow.customer_photo,
        id_card_photo: loanRow.id_card_photo,
        nominee_name: loanRow.nominee_name,
        nominee_relation: loanRow.nominee_relation,
        nominee_aadhar: loanRow.nominee_aadhar,
        old_loan_id: loanRow.old_loan_id,
        new_loan_id: loanRow.loan_id,
        loan_type: loanRow.old_loan_id ? "RELOAN" : "NEW",
      },

      loan: {
        loan_id: loanRow.loan_id,
        payment_type: loanRow.payment_type,
        loan_amount: loanRow.loan_amount,
        actual_loan_amount: loanRow.actual_loan_amount,
        loan_tenure: loanRow.loan_tenure,
        interest_rate: loanRow.interest_rate,
        document_charges: loanRow.document_charges,
        interest_calculation_period: loanRow.interest_calculation_period,
        scheme_details: loanRow.scheme_details,
        loan_date: loanRow.loan_date,
        next_due_date: loanRow.next_due_date,
        loan_status: loanRow.loan_status,
        packet_number_code: loanRow.packet_number_code,
        payment_type: loanRow.payment_type,
        total: loanRow.total,
      },

      gold_items: goldItems,

      documents: documents,
    };
  } catch (error) {
    console.error("getAllDataByCustomerIdAndLoanId:", error);
    throw new AppError(error.message, 500);
  } finally {
    conn.release();
  }
};

module.exports = {
  getAllLoan,
  getLoan,
  getLoanByGold,
  getLoanByTenantIdAndUserIdAndCustomerIdAndGoldId,
  getAllLoanByTenantId,
  getAllLoanByCustomerId,
  getAllLoanByUserId,
  getLoanApprovalByTenantId,
  getLoanByTenantId,
  getLoanByTenantIdAndBranchId,
  getAllLoanByTenantIdAndBranchId,
  getLoanApprovalByTenantIdAndBranchIdAndLoanId,
  getAllLoanPendingByTenantIdAndBranchId,
  getAllLoanByTenantIdAndLoanStatusPending,
  getLoanByTenantIdAndBranchIdAndUserIdAndLoanId,
  getLoanByTenantIdAndBranchIdAndLoanId,
  getEMILoanDetails,
  getBulletPaymentLoanDetails,
  getAllLoanByTenantIdAndBranchIdAndLoanStatusApprovedOrRejected,
  getAllLoanByTenantIdAndLoanStatusApprovedOrRejected,
  getLoanApprovalByTenantIdAndBranchIdAndLoanIdAndLoanStatusApprovedOrRejected,
  getLoanAndBranchByCustomerIdAndTenantId,
  getAllLoanDetailsByTenantId,
  getAllLoanDetailsByTenantIdAndBranchId,
  getNomineeByAadharNumberAndTenantId,
  getAllLoanBillDetailsByTenantIdAndBranchIdAndLoanId,
  getAllDataByCustomerIdAndLoanId,
};

// ============================================================================
// PAGED READS  (weak-point #21)
// ============================================================================
//
// The functions above return EVERY matching row. That is the original
// behaviour and is kept so nothing breaks, but new screens should use these.
//
// See utils/Pagination.js for why: at 186 loans an unbounded list is
// invisible; at 10,000 it is a multi-megabyte payload and a locked-up tab.

const {
  parsePageParams,
  buildPagedQuery,
  pagedResponse,
  searchClause,
} = require("../../utils/Pagination");
const { cols, LOAN_LIST } = require("../../utils/Columns");

/**
 * Paged, sortable, searchable loan list for a branch.
 *
 * @param {Object} scope   { tenant_id, branch_id, loan_status? }
 * @param {Object} query   req.query — page, limit, sort, order, search
 */
const getLoansPaged = async (scope, query = {}) => {
  const conn = await pool.getConnection();
  try {
    const page = parsePageParams(query, {
      sortable: [
        "loan_date",
        "loan_amount",
        "next_due_date",
        "business_loan_id",
        "loan_status",
      ],
      defaultSort: "loan_date",
      defaultOrder: "DESC",
    });

    const where = ["l.tenant_id = ?"];
    const params = [scope.tenant_id];

    if (scope.branch_id) {
      where.push("l.branch_id = ?");
      params.push(scope.branch_id);
    }
    // ⚠️ BUG FIX: LoanRoutesV2 also sets loan_statuses (plural, from
    // ?status=A,R), customer_id and user_id — none of which were read here.
    // The result was that ?customer_id=5 SILENTLY returned every loan in the
    // branch rather than that customer's. A filter that quietly does nothing
    // is worse than one that errors: the caller believes the data is scoped.
    if (scope.loan_status) {
      where.push("l.loan_status = ?");
      params.push(scope.loan_status);
    }

    if (Array.isArray(scope.loan_statuses) && scope.loan_statuses.length) {
      where.push(
        `l.loan_status IN (${scope.loan_statuses.map(() => "?").join(",")})`,
      );
      params.push(...scope.loan_statuses);
    }

    if (scope.customer_id) {
      where.push("l.customer_id = ?");
      params.push(scope.customer_id);
    }

    if (scope.user_id) {
      where.push("l.user_id = ?");
      params.push(scope.user_id);
    }

    // Search spans the loan and the borrower's name, hence the join.
    const search = searchClause(
      page.search,
      ["packet_number_code", "business_loan_id"],
      "l",
    );
    if (search.clause) {
      where.push(
        `(${search.clause.slice(1, -1)} OR CONCAT_WS(' ', c.\`first_name\`, c.\`last_name\`) LIKE ?)`,
      );
      params.push(...search.params, `%${page.search}%`);
    }

    const base = `FROM loan l
       LEFT JOIN customer c ON c.customer_id = l.customer_id
      WHERE ${where.join(" AND ")}`;

    const { rows, total } = await buildPagedQuery(conn, {
      // `customer.customer_name` does not exist — the schema has
      // first_name / last_name. Concatenated here so the response keeps one
      // display field for the table.
      select:
        `${cols(LOAN_LIST, "l")}, ` +
        "CONCAT_WS(' ', c.`first_name`, c.`last_name`) AS `customer_name`, " +
        "c.`phone_number`",
      base,
      params,
      page,
      alias: "l",
    });

    return pagedResponse(rows, total, page);
  } finally {
    conn.release();
  }
};

/**
 * Paged customer list for a branch.
 */
const getCustomersPaged = async (scope, query = {}) => {
  const conn = await pool.getConnection();
  try {
    const page = parsePageParams(query, {
      sortable: ["first_name", "last_name", "created_at", "business_customer_id"],
      defaultSort: "created_at",
      defaultOrder: "DESC",
    });

    const where = ["tenant_id = ?"];
    const params = [scope.tenant_id];

    if (scope.branch_id) {
      where.push("branch_id = ?");
      params.push(scope.branch_id);
    }

    const search = searchClause(page.search, [
      "first_name",
      "last_name",
      "phone_number",
      "customer_code",
    ]);
    if (search.clause) {
      where.push(search.clause);
      params.push(...search.params);
    }

    const { cols: c2, CUSTOMER_LIST } = require("../../utils/Columns");

    const { rows, total } = await buildPagedQuery(conn, {
      select: c2(CUSTOMER_LIST),
      base: `FROM customer WHERE ${where.join(" AND ")}`,
      params,
      page,
    });

    return pagedResponse(rows, total, page);
  } finally {
    conn.release();
  }
};

module.exports.getLoansPaged = getLoansPaged;
module.exports.getCustomersPaged = getCustomersPaged;

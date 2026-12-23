const pool = require("../Config/DbConfig");
const { AppError } = require("../Logics/AppError");
const { calculatePaymentByType } = require("../utils/Convertion");
const { addDate, getTodayIST, formatYMD } = require("../utils/Date");
const { getLoanByTenantIdAndBranchId } = require("./LoanService");
const voucherEntryService = require("../Service/VoucherEntryService");
const voucherService = require("../Service/VoucherService");
const ledgerService = require("../Service/LedgerService");
const { createDebugLogger } = require("../utils/Debugger");
const InterestEngine = require("../Logics/InterestEngine");
const { setAuditContext } = require("../utils/AuditUtils");
// ── 🔢 Atomic receipt numbering (weak-point #11) ──
const { nextReceiptNumber, nextVoucherNumber, withDuplicateRetry } = require("../utils/Sequence");

function formatDateForDB(dateString) {
  const date = new Date(dateString);
  // Validate date
  if (isNaN(date.getTime())) {
    throw new AppError("Invalid date format", 400);
  }
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

const addPayment = async (
  details,
  due,
  monthly_due,
  total,
  receipt_date,
  collection_date,
  auditContext,
) => {
  if (!details || typeof details !== "object") {
    throw new AppError("Payment details are required", 400);
  }

  const {
    tenant_id,
    branch_id,
    user_id,
    loan_id,
    principle_payamount = 0,
    due_amount = 0,
    od_amount = 0,
    other_amount = 0,
    payment_status = "P",
    payment_mode = "CASH",
    receipt_number,
    created_by = "SYSTEM",
  } = details;

  if (!tenant_id || !branch_id || !user_id || !loan_id) {
    throw new AppError("Missing required fields", 400);
  }

  if (!receipt_date || !collection_date) {
    throw new AppError("Receipt date and collection date are required", 400);
  }

  // ---------- SAFE NUMBERS ----------
  const safePrincipal = Number(principle_payamount) || 0;
  const safeInterest = Number(due_amount) || 0;
  const safeOd = Number(od_amount) || 0;
  const safeOther = Number(other_amount) || 0;
  const safeTotal = safeInterest + safeOd + safeOther;

  const conn = await pool.getConnection();

  try {
    await conn.beginTransaction();

    // ---------- RECEIPT NUMBER ----------
    //
    // 🔧 WEAK-POINT #11 — this used to be a SELECT-then-INSERT: check whether
    // the number exists, then write it. Between those two statements another
    // cashier could take the same number. The unique index uk_branch_receipt
    // caught it, but as a raw 500 with a rolled-back transaction — so the
    // cashier saw a crash while holding the customer's money.
    //
    // If the caller supplies a receipt number (matching a physical book) we
    // still honour it and check for a clash. If they don't, we reserve one
    // atomically from the branch's counter.
    let finalReceiptNumber = receipt_number;

    if (finalReceiptNumber) {
      const receiptExists = await conn.query(
        `SELECT receipt_number FROM payment
          WHERE tenant_id=? AND branch_id=? AND receipt_number=?`,
        [tenant_id, branch_id, finalReceiptNumber],
      );

      if (receiptExists.length > 0)
        throw new AppError(
          `Receipt number ${finalReceiptNumber} has already been used at this branch.`,
          400,
        );
    } else {
      finalReceiptNumber = await nextReceiptNumber(conn, tenant_id, branch_id);
    }

    await setAuditContext(conn, auditContext, "Created", "NEW");

    // ---------- INSERT PAYMENT ----------
    const insertResult = await conn.query(
      `INSERT INTO payment (
        tenant_id, branch_id, user_id, loan_id,
        dues, monthly_due, due_amount, od_amount,
        other_amount, principle_payamount, total,
        receipt_date, collection_date,
        payment_status, payment_mode, receipt_number, created_by
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        tenant_id,
        branch_id,
        user_id,
        loan_id,
        Number(due) || 0,
        Number(monthly_due) || 0,
        safeInterest,
        safeOd,
        safeOther,
        safePrincipal,
        safeTotal,
        formatDateForDB(receipt_date),
        formatDateForDB(collection_date),
        payment_status,
        payment_mode,
        finalReceiptNumber,
        created_by,
      ],
    );

    if (!insertResult?.affectedRows)
      throw new AppError("Payment insert failed", 500);

    // ---------- UPDATE LOAN ----------
    //
    // 🔧 FIX #3 — LOST-UPDATE RACE.
    //
    // This used to call getLoanByTenantIdAndBranchId(...) WITHOUT the
    // transaction connection, so the loan was read on a SEPARATE pooled
    // connection, outside this transaction and with no row lock. Two cashiers
    // posting to the same loan concurrently would both read the same balance
    // and both write `balance - theirPrincipal`, so one payment's principal
    // reduction silently vanished.
    //
    // We now read the loan ON THIS transaction connection with FOR UPDATE, so
    // the row is locked until we commit. The second cashier blocks until the
    // first commits, then reads the already-reduced balance.
    const loanRows = await conn.query(
      `SELECT * FROM loan
        WHERE tenant_id = ? AND branch_id = ? AND loan_id = ?
        FOR UPDATE`,
      [tenant_id, branch_id, loan_id],
    );
    const loan = loanRows?.[0];

    if (!loan) throw new AppError("Loan not found", 404);

    const updatedPrincipal =
      Number(loan.principle_payamount || 0) + safePrincipal;

    // 🔧 FIX #23 — falsy-zero balance reset.
    //
    // `Number(loan.actual_loan_amount || loan.loan_amount)` meant that once
    // actual_loan_amount reached 0, `0 || loan.loan_amount` fell back to the
    // ORIGINAL loan amount and the next payment resurrected the full debt.
    // actual_loan_amount is the running balance; use it whenever it is a real
    // number (including 0), only falling back to loan_amount when it is null.
    const currentBalance =
      loan.actual_loan_amount === null || loan.actual_loan_amount === undefined
        ? Number(loan.loan_amount)
        : Number(loan.actual_loan_amount);

    const updatedBalance = currentBalance - safePrincipal;

    if (updatedBalance < 0)
      throw new AppError("Principal exceeds balance", 400);

    // 🚨 TENURE_END_DATE CALCULATION & NEXT_DUE_DATE CAP LOGIC
    if (due_amount > 0) {
      const period = loan.interest_calculation_period || "M";
      const tenure = Number(loan.loan_tenure) || 1;
      const baseDate = loan.next_due_date
        ? new Date(loan.next_due_date)
        : new Date();

      // 🔹 Calculate tentative next_due_date
      //
      // 🔧 FIX #22 — this used to advance by the WHOLE loan tenure:
      //     M: setMonth(month + tenure)   Y: setFullYear(year + tenure)
      // so after ONE payment a 12-month loan's next due jumped ~12 months
      // forward (then got capped at the tenure end), and the borrower saw no
      // further monthly dues. The next due is ONE billing period after the
      // current due, not the end of the loan.
      let tentativeNextDue = new Date(baseDate);
      if (period === "D") {
        // Daily schemes bill in ~monthly cycles; one cycle is 30 days (or the
        // remaining tenure if shorter).
        const daysToAdd = tenure > 30 ? 30 : tenure;
        tentativeNextDue.setDate(tentativeNextDue.getDate() + daysToAdd);
      } else if (period === "Y") {
        // A yearly-tenure loan still bills its interest monthly.
        tentativeNextDue.setMonth(tentativeNextDue.getMonth() + 1);
      } else {
        // "M" and default: advance exactly one month.
        tentativeNextDue.setMonth(tentativeNextDue.getMonth() + 1);
      }

      // 🔹 Calculate tenure_end_date (loan_date + total tenure)
      const loanStartDate = loan.loan_date
        ? new Date(loan.loan_date)
        : new Date();
      let tenureEndDate = new Date(loanStartDate);
      if (period === "D") {
        tenureEndDate.setDate(tenureEndDate.getDate() + tenure);
      } else if (period === "M") {
        tenureEndDate.setMonth(tenureEndDate.getMonth() + tenure);
      } else if (period === "Y") {
        tenureEndDate.setFullYear(tenureEndDate.getFullYear() + tenure);
      } else {
        tenureEndDate.setMonth(tenureEndDate.getMonth() + tenure);
      }

      // 🔹 CAP next_due_date to tenure_end_date if exceeded
      let finalNextDueDate = tentativeNextDue;
      if (tentativeNextDue > tenureEndDate) {
        finalNextDueDate = tenureEndDate;
      }

      await conn.query(
        `UPDATE loan
         SET last_paid_date = ?, 
             next_due_date = ?,
             principle_payamount = ?,
             actual_loan_amount = ?
         WHERE loan_id = ? AND tenant_id = ? AND branch_id = ?`,
        [
          formatDateForDB(collection_date),
          formatDateForDB(finalNextDueDate),
          updatedPrincipal,
          updatedBalance,
          loan_id,
          tenant_id,
          branch_id,
        ],
      );
    } else {
      // No interest payment - only update principal & balance
      await conn.query(
        `UPDATE loan
         SET last_paid_date = ?, 
             principle_payamount = ?,
             actual_loan_amount = ?
         WHERE loan_id = ? AND tenant_id = ? AND branch_id = ?`,
        [
          formatDateForDB(collection_date),
          updatedPrincipal,
          updatedBalance,
          loan_id,
          tenant_id,
          branch_id,
        ],
      );
    }

    await updateLoanStatusIfFullyPaid(tenant_id, branch_id, loan_id, conn);

    // ---------- DOUBLE-ENTRY VOUCHERS ----------
    //
    // 🔧 FIX #4 — three separate bugs here:
    //
    //   (a) addVoucher was called WITHOUT the transaction connection, so each
    //       voucher committed on its own pooled connection. If the payment
    //       rolled back, the vouchers survived, pointing source_id at a
    //       payment row that no longer existed. We now pass `conn`.
    //
    //   (b) every call passed cr_dr:"cr" — there was no debit side at all, so
    //       the ledger could never balance. A cash payment DEBITS the cash
    //       ledger (money in) and CREDITS the income/receivable ledger. We now
    //       write BOTH legs for every amount, sharing one voucher number.
    //
    //   (c) voucher_number was `voucherType?.voucher_number || 1` — the SAME
    //       number on every entry, with no unique key to catch it. We now
    //       reserve a real number per voucher from the branch sequence.
    //
    // "CASH" here is the balancing account. If payment_mode is not cash the
    // caller's chart of accounts may use a bank ledger; that mapping belongs in
    // configuration, but the important invariant — debits == credits — holds
    // regardless of which asset ledger is used.
    const cashLedger = await ledgerService.getLedgerByTenantAndLedgerName(
      tenant_id,
      "CASH",
    );

    const postVoucher = async (incomeLedgerName, amount) => {
      if (!amount || amount <= 0) return;

      const voucherType =
        await voucherService.getVoucherTypeByTenantAndVoucherType(
          tenant_id,
          "PAYMENT",
        );

      const incomeLedger = await ledgerService.getLedgerByTenantAndLedgerName(
        tenant_id,
        incomeLedgerName,
      );

      // One voucher number shared by both legs of this entry.
      const voucherNumber = await nextVoucherNumber(conn, tenant_id, branch_id);

      const common = {
        tenant_id,
        branch_id,
        voucher_type_code: voucherType?.voucher_type_code,
        voucher_number: voucherNumber,
        voucher_type: voucherType?.voucher_type,
        voucher_date: formatDateForDB(collection_date),
        transaction_type: payment_mode,
        transaction_date: formatDateForDB(collection_date),
        source_type: "payment_id",
        source_id: Number(insertResult.insertId),
        created_by,
      };

      // Debit leg: cash received (asset increases).
      await voucherEntryService.addVoucher(
        {
          ...common,
          particular: cashLedger?.ledger_name || "CASH",
          amount,
          cr_dr: "dr",
          narration: `${incomeLedgerName} received (cash debit)`,
          ledger_code: cashLedger?.ledgercode,
        },
        tenant_id,
        auditContext,
        conn,
      );

      // Credit leg: income / receivable reduced or recognised.
      await voucherEntryService.addVoucher(
        {
          ...common,
          particular: incomeLedger?.ledger_name || incomeLedgerName,
          amount,
          cr_dr: "cr",
          narration: `${incomeLedgerName} credited`,
          ledger_code: incomeLedger?.ledgercode,
        },
        tenant_id,
        auditContext,
        conn,
      );
    };

    // ---------- CREATE VOUCHERS ----------
    await postVoucher("INTEREST", safeInterest);
    await postVoucher("PRINCIPLE", safePrincipal);
    await postVoucher("OTHERS", safeOther);
    await postVoucher("OVERDUE", safeOd);

    await conn.commit();

    return {
      success: true,
      payment_id: Number(insertResult.insertId),
      remaining_balance: updatedBalance,
    };
  } catch (error) {
    await conn.rollback();
    throw new AppError(error.message || "Payment failed", 500);
  } finally {
    conn.release();
  }
};

const getAllPayment = async () => {
  const conn = await pool.getConnection();
  try {
    const results = await conn.query(
      "SELECT * FROM payment ORDER BY payment_id DESC LIMIT 1000", // Limit to prevent large datasets
    );
    conn.release();
    const payment = results.map((result) => ({
      ...result,
      payment_amount: result.payment_amount,
    }));
    return payment;
  } catch (error) {
    conn.release();
    throw new AppError(error.message, 500);
  }
};

const getAllPaymentByTenantId = async (tenant_id) => {
  if (!tenant_id || isNaN(tenant_id)) {
    throw new AppError("Valid tenant_id is required", 400);
  }
  const conn = await pool.getConnection();
  try {
    const results = await conn.query(
      "SELECT * FROM payment WHERE tenant_id = ? ORDER BY payment_id DESC LIMIT 1000",
      [parseInt(tenant_id)],
    );
    conn.release();
    const payment = results.map((result) => ({
      ...result,
      payment_amount: result.payment_amount,
    }));
    return payment;
  } catch (error) {
    conn.release();
    throw new AppError(error.message, 500);
  }
};
const getAllPaymentIdByTenantIdAndBranchId = async (tenant_id, branch_id) => {
  if (!tenant_id || isNaN(tenant_id) || !branch_id || isNaN(branch_id)) {
    throw new AppError("Valid tenant_id and branch_id is required", 400);
  }
  const conn = await pool.getConnection();
  try {
    const results = await conn.query(
      "SELECT payment_id,loan_id FROM payment WHERE tenant_id = ? and branch_id=? ORDER BY payment_id DESC LIMIT 1000",
      [parseInt(tenant_id), parseInt(branch_id)],
    );
    conn.release();
    const payment = results.map((result) => ({
      ...result,
      payment_amount: result.payment_amount,
    }));
    return payment;
  } catch (error) {
    conn.release();
    throw new AppError(error.message, 500);
  }
};

const getAllLoanByTenantIdAndBranchIdAndStatusApproved = async (
  tenant_id,
  branch_id,
) => {
  if (!tenant_id || isNaN(tenant_id) || !branch_id || isNaN(branch_id)) {
    throw new AppError("Valid tenant_id and branch_id are required", 400);
  }

  const conn = await pool.getConnection();
  try {
    const results = await conn.query(
      `SELECT 
          l.loan_id,l.business_loan_id,
          l.branch_id,
          l.customer_id,
          l.loan_amount,
          l.interest_rate,
          l.loan_tenure,
          l.payment_type,
          l.scheme_details,
          l.interest_calculation_period,
          l.next_due_date,
          l.loan_date,
          CASE
  WHEN l.interest_calculation_period = 'D'
    THEN DATE_ADD(l.loan_date, INTERVAL l.loan_tenure DAY)
  WHEN l.interest_calculation_period = 'M'
    THEN DATE_ADD(l.loan_date, INTERVAL l.loan_tenure MONTH)
  WHEN l.interest_calculation_period = 'Y'
    THEN DATE_ADD(l.loan_date, INTERVAL l.loan_tenure YEAR)
END AS tenure_end_date,

          CONCAT(c.first_name, ' ', c.last_name) AS customer_name,
          c.phone_number,
          c.customer_photo,
          c.aadhar_card_number,
          l.loan_status
      FROM loan l
      INNER JOIN customer c ON c.customer_id = l.customer_id
      WHERE l.tenant_id = ? 
        AND l.branch_id = ?
        AND l.loan_status in ('A','O','C')
      LIMIT 1000`,
      [parseInt(tenant_id), parseInt(branch_id)],
    );

    // console.log("result:", results);

    const loans = await Promise.all(
      results.map(async (result) => {
        const P = parseFloat(result.loan_amount);
        const n = parseInt(result.loan_tenure || 12); // months
        const annualRate = parseFloat(result.interest_rate || 0);
        const loanType = result.payment_type;

        // Scheme snapshot stored on the loan at origination. May be absent on
        // very old rows — the engine falls back safely in that case.
        let loanScheme = null;
        if (result.scheme_details) {
          try {
            loanScheme =
              typeof result.scheme_details === "string"
                ? JSON.parse(result.scheme_details)
                : result.scheme_details;
          } catch (e) {
            loanScheme = null;
          }
        }

        // Convert the loan's tenure into months for the engine.
        const periodCode = (result.interest_calculation_period || "M").toUpperCase();
        const tenureMonths =
          periodCode === "D" ? n / 30 : periodCode === "Y" ? n * 12 : n;

        // Whether the borrower has serviced interest on time decides if the
        // scheme's prompt-payment rebate applies.
        const interestPaidOnTime = Boolean(result.interest_paid_on_time);

        const calc = InterestEngine.calculateInterest({
          principal: P,
          scheme: loanScheme,
          months: tenureMonths,
          interestPaidOnTime,
          // If the loan has no scheme snapshot, honour the flat rate on the row
          // so legacy loans keep working.
          flatRate: loanScheme ? null : annualRate,
        });

        let totalInterest = calc.total_interest;
        let totalAmount = calc.total_amount;
        let monthlyPayment = 0;
        let monthlyInterest = 0;

        if (loanType === "E") {
          monthlyPayment = n > 0 ? totalAmount / n : 0;
        } else if (loanType === "BPM") {
          monthlyInterest = totalInterest;
        }

        // Fetch total paid amount (if you have payment table)
        const [paymentData] = await conn.query(
          `SELECT 
              COALESCE(SUM(total), 0) AS total_paid,
              COUNT(*) AS payments_done
           FROM payment 
           WHERE loan_id = ?`,
          [result.loan_id],
        );

        const totalPaid = parseFloat(paymentData.total_paid || 0);
        const paymentsDone = parseInt(paymentData.payments_done || 0);
        const balanceAmount = totalAmount - totalPaid;
        const paymentsRemaining = n - paymentsDone;

        // Convert UTC -> Local date (yyyy-mm-dd)
        const loanDate = new Date(result.loan_date);
        const nextDueDate = new Date(result.next_due_date);
        const tenureEndDate = new Date(result.tenure_end_date);

        const formatDate = (d) =>
          d.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }); // yyyy-mm-dd

        return {
          ...result,
          loan_date: formatDate(loanDate),
          next_due_date: formatDate(nextDueDate),
          tenure_end_date: formatDate(tenureEndDate),
          total_interest: parseFloat(totalInterest.toFixed(2)),
          total_amount: parseFloat(totalAmount.toFixed(2)),
          monthly_payment: parseFloat(monthlyPayment.toFixed(2)),
          monthly_interest: parseFloat(monthlyInterest.toFixed(2)),
          total_paid: parseFloat(totalPaid.toFixed(2)),
          balance_amount: parseFloat(balanceAmount.toFixed(2)),
          payments_done: paymentsDone,
          payments_remaining: paymentsRemaining,
          // gold_items: await loanGoldservice.getGoldByLoan(result.loan_id),
        };
      }),
    );

    return loans;
  } catch (error) {
    console.error(
      "Error in getAllLoanByTenantIdAndBranchIdAndStatusApproved:",
      error,
    );
    throw new AppError(error.message, 500);
  } finally {
    conn.release();
  }
};

const getAllLoanByTenantIdAndStatusApproved = async (tenant_id) => {
  if (!tenant_id || isNaN(tenant_id)) {
    throw new AppError("Valid tenant_id is required", 400);
  }

  const conn = await pool.getConnection();
  try {
    // ✅ Read timezone from .env (fallback to Asia/Kolkata)
    const TIMEZONE = process.env.TIMEZONE || "Asia/Kolkata";

    // ✅ Helper: Format Date as YYYY-MM-DD in target timezone
    const formatYMD = (date) => {
      if (!date) return null;
      const d = date instanceof Date ? date : new Date(date);
      if (isNaN(d.getTime())) return null;
      return d.toLocaleDateString("en-CA", { timeZone: TIMEZONE });
    };

    // ✅ Helper: Parse "YYYY-MM-DD" as a date in the target timezone (midnight)
    const parseAsTimezoneDate = (dateStr) => {
      if (
        !dateStr ||
        typeof dateStr !== "string" ||
        !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)
      )
        return null;
      const [y, m, d] = dateStr.split("-").map(Number);
      const utcMidnight = Date.UTC(y, m - 1, d);
      const localStr = new Date(utcMidnight).toLocaleString("en-US", {
        timeZone: TIMEZONE,
      });
      return new Date(localStr + " GMT");
    };

    // ✅ Helper: Get today in target timezone (as Date object)
    const getTodayInTimezone = () => {
      const now = new Date();
      const localStr = now.toLocaleString("en-US", { timeZone: TIMEZONE });
      return new Date(localStr + " GMT");
    };

    // ✅ Helper: Compute elapsed days in timezone
    const getElapsedDays = (startDateStr) => {
      const start = parseAsTimezoneDate(startDateStr);
      const today = getTodayInTimezone();
      if (!start) return 0;
      const diff = today - start;
      return Math.max(0, Math.floor(diff / (1000 * 60 * 60 * 24)));
    };

    const results = await conn.query(
      `SELECT 
          l.loan_id,l.business_loan_id,
          l.branch_id,
          l.customer_id,
          l.loan_amount,
          l.actual_loan_amount,
          l.principle_payamount,
          l.interest_rate,
          l.loan_tenure,
          l.payment_type,
          l.scheme_details,
          l.interest_calculation_period,
          DATE_FORMAT(l.loan_date, '%Y-%m-%d') AS loan_date,
          CONCAT(c.first_name, ' ', c.last_name) AS customer_name,
          c.phone_number,
          c.aadhar_card_number,
          c.customer_photo,
          l.loan_status
      FROM loan l
      INNER JOIN customer c ON c.customer_id = l.customer_id
      WHERE l.tenant_id = ? 
        AND l.loan_status in ('A','O')
      LIMIT 1000`,
      [parseInt(tenant_id)],
    );

    const loans = await Promise.all(
      results.map(async (result) => {
        const P = Number(result.actual_loan_amount || result.loan_amount || 0);
        const n = Number(result.loan_tenure || 0);
        const r = Number(result.interest_rate || 0);
        const loanType = result.payment_type || "BPM";

        // Normalize period
        let period = (
          result.interest_calculation_period || "month"
        ).toLowerCase();
        if (period === "d") period = "day";
        if (period === "m") period = "month";
        if (period === "y") period = "year";

        // Full tenure in days
        let fullTenureInDays = 0;
        switch (period) {
          case "day":
            fullTenureInDays = n;
            break;
          case "month":
            fullTenureInDays = Math.round(n * 30);
            break;
          case "year":
            fullTenureInDays = Math.round(n * 365);
            break;
          default:
            fullTenureInDays = Math.round(n * 30);
        }

        const loanDateStr = result.loan_date; // "YYYY-MM-DD"
        const todayStr = formatYMD(getTodayInTimezone());
        const elapsedDays = getElapsedDays(loanDateStr);
        const cappedElapsedDays = Math.min(elapsedDays, fullTenureInDays);

        // Compute full end date based on period
        const loanDateUTC = new Date(loanDateStr + "T00:00:00Z");
        const fullEndDate = new Date(loanDateUTC);
        if (period === "day") fullEndDate.setDate(fullEndDate.getDate() + n);
        if (period === "month")
          fullEndDate.setMonth(fullEndDate.getMonth() + n);
        if (period === "year")
          fullEndDate.setFullYear(fullEndDate.getFullYear() + n);

        // 🔹 Interest math — routed through the central engine so slabs,
        // compounding and prompt-payment rebate are applied consistently.
        let viewScheme = null;
        if (result.scheme_details) {
          try {
            viewScheme =
              typeof result.scheme_details === "string"
                ? JSON.parse(result.scheme_details)
                : result.scheme_details;
          } catch (e) {
            viewScheme = null;
          }
        }
        const paidOnTime = Boolean(result.interest_paid_on_time);
        const engineArgs = {
          principal: P,
          scheme: viewScheme,
          interestPaidOnTime: paidOnTime,
          flatRate: viewScheme ? null : r,
        };

        // TODAY-BASED
        const tillToday = InterestEngine.calculateInterestByDays({
          ...engineArgs,
          days: cappedElapsedDays,
        });
        const interestTillToday = tillToday.total_interest;
        const totalAmountToday = tillToday.total_amount;

        // FULL TENURE
        const fullTerm = InterestEngine.calculateInterestByDays({
          ...engineArgs,
          days: fullTenureInDays,
        });
        const totalInterest = fullTerm.total_interest;
        const totalAmount = fullTerm.total_amount;

        // Kept for per-day/per-month display figures
        const annualRate = r / 100;
        const dailyRate = annualRate / 365;

        // Payment months
        const monthsForPayment =
          period === "month"
            ? n
            : period === "year"
              ? n * 12
              : Math.ceil(n / 30);

        let monthlyPayment = 0;
        if (loanType === "E" && monthsForPayment > 0) {
          monthlyPayment = +(totalAmount / monthsForPayment).toFixed(2);
        }

        const perDayInterest = +(P * dailyRate).toFixed(4);
        const perMonthInterest = +(perDayInterest * 30).toFixed(2);
        const perYearInterest = +(P * annualRate).toFixed(2);

        // 💰 Payment aggregation
        const [paymentData] = await conn.query(
          `SELECT 
              COALESCE(SUM(total), 0) AS total_paid,
              COUNT(*) AS payments_done
           FROM payment 
           WHERE loan_id = ?`,
          [result.loan_id],
        );

        const totalPaid = parseFloat(paymentData?.total_paid || 0);
        const paymentsDone = parseInt(paymentData?.payments_done || 0);
        const balanceAmount = Math.max(
          0,
          +(totalAmount - totalPaid).toFixed(2),
        );
        const paymentsRemaining = Math.max(0, monthsForPayment - paymentsDone);

        return {
          ...result,

          // ✅ Formatted dates (timezone-aware)
          loan_date: formatYMD(loanDateUTC),
          tenure_end_date: formatYMD(fullEndDate),
          current_date: todayStr,

          // 🔸 NEW: Interest till today
          elapsed_days: cappedElapsedDays,
          interest_till_today: interestTillToday,
          total_amount_due_today: totalAmountToday,

          // 🔸 Existing fields (updated)
          interest_period: period,
          time_in_years: Number(fullTimeInYears.toFixed(6)),
          emi_months: monthsForPayment,

          total_interest: totalInterest,
          total_amount: totalAmount,
          monthly_payment: monthlyPayment,
          monthly_interest:
            loanType === "E"
              ? +(totalInterest / monthsForPayment).toFixed(2)
              : 0,

          total_paid: Number(totalPaid.toFixed(2)),
          balance_amount: balanceAmount,
          payments_done: paymentsDone,
          payments_remaining: paymentsRemaining,

          per_day_interest: perDayInterest,
          per_month_interest: perMonthInterest,
          per_year_interest: perYearInterest,
        };
      }),
    );

    return loans;
  } catch (error) {
    console.error("Error in getAllLoanByTenantIdAndStatusApproved:", error);
    throw new AppError(error.message, 500);
  } finally {
    conn.release();
  }
};

// const getAllLoanByTenantIdAndStatusApproved = async (tenant_id, branch_id) => {
//   if (!tenant_id || isNaN(tenant_id)) {
//     throw new AppError("Valid tenant_id is required", 400);
//   }

//   const conn = await pool.getConnection();
//   try {
//     const results = await conn.query(
//       `
//       SELECT
//         l.loan_id,l.business_loan_id,
//         l.branch_id,
//         DATE_FORMAT(l.loan_date, '%Y-%m-%d') AS loan_date,
//         DATE_FORMAT(DATE_ADD(l.loan_date, INTERVAL l.loan_tenure MONTH), '%Y-%m-%d') AS tenure_end_date,
//         CONCAT(c.first_name, ' ', c.last_name) AS customer_name,
//         c.phone_number,
//         c.aadhar_card_number,
//         l.loan_amount,
//         l.interest_rate,
//         l.loan_tenure,
//         ROUND((l.loan_amount * l.interest_rate * (l.loan_tenure/12) / 100), 2) AS interest_amount,
//         ROUND((l.loan_amount + (l.loan_amount * l.interest_rate * (l.loan_tenure/12) / 100)), 2) AS total_payable_amount
//       FROM loan l
//       LEFT JOIN customer c ON l.customer_id = c.customer_id
//       WHERE l.tenant_id = ?
//         AND l.loan_status = 'A'
//       LIMIT 1000`,
//       [parseInt(tenant_id)]
//     );
//     conn.release();
//     return results;
//   } catch (error) {
//     conn.release();
//     throw new AppError(error.message, 500);
//   }
// };

// const getAllLoanByTenantIdAndStatusApproved = async (tenant_id, branch_id) => {
//   if (!tenant_id || isNaN(tenant_id) || !branch_id || isNaN(branch_id)) {
//     throw new AppError("Valid tenant_id and branch_id are required", 400);
//   }

//   const conn = await pool.getConnection();
//   try {
//     const results = await conn.query(
//       `
//       SELECT
//         l.loan_id,l.business_loan_id,
//         l.branch_id,
//         DATE_FORMAT(l.loan_date, '%Y-%m-%d') AS loan_date,
//         DATE_FORMAT(DATE_ADD(l.loan_date, INTERVAL l.loan_tenure MONTH), '%Y-%m-%d') AS tenure_end_date,
//         CONCAT(c.first_name, ' ', c.last_name) AS customer_name,
//         c.phone_number,
//         c.aadhar_card_number,
//         l.loan_amount,
//         l.interest_rate,
//         l.loan_tenure,
//         ROUND((l.loan_amount * l.interest_rate * (l.loan_tenure/12) / 100), 2) AS interest_amount,
//         ROUND((l.loan_amount + (l.loan_amount * l.interest_rate * (l.loan_tenure/12) / 100)), 2) AS total_payable_amount
//       FROM loan l
//       LEFT JOIN customer c ON l.customer_id = c.customer_id
//       WHERE l.tenant_id = ?
//         AND l.branch_id = ?
//         AND l.loan_status = 'A'
//       LIMIT 1000`,
//       [parseInt(tenant_id), parseInt(branch_id)]
//     );
//     conn.release();
//     return results;
//   } catch (error) {
//     conn.release();
//     throw new AppError(error.message, 500);
//   }
// };

const getAllPaymentByUserId = async (user_id) => {
  if (!user_id || isNaN(user_id)) {
    throw new AppError("Valid user_id is required", 400);
  }
  const conn = await pool.getConnection();
  try {
    const results = await conn.query(
      "SELECT * FROM payment WHERE user_id = ? ORDER BY payment_id DESC LIMIT 1000",
      [parseInt(user_id)],
    );
    conn.release();
    const payment = results.map((result) => ({
      ...result,
      payment_amount: result.payment_amount,
    }));
    return payment;
  } catch (error) {
    conn.release();
    throw new AppError(error.message, 500);
  }
};

const getAllPaymentByLoanId = async (loan_id) => {
  if (!loan_id || isNaN(loan_id)) {
    throw new AppError("Valid loan_id is required", 400);
  }
  const conn = await pool.getConnection();
  try {
    const results = await conn.query(
      "SELECT * FROM payment WHERE loan_id = ? ORDER BY payment_id DESC LIMIT 1000",
      [parseInt(loan_id)],
    );
    conn.release();
    const payment = results.map((result) => ({
      ...result,
      payment_amount: result.payment_amount,
    }));
    return payment;
  } catch (error) {
    conn.release();
    throw new AppError(error.message, 500);
  }
};

const getPayment = async (payment_id) => {
  if (!payment_id || isNaN(payment_id)) {
    throw new AppError("Valid payment_id is required", 400);
  }
  const conn = await pool.getConnection();
  try {
    const results = await conn.query(
      "SELECT * FROM payment WHERE payment_id = ?",
      [parseInt(payment_id)],
    );
    // console.log("results:", results, payment_id);
    conn.release();
    if (results.length === 0)
      throw new AppError("PaymentId Doesnot Exists", 404);
    const payment = results.map((result) => ({
      ...result,
      payment_amount: result.payment_amount,
    }));
    return payment;
  } catch (error) {
    conn.release();
    throw new AppError(error.message, 500);
  }
};

const getPaymentHistoryByTenantIdAndBranchIdAndLoanId = async (
  tenant_id,
  branch_id,
  loan_id,
) => {
  if (
    !tenant_id ||
    isNaN(tenant_id) ||
    !branch_id ||
    isNaN(branch_id) ||
    !loan_id ||
    isNaN(loan_id)
  ) {
    throw new AppError(
      "Valid tenant_id, branch_id, and loan_id are required",
      400,
    );
  }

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
      `SELECT * FROM payment 
       WHERE tenant_id = ? AND branch_id = ? AND loan_id = ? 
       ORDER BY payment_id DESC 
       LIMIT 1000`,
      [parseInt(tenant_id), parseInt(branch_id), parseInt(loan_id)],
    );

    return results.map((row) => ({
      ...row,
      receipt_date: row.receipt_date ? formatYMD(row.receipt_date) : null,
      created_at: row.created_at ? formatYMD(row.created_at) : null,
    }));
  } catch (error) {
    console.error(
      "Error in getPaymentHistoryByTenantIdAndBranchIdAndLoanId:",
      error,
    );
    throw new AppError(error.message, 500);
  } finally {
    if (conn) conn.release();
  }
};

const getRenewalPaymentHistoryByTenantIdAndBranchIdAndLoanId = async (
  tenant_id,
  branch_id,
  loan_id,
) => {
  if (
    !tenant_id ||
    isNaN(tenant_id) ||
    !branch_id ||
    isNaN(branch_id) ||
    !loan_id ||
    isNaN(loan_id)
  ) {
    throw new AppError(
      "Valid tenant_id, branch_id, and loan_id are required",
      400,
    );
  }

  const conn = await pool.getConnection();
  try {
    const results = await conn.query(
      `SELECT 
          payment_id,
          tenant_id,
          branch_id,
          loan_id,
          customer_id,
          payment_type,
          total,
          monthly_due,
          od_amount,
          payment_status,
          DATE_FORMAT(receipt_date, '%Y-%m-%d') AS receipt_date,
          DATE_FORMAT(created_at, '%Y-%m-%d') AS created_at,
          remarks
       FROM payment
       WHERE tenant_id = ? 
         AND branch_id = ?
         AND loan_id = ?
       ORDER BY receipt_date DESC
       LIMIT 1000`,
      [Number(tenant_id), Number(branch_id), Number(loan_id)],
    );

    // Ensure valid date formatting + avoid returning null/invalid values
    const safeDate = (d) => {
      if (!d) return null;
      const dt = new Date(d);
      return isNaN(dt.getTime()) ? null : dt.toISOString().slice(0, 10);
    };

    const formatted = results.map((x) => ({
      ...x,
      receipt_date: safeDate(x.receipt_date),
      created_at: safeDate(x.created_at),
    }));

    return formatted;
  } catch (error) {
    throw new AppError(error.message, 500);
  } finally {
    conn.release();
  }
};

const getPaymentByTenantIdAndBranchIdAndLoanId = async (
  tenant_id,
  branch_id,
  loan_id,
  timezone = "Asia/Kolkata",
) => {
  if (
    !tenant_id ||
    !branch_id ||
    !loan_id ||
    isNaN(tenant_id) ||
    isNaN(branch_id) ||
    isNaN(loan_id)
  ) {
    throw new AppError(
      "Valid tenant_id, branch_id and loan_id are required",
      400,
    );
  }

  const conn = await pool.getConnection();

  try {
    const TIMEZONE = timezone;

    const formatYMD = (date) =>
      date
        ? new Date(date).toLocaleDateString("en-CA", {
            timeZone: TIMEZONE,
          })
        : null;

    const getTodayInTimezone = () => {
      const now = new Date();
      const local = now.toLocaleString("en-US", { timeZone: TIMEZONE });
      return new Date(local + " GMT");
    };

    const getElapsedDays = (startDate) => {
      if (!startDate) return 0;
      const start = new Date(startDate);
      const today = getTodayInTimezone();
      return Math.max(0, Math.floor((today - start) / (1000 * 60 * 60 * 24)));
    };

    const rows = await conn.query(
      `SELECT 
          l.loan_id,l.business_loan_id,
          l.tenant_id,
          l.branch_id,
          l.customer_id,
          l.payment_type,
          l.interest_calculation_period,
          l.loan_amount,
          l.actual_loan_amount,
          l.interest_rate,
          l.loan_tenure,
          DATE_FORMAT(l.loan_date, '%Y-%m-%d') AS loan_date,
          DATE_FORMAT(l.next_due_date, '%Y-%m-%d') AS next_due_date,
          DATE_FORMAT(l.last_paid_date, '%Y-%m-%d') AS last_paid_date,
          CONCAT(c.first_name, ' ', c.last_name) AS customer_name,
          c.customer_photo,
          c.phone_number,
          p.payment_id,
          p.total,
          p.dues,
          p.due_amount,
          p.principle_payamount,
          p.payment_mode,
          DATE_FORMAT(p.receipt_date, '%Y-%m-%d') AS receipt_date
       FROM loan l
       INNER JOIN customer c ON c.customer_id = l.customer_id
       LEFT JOIN payment p
         ON p.loan_id = l.loan_id
        AND p.tenant_id = l.tenant_id
        AND p.branch_id = l.branch_id
       WHERE l.tenant_id = ?
         AND l.branch_id = ?
         AND l.loan_id = ?
       ORDER BY p.payment_id DESC`,
      [tenant_id, branch_id, loan_id],
    );

    if (rows.length === 0) {
      throw new AppError("Loan not found", 404);
    }

    /* ---------- TOTAL PAID ---------- */
    const totalPaid = rows.reduce(
      (sum, r) =>
        sum + Number(r.total || 0) + Number(r.principle_payamount || 0),
      0,
    );

    // console.log("rows:", rows);

    return rows.map((row) => {
      const P = Number(row.actual_loan_amount || row.loan_amount || 0);
      const n = Number(row.loan_tenure || 0);
      const r = Number(row.interest_rate || 0);
      const type = row.payment_type || "BPM";

      /* ---------- PERIOD ---------- */
      let period = (row.interest_calculation_period || "m").toLowerCase();
      if (period === "d") period = "day";
      if (period === "m") period = "month";
      if (period === "y") period = "year";

      let tenureDays = 0;
      if (period === "day") tenureDays = n;
      if (period === "month") tenureDays = n * 30;
      if (period === "year") tenureDays = n * 365;

      /* ---------- DATES ---------- */
      const endDate = new Date(row.loan_date);
      if (period === "day") endDate.setDate(endDate.getDate() + n);
      if (period === "month") endDate.setMonth(endDate.getMonth() + n);
      if (period === "year") endDate.setFullYear(endDate.getFullYear() + n);

      const calculationStartDate =
        row.last_paid_date && row.last_paid_date !== "0000-00-00"
          ? row.last_paid_date
          : row.loan_date;

      const elapsedDays = Math.max(
        0,
        Math.min(getElapsedDays(calculationStartDate), tenureDays),
      );

      /* ---------- INTEREST ---------- */
      const annualRate = r / 100;
      const dailyRate = annualRate / 365;

      const calculatedInterest = P * dailyRate * elapsedDays;

      const interestTillToday = +Math.max(0, calculatedInterest).toFixed(2);

      const totalAmountToday = +(P + interestTillToday).toFixed(2);

      const fullYears = tenureDays / 365;
      const totalInterest = +(P * annualRate * fullYears).toFixed(2);
      const totalAmount = +(P + totalInterest).toFixed(2);

      /* ---------- PAYMENT (SWITCH BASED) ---------- */
      const months =
        period === "month" ? n : period === "year" ? n * 12 : Math.ceil(n / 30);

      const { monthlyPayment, monthlyInterest, bulletAmount } =
        calculatePaymentByType({
          paymentType: type,
          totalAmount,
          totalInterest,
          months,
        });

      return {
        ...row,

        current_date: formatYMD(getTodayInTimezone()),
        tenure_end_date: formatYMD(endDate),
        total: Number(row.total),

        elapsed_days: elapsedDays,
        interest_till_today: interestTillToday,
        total_amount_due_today: totalAmountToday,

        total_interest: totalInterest,
        total_amount: totalAmount,

        monthly_payment: monthlyPayment,
        monthly_interest: monthlyInterest,
        bullet_amount: bulletAmount,

        amount_paid: totalPaid,
        balance: +(totalAmount - totalPaid).toFixed(2),
      };
    });
  } catch (error) {
    console.error("Error in getPaymentByTenantIdAndBranchIdAndLoanId:", error);
    throw new AppError(error.message, 500);
  } finally {
    conn.release();
  }
};

const getRenewalPaymentByTenantIdAndBranchIdAndLoanId = async (
  tenant_id,
  branch_id,
  loan_id,
) => {
  if (
    !tenant_id ||
    isNaN(tenant_id) ||
    !branch_id ||
    isNaN(branch_id) ||
    !loan_id ||
    isNaN(loan_id)
  ) {
    throw new AppError(
      "Valid tenant_id, branch_id, and loan_id are required",
      400,
    );
  }

  const conn = await pool.getConnection();
  try {
    const results = await conn.query(
      `SELECT 
        l.loan_id,l.business_loan_id,
        l.payment_type,
        DATE_FORMAT(l.loan_date, '%Y-%m-%d') AS loan_date,
        DATE_FORMAT(DATE_ADD(l.loan_date, INTERVAL l.loan_tenure MONTH), '%Y-%m-%d') AS tenure_end_date,
        CONCAT(c.first_name, ' ', c.last_name) AS customer_name,
        c.phone_number,
        c.aadhar_card_number,
        l.loan_amount,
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

        -- Total Amount Payable
        CASE 
            WHEN l.payment_type = 'E' THEN 
                ROUND(
                    ( (l.loan_amount * (l.interest_rate / 1200) * POWER(1 + (l.interest_rate / 1200), l.loan_tenure)) / 
                    (POWER(1 + (l.interest_rate / 1200), l.loan_tenure) - 1) ) * l.loan_tenure, 2
                )
            ELSE  
                ROUND(
                    l.loan_amount + (l.loan_amount * l.interest_rate * l.loan_tenure) / (12 * 100), 2
                ) 
        END AS total_amount,

        -- Amount Paid (Sum of 'total' where status is 'P' after the latest renewal date)
        COALESCE(SUM(CASE 
            WHEN p.payment_status = 'P' 
            AND p.receipt_date >= (SELECT MAX(r.renewal_date) FROM renewal r WHERE r.old_loan_id = l.loan_id) 
            THEN p.total 
            ELSE 0 
        END), 0) AS amount_paid,

        -- Last Payment Date after the renewal date
        DATE_FORMAT(MAX(CASE 
            WHEN p.payment_status = 'P' 
            AND p.receipt_date >= (SELECT MAX(r.renewal_date) FROM renewal r WHERE r.old_loan_id = l.loan_id) 
            THEN p.receipt_date 
            ELSE NULL 
        END), '%Y-%m-%d') AS last_payment_date,

        -- Next Due Amount (Upcoming Monthly Due)
        COALESCE(p.monthly_due, 0) AS due_amount,

        -- Overdue Amount (Sum of od_amount)
        COALESCE(SUM(CASE WHEN p.payment_status = 'O' THEN p.od_amount ELSE 0 END), 0) AS overdue_amount

      FROM 
          customer c
      LEFT JOIN 
          loan l ON l.customer_id = c.customer_id
      LEFT JOIN 
          payment p ON p.loan_id = l.loan_id AND p.tenant_id = l.tenant_id AND p.branch_id = l.branch_id

      WHERE 
          l.tenant_id = ?  
          AND l.branch_id = ?  
          AND l.loan_id = ?  

      GROUP BY 
          l.loan_id,l.business_loan_id, c.first_name, c.last_name, c.phone_number, c.aadhar_card_number, 
          l.loan_amount, l.interest_rate, l.loan_tenure, p.monthly_due
      LIMIT 100`,
      [parseInt(tenant_id), parseInt(branch_id), parseInt(loan_id)],
    );

    if (results.length == 0) throw new AppError("Query error", 404);
    const payment = results.map((result) => ({
      ...result,
      payment_amount: result.payment_amount,
    }));
    return payment;
  } catch (error) {
    conn.release();
    throw new AppError(error.message, 500);
  }
};

const getReceiptDateByLoanId = async (tenantId, branchId, loanId) => {
  if (
    !tenantId ||
    isNaN(tenantId) ||
    !branchId ||
    isNaN(branchId) ||
    !loanId ||
    isNaN(loanId)
  ) {
    throw new AppError(
      "Valid tenantId, branchId, and loanId are required",
      400,
    );
  }

  const conn = await pool.getConnection();
  try {
    const results = await conn.query(
      `SELECT p.*, 
        DATE_FORMAT(p.receipt_date, '%Y-%m-%d') AS last_paid_date, 
        DATE_ADD(l.loan_date, INTERVAL 1 MONTH) AS new_collection_date,
        l.business_loan_id
      FROM loan l 
      JOIN payment p ON p.loan_id = l.loan_id
      WHERE l.tenant_id = ? AND l.branch_id = ? AND l.loan_id = ?
      ORDER BY p.created_at DESC, p.receipt_date DESC 
      LIMIT 1;`,
      [parseInt(tenantId), parseInt(branchId), parseInt(loanId)],
    );

    return results[0]; // Returning only the first row
  } catch (err) {
    console.error("Error fetching receipt date:", err.message);
    throw new AppError(err.message, 500);
  } finally {
    if (conn) conn.release();
  }
};

const getRenewalReceiptDateByLoanId = async (tenantId, branchId, loanId) => {
  if (
    !tenantId ||
    isNaN(tenantId) ||
    !branchId ||
    isNaN(branchId) ||
    !loanId ||
    isNaN(loanId)
  ) {
    throw new AppError(
      "Valid tenantId, branchId, and loanId are required",
      400,
    );
  }

  const conn = await pool.getConnection();
  try {
    const results = await conn.query(
      `SELECT p.*, 
        DATE_FORMAT(p.receipt_date, '%Y-%m-%d') AS last_paid_date, 
        DATE_ADD(l.loan_date, INTERVAL 1 MONTH) AS new_collection_date
      FROM renewal r 
      JOIN payment p ON p.loan_id = r.old_loan_id
      WHERE r.tenant_id = ? AND r.branch_id = ? AND r.old_loan_id = ?
      ORDER BY p.created_at DESC, p.receipt_date DESC 
      LIMIT 1;`,
      [parseInt(tenantId), parseInt(branchId), parseInt(loanId)],
    );

    return results[0]; // Returning only the first row
  } catch (err) {
    conn.release();
    console.error("Error fetching receipt date:", err.message);
    throw new AppError(err.message, 500);
  }
};

const updatePayment = async (payment_id, details, total, auditContext = {}) => {
  // ──────────────────────────────────────────────────────────────────────
  // 📋 EXTRACT AUDIT CONTEXT
  // ─────────────────────────────────────────────────────────────────────


  // 🔍 VALIDATION
  if (!payment_id || isNaN(payment_id)) {
    throw new AppError("Valid payment_id is required", 400);
  }

  const {
    tenant_id,
    branch_id,
    user_id,
    loan_id,
    receipt_number,
    receipt_date,
    collection_date,
    principle_payamount = 0,
    due_amount = 0,
    od_amount = 0,
    other_amount = 0,
    payment_mode = "CASH",
    payment_status = "P",
  } = details;

  const conn = await pool.getConnection();

  try {
    await conn.beginTransaction();

    // ──────────────────────────────────────────────────────────────────────
    // 1️⃣ CHECK DUPLICATE RECEIPT
    // ──────────────────────────────────────────────────────────────────────
    const duplicate = await conn.query(
      `SELECT receipt_number FROM payment
       WHERE tenant_id=? AND branch_id=? AND receipt_number=? AND payment_id<>?`,
      [tenant_id, branch_id, receipt_number, payment_id],
    );

    if (duplicate.length > 0) {
      throw new AppError("Receipt Number Already Exists", 400);
    }

    // ──────────────────────────────────────────────────────────────────────
    // 2️⃣ FETCH LOAN & PAYMENT
    // ──────────────────────────────────────────────────────────────────────
    const loans = await getLoanByTenantIdAndBranchId(
      tenant_id,
      branch_id,
      loan_id,
    );
    const loan = loans[0];
    const payments = await getPayment(payment_id);
    const payment = payments[0];

    if (!loan) throw new AppError("Loan not found", 404);
    if (!payment) throw new AppError("Payment not found", 404);

    // ──────────────────────────────────────────────────────────────────────
    // 3️⃣ RECALCULATE PRINCIPAL
    // ──────────────────────────────────────────────────────────────────────
    const originalLoanAmount = Number(loan.loan_amount || 0);
    const currentCumulativePaid = Number(loan.principle_payamount || 0);
    const oldPaymentPrincipal = Number(payment.principle_payamount || 0);
    const newPaymentPrincipal = Number(principle_payamount || 0);

    const newCumulativePaid =
      currentCumulativePaid - oldPaymentPrincipal + newPaymentPrincipal;
    const newRemainingBalance = originalLoanAmount - newCumulativePaid;

    // ✅ Validation
    if (newCumulativePaid < 0) {
      throw new AppError("Cumulative principal cannot be negative", 400);
    }

    if (newRemainingBalance < 0) {
      const maxAllowed =
        originalLoanAmount - (currentCumulativePaid - oldPaymentPrincipal);
      throw new AppError(
        `Principal exceeds loan amount. Max allowed: ₹${maxAllowed}`,
        400,
      );
    }
    await setAuditContext(conn, auditContext, "Updated", "EXISTS");
    const username=auditContext.username
    // ──────────────────────────────────────────────────────────────────────
    // 4️⃣ UPDATE PAYMENT
    // ──────────────────────────────────────────────────────────────────────
    await conn.query(
      `UPDATE payment SET
         tenant_id=?, branch_id=?, user_id=?, loan_id=?,
         dues=?, monthly_due=?, due_amount=?, od_amount=?, other_amount=?,
         total=?, principle_payamount=?,
         receipt_date=?, collection_date=?,
         payment_status=?, payment_mode=?, receipt_number=?,
         updated_by=?, updated_at=NOW()
       WHERE payment_id=?`,
      [
        tenant_id,
        branch_id,
        user_id,
        loan_id,
        details.dues || 0,
        details.monthly_due || 0,
        due_amount,
        od_amount,
        other_amount,
        total,
        newPaymentPrincipal,
        formatDateForDB(receipt_date),
        formatDateForDB(collection_date),
        payment_status,
        payment_mode,
        receipt_number,
        username,
        payment_id,
      ],
    );
    // ⚡ TRIGGER fires - reads @audit_ip, @audit_session_id, @audit_remarks

    // ──────────────────────────────────────────────────────────────────────
    // 5️⃣ UPDATE LOAN
    // ──────────────────────────────────────────────────────────────────────
    await conn.query(
      `UPDATE loan SET
         last_paid_date=?,
         principle_payamount=?,
         actual_loan_amount=?,
         updated_by=?,
         updated_at=NOW()
       WHERE loan_id=? AND tenant_id=? AND branch_id=?`,
      [
        formatDateForDB(collection_date),
        newCumulativePaid,
        newRemainingBalance,
        username,
        loan_id,
        tenant_id,
        branch_id,
      ],
    );
    // ⚡ TRIGGER fires - reads @audit_ip, @audit_session_id, @audit_remarks

    // ──────────────────────────────────────────────────────────────────────
    // 6️⃣ CHECK LOAN STATUS
    // ──────────────────────────────────────────────────────────────────────
    await updateLoanStatusIfFullyPaid(tenant_id, branch_id, loan_id, conn);

    // ──────────────────────────────────────────────────────────────────────
    // 7️⃣ VOUCHER HANDLING
    // ──────────────────────────────────────────────────────────────────────
    await voucherEntryService.deleteVoucherBySourceTypeAndSourceId(
      "payment_id",
      payment_id,
      tenant_id,
      branch_id,
      auditContext,
    );

    const createVoucher = async (ledgerName, amount) => {
      if (!amount || amount <= 0) return;
      const voucherType =
        await voucherService.getVoucherTypeByTenantAndVoucherType(
          tenant_id,
          "PAYMENT",
        );
      const ledger = await ledgerService.getLedgerByTenantAndLedgerName(
        tenant_id,
        ledgerName,
      );
      await voucherEntryService.addVoucher(
        {
          tenant_id,
          branch_id,
          voucher_type_code: voucherType?.voucher_type_code,
          voucher_number: voucherType?.voucher_number || 1,
          voucher_type: "RECEIPT",
          voucher_date: formatDateForDB(collection_date),
          particular: "PAYMENT",
          amount,
          cr_dr: "cr",
          transaction_type: payment_mode,
          transaction_date: formatDateForDB(collection_date),
          source_type: "payment_id",
          source_id: payment_id,
          narration: `${ledgerName} credited`,
          ledger_code: ledger?.ledgercode,
          created_by: username,
        },
        tenant_id,
        auditContext
      );
    };

    await createVoucher("INTEREST", Number(due_amount));
    await createVoucher("PRINCIPLE", Number(newPaymentPrincipal));
    await createVoucher("OTHERS", Number(other_amount));
    await createVoucher("OVERDUE", Number(od_amount));

    // ✅ COMMIT
    await conn.commit();

    return {
      success: true,
      message: "Payment updated successfully",
      data: {
        newCumulativePaid,
        newRemainingBalance,
        newPaymentPrincipal,
      },
      // audit: {
      //   session_id: sessionId,
      //   ip_address: ipAddress,
      //   updated_by: username,
      // },
    };
  } catch (error) {
    await conn.rollback();
    console.error(`[PaymentService] Error:`, error.message);
    throw new AppError(error.message || "Failed to update payment", 500);
  } finally {
    conn.release();
  }
};

// ──────────────────────────────────────────────────────────────────────
// DELETE PAYMENT SERVICE
// ──────────────────────────────────────────────────────────────────────
const deletePayment = async (id, auditContext = {}) => {
  if (!id || isNaN(id)) {
    throw new AppError("Valid payment_id is required", 400);
  }

  const username=auditContext.username

  const conn = await pool.getConnection();

  try {
    await conn.beginTransaction();

    // Fetch payment
    const payment = await getPayment(id, conn);
    if (!payment || payment.length === 0) {
      throw new AppError("Payment not found", 404);
    }

    const {
      tenant_id,
      branch_id,
      loan_id,
      principle_payamount,
      collection_date,
      dues,
    } = payment[0];

    // Fetch loan
    const loandata = await getLoanByTenantIdAndBranchId(
      tenant_id,
      branch_id,
      loan_id,
      conn,
    );
    const loan = loandata[0];
    if (!loan) throw new AppError("Loan not found", 404);

    // Recalculate
    const originalLoanAmount = Number(loan.loan_amount || 0);
    const currentTotalPaid = Number(loan.principle_payamount || 0);
    const paymentPrincipal = Number(principle_payamount || 0);
    const newTotalPaid = Math.max(0, currentTotalPaid - paymentPrincipal);
    const newOutstandingBalance = originalLoanAmount - newTotalPaid;

    // Calculate next due date
    const tenureDays = Number(loan.loan_tenure || 30);
    const remainingPayments = await conn.query(
      `SELECT MAX(collection_date) AS last_payment_date
       FROM payment WHERE loan_id = ? AND tenant_id = ? AND branch_id = ? AND payment_id <> ?`,
      [loan_id, tenant_id, branch_id, id],
    );
    const lastPaymentDate = remainingPayments?.[0]?.last_payment_date;
    let newNextDueDate;
    if (lastPaymentDate) {
      newNextDueDate = new Date(lastPaymentDate);
      newNextDueDate.setDate(newNextDueDate.getDate() + tenureDays);
    } else {
      newNextDueDate = new Date(loan.loan_date);
      newNextDueDate.setDate(newNextDueDate.getDate() + tenureDays);
    }
    const formattedNextDue = newNextDueDate.toISOString().split("T")[0];

    // Get previous payment date
    const prevPaidRows = await conn.query(
      `SELECT MAX(collection_date) AS last_paid_date
       FROM payment WHERE loan_id = ? AND tenant_id = ? AND branch_id = ? 
       AND payment_id <> ? AND collection_date < ?`,
      [loan_id, tenant_id, branch_id, id, collection_date],
    );
    const newLastPaidDate = prevPaidRows?.[0]?.last_paid_date
      ? formatDateForDB(prevPaidRows[0].last_paid_date)
      : null;

    // Determine new loan status
    let newLoanStatus = loan.loan_status;
    if (loan.loan_status === "C") {
      if (newOutstandingBalance > 0) newLoanStatus = "A";
      const totalInterestPaid = Number(loan.interest_payamount || 0);
      const totalInterest = Number(loan.total_interest || 0);
      if (totalInterestPaid < totalInterest) newLoanStatus = "A";
    }
    // ✅ SET SESSION VARIABLES FOR TRIGGERS
    await setAuditContext(conn, auditContext, "Deleted", "EXISTS");
    // UPDATE LOAN
    await conn.query(
      `UPDATE loan SET
         last_paid_date = ?, next_due_date = ?,
         principle_payamount = ?, actual_loan_amount = ?,
         loan_status = ?, updated_by = ?, updated_at = NOW()
       WHERE loan_id = ? AND tenant_id = ? AND branch_id = ?`,
      [
        newLastPaidDate,
        formattedNextDue,
        newTotalPaid,
        newOutstandingBalance,
        newLoanStatus,
        username,
        loan_id,
        tenant_id,
        branch_id,
      ],
    );

    // INSERT into loan_status_history
    await conn.query(
      `INSERT INTO loan_status_history (loan_id, old_status, new_status, changed_by, changed_at, remarks)
       VALUES (?, ?, ?, ?, NOW(), ?)`,
      [
        loan_id,
        `PAYMENT:${id}:D${dues || 0}`,
        `PAYMENT_DELETED:${id}`,
        username,
        `Payment ${id} deleted`,
      ],
    );
    // ✅ SET SESSION VARIABLES FOR TRIGGERS
    await setAuditContext(conn, auditContext, "Deleted", "EXISTS");
    // DELETE PAYMENT - trigger fires!
    const result = await conn.query(
      `DELETE FROM payment WHERE payment_id = ? AND tenant_id = ? AND branch_id = ?`,
      [id, tenant_id, branch_id],
    );

    if (result.affectedRows === 0) {
      throw new AppError("Payment delete failed", 500);
    }

    // Delete vouchers
    await voucherEntryService.deleteVoucherBySourceTypeAndSourceId(
      "payment_id",
      id,
      tenant_id,
      branch_id,
      auditContext,
      conn,
    );

    await conn.commit();

    return {
      success: true,
      message: "Payment deleted successfully",
      payment_id: id,
      loan_id,
      recalculated: {
        new_principal_paid: newTotalPaid,
        new_outstanding_balance: newOutstandingBalance,
        new_next_due_date: formattedNextDue,
        new_last_paid_date: newLastPaidDate,
      },
    };
  } catch (error) {
    await conn.rollback();
    throw new AppError(error.message || "Delete failed", 500);
  } finally {
    conn.release();
  }
};

const getDueDetails = async (tenant_id, branch_id, loan_id) => {
  if (
    !tenant_id ||
    isNaN(tenant_id) ||
    !branch_id ||
    isNaN(branch_id) ||
    !loan_id ||
    isNaN(loan_id)
  ) {
    throw new AppError(
      "Valid tenant_id, branch_id, and loan_id are required",
      400,
    );
  }

  const conn = await pool.getConnection();
  try {
    const results = await conn.query(
      `SELECT 
              l.loan_id,l.business_loan_id,l.next_due_date,
              l.customer_id,
              l.monthly_due,
              l.loan_date,
              l.loan_tenure AS total_dues,
              COUNT(p.payment_id) AS completed_dues,
              (l.loan_tenure - COUNT(p.payment_id)) AS remaining_dues,
              l.loan_status
          FROM loan l
          LEFT JOIN payment p ON l.loan_id = p.loan_id
          WHERE l.tenant_id = ? AND l.branch_id = ? AND l.loan_id = ?
          GROUP BY l.loan_id;`,
      [parseInt(tenant_id), parseInt(branch_id), parseInt(loan_id)],
    );
    conn.release();
    return results;
  } catch (error) {
    conn.release();
    throw new AppError(error.message, 500);
  }
};

const updateLoanStatusIfFullyPaid = async (
  tenant_id,
  branch_id,
  loan_id,
  connection = null,
) => {
  if (
    !tenant_id ||
    isNaN(tenant_id) ||
    !branch_id ||
    isNaN(branch_id) ||
    !loan_id ||
    isNaN(loan_id)
  ) {
    throw new AppError(
      "Valid tenant_id, branch_id, and loan_id are required",
      400,
    );
  }

  const conn = connection || (await pool.getConnection());
  const shouldRelease = !connection;

  try {
    // 1️⃣ Get remaining principal
    const loanRows = await conn.query(
      `SELECT actual_loan_amount
       FROM loan
       WHERE loan_id = ? AND tenant_id = ? AND branch_id = ?`,
      [loan_id, tenant_id, branch_id],
    );

    if (!loanRows.length) {
      throw new Error("Loan not found");
    }

    const remainingPrincipal = Number(loanRows[0].actual_loan_amount || 0);

    // 2️⃣ Close if principal cleared
    if (remainingPrincipal <= 0) {
      await conn.query(
        `UPDATE loan
         SET loan_status = 'C',
             updated_at = NOW(),
             updated_by = 'SYSTEM'
         WHERE loan_id = ? AND tenant_id = ? AND branch_id = ?`,
        [loan_id, tenant_id, branch_id],
      );

      console.log(`✅ Loan ${loan_id} CLOSED (Principal Fully Paid)`);

      return {
        success: true,
        message: "Loan closed - principal fully paid",
        remaining_principal: 0,
      };
    }

    return {
      success: false,
      message: "Loan still active",
      remaining_principal: remainingPrincipal,
    };
  } catch (error) {
    console.error("Error in updateLoanStatusIfFullyPaid:", error);
    throw new AppError(error.message, 500);
  } finally {
    if (shouldRelease) conn.release();
  }
};

module.exports = {
  addPayment,
  getAllPayment,
  getPayment,
  updatePayment,
  deletePayment,
  getAllPaymentByLoanId,
  getAllPaymentByTenantId,
  getAllPaymentByUserId,
  getDueDetails,
  getPaymentByTenantIdAndBranchIdAndLoanId,
  getPaymentHistoryByTenantIdAndBranchIdAndLoanId,
  getReceiptDateByLoanId,
  getRenewalReceiptDateByLoanId,
  getAllLoanByTenantIdAndBranchIdAndStatusApproved,
  getAllLoanByTenantIdAndStatusApproved,
  getRenewalPaymentByTenantIdAndBranchIdAndLoanId,
  getRenewalPaymentHistoryByTenantIdAndBranchIdAndLoanId,
  updateLoanStatusIfFullyPaid,
  getAllPaymentIdByTenantIdAndBranchId,
};

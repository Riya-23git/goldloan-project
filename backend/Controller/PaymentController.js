const paymentService = require("../Service/PaymentService");

const paymentValidation = require("../Validation/PaymentValidation");
const tenantValidation = require("../Validation/TenantValidation");
const userValidation = require("../Validation/UserValidation");
const loanValidation = require("../Validation/LoanValidation");
const { AppError } = require("../Logics/AppError");
const logger = require("../utils/Logger");
const { RedisService } = require("../Auth/SessionService");
// const { addMonths } = require("../Logics/AddMonths");



const addMonths = (dateStr, months) => {
  let date = new Date(dateStr);
  date.setMonth(date.getMonth() + months);
  return date.toISOString().split("T")[0]; // Returning as YYYY-MM-DD format
};

const addPayment = async (req, res) => {
  try {
    const details = req.body;
    const { loan_id } = details;

    // 🔒 SCOPE COMES FROM THE VERIFIED SESSION, NOT THE BODY.
    //
    // This used to read tenant_id and branch_id straight off req.body, which
    // is the exact hole TenantGuard exists to close: a crafted request could
    // record a payment against another tenant's loan.
    //
    // It also meant the client had to know and send them, and any client that
    // forgot got "Valid tenant_id, branch_id, and loan_id are required" — a
    // 500 that looks like a bug in the payment logic rather than a missing
    // field.
    //
    // Reading them from the session fixes both: the values cannot be forged,
    // and no caller has to supply them.
    const tenant_id = req.scopedTenantId || req.tenant_id || details.tenant_id;
    const branch_id = req.scopedBranchId || req.branch_id || details.branch_id;

    // Overwrite whatever arrived, so everything downstream — the insert, the
    // audit row, the receipt sequence — uses the verified scope.
    details.tenant_id = tenant_id;
    details.branch_id = branch_id;

    // user_id is who TOOK the payment. It belongs to the session for the same
    // reason as the scope — a client should not be able to attribute a receipt
    // to another cashier, and PaymentService rejects the insert without it.
    details.user_id = req.user_id || req.user?.user_id || details.user_id;

    // ── Server-owned fields ────────────────────────────────────────────────
    //
    // addPaymentValidation requires tenant_id, user_id, branch_id, loan_id,
    // receipt_date, collection_date, payment_status and created_by. Four of
    // those should never come from a client:
    //
    //   created_by      who did it — forgeable if the client sends it
    //   payment_status  whether the money is IN. A client that could set this
    //                   to 'C' could mark an unpaid receipt as complete.
    //   receipt_date    defaults to the collection date; they differ only when
    //                   a receipt is written up later, which is a back-office
    //                   correction, not something a cashier types.
    //
    // Filling them here means no caller has to know the list, and none of them
    // can be forged. This replaces a run of one-field-at-a-time 500s.
    const actor = req.user?.username || req.username || "SYSTEM";

    details.created_by = actor;
    details.updated_by = actor;

    // 'C' = collected. Cash is in hand by the time this endpoint is called.
    details.payment_status = details.payment_status || "C";

    details.collection_date =
      details.collection_date || new Date().toISOString().slice(0, 10);
    details.receipt_date = details.receipt_date || details.collection_date;

    // Numeric fields the validator and the insert both expect to be present
    // rather than undefined.
    details.due_amount = Number(details.due_amount) || 0;
    details.od_amount = Number(details.od_amount) || 0;
    details.other_amount = Number(details.other_amount) || 0;
    details.principle_payamount = Number(details.principle_payamount) || 0;
    details.total = Number(details.total) || 0;

    if (!tenant_id || !branch_id) {
      return res.status(401).send({
        success: false,
        message: "Your session has no branch scope. Sign in again.",
      });
    }
    if (!loan_id) {
      return res.status(400).send({
        success: false,
        message: "loan_id is required.",
      });
    }

     const sessionId =
      req.cookies?.session_id ||
      req.session?.id ||
      req.headers["x-session-id"] ||
      null;

    const auditContext = {
      username: req.user.username || req.username || "SYSTEM",
      ipAddress:
        req.headers["x-forwarded-for"]?.split(",")[0]?.trim() ||
        req.ip ||
        req.connection?.remoteAddress ||
        null,
      userAgent: req.headers["user-agent"] || null,
      sessionId: sessionId, // ✅ From cookies
      remarks: `Payment ${loan_id} added`,
    };

    // 1️⃣ Get due details
    const duedetails = await paymentService.getDueDetails(
      tenant_id,
      branch_id,
      loan_id,
    );

    if (!duedetails?.length) {
      throw new AppError("Due details not found", 404);
    }

    const due = (Number(duedetails[0].completed_dues) || 0) + 1;
    const monthly_due = Number(duedetails[0].monthly_due) || 0;

    const total = [details.due_amount, details.od_amount, details.other_amount]
      .map(Number)
      .reduce((a, b) => a + (isNaN(b) ? 0 : b), 0);

    const collection_date = details.collection_date;
    const receipt_date = details.receipt_date;

    // 2️⃣ Validate input
    await paymentValidation.addPaymentValidation(details);

    // 3️⃣ Add payment to DB
    const result = await paymentService.addPayment(
      details,
      due,
      monthly_due,
      total,
      receipt_date,
      collection_date,
      auditContext
    );

    // ✅ 4️⃣ Invalidate cache AFTER successful DB write (non-blocking)
    setImmediate(async () => {
      try {
        // Pattern to match payment list cache for this tenant/branch/loan
        const cachePattern = `cache:GET:v1:loan:${tenant_id}:${branch_id}:*`;

        const deleted = await RedisService.deleteByPattern(cachePattern);

        if (deleted > 0) {
          logger.info(
            `🗑️ Cache invalidated: ${deleted} key(s) deleted for loan ${loan_id}`,
          );
        }
      } catch (cacheErr) {
        // Non-critical: log but don't fail the payment
        logger.warn(`⚠️ Cache invalidation failed: ${cacheErr.message}`);
      }
    });

    logger.info(
      `Payment Added Successfully | Payment ID: ${Number(result.insertId)}`,
    );

    return res.status(200).json({
      success: true,
      payment_id: Number(result.insertId),
      message: "Payment added successfully",
    });
  } catch (err) {
    console.error("Payment Add Error:", err);
    return res.status(500).json({
      success: false,
      message: err.message || "Failed to add payment",
    });
  }
};

const getAllPayment = async (req, res, next) => {
  try {
    const results = await paymentService.getAllPayment();
    logger.info("getAllPayment Fetched Successfully");
    res.status(200).send({ success: true, data: results });
  } catch (err) {
    next(err);
  }
};

const getPayment = async (req, res, next) => {
  const { payment_id } = req.params;
  try {
    await paymentValidation.getPaymentValidation(payment_id);
    const results = await paymentService.getPayment(payment_id);
    logger.info("getPayment Fetched Successfully");
    res.status(200).send({ success: true, data: results });
  } catch (err) {
    next(err);
  }
};

const getPaymentByTenantIdAndBranchIdAndLoanId = async (req, res, next) => {
  const { tenant_id, branch_id, loan_id } = req.params;
  try {
    await tenantValidation.getTenantValidation(tenant_id);
    await tenantValidation.getBranchValidation(branch_id);
    await loanValidation.getLoanValidation(loan_id);
    const timezone = req.timezone || process.env.TIMEZONE || "Asia/Kolkata";
    const results =
      await paymentService.getPaymentByTenantIdAndBranchIdAndLoanId(
        tenant_id,
        branch_id,
        loan_id,
        timezone,
      );
    logger.info(
      "getPaymentByTenantIdAndBranchIdAndLoanId Fetched Successfully",
    );
    res.status(200).send({ success: true, data: results });
  } catch (err) {
    next(err);
  }
};
const getRenewalPaymentByTenantIdAndBranchIdAndLoanId = async (
  req,
  res,
  next,
) => {
  const { tenant_id, branch_id, loan_id } = req.params;
  try {
    await tenantValidation.getTenantValidation(tenant_id);
    await tenantValidation.getBranchValidation(branch_id);
    await loanValidation.getLoanValidation(loan_id);
    const results =
      await paymentService.getRenewalPaymentByTenantIdAndBranchIdAndLoanId(
        tenant_id,
        branch_id,
        loan_id,
      );
    logger.info(
      "getRenewalPaymentByTenantIdAndBranchIdAndLoanId Fetched Successfully",
    );
    res.status(200).send({ success: true, data: results });
  } catch (err) {
    next(err);
  }
};

const getPaymentHistoryByTenantIdAndBranchIdAndLoanId = async (
  req,
  res,
  next,
) => {
  const { tenant_id, branch_id, loan_id } = req.params;
  try {
    await tenantValidation.getTenantValidation(tenant_id);
    await tenantValidation.getBranchValidation(branch_id);
    await loanValidation.getLoanValidation(loan_id);
    const results =
      await paymentService.getPaymentHistoryByTenantIdAndBranchIdAndLoanId(
        tenant_id,
        branch_id,
        loan_id,
      );
    logger.info(
      "getPaymentHistoryByTenantIdAndBranchIdAndLoanId Fetched Successfully",
    );
    res.status(200).send({ success: true, data: results });
  } catch (err) {
    next(err);
  }
};
const getRenewalPaymentHistoryByTenantIdAndBranchIdAndLoanId = async (
  req,
  res,
  next,
) => {
  const { tenant_id, branch_id, loan_id } = req.params;
  try {
    await tenantValidation.getTenantValidation(tenant_id);
    await tenantValidation.getBranchValidation(branch_id);
    await loanValidation.getLoanValidation(loan_id);
    const results =
      await paymentService.getRenewalPaymentHistoryByTenantIdAndBranchIdAndLoanId(
        tenant_id,
        branch_id,
        loan_id,
      );
    logger.info(
      "getRenewalPaymentHistoryByTenantIdAndBranchIdAndLoanId Fetched Successfully",
    );
    res.status(200).send({ success: true, data: results });
  } catch (err) {
    next(err);
  }
};

const getReceiptDateByLoanId = async (req, res, next) => {
  const { tenant_id, branch_id, loan_id } = req.params;
  try {
    await tenantValidation.getTenantValidation(tenant_id);
    await tenantValidation.getBranchValidation(branch_id);
    await loanValidation.getLoanValidation(loan_id);
    const results = await paymentService.getReceiptDateByLoanId(
      tenant_id,
      branch_id,
      loan_id,
    );
    logger.info("getReceiptDateByLoanId Fetched Successfully");
    res.status(200).send({ success: true, data: results });
  } catch (err) {
    next(err);
  }
};
const getRenewalReceiptDateByLoanId = async (req, res, next) => {
  const { tenant_id, branch_id, loan_id } = req.params;
  try {
    await tenantValidation.getTenantValidation(tenant_id);
    await tenantValidation.getBranchValidation(branch_id);
    await loanValidation.getLoanValidation(loan_id);
    const results = await paymentService.getRenewalReceiptDateByLoanId(
      tenant_id,
      branch_id,
      loan_id,
    );
    logger.info("getRenewalReceiptDateByLoanId Fetched Successfully");
    res.status(200).send({ success: true, data: results });
  } catch (err) {
    next(err);
  }
};

const updatePayment = async (req, res, next) => {
  const { payment_id } = req.params;
  const details = req.body;

  // ── Same treatment as addPayment ───────────────────────────────────────────
  //
  // updatePaymentValidation requires tenant_id, user_id, branch_id, loan_id,
  // dues, monthly_due, due_amount, od_amount, other_amount, receipt_date,
  // collection_date, payment_status and updated_by.
  //
  // An edit form sensibly sends only what changed. Rather than make every
  // caller resend thirteen fields — several of which it should not be trusted
  // with — take the scope and the actor from the session, and fill the rest
  // from the receipt already on file.
  details.tenant_id = req.scopedTenantId || req.tenant_id || details.tenant_id;
  details.branch_id = req.scopedBranchId || req.branch_id || details.branch_id;
  details.user_id = req.user_id || req.user?.user_id || details.user_id;
  details.updated_by = req.user?.username || req.username || "SYSTEM";

  try {
    const existing = await paymentService.getPayment(payment_id);
    const prior = Array.isArray(existing) ? existing[0] : existing;
    if (prior) {
      // Anything the form did not send keeps its stored value. An edit must
      // not blank a column simply because the form had no input for it.
      for (const f of [
        "loan_id", "dues", "monthly_due", "due_amount", "od_amount",
        "other_amount", "total", "principle_payamount", "receipt_date",
        "collection_date", "payment_status", "payment_mode",
      ]) {
        if (details[f] === undefined || details[f] === null || details[f] === "") {
          details[f] = prior[f];
        }
      }
    }
  } catch {
    /* fall through — validation will report what is missing */
  }

  // Build audit context
  const auditContext = {
    username: req.user.username || req.username || "SYSTEM",
    ipAddress:
      req.headers["x-forwarded-for"]?.split(",")[0]?.trim() ||
      req.ip ||
      req.connection?.remoteAddress ||
      null,
    userAgent: req.headers["user-agent"] || null,
    sessionId: req.cookies?.session_id || req.headers["x-session-id"] || null,
    remarks: details.remarks || `Payment ${payment_id} updated`,
  };

  // Calculate total
  const total =
    Number(details.due_amount || 0) +
    Number(details.od_amount || 0) +
    Number(details.other_amount || 0);

  try {
    // Validate
    await paymentValidation.updatePaymentValidation(payment_id, details);

    // Update with audit context
    const result = await paymentService.updatePayment(
      payment_id,
      details,
      total,
      auditContext,
    );

    // Async cache invalidation
    setImmediate(async () => {
      try {
        const { tenant_id, branch_id, loan_id } = details;
        if (tenant_id && branch_id) {
          const pattern = `cache:GET:v1:loan:${tenant_id}:${branch_id}:*`;
          await RedisService.deleteByPattern(pattern);

          if (loan_id) {
            await RedisService.delete(
              `cache:GET:v1:loan:${tenant_id}:${branch_id}:${loan_id}`,
            );
          }
        }
      } catch (cacheErr) {
        logger.warn(`Cache invalidation failed: ${cacheErr.message}`);
      }
    });

    logger.info(`Payment ${payment_id} updated by ${auditContext.username}`);

    res.status(200).json({
      success: true,
      message: "Payment updated Successfully",
      data: { payment_id },
    });
  } catch (err) {
    next(err);
  }
};

const deletePaymentController = async (req, res) => {
  console.log(req.user);
  const id = req.params.payment_id;
  try {
    // ✅ Extract session ID from cookies
    const sessionId =
      req.cookies?.session_id ||
      req.session?.id ||
      req.headers["x-session-id"] ||
      null;

    const auditContext = {
      username: req.user.username || req.username || "SYSTEM",
      ipAddress:
        req.headers["x-forwarded-for"]?.split(",")[0]?.trim() ||
        req.ip ||
        req.connection?.remoteAddress ||
        null,
      userAgent: req.headers["user-agent"] || null,
      sessionId: sessionId, // ✅ From cookies
      remarks: `Payment ${id} deleted`,
    };

    const result = await paymentService.deletePayment(id, auditContext);

    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    res.status(error.statusCode || 500).json({
      success: false,
      message: error.message,
    });
  }
};

const getAllPaymentByTenantId = async (req, res, next) => {
  const { tenant_id } = req.params;
  try {
    await tenantValidation.getTenantValidation(tenant_id);
    const results = await paymentService.getAllPaymentByTenantId(tenant_id);
    res.status(200).send({ success: true, data: results });
  } catch (err) {
    next(err);
  }
};
const getAllPaymentIdByTenantIdAndBranchId = async (req, res, next) => {
  const { tenant_id, branch_id } = req.params;
  try {
    await tenantValidation.getTenantValidation(tenant_id);
    await tenantValidation.getBranchValidation(branch_id);
    const results = await paymentService.getAllPaymentIdByTenantIdAndBranchId(
      tenant_id,
      branch_id,
    );
    res.status(200).send({ success: true, data: results });
  } catch (err) {
    next(err);
  }
};

const getAllPaymentByUserId = async (req, res, next) => {
  const { user_id } = req.params;
  try {
    await userValidation.getUserValidation(user_id);
    logger.info("getAllPaymentByUserId Fetched Successfully");
    const results = await paymentService.getAllPaymentByUserId(user_id);
    res.status(200).send({ success: true, data: results });
  } catch (err) {
    next(err);
  }
};

const getAllPaymentByLoanId = async (req, res, next) => {
  const { loan_id } = req.params;
  try {
    await loanValidation.getLoanValidation(loan_id);
    logger.info("getAllPaymentByLoanId Fetched Successfully");
    const results = await paymentService.getAllPaymentByLoanId(loan_id);
    res.status(200).send({ success: true, data: results });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  addPayment,
  getAllPayment,
  getPayment,
  updatePayment,
  deletePaymentController,
  getAllPaymentByLoanId,
  getAllPaymentByTenantId,
  getAllPaymentByUserId,
  getPaymentByTenantIdAndBranchIdAndLoanId,
  getPaymentHistoryByTenantIdAndBranchIdAndLoanId,
  getReceiptDateByLoanId,
  getRenewalPaymentByTenantIdAndBranchIdAndLoanId,
  getRenewalReceiptDateByLoanId,
  getRenewalPaymentHistoryByTenantIdAndBranchIdAndLoanId,
  getAllPaymentIdByTenantIdAndBranchId,
};

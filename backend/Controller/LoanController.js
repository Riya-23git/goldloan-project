const loanService = require("../Service/LoanService");
const paymentService = require("../Service/PaymentService");
const loanGoldService = require("../Service/Loan_GoldService");
const loanValidation = require("../Validation/LoanValidation");
const tenantValidation = require("../Validation/TenantValidation");
const branchValidation = require("../Validation/BranchValidation");
const userValidation = require("../Validation/UserValidation");
const customerValidation = require("../Validation/CustomerValidation");
const { AppError } = require("../Logics/AppError");
const { assertOwnership } = require("../Middleware/TenantGuard");
const { addMonthsToDate } = require("../Logics/Dateutils");
const { cleanupUploadedFiles } = require("../Logics/FileCleanup");
const { calculateEMI } = require("../Logics/Calculation");
const InterestEngine = require("../Logics/InterestEngine");

// ── 💰 Server-side money authority (weak-points #8, #9, #10, #14) ──────────
const LoanPricing = require("../Logics/LoanPricing");
const {
  getLoanRegister,
  getApprovalDossier,
  getCollectionSheet,
  getLoanDues,
} = require("../Service/BranchAnalyticsService");
const { getGoldRate } = require("../Service/GoldRateService");
const pool = require("../Config/DbConfig");

/**
 * Load the tenant's interest scheme FROM THE DATABASE.
 *
 * This exists because addLoan() used to validate against
 * `req.body.scheme_details` — an object supplied by the caller. Validating a
 * request against limits the same request provided is not validation; sending
 * `{"tiers":[],"max_loan_amount":99999999,"ltv_percent":100}` disabled every
 * constraint. The scheme now always comes from our own records.
 *
 * @param {number} tenantId
 * @param {string} [schemeName]  which scheme, when the tenant has several
 * @returns {Promise<Object|null>}
 */
const getTenantScheme = async (tenantId, schemeName = null) => {
  let conn;
  try {
    conn = await pool.getConnection();
    const rows = await conn.query(
      `SELECT interest_schemes FROM tenant WHERE tenant_id = ? LIMIT 1`,
      [tenantId],
    );

    const raw = rows?.[0]?.interest_schemes;
    if (!raw) return null;

    let parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
    if (typeof parsed === "string") parsed = JSON.parse(parsed);

    // Stored either as { schemes: [...] } or as a bare array.
    const schemes = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed?.schemes)
        ? parsed.schemes
        : [];

    if (schemes.length === 0) return null;

    if (schemeName) {
      const match = schemes.find(
        (s) =>
          String(s?.name || "").trim().toLowerCase() ===
          String(schemeName).trim().toLowerCase(),
      );
      if (match) return match;
      logger.warn("Requested scheme not found for tenant; using the first", {
        tenant_id: tenantId,
        requested: schemeName,
      });
    }

    return schemes[0];
  } catch (err) {
    logger.error("Failed to load tenant scheme", {
      tenant_id: tenantId,
      error: err.message,
    });
    return null;
  } finally {
    if (conn) conn.release();
  }
};
const logger = require("../utils/Logger");
const { serializeBigInt } = require("../utils/BuildUserContext");
const renewalService = require("../Service/RenewalService");
const {
  runDailyInterestUpdateBySpecified,
  loan_interest,
  runDailyInterestUpdateFiltered,
  runDailyInterestUpdateInstant,
  runDailyInterestUpdate,
  runDailyInterestUpdateInstant2,
} = require("../Cron/updateInterest");
const multer = require("multer");

/**
 * ════════════════════════════════════════════════════════════════════════════
 * POST /v1/loan/quote  —  price a loan without creating it
 * ════════════════════════════════════════════════════════════════════════════
 *
 * THIS IS THE FIX FOR WEAK-POINT #10 (four disagreeing interest formulas).
 *
 * The frontend used to compute its own numbers in GoldLoanForm.calculateLoan()
 * — EMI on a month basis, BP/BPM on a daily /365 basis — while the backend
 * computed different ones in LoanService.addLoan(). The customer was quoted
 * one figure on screen and a different figure was written to the database.
 *
 * Now the form calls this endpoint. There is ONE implementation of the maths
 * (Logics/LoanPricing.js), it lives on the server, and the screen shows
 * exactly what will be stored because it is literally the same function.
 *
 * Returns the full breakdown — appraisal per item, LTV band applied, what
 * capped the amount, interest, schedule, charges — so the operator can explain
 * the number to the borrower rather than just reading it out.
 *
 * strict:false, so a proposal that breaks a limit comes back annotated with
 * violations[] instead of throwing. The UI shows them inline; creation still
 * rejects hard.
 */
const quoteLoan = async (req, res, next) => {
  try {
    const {
      gold_items = [],
      goldDetails = [],
      loan_amount = 0,
      loan_tenure = 0,
      interest_calculation_period = "M",
      payment_type = "E",
      interest_rate = null,
      appraiser_fee = 0,
      document_charges = 0,
      scheme_name = null,
    } = req.body || {};

    // tenant_id is taken from the verified session scope, never the body.
    const tenantId = req.scopedTenantId || req.tenant_id;

    const goldItems = gold_items.length ? gold_items : goldDetails;

    if (!Array.isArray(goldItems) || goldItems.length === 0) {
      return res.status(400).json({
        success: false,
        message: "At least one gold item is required to produce a quote.",
      });
    }

    const { rate: serverGoldRate, source: goldRateSource } =
      await getGoldRate(tenantId);

    const scheme = await getTenantScheme(tenantId, scheme_name);

    const quote = LoanPricing.priceLoan({
      goldItems,
      serverGoldRate,
      requestedAmount: loan_amount,
      tenure: loan_tenure,
      period: interest_calculation_period,
      paymentType: payment_type,
      scheme,
      requestedRate: interest_rate,
      appraiserFee: appraiser_fee,
      documentCharges: document_charges,
      strict: false, // annotate rather than throw — this is a preview
    });

    return res.status(200).json({
      success: true,
      data: { ...quote, gold_rate_source: goldRateSource },
    });
  } catch (err) {
    next(err);
  }
};

const addLoan = async (req, res, next) => {
  const details = req.body;

  try {
    await loanValidation.addLoanValidation(details);

    // ══════════════════════════════════════════════════════════════════════
    // 💰 SERVER-SIDE PRICING (weak-point #8)
    //
    // The old code called validateAgainstScheme() with `details.scheme_details`
    // — a scheme supplied by the same request it was meant to constrain. The
    // scheme now comes from the tenant record, the gold rate from our price
    // feed, and every money field is recomputed rather than trusted.
    // ══════════════════════════════════════════════════════════════════════
    const { rate: serverGoldRate } = await getGoldRate(details.tenant_id);
    const tenantScheme = await getTenantScheme(
      details.tenant_id,
      details.scheme_name || details.scheme_details?.name,
    );

    const goldItems = details.gold_items || details.goldDetails || [];

    let quote;
    try {
      quote = LoanPricing.priceLoan({
        goldItems,
        serverGoldRate,
        requestedAmount: details.loan_amount,
        tenure: details.loan_tenure,
        period: details.interest_calculation_period || "M",
        paymentType: details.payment_type || "E",
        scheme: tenantScheme,
        requestedRate: details.interest_rate,
        appraiserFee: details.appraiser_fee,
        documentCharges: details.document_charges,
        claimedAppraisedValue: details.appraised_value,
        strict: true,
      });
    } catch (pricingError) {
      logger.warn("🚫 Loan rejected by server-side pricing (addLoan)", {
        tenant_id: details.tenant_id,
        user_id: req.user_id,
        violations: pricingError.violations,
      });
      return res.status(pricingError.statusCode || 400).send({
        success: false,
        message: pricingError.message,
        violations: pricingError.violations || [],
        server_quote: pricingError.quote || null,
      });
    }

    // Server figures win.
    details.appraised_value = quote.appraised_value;
    details.gold_rate = quote.gold_rate;
    details.loan_amount = quote.loan_amount;
    details.interest_rate = quote.interest_rate;
    details.monthly_due = quote.monthly_due;
    details.appraiser_fee = quote.appraiser_fee;
    details.document_charges = quote.document_charges;
    details.scheme_details = tenantScheme;

    const result = await loanService.addLoan(details, quote.no_of_due);

    logger.info("Loan Added Successfully");
    res.status(200).send({
      success: true,
      data: result.loan_id.toString(),
    });
  } catch (err) {
    next(err);
  }
};

/**
 * POST Handler: Create new gold loan with gold items and documents
 * Expects: multipart/form-data with files + form fields
 */
const addGoldLoanDocument = async (req, res, next) => {
  try {
    // ✅ Explicit POST method validation
    if (req.method !== "POST") {
      return res.status(405).json({
        success: false,
        message: "Method Not Allowed. Use POST to create a new gold loan.",
      });
    }

    // ✅ Extract loan details (exclude nested arrays processed by middleware)
    const {
      gold_items: goldItemsRaw,
      documents: docsRaw,
      ...loanDetails
    } = req.body;

    const sessionId =
      req.cookies?.session_id ||
      req.session?.id ||
      req.headers["x-session-id"] ||
      null;

    const auditContext = {
      username: req.user?.username || req.username || "SYSTEM",
      ipAddress:
        req.headers["x-forwarded-for"]?.split(",")[0]?.trim() ||
        req.ip ||
        req.connection?.remoteAddress ||
        null,
      userAgent: req.headers["user-agent"] || null,
      sessionId: sessionId, // ✅ From cookies
      remarks:
        req.body.remarks ||
        `Loan created for customer ${loanDetails.customer_id}`,
    };

    // ✅ Get processed data from middleware
    const goldProcessing = req.goldProcessingData || { items: [] };
    const docProcessing = req.documentProcessingData || {
      newDocuments: [],
      documentsToDelete: [],
      tenant_id: loanDetails.tenant_id,
      branch_id: loanDetails.branch_id,
      user_id: loanDetails.user_id,
    };

    // ✅ Critical field validation
    const requiredFields = [
      "tenant_id",
      "branch_id",
      "customer_id",
      "loan_amount",
    ];
    const missingFields = requiredFields.filter((field) => !loanDetails[field]);

    if (missingFields.length > 0) {
      return res.status(400).json({
        success: false,
        message: `Missing required fields: ${missingFields.join(", ")}`,
      });
    }

    // ════════════════════════════════════════════════════════════════════
    // 🔒 MULTIPART SCOPE OVERRIDE  (gap in the weak-point #1 fix)
    //
    // TenantGuard inspects req.params/query/body for tenant_id — but this
    // route is multipart/form-data, and multer runs INSIDE the router, i.e.
    // AFTER the guard. So req.body was still empty when the guard looked, it
    // found no tenant_id, and waved the request through.
    //
    // That meant a crafted multipart form carrying tenant_id=9 could create a
    // loan in another tenant, straight past the guard that exists to stop it.
    //
    // Fixed definitively here rather than by re-ordering middleware: the
    // session is the only acceptable source for these values, so we overwrite
    // them unconditionally. Even if the guard's ordering changes again, or a
    // new multipart route is added, this line holds.
    const sessionTenantId = req.scopedTenantId ?? req.tenant_id;
    const sessionBranchId = req.scopedBranchId ?? req.branch_id;

    if (
      loanDetails.tenant_id &&
      Number(loanDetails.tenant_id) !== Number(sessionTenantId)
    ) {
      logger.warn("🚫 Multipart body attempted a cross-tenant loan", {
        body_tenant_id: loanDetails.tenant_id,
        session_tenant_id: sessionTenantId,
        user_id: req.user_id,
        username: req.username,
        ip: req.ip,
      });
      return res.status(403).json({
        success: false,
        message: "Access denied for the requested scope",
      });
    }

    loanDetails.tenant_id = sessionTenantId;
    if (sessionBranchId) loanDetails.branch_id = sessionBranchId;

    // ════════════════════════════════════════════════════════════════════
    // 💰 SERVER-SIDE PRICING  (weak-point #8)
    //
    // Up to this point the ONLY validation was "are these four fields
    // non-empty". loan_amount, appraised_value, interest_rate and gold_rate
    // were written to the database exactly as the client sent them — so a
    // crafted request could lend any amount against any gold, at any rate.
    //
    // Everything below re-derives those numbers from inputs the server can
    // verify: the physical particulars of the ornaments, the tenant's scheme
    // as stored in OUR database, and the gold rate from OUR price feed.
    //
    // The client's figures are now a proposal that gets checked, not data
    // that gets stored.
    // ════════════════════════════════════════════════════════════════════

    // The rate comes from the server, never from the request. The frontend
    // used to read this from localStorage (weak-point #14).
    const { rate: serverGoldRate, source: rateSource } = await getGoldRate(
      loanDetails.tenant_id,
    );

    // The scheme comes from the tenant record, never from the request.
    // Previously addLoan() validated against `details.scheme_details` — a
    // client-supplied object — so sending a permissive scheme bypassed every
    // limit it was supposed to enforce.
    const tenantScheme = await getTenantScheme(
      loanDetails.tenant_id,
      loanDetails.scheme_name || loanDetails.scheme_details?.name,
    );

    // Gold particulars: prefer what the upload middleware parsed, fall back to
    // the raw body for callers that post JSON directly.
    const goldForPricing =
      goldProcessing?.items?.length > 0
        ? goldProcessing.items
        : Array.isArray(goldItemsRaw)
          ? goldItemsRaw
          : [];

    if (goldForPricing.length === 0) {
      return res.status(400).json({
        success: false,
        message: "A gold loan requires at least one pledged item.",
      });
    }

    let quote;
    try {
      quote = LoanPricing.priceLoan({
        goldItems: goldForPricing,
        serverGoldRate,
        requestedAmount: loanDetails.loan_amount,
        tenure: loanDetails.loan_tenure,
        period: loanDetails.interest_calculation_period || "M",
        paymentType: loanDetails.payment_type || "E",
        scheme: tenantScheme,
        requestedRate: loanDetails.interest_rate,
        appraiserFee: loanDetails.appraiser_fee,
        documentCharges: loanDetails.document_charges,
        claimedAppraisedValue: loanDetails.appraised_value,
        strict: true, // throws on any violation
      });
    } catch (pricingError) {
      logger.warn("🚫 Loan rejected by server-side pricing", {
        tenant_id: loanDetails.tenant_id,
        branch_id: loanDetails.branch_id,
        user_id: req.user_id,
        username: req.username,
        submitted_amount: loanDetails.loan_amount,
        submitted_appraised: loanDetails.appraised_value,
        violations: pricingError.violations,
      });

      return res.status(pricingError.statusCode || 400).json({
        success: false,
        message: pricingError.message,
        violations: pricingError.violations || [],
        // Send back the correct figures so the UI can show the operator what
        // the numbers should have been instead of just failing.
        server_quote: pricingError.quote || null,
      });
    }

    // ✅ Overwrite every money field with the server's own computation.
    // Nothing the client sent for these survives.
    loanDetails.appraised_value = quote.appraised_value;
    loanDetails.gold_rate = quote.gold_rate;
    loanDetails.loan_amount = quote.loan_amount;
    loanDetails.interest_rate = quote.interest_rate;
    loanDetails.monthly_due = quote.monthly_due;
    loanDetails.no_of_due = quote.no_of_due;
    loanDetails.appraiser_fee = quote.appraiser_fee;
    loanDetails.document_charges = quote.document_charges;
    loanDetails.scheme_details = tenantScheme;

    // Carry the priced gold values back onto the items so the `gold` rows are
    // written with the server's appraisal too, not the client's.
    if (goldProcessing?.items?.length) {
      quote.gold.items.forEach((priced, i) => {
        const target =
          goldProcessing.items[i]?.gold_ || goldProcessing.items[i]?.gold_data;
        if (target) {
          target.appraised_value = priced.appraised_value;
          target.gold_rate = priced.rate_per_gram;
          target.weight = priced.net_weight;
        }
      });
    }

    logger.info("💰 Loan priced server-side", {
      tenant_id: loanDetails.tenant_id,
      appraised_value: quote.appraised_value,
      loan_amount: quote.loan_amount,
      interest_rate: quote.interest_rate,
      rate_source: quote.interest_rate_source,
      gold_rate_source: rateSource,
      applied_ltv: quote.eligibility.applied_ltv_percent,
      capped_by: quote.eligibility.capped_by,
    });

    // ✅ POST-specific: Prepare gold items for service layer
    // Preserve the {gold_id, gold_, images, isNew} structure service expects
    if (goldProcessing.items && goldProcessing.items.length > 0) {
      goldProcessing.items = goldProcessing.items.map((item) => {
        const originalGoldItem = item.gold_data || item.gold_ || {};

        // Merge existing + new images for storage
        const existingImages = originalGoldItem.gold_image
          ? typeof originalGoldItem.gold_image === "string"
            ? JSON.parse(originalGoldItem.gold_image)
            : Array.isArray(originalGoldItem.gold_image)
              ? originalGoldItem.gold_image
              : []
          : [];

        const allImages = [
          ...new Set([
            ...(item.images?.toKeep || []),
            ...(item.images?.toAdd || []),
          ]),
        ].filter((img) => img && typeof img === "string");

        return {
          gold_id: item.gold_id,
          gold_: {
            ...originalGoldItem,
            // Pre-serialize merged images for DB storage
            gold_image: allImages.length > 0 ? JSON.stringify(allImages) : null,
          },
          images: item.images, // Keep for service logic
          isNew: item.isNew,
        };
      });
    }

    // ✅ POST-specific: Attach file metadata to new documents
    const processedDocuments = (docProcessing.newDocuments || []).map(
      (doc, index) => ({
        ...doc,
        tenant_id: doc.tenant_id || loanDetails.tenant_id,
        branch_id: doc.branch_id || loanDetails.branch_id,
        user_id: doc.user_id || loanDetails.user_id,
        file_path: doc.filePath || null,
        loan_id: null, // Will be set by service after loan insertion
      }),
    );

    logger.info("🚀 Creating gold loan (POST)", {
      tenant_id: loanDetails.tenant_id,
      customer_id: loanDetails.customer_id,
      loan_amount: loanDetails.loan_amount,
      goldItemsCount: goldProcessing.items?.length || 0,
      newImagesCount:
        goldProcessing.items?.reduce(
          (sum, item) => sum + (item.images?.toAdd?.length || 0),
          0,
        ) || 0,
      documentsCount: processedDocuments.length,
      documentsToDeleteCount: docProcessing.documentsToDelete?.length || 0,
    });

    // ✅ Call service with enriched data structure
    const result = await loanService.createLoanWithGoldAndDocuments(
      {
        ...loanDetails,
        loan_type: loanDetails.loan_type || "NEW",
        loan_status: (loanDetails.loan_status || "P").toUpperCase(),
        loan_date:
          loanDetails.loan_date || new Date().toISOString().split("T")[0],
        created_by: loanDetails.created_by || req.user?.username || "system",
        updated_by: loanDetails.created_by || req.user?.username || "system",
      },
      goldProcessing,
      {
        ...docProcessing,
        newDocuments: processedDocuments,
      },
      auditContext,
    );

    logger.info("✅ Gold loan created successfully", {
      loan_id: result?.data?.loan_id,
      business_loan_id: result?.data?.business_loan_id,
      customer_id: loanDetails.customer_id,
    });

    // ✅ Success response with upload summary
    return res.status(201).json({
      success: true,
      message: result.message || "Gold loan created successfully",
      data: {
        ...result.data,
        upload_summary: {
          gold_images_saved:
            goldProcessing.items?.reduce(
              (sum, item) => sum + (item.images?.toAdd?.length || 0),
              0,
            ) || 0,
          documents_saved: processedDocuments.filter((d) => d.file_path).length,
          documents_deleted: docProcessing.documentsToDelete?.length || 0,
        },
      },
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    // ✅ Optional: Cleanup uploaded files on error
    if (req.method === "POST" && req.uploadedFiles) {
      const { cleanupUploadedFiles } = require("../Logics/FileCleanup");
      await cleanupUploadedFiles(req.uploadedFiles).catch((cleanupErr) => {
        logger.warn("⚠️ Failed to cleanup uploaded files after error", {
          error: cleanupErr.message,
        });
      });
    }

    logger.error("❌ Error in addGoldLoanDocument (POST)", {
      error: err.message,
      stack: err.stack,
      method: req.method,
      url: req.url,
      tenant_id: req.body?.tenant_id,
      customer_id: req.body?.customer_id,
      loan_amount: req.body?.loan_amount,
    });

    // ✅ User-friendly error response
    const isValidationError = err.statusCode === 400;
    return res.status(err.statusCode || 500).json({
      success: false,
      message: isValidationError
        ? err.message
        : "Failed to create gold loan. Please try again.",
      error: process.env.NODE_ENV === "development" ? err.message : undefined,
      ...(err.debug && { debug: err.debug }),
      timestamp: new Date().toISOString(),
    });
  }
};

const getAllLoan = async (req, res, next) => {
  try {
    const results = await loanService.getAllLoan();
    logger.info("getAllLoan Fetch Successfully");
    res.status(200).send({ success: true, data: results });
  } catch (err) {
    next(err);
  }
};

const getNomineeByAadharNumberAndTenantId = async (req, res, next) => {
  try {
    const { nominee_aadhar, tenantId } = req.params;
    await tenantValidation.getTenantValidation(tenantId);
    const results = await loanService.getNomineeByAadharNumberAndTenantId(
      nominee_aadhar,
      tenantId,
    );
    logger.info("getNomineeByAadharNumberAndTenantId Fetch Successfully");
    res.status(200).send({ success: true, data: results });
  } catch (err) {
    next(err);
  }
};

const getAllLoanByTenantId = async (req, res, next) => {
  const { tenant_id } = req.params;
  try {
    await tenantValidation.getTenantValidation(tenant_id);
    const results = await loanService.getAllLoanByTenantId(Number(tenant_id));
    logger.info("getAllLoanByTenantId Fetch Successfully");
    res.status(200).send({ success: true, data: results });
  } catch (err) {
    next(err);
  }
};
const getAllLoanDetailsByTenantId = async (req, res, next) => {
  const { tenant_id } = req.params;
  try {
    await tenantValidation.getTenantValidation(tenant_id);
    const results = await loanService.getAllLoanDetailsByTenantId(
      Number(tenant_id),
    );
    logger.info("getAllLoanByTenantId Fetch Successfully");
    res.status(200).send({ success: true, data: results });
  } catch (err) {
    next(err);
  }
};
const getAllLoanDetailsByTenantIdAndBranchId = async (req, res, next) => {
  const { tenant_id, branch_id } = req.params;
  try {
    await tenantValidation.getTenantValidation(tenant_id);
    await tenantValidation.getBranchValidation(branch_id);
    const results = await loanService.getAllLoanDetailsByTenantIdAndBranchId(
      Number(tenant_id),
      branch_id,
    );
    logger.info("getAllLoanByTenantId Fetch Successfully");
    res.status(200).send({ success: true, data: results });
  } catch (err) {
    next(err);
  }
};

const getAllLoanByTenantIdAndLoanStatusPending = async (req, res, next) => {
  const { tenant_id } = req.params;
  try {
    await tenantValidation.getTenantValidation(tenant_id);
    const results = await loanService.getAllLoanByTenantIdAndLoanStatusPending(
      Number(tenant_id),
    );
    logger.info("getAllLoanByTenantIdAndLoanStatusPending Fetch Successfully");
    res.status(200).send({ success: true, data: results });
  } catch (err) {
    next(err);
  }
};
const getAllLoanByTenantIdAndLoanStatusApprovedOrRejected = async (
  req,
  res,
  next,
) => {
  const { tenant_id } = req.params;
  try {
    await tenantValidation.getTenantValidation(tenant_id);
    const results =
      await loanService.getAllLoanByTenantIdAndLoanStatusApprovedOrRejected(
        Number(tenant_id),
      );
    logger.info(
      "getAllLoanByTenantIdAndLoanStatusApprovedOrRejected Fetch Successfully",
    );
    res.status(200).send({ success: true, data: results });
  } catch (err) {
    next(err);
  }
};
const getAllLoanByTenantIdAndBranchIdAndLoanStatusApprovedOrRejected = async (
  req,
  res,
  next,
) => {
  const { tenant_id, branch_id } = req.params;
  try {
    await tenantValidation.getTenantValidation(tenant_id);
    const results =
      await loanService.getAllLoanByTenantIdAndBranchIdAndLoanStatusApprovedOrRejected(
        Number(tenant_id),
        branch_id,
      );
    logger.info(
      "getAllLoanByTenantIdAndBranchIdAndLoanStatusApprovedOrRejected Fetch Successfully",
    );
    res.status(200).send({ success: true, data: results });
  } catch (err) {
    next(err);
  }
};
const getLoanApprovalByTenantIdAndBranchIdAndLoanIdAndLoanStatusApprovedOrRejected =
  async (req, res, next) => {
    const { tenant_id, branch_id, loan_id } = req.params;
    try {
      await tenantValidation.getTenantValidation(tenant_id);
      const results =
        await loanService.getLoanApprovalByTenantIdAndBranchIdAndLoanIdAndLoanStatusApprovedOrRejected(
          Number(tenant_id),
          branch_id,
          loan_id,
        );
      logger.info(
        "getLoanApprovalByTenantIdAndBranchIdAndLoanIdAndLoanStatusApprovedOrRejected Fetch Successfully",
      );
      res.status(200).send({ success: true, data: results });
    } catch (err) {
      next(err);
    }
  };

const getAllLoanByTenantIdAndBranchId = async (req, res, next) => {
  const { tenant_id, branch_id } = req.params;
  try {
    await tenantValidation.getTenantValidation(tenant_id);
    await branchValidation.getBranchValidation(branch_id);
    const results = await loanService.getAllLoanByTenantIdAndBranchId(
      Number(tenant_id),
      Number(branch_id),
    );
    logger.info("getAllLoanByTenantIdAndBranchId Fetch Successfully");
    res.status(200).send({ success: true, data: serializeBigInt(results) });
  } catch (err) {
    next(err);
  }
};

const getAllLoanBillDetailsByTenantIdAndBranchIdAndLoanId = async (
  req,
  res,
  next,
) => {
  const { tenant_id, branch_id, loan_id } = req.params;
  try {
    await tenantValidation.getTenantValidation(tenant_id);
    await branchValidation.getBranchValidation(branch_id);
    await loanValidation.getLoanValidation(loan_id);
    const results =
      await loanService.getAllLoanBillDetailsByTenantIdAndBranchIdAndLoanId(
        Number(tenant_id),
        Number(branch_id),
        Number(loan_id),
      );
    logger.info(
      "getAllLoanDetailsByTenantIdAndBranchIdAndLoanId Fetch Successfully",
    );
    res.status(200).send({ success: true, data: results });
  } catch (err) {
    next(err);
  }
};

const getAllLoanByTenantIdAndBranchIdAndStatusApproved = async (
  req,
  res,
  next,
) => {
  const { tenant_id, branch_id } = req.params;
  try {
    await tenantValidation.getTenantValidation(tenant_id);
    await tenantValidation.getBranchValidation(branch_id);
    const results =
      await paymentService.getAllLoanByTenantIdAndBranchIdAndStatusApproved(
        Number(tenant_id),
        Number(branch_id),
      );
    logger.info(
      "getAllLoanByTenantIdAndBranchIdAndStatusApproved Fetch Successfully",
    );
    res.status(200).send({ success: true, data: results });
  } catch (err) {
    next(err);
  }
};

const getAllLoanByTenantIdAndStatusApproved = async (req, res, next) => {
  const { tenant_id } = req.params;
  try {
    await tenantValidation.getTenantValidation(tenant_id);
    const results = await paymentService.getAllLoanByTenantIdAndStatusApproved(
      Number(tenant_id),
    );
    logger.info("getAllLoanByTenantIdAndStatusApproved Fetch Successfully");
    res.status(200).send({ success: true, data: results });
  } catch (err) {
    next(err);
  }
};

const getAllLoanByUserId = async (req, res, next) => {
  const { user_id } = req.params;
  try {
    await userValidation.getUserValidation(tenant_id);
    const results = await loanService.getAllLoanByUserId(user_id);
    logger.info("getAllLoanByUserId Fetch Successfully");
    res.status(200).send({ success: true, data: results });
  } catch (err) {
    next(err);
  }
};

const getAllLoanByCustomerId = async (req, res, next) => {
  const { customer_id } = req.params;
  try {
    if (!customer_id) throw new AppError("CustomerId is required", 400);
    // The URL has no tenant_id, so TenantGuard can't check it. Make sure this
    // customer belongs to the caller's tenant/branch (404 otherwise).
    await assertOwnership(req, "customer", "customer_id", customer_id);
    const results = await loanService.getAllLoanByCustomerId(customer_id);
    logger.info("getAllLoanByCustomerId Fetch Successfully");
    res.status(200).send({ success: true, data: results });
  } catch (err) {
    next(err);
  }
};

const getLoanAndBranchByCustomerIdAndTenantId = async (req, res, next) => {
  const { tenant_id, customer_id } = req.params;
  try {
    await tenantValidation.getTenantValidation(tenant_id);
    await customerValidation.getCustomerValidation(customer_id);
    const results = await loanService.getLoanAndBranchByCustomerIdAndTenantId(
      tenant_id,
      customer_id,
    );
    logger.info("getLoanAndBranchByCustomerIdAndTenantId Fetch Successfully");
    //console.log(results)
    res.status(200).send({ success: true, data: results });
  } catch (err) {
    next(err);
  }
};

const getLoan = async (req, res, next) => {
  const { loan_id } = req.params;
  try {
    await loanValidation.getLoanValidation(loan_id);
    const results = await loanService.getLoan(loan_id);
    logger.info("getLoan Fetch Successfully");
    res.status(200).send({ success: true, data: results });
  } catch (err) {
    next(err);
  }
};

const getLoanByTenantId = async (req, res, next) => {
  const { tenant_id, loan_id } = req.params;
  try {
    await tenantValidation.getTenantValidation(tenant_id);
    await loanValidation.getLoanValidation(loan_id);
    const results = await loanService.getLoanByTenantId(
      Number(tenant_id),
      Number(loan_id),
    );
    logger.info("getLoanByTenantId Fetch Successfully");
    res.status(200).send({ success: true, data: results });
  } catch (err) {
    next(err);
  }
};
const getAllLoanPendingByTenantIdAndBranchId = async (req, res, next) => {
  const { tenant_id, branch_id } = req.params;
  try {
    await tenantValidation.getTenantValidation(tenant_id);
    await tenantValidation.getBranchValidation(branch_id);
    const results = await loanService.getAllLoanPendingByTenantIdAndBranchId(
      Number(tenant_id),
      Number(branch_id),
    );
    logger.info("getLoanByTenantId Fetch Successfully");
    res.status(200).send({ success: true, data: results });
  } catch (err) {
    next(err);
  }
};

const getLoanByTenantIdAndBranchId = async (req, res, next) => {
  const { tenant_id, branch_id, loan_id } = req.params;
  try {
    await tenantValidation.getTenantValidation(tenant_id);
    await loanValidation.getLoanValidation(loan_id);
    const results = await loanService.getLoanByTenantIdAndBranchId(
      Number(tenant_id),
      Number(branch_id),
      Number(loan_id),
    );
    logger.info("getLoanByTenantIdAndBranchId Fetch Successfully");
    res.status(200).send({ success: true, data: results });
  } catch (err) {
    next(err);
  }
};
const getLoanByTenantIdAndBranchIdAndLoanId = async (req, res, next) => {
  const { tenant_id, branch_id, loan_id } = req.params;
  try {
    await tenantValidation.getTenantValidation(tenant_id);
    await tenantValidation.getBranchValidation(tenant_id);
    await loanValidation.getLoanValidation(loan_id);
    const results = await loanService.getLoanByTenantIdAndBranchIdAndLoanId(
      Number(tenant_id),
      Number(branch_id),
      Number(loan_id),
    );
    logger.info("getLoanByTenantIdAndBranchIdAndLoanId Fetch Successfully");
    res.status(200).send({ success: true, data: results });
  } catch (err) {
    next(err);
  }
};

const getLoanApprovalByTenantId = async (req, res, next) => {
  const { tenant_id, loan_id } = req.params;
  // console.log(tenant_id, loan_id);
  try {
    await tenantValidation.getTenantValidation(tenant_id);
    await loanValidation.getLoanValidation(loan_id);
    const results = await loanService.getLoanApprovalByTenantId(
      tenant_id,
      loan_id,
    );
    logger.info("getLoanApprovalByTenantId Fetch Successfully");
    res.status(200).send({ success: true, data: results });
  } catch (err) {
    next(err);
  }
};

const getAllDataByCustomerIdAndLoanId = async (req, res, next) => {
  const { tenant_id, branch_id, loan_id, customer_id } = req.params;
  const details = req.body;
  // console.log(tenant_id,branch_id,loan_id,customer_id);
  try {
    await tenantValidation.getTenantValidation(tenant_id);
    await branchValidation.getBranchValidation(branch_id);
    await customerValidation.getCustomerValidation(customer_id);
    await loanValidation.getLoanValidation(loan_id);
    const results = await loanService.getAllDataByCustomerIdAndLoanId(
      tenant_id,
      branch_id,
      customer_id,
      loan_id,
    );
    logger.info("getAllDataByCustomerIdAndLoanId Fetch Successfully");
    res.status(200).send({ success: true, data: results });
  } catch (err) {
    next(err);
  }
};

const getLoanApprovalByTenantIdAndBranchIdAndLoanId = async (
  req,
  res,
  next,
) => {
  const { tenant_id, branch_id, loan_id } = req.params;
  // console.log(tenant_id, loan_id);
  try {
    await tenantValidation.getTenantValidation(tenant_id);
    await tenantValidation.getBranchValidation(branch_id);
    await loanValidation.getLoanValidation(loan_id);

    // const loan=await loanService.getLoanByTenantIdAndBranchIdAndLoanId(tenant_id,branch_id,loan_id)

    // console.log('Lonaannnn',loan)

    // let result=null;

    // if(loan?.[0]?.payment_type==='E'){
    //   result=await loanService.getEMILoanDetails(tenant_id,branch_id,loan_id)
    // }
    // else{
    //   result=await loanService.getBulletPaymentLoanDetails(tenant_id,branch_id,loan_id)
    // }
    const result =
      await loanService.getLoanApprovalByTenantIdAndBranchIdAndLoanId(
        tenant_id,
        branch_id,
        loan_id,
      );
    logger.info(
      "getLoanApprovalByTenantIdAndBranchIdAndLoanId Fetch Successfully",
    );
    res.status(200).send({ success: true, data: result });
  } catch (err) {
    next(err);
  }
};

const updateLoan = async (req, res, next) => {
  const { loan_id } = req.params;
  const details = req.body;
  // console.log('controller',loan_id,details)
  // let monthly_due=addMonthsToDate(details.loan_date.toString(),1)
  // console.log(details.loan_date,monthly_due)
  // let monthly_due=calculateEMI(details.loan_amount,details.interest_rate,details.loan_tenure)
  try {
    // ✅ Extract session ID from cookies
    const sessionId =
      req.cookies?.session_id ||
      req.session?.id ||
      req.headers["x-session-id"] ||
      null;

    const auditContext = {
      username: req.user?.username || req.username || "SYSTEM",
      ipAddress:
        req.headers["x-forwarded-for"]?.split(",")[0]?.trim() ||
        req.ip ||
        req.connection?.remoteAddress ||
        null,
      userAgent: req.headers["user-agent"] || null,
      sessionId: sessionId, // ✅ From cookies
      remarks: `Payment ${loan_id} Updated`,
    };
    await loanValidation.updateLoanValidation(loan_id, details);
    await loanService.updateLoan(loan_id, details, auditContext);
    logger.info("Loan Updated Successfully");
    res
      .status(200)
      .send({ success: true, loan_id, data: "Loan Updated Successfully" });
  } catch (err) {
    next(err);
  }
};

const updateComplete = async (req, res, next) => {
  try {
    let loanData = req.body.loanData;

    // Parse loanData if string
    if (loanData && typeof loanData === "string") {
      try {
        loanData = JSON.parse(loanData);
      } catch (err) {
        return res.status(400).json({
          success: false,
          error: "Invalid loanData JSON",
        });
      }
    }

    // Extract loan_id
    const loanId = loanData?.loan_id || req.params.loan_id || req.body.loan_id;

    if (!loanId) {
      return res.status(400).json({
        success: false,
        error: "loan_id is required",
      });
    }

    req.body.loanData = loanData;

    // Session ID
    const sessionId =
      req.cookies?.session_id ||
      req.session?.id ||
      req.headers["x-session-id"] ||
      null;

    // Audit context
    const auditContext = {
      username: req.user?.username || req.username || "SYSTEM",
      ipAddress:
        req.headers["x-forwarded-for"]?.split(",")[0]?.trim() ||
        req.socket?.remoteAddress ||
        req.ip ||
        null,
      userAgent: req.headers["user-agent"] || null,
      sessionId,
      remarks: `GoldLoan ${loanId} Updated`,
    };

    const result = await loanService.updateComplete(
      loanId,
      req.body,
      {
        goldProcessingData: req.goldProcessingData,
        documentProcessingData: req.documentProcessingData,
      },
      auditContext, // ✅ Correct 4th argument
    );

    logger.info("✅ Loan Updated Successfully", {
      loanId,
      username: auditContext.username,
      ip: auditContext.ipAddress,
    });

    return res.status(200).json({
      success: true,
      loan_id: loanId,
      data: result,
    });
  } catch (err) {
    logger.error("❌ Update Complete Error:", {
      error: err.message,
      stack: err.stack,
    });

    next(err);
  }
};

const updateLoanStatusAndLoanDateByLoanId = async (req, res, next) => {
  const { loan_id } = req.params;
  const details = req.body;
  try {
    // ✅ Extract session ID from cookies
    const sessionId =
      req.cookies?.session_id ||
      req.session?.id ||
      req.headers["x-session-id"] ||
      null;

    // console.log("USER:", req.user, req.username);

    const auditContext = {
      username: req.user?.username || req.username || "SYSTEM",
      ipAddress:
        req.headers["x-forwarded-for"]?.split(",")[0]?.trim() ||
        req.ip ||
        req.connection?.remoteAddress ||
        null,
      userAgent: req.headers["user-agent"] || null,
      sessionId: sessionId, // ✅ From cookies
      remarks: `Payment ${loan_id} updated`,
    };
    await loanValidation.updateLoanStatusAndLoanDateValidation(
      loan_id,
      details,
    );
    await loanService.updateLoanStatusAndLoanDateByLoanId(
      loan_id,
      details,
      auditContext,
    );
    logger.info("Loan Updated Successfully");
    res.status(200).send({ success: true, data: "Loan Updated Successfully" });
  } catch (err) {
    next(err);
  }
};

const deleteLoan = async (req, res, next) => {
  const { loan_id } = req.params;

  try {
    // ✅ Extract session ID from cookies
    const sessionId =
      req.cookies?.session_id ||
      req.session?.id ||
      req.headers["x-session-id"] ||
      null;

    const auditContext = {
      username: req.user?.username || req.username || "SYSTEM",
      ipAddress:
        req.headers["x-forwarded-for"]?.split(",")[0]?.trim() ||
        req.ip ||
        req.connection?.remoteAddress ||
        null,
      userAgent: req.headers["user-agent"] || null,
      sessionId: sessionId, // ✅ From cookies
      remarks: `Payment ${loan_id} deleted`,
    };
    await loanValidation.deleteLoanValidation(loan_id);
    await loanService.deleteLoan(loan_id, auditContext, {
      tenant_id: req.scopedTenantId ?? req.tenant_id,
      branch_id: req.scopedBranchId ?? req.branch_id,
      deleted_by: req.user?.username || req.username || "SYSTEM",
    });
    logger.info("Loan Deleted Successfully");
    res.status(200).send({ success: true, data: "Loan Deleted Successfully" });
  } catch (err) {
    next(err);
  }
};

const deleteLoanGoldByGoldId = async (req, res, next) => {
  const { loan_id, gold_id } = req.params;

  try {
    await loanValidation.deleteLoanGoldByGoldId(gold_id);
    await loanGoldService.deleteGoldFromLoan(loan_id, gold_id);
    res
      .status(200)
      .send({ success: true, data: "GoldId Deleted From LoanId Successfully" });
  } catch (err) {
    next(err);
  }
};
const runDailyInterestUpdateBySpecifiedController = async (req, res, next) => {
  const tenant_id = req.session.tenant_id;
  const { branch_id, loan_id } = req.body;

  // console.log(tenant_id,branch_id,loan_id)

  try {
    await runDailyInterestUpdateInstant(tenant_id, branch_id, loan_id);
    res.status(200).send({
      success: true,
      data: "RunDailyInterestUpdateFiltered Successfully",
    });
  } catch (err) {
    next(err);
  }
};
const runDailyInterestUpdateBySpecifiedController2 = async (req, res, next) => {
  const tenant_id = req.session.tenant_id;
  const { branch_id, loan_id } = req.body;

  // console.log(tenant_id,branch_id,loan_id)

  try {
    await runDailyInterestUpdateInstant2(tenant_id, branch_id, loan_id);
    res
      .status(200)
      .send({ success: true, data: "LoanInterst Changed Successfully" });
  } catch (err) {
    next(err);
  }
};


/**
 * GET /v1/loans/register
 *
 * Paged loan register with each loan's current state — repaid, gold held,
 * days past due — not just its unchanging terms. Scope from the session.
 */
const loanRegister = async (req, res, next) => {
  try {
    const result = await getLoanRegister(
      {
        tenant_id: req.scopedTenantId || req.tenant_id,
        branch_id: req.scopedBranchId || req.branch_id || null,
      },
      req.query,
    );
    res.status(200).send(result);
  } catch (err) {
    next(err);
  }
};


/**
 * GET /v1/loans/:loan_id/dossier
 *
 * Everything an approval decision rests on: the itemised gold, the appraisal,
 * the advance against it, and the borrower's history. One call so the figures
 * cannot disagree with each other.
 */
const approvalDossier = async (req, res, next) => {
  try {
    const data = await getApprovalDossier(
      {
        tenant_id: req.scopedTenantId || req.tenant_id,
        branch_id: req.scopedBranchId || req.branch_id || null,
      },
      req.params.loan_id,
    );
    if (!data) {
      return res.status(404).send({ success: false, message: "Loan not found" });
    }
    res.status(200).send({ success: true, data });
  } catch (err) {
    next(err);
  }
};


/**
 * GET /v1/loans/collections
 *
 * The day's collection work, most overdue first. Open loans only — a settled
 * loan cannot take a payment and has no place in this queue.
 */
const collectionSheet = async (req, res, next) => {
  try {
    const result = await getCollectionSheet(
      {
        tenant_id: req.scopedTenantId || req.tenant_id,
        branch_id: req.scopedBranchId || req.branch_id || null,
      },
      req.query,
    );
    res.status(200).send(result);
  } catch (err) {
    next(err);
  }
};


/**
 * GET /v1/loans/:loan_id/dues
 *
 * The authoritative amount for one loan, plus its receipt history. The
 * collection sheet's figure is an estimate for sorting; this is what a receipt
 * is written from.
 */
const loanDues = async (req, res, next) => {
  try {
    const data = await getLoanDues(
      {
        tenant_id: req.scopedTenantId || req.tenant_id,
        branch_id: req.scopedBranchId || req.branch_id || null,
      },
      req.params.loan_id,
    );
    if (!data) return res.status(404).send({ success: false, message: "Loan not found" });
    res.status(200).send({ success: true, data });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  loanDues,
  collectionSheet,
  approvalDossier,
  loanRegister,
  quoteLoan,
  addLoan,
  addGoldLoanDocument,
  getAllLoan,
  getLoan,
  updateLoan,
  deleteLoan,
  getAllLoanByUserId,
  getAllLoanByTenantId,
  getAllLoanByCustomerId,
  deleteLoanGoldByGoldId,
  getLoanApprovalByTenantId,
  getLoanByTenantId,
  getLoanByTenantIdAndBranchId,
  getAllLoanByTenantIdAndBranchId,
  getLoanApprovalByTenantIdAndBranchIdAndLoanId,
  getAllLoanByTenantIdAndBranchIdAndStatusApproved,
  getAllLoanByTenantIdAndStatusApproved,
  getAllLoanByTenantIdAndLoanStatusPending,
  getAllLoanByTenantIdAndBranchIdAndLoanStatusApprovedOrRejected,
  getAllLoanByTenantIdAndLoanStatusApprovedOrRejected,
  getLoanApprovalByTenantIdAndBranchIdAndLoanIdAndLoanStatusApprovedOrRejected,
  updateLoanStatusAndLoanDateByLoanId,
  getLoanAndBranchByCustomerIdAndTenantId,
  getLoanByTenantIdAndBranchIdAndLoanId,
  getAllLoanPendingByTenantIdAndBranchId,
  getAllLoanDetailsByTenantIdAndBranchId,
  getAllLoanDetailsByTenantId,
  getNomineeByAadharNumberAndTenantId,
  getAllLoanBillDetailsByTenantIdAndBranchIdAndLoanId,
  getAllDataByCustomerIdAndLoanId,
  runDailyInterestUpdateBySpecifiedController,
  runDailyInterestUpdateBySpecifiedController2,
  updateComplete,
};

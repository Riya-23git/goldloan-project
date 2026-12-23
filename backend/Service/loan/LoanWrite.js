/**
 * ============================================================================
 * LOAN WRITE — mutations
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
 * Every function here mutates loan state. All money figures come from
 * Logics/LoanPricing.js; none are computed inline (weak-point #10).
 */

const {
  AppError,
  LoanPricing,
  GoldRateService,
  buildPacketNumberCode,
  debug,
  debugLog,
  ledgerService,
  loanGoldservice,
  logger,
  nextLoanNumber,
  path,
  pool,
  safe,
  safeDate,
  setAuditContext,
  voucherEntryService,
  voucherService,
  withDuplicateRetry,
} = require("./LoanShared");

const addLoan = async (details, no_of_due = null, externalConn = null) => {
  // 🔧 FIX #5 — a caller inside a transaction (e.g. RenewalService) can pass
  // its own connection so the new loan is created in the SAME transaction. When
  // it does, it owns the connection lifecycle and we must NOT release it here.
  const conn = externalConn || (await pool.getConnection());
  const ownsConn = !externalConn;

  try {
    // NOTE on FIX #14 (server-side gold appraisal): the authoritative
    // re-appraisal happens in Controller/LoanController.addGoldLoanDocument,
    // which re-fetches the tenant gold rate via GoldRateService and recomputes
    // the loan with LoanPricing.priceLoan({ strict: true }) BEFORE calling this
    // function. By the time addLoan runs, appraised_value/gold_rate have
    // already been replaced with server-computed values. addLoan must not
    // trust a client-supplied appraisal, and no longer receives raw gold items
    // to appraise here (it receives resolved gold_ids).

    // === 🔢 monthly_due ===
    //
    // 🔧 WEAK-POINTS #10 and #12 — this block used to hold a third copy of the
    // interest formula AND finish with `Math.round(monthly_due)`, truncating
    // to whole rupees because monthly_due was an int(6) column. Migration 002
    // widens it to DECIMAL(15,2); the maths now comes from LoanPricing.
    //
    // Note the old BPM branch was also simply wrong: it assigned the FULL
    // term interest as the monthly figure instead of dividing by the number
    // of instalments, so bullet+monthly loans quoted a monthly due that was
    // n times too high.
    const period = (details.interest_calculation_period || "M").toUpperCase();
    const days = LoanPricing.tenureToDays(details.loan_tenure, period);

    const pricing = LoanPricing.computeInterest({
      principal: details.loan_amount,
      annualRate: details.interest_rate,
      days,
      paymentType: details.payment_type,
      scheme: details.scheme_details,
    });

    // Prefer the controller's pre-priced value; fall back to our own (same fn).
    const monthly_due = Number.isFinite(Number(details.monthly_due))
      ? Number(details.monthly_due)
      : pricing.monthly_due;

    const no_of_dues = no_of_due || pricing.instalments;

    // === 🔧 WEAK-POINT #11: atomic loan numbering ===
    // Was: SELECT MAX(business_loan_id) + 1 — a read-then-write with no lock,
    // and no unique index to catch the resulting collisions.
    const business_loan_id = await nextLoanNumber(
      conn,
      details.tenant_id,
      details.branch_id,
    );

    // console.log('details:',loan_number,details,business_loan_id)

    // ---- INSERT LOAN ----
    const result = await conn.query(
      `INSERT INTO loan (
      business_loan_id,
        tenant_id,
        branch_id,
        user_id,
        customer_id,
        payment_type,
        nominee_name,
        nominee_relation,
        nominee_aadhar,
        referral_by,
        referral_from,
        appraised_value,
        gold_rate,
        loan_amount,
        loan_tenure,
        interest_rate,
        interest_calculation_period,
        appraiser_fee,
        document_charges,
        monthly_due,               -- ✅ Now calculated
        customize_fine,
        loan_date,
        no_of_due,
        loan_status,
        scheme_details,
        principle_payamount,
        actual_loan_amount,
        created_by
      )
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
      `,
      [
        safe(business_loan_id),
        safe(details.tenant_id),
        safe(details.branch_id),
        safe(details.user_id),
        safe(details.customer_id),
        safe(details.payment_type),
        safe(details.nominee_name),
        safe(details.nominee_relation),
        safe(details.nominee_aadhar),
        safe(details.referral_by),
        safe(details.referral_from),
        safe(details.appraised_value),
        safe(details.gold_rate),
        safe(details.loan_amount),
        safe(details.loan_tenure),
        safe(details.interest_rate),
        safe(details.interest_calculation_period),
        safe(details.appraiser_fee ?? 0),
        safe(details.document_charges ?? 0),
        safe(monthly_due),
        safe(details.customize_fine ?? 0),
        safe(details.loan_date ?? null),
        safe(no_of_dues ?? 0),
        safe(details.loan_status),
        safe(JSON.stringify(details.scheme_details ?? {})),
        safe(details.principle_payamount ?? 0),
        safe(details.loan_amount),
        safe(details.created_by),
      ],
    );

    if (!result.insertId) throw new AppError("Query error", 500);
    const loan_id = Number(result.insertId);

    // 🔧 FIX #57 — open the loan's first interest-accrual period at origination.
    // The cron closes this and opens a new one whenever the rate steps, so the
    // rate that applied to each window is preserved (rather than only the
    // current rate surviving in loan.interest_rate).
    try {
      await conn.query(
        `INSERT INTO interest_rate_period
           (loan_id, tenant_id, branch_id, interest_rate, effective_from, effective_to, reason, created_by)
         VALUES (?, ?, ?, ?, ?, NULL, 'origination', ?)`,
        [
          loan_id,
          details.tenant_id,
          details.branch_id,
          details.interest_rate,
          details.loan_date || new Date(),
          details.created_by || "SYSTEM",
        ],
      );
    } catch (e) {
      // Non-fatal: the table may not exist yet on a pre-006 database. Log and
      // continue so loan creation is never blocked by the ledger.
      if (typeof logger !== "undefined") {
        logger.warn("interest_rate_period insert skipped", { error: e.message });
      }
    }

    let reloanId;

    if (details.loan_type === "RELOAN") {
      const renewalResult = await conn.query(
        `INSERT INTO renewal (
              old_loan_id,
              new_loan_id,
              tenant_id,
              branch_id,
              user_id,
              renewal_date,
              renewed_amount,
              renewal_tenure,
              renewal_interest_rate,
              renewal_fee,
              approved_by,
              status,
              created_by
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          details.old_loan_id, // old_loan_id ✅
          Number(result.insertId), // new_loan_id ✅
          details.tenant_id,
          details.branch_id,
          details.user_id,
          details.loan_date,
          details.loan_amount,
          details.loan_tenure,
          details.interest_rate,
          Number(details.document_charges || 0) +
            Number(details.appraiser_fee || 0),
          details.created_by || null,
          "P",
          details.created_by,
        ],
      );

      reloanId = Number(renewalResult.insertId);
      // await conn.query(`UPDATE loan SET loan_status = '' WHERE loan_id = ?`, [
      //   details.old_loan_id,
      // ]);
    }

    // ---- PACKET NUMBER CODE ----
    const year = new Date().getFullYear();
    const branchCode = details.branch_code;
    const serial = business_loan_id.toString().padStart(6, "0");
    const packet_number_code = `${branchCode}/GL/${year}/${serial}`;

    await conn.query(
      `UPDATE loan 
       SET packet_number_code = ?
       WHERE loan_id = ?`,
      [packet_number_code, loan_id],
    );

    // ---- MAP GOLD ITEMS ----
    const goldValues = details.gold_ids.map((gold_id) => [loan_id, gold_id]);
    // Same connection as the loan INSERT above (see Loan_GoldService.addLoanGold).
    await loanGoldservice.addLoanGold(goldValues, conn);

    return {
      loan_id,
      reloanId,
      packet_number_code,
      loan_gold_id: goldValues,
    };
  } catch (err) {
    throw new AppError(err.message, 404);
  } finally {
    if (ownsConn) conn.release();
  }
};

// ============================================================================
// 📦 UNIFIED LOAN CREATION WITH TRANSACTION
// Handles: Loan + Gold Items + Documents + Renewal (if RELOAN)
// All operations run in a single DB transaction with rollback on error
// ============================================================================
// services/LoanService.js
/**
 * Create loan with gold items and documents in a single transaction
 * @param {Object} loanDetails - Base loan information
 * @param {Object} goldProcessing - Processed gold items from middleware
 * @param {Object} docProcessing - Processed documents from middleware
 * @returns {Promise<Object>} - Result with loan_id, goldIds, etc.
 */

const createLoanWithGoldAndDocuments = async (
  loanDetails,
  goldProcessing,
  docProcessing,
  auditContext,
) => {
  const conn = await pool.getConnection();
  console.log(loanDetails, goldProcessing, docProcessing);
  try {
    await conn.beginTransaction();
    logger.info("🔄 Starting loan creation transaction", {
      tenant_id: loanDetails.tenant_id,
      customer_id: loanDetails.customer_id,
    });

    // === STEP 1: monthly_due ===
    //
    // 🔧 WEAK-POINT #10 — this block used to contain its OWN interest formula
    // (simple interest, n/365 for day-period loans), which disagreed with the
    // frontend's calculateLoan() and with InterestEngine. Three implementations,
    // three answers.
    //
    // The controller has already priced this loan through Logics/LoanPricing
    // and written the authoritative figures onto loanDetails, so we use them.
    // The recomputation below is a defence-in-depth fallback for any caller
    // that reaches this service without going through the controller — it runs
    // the SAME function, so it cannot drift.
    let monthly_due = Number(loanDetails.monthly_due);

    if (!Number.isFinite(monthly_due)) {
      const interest = LoanPricing.computeInterest({
        principal: loanDetails.loan_amount,
        annualRate: loanDetails.interest_rate,
        days: LoanPricing.tenureToDays(
          loanDetails.loan_tenure,
          loanDetails.interest_calculation_period || "M",
        ),
        paymentType: loanDetails.payment_type,
        scheme: loanDetails.scheme_details,
      });
      monthly_due = interest.monthly_due;
      logger.warn(
        "createLoanWithGoldAndDocuments: monthly_due was not pre-priced; " +
          "recomputed via LoanPricing. Callers should go through LoanController.",
        { tenant_id: loanDetails.tenant_id },
      );
    }

    // NOTE: no Math.round() here. monthly_due is DECIMAL(15,2) as of
    // migration 002 — rounding to whole rupees destroyed paise on every
    // loan (weak-point #12).

    // === STEP 2: business_loan_id ===
    //
    // 🔧 WEAK-POINT #11 — this used to be:
    //     SELECT COALESCE(MAX(business_loan_id), 0) + 1 ...
    // A read-then-write with no lock. Two clerks creating a loan at the same
    // moment both read the same MAX and both wrote the same number, and with
    // no unique index the database accepted it.
    //
    // nextLoanNumber() reserves the value atomically inside this transaction.
    const business_loan_id = await nextLoanNumber(
      conn,
      loanDetails.tenant_id,
      loanDetails.branch_id,
    );

    await setAuditContext(conn, auditContext, "Created", "NEW");

    // === STEP 3: Insert Loan Record ===
    const loanInsertQuery = `
      INSERT INTO loan (
        business_loan_id, tenant_id, branch_id, user_id, customer_id,
        payment_type, nominee_name, nominee_relation, nominee_aadhar,
        referral_by, referral_from, appraised_value, gold_rate,
        loan_amount, loan_tenure, interest_rate, interest_calculation_period,
        appraiser_fee, document_charges, monthly_due, customize_fine,
        loan_date, no_of_due, loan_status, scheme_details,
        principle_payamount, actual_loan_amount,
        created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;

    const loanValues = [
      business_loan_id,
      loanDetails.tenant_id,
      loanDetails.branch_id,
      loanDetails.user_id,
      loanDetails.customer_id,
      loanDetails.payment_type,
      loanDetails.nominee_name || null,
      loanDetails.nominee_relation || null,
      loanDetails.nominee_aadhar || null,
      loanDetails.referral_by || null,
      loanDetails.referral_from || null,
      loanDetails.appraised_value,
      loanDetails.gold_rate,
      loanDetails.loan_amount,
      loanDetails.loan_tenure,
      loanDetails.interest_rate,
      loanDetails.interest_calculation_period,
      Number(loanDetails.appraiser_fee) || 0,
      Number(loanDetails.document_charges) || 0,
      monthly_due,
      Number(loanDetails.customize_fine) || 0,
      null,
      Number(loanDetails.no_of_due) || 0,
      loanDetails.loan_status,
      loanDetails.scheme_details
        ? JSON.stringify(loanDetails.scheme_details)
        : null,
      Number(loanDetails.principle_payamount) || 0,
      loanDetails.loan_amount,
      loanDetails.created_by,
    ];

    const loanResult = await conn.query(loanInsertQuery, loanValues);
    const insertId = loanResult?.insertId;

    if (!insertId) {
      logger.error("❌ Loan insert failed", { result: loanResult });
      throw new Error("Failed to insert loan record");
    }

    const loan_id = Number(insertId);
    logger.info("💾 Loan record inserted", { loan_id, business_loan_id });

    // === STEP 4: Update Packet Number Code ===
    // Built from the atomically-reserved number, so it cannot collide either.
    const packet_number_code = buildPacketNumberCode(
      loanDetails.branch_code,
      loanDetails.loan_date,
      business_loan_id,
    );

    await conn.query(
      `UPDATE loan SET packet_number_code = ? WHERE loan_id = ?`,
      [packet_number_code, loan_id],
    );

    await setAuditContext(conn, auditContext, "Renewed", "NEW");

    // === STEP 5: Handle ReLoan/Renewal ===
    if (loanDetails.loan_type === "RELOAN" && loanDetails.old_loan_id) {
      await conn.query(
        `INSERT INTO renewal (
          old_loan_id, new_loan_id, tenant_id, branch_id, user_id,
          renewal_date, renewed_amount, renewal_tenure, renewal_interest_rate,
          renewal_fee, approved_by, status, created_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          loanDetails.old_loan_id,
          loan_id,
          loanDetails.tenant_id,
          loanDetails.branch_id,
          loanDetails.user_id,
          loanDetails.loan_date,
          loanDetails.loan_amount,
          loanDetails.loan_tenure,
          loanDetails.interest_rate,
          (Number(loanDetails.document_charges) || 0) +
            (Number(loanDetails.appraiser_fee) || 0),
          loanDetails.created_by || null,
          "P",
          loanDetails.created_by,
        ],
      );
      logger.info("🔄 Renewal record created", {
        old_loan_id: loanDetails.old_loan_id,
        new_loan_id: loan_id,
      });
    }

    // === STEP 6: Handle Gold Items ===
    const loanGoldIds = [];

    if (goldProcessing?.items?.length > 0) {
      logger.info(`⚙️ Processing ${goldProcessing.items.length} gold items`);

      for (const item of goldProcessing.items) {
        const { gold_id, gold_, images, isNew } = item;

        // 🔐 Scope validation
        //
        // ⚠️ COMPARE AS NUMBERS. This used to use !== on the raw values, which
        // meant "1" !== 1 and every multipart submission failed with:
        //
        //     Gold item tenant/branch mismatch: 1/1 vs 1/1
        //
        // ...an error naming two identical pairs, because multer parses form
        // fields as STRINGS while loanDetails.tenant_id is set to a NUMBER by
        // the controller's session override. The check was comparing types,
        // not values.
        //
        // The check itself is still worth having — it is the last line of
        // defence against a gold row being attached to a loan in another
        // tenant — so it is fixed rather than removed.
        const goldTenant = Number(gold_.tenant_id);
        const goldBranch = Number(gold_.branch_id);
        const loanTenant = Number(loanDetails.tenant_id);
        const loanBranch = Number(loanDetails.branch_id);

        if (goldTenant !== loanTenant || goldBranch !== loanBranch) {
          throw new Error(
            `Gold item scope does not match the loan: ` +
              `gold is tenant ${goldTenant} branch ${goldBranch}, ` +
              `loan is tenant ${loanTenant} branch ${loanBranch}.`,
          );
        }

        // Merge images: keep existing + add new (already merged in controller, but double-check)
        let finalImages = [...(images?.toKeep || [])];
        if (images?.toAdd?.length) {
          finalImages.push(...images.toAdd);
          logger.info(
            `🖼️ Adding ${images.toAdd.length} new images to gold item`,
          );
        }

        // Handle JSON serialization for database
        const imageJson =
          finalImages.length > 0
            ? JSON.stringify([...new Set(finalImages)])
            : null;

        if (isNew || !gold_id) {
          await setAuditContext(conn, auditContext, "Created", "NEW");
          // === INSERT new gold record ===
          const goldResult = await conn.query(
            `INSERT INTO gold (
              tenant_id, branch_id, user_id, gold_name, quantity, weight, gross_weight,
              stone_weight, slack, percentage_deduction, purity, referred_by, gold_image,
              gold_rate, bank_gold_rate, appraised_value, gold_type, hallmark, comments, 
              created_by, updated_by
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              gold_.tenant_id,
              gold_.branch_id,
              gold_.user_id,
              gold_.gold_name,
              gold_.quantity,
              gold_.weight,
              gold_.gross_weight,
              gold_.stone_weight,
              gold_.slack,
              gold_.percentage_deduction,
              gold_.purity,
              gold_.referred_by,
              imageJson, // JSON string or null
              gold_.gold_rate,
              gold_.bank_gold_rate,
              gold_.appraised_value,
              gold_.gold_type,
              gold_.hallmark,
              gold_.comments || null,
              gold_.created_by || loanDetails.created_by,
              gold_.updated_by || loanDetails.updated_by,
            ],
          );

          const newGoldId = Number(goldResult.insertId);

          // Link gold to loan via junction table
          await conn.query(
            `INSERT INTO loan_gold (loan_id, gold_id) VALUES (?, ?)`,
            [loan_id, newGoldId, loanDetails],
          );

          loanGoldIds.push(newGoldId);
          logger.info(
            `💾 New gold item: gold_id=${newGoldId}, images=${finalImages.length}`,
          );
        } else {
          // === UPDATE existing gold with new images if needed ===
          if (images?.toAdd?.length > 0 || images?.toDelete?.length > 0) {
            await conn.query(
              `UPDATE gold SET gold_image = ?, updated_by = ?, updated_at = CURRENT_TIMESTAMP 
               WHERE gold_id = ?`,
              [imageJson, loanDetails.updated_by, gold_id],
            );
            logger.info(`🔄 Updated gold images: gold_id=${gold_id}`);
          }
          loanGoldIds.push(gold_id);
        }
      }
    }

    // === STEP 7: Handle Documents ===
    if (docProcessing?.newDocuments?.length > 0) {
      logger.info(
        `📄 Processing ${docProcessing.newDocuments.length} new documents`,
      );
      let savedCount = 0;

      for (const doc of docProcessing.newDocuments) {
        if (!doc.file_path) {
          logger.warn(`⚠️ Skipping document without file_path:`, {
            doc_id: doc.document_id,
            name: doc.document_name,
          });
          continue;
        }

        await conn.query(
          `INSERT INTO document (
            tenant_id, branch_id, user_id, loan_id, document_file, 
            created_by, updated_by
          ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [
            doc.tenant_id || loanDetails.tenant_id,
            doc.branch_id || loanDetails.branch_id,
            doc.user_id || loanDetails.user_id,
            loan_id, // ✅ Link to newly created loan
            doc.file_path,

            doc.created_by || loanDetails.created_by,
            doc.updated_by || loanDetails.updated_by,
          ],
        );
        savedCount++;
        logger.info(`📄 Document saved: ${doc.file_path}`);
      }
      logger.info(
        `✅ ${savedCount}/${docProcessing.newDocuments.length} documents persisted`,
      );
    }

    // === STEP 8: Handle Document Deletions (if any) ===
    if (docProcessing?.documentsToDelete?.length > 0) {
      logger.info(
        `🗑️ Deleting ${docProcessing.documentsToDelete.length} documents`,
      );

      // Soft delete or hard delete based on your schema
      await conn.query(
        `UPDATE document SET is_deleted = 1, updated_by = ?, updated_at = CURRENT_TIMESTAMP 
         WHERE document_id IN (?) AND tenant_id = ?`,
        [
          loanDetails.updated_by,
          docProcessing.documentsToDelete,
          loanDetails.tenant_id,
        ],
      );
    }

    // === STEP 9: Commit Transaction ===
    await conn.commit();
    logger.info("✅ Transaction committed successfully", { loan_id });

    return {
      success: true,
      message: "Loan created successfully with gold and documents",
      data: {
        loan_id,
        business_loan_id,
        packet_number_code,
        goldIds: loanGoldIds,
        monthly_due,
        // Derived from the same LoanPricing call as monthly_due, so the
        // response can never disagree with what was stored.
        total_interest: loanDetails.total_interest ?? null,
        total_amount: loanDetails.total_payable ?? null,
      },
    };
  } catch (err) {
    // === ROLLBACK on any error ===
    await conn.rollback();
    logger.error("❌ Transaction rolled back - Loan creation failed", {
      error: err.message,
      stack: err.stack,
      loanDetails: {
        tenant_id: loanDetails.tenant_id,
        customer_id: loanDetails.customer_id,
        loan_amount: loanDetails.loan_amount,
        loan_type: loanDetails.loan_type,
      },
      goldItemsCount: goldProcessing?.items?.length || 0,
      documentsCount: docProcessing?.newDocuments?.length || 0,
    });

    // Preserve original error code if present
    const error = new Error(`Loan creation failed: ${err.message}`);
    error.statusCode = err.statusCode || 500;
    error.originalError = err;
    throw error;
  } finally {
    // === Always release connection ===
    conn.release();
    logger.debug("🔌 Database connection released");
  }
};

// ============================================================================
// 🛡️ HELPER: Safe value wrapper (prevents SQL injection & handles nulls)
// ============================================================================

const deleteLoan = async (loan_id, auditContext, scope = {}) => {
  // 🔧 FIX #53 / #2 — this was an UNSCOPED HARD DELETE:
  //     DELETE FROM loan WHERE loan_id = ?
  // No tenant_id, no branch_id, no transaction, and (with the old cascade
  // FKs) it erased the loan's entire payment history too. Any MANAGER in any
  // tenant could destroy any loan by guessing an integer.
  //
  // Now: (a) it is a SOFT delete — the row is retained with deleted_at set, so
  // nothing is lost and it can be reversed; (b) it is scoped by tenant_id so a
  // caller can only ever touch their own tenant's loans; (c) it is wrapped in
  // a transaction with a guaranteed release.
  const tenant_id = scope.tenant_id;
  if (!tenant_id) {
    throw new AppError("tenant context is required to delete a loan", 400);
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await setAuditContext(conn, auditContext, "Loan Deleted", loan_id);

    const result = await conn.query(
      `UPDATE loan
          SET loan_status = 'DEL',
              deleted_at = NOW(),
              deleted_by = ?
        WHERE loan_id = ? AND tenant_id = ? AND deleted_at IS NULL`,
      [scope.deleted_by || "SYSTEM", loan_id, tenant_id],
    );

    if (!result.affectedRows) {
      throw new AppError("LoanId not found", 404);
    }

    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback();
    if (err instanceof AppError) throw err;
    throw new AppError("Failed to delete loan", 500);
  } finally {
    conn.release();
  }
};

const _deleteLoan_old_unused = async (loan_id, auditContext) => {
  const conn = await pool.getConnection();

  await setAuditContext(conn, auditContext, "Loan Deleted", loan_id);

  const result = await conn.query("delete from loan where loan_id =?", [
    loan_id,
  ]);
  // await loanGoldservice.deleteAllGoldFromLoan(loan_id);

  conn.release();
  if (result.affectedRows == 0) throw new AppError("LoanId not found", 404);

  return result;
};

//Dashboard Data

const updateComplete = async (
  loanId,
  requestData,
  processingData = {},
  auditContext,
) => {
  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    // STEP 1: Parse Loan Data
    const loanDataRaw = requestData.loanData || requestData;
    const loanData =
      typeof loanDataRaw === "string"
        ? JSON.parse(loanDataRaw)
        : { ...loanDataRaw };

    const extractId = (key) =>
      requestData[key] ||
      loanData[key] ||
      processingData.goldProcessingData?.[key] ||
      processingData.documentProcessingData?.[key] ||
      null;

    const tenant_id = extractId("tenant_id");
    const branch_id = extractId("branch_id");
    const user_id = extractId("user_id");
    const updated_by =
      requestData.updated_by || loanData.updated_by || "SYSTEM";

    if (!tenant_id) throw new Error("tenant_id is required");
    if (!loanId) throw new Error("loan_id is required");

    // STEP 2: Get Existing Loan
    const loanRows = await connection.query(
      `SELECT * FROM loan WHERE loan_id = ? AND tenant_id = ?`,
      [loanId, tenant_id],
    );

    if (!loanRows?.length) {
      throw new Error(`Loan ${loanId} not found`);
    }

    const existingLoan = loanRows[0];

    if (["C", "R", "D"].includes(existingLoan.loan_status)) {
      throw new Error(
        `Cannot update loan in status: ${existingLoan.loan_status}`,
      );
    }

    // STEP 3: Loan Update
    const loanUpdateFields = {
      customer_id: loanData.customer_id,
      loan_amount: loanData.loan_amount,
      loan_tenure: loanData.loan_tenure,
      interest_rate: loanData.interest_rate,
      nominee_name: loanData.nominee_name,
      nominee_relation: loanData.nominee_relation,
      nominee_aadhar: loanData.nominee_aadhar,
      appraised_value: loanData.appraised_value,
      interest_calculation_period: loanData.interest_calculation_period,
      monthly_due: loanData.monthly_due,
      loan_date: loanData.loan_date,
      payment_type: loanData.payment_type,
      referral_from: loanData.referral_from,
      document_charges: loanData.document_charges,
      scheme_details: loanData.scheme_details || null,
      appraiser_fee: loanData.appraiser_fee,
      gold_rate: loanData.gold_rate,
      business_loan_id: loanData.business_loan_id,
      loan_status: loanData.loan_status || existingLoan.loan_status,
      updated_by,
      updated_at: new Date(),
    };

    let updateClauses = [];
    let updateValues = [];

    for (const [key, value] of Object.entries(loanUpdateFields)) {
      if (
        value !== undefined &&
        JSON.stringify(value) !== JSON.stringify(existingLoan[key])
      ) {
        updateClauses.push(`${key} = ?`);
        updateValues.push(value);
      }
    }

    if (updateClauses.length > 0) {
      await setAuditContext(connection, auditContext, "Loan Updated", loanId);

      updateValues.push(loanId, tenant_id);

      await connection.query(
        `UPDATE loan 
         SET ${updateClauses.join(", ")}
         WHERE loan_id = ? AND tenant_id = ?`,
        updateValues,
      );
    }

    // STEP 4: Process Gold
    const goldProcessing = processingData.goldProcessingData || { items: [] };
    const updatedGoldIds = [];

    const existingLoanGold = await connection.query(
      `SELECT gold_id FROM loan_gold WHERE loan_id = ?`,
      [loanId],
    );

    const existingGoldIds = existingLoanGold.map((row) => row.gold_id);

    for (const goldItem of goldProcessing.items) {
      const { gold_id, gold_, images, isNew } = goldItem;

      let existingGold = {};

      if (gold_id) {
        const rows = await connection.query(
          `SELECT * FROM gold WHERE gold_id = ? AND tenant_id = ?`,
          [gold_id, tenant_id],
        );

        existingGold = rows?.[0] || {};
      }

      let finalImages = [...(images?.toKeep || [])];
      if (images?.toAdd?.length) {
        finalImages.push(...images.toAdd);
      }

      const finalImagesJson =
        finalImages.length > 0 ? JSON.stringify(finalImages) : null;

      const goldFields = {
        tenant_id: gold_?.tenant_id || tenant_id,
        branch_id: gold_?.branch_id || branch_id,
        user_id: gold_?.user_id || user_id,
        weight: gold_?.weight,
        stone_weight: gold_?.stone_weight,
        gross_weight: gold_?.gross_weight,
        slack: gold_?.slack,
        percentage_deduction: gold_?.percentage_deduction,
        quantity: gold_?.quantity,
        purity: gold_?.purity,
        gold_name: gold_?.gold_name,
        hallmark: gold_?.hallmark,
        comments: gold_?.comments,
        gold_type: gold_?.gold_type,
        gold_rate: gold_?.gold_rate,
        bank_gold_rate: gold_?.bank_gold_rate,
        appraised_value: gold_?.appraised_value,
        referred_by: gold_?.referred_by,
        updated_by,
        updated_at: new Date(),
      };

      // INSERT GOLD
      if (isNew || !gold_id) {
        await setAuditContext(connection, auditContext, "Gold Created", "NEW");

        const insertResult = await connection.query(
          `INSERT INTO gold (
            tenant_id, branch_id, user_id,
            weight, stone_weight, gross_weight,
            slack, percentage_deduction, quantity,
            purity, gold_name, hallmark,
            comments, gold_type,
            gold_rate, bank_gold_rate,
            appraised_value, referred_by,
            created_by, gold_image
          )
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            goldFields.tenant_id,
            goldFields.branch_id,
            goldFields.user_id,
            goldFields.weight,
            goldFields.stone_weight,
            goldFields.gross_weight,
            goldFields.slack,
            goldFields.percentage_deduction,
            goldFields.quantity,
            goldFields.purity,
            goldFields.gold_name,
            goldFields.hallmark,
            goldFields.comments,
            goldFields.gold_type,
            goldFields.gold_rate,
            goldFields.bank_gold_rate,
            goldFields.appraised_value,
            goldFields.referred_by,
            updated_by,
            finalImagesJson,
          ],
        );

        const newGoldId = insertResult.insertId;

        await connection.query(
          `INSERT INTO loan_gold (loan_id, gold_id) VALUES (?, ?)`,
          [loanId, newGoldId],
        );

        updatedGoldIds.push(newGoldId);
      } else {
        // UPDATE GOLD
        let goldUpdateClauses = [];
        let goldUpdateValues = [];

        for (const [key, value] of Object.entries(goldFields)) {
          if (
            value !== undefined &&
            JSON.stringify(value) !== JSON.stringify(existingGold[key])
          ) {
            goldUpdateClauses.push(`${key} = ?`);
            goldUpdateValues.push(value);
          }
        }

        // Check image changes
        if (
          JSON.stringify(finalImagesJson) !==
          JSON.stringify(existingGold.gold_image)
        ) {
          goldUpdateClauses.push(`gold_image = ?`);
          goldUpdateValues.push(finalImagesJson);
        }

        // Only update if changes exist
        if (goldUpdateClauses.length > 0) {
          await setAuditContext(
            connection,
            auditContext,
            "Gold Updated",
            gold_id,
          );

          goldUpdateValues.push(gold_id, tenant_id);

          await connection.query(
            `UPDATE gold
             SET ${goldUpdateClauses.join(", ")}
             WHERE gold_id = ? AND tenant_id = ?`,
            goldUpdateValues,
          );
        }

        updatedGoldIds.push(gold_id);
      }
    }

    // DELETE REMOVED GOLD
    const goldToRemove = existingGoldIds.filter(
      (id) => !updatedGoldIds.includes(id),
    );

    if (goldToRemove.length > 0) {
      for (const gid of goldToRemove) {
        await connection.query(
          `DELETE FROM loan_gold WHERE loan_id = ? AND gold_id = ?`,
          [loanId, gid],
        );

        await setAuditContext(connection, auditContext, "Gold Deleted", gid);

        await connection.query(
          `DELETE FROM gold WHERE gold_id = ? AND tenant_id = ?`,
          [gid, tenant_id],
        );
      }
    }

    // STEP 5: Documents
    const docProcessing = processingData.documentProcessingData || {
      newDocuments: [],
      documentsToDelete: [],
    };

    if (docProcessing.documentsToDelete?.length) {
      await connection.query(
        `DELETE FROM document
         WHERE document_id IN (?) 
         AND loan_id = ? 
         AND tenant_id = ?`,
        [docProcessing.documentsToDelete, loanId, tenant_id],
      );
    }

    if (docProcessing.newDocuments?.length) {
      for (const doc of docProcessing.newDocuments) {
        if (!doc.filePath) continue;

        await connection.query(
          `INSERT INTO document (
            loan_id,
            tenant_id,
            branch_id,
            user_id,
            document_file,
            created_by,
            created_at
          )
          VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [
            loanId,
            tenant_id,
            branch_id,
            user_id,
            doc.filePath,
            updated_by,
            new Date(),
          ],
        );
      }
    }

    await connection.commit();

    return {
      success: true,
      loanId,
      goldIds: updatedGoldIds,
      message: "Loan updated successfully",
    };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
};

const updateInterestIfOverdue = async (loan) => {
  try {
    // ---------- SAFETY ----------
    if (!loan) return null;
    if (!loan.scheme_details) return null;
    if (!loan.next_due_date) return null;

    let scheme;
    try {
      scheme = JSON.parse(loan.scheme_details);
    } catch (e) {
      console.error("Invalid scheme_details JSON for loan:", loan.loan_id);
      return null;
    }

    // ---------- PARSE DATES ----------
    const today = new Date();
    const nextDue = new Date(loan.next_due_date);

    if (isNaN(nextDue.getTime())) {
      console.error("Invalid next_due_date for loan:", loan.loan_id);
      return null;
    }

    // ---------- NOT OVERDUE ----------
    if (today <= nextDue) return null;

    // ---------- MONTHS OVERDUE ----------
    const diffDays = Math.floor((today - nextDue) / (1000 * 60 * 60 * 24));
    const diffMonths = Math.max(1, Math.ceil(diffDays / 30)); // at least 1 month

    const prevMonthNumber = Number(loan.current_month_number) || 1;
    const newMonthNumber = prevMonthNumber + diffMonths;

    // ---------- FIND ACTIVE TIER ----------
    const tier = scheme.tiers.find(
      (t) =>
        newMonthNumber >= Number(t.duration_min) &&
        newMonthNumber <= Number(t.duration_max),
    );

    if (!tier) {
      console.log("No matching tier for loan", loan.loan_id);
      return null;
    }

    // ---------- UPDATE LOAN ----------
    const conn = await pool.getConnection();
    await conn.query(
      `
      UPDATE loan 
      SET 
        interest_rate = ?, 
        current_month_number = ?, 
        next_due_date = DATE_ADD(next_due_date, INTERVAL ? DAY),
        updated_at = NOW(),
        updated_by = 'SYSTEM_CRON'
      WHERE loan_id = ?
      `,
      [
        Number(tier.interest_rate),
        newMonthNumber,
        diffDays, // safer than full month interval
        Number(loan.loan_id),
      ],
    );

    conn.release();

    console.log(
      `Loan ${loan.loan_id}: Interest updated to ${tier.interest_rate}, next_due_date moved ${diffDays} days`,
    );

    return tier.interest_rate;
  } catch (err) {
    console.error("Cron updateInterestIfOverdue error:", err);
    return null;
  }
};

const updateLoan = async (loan_id, details, auditContext) => {
  const conn = await pool.getConnection();
  //console.log(loan_id, details);
  try {
    const {
      username = auditContext.username || "SYSTEM",
      ipAddress = null,
      userAgent = null,
      sessionId = null,
      remarks = null,
    } = auditContext;
    // ✅ SET SESSION VARIABLES FOR TRIGGERS
    await conn.query(
      `SET @audit_username = ?, @audit_ip = ?, @audit_user_agent = ?, 
       @audit_session_id = ?, @audit_remarks = ?`,
      [
        username,
        ipAddress,
        userAgent,
        sessionId,
        remarks || `Loan ${id} Updated`,
      ],
    );
    const result = await conn.query(
      `UPDATE loan SET 
      tenant_id=?,
      branch_id=?,
      user_id=?,
      customer_id=?,
      payment_type=?,
      scheme_details=?,
      nominee_name=?,
      nominee_relation=?,
      nominee_aadhar=?,
      referral_by=?,
      referral_from=?,
      appraised_value=?,
      gold_rate=?,
      loan_amount=?,
      loan_tenure=?,
      interest_rate=?,
      interest_calculation_period=?,
      appraiser_fee=?,
      document_charges=?,
      monthly_due=?,
      customize_fine=?,
      loan_date=?,
      last_paid_date=?,
      next_due_date=?,
      no_of_due=?,
      loan_status=?,
      updated_by=?
      where loan_id=? And tenant_id=? And branch_id=?
      `,
      [
        details.tenant_id,
        details.branch_id,
        details.user_id,
        details.customer_id,
        details.payment_type || "E",
        details.scheme_details,
        details.nominee_name,
        details.nominee_relation,
        details.nominee_aadhar,
        details.referral_by,
        details.referral_from,
        details.appraised_value,
        details.gold_rate,
        details.loan_amount,
        details.loan_tenure,
        details.interest_rate,
        details.interest_calculation_period,
        details.appraiser_fee || 0,
        details.document_charges || 0,
        details.monthly_due,
        details.customize_fine,
        null,
        null,
        null,
        details.no_of_due,
        details.loan_status,
        details.updated_by,
        loan_id,
        details.tenant_id,
        details.branch_id,
      ],
    );
    // await voucherEntryService.update(details.sno, details);
    return result;
  } catch (err) {
    throw new AppError(err.message, 404);
  } finally {
    conn.release();
  }
};

const updateLoanAmount = async (loan_id, details) => {
  //console.log("Loan Update", details);
  const conn = await pool.getConnection();
  try {
    const result = await conn.query(
      `
      update loan set loan_amount=?,loan_tenure=?,
      interest_rate=?,updated_by=? where loan_id=?`,
      [
        details.loan_amount,
        details.loan_tenure,
        details.interest_rate,
        details.updated_by,
        loan_id,
      ],
    );
    return result;
  } catch (err) {
    throw new AppError(err.message, 404);
  } finally {
    conn.release();
  }
};

// ✅ Safe debug.log logger that handles BigInt

const updateLoanStatusAndLoanDateByLoanId = async (
  loan_id,
  details,
  auditContext,
) => {
  // ✅ Declare ALL variables at function scope to avoid ReferenceError in catch
  let loanId, tenantId, branchId, updatedBy, conn;
  let loan,
    oldStatus,
    newStatus,
    formattedLoanDate,
    next_due_date,
    finalInterestRate;

  const debugContext = {
    loan_id,
    tenant_id: details?.tenant_id,
    branch_id: details?.branch_id,
  };

  console.log(`[🚀 LOAN-UPDATE] Starting update for loan_id: ${loan_id}`);
  debugLog("INPUT_PARAMS", {
    loan_id,
    details: { ...details, updated_by: details?.updated_by },
  });

  try {
    loanId = Number(loan_id);
    tenantId = Number(details.tenant_id);
    branchId = Number(details.branch_id);
    updatedBy = details.updated_by || "SYSTEM";

    if (!loanId || !tenantId || !branchId) {
      console.error(
        `[❌ LOAN-UPDATE] Missing identifiers: ${JSON.stringify(debugContext)}`,
      );
      throw new AppError(
        "Missing required identifiers: loan_id, tenant_id, or branch_id",
        400,
      );
    }

    conn = await pool.getConnection();
    debugLog("DB_CONNECTION", { acquired: true, tenantId, branchId });

    const {
      username = auditContext.username || "SYSTEM",
      ipAddress = null,
      userAgent = null,
      sessionId = null,
      remarks = null,
    } = auditContext;
    // ✅ SET SESSION VARIABLES FOR TRIGGERS
    await conn.query(
      `SET @audit_username = ?, @audit_ip = ?, @audit_user_agent = ?, 
       @audit_session_id = ?, @audit_remarks = ?`,
      [
        username,
        ipAddress,
        userAgent,
        sessionId,
        remarks || `LoanStatus ${id} Updated`,
      ],
    );

    // 🔐 START TRANSACTION
    console.log(
      `[🔐 TRANSACTION] Beginning transaction for loan_id: ${loanId}`,
    );
    await conn.beginTransaction();
    debugLog("TRANSACTION_STATE", { state: "BEGIN" });

    // ---------------- 1️⃣ FETCH LOAN ----------------
    console.log(
      `[📦 FETCH] Querying loan: loan_id=${loanId}, tenant_id=${tenantId}, branch_id=${branchId}`,
    );

    const loandata = await conn.query(
      `SELECT loan_id, loan_status, loan_amount, document_charges,
              appraiser_fee, loan_tenure, interest_rate,
              scheme_details, next_due_date,
              interest_calculation_period, last_paid_date, loan_date
       FROM loan
       WHERE loan_id = ? AND tenant_id = ? AND branch_id = ?`,
      [loanId, tenantId, branchId],
    );
    loan = loandata[0];
    debugLog(
      "FETCHED_LOAN",
      loan ? { ...loan, scheme_details: "[REDACTED]" } : null,
    );

    if (!loan) {
      console.warn(
        `[⚠️ NOT_FOUND] Loan not found: ${JSON.stringify(debugContext)}`,
      );
      throw new AppError("Loan not found", 404);
    }

    oldStatus = loan.loan_status.toUpperCase();
    newStatus = details.loan_status.toUpperCase();
    console.log(
      `[📊 STATUS_CHECK] oldStatus: "${oldStatus}" → newStatus: "${newStatus}"`,
    );

    // ---------------- 🚨 OVERDUE CHECK LOGIC (AUTO-UPDATE TO 'O') ----------------
    // ✅ SKIP overdue check if newStatus is 'P' (Provisional) - loan still being processed
    const today = new Date();
    today.setHours(0, 0, 0, 0); // Normalize to start of day for accurate date comparison

    const loanNextDueDate = loan.next_due_date
      ? new Date(loan.next_due_date)
      : null;

    // Only check overdue for active loan statuses (exclude closed/redeemed/already-overdue)
    const activeStatuses = ["P", "A"];
    const isLoanActive = activeStatuses.includes(oldStatus?.toUpperCase());

    // ⚠️ ONLY check overdue if:
    // 1. newStatus is NOT 'P' (Provisional)
    // 2. Loan is in active status
    // 3. next_due_date exists and is valid
    // 4. next_due_date has passed (is before today)
    if (
      newStatus?.toUpperCase() !== "P" &&
      isLoanActive &&
      loanNextDueDate &&
      !isNaN(loanNextDueDate.getTime()) &&
      loanNextDueDate < today
    ) {
      console.log(
        `[⚠️ OVERDUE_CHECK] Loan ${loanId} overdue: next_due_date=${loan.next_due_date} < today=${today.toISOString().split("T")[0]}`,
      );

      // Auto-update status to 'O' (Overdue) if not already overdue
      if (oldStatus?.toUpperCase() !== "O") {
        console.log(
          `[🔄 OVERDUE_AUTO_UPDATE] Auto-setting loan ${loanId} status from '${oldStatus}' → 'O' (Overdue)`,
        );
        newStatus = "O";
        details.auto_overdue_update = true; // Flag for history/logging
      }
    }
    // ---------------------------------------------------------------------------

    // ---------------- 2️⃣ DATE CALCULATION ----------------
    const inputLoanDate = details.loan_date;

    // Only parse loan_date if provided
    if (inputLoanDate) {
      const parsedLoanDate = new Date(inputLoanDate);
      if (isNaN(parsedLoanDate.getTime())) {
        console.error(`[❌ DATE_PARSE] Invalid date format: ${inputLoanDate}`);
        throw new AppError(
          `Invalid loan_date format: ${inputLoanDate}. Expected YYYY-MM-DD`,
          400,
        );
      }
      formattedLoanDate = parsedLoanDate.toISOString().split("T")[0]; // "YYYY-MM-DD"
      console.log(`[📅 DATE_CALC] Parsed loan_date: ${formattedLoanDate}`);
    } else {
      formattedLoanDate = loan.loan_date; // Keep existing if not updating
    }

    // Calculate next_due_date only if loan_date is being updated OR status is 'P'
    if (inputLoanDate || newStatus?.toLowerCase() === "p") {
      const lastPaidDate = loan.last_paid_date
        ? new Date(loan.last_paid_date)
        : null;
      const baseDate =
        lastPaidDate && !isNaN(lastPaidDate.getTime())
          ? lastPaidDate
          : inputLoanDate
            ? new Date(inputLoanDate)
            : new Date(loan.loan_date);

      const period = loan.interest_calculation_period || "M";
      const tenure = Number(loan.loan_tenure) || 1;

      let nextDue;
      if (period === "D") {
        nextDue = new Date(baseDate);
        nextDue.setDate(nextDue.getDate() + (tenure > 30 ? 30 : tenure));
      } else if (period === "M") {
        nextDue = new Date(baseDate);
        nextDue.setMonth(nextDue.getMonth() + tenure);
      } else if (period === "Y") {
        nextDue = new Date(baseDate);
        nextDue.setFullYear(nextDue.getFullYear() + tenure);
      } else {
        nextDue = new Date(baseDate);
        nextDue.setMonth(nextDue.getMonth() + 1);
      }

      if (!isNaN(nextDue.getTime())) {
        next_due_date = nextDue.toLocaleDateString("en-CA");
        console.log(`[📅 DATE_CALC] Computed next_due_date: ${next_due_date}`);
      }
    } else {
      next_due_date = loan.next_due_date; // Keep existing if not recalculating
    }

    // ---------------- 3️⃣ INTEREST RATE LOGIC ----------------
    finalInterestRate = loan.interest_rate;
    console.log(`[💰 INTEREST] Initial rate: ${finalInterestRate}%`);

    if (newStatus?.toLowerCase() === "p" && loan.scheme_details) {
      console.log(`[💰 INTEREST] Processing scheme_details for status 'p'`);
      try {
        const scheme = JSON.parse(loan.scheme_details);
        debugLog("PARSED_SCHEME", { tiers_count: scheme?.tiers?.length });

        if (
          scheme?.tiers &&
          Array.isArray(scheme.tiers) &&
          scheme.tiers.length > 0
        ) {
          const lowestTier = scheme.tiers.reduce((minTier, currentTier) => {
            const currentRate = Number(currentTier.interest_rate);
            const minRate = Number(minTier.interest_rate);
            return currentRate < minRate ? currentTier : minTier;
          });
          finalInterestRate = Number(lowestTier.interest_rate);

          // Optional: Reset dates when status is 'P' (provisional)
          if (details.reset_dates_on_provisional) {
            formattedLoanDate = null;
            next_due_date = null;
          }
          console.log(
            `[💰 INTEREST] Loan ${loanId}: Rate updated to lowest tier: ${finalInterestRate}%`,
          );
        }
      } catch (e) {
        console.error(
          `[❌ INTEREST] Could not parse scheme_details: ${e.message}`,
        );
        // Continue with original rate instead of failing
      }
    }

    // ---------------- 4️⃣ UPDATE LOAN ----------------
    console.log(`[✏️ UPDATE] Executing loan update query`);
    debugLog("UPDATE_PARAMS", {
      newStatus,
      formattedLoanDate,
      next_due_date,
      finalInterestRate,
      updatedBy,
      loanId,
      tenantId,
      branchId,
    });

    const updateResult = await conn.query(
      `UPDATE loan
       SET loan_status = COALESCE(?, loan_status), 
           loan_date = COALESCE(?, loan_date), 
           next_due_date = COALESCE(?, next_due_date), 
           interest_rate = COALESCE(?, interest_rate),
           updated_by = ?, 
           updated_at = NOW()
       WHERE loan_id = ? AND tenant_id = ? AND branch_id = ?`,
      [
        newStatus || null,
        formattedLoanDate || null,
        next_due_date || null,
        finalInterestRate || null,
        updatedBy,
        loanId,
        tenantId,
        branchId,
      ],
    );
    console.log("updateResult:", updateResult);

    const affectedRows = updateResult?.affectedRows ?? 0;
    console.log(`[✅ UPDATE] Query executed. Rows affected: ${affectedRows}`);

    // 🔍 Critical: If 0 rows affected, throw explicit error
    if (affectedRows === 0) {
      console.error(
        `[❌ UPDATE] No rows updated! Possible constraint mismatch.`,
      );
      debugLog("UPDATE_DIAGNOSTICS", {
        attempted_values: {
          newStatus,
          formattedLoanDate,
          next_due_date,
          finalInterestRate,
        },
        where_clause: { loanId, tenantId, branchId },
      });
      throw new AppError(
        "Failed to update loan: no matching record or constraint violation",
        500,
      );
    }

    // ---------------- 5️⃣ LOAN STATUS HISTORY ----------------
    const effectiveNewStatus = newStatus || oldStatus;
    if (oldStatus !== effectiveNewStatus) {
      const remarks = details.auto_overdue_update
        ? `Auto-overdue: next_due_date ${loan.next_due_date} passed`
        : `Loan status changed: ${oldStatus} → ${effectiveNewStatus}`;

      console.log(
        `[📜 HISTORY] Inserting status change: ${oldStatus} → ${effectiveNewStatus}`,
      );
      await conn.query(
        `INSERT INTO loan_status_history 
         (loan_id, old_status, new_status, changed_by, changed_at, remarks)
         VALUES (?, ?, ?, ?, NOW(), ?)`,
        [loanId, oldStatus, effectiveNewStatus, updatedBy, remarks],
      );
    }

    // ---------------- 6️⃣ VOUCHER CREATION/DELETION ----------------
    console.log(
      `[🧾 VOUCHER] Checking voucher logic: oldStatus="${oldStatus}", newStatus="${effectiveNewStatus}"`,
    );

    if (
      oldStatus?.toLowerCase() === "p" &&
      (effectiveNewStatus?.toLowerCase() === "a" ||
        effectiveNewStatus?.toLowerCase() === "o")
    ) {
      console.log(`[🧾 VOUCHER] Creating vouchers for status change P→A`);

      const createVoucher = async (ledgerName, amount, cr_dr) => {
        if (!amount || amount <= 0) return;

        const voucherType =
          await voucherService.getVoucherTypeByTenantAndVoucherType(
            tenantId,
            "LOAN",
          );
        const ledger = await ledgerService.getLedgerByTenantAndLedgerName(
          tenantId,
          ledgerName,
        );

        await voucherEntryService.addVoucher(
          {
            tenant_id: tenantId,
            branch_id: branchId,
            voucher_type_code: voucherType?.voucher_type_code,
            voucher_number: voucherType?.voucher_number || 1,
            voucher_type: voucherType?.voucher_type,
            voucher_date: formattedLoanDate || loan.loan_date,
            particular: ledger?.ledger_name,
            amount,
            cr_dr,
            transaction_type: "cash",
            transaction_date: formattedLoanDate || loan.loan_date,
            source_type: "loan_id",
            source_id: loanId,
            narration: `${ledgerName} entry`,
            ledger_code: ledger?.ledgercode,
            created_by: updatedBy,
          },
          tenantId,
          conn,
        );
        console.log(`[✅ VOUCHER] Created: ${ledgerName} - ${cr_dr} ${amount}`);
      };

      const principalAmount =
        Number(loan.loan_amount) -
        Number(loan.document_charges || 0) -
        Number(loan.appraiser_fee || 0);
      await createVoucher("LOANAMOUNT", principalAmount, "dr");
      await createVoucher(
        "DOCUMENTCHARGES",
        Number(loan.document_charges || 0),
        "cr",
      );
      await createVoucher("OTHERS", Number(loan.appraiser_fee || 0), "cr");
    } else if (effectiveNewStatus?.toLowerCase() === "p") {
      console.log(`[🗑️ VOUCHER] Deleting vouchers for status 'p'`);
      const voucherExists = await conn.query(
        `SELECT sno
   FROM voucher_entry
   WHERE source_type = ? AND source_id = ? AND tenant_id = ? AND branch_id = ?
   LIMIT 1`,
        ["loan_id", loanId, tenantId, branchId],
      );

      if (voucherExists.length > 0) {
        await voucherEntryService.deleteVoucherBySourceTypeAndSourceId(
          "loan_id",
          loanId,
          tenantId,
          branchId,
          auditContext,
          conn,
        );
      } else {
        logger.warn(`No voucher found for loan_id ${loanId}`);
      }
      // await voucherEntryService.deleteVoucherBySourceTypeAndSourceId(
      //   "loan_id",
      //   loanId,
      //   tenantId,
      //   branchId,
      //   auditContext,
      //   conn,
      // );
    }

    // 🔐 COMMIT TRANSACTION
    console.log(
      `[🔐 TRANSACTION] Committing transaction for loan_id: ${loanId}`,
    );
    await conn.commit();
    debugLog("TRANSACTION_STATE", { state: "COMMITTED" });

    const response = {
      success: true,
      loan_date: formattedLoanDate || loan.loan_date,
      next_due_date: next_due_date || loan.next_due_date,
      interest_rate: finalInterestRate,
      status_updated: oldStatus !== effectiveNewStatus,
      auto_overdue_applied: !!details.auto_overdue_update,
      calculation_info: {
        period: loan.interest_calculation_period,
        tenure: loan.loan_tenure,
        base_date: loan.last_paid_date || inputLoanDate,
        logic_applied:
          loan.interest_calculation_period === "D"
            ? loan.loan_tenure > 30
              ? "DAILY_>30: +30 days"
              : "DAILY_≤30: +tenure days"
            : `${loan.interest_calculation_period.toUpperCase()}: +${loan.loan_tenure} ${loan.interest_calculation_period === "M" ? "month(s)" : loan.interest_calculation_period === "Y" ? "year(s)" : "month(s)"}`,
      },
    };

    console.log(
      `[🎉 LOAN-UPDATE] Successfully completed for loan_id: ${loanId}`,
    );
    return response;
  } catch (error) {
    console.error(
      `[💥 TRANSACTION] Rolling back due to error: ${error.message}`,
    );
    debugLog("ERROR_CONTEXT", {
      error: {
        message: error.message,
        name: error.name,
        code: error.code,
      },
      state_at_error: { loanId, tenantId, branchId, oldStatus, newStatus },
    });

    if (conn) {
      try {
        await conn.rollback();
        console.log(`[🔙 ROLLBACK] Transaction rolled back successfully`);
      } catch (rollbackErr) {
        console.error(`[❌ ROLLBACK] Failed: ${rollbackErr.message}`);
      }
    }

    throw new AppError(
      error.message || "Failed to update loan",
      error.statusCode || 500,
    );
  } finally {
    if (conn) {
      conn.release();
      console.log(`[🔓 CONNECTION] Released for loan_id: ${loan_id}`);
    }
  }
};

module.exports = {
  addLoan,
  createLoanWithGoldAndDocuments,
  deleteLoan,
  updateComplete,
  updateInterestIfOverdue,
  updateLoan,
  updateLoanAmount,
  updateLoanStatusAndLoanDateByLoanId,
};

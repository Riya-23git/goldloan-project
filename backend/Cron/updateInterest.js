/**
 * ============================================================================
 * LOAN INTEREST SERVICE - Daily Cron & Manual Interest Updates
 * WITH REUSABLE DEBUG LOGGER & CONNECTION POOL OPTIMIZATION
 * 
 * ✅ FIXED: Uses dbQuery.js for simple queries (auto connection management)
 * ✅ FIXED: Direct pool access ONLY for transactions (beginTransaction/commit)
 * ✅ FIXED: Single connection per cron job for batch operations
 * ✅ FIXED: Proper connection lifecycle - no leaks
 * ============================================================================
 */
const pool = require("../Config/DbConfig");
const dbQuery = require("../utils/dbQuery");
const logger = require("../utils/Logger");
const { createDebugLogger } = require("../utils/Debugger");

// ✅ Initialize debug logger for this module
const debug = createDebugLogger("LoanInterestService", "DEBUG_LOAN_INTEREST");

// ============================================================================
// CONFIGURATION
// ============================================================================
const TIMEZONE = "Asia/Kolkata";
const BATCH_SIZE = 10;
const JOB_TIMEOUT_MS = 30 * 60 * 1000;

// ============================================================================
// HELPER FUNCTIONS (Pure - No DB)
// ============================================================================

function calculateNextDueDate(loan) {
  debug.log("calculateNextDueDate", "Calculating next due date", {
    loan_id: loan?.loan_id,
    period: loan?.interest_calculation_period,
    tenure: loan?.loan_tenure,
  });

  if (!loan) {
    debug.warn("calculateNextDueDate", "No loan object provided");
    return null;
  }

  const parsedLoanDate = new Date(loan.loan_date);
  if (isNaN(parsedLoanDate.getTime())) {
    debug.warn("calculateNextDueDate", "Invalid loan_date", {
      loan_id: loan.loan_id,
      loan_date: loan.loan_date,
    });
    return null;
  }

  const baseDate = loan.last_paid_date
    ? new Date(loan.last_paid_date)
    : parsedLoanDate;

  if (isNaN(baseDate.getTime())) {
    debug.warn("calculateNextDueDate", "Invalid baseDate", {
      loan_id: loan.loan_id,
      last_paid_date: loan.last_paid_date,
    });
    return null;
  }

  const period = loan.interest_calculation_period || "M";
  const tenure = Number(loan.loan_tenure) || 1;
  let nextDue = new Date(baseDate);

  switch (period) {
    case "D":
      nextDue.setDate(nextDue.getDate() + (tenure > 30 ? 30 : tenure));
      break;
    case "M":
      nextDue.setMonth(nextDue.getMonth() + tenure);
      break;
    case "Y":
      nextDue.setFullYear(nextDue.getFullYear() + tenure);
      break;
    default:
      nextDue.setMonth(nextDue.getMonth() + 1);
  }

  if (isNaN(nextDue.getTime())) {
    debug.error("calculateNextDueDate", "Date calculation overflow", {
      loan_id: loan.loan_id,
    });
    return null;
  }

  const result = nextDue.toLocaleDateString("en-CA");
  debug.log("calculateNextDueDate", "✅ Next due date calculated", {
    loan_id: loan.loan_id,
    next_due_date: result,
  });
  return result;
}

function getTodayIST() {
  return new Date().toLocaleDateString("en-CA", { timeZone: TIMEZONE });
}

function parseSchemeDetails(schemeDetails, loanId) {
  try {
    let scheme = JSON.parse(schemeDetails);
    
    if (typeof scheme === "string") {
      scheme = JSON.parse(scheme);
    }
    
    if (scheme?.tiers && typeof scheme.tiers === "string") {
      scheme.tiers = JSON.parse(scheme.tiers);
    }
    
    return scheme;
  } catch (e) {
    debug.warn("parseSchemeDetails", "Invalid scheme_details JSON", {
      loan_id: loanId,
      error: e.message,
    });
    return null;
  }
}

function calculateLoanAgeInDays(loan) {
  const todayStr = getTodayIST();
  const today = new Date(todayStr);
  const startDate = loan.last_paid_date
    ? new Date(loan.last_paid_date)
    : new Date(loan.loan_date);

  if (isNaN(startDate.getTime())) {
    debug.error("calculateLoanAgeInDays", "Invalid date calculation", {
      loan_id: loan.loan_id,
    });
    return -1;
  }

  return Math.floor((today - startDate) / (1000 * 60 * 60 * 24));
}

function getEligibleTiers(scheme, totalDays) {
  if (!scheme?.tiers || !Array.isArray(scheme.tiers)) return [];

  const tiers = scheme.tiers.map((t) => ({
    ...t,
    duration_min: Number(t.duration_min),
    duration_max:
      t.duration_max !== null && t.duration_max !== undefined
        ? Number(t.duration_max)
        : Infinity,
    interest_rate: Number(t.interest_rate),
  })).sort((a, b) => a.duration_min - b.duration_min);

  return tiers
    .filter((t) => totalDays >= t.duration_min)
    .sort((a, b) => a.interest_rate - b.interest_rate);
}

// ============================================================================
// DATA ACCESS FUNCTIONS
// ============================================================================

async function getAllActiveLoans(tenant_id, branch_id = null, conn = null) {
  debug.log("getAllActiveLoans", "Fetching eligible loans", {
    tenant_id,
    branch_id: branch_id || "ALL",
    today: getTodayIST(),
    using_transaction_conn: !!conn,
  });

  try {
    const todayStr = getTodayIST();

    let query = `
      SELECT loan_id, tenant_id, branch_id, customer_id,
        DATE_FORMAT(loan_date, '%Y-%m-%d') AS loan_date,
        DATE_FORMAT(next_due_date, '%Y-%m-%d') AS next_due_date,
        current_month_number, no_of_due, interest_rate,
        scheme_details, loan_status, interest_calculation_period,
        loan_tenure, last_paid_date, loan_amount
      FROM loan
      WHERE loan_status IN ('A','O')
      AND tenant_id = ?
      AND next_due_date = DATE_SUB(?, INTERVAL 1 DAY)
    `;
    const params = [tenant_id, todayStr];

    if (branch_id) {
      query += ` AND branch_id = ?`;
      params.push(branch_id);
    }
    query += ` ORDER BY tenant_id, branch_id, loan_id`;

    debug.log("getAllActiveLoans", "Executing query", {
      query_preview: query.substring(0, 200) + "...",
      params_count: params.length,
    });

    const rows = conn 
      ? await conn.query(query, params)
      : await dbQuery(query, params);
      
    debug.log("getAllActiveLoans", "✅ Query completed", {
      found_count: rows?.length || 0,
      loan_ids: rows?.map((r) => r.loan_id)?.slice(0, 5),
    });
    return rows || [];
    
  } catch (err) {
    debug.error("getAllActiveLoans", "Failed to fetch loans", err);
    return [];
  }
}

async function getActiveLoansByLoanId(tenant_id, branch_id, loan_id, conn = null) {
  debug.log("getActiveLoansByLoanId", "Fetching loan", {
    tenant_id,
    branch_id,
    loan_id,
    using_transaction_conn: !!conn,
  });

  try {
    const query = `
      SELECT loan_id, tenant_id, branch_id, customer_id,
        DATE_FORMAT(loan_date, '%Y-%m-%d') AS loan_date,
        DATE_FORMAT(next_due_date, '%Y-%m-%d') AS next_due_date,
        current_month_number, no_of_due, interest_rate,
        scheme_details, loan_status, interest_calculation_period,
        loan_tenure, last_paid_date, loan_amount
      FROM loan
      WHERE tenant_id = ? AND branch_id = ? AND loan_id = ?
      AND loan_status IN ('A','O')
    `;
    const params = [tenant_id, branch_id, loan_id];

    const rows = conn 
      ? await conn.query(query, params)
      : await dbQuery(query, params);

    const result = rows[0] || null;
    debug.log("getActiveLoansByLoanId", "✅ Query result", {
      found: !!result,
      loan_status: result?.loan_status,
    });
    return result;
    
  } catch (err) {
    debug.error("getActiveLoansByLoanId", "Failed to fetch loan", err);
    return null;
  }
}

// ============================================================================
// INTERNAL: Execute interest update with transaction
// ============================================================================

async function _executeInterestUpdate(connection, {
  loan, newRate, computedNextDue, oldRate, totalDays,
  currentIndex, newIndex, direction
}) {
  const updateResult = await connection.query(
    `UPDATE loan
     SET interest_rate = ?, next_due_date = ?, updated_at = NOW(), updated_by = 'SYSTEM'
     WHERE loan_id = ? AND tenant_id = ? AND branch_id = ? AND loan_status IN ('A', 'O')`,
    [newRate, computedNextDue, loan.loan_id, loan.tenant_id, loan.branch_id],
  );

  if (!updateResult?.affectedRows) {
    debug.warn("_executeInterestUpdate", "⚠️ No rows affected", { loan_id: loan.loan_id });
    return null;
  }

  // 🔧 FIX #57 — record the rate change as an ACCRUAL PERIOD, not just an
  // overwrite. Close the currently-open period at yesterday and open a new one
  // from today at the new rate. This preserves what rate applied to each window
  // so interest can be computed per-period instead of applying the current rate
  // to the whole elapsed term.
  await connection.query(
    `UPDATE interest_rate_period
        SET effective_to = DATE_SUB(CURDATE(), INTERVAL 1 DAY)
      WHERE loan_id = ? AND effective_to IS NULL`,
    [loan.loan_id],
  );
  await connection.query(
    `INSERT INTO interest_rate_period
       (loan_id, tenant_id, branch_id, interest_rate, effective_from, effective_to, reason, created_by)
     VALUES (?, ?, ?, ?, CURDATE(), NULL, ?, 'SYSTEM')`,
    [
      loan.loan_id,
      loan.tenant_id,
      loan.branch_id,
      newRate,
      `step_${direction}`,
    ],
  );

  // Retain the human-readable history entry too (unchanged behaviour).
  await connection.query(
    `INSERT INTO loan_status_history
     (loan_id, old_status, new_status, changed_by, changed_at, remarks)
     VALUES (?, ?, ?, ?, NOW(), ?)`,
    [
      loan.loan_id,
      `RATE:${oldRate}%`,
      `RATE:${newRate}%`,
      "SYSTEM",
      `Interest stepped ${direction.toUpperCase()}: ${totalDays} days, tier [${currentIndex}]→[${newIndex}]`,
    ],
  );

  debug.info("_executeInterestUpdate", `✅ Interest stepped ${direction}`, {
    loan_id: loan.loan_id,
    old_rate: oldRate,
    new_rate: newRate,
  });

  return {
    loan_id: loan.loan_id,
    tenant_id: loan.tenant_id,
    branch_id: loan.branch_id,
    old_rate: oldRate,
    new_rate: newRate,
    total_days: totalDays,
    step_direction: direction,
    from_tier_index: currentIndex,
    to_tier_index: newIndex,
  };
}

// ============================================================================
// STEP-DOWN INTEREST UPDATE
// ============================================================================

async function updateInterestStepDown(loan, conn = null) {
  debug.log("updateInterestStepDown", "🔄 Starting step-down process", {
    loan_id: loan?.loan_id,
    using_transaction_conn: !!conn,
  });

  try {
    if (!loan || !loan.loan_id || !loan.loan_date || !loan.scheme_details) {
      debug.warn("updateInterestStepDown", "Invalid loan object", { loan_id: loan?.loan_id });
      return null;
    }

    if (!["A", "O"].includes(loan.loan_status)) {
      debug.log("updateInterestStepDown", "⏭️ Loan not eligible", { loan_id: loan.loan_id });
      return null;
    }

    const scheme = parseSchemeDetails(loan.scheme_details, loan.loan_id);
    if (!scheme?.tiers || !Array.isArray(scheme.tiers)) {
      debug.log("updateInterestStepDown", "⏭️ No valid tiers in scheme", { loan_id: loan.loan_id });
      return null;
    }

    const totalDays = calculateLoanAgeInDays(loan);
    if (totalDays < 1) {
      debug.log("updateInterestStepDown", "⏭️ Loan too new for slab evaluation", { loan_id: loan.loan_id, total_days: totalDays });
      return null;
    }

    debug.log("updateInterestStepDown", "📅 Loan age calculated", {
      loan_id: loan.loan_id,
      total_days: totalDays,
    });

    const eligibleTiers = getEligibleTiers(scheme, totalDays);
    debug.log("updateInterestStepDown", "📊 Tier evaluation", {
      total_tiers: scheme.tiers.length,
      eligible_count: eligibleTiers.length,
      eligible_rates: eligibleTiers.map((t) => t.interest_rate),
    });

    if (!eligibleTiers.length) {
      debug.log("updateInterestStepDown", "⏭️ No eligible tiers", { loan_id: loan.loan_id, total_days: totalDays });
      return null;
    }

    const oldRate = Number(loan.interest_rate);
    let currentIndex = eligibleTiers.findIndex((t) => t.interest_rate === oldRate);

    if (currentIndex === -1) {
      const lowerTiers = eligibleTiers.filter((t) => t.interest_rate <= oldRate);
      if (!lowerTiers.length) {
        debug.log("updateInterestStepDown", "⏭️ No lower eligible rate found", { loan_id: loan.loan_id });
        return null;
      }
      const closestLowerRate = lowerTiers[lowerTiers.length - 1].interest_rate;
      currentIndex = eligibleTiers.findIndex((t) => t.interest_rate === closestLowerRate);
    }

    const newIndex = currentIndex - 1;
    if (newIndex < 0) {
      debug.log("updateInterestStepDown", "⏭️ Already at lowest eligible rate", {
        loan_id: loan.loan_id,
        current_rate: oldRate,
      });
      return null;
    }

    const targetTier = eligibleTiers[newIndex];
    const newRate = targetTier.interest_rate;

    if (newRate >= oldRate) {
      debug.warn("updateInterestStepDown", "⚠️ Step-down rate check failed", {
        loan_id: loan.loan_id,
        old_rate: oldRate,
        new_rate: newRate,
      });
      return null;
    }

    debug.log("updateInterestStepDown", "🎯 Target rate identified", {
      loan_id: loan.loan_id,
      old_rate: oldRate,
      new_rate: newRate,
      tier_change: `${currentIndex}→${newIndex}`,
    });

    let computedNextDue = calculateNextDueDate(loan);
    if (!computedNextDue) {
      computedNextDue = loan.next_due_date;
    }

    if (conn) {
      return await _executeInterestUpdate(conn, {
        loan, newRate, computedNextDue, oldRate, totalDays,
        currentIndex, newIndex, direction: "down"
      });
    }
    
    let connection;
    try {
      connection = await pool.getConnection();
      await connection.beginTransaction();
      
      const result = await _executeInterestUpdate(connection, {
        loan, newRate, computedNextDue, oldRate, totalDays,
        currentIndex, newIndex, direction: "down"
      });
      
      await connection.commit();
      return result;
      
    } catch (dbErr) {
      if (connection) await connection.rollback();
      debug.error("updateInterestStepDown", "💥 Transaction failed", dbErr);
      throw dbErr;
    } finally {
      if (connection) connection.release();
    }
    
  } catch (err) {
    debug.error("updateInterestStepDown", "❌ Process failed", {
      loan_id: loan?.loan_id,
      error: err.message,
    });
    return null;
  }
}

// ============================================================================
// STEP-UP INTEREST UPDATE
// ============================================================================

async function updateInterestStepUp(loan, conn = null) {
  debug.log("updateInterestStepUp", "🔄 Starting step-up process", {
    loan_id: loan?.loan_id,
    using_transaction_conn: !!conn,
  });

  try {
    if (!loan || !loan.loan_id || !loan.loan_date || !loan.scheme_details) {
      debug.warn("updateInterestStepUp", "Invalid loan object", { loan_id: loan?.loan_id });
      return null;
    }

    if (!["A", "O"].includes(loan.loan_status)) {
      debug.log("updateInterestStepUp", "⏭️ Loan not eligible", { loan_id: loan.loan_id });
      return null;
    }

    const scheme = parseSchemeDetails(loan.scheme_details, loan.loan_id);
    if (!scheme?.tiers || !Array.isArray(scheme.tiers)) {
      debug.log("updateInterestStepUp", "⏭️ No valid tiers in scheme", { loan_id: loan.loan_id });
      return null;
    }

    const totalDays = calculateLoanAgeInDays(loan);
    if (totalDays < 1) {
      debug.log("updateInterestStepUp", "⏭️ Loan too new for slab evaluation", { loan_id: loan.loan_id, total_days: totalDays });
      return null;
    }

    debug.log("updateInterestStepUp", "📅 Loan age calculated", {
      loan_id: loan.loan_id,
      total_days: totalDays,
    });

    const eligibleTiers = getEligibleTiers(scheme, totalDays);
    debug.log("updateInterestStepUp", "📊 Tier evaluation", {
      total_tiers: scheme.tiers.length,
      eligible_count: eligibleTiers.length,
      eligible_rates: eligibleTiers.map((t) => t.interest_rate),
    });

    if (!eligibleTiers.length) {
      debug.log("updateInterestStepUp", "⏭️ No eligible tiers", { loan_id: loan.loan_id, total_days: totalDays });
      return null;
    }

    const oldRate = Number(loan.interest_rate);
    let currentIndex = eligibleTiers.findIndex((t) => t.interest_rate === oldRate);

    if (currentIndex === -1) {
      const higherTiers = eligibleTiers.filter((t) => t.interest_rate >= oldRate);
      if (!higherTiers.length) {
        debug.log("updateInterestStepUp", "⏭️ No higher eligible rate found", { loan_id: loan.loan_id });
        return null;
      }
      const closestHigherRate = higherTiers[0].interest_rate;
      currentIndex = eligibleTiers.findIndex((t) => t.interest_rate === closestHigherRate);
    }

    const newIndex = currentIndex + 1;
    if (newIndex >= eligibleTiers.length) {
      debug.log("updateInterestStepUp", "⏭️ Already at highest eligible rate", {
        loan_id: loan.loan_id,
        current_rate: oldRate,
      });
      return null;
    }

    const targetTier = eligibleTiers[newIndex];
    const newRate = targetTier.interest_rate;

    if (newRate <= oldRate) {
      debug.warn("updateInterestStepUp", "⚠️ Step-up rate check failed", {
        loan_id: loan.loan_id,
        old_rate: oldRate,
        new_rate: newRate,
      });
      return null;
    }

    debug.log("updateInterestStepUp", "🎯 Target rate identified", {
      loan_id: loan.loan_id,
      old_rate: oldRate,
      new_rate: newRate,
      tier_change: `${currentIndex}→${newIndex}`,
    });

    let computedNextDue = calculateNextDueDate(loan);
    if (!computedNextDue) {
      computedNextDue = loan.next_due_date;
    }

    if (conn) {
      return await _executeInterestUpdate(conn, {
        loan, newRate, computedNextDue, oldRate, totalDays,
        currentIndex, newIndex, direction: "up"
      });
    }
    
    let connection;
    try {
      connection = await pool.getConnection();
      await connection.beginTransaction();
      
      const result = await _executeInterestUpdate(connection, {
        loan, newRate, computedNextDue, oldRate, totalDays,
        currentIndex, newIndex, direction: "up"
      });
      
      await connection.commit();
      return result;
      
    } catch (dbErr) {
      if (connection) await connection.rollback();
      debug.error("updateInterestStepUp", "💥 Transaction failed", dbErr);
      throw dbErr;
    } finally {
      if (connection) connection.release();
    }
    
  } catch (err) {
    debug.error("updateInterestStepUp", "❌ Process failed", {
      loan_id: loan?.loan_id,
      error: err.message,
    });
    return null;
  }
}

// ============================================================================
// INTERNAL: Execute legacy interest update
// ============================================================================

async function _executeLegacyUpdate(connection, { loan, newRate, computedNextDue, oldRate, totalDays, tier, mode }) {
  const updateResult = await connection.query(
    `UPDATE loan
     SET interest_rate = ?, next_due_date = ?, updated_at = NOW(), updated_by = 'SYSTEM'
     WHERE loan_id = ? AND tenant_id = ? AND branch_id = ? AND loan_status IN ('A', 'O')`,
    [newRate, computedNextDue, loan.loan_id, loan.tenant_id, loan.branch_id],
  );

  if (!updateResult?.affectedRows) {
    debug.warn("_executeLegacyUpdate", "⚠️ No rows affected", { loan_id: loan.loan_id });
    return null;
  }

  const remark = mode === "jump_high"
    ? `Interest slab update (JUMP TO HIGHEST): ${totalDays} days`
    : `Interest reduced to LOWEST eligible slab: ${totalDays} days`;

  await connection.query(
    `INSERT INTO loan_status_history
     (loan_id, old_status, new_status, changed_by, changed_at, remarks)
     VALUES (?, ?, ?, ?, NOW(), ?)`,
    [loan.loan_id, `RATE:${oldRate}%`, `RATE:${newRate}%`, "SYSTEM", remark],
  );

  debug.info("_executeLegacyUpdate", `✅ Legacy ${mode} completed`, {
    loan_id: loan.loan_id,
    old_rate: oldRate,
    new_rate: newRate,
  });

  return {
    loan_id: loan.loan_id,
    tenant_id: loan.tenant_id,
    branch_id: loan.branch_id,
    old_rate: oldRate,
    new_rate: newRate,
    total_days: totalDays,
    tier_applied: tier ? { min: tier.duration_min, max: tier.duration_max } : undefined,
  };
}

// ============================================================================
// LEGACY: Jump to highest eligible rate
// ============================================================================

async function updateInterestIfRequired(loan, conn = null) {
  debug.log("updateInterestIfRequired", "🔄 Legacy: Jump to highest eligible", {
    loan_id: loan?.loan_id,
    using_transaction_conn: !!conn,
  });

  try {
    if (!loan || !loan.loan_id || !loan.loan_date || !loan.scheme_details) return null;
    if (!["A", "O"].includes(loan.loan_status)) return null;

    const scheme = parseSchemeDetails(loan.scheme_details, loan.loan_id);
    if (!scheme?.tiers || !Array.isArray(scheme.tiers)) return null;

    const totalDays = calculateLoanAgeInDays(loan);
    if (totalDays < 1) return null;

    const tiers = scheme.tiers.map((t) => ({
      ...t,
      duration_min: Number(t.duration_min),
      duration_max: t.duration_max != null ? Number(t.duration_max) : Infinity,
      interest_rate: Number(t.interest_rate),
    })).sort((a, b) => a.duration_min - b.duration_min);

    let tier = tiers.find((t) => totalDays >= t.duration_min && totalDays <= t.duration_max);
    if (!tier && totalDays > tiers[tiers.length - 1].duration_min) {
      tier = tiers[tiers.length - 1];
    }
    if (!tier) return null;

    const oldRate = Number(loan.interest_rate);
    const newRate = tier.interest_rate;
    if (newRate <= oldRate) return null;

    let computedNextDue = calculateNextDueDate(loan) || loan.next_due_date;

    if (conn) {
      return await _executeLegacyUpdate(conn, {
        loan, newRate, computedNextDue, oldRate, totalDays, tier, mode: "jump_high"
      });
    }
    
    let connection;
    try {
      connection = await pool.getConnection();
      await connection.beginTransaction();
      
      const result = await _executeLegacyUpdate(connection, {
        loan, newRate, computedNextDue, oldRate, totalDays, tier, mode: "jump_high"
      });
      
      await connection.commit();
      return result;
      
    } catch (dbErr) {
      if (connection) await connection.rollback();
      throw dbErr;
    } finally {
      if (connection) connection.release();
    }
    
  } catch (err) {
    debug.error("updateInterestIfRequired", "❌ Failed", {
      loan_id: loan?.loan_id,
      error: err.message,
    });
    return null;
  }
}

// ============================================================================
// LEGACY: Jump to lowest eligible rate
// ============================================================================

async function updateInterestToLowInterest(loan, conn = null) {
  debug.log("updateInterestToLowInterest", "🔄 Legacy: Jump to lowest eligible", {
    loan_id: loan?.loan_id,
    using_transaction_conn: !!conn,
  });

  try {
    if (!loan || !loan.loan_id || !loan.loan_date || !loan.scheme_details) return null;
    if (!["A", "O"].includes(loan.loan_status)) return null;

    const scheme = parseSchemeDetails(loan.scheme_details, loan.loan_id);
    if (!scheme?.tiers || !Array.isArray(scheme.tiers)) return null;

    const totalDays = calculateLoanAgeInDays(loan);
    if (totalDays < 1) return null;

    const tiers = scheme.tiers
      .map((t) => ({ ...t, duration_min: Number(t.duration_min), interest_rate: Number(t.interest_rate) }))
      .sort((a, b) => a.duration_min - b.duration_min);

    const eligibleTiers = tiers.filter((t) => totalDays >= t.duration_min);
    if (!eligibleTiers.length) return null;

    const lowestTier = eligibleTiers.reduce((minTier, t) =>
      t.interest_rate < minTier.interest_rate ? t : minTier
    );

    const oldRate = Number(loan.interest_rate);
    const newRate = lowestTier.interest_rate;
    if (newRate >= oldRate) return null;

    let computedNextDue = calculateNextDueDate(loan) || loan.next_due_date;

    if (conn) {
      return await _executeLegacyUpdate(conn, {
        loan, newRate, computedNextDue, oldRate, totalDays, tier: lowestTier, mode: "jump_low"
      });
    }
    
    let connection;
    try {
      connection = await pool.getConnection();
      await connection.beginTransaction();
      
      const result = await _executeLegacyUpdate(connection, {
        loan, newRate, computedNextDue, oldRate, totalDays, tier: lowestTier, mode: "jump_low"
      });
      
      await connection.commit();
      return result;
      
    } catch (dbErr) {
      if (connection) await connection.rollback();
      throw dbErr;
    } finally {
      if (connection) connection.release();
    }
    
  } catch (err) {
    debug.error("updateInterestToLowInterest", "❌ Failed", {
      loan_id: loan?.loan_id,
      error: err.message,
    });
    return null;
  }
}

// ============================================================================
// MARK MATURED LOANS
// ============================================================================

async function markMaturedLoans(tenant_id, branch_id = null, conn = null) {
  debug.log("markMaturedLoans", "📅 Checking matured loans", {
    tenant_id,
    branch_id: branch_id || "ALL",
    today: getTodayIST(),
    using_transaction_conn: !!conn,
  });

  try {
    const todayStr = getTodayIST();

    let query = `
      UPDATE loan
      SET loan_status = 'O', updated_at = NOW()
      WHERE loan_status = 'A'
      AND tenant_id = ?
      AND (
        CASE
          WHEN interest_calculation_period = 'D'
          THEN DATE_ADD(loan_date, INTERVAL loan_tenure DAY)
          WHEN interest_calculation_period = 'M'
          THEN DATE_ADD(loan_date, INTERVAL loan_tenure MONTH)
          WHEN interest_calculation_period = 'Y'
          THEN DATE_ADD(loan_date, INTERVAL loan_tenure YEAR)
        END
      ) <= ?
    `;
    const params = [tenant_id, todayStr];

    if (branch_id) {
      query += ` AND branch_id = ?`;
      params.push(branch_id);
    }

    debug.log("markMaturedLoans", "Executing maturity query", {
      query_preview: query.substring(0, 300) + "...",
      params_count: params.length,
    });

    const result = conn 
      ? await conn.query(query, params)
      : await dbQuery(query, params);
      
    const updatedCount = result?.affectedRows || 0;

    debug.info("markMaturedLoans", "✅ Maturity check complete", {
      updated_count: updatedCount,
      tenant_id,
      branch_id: branch_id || "ALL",
    });

    return updatedCount;
    
  } catch (err) {
    debug.error("markMaturedLoans", "❌ Failed", err);
    return 0;
  }
}

// ============================================================================
// CRON JOB ORCHESTRATION
// ============================================================================

let isRunning = false;

async function runDailyInterestUpdate({ tenantId, branchId = null }) {
  if (isRunning) {
    console.log("⚠️ Job already running, skipping...");
    debug.warn("runDailyInterestUpdate", "⚠️ Job already running, skipping");
    return { success: false, reason: "ALREADY_RUNNING" };
  }

  isRunning = true;
  const jobStartTime = Date.now();
  
  console.log("\n" + "=".repeat(50));
  console.log("🔄 DAILY INTEREST JOB START");
  console.log("=".repeat(50));
  console.log(`📍 Tenant: ${tenantId}`);
  console.log(`📍 Branch: ${branchId || "ALL BRANCHES"}`);
  console.log(`🕐 Server Time: ${new Date().toString()}`);
  console.log(`🌐 IST Date: ${getTodayIST()}`);
  console.log(`📦 Batch Size: ${BATCH_SIZE}`);
  console.log("-".repeat(50));

  debug.log("runDailyInterestUpdate", "🚀 Job started", {
    tenant_id: tenantId,
    branch_id: branchId || "ALL",
    server_time: new Date().toISOString(),
    ist_date: getTodayIST(),
    batch_size: BATCH_SIZE,
  });

  let conn;
  
  try {
    conn = await pool.getConnection();
    debug.log("runDailyInterestUpdate", "🔗 Single connection acquired for job");

    const loans = await getAllActiveLoans(tenantId, branchId, conn);
    console.log(`📋 Found ${loans.length} loan(s) with next_due_date = yesterday`);
    debug.log("runDailyInterestUpdate", "📋 Loans fetched", {
      count: loans.length,
      loan_ids: loans.map((l) => l.loan_id).slice(0, 10),
    });

    let updatedLoans = [];
    let successCount = 0;
    let skipCount = 0;
    let errorCount = 0;

    for (let i = 0; i < loans.length; i += BATCH_SIZE) {
      if (Date.now() - jobStartTime > JOB_TIMEOUT_MS) {
        debug.warn("runDailyInterestUpdate", "⏰ Job timeout reached, stopping");
        console.log("⏰ Job timeout reached, stopping early");
        break;
      }

      const batch = loans.slice(i, i + BATCH_SIZE);
      const batchNum = Math.floor(i / BATCH_SIZE) + 1;
      const totalBatches = Math.ceil(loans.length / BATCH_SIZE);
      
      console.log(`🔄 Processing batch ${batchNum}/${totalBatches} (${batch.length} loans)...`);
      debug.log("runDailyInterestUpdate", `🔄 Processing batch ${batchNum}/${totalBatches}`, {
        batch_size: batch.length,
        loan_ids: batch.map(l => l.loan_id),
      });

      for (const loan of batch) {
        try {
          debug.log("runDailyInterestUpdate", "🔄 Processing loan", {
            loan_id: loan.loan_id,
            current_rate: loan.interest_rate,
          });

          const updated = await updateInterestIfRequired(loan, conn);

          if (updated) {
            updatedLoans.push(updated);
            successCount++;
            console.log(`   ✅ Loan ${loan.loan_id}: ${updated.old_rate}% → ${updated.new_rate}%`);
          } else {
            skipCount++;
          }
        } catch (loanErr) {
          errorCount++;
          debug.error("runDailyInterestUpdate", "❌ Loan processing failed", {
            loan_id: loan.loan_id,
            error: loanErr.message,
          });
          console.error(`   ❌ Loan ${loan.loan_id}: ${loanErr.message}`);
        }
      }
      
      await new Promise(resolve => setTimeout(resolve, 50));
    }

    console.log(`📊 Interest updates: ${successCount} succeeded, ${skipCount} skipped, ${errorCount} errors`);
    debug.log("runDailyInterestUpdate", "📊 Processing summary", {
      total_processed: loans.length,
      success_count: successCount,
      skip_count: skipCount,
      error_count: errorCount,
    });

    const maturedCount = await markMaturedLoans(tenantId, branchId, conn);
    console.log(`📅 Maturity check: ${maturedCount} loan(s) marked overdue`);
    debug.log("runDailyInterestUpdate", "📅 Maturity check", { matured_count: maturedCount });

    await conn.commit();
    
    logger.info(`🎯 Job complete for tenant ${tenantId}: ${updatedLoans.length} rate updates, ${maturedCount} matured loans.`);
    console.log("-".repeat(50));
    console.log("✅ DAILY INTEREST JOB END");
    console.log("=".repeat(50) + "\n");

    debug.info("runDailyInterestUpdate", "🎉 Job completed successfully", {
      tenant_id: tenantId,
      branch_id: branchId,
      processed_count: loans.length,
      updated_count: updatedLoans.length,
      matured_count: maturedCount,
      error_count: errorCount,
      duration_ms: Date.now() - jobStartTime,
    });

    return {
      success: true,
      tenant_id: tenantId,
      branch_id: branchId,
      processed_count: loans.length,
      updated_loans: updatedLoans,
      matured_count: maturedCount,
      error_count: errorCount,
      duration_ms: Date.now() - jobStartTime,
      timestamp: new Date().toISOString(),
    };
    
  } catch (err) {
    if (conn) {
      try { await conn.rollback(); } catch (e) { /* ignore */ }
    }
    
    debug.error("runDailyInterestUpdate", "💥 Job FAILED", {
      tenant_id: tenantId,
      branch_id: branchId,
      error: err.message,
      stack: err.stack?.split("\n")[1]?.trim(),
    });
    logger.error("❌ Daily interest job FAILED:", err);
    console.error("💥 Job terminated with error:", err.message);
    throw err;
    
  } finally {
    if (conn) {
      conn.release();
      debug.log("runDailyInterestUpdate", "🔓 Job connection released");
    }
    isRunning = false;
    debug.log("runDailyInterestUpdate", "🏁 Job lock released");
  }
}

// ============================================================================
// MANUAL TRIGGERS
// ============================================================================

async function runDailyInterestUpdateInstant(tenant_id, branch_id, loan_id) {
  debug.log("runDailyInterestUpdateInstant", "⬇️ Manual step-down request", {
    tenant_id, branch_id, loan_id,
  });
  console.log(`\n⬇️  Manual Step-DOWN Request: Loan ${loan_id}`);

  const loan = await getActiveLoansByLoanId(tenant_id, branch_id, loan_id);
  if (!loan) {
    debug.warn("runDailyInterestUpdateInstant", "⚠️ Loan not found or inactive", { tenant_id, branch_id, loan_id });
    console.log(`⚠️ Loan ${loan_id} not found or not active`);
    return null;
  }

  debug.log("runDailyInterestUpdateInstant", "📦 Loan fetched", {
    loan_id: loan.loan_id,
    status: loan.loan_status,
    current_rate: loan.interest_rate,
  });

  const updated = await updateInterestStepDown(loan, null);

  if (updated) {
    console.log(`✅ SUCCESS: Loan ${loan_id} interest stepped DOWN ${updated.old_rate}% → ${updated.new_rate}%`);
    debug.info("runDailyInterestUpdateInstant", "✅ Step-down successful", {
      loan_id, old_rate: updated.old_rate, new_rate: updated.new_rate,
    });
  } else {
    console.log(`ℹ️  No change: Loan ${loan_id} already at lowest eligible rate or ineligible`);
  }
  return updated;
}

async function runDailyInterestUpdateInstant2(tenant_id, branch_id, loan_id) {
  debug.log("runDailyInterestUpdateInstant2", "⬆️ Manual step-up request", {
    tenant_id, branch_id, loan_id,
  });
  console.log(`\n⬆️  Manual Step-UP Request: Loan ${loan_id}`);

  const loan = await getActiveLoansByLoanId(tenant_id, branch_id, loan_id);
  if (!loan) {
    debug.warn("runDailyInterestUpdateInstant2", "⚠️ Loan not found or inactive", { tenant_id, branch_id, loan_id });
    console.log(`⚠️ Loan ${loan_id} not found or not active`);
    return null;
  }

  debug.log("runDailyInterestUpdateInstant2", "📦 Loan fetched", {
    loan_id: loan.loan_id,
    status: loan.loan_status,
    current_rate: loan.interest_rate,
  });

  const updated = await updateInterestStepUp(loan, null);

  if (updated) {
    console.log(`✅ SUCCESS: Loan ${loan_id} interest stepped UP ${updated.old_rate}% → ${updated.new_rate}%`);
    debug.info("runDailyInterestUpdateInstant2", "✅ Step-up successful", {
      loan_id, old_rate: updated.old_rate, new_rate: updated.new_rate,
    });
  } else {
    console.log(`ℹ️  No change: Loan ${loan_id} already at highest eligible rate or ineligible`);
  }
  return updated;
}

// ============================================================================
// TENANT METADATA
// ============================================================================

const updateTenantLastRunDate = async (tenantId, todayDate) => {
  debug.log("updateTenantLastRunDate", "📝 Updating tenant last run", {
    tenant_id: tenantId,
    run_date: todayDate,
  });

  try {
    const result = await dbQuery(
      `UPDATE tenant
       SET last_interest_run = ?, updated_at = NOW()
       WHERE tenant_id = ?`,
      [todayDate, tenantId],
    );

    debug.log("updateTenantLastRunDate", "✅ Update completed", {
      tenant_id: tenantId,
      affected_rows: result.affectedRows,
    });
    return result.affectedRows;
  } catch (err) {
    debug.error("updateTenantLastRunDate", "❌ Failed", err);
    logger.error(`Failed to update last_interest_run for tenant ${tenantId}`, err);
    throw err;
  }
};

/**
 * 🔧 FIX #31 — DISTRIBUTED-SAFE CLAIM.
 *
 * The old flow ran the interest calculation and THEN wrote last_interest_run.
 * With an in-process lock only, two PM2 workers (or two replicas) would each
 * see last_interest_run != today, both run the accrual, and the borrower would
 * be charged twice.
 *
 * This claims the day ATOMICALLY and up front: the UPDATE only affects a row
 * whose last_interest_run is not already today, so exactly ONE worker across
 * the whole cluster gets affectedRows === 1 and proceeds; every other worker
 * gets 0 and skips. The database is the single point of coordination, so it
 * works regardless of how many processes are running.
 *
 * @returns {boolean} true if THIS caller won the claim and should run the job.
 */
const claimTenantInterestRun = async (tenantId, todayDate) => {
  try {
    const result = await dbQuery(
      `UPDATE tenant
          SET last_interest_run = ?, updated_at = NOW()
        WHERE tenant_id = ?
          AND (last_interest_run IS NULL OR last_interest_run <> ?)`,
      [todayDate, tenantId, todayDate],
    );
    return result.affectedRows === 1;
  } catch (err) {
    debug.error("claimTenantInterestRun", "❌ Failed", err);
    logger.error(`Failed to claim interest run for tenant ${tenantId}`, err);
    // On error, do NOT claim — safer to skip than to risk a double run.
    return false;
  }
};

// ============================================================================
// EXPORTS
// ============================================================================
module.exports = {
  getAllActiveLoans,
  getActiveLoansByLoanId,
  updateInterestStepDown,
  updateInterestStepUp,
  updateInterestIfRequired,
  updateInterestToLowInterest,
  markMaturedLoans,
  runDailyInterestUpdate,
  claimTenantInterestRun,
  runDailyInterestUpdateInstant,
  runDailyInterestUpdateInstant2,
  updateTenantLastRunDate,
  calculateNextDueDate,
  getTodayIST,
  CONFIG: {
    BATCH_SIZE,
    JOB_TIMEOUT_MS,
    TIMEZONE,
  },
};
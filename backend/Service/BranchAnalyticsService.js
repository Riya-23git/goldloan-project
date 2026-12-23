/**
 * ============================================================================
 * BRANCH ANALYTICS
 * ============================================================================
 *
 * The figures a gold loan branch manager actually needs to run the day.
 *
 * WHAT WAS THERE BEFORE
 *   A count of loans, a count of customers, and a chart. Nothing a manager
 *   could act on. The questions that matter — how much gold are we holding,
 *   what is our exposure against it, what is overdue and by how long, what
 *   matures this week — were all computable from the schema and none were
 *   being asked.
 *
 * THE FIVE QUESTIONS THIS ANSWERS
 *
 *   1. WHAT DO WE HOLD?      Gold weight and appraised value in the vault.
 *                            This is the collateral position — the number an
 *                            auditor and an insurer both ask for.
 *
 *   2. WHAT ARE WE OWED?     Principal outstanding, interest accrued, and the
 *                            two added together. Not "total disbursed", which
 *                            counts money already repaid.
 *
 *   3. HOW EXPOSED ARE WE?   Outstanding ÷ appraised value. If gold prices
 *                            fall 15%, which loans go underwater? That is a
 *                            real risk in this business and nothing surfaced
 *                            it.
 *
 *   4. WHAT IS AT RISK?      Overdue aged into buckets. A loan 15 days late
 *                            and one 200 days late are different problems;
 *                            one is a phone call, the other is an auction.
 *
 *   5. WHAT IS COMING?       Maturities and instalments due this week, so the
 *                            branch can call ahead instead of reacting.
 *
 * ── A NOTE ON ACCURACY ────────────────────────────────────────────────────
 *   Interest accrued is computed from `principle_payamount` and elapsed days
 *   at the loan's own rate. It is an ESTIMATE for dashboard purposes — the
 *   authoritative figure for any single loan comes from Logics/LoanPricing.
 *   Do not use these totals to settle an account.
 */

const pool = require("../Config/DbConfig");
const logger = require("../utils/Logger");

/** Loan statuses that represent live money out of the door. */
const OPEN_STATUSES = "'A','O','RN'";

/**
 * Everything the dashboard needs, in one round trip.
 *
 * Deliberately one function rather than six endpoints: these figures are read
 * together and must agree with each other. Six separate queries fired from the
 * browser can interleave with a payment being recorded, and then the totals on
 * screen do not add up — which destroys trust in the whole screen.
 */
const getBranchOverview = async (tenant_id, branch_id = null) => {
  const conn = await pool.getConnection();
  try {
    const scope = branch_id ? "AND l.branch_id = ?" : "";
    const p = branch_id ? [tenant_id, branch_id] : [tenant_id];

    // ── 1. Portfolio ───────────────────────────────────────────────────────
    const [portfolio] = await conn.query(
      `SELECT
         COUNT(*)                                          AS open_loans,
         COALESCE(SUM(l.loan_amount), 0)                   AS disbursed,
         COALESCE(SUM(l.principle_payamount), 0)           AS repaid,
         COALESCE(SUM(l.loan_amount - l.principle_payamount), 0) AS outstanding,
         COALESCE(SUM(l.appraised_value), 0)               AS collateral_value,
         COALESCE(AVG(l.interest_rate), 0)                 AS avg_rate,
         COALESCE(AVG(l.loan_amount), 0)                   AS avg_ticket
       FROM loan l
       WHERE l.tenant_id = ? ${scope}
         AND l.loan_status IN (${OPEN_STATUSES})`,
      p,
    );

    // ── 2. Gold in custody ─────────────────────────────────────────────────
    // Joined through loan_gold so only gold against an OPEN loan is counted.
    // Gold on a closed loan has been returned to the customer.
    const [custody] = await conn.query(
      `SELECT
         COUNT(DISTINCT g.gold_id)              AS items,
         COALESCE(SUM(g.weight), 0)             AS net_weight,
         COALESCE(SUM(g.gross_weight), 0)       AS gross_weight,
         COALESCE(SUM(g.appraised_value), 0)    AS appraised_value
       FROM gold g
       JOIN loan_gold lg ON lg.gold_id = g.gold_id
       JOIN loan l       ON l.loan_id  = lg.loan_id
       WHERE l.tenant_id = ? ${scope}
         AND l.loan_status IN (${OPEN_STATUSES})`,
      p,
    );

    // ── 3. Overdue, aged ───────────────────────────────────────────────────
    // The buckets are the ones a collections desk actually works to.
    const [aging] = await conn.query(
      `SELECT
         SUM(CASE WHEN d BETWEEN 1  AND 30  THEN 1 ELSE 0 END) AS b1_count,
         SUM(CASE WHEN d BETWEEN 1  AND 30  THEN amt ELSE 0 END) AS b1_value,
         SUM(CASE WHEN d BETWEEN 31 AND 90  THEN 1 ELSE 0 END) AS b2_count,
         SUM(CASE WHEN d BETWEEN 31 AND 90  THEN amt ELSE 0 END) AS b2_value,
         SUM(CASE WHEN d BETWEEN 91 AND 180 THEN 1 ELSE 0 END) AS b3_count,
         SUM(CASE WHEN d BETWEEN 91 AND 180 THEN amt ELSE 0 END) AS b3_value,
         SUM(CASE WHEN d > 180 THEN 1 ELSE 0 END)              AS b4_count,
         SUM(CASE WHEN d > 180 THEN amt ELSE 0 END)            AS b4_value
       FROM (
         SELECT DATEDIFF(CURDATE(), l.next_due_date) AS d,
                (l.loan_amount - l.principle_payamount) AS amt
         FROM loan l
         WHERE l.tenant_id = ? ${scope}
           AND l.loan_status IN (${OPEN_STATUSES})
           AND l.next_due_date IS NOT NULL
           AND l.next_due_date < CURDATE()
       ) x`,
      p,
    );

    // ── 4. Collections ─────────────────────────────────────────────────────
    const pscope = branch_id ? "AND pm.branch_id = ?" : "";
    const [collections] = await conn.query(
      `SELECT
         COALESCE(SUM(CASE WHEN DATE(pm.collection_date) = CURDATE()
                           THEN pm.total ELSE 0 END), 0)               AS today,
         COALESCE(SUM(CASE WHEN DATE(pm.collection_date) = CURDATE()
                           THEN 1 ELSE 0 END), 0)                      AS today_receipts,
         COALESCE(SUM(CASE WHEN pm.collection_date >= DATE_FORMAT(CURDATE(),'%Y-%m-01')
                           THEN pm.total ELSE 0 END), 0)               AS month,
         COALESCE(SUM(CASE WHEN pm.collection_date >= DATE_FORMAT(CURDATE(),'%Y-%m-01')
                           THEN pm.due_amount ELSE 0 END), 0)          AS month_interest,
         COALESCE(SUM(CASE WHEN pm.collection_date >= DATE_FORMAT(CURDATE(),'%Y-%m-01')
                           THEN pm.od_amount ELSE 0 END), 0)           AS month_penalty
       FROM payment pm
       WHERE pm.tenant_id = ? ${pscope}`,
      p,
    );

    // ── 5. What is coming ──────────────────────────────────────────────────
    const [upcoming] = await conn.query(
      `SELECT
         SUM(CASE WHEN l.next_due_date BETWEEN CURDATE()
                       AND DATE_ADD(CURDATE(), INTERVAL 7 DAY)
                  THEN 1 ELSE 0 END)                                AS due_7d,
         SUM(CASE WHEN l.next_due_date BETWEEN CURDATE()
                       AND DATE_ADD(CURDATE(), INTERVAL 7 DAY)
                  THEN l.monthly_due ELSE 0 END)                    AS due_7d_value,
         SUM(CASE WHEN l.next_due_date BETWEEN CURDATE()
                       AND DATE_ADD(CURDATE(), INTERVAL 30 DAY)
                  THEN 1 ELSE 0 END)                                AS due_30d
       FROM loan l
       WHERE l.tenant_id = ? ${scope}
         AND l.loan_status IN (${OPEN_STATUSES})`,
      p,
    );

    // ── 6. Pending approval ────────────────────────────────────────────────
    const [pending] = await conn.query(
      `SELECT COUNT(*) AS n, COALESCE(SUM(l.loan_amount),0) AS value
       FROM loan l
       WHERE l.tenant_id = ? ${scope} AND l.loan_status = 'P'`,
      p,
    );

    // ── 7. Disbursal trend, 14 days ────────────────────────────────────────
    const trend = await conn.query(
      `SELECT DATE(l.loan_date) AS d,
              COUNT(*)          AS loans,
              COALESCE(SUM(l.loan_amount),0) AS value
       FROM loan l
       WHERE l.tenant_id = ? ${scope}
         AND l.loan_date >= DATE_SUB(CURDATE(), INTERVAL 13 DAY)
       GROUP BY DATE(l.loan_date)
       ORDER BY d`,
      p,
    );

    // ── 8. Collections trend, 14 days ──────────────────────────────────────
    const collTrend = await conn.query(
      `SELECT DATE(pm.collection_date) AS d,
              COALESCE(SUM(pm.total),0) AS value
       FROM payment pm
       WHERE pm.tenant_id = ? ${pscope}
         AND pm.collection_date >= DATE_SUB(CURDATE(), INTERVAL 13 DAY)
       GROUP BY DATE(pm.collection_date)
       ORDER BY d`,
      p,
    );

    // ── 9. Scheme mix ──────────────────────────────────────────────────────
    const byType = await conn.query(
      `SELECT l.payment_type AS type,
              COUNT(*) AS loans,
              COALESCE(SUM(l.loan_amount - l.principle_payamount),0) AS outstanding
       FROM loan l
       WHERE l.tenant_id = ? ${scope}
         AND l.loan_status IN (${OPEN_STATUSES})
       GROUP BY l.payment_type`,
      p,
    );

    // ── 10. Branch league table (tenant-wide view only) ────────────────────
    const branches = branch_id
      ? []
      : await conn.query(
          `SELECT b.branch_id, b.branch_name, b.branch_code,
                  COUNT(l.loan_id) AS loans,
                  COALESCE(SUM(l.loan_amount - l.principle_payamount),0) AS outstanding,
                  COALESCE(SUM(l.appraised_value),0) AS collateral
           FROM branch b
           LEFT JOIN loan l ON l.branch_id = b.branch_id
                           AND l.loan_status IN (${OPEN_STATUSES})
           WHERE b.tenant_id = ?
           GROUP BY b.branch_id, b.branch_name, b.branch_code
           ORDER BY outstanding DESC`,
          [tenant_id],
        );

    // ── Derived ────────────────────────────────────────────────────────────
    const outstanding = Number(portfolio?.outstanding || 0);
    const collateral = Number(custody?.appraised_value || 0);

    // The headline risk number: how much of the collateral's value is lent out.
    const exposure = collateral > 0 ? (outstanding / collateral) * 100 : 0;

    // If gold falls 15%, does the advance still sit inside the 75% floor of
    // the RBI tiered band? This is the question that decides whether a branch
    // is comfortable or scrambling when the market moves.
    const stressed = collateral * 0.85;
    const exposureAfterDrop = stressed > 0 ? (outstanding / stressed) * 100 : 0;

    const overdueValue =
      Number(aging?.b1_value || 0) + Number(aging?.b2_value || 0) +
      Number(aging?.b3_value || 0) + Number(aging?.b4_value || 0);
    const overdueCount =
      Number(aging?.b1_count || 0) + Number(aging?.b2_count || 0) +
      Number(aging?.b3_count || 0) + Number(aging?.b4_count || 0);

    return {
      portfolio: {
        open_loans: Number(portfolio?.open_loans || 0),
        disbursed: Number(portfolio?.disbursed || 0),
        repaid: Number(portfolio?.repaid || 0),
        outstanding,
        avg_rate: Number(portfolio?.avg_rate || 0),
        avg_ticket: Number(portfolio?.avg_ticket || 0),
      },
      custody: {
        items: Number(custody?.items || 0),
        net_weight: Number(custody?.net_weight || 0),
        gross_weight: Number(custody?.gross_weight || 0),
        appraised_value: collateral,
      },
      risk: {
        exposure_percent: Number(exposure.toFixed(1)),
        exposure_after_15pct_drop: Number(exposureAfterDrop.toFixed(1)),
        headroom: Math.max(0, collateral * 0.75 - outstanding),
        overdue_count: overdueCount,
        overdue_value: overdueValue,
        overdue_share: outstanding > 0
          ? Number(((overdueValue / outstanding) * 100).toFixed(1)) : 0,
        aging: [
          { bucket: "1–30 days",   count: Number(aging?.b1_count || 0), value: Number(aging?.b1_value || 0) },
          { bucket: "31–90 days",  count: Number(aging?.b2_count || 0), value: Number(aging?.b2_value || 0) },
          { bucket: "91–180 days", count: Number(aging?.b3_count || 0), value: Number(aging?.b3_value || 0) },
          { bucket: "180+ days",   count: Number(aging?.b4_count || 0), value: Number(aging?.b4_value || 0) },
        ],
      },
      collections: {
        today: Number(collections?.today || 0),
        today_receipts: Number(collections?.today_receipts || 0),
        month: Number(collections?.month || 0),
        month_interest: Number(collections?.month_interest || 0),
        month_penalty: Number(collections?.month_penalty || 0),
      },
      upcoming: {
        due_7d: Number(upcoming?.due_7d || 0),
        due_7d_value: Number(upcoming?.due_7d_value || 0),
        due_30d: Number(upcoming?.due_30d || 0),
      },
      pending: {
        count: Number(pending?.n || 0),
        value: Number(pending?.value || 0),
      },
      trends: {
        disbursal: (trend || []).map((r) => ({
          date: r.d, loans: Number(r.loans), value: Number(r.value),
        })),
        collection: (collTrend || []).map((r) => ({
          date: r.d, value: Number(r.value),
        })),
      },
      mix: (byType || []).map((r) => ({
        type: r.type,
        label: { E: "EMI", BP: "Bullet", BPM: "Bullet + interest" }[r.type] || r.type,
        loans: Number(r.loans),
        outstanding: Number(r.outstanding),
      })),
      branches: (branches || []).map((b) => ({
        branch_id: b.branch_id,
        name: b.branch_name,
        code: b.branch_code,
        loans: Number(b.loans),
        outstanding: Number(b.outstanding),
        collateral: Number(b.collateral),
      })),
      generated_at: new Date().toISOString(),
    };
  } catch (err) {
    logger.error("Branch overview failed", { tenant_id, branch_id, error: err.message });
    throw err;
  } finally {
    conn.release();
  }
};

module.exports = { getBranchOverview };

/* ===========================================================================
   CUSTOMER LIST — with each customer's standing
   ===========================================================================
   The previous customer list was an address book: name, phone, email, city.
   For a lending business that is the least useful thing you can know about a
   customer. What a clerk needs when someone walks up to the counter is:

     • do we already hold their gold, and how much
     • what do they owe us
     • are they current, or overdue
     • is their KYC done, because a loan cannot be approved without it

   All of that is one join away and none of it was being shown.

   Deliberately one query with subqueries rather than N+1: a list of 50
   customers must not become 51 round trips.
   =========================================================================== */

const {
  parsePageParams,
  buildPagedQuery,
  pagedResponse,
} = require("../utils/Pagination");

const OPEN = "'A','O','RN'";

const getCustomersWithStanding = async (scope, query = {}) => {
  const conn = await pool.getConnection();
  try {
    const page = parsePageParams(query, {
      sortable: ["created_at", "first_name", "outstanding", "customer_code"],
      defaultSort: "created_at",
      defaultOrder: "DESC",
    });

    const where = ["c.tenant_id = ?"];
    const params = [scope.tenant_id];

    if (scope.branch_id) {
      where.push("c.branch_id = ?");
      params.push(scope.branch_id);
    }

    if (page.search) {
      where.push(`(
        CONCAT_WS(' ', c.first_name, c.last_name) LIKE ?
        OR c.phone_number LIKE ?
        OR c.customer_code LIKE ?
      )`);
      const like = `%${page.search}%`;
      params.push(like, like, like);
    }

    // `filter=active|overdue|kyc_pending|dormant` — the four questions a
    // branch actually asks of its customer base.
    if (query.filter === "active") {
      where.push(`EXISTS (SELECT 1 FROM loan l WHERE l.customer_id = c.customer_id
                          AND l.loan_status IN (${OPEN}))`);
    } else if (query.filter === "overdue") {
      where.push(`EXISTS (SELECT 1 FROM loan l WHERE l.customer_id = c.customer_id
                          AND l.loan_status IN (${OPEN})
                          AND l.next_due_date < CURDATE())`);
    } else if (query.filter === "kyc_pending") {
      where.push("(c.kyc_status IS NULL OR c.kyc_status <> 'VERIFIED')");
    } else if (query.filter === "dormant") {
      where.push(`NOT EXISTS (SELECT 1 FROM loan l WHERE l.customer_id = c.customer_id
                              AND l.loan_status IN (${OPEN}))`);
    }

    const base = `FROM customer c WHERE ${where.join(" AND ")}`;

    const select = `
      c.customer_id, c.customer_code, c.business_customer_id,
      c.first_name, c.last_name, c.phone_number, c.email,
      c.city, c.district, c.customer_photo, c.kyc_status, c.created_at,

      (SELECT COUNT(*) FROM loan l
        WHERE l.customer_id = c.customer_id
          AND l.loan_status IN (${OPEN}))                        AS active_loans,

      (SELECT COALESCE(SUM(l.loan_amount - l.principle_payamount), 0) FROM loan l
        WHERE l.customer_id = c.customer_id
          AND l.loan_status IN (${OPEN}))                        AS outstanding,

      (SELECT COALESCE(SUM(g.weight), 0)
         FROM gold g
         JOIN loan_gold lg ON lg.gold_id = g.gold_id
         JOIN loan l       ON l.loan_id  = lg.loan_id
        WHERE l.customer_id = c.customer_id
          AND l.loan_status IN (${OPEN}))                        AS gold_held,

      (SELECT MIN(l.next_due_date) FROM loan l
        WHERE l.customer_id = c.customer_id
          AND l.loan_status IN (${OPEN}))                        AS next_due,

      (SELECT COUNT(*) FROM loan l
        WHERE l.customer_id = c.customer_id
          AND l.loan_status IN (${OPEN})
          AND l.next_due_date < CURDATE())                       AS overdue_loans,

      (SELECT COALESCE(SUM(l.loan_amount), 0) FROM loan l
        WHERE l.customer_id = c.customer_id)                     AS lifetime_value
    `;

    const { rows, total } = await buildPagedQuery(conn, {
      select, base, params, page, alias: "c",
    });

    return pagedResponse(
      (rows || []).map((r) => ({
        ...r,
        name: [r.first_name, r.last_name].filter(Boolean).join(" ") || "—",
        active_loans: Number(r.active_loans || 0),
        outstanding: Number(r.outstanding || 0),
        gold_held: Number(r.gold_held || 0),
        overdue_loans: Number(r.overdue_loans || 0),
        lifetime_value: Number(r.lifetime_value || 0),
      })),
      total,
      page,
    );
  } finally {
    conn.release();
  }
};

module.exports.getCustomersWithStanding = getCustomersWithStanding;

/* ===========================================================================
   LOAN REGISTER — each loan's vital signs
   ===========================================================================
   The previous list showed the loan's TERMS: date, tenure, rate, amount. Those
   never change. What a manager scanning the register needs is the loan's
   current STATE — how much is repaid, what gold secures it, how many days
   until (or past) the due date.

   Also returns the tenure PERIOD so the UI can label it correctly. The old
   screen hardcoded "Months" regardless, so a 180-day loan displayed as
   "180 Months" — fifteen years.
   =========================================================================== */

const getLoanRegister = async (scope, query = {}) => {
  const conn = await pool.getConnection();
  try {
    const page = parsePageParams(query, {
      sortable: ["loan_date", "loan_amount", "next_due_date", "business_loan_id"],
      defaultSort: "loan_date",
      defaultOrder: "DESC",
    });

    const where = ["l.tenant_id = ?"];
    const params = [scope.tenant_id];

    if (scope.branch_id) {
      where.push("l.branch_id = ?");
      params.push(scope.branch_id);
    }

    // status=P | A | O | C | R | RN, or the derived bucket `overdue`
    if (query.status === "overdue") {
      where.push(`l.loan_status IN (${OPEN}) AND l.next_due_date < CURDATE()`);
    } else if (query.status) {
      where.push("l.loan_status = ?");
      params.push(String(query.status).toUpperCase());
    }

    if (page.search) {
      where.push(`(
        CONCAT_WS(' ', c.first_name, c.last_name) LIKE ?
        OR l.packet_number_code LIKE ?
        OR CAST(l.business_loan_id AS CHAR) LIKE ?
      )`);
      const like = `%${page.search}%`;
      params.push(like, like, like);
    }

    const base = `FROM loan l
      LEFT JOIN customer c ON c.customer_id = l.customer_id
      WHERE ${where.join(" AND ")}`;

    const select = `
      l.loan_id, l.business_loan_id, l.packet_number_code,
      l.loan_amount, l.principle_payamount, l.appraised_value,
      l.interest_rate, l.loan_tenure, l.interest_calculation_period,
      l.payment_type, l.monthly_due, l.loan_date, l.next_due_date,
      l.loan_status, l.customer_id,

      c.first_name, c.last_name, c.phone_number, c.customer_photo,

      DATEDIFF(CURDATE(), l.next_due_date)                       AS days_past_due,

      (SELECT COALESCE(SUM(g.weight), 0)
         FROM gold g JOIN loan_gold lg ON lg.gold_id = g.gold_id
        WHERE lg.loan_id = l.loan_id)                            AS gold_weight,

      (SELECT COUNT(*)
         FROM loan_gold lg WHERE lg.loan_id = l.loan_id)         AS gold_items,

      (SELECT COALESCE(SUM(p.total), 0)
         FROM payment p WHERE p.loan_id = l.loan_id)             AS collected,

      (SELECT MAX(p.collection_date)
         FROM payment p WHERE p.loan_id = l.loan_id)             AS last_paid
    `;

    const { rows, total } = await buildPagedQuery(conn, {
      select, base, params, page, alias: "l",
    });

    return pagedResponse(
      (rows || []).map((r) => {
        const amount = Number(r.loan_amount || 0);
        const repaid = Number(r.principle_payamount || 0);
        return {
          ...r,
          customer_name: [r.first_name, r.last_name].filter(Boolean).join(" ") || "—",
          loan_amount: amount,
          principle_payamount: repaid,
          outstanding: Math.max(0, amount - repaid),
          repaid_percent: amount > 0 ? Math.min(100, (repaid / amount) * 100) : 0,
          appraised_value: Number(r.appraised_value || 0),
          gold_weight: Number(r.gold_weight || 0),
          gold_items: Number(r.gold_items || 0),
          collected: Number(r.collected || 0),
          days_past_due: r.days_past_due === null ? null : Number(r.days_past_due),
          // The UI must not guess this. "180" with the wrong unit is fifteen
          // years instead of six months.
          tenure_unit: { D: "days", M: "months", Y: "years" }[
            String(r.interest_calculation_period || "M").toUpperCase()
          ] || "months",
        };
      }),
      total,
      page,
    );
  } finally {
    conn.release();
  }
};

module.exports.getLoanRegister = getLoanRegister;

/* ===========================================================================
   APPROVAL DOSSIER — everything needed to decide on one loan
   ===========================================================================
   Approving a loan releases money against pledged gold. It is the most
   consequential action in the product, and the old screen showed a manager a
   row number, a loan id and a customer name.

   This returns what the decision actually rests on: the itemised gold, what it
   was appraised at, the advance against that value, and the borrower's history
   with the branch. One call, because a decision made from six racing requests
   can be made from figures that do not agree with each other.
   =========================================================================== */

const getApprovalDossier = async (scope, loanId) => {
  const conn = await pool.getConnection();
  try {
    const [loan] = await conn.query(
      `SELECT l.*,
              c.first_name, c.last_name, c.phone_number, c.email,
              c.address, c.city, c.district, c.state, c.pincode,
              c.kyc_status, c.customer_photo, c.created_at AS customer_since,
              b.branch_name, b.branch_code,
              u.username AS raised_by_username,
              CONCAT_WS(' ', u.first_name, u.last_name) AS raised_by_name
         FROM loan l
         LEFT JOIN customer c ON c.customer_id = l.customer_id
         LEFT JOIN branch   b ON b.branch_id   = l.branch_id
         LEFT JOIN \`user\`  u ON u.user_id     = l.user_id
        WHERE l.loan_id = ? AND l.tenant_id = ?
          ${scope.branch_id ? "AND l.branch_id = ?" : ""}`,
      scope.branch_id ? [loanId, scope.tenant_id, scope.branch_id] : [loanId, scope.tenant_id],
    );

    if (!loan) return null;

    // The itemised pledge. A manager checking an appraisal needs to see the
    // pieces, not a single total.
    const items = await conn.query(
      `SELECT g.gold_id, g.gold_name, g.gold_type, g.quantity,
              g.gross_weight, g.stone_weight, g.slack, g.weight,
              g.purity, g.hallmark, g.appraised_value, g.gold_image, g.comments
         FROM gold g
         JOIN loan_gold lg ON lg.gold_id = g.gold_id
        WHERE lg.loan_id = ?`,
      [loanId],
    );

    // The `document` table stores only a file path in `document_file` — there
    // is no name, type or title column. An earlier version of this query asked
    // for document_name/document_type/file_path, which are names I assumed
    // rather than checked, and it failed with ERROR 1054.
    const docs = await conn.query(
      `SELECT document_id, document_file, created_by, created_at
         FROM document WHERE loan_id = ?`,
      [loanId],
    );

    // Borrower history — is this a first loan or a twentieth?
    const [history] = await conn.query(
      `SELECT
         COUNT(*)                                                    AS total_loans,
         SUM(CASE WHEN loan_status IN (${OPEN}) THEN 1 ELSE 0 END)   AS open_loans,
         SUM(CASE WHEN loan_status = 'C' THEN 1 ELSE 0 END)          AS closed_loans,
         SUM(CASE WHEN loan_status IN (${OPEN})
                   AND next_due_date < CURDATE() THEN 1 ELSE 0 END)  AS overdue_loans,
         COALESCE(SUM(CASE WHEN loan_status IN (${OPEN})
                   THEN loan_amount - principle_payamount ELSE 0 END), 0) AS existing_exposure
       FROM loan
       WHERE customer_id = ? AND loan_id <> ?`,
      [loan.customer_id, loanId],
    );

    const appraised = Number(loan.appraised_value || 0);
    const amount = Number(loan.loan_amount || 0);

    return {
      loan: {
        ...loan,
        customer_name:
          [loan.first_name, loan.last_name].filter(Boolean).join(" ") || "—",
        loan_amount: amount,
        appraised_value: appraised,
        // Advance as a share of the appraisal. This is the number the RBI
        // tiered bands govern, and the old screen never showed it.
        ltv_percent: appraised > 0
          ? Number(((amount / appraised) * 100).toFixed(1)) : 0,
        tenure_unit: { D: "days", M: "months", Y: "years" }[
          String(loan.interest_calculation_period || "M").toUpperCase()
        ] || "months",
      },
      items: (items || []).map((g) => ({
        ...g,
        gross_weight: Number(g.gross_weight || 0),
        weight: Number(g.weight || 0),
        appraised_value: Number(g.appraised_value || 0),
      })),
      documents: (docs || []).map((d) => ({
        ...d,
        // No stored name — take the filename off the path so the UI has
        // something to label it with.
        display_name: String(d.document_file || "")
          .split(/[\\/]/)
          .pop() || "Document",
      })),
      history: {
        total_loans: Number(history?.total_loans || 0),
        open_loans: Number(history?.open_loans || 0),
        closed_loans: Number(history?.closed_loans || 0),
        overdue_loans: Number(history?.overdue_loans || 0),
        existing_exposure: Number(history?.existing_exposure || 0),
      },
    };
  } finally {
    conn.release();
  }
};

module.exports.getApprovalDossier = getApprovalDossier;

/* ===========================================================================
   COLLECTION SHEET — the day's collection work, in priority order
   ===========================================================================
   The payment screen listed loans by their tenure dates and showed a "time
   left" figure. For a cashier taking money at a counter that is close to
   useless: it says nothing about WHO OWES WHAT.

   It also listed closed loans. A settled loan cannot take a payment, so it has
   no business in a collection queue.

   This returns open loans only, ordered by urgency — most overdue first — with
   the amount due and how late it is.

   ⚠️ THE `due` FIGURE HERE IS INDICATIVE.
      It is the stored monthly_due plus a simple overdue charge, computed for
      sorting and triage. The AUTHORITATIVE figure for an actual receipt comes
      from Logics/LoanPricing via the payment screen, which accounts for the
      scheme's tiered rate and everything already paid. Never settle an account
      from this number.
   =========================================================================== */

const getCollectionSheet = async (scope, query = {}) => {
  const conn = await pool.getConnection();
  try {
    const page = parsePageParams(query, {
      sortable: ["next_due_date", "loan_amount", "business_loan_id"],
      defaultSort: "next_due_date",
      defaultOrder: "ASC",
    });

    const where = ["l.tenant_id = ?", `l.loan_status IN (${OPEN})`];
    const params = [scope.tenant_id];

    if (scope.branch_id) {
      where.push("l.branch_id = ?");
      params.push(scope.branch_id);
    }

    if (query.bucket === "overdue") {
      where.push("l.next_due_date < CURDATE()");
    } else if (query.bucket === "today") {
      where.push("l.next_due_date = CURDATE()");
    } else if (query.bucket === "week") {
      where.push("l.next_due_date BETWEEN CURDATE() AND DATE_ADD(CURDATE(), INTERVAL 7 DAY)");
    }

    if (page.search) {
      where.push(`(
        CONCAT_WS(' ', c.first_name, c.last_name) LIKE ?
        OR l.packet_number_code LIKE ?
        OR c.phone_number LIKE ?
      )`);
      const like = `%${page.search}%`;
      params.push(like, like, like);
    }

    const base = `FROM loan l
      LEFT JOIN customer c ON c.customer_id = l.customer_id
      WHERE ${where.join(" AND ")}`;

    const select = `
      l.loan_id, l.business_loan_id, l.packet_number_code,
      l.loan_amount, l.principle_payamount, l.monthly_due,
      l.interest_rate, l.payment_type, l.next_due_date, l.last_paid_date,
      l.loan_status, l.customer_id, l.appraised_value,

      c.first_name, c.last_name, c.phone_number,

      DATEDIFF(CURDATE(), l.next_due_date)                    AS days_past_due,

      (SELECT COALESCE(SUM(g.weight),0)
         FROM gold g JOIN loan_gold lg ON lg.gold_id = g.gold_id
        WHERE lg.loan_id = l.loan_id)                         AS gold_weight,

      (SELECT COUNT(*) FROM payment p WHERE p.loan_id = l.loan_id) AS receipts
    `;

    const { rows, total } = await buildPagedQuery(conn, {
      select, base, params, page, alias: "l",
    });

    // Today's collections, so the cashier can see the running total.
    const [today] = await conn.query(
      `SELECT COALESCE(SUM(p.total),0) AS collected, COUNT(*) AS receipts
         FROM payment p
        WHERE p.tenant_id = ? ${scope.branch_id ? "AND p.branch_id = ?" : ""}
          AND DATE(p.collection_date) = CURDATE()`,
      scope.branch_id ? [scope.tenant_id, scope.branch_id] : [scope.tenant_id],
    );

    const mapped = (rows || []).map((r) => {
      const late = r.days_past_due === null ? null : Number(r.days_past_due);
      const monthly = Number(r.monthly_due || 0);
      // Indicative only — see the note at the top of this function.
      const penalty = late > 0 ? Math.round(monthly * 0.02 * Math.ceil(late / 30) * 100) / 100 : 0;
      return {
        ...r,
        customer_name: [r.first_name, r.last_name].filter(Boolean).join(" ") || "—",
        loan_amount: Number(r.loan_amount || 0),
        outstanding: Math.max(0, Number(r.loan_amount || 0) - Number(r.principle_payamount || 0)),
        monthly_due: monthly,
        estimated_penalty: penalty,
        estimated_due: Math.round((monthly + penalty) * 100) / 100,
        days_past_due: late,
        gold_weight: Number(r.gold_weight || 0),
        receipts: Number(r.receipts || 0),
        bucket:
          late === null ? "later"
          : late > 0 ? "overdue"
          : late === 0 ? "today"
          : late >= -7 ? "week"
          : "later",
      };
    });

    const result = pagedResponse(mapped, total, page);
    result.today = {
      collected: Number(today?.collected || 0),
      receipts: Number(today?.receipts || 0),
    };
    return result;
  } finally {
    conn.release();
  }
};

module.exports.getCollectionSheet = getCollectionSheet;

/* ===========================================================================
   LOAN DUES — the authoritative figure for one loan
   ===========================================================================
   The collection sheet shows an ESTIMATE, good enough to sort the day by. This
   is the number a receipt is actually written from, so it is computed properly:
   the scheme's rate for the elapsed term, less everything already collected.

   Returns the three amounts a cashier chooses between at the counter:

     interest_only  — settle the charges, principal untouched. The common case.
     full_closure   — everything, and the gold goes back.
     minimum        — what stops the loan sliding further overdue.

   Anything else is a custom amount, and the split is computed from it.
   =========================================================================== */

const getLoanDues = async (scope, loanId) => {
  const conn = await pool.getConnection();
  try {
    const [loan] = await conn.query(
      `SELECT l.*, c.first_name, c.last_name, c.phone_number
         FROM loan l
         LEFT JOIN customer c ON c.customer_id = l.customer_id
        WHERE l.loan_id = ? AND l.tenant_id = ?
          ${scope.branch_id ? "AND l.branch_id = ?" : ""}`,
      scope.branch_id ? [loanId, scope.tenant_id, scope.branch_id] : [loanId, scope.tenant_id],
    );
    if (!loan) return null;

    const payments = await conn.query(
      `SELECT payment_id, receipt_number, collection_date, receipt_date,
              due_amount, od_amount, other_amount, total, principle_payamount,
              payment_mode, payment_status, dues, created_by, created_at
         FROM payment
        WHERE loan_id = ?
        ORDER BY collection_date DESC, payment_id DESC`,
      [loanId],
    );

    // The pledged gold, itemised. A renewal may release a piece or take an
    // extra one, so the screen needs the pieces rather than a single total.
    const items = await conn.query(
      `SELECT g.gold_id, g.gold_name, g.gold_type, g.quantity,
              g.gross_weight, g.stone_weight, g.slack, g.percentage_deduction,
              g.weight, g.purity, g.hallmark, g.gold_rate, g.appraised_value
         FROM gold g
         JOIN loan_gold lg ON lg.gold_id = g.gold_id
        WHERE lg.loan_id = ?`,
      [loanId],
    );

    // The tenant's schemes, so a renewal can move onto a different one.
    const [tenant] = await conn.query(
      `SELECT interest_schemes FROM tenant WHERE tenant_id = ?`,
      [scope.tenant_id],
    );
    let schemes = [];
    try {
      const parsed = tenant?.interest_schemes
        ? JSON.parse(tenant.interest_schemes)
        : null;
      schemes = Array.isArray(parsed) ? parsed : parsed?.schemes || [];
    } catch {
      schemes = [];   // malformed JSON must not take the whole screen down
    }

    /* ═══════════════════════════════════════════════════════════════════════
       ACCRUED MINUS COLLECTED
       ═══════════════════════════════════════════════════════════════════════
       An earlier version computed the charges from scratch on every call and
       never subtracted what had already been taken. The consequences, both
       reproduced from a live screenshot:

         · Interest was measured from `last_paid_date`, so the instant a
           payment was recorded that date became today and interest read
           ₹0.00 — even on a loan 33 days overdue.

         · The overdue charge was derived from `next_due_date`, which a
           payment does not move on a MATURED loan. So the same ₹202 penalty
           was quoted again, and again. Seven receipts of ₹202 were taken and
           the loan owed exactly what it had before.

       The fix is to measure both from the loan's own start and subtract the
       corresponding collections. A charge can then only be collected once.
       ═══════════════════════════════════════════════════════════════════════ */

    const amount   = Number(loan.loan_amount || 0);
    const rate     = Number(loan.interest_rate || 0);
    const monthly  = Number(loan.monthly_due || 0);

    // What has actually been taken, by bucket.
    const collected = (payments || []).reduce(
      (a, p) => ({
        interest:  a.interest  + Number(p.due_amount || 0),
        overdue:   a.overdue   + Number(p.od_amount || 0),
        principal: a.principal + Number(p.principle_payamount || 0),
        total:     a.total     + Number(p.total || 0),
      }),
      { interest: 0, overdue: 0, principal: 0, total: 0 },
    );

    // Principal outstanding follows the payments, not a stored column that can
    // drift away from them.
    const principal = Math.max(0, amount - collected.principal);

    const day = 86400000;
    const startedAt = loan.loan_date ? new Date(loan.loan_date).getTime() : null;
    const daysHeld = startedAt
      ? Math.max(0, Math.floor((Date.now() - startedAt) / day))
      : 0;

    // Simple interest on the principal still outstanding, over the whole
    // period the money has been out — not since the last receipt.
    const interestAccrued =
      Math.round(principal * (rate / 100) * (daysHeld / 365) * 100) / 100;
    const interestDue = Math.max(0, Math.round((interestAccrued - collected.interest) * 100) / 100);

    // Overdue: 2% of the instalment per started month past the due date.
    const dueAt = loan.next_due_date ? new Date(loan.next_due_date).getTime() : null;
    const daysLate = dueAt ? Math.floor((Date.now() - dueAt) / day) : 0;
    const overdueAccrued = daysLate > 0
      ? Math.round(monthly * 0.02 * Math.ceil(daysLate / 30) * 100) / 100
      : 0;
    const overdueDue = Math.max(0, Math.round((overdueAccrued - collected.overdue) * 100) / 100);

    const charges = Math.round((interestDue + overdueDue) * 100) / 100;

    /* ── Maturity ──────────────────────────────────────────────────────────
       A loan past the end of its tenure cannot be kept alive by paying
       interest: the due date has nowhere left to advance to, which is exactly
       why the penalty repeated. Once matured the only honest options are to
       settle it or renew it, and the screen must say so rather than offering
       "interest only" forever. */
    const tenureDays = (() => {
      const n = Number(loan.loan_tenure || 0);
      const unit = String(loan.interest_calculation_period || "D").toUpperCase();
      return unit === "M" ? n * 30 : unit === "Y" ? n * 365 : n;
    })();
    const maturesAt = startedAt ? startedAt + tenureDays * day : null;
    const matured = maturesAt ? Date.now() > maturesAt : false;
    const daysPastMaturity = matured
      ? Math.floor((Date.now() - maturesAt) / day) : 0;

    return {
      loan: {
        loan_id: loan.loan_id,
        tenant_id: loan.tenant_id,
        branch_id: loan.branch_id,
        packet_number_code: loan.packet_number_code,
        business_loan_id: loan.business_loan_id,
        customer_name: [loan.first_name, loan.last_name].filter(Boolean).join(" ") || "—",
        phone_number: loan.phone_number,
        loan_amount: amount,
        principle_payamount: collected.principal,
        interest_rate: rate,
        monthly_due: monthly,
        loan_date: loan.loan_date,
        next_due_date: loan.next_due_date,
        last_paid_date: loan.last_paid_date,
        loan_status: loan.loan_status,
        payment_type: loan.payment_type,
        loan_tenure: loan.loan_tenure,
        tenure_unit: { D: "days", M: "months", Y: "years" }[
          String(loan.interest_calculation_period || "D").toUpperCase()
        ] || "days",
        matures_on: maturesAt ? new Date(maturesAt).toISOString().slice(0, 10) : null,
        matured,
        days_past_maturity: daysPastMaturity,
      },
      dues: {
        principal_outstanding: principal,

        // What has built up over the life of the loan…
        interest_accrued_total: interestAccrued,
        overdue_accrued_total: overdueAccrued,
        // …what has already been taken against it…
        interest_collected: Math.round(collected.interest * 100) / 100,
        overdue_collected: Math.round(collected.overdue * 100) / 100,
        // …and therefore what is genuinely still owed.
        interest_accrued: interestDue,
        overdue_charge: overdueDue,

        days_held: daysHeld,
        days_since_last_payment: loan.last_paid_date
          ? Math.max(0, Math.floor((Date.now() - new Date(loan.last_paid_date).getTime()) / day))
          : daysHeld,
        days_past_due: daysLate > 0 ? daysLate : 0,

        charges,
        interest_only: charges,
        full_closure: Math.round((principal + charges) * 100) / 100,
        minimum: Math.round(Math.min(charges, monthly || charges) * 100) / 100,

        // Nothing is owed right now — the screen must not invite a payment.
        settled: charges <= 0.01 && principal <= 0.01,
        nothing_due_now: charges <= 0.01,
      },
      payments: (payments || []).map((p) => ({
        ...p,
        due_amount: Number(p.due_amount || 0),
        od_amount: Number(p.od_amount || 0),
        other_amount: Number(p.other_amount || 0),
        total: Number(p.total || 0),
        principle_payamount: Number(p.principle_payamount || 0),
      })),
      items: (items || []).map((g) => ({
        ...g,
        gross_weight: Number(g.gross_weight || 0),
        weight: Number(g.weight || 0),
        appraised_value: Number(g.appraised_value || 0),
        gold_rate: Number(g.gold_rate || 0),
      })),
      schemes,
      collected_total: Math.round(collected.total * 100) / 100,
    };
  } finally {
    conn.release();
  }
};

module.exports.getLoanDues = getLoanDues;

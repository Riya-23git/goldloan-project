/**
 * ============================================================================
 * PAGINATION
 * ============================================================================
 *
 * THE PROBLEM THIS SOLVES  (weak-point #21)
 *
 *   There was no pagination anywhere. Not a single LIMIT on the list
 *   endpoints, no react-paginate, no rowsPerPage, no virtualisation.
 *
 *   CustomerDetails, GoldLoanDetails, LoanApproval and LoanPayments each
 *   fetched EVERY row for the tenant/branch and rendered the lot.
 *
 *   At your current volumes — 64 customers, 186 loans — that is invisible. It
 *   is also a cliff rather than a slope: a branch doing 30 loans a day hits
 *   10,000 rows in about a year, at which point the loan list is a multi-
 *   megabyte JSON payload rendered as 10,000 DOM nodes, and the browser tab
 *   locks up. Nothing degrades gracefully; it works fine until it doesn't.
 *
 * ----------------------------------------------------------------------------
 * USAGE — service layer
 * ----------------------------------------------------------------------------
 *
 *   const { parsePageParams, buildPagedQuery, pagedResponse } =
 *     require("../utils/Pagination");
 *
 *   const page = parsePageParams(req.query, { sortable: ["loan_date", "loan_amount"] });
 *
 *   const { rows, total } = await buildPagedQuery(conn, {
 *     base:  "FROM loan WHERE tenant_id = ? AND branch_id = ?",
 *     select: cols(LOAN_LIST),
 *     params: [tenant_id, branch_id],
 *     page,
 *   });
 *
 *   return pagedResponse(rows, total, page);
 *
 * ----------------------------------------------------------------------------
 * BACKWARD COMPATIBILITY
 * ----------------------------------------------------------------------------
 *   A request with no page/limit gets DEFAULT_LIMIT rows, not everything.
 *   That is a deliberate behaviour change — an unbounded query is the bug.
 *
 *   Callers that genuinely need every row (exports, the interest cron) pass
 *   `?limit=all`, which is honoured only for authenticated server-side use and
 *   still capped at HARD_MAX to stop one request exhausting the pool.
 */

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 200;

/**
 * Absolute ceiling, including `limit=all`. A gold loan branch will not
 * legitimately need more than this in one request — and if it does, that is
 * an export, which should stream rather than buffer.
 */
const HARD_MAX = 5000;

/**
 * Parse and SANITISE pagination input.
 *
 * `sort` is validated against an explicit allow-list because it is
 * interpolated into the SQL — a column name cannot be parameterised. Anything
 * not on the list is ignored, so this cannot become an injection point.
 *
 * @param {Object} query   req.query
 * @param {Object} opts
 * @param {string[]} opts.sortable      permitted sort columns
 * @param {string} [opts.defaultSort]
 * @param {string} [opts.defaultOrder]  'ASC' | 'DESC'
 */
const parsePageParams = (query = {}, opts = {}) => {
  const sortable = opts.sortable || [];
  const rawLimit = query.limit;

  let limit;
  if (rawLimit === "all") {
    limit = HARD_MAX;
  } else {
    const n = parseInt(rawLimit, 10);
    limit = Number.isFinite(n) && n > 0 ? Math.min(n, MAX_LIMIT) : DEFAULT_LIMIT;
  }

  const rawPage = parseInt(query.page, 10);
  const page = Number.isFinite(rawPage) && rawPage > 0 ? rawPage : 1;

  // ── sort column: allow-list only ──
  const requestedSort = String(query.sort || "").trim();
  const sort =
    sortable.includes(requestedSort) && requestedSort
      ? requestedSort
      : opts.defaultSort && sortable.includes(opts.defaultSort)
        ? opts.defaultSort
        : sortable[0] || null;

  const order =
    String(query.order || opts.defaultOrder || "DESC").toUpperCase() === "ASC"
      ? "ASC"
      : "DESC";

  // Free-text search term, if the caller supports one.
  const search = String(query.search || "").trim().slice(0, 100) || null;

  return {
    page,
    limit,
    offset: (page - 1) * limit,
    sort,
    order,
    search,
    unbounded: rawLimit === "all",
  };
};

/**
 * Run a COUNT and a paged SELECT against the same base clause.
 *
 * Two round trips rather than SQL_CALC_FOUND_ROWS, which MariaDB deprecated
 * and which performs worse than a separate COUNT on indexed columns.
 *
 * @param {Object} conn        an open connection
 * @param {Object} spec
 * @param {string} spec.select column list (already rendered)
 * @param {string} spec.base   "FROM ... WHERE ..." — everything after SELECT
 * @param {Array}  spec.params bound parameters for `base`
 * @param {Object} spec.page   from parsePageParams()
 * @param {string} [spec.alias] table alias for the ORDER BY column
 */
const buildPagedQuery = async (conn, { select, base, params = [], page, alias = null }) => {
  const countRows = await conn.query(`SELECT COUNT(*) AS total ${base}`, params);
  const total = Number(countRows?.[0]?.total || 0);

  // `sort` came through the allow-list in parsePageParams, so interpolating it
  // here is safe. Backticked in case a column name collides with a keyword.
  const orderBy = page.sort
    ? `ORDER BY ${alias ? `${alias}.` : ""}\`${page.sort}\` ${page.order}`
    : "";

  const rows = await conn.query(
    `SELECT ${select} ${base} ${orderBy} LIMIT ? OFFSET ?`,
    [...params, page.limit, page.offset],
  );

  return { rows: rows || [], total };
};

/**
 * Standard envelope. Every paged endpoint returns this shape so the frontend
 * has one component to write.
 */
const pagedResponse = (rows, total, page) => {
  const totalPages = page.limit > 0 ? Math.ceil(total / page.limit) : 1;
  return {
    success: true,
    data: rows,
    pagination: {
      page: page.page,
      limit: page.limit,
      total,
      total_pages: totalPages,
      has_next: page.page < totalPages,
      has_previous: page.page > 1,
      sort: page.sort,
      order: page.order,
    },
  };
};

/**
 * Build a safe LIKE clause for a free-text search across several columns.
 * Column names come from the caller (never the request); the term is bound.
 *
 * @returns {{ clause: string, params: string[] }}  clause is "" when no term
 */
const searchClause = (term, columns = [], alias = null) => {
  if (!term || columns.length === 0) return { clause: "", params: [] };
  const prefix = alias ? `${alias}.` : "";
  const clause =
    "(" + columns.map((c) => `${prefix}\`${c}\` LIKE ?`).join(" OR ") + ")";
  const like = `%${term}%`;
  return { clause, params: columns.map(() => like) };
};

module.exports = {
  parsePageParams,
  buildPagedQuery,
  pagedResponse,
  searchClause,
  DEFAULT_LIMIT,
  MAX_LIMIT,
  HARD_MAX,
};

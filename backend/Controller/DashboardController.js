const loanService = require("../Service/LoanService");

const tenantValidation = require("../Validation/TenantValidation");
const branchValidation = require("../Validation/BranchValidation");
const { default: axios } = require("axios");
const { goldTodayPrice } = require("../Logics/GoldTodayPrice");
const logger = require("../utils/Logger");
const { getBranchOverview } = require("../Service/BranchAnalyticsService");

/**
 * GET /v1/dashboard/overview
 *
 * Every figure the branch dashboard needs, in ONE response.
 *
 * Deliberately one call rather than six: these totals must agree with each
 * other. Six parallel requests can interleave with a payment being recorded,
 * and then the numbers on screen do not add up — which destroys trust in the
 * whole screen.
 *
 * Scope comes from the verified session (req.scopedTenantId / scopedBranchId),
 * never from the query string. See Middleware/TenantGuard.js.
 */
const overview = async (req, res, next) => {
  try {
    const data = await getBranchOverview(
      req.scopedTenantId || req.tenant_id,
      req.scopedBranchId || req.branch_id || null,
    );
    res.status(200).send({ success: true, data });
  } catch (err) {
    next(err);
  }
};

const overViewMetrics = async (req, res, next) => {
  const { tenant_id } = req.params;

  try {
    await tenantValidation.getTenantValidation(tenant_id);
    const result = await loanService.overViewMetrics(tenant_id);
    logger.info("overViewMetrics Fetched Successfully");
    res.status(200).send({
      success: true,
      data: result,
    });
  } catch (err) {
    next(err);
  }
};

const overViewMetricsByBranchId = async (req, res, next) => {
  const { tenant_id, branch_id } = req.params;
  const { start_date, end_date } = req.query;

  try {
    await tenantValidation.getTenantValidation(tenant_id);
    await branchValidation.getBranchValidation(branch_id);
    const result = await loanService.overViewMetricsByBranchId(
      tenant_id,
      branch_id,
      start_date,
      end_date
    );
    Object.keys(result).map((key) =>
      result[key] === null ? (result[key] = 0) : result[key]
    );
    logger.info("overViewMetricsByBranchId Fetched Successfully");
    res.status(200).send({
      success: true,
      data: result,
    });
  } catch (err) {
    next(err);
  }
};

const getLoanAnalytics = async (req, res, next) => {
  const { tenant_id } = req.params;

  try {
    await tenantValidation.getTenantValidation(tenant_id);
    const result = await loanService.getLoanAnalytics(tenant_id);
    logger.info("getLoanAnalytics Fetched Successfully");
    res.status(200).send({
      success: true,
      data: result,
    });
  } catch (err) {
    next(err);
  }
};
const getLoanAnalyticsByBranchId = async (req, res, next) => {
  const { tenant_id, branch_id } = req.params;
  const { year } = req.query;
  try {
    await tenantValidation.getTenantValidation(tenant_id);
    await branchValidation.getBranchValidation(branch_id);
    const result = await loanService.getLoanAnalyticsByBranchId(
      tenant_id,
      branch_id,
      year
    );
    logger.info("getLoanAnalyticsByBranchId Fetched Successfully");
    res.status(200).send({
      success: true,
      data: result,
    });
  } catch (err) {
    next(err);
  }
};

const getRepaymentTrends = async (req, res, next) => {
  const { tenant_id } = req.params;

  try {
    await tenantValidation.getTenantValidation(tenant_id);
    const result = await loanService.getRepaymentTrends(tenant_id);
    logger.info("getRepaymentTrends Fetched Successfully");
    res.status(200).send({
      success: true,
      data: result,
    });
  } catch (err) {
    next(err);
  }
};
const getRepaymentTrendsByBranchId = async (req, res, next) => {
  const { tenant_id, branch_id } = req.params;
  const { start_date, end_date } = req.query;
  try {
    await tenantValidation.getTenantValidation(tenant_id);
    await branchValidation.getBranchValidation(branch_id);
    const result = await loanService.getRepaymentTrendsByBranchId(
      tenant_id,
      branch_id,
      start_date,
      end_date
    );
    logger.info("getRepaymentTrendsByBranchId Fetched Successfully");
    res.status(200).send({
      success: true,
      data: result,
    });
  } catch (err) {
    next(err);
  }
};

const getTopBorrowers = async (req, res, next) => {
  const { tenant_id } = req.params;
  try {
    await tenantValidation.getTenantValidation(tenant_id);
    const result = await loanService.getTopBorrowers(tenant_id);

    res.status(200).send({
      success: true,
      data: result,
    });
  } catch (err) {
    next(err);
  }
};
const getTopBorrowersByBranchId = async (req, res, next) => {
  const { tenant_id, branch_id } = req.params;
  try {
    await tenantValidation.getTenantValidation(tenant_id);
    await branchValidation.getBranchValidation(branch_id);
    const result = await loanService.getTopBorrowersByBranchId(
      tenant_id,
      branch_id
    );

    res.status(200).send({
      success: true,
      data: result,
    });
  } catch (err) {
    next(err);
  }
};

const getBestBranchesRanked = async (req, res, next) => {
  const { tenant_id } = req.params;
  try {
    await tenantValidation.getTenantValidation(tenant_id);
    const result = await loanService.getBestBranchesRanked(tenant_id);
    logger.info("getBestBranchesRanked Fetched Successfully");
    res.status(200).send({
      success: true,
      data: result,
    });
  } catch (err) {
    next(err);
  }
};

const getTopLoanAgents = async (req, res, next) => {
  const { tenant_id } = req.params;
  try {
    await tenantValidation.getTenantValidation(tenant_id);
    const result = await loanService.getTopLoanAgents(tenant_id);
    logger.info("getTopLoanAgents Fetched Successfully");
    res.status(200).send({
      success: true,
      data: result,
    });
  } catch (err) {
    next(err);
  }
};
const getTopLoanAgentsByBranchId = async (req, res, next) => {
  const { tenant_id, branch_id } = req.params;
  try {
    await tenantValidation.getTenantValidation(tenant_id);
    await branchValidation.getBranchValidation(branch_id);
    const result = await loanService.getTopLoanAgentsByBranchId(
      tenant_id,
      branch_id
    );
    //console.log(result)
    logger.info("getTopLoanAgentsByBranchId Fetched Successfully");
    res.status(200).send({
      success: true,
      data: result,
    });
  } catch (err) {
    next(err);
  }
};

const getUpcomingEMIs = async (req, res, next) => {
  const { tenant_id } = req.params;
  try {
    await tenantValidation.getTenantValidation(tenant_id);
    const result = await loanService.getUpcomingEMIs(tenant_id);
    logger.info("getUpcomingEMIs Fetched Successfully");
    res.status(200).send({
      success: true,
      data: result,
    });
  } catch (err) {
    next(err);
  }
};
const getUpcomingEMIsByBranchId = async (req, res, next) => {
  const { tenant_id, branch_id } = req.params;
  const { start_date, end_date } = req.query;
  try {
    await tenantValidation.getTenantValidation(tenant_id);
    await branchValidation.getBranchValidation(branch_id);
    const result = await loanService.getUpcomingEMIsByBranchId(
      tenant_id,
      branch_id,
      start_date,
      end_date
    );
    logger.info("getUpcomingEMIsByBranchId Fetched Successfully");
    res.status(200).send({
      success: true,
      data: result,
    });
  } catch (err) {
    next(err);
  }
};
const getIncomeByBranchId = async (req, res, next) => {
  const { tenant_id, branch_id } = req.params;
  const { start_date, end_date } = req.query;
  try {
    await tenantValidation.getTenantValidation(tenant_id);
    await branchValidation.getBranchValidation(branch_id);
    const result = await loanService.getIncomeByBranchId(
      tenant_id,
      branch_id,
      start_date,
      end_date
    );
    logger.info("getIncomeByBranchId Fetched Successfully");
    res.status(200).send({
      success: true,
      data: result,
    });
  } catch (err) {
    next(err);
  }
};
const getExpenseByBranchId = async (req, res, next) => {
  const { tenant_id, branch_id } = req.params;
  const { start_date, end_date } = req.query;
  try {
    await tenantValidation.getTenantValidation(tenant_id);
    await branchValidation.getBranchValidation(branch_id);
    const result = await loanService.getExpenseByBranchId(
      tenant_id,
      branch_id,
      start_date,
      end_date
    );
    logger.info("getExpenseByBranchId Fetched Successfully");
    res.status(200).send({
      success: true,
      data: result,
    });
  } catch (err) {
    next(err);
  }
};

const getDefaulters = async (req, res, next) => {
  const { tenant_id } = req.params;
  try {
    await tenantValidation.getTenantValidation(tenant_id);
    const result = await loanService.getDefaulters(tenant_id);
    logger.info("getDefaulters Fetched Successfully");
    res.status(200).send({
      success: true,
      data: result,
    });
  } catch (err) {
    next(err);
  }
};
const getDefaultersByBranchId = async (req, res, next) => {
  const { tenant_id, branch_id } = req.params;
  const { start_date, end_date } = req.query;
  try {
    await tenantValidation.getTenantValidation(tenant_id);
    await branchValidation.getBranchValidation(branch_id);
    const result = await loanService.getDefaultersByBranchId(
      tenant_id,
      branch_id,
      start_date,
      end_date
    );
    //console.log(result)
    logger.info("getDefaultersByBranchId Fetched Successfully");
    res.status(200).send({
      success: true,
      data: result,
    });
  } catch (err) {
    next(err);
  }
};

/**
 * 🔧 WEAK-POINT #14 — the gold rate.
 *
 * The old body contained `if (gold_price.status === 400) gold_price = 2273;`
 * which assigns to a `const` and therefore THROWS. So a price-feed failure
 * took the endpoint down instead of degrading to a fallback — the opposite of
 * what the line was trying to do.
 *
 * More importantly, the frontend used to cache whatever came back in
 * localStorage and send it up with the loan, where it was trusted for pricing.
 * It no longer is: GoldRateService is the authority and LoanPricing takes the
 * rate from there. This endpoint is now for DISPLAY only.
 */
const goldPrice = async (req, res, next) => {
  try {
    const { rate, source, fetched_at } = await getGoldRate(
      req.scopedTenantId || req.tenant_id || null,
    );

    logger.info("goldPrice served", { rate, source });

    res.status(200).send({
      success: true,
      data: rate,
      meta: {
        source,
        fetched_at,
        // Signals to the UI that this is indicative, and that the server will
        // re-derive its own rate when the loan is actually priced.
        authoritative_for_pricing: false,
      },
    });
  } catch (err) {
    next(err);
  }
};

const getUpcomingClosures = async (req, res, next) => {
  const { tenant_id } = req.params;
  try {
    await tenantValidation.getTenantValidation(tenant_id);
    const result = await loanService.getUpcomingClosures(tenant_id);
    logger.info("getUpcomingClosures Fetched Successfully");
    res.status(200).send({
      success: true,
      data: result,
    });
  } catch (err) {
    next(err);
  }
};

const getUpcomingClosuresByBranchId = async (req, res, next) => {
  const { tenant_id, branch_id } = req.params;
  const { start_date, end_date } = req.query;
  // console.log(tenant_id,branch_id)
  try {
    await tenantValidation.getTenantValidation(tenant_id);
    await branchValidation.getBranchValidation(branch_id);
    const result = await loanService.getUpcomingClosuresByBranchId(
      tenant_id,
      branch_id,
      start_date,
      end_date
    );
    logger.info("getUpcomingClosuresByBranchId Fetched Successfully");
    res.status(200).send({
      success: true,
      data: result,
    });
  } catch (err) {
    next(err);
  }
};
const getIncomeExpenseFullReport = async (req, res, next) => {
  const { tenant_id, branch_id } = req.params;
  const { start_date, end_date } = req.query;
  // console.log(tenant_id,branch_id)
  try {
    await tenantValidation.getTenantValidation(tenant_id);
    await branchValidation.getBranchValidation(branch_id);
    const result = await loanService.getIncomeExpenseFullReport(
      tenant_id,
      branch_id,
      start_date,
      end_date
    );
    logger.info("getIncomeExpenseFullReport Fetched Successfully");
    res.status(200).send({
      success: true,
      data: result,
    });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  overview,
  overViewMetrics,
  overViewMetricsByBranchId,
  getLoanAnalytics,
  getLoanAnalyticsByBranchId,
  getTopBorrowers,
  getTopBorrowersByBranchId,
  getBestBranchesRanked,
  getTopLoanAgents,
  getTopLoanAgentsByBranchId,
  getUpcomingEMIs,
  getUpcomingEMIsByBranchId,
  getIncomeByBranchId,
  getExpenseByBranchId,
  getDefaulters,
  getDefaultersByBranchId,
  getRepaymentTrends,
  getRepaymentTrendsByBranchId,
  goldPrice,
  getUpcomingClosures,
  getUpcomingClosuresByBranchId,
  getIncomeExpenseFullReport
};

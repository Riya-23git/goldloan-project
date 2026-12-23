const express = require("express");
const dashboardController = require("../Controller/DashboardController");
const { getUpcomingClosuresByBranchId } = require("../Service/LoanService");

const router = express.Router();

router.get("/overViewMetrics/:tenant_id", dashboardController.overViewMetrics);
router.get(
  "/overViewMetricsByBranchId/:tenant_id/:branch_id",
  dashboardController.overViewMetricsByBranchId
);
router.get(
  "/getLoanAnalytics/:tenant_id",
  dashboardController.getLoanAnalytics
);
router.get(
  "/getLoanAnalytics/:tenant_id/:branch_id",
  dashboardController.getLoanAnalyticsByBranchId
);
router.get(
  "/getRepaymentsTrends/:tenant_id",
  dashboardController.getRepaymentTrends
);
router.get(
  "/getRepaymentsTrends/:tenant_id/:branch_id",
  dashboardController.getRepaymentTrendsByBranchId
);
router.get("/getTopBorrowers/:tenant_id", dashboardController.getTopBorrowers);
router.get(
  "/getTopBorrowers/:tenant_id/:branch_id",
  dashboardController.getTopBorrowersByBranchId
);
router.get(
  "/getBestBranches/:tenant_id",
  dashboardController.getBestBranchesRanked
);
router.get("/getBestAgents/:tenant_id", dashboardController.getTopLoanAgents);
router.get(
  "/getBestAgents/:tenant_id/:branch_id",
  dashboardController.getTopLoanAgentsByBranchId
);
router.get("/getUpcomingEMIs/:tenant_id", dashboardController.getUpcomingEMIs);
router.get(
  "/getUpcomingEMIs/:tenant_id/:branch_id",
  dashboardController.getUpcomingEMIsByBranchId
);
router.get(
  "/getExpenseByBranchId/:tenant_id/:branch_id",
  dashboardController.getExpenseByBranchId
);
router.get(
  "/getIncomeByBranchId/:tenant_id/:branch_id",
  dashboardController.getIncomeByBranchId
);
router.get("/getDefaulters/:tenant_id", dashboardController.getDefaulters);
router.get(
  "/getDefaulters/:tenant_id/:branch_id",
  dashboardController.getDefaultersByBranchId
);

router.get("/goldPrice", dashboardController.goldPrice);

router.get(
  "/getUpcomingClosure/:tenant_id",
  dashboardController.getUpcomingClosures
);
router.get(
  "/getUpcomingClosure/:tenant_id/:branch_id",
  dashboardController.getUpcomingClosuresByBranchId
);
router.get(
  "/getIncomeExpenseFullReport/:tenant_id/:branch_id",
  dashboardController.getIncomeExpenseFullReport
);

// Every figure the dashboard needs, in one response.
// Namespaced like every other route in this file — an earlier patch wrote a
// bare `overview`, which is not in scope here and would have thrown
// ReferenceError on the next request.
router.get("/overview", dashboardController.overview);

module.exports = router;

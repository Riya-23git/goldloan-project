import React, { useContext, useEffect, useState } from "react";
import Chart from "react-apexcharts";
import Api from '../api/api';
import UserContext from "../Context/UserContext";

const AgentAndBranchTable = () => {
  const { user } = useContext(UserContext);
  const tenantId = user?.tenant_id;
  const role = user?.role;
  const branchId = user?.branch_id;

  const [branchData, setBranchData] = useState([]);
  const [agentData, setAgentData] = useState([]);
  const [loading, setLoading] = useState(true);

  // Fetch best branches (Admin only, and only when no branch is selected)
  const fetchBestBranches = async () => {
    if (role !== "ADMIN" || branchId) return;

    try {
      const res = await Api.get(`/dashboard/getBestBranches/${tenantId}`, {
        headers: {
          "x-client-id": sessionStorage.getItem("client_id"),
        },
      });
      setBranchData(res.data.data || []);
    } catch (err) {
      console.error("Error fetching best branches:", err);
      setBranchData([]);
    }
  };

  // Fetch best agents (Admin or Manager)
  const fetchBestAgents = async () => {
    if (!["ADMIN", "MANAGER"].includes(role)) return;

    try {
      const url = branchId
        ? `/dashboard/getBestAgents/${tenantId}/${branchId}`
        : `/dashboard/getBestAgents/${tenantId}`;

      const res = await Api.get(url, {
        headers: {
          "x-client-id": sessionStorage.getItem("client_id"),
        },
      });
      setAgentData(res.data.data || []);
    } catch (err) {
      console.error("Error fetching best agents:", err);
      setAgentData([]);
    }
  };

  useEffect(() => {
    const loadData = async () => {
      setLoading(true);
      await Promise.allSettled([fetchBestBranches(), fetchBestAgents()]);
      setLoading(false);
    };
    loadData();
  }, [tenantId, branchId, role]);

  // === Agent Chart ===
  const agentSeries = agentData.map(item => item.total_loans_approved || 0);
  const agentLabels = agentData.map(item => item.agent_name || "N/A");

  const agentChartOptions = {
    chart: { type: "donut", toolbar: { show: false } },
    labels: agentLabels,
    colors: ["var(--ds-info-2)", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6"], // Tailwind palette
    tooltip: {
      custom: ({ seriesIndex }) => {
        const agent = agentData[seriesIndex];
        if (!agent) return '<div class="p-2">No data</div>';
        return `
          <div class="p-3 bg-white border rounded shadow-sm text-sm">
            <div><strong>Agent:</strong> ${agent.agent_name || "—"} </div>
            <div><strong>Loans Approved:</strong> ${agent.total_loans_approved || 0}</div>
            <div><strong>Branch:</strong> ${agent.branch_name || "—"}</div>
          </div>
        `;
      },
    },
    legend: { position: "bottom", fontSize: "12px" },
    plotOptions: {
      pie: {
        donut: {
          size: "60%",
          labels: {
            show: true,
            name: { fontSize: "14px", color: "#1f2937" },
            value: { fontSize: "18px", fontWeight: 600, color: "#000" },
            total: {
              show: true,
              label: "Total Loans",
              fontSize: "12px",
              color: "#6b7280",
            },
          },
        },
      },
    },
    responsive: [{ breakpoint: 480, options: { chart: { width: 250 } } }],
  };

  // === Branch Chart ===
  const branchSeries = branchData.map(item => item.total_loan_amount || 0);
  const branchLabels = branchData.map(item => item.branch_name || "N/A");
  const totalLoanAmount = branchData.reduce((sum, item) => sum + (item.total_loan_amount || 0), 0);

  const branchChartOptions = {
    chart: { type: "donut", toolbar: { show: false } },
    labels: branchLabels,
    colors: ["var(--ds-info-2)", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6"],
    tooltip: {
      custom: ({ seriesIndex }) => {
        const branch = branchData[seriesIndex];
        if (!branch) return '<div class="p-2">No data</div>';
        return `
          <div class="p-3 bg-white border rounded shadow-sm text-sm">
            <div><strong>Manager:</strong> ${branch.full_name || "—"}</div>
            <div><strong>Phone:</strong> ${branch.phone_number || "—"}</div>
            <div><strong>Total Loans:</strong> ${branch.total_loans || 0}</div>
            <div><strong>Loan Amount:</strong> ₹${(branch.total_loan_amount || 0).toLocaleString()}</div>
          </div>
        `;
      },
    },
    legend: { position: "bottom", fontSize: "12px" },
    plotOptions: {
      pie: {
        donut: {
          size: "65%",
          labels: {
            show: true,
            name: { fontSize: "14px", color: "#1f2937" },
            value: { fontSize: "18px", fontWeight: 600, color: "#000" },
            total: {
              show: true,
              label: "Total Loan Amount",
              fontSize: "12px",
              color: "#6b7280",
              formatter: () => `₹${totalLoanAmount.toLocaleString()}`,
            },
          },
        },
      },
    },
    responsive: [{ breakpoint: 480, options: { chart: { width: 250 } } }],
  };

  const showBranchChart = role === "ADMIN" && !branchId;
  const showAgentChart = ["ADMIN", "MANAGER"].includes(role);

  return (
    <div className="w-full">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Best Performing Branch — Admin only (no branch selected) */}
        {showBranchChart && (
          <div className="bg-white rounded-xl shadow-sm p-5 border border-gray-100">
            <h3 className="text-lg font-semibold text-gray-800 text-center mb-4">
              Best Performing Branch
            </h3>
            {loading ? (
              <div className="flex items-center justify-center h-64 text-gray-500">
                Loading...
              </div>
            ) : branchSeries.length > 0 && branchSeries.some(val => val > 0) ? (
              <div className="flex justify-center">
                <div className="w-full max-w-[280px]">
                  <Chart
                    options={branchChartOptions}
                    series={branchSeries}
                    type="donut"
                    height={260}
                  />
                </div>
              </div>
            ) : (
              <p className="text-center text-gray-500 py-8">No branch data available</p>
            )}
          </div>
        )}

        {/* Best Performing Agent — Admin or Manager */}
        {showAgentChart && (
          <div className="bg-white rounded-xl shadow-sm p-5 border border-gray-100">
            <h3 className="text-lg font-semibold text-gray-800 text-center mb-4">
              Best Performing Agent
            </h3>
            {loading ? (
              <div className="flex items-center justify-center h-64 text-gray-500">
                Loading...
              </div>
            ) : agentSeries.length > 0 && agentSeries.some(val => val > 0) ? (
              <div className="flex justify-center">
                <div className="w-full max-w-[260px]">
                  <Chart
                    options={agentChartOptions}
                    series={agentSeries}
                    type="donut"
                    height={240}
                  />
                </div>
              </div>
            ) : (
              <p className="text-center text-gray-500 py-8">No agent data available</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default AgentAndBranchTable;
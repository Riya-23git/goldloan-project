import React, { useEffect, useState, useContext, useCallback } from "react";
import Chart from "react-apexcharts";
import UserContext from "../../Context/UserContext";
import Api from "../../api/api";
import { ChevronDown } from "lucide-react"; // Optional: for a nicer dropdown icon

const SplineChart = ({ selectedBranchId }) => {
  const { user } = useContext(UserContext);
  const tenantId = user?.tenant_id;
  const role = user?.role;
  const branchId = selectedBranchId || user?.branch_id;

  // Internal state for the year
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear().toString());
  const [series, setSeries] = useState([{ name: "Loan Disbursed", data: [] }]);
  const [loading, setLoading] = useState(true);

  // Generate last 5 years
  const years = Array.from({ length: 5 }, (_, i) => (new Date().getFullYear() - i).toString());

  const CHART_HEIGHT = 280;

  const chartOptions = {
    chart: {
      type: "area",
      height: CHART_HEIGHT,
      toolbar: { show: false },
      fontFamily: "'Inter', sans-serif",
    },
    colors: ["#6366f1"],
    fill: {
      type: "gradient",
      gradient: {
        opacityFrom: 0.3,
        opacityTo: 0.05,
        stops: [0, 90, 100],
      },
    },
    dataLabels: { enabled: false },
    stroke: { curve: "smooth", width: 3 },
    xaxis: {
      categories: ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"],
      labels: { style: { colors: "var(--ds-faint-2)", fontSize: "11px" } },
    },
    yaxis: {
      labels: {
        formatter: (val) => {
          if (val >= 100000) return `${(val / 100000).toFixed(1)}L`;
          if (val >= 1000) return `${(val / 1000).toFixed(0)}k`;
          return val;
        },
      },
    },
    tooltip: {
      y: { formatter: (val) => `₹${val.toLocaleString("en-IN")}` },
    },
  };

  const fetchLoanData = useCallback(async () => {
    if (!tenantId || !selectedYear) return;

    setLoading(true);
    try {
      const url =
        role === "admin" && !branchId
          ? `/dashboard/getLoanAnalytics/${tenantId}`
          : `/dashboard/getLoanAnalytics/${tenantId}/${branchId}`;

      const response = await Api.get(url, {
        params: { year: selectedYear },
        headers: {
          "x-client-id": sessionStorage.getItem("client_id"),
        },
      });

      const rawData = response.data.data || [];
      const monthsOrder = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
      const formattedData = Array(12).fill(0);

      rawData.forEach((item) => {
        const monthIndex = monthsOrder.findIndex(
          (m) => m.toLowerCase() === item.month.substring(0, 3).toLowerCase()
        );
        if (monthIndex !== -1) {
          formattedData[monthIndex] = Number(item.total_amount_disbursed);
        }
      });

      setSeries([{ name: "Loan Disbursed", data: formattedData }]);
    } catch (error) {
      console.error("Fetch Error:", error);
    } finally {
      setLoading(false);
    }
  }, [tenantId, branchId, role, selectedYear]);

  useEffect(() => {
    fetchLoanData();
  }, [fetchLoanData]);

  return (
    <div className="w-full">
      {/* Header section with Title and Dropdown inside the chart card */}
      <div className="flex items-center justify-between mb-4 px-1">
        <div>
          <h3 className="text-base font-bold text-slate-800">Disbursement Trends</h3>
          <p className="text-[11px] text-slate-400">Monthly amount flow</p>
        </div>

        <div className="flex items-center gap-3">
          {loading && (
            <div className="flex items-center gap-1.5 bg-indigo-50 px-2 py-1 rounded-md">
              <div className="w-1.5 h-1.5 bg-indigo-500 rounded-full animate-ping"></div>
              <span className="text-[9px] font-bold text-indigo-500 uppercase">Sync</span>
            </div>
          )}

          {/* Inline Year Selector */}
          <div className="relative group">
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(e.target.value)}
              className="appearance-none bg-slate-50 border border-slate-200 text-slate-700 text-[12px] font-bold py-1 pl-3 pr-8 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all cursor-pointer"
            >
              {years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
            <div className="absolute inset-y-0 right-2 flex items-center pointer-events-none text-slate-400">
              <ChevronDown size={14} />
            </div>
          </div>
        </div>
      </div>

      <Chart options={chartOptions} series={series} type="area" height={CHART_HEIGHT} />
    </div>
  );
};

export default SplineChart;
import React, { useState, useEffect, useContext } from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";
import Api from "../../api/api";
import UserContext from "../../Context/UserContext";
import { TrendingUp, CheckCircle2, Clock } from "lucide-react";

// 1. Receive startDate and endDate as props
const Repayment = ({ selectedBranchId, startDate, endDate }) => {
  const { user } = useContext(UserContext);
  const tenantId = user?.tenant_id;
  
  // Use selectedBranchId from props if available, otherwise fallback to user context
  const branchId = selectedBranchId || user?.branch_id;

  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Helper to format date to YYYY-MM-DD
  const formatDate = (date) => {
    if (!date) return null;
    const d = new Date(date);
    return d.toISOString().split('T')[0];
  };

  const fetchRepaymentData = async () => {
    setLoading(true);
    setError(null);
    try {
      const headers = {
        "x-client-id": sessionStorage.getItem("client_id"),
      };

      const url = branchId
        ? `/dashboard/getRepaymentsTrends/${tenantId}/${branchId}`
        : `/dashboard/getRepaymentsTrends/${tenantId}`;

      // 2. Pass dates as query parameters
      const response = await Api.get(url, {
        headers,
        params: {
          start_date: formatDate(startDate),
          end_date: formatDate(endDate),
        },
      });
      
      setData(response.data?.data || []);
    } catch (err) {
      setError("Unable to load repayment data");
      setData([]);
    } finally {
      setLoading(false);
    }
  };

  // 3. Add startDate and endDate to the dependency array
  useEffect(() => {
    if (tenantId) fetchRepaymentData();
  }, [tenantId, branchId, startDate, endDate]);

  const CustomTooltip = ({ active, payload, label }) => {
    if (active && payload?.length) {
      return (
        <div className="bg-white/95 backdrop-blur-md p-4 border border-slate-200 rounded-xl shadow-xl text-xs">
          <p className="font-black text-slate-800 mb-2 border-b pb-1">{label}</p>
          {payload.map((entry, index) => (
            <div key={index} className="flex items-center justify-between gap-4 py-1">
              <span className="font-bold text-slate-500 uppercase tracking-tighter">{entry.name}:</span>
              <span className="font-black" style={{ color: entry.color }}>
                ₹{Number(entry.value).toLocaleString("en-IN")}
              </span>
            </div>
          ))}
        </div>
      );
    }
    return null;
  };

  return (
    <div className="w-full animate-in fade-in zoom-in-95 duration-500">
      <div className="flex flex-col md:flex-row md:items-center justify-between mb-6 gap-4">
        <div>
          <h3 className="text-base font-bold text-slate-800 flex items-center gap-2">
            Repayment Performance
            <TrendingUp size={18} className="text-emerald-500" />
          </h3>
          <p className="text-[11px] text-slate-400 font-bold uppercase tracking-tighter">
            Comparison of Collected vs. Outstanding amounts
          </p>
        </div>

        {data.length > 0 && !loading && (
          <div className="flex gap-2">
            <div className="bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-100 flex items-center gap-2">
              <CheckCircle2 size={14} className="text-ink-700" />
              <span className="text-[10px] font-black text-slate-600 uppercase">Avg Recovery: 84%</span>
            </div>
          </div>
        )}
      </div>

      <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
        {loading ? (
          <div className="h-[350px] flex items-center justify-center animate-pulse">
            <div className="flex items-baseline gap-2">
               {[40, 70, 45, 90, 65].map((h, i) => (
                 <div key={i} style={{ height: `${h}px` }} className="w-8 bg-slate-100 rounded-t-lg" />
               ))}
            </div>
          </div>
        ) : error ? (
          <div className="h-[350px] flex flex-col items-center justify-center text-red-500">
             <Clock size={32} className="mb-2 opacity-20" />
             <p className="text-xs font-bold uppercase tracking-widest">{error}</p>
          </div>
        ) : (
          <div className="p-4 pt-8">
            <div className="h-[300px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={data}
                  margin={{ top: 10, right: 10, left: 0, bottom: 0 }}
                  barGap={8}
                >
                  <CartesianGrid
                    strokeDasharray="4 4"
                    vertical={false}
                    stroke="#f1f5f9"
                  />
                  <XAxis
                    dataKey="month"
                    tick={{ fill: "var(--ds-faint-2)", fontSize: 10, fontWeight: 700 }}
                    axisLine={false}
                    tickLine={false}
                    dy={10}
                  />
                  <YAxis
                    tick={{ fill: "var(--ds-faint-2)", fontSize: 10, fontWeight: 700 }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(value) => `₹${(value / 1000).toFixed(0)}k`}
                  />
                  <Tooltip content={<CustomTooltip />} cursor={{ fill: "var(--ds-subtle-2)" }} />
                  <Legend
                    verticalAlign="top"
                    align="right"
                    iconType="circle"
                    iconSize={8}
                    wrapperStyle={{ paddingBottom: "30px", fontSize: "10px", fontWeight: "800", textTransform: "uppercase", letterSpacing: "1px" }}
                  />
                  <Bar
                    dataKey="repaid"
                    name="Collected"
                    fill="#6366f1"
                    radius={[6, 6, 0, 0]}
                    barSize={24}
                  />
                  <Bar
                    dataKey="pending"
                    name="Outstanding"
                    fill="#f43f5e"
                    radius={[6, 6, 0, 0]}
                    barSize={24}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}
      </div>
      
      {!loading && data.length > 0 && (
        <p className="mt-4 text-center text-[10px] font-bold text-slate-400 uppercase tracking-[0.2em]">
          Scroll horizontally on mobile to view full trend history
        </p>
      )}
    </div>
  );
};

export default Repayment;
import React, { useEffect, useState, useCallback } from "react";
import SplineChart from "./SplineChart";
import OverViewMatrix from "./OverViewMatrix";
import Api from "../../api/api";
import { RefreshCw, TrendingUp, LayoutDashboard } from "lucide-react"; 

const LoanRepaymentBarResult = ({
  selectedBranchId,
  startDate,
  endDate,
}) => {
  const [goldCurrentPrice, setGoldCurrentPrice] = useState(0);
  const [loading, setLoading] = useState(false);

  /* ============================
     GOLD PRICE
  ============================ */
  const getGoldPrice = useCallback(async () => {
    setLoading(true);
    try {
      const response = await Api.get("/dashboard/goldPrice", {
        headers: {
          "x-client-id": sessionStorage.getItem("client_id"),
        },
      });

      const price = response.data?.data || 0;
      localStorage.setItem("gold_rate", String(price));
      setGoldCurrentPrice(price);
    } catch (error) {
      console.error("Failed to fetch gold price:", error);
      setGoldCurrentPrice(Number(localStorage.getItem("gold_rate")) || 0);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const storedGoldRate = localStorage.getItem("gold_rate");
    if (storedGoldRate) {
      setGoldCurrentPrice(Number(storedGoldRate));
    } else {
      getGoldPrice();
    }
  }, [getGoldPrice]);

  return (
    <div className="w-full bg-[#f8fafc] p-3 lg:p-6 space-y-4 overflow-hidden">
      
      {/* --- HEADER --- */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-indigo-600 rounded-lg text-white shadow-sm">
            <LayoutDashboard size={20} />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900 leading-tight">
              Financial Analytics
            </h1>
            <p className="text-[11px] text-slate-500 font-medium uppercase tracking-wider">
              Real-time Portfolio Performance
            </p>
          </div>
        </div>

        {/* Gold Rate */}
        <div className="flex items-center gap-4 bg-white border border-slate-200 py-1.5 px-3 rounded-xl shadow-sm">
          <div className="flex flex-col">
            <span className="text-[9px] font-bold text-slate-400 uppercase mb-1">
              Gold 24K
            </span>
            <div className="flex items-center gap-2">
              <span className="text-base font-black text-slate-800">
                ₹{Number(goldCurrentPrice).toLocaleString("en-IN")}
              </span>
              <button
                onClick={getGoldPrice}
                className="text-slate-300 hover:text-indigo-600"
              >
                <RefreshCw size={12} className={loading ? "animate-spin" : ""} />
              </button>
            </div>
          </div>

          <div className="h-8 w-[1px] bg-slate-100"></div>

          <div className="flex flex-col items-end">
            <div className="flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
              <span className="text-[9px] font-black text-emerald-600 uppercase">
                Live
              </span>
            </div>
            <TrendingUp size={14} className="text-amber-500" />
          </div>
        </div>
      </div>

      {/* --- CHART GRID --- */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        
        {/* Monthly Trends */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-3 max-h-[380px] flex flex-col justify-center">
          <SplineChart
            selectedBranchId={selectedBranchId}
            startDate={startDate}
            endDate={endDate}
          />
        </div>

        {/* Distribution */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-3 max-h-[380px]">
          <OverViewMatrix
            selectedBranchId={selectedBranchId}
            startDate={startDate}
            endDate={endDate}
          />
        </div>

      </div>

      {/* --- FOOTER --- */}
      <div className="flex items-center justify-between px-1">
        <p className="text-[10px] font-bold text-slate-400 uppercase flex items-center gap-2">
          <span className="w-2 h-0.5 bg-indigo-500"></span>
          System Sync Active
        </p>
        <div className="flex gap-1">
          {[1, 2, 3].map(i => (
            <div key={i} className="w-1 h-1 rounded-full bg-slate-200"></div>
          ))}
        </div>
      </div>

    </div>
  );
};

export default LoanRepaymentBarResult;

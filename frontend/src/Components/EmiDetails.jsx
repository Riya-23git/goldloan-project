import React, { useContext, useEffect, useState, useMemo } from "react";
import Api from "../api/api";
import UserContext from "../Context/UserContext";
import {
  User,
  IndianRupee,
  Calendar,
  ArrowUpRight,
  Search,
  X,
  Filter,
} from "lucide-react";
import { DatePicker } from "rsuite";

// ✅ Normalize date to noon to avoid timezone issues (from your reference)
const normalizeDate = (date) => {
  if (!date) return null;
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
    12,
    0,
    0,
    0,
  );
};

const EmiDetails = ({ selectedBranchId, startDate, endDate }) => {
  const { user } = useContext(UserContext);
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);

  // 🔍 Filter states (Date objects for rsuite DatePicker)
  const [customerSearch, setCustomerSearch] = useState("");
  const [filterStartDate, setFilterStartDate] = useState(null);
  const [filterEndDate, setFilterEndDate] = useState(null);

  // Helper to format date for API (YYYY-MM-DD)
  const formatApiDate = (date) => {
    if (!date) return null;
    const d = new Date(date);
    return d.toISOString().split("T")[0];
  };

  // Display format for table cells
  const formatDate = (dateInput) => {
    try {
      const date = new Date(dateInput);
      if (isNaN(date)) return "Invalid Date";
      return new Intl.DateTimeFormat("en-GB", {
        day: "2-digit",
        month: "short",
      }).format(date);
    } catch {
      return "—";
    }
  };

  const fetchEmiData = async () => {
    setLoading(true);
    try {
      const headers = {
        "x-client-id": sessionStorage.getItem("client_id"),
      };

      const formatLocalDate = (date) => {
        if (!date) return "";
        const d = new Date(date);
        const year = d.getFullYear();
        const month = String(d.getMonth() + 1).padStart(2, "0");
        const day = String(d.getDate()).padStart(2, "0");
        return `${year}-${month}-${day}`;
      };

      const url = selectedBranchId
        ? `/dashboard/getUpcomingEMIs/${user?.tenant_id}/${selectedBranchId}`
        : `/dashboard/getUpcomingEMIs/${user?.tenant_id}`;

      const response = await Api.get(url, {
        headers,
        params: {
          start_date: formatLocalDate(startDate),
          end_date: formatLocalDate(endDate),
        },
      });

      setData(response.data?.data || []);
    } catch (error) {
      console.error("Failed to fetch EMI data:", error);
      setData([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user?.tenant_id) fetchEmiData();
  }, [selectedBranchId, user?.tenant_id, startDate, endDate]);

  // 🔍 Filtered data logic (client-side)
  const filteredData = useMemo(() => {
    return data.filter((item) => {
      // Customer name filter (case-insensitive)
      const matchesCustomer = item.customer_name
        ?.toLowerCase()
        .includes(customerSearch.toLowerCase());

      // Date filters using normalized dates
      const itemDate = normalizeDate(new Date(item.next_due_date));
      const start = filterStartDate ? normalizeDate(filterStartDate) : null;
      const end = filterEndDate ? normalizeDate(filterEndDate) : null;

      const matchesStart = start ? itemDate >= start : true;
      const matchesEnd = end ? itemDate <= end : true;

      return matchesCustomer && matchesStart && matchesEnd;
    });
  }, [data, customerSearch, filterStartDate, filterEndDate]);

  // 🧹 Clear all filters
  const clearFilters = () => {
    setCustomerSearch("");
    setFilterStartDate(null);
    setFilterEndDate(null);
  };

  const hasActiveFilters = customerSearch || filterStartDate || filterEndDate;

  // Format date for display in badges (compact)
  const formatBadgeDate = (date) => {
    if (!date) return "";
    return new Intl.DateTimeFormat("en-GB", {
      day: "2-digit",
      month: "short",
    }).format(date);
  };

  return (
    <div className="w-full animate-in fade-in duration-500">
      {/* Header */}
      <div className="flex items-center justify-between mb-5 px-1">
        <div>
          <h3 className="text-base font-bold text-slate-800">
            Upcoming Payments
          </h3>
          <p className="text-[11px] text-slate-400 font-bold uppercase tracking-tighter">
            Scheduled for the selected period
          </p>
        </div>
        <div className="flex items-center gap-2 bg-slate-100 px-3 py-1 rounded-full">
          <span className="w-2 h-2 rounded-full bg-ink-700 animate-pulse"></span>
          <span className="text-[10px] font-black text-slate-500 uppercase">
            Live Queue
          </span>
        </div>
      </div>

      {/* 🔍 Search & Filter Bar with rsuite DatePicker */}
      <div className="mb-4 p-4 bg-slate-50 rounded-xl border border-slate-200">
        <div className="flex flex-col md:flex-row gap-3 items-end">
          {/* Customer Search */}
          <div className="flex-1 min-w-[200px]">
            <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">
              Search Customer
            </label>
            <div className="relative">
              <Search
                size={14}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="text"
                placeholder="Name, loan ID..."
                value={customerSearch}
                onChange={(e) => setCustomerSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent bg-white"
              />
            </div>
          </div>

          {/* Start Date - rsuite DatePicker */}
          <div>
            <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">
              From
            </label>
            <DatePicker
              oneTap
              format="dd-MMM-yyyy"
              value={filterStartDate}
              onChange={(date) => setFilterStartDate(normalizeDate(date))}
              className="w-[180px] rsuite-indigo-theme"
              placeholder="Select date"
              editable={false}
              cleanable={false}
            />
          </div>

          {/* End Date - rsuite DatePicker */}
          <div>
            <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">
              To
            </label>
            <DatePicker
              oneTap
              format="dd-MMM-yyyy"
              value={filterEndDate}
              onChange={(date) => setFilterEndDate(normalizeDate(date))}
              className="w-[180px] rsuite-indigo-theme"
              placeholder="Select date"
              editable={false}
              cleanable={false}
              shouldDisableDate={(date) =>
                filterStartDate &&
                normalizeDate(date) < normalizeDate(filterStartDate)
              }
            />
          </div>

          {/* Clear Filters Button */}
          {hasActiveFilters && (
            <button
              onClick={clearFilters}
              className="flex items-center gap-1 px-3 py-2 text-xs font-bold text-red-600 hover:bg-red-50 rounded-lg transition-colors"
              title="Clear all filters"
            >
              <X size={14} />
              Clear
            </button>
          )}
        </div>

        {/* Active Filters Badge */}
        {hasActiveFilters && (
          <div className="mt-3 flex flex-wrap gap-2">
            {customerSearch && (
              <span className="inline-flex items-center gap-1 px-2 py-1 bg-indigo-100 text-indigo-700 text-[10px] font-black uppercase rounded-full">
                Customer: {customerSearch}
                <button
                  onClick={() => setCustomerSearch("")}
                  className="hover:text-indigo-900"
                >
                  <X size={10} />
                </button>
              </span>
            )}
            {filterStartDate && (
              <span className="inline-flex items-center gap-1 px-2 py-1 bg-emerald-100 text-emerald-700 text-[10px] font-black uppercase rounded-full">
                From: {formatBadgeDate(filterStartDate)}
                <button
                  onClick={() => setFilterStartDate(null)}
                  className="hover:text-emerald-900"
                >
                  <X size={10} />
                </button>
              </span>
            )}
            {filterEndDate && (
              <span className="inline-flex items-center gap-1 px-2 py-1 bg-amber-100 text-amber-700 text-[10px] font-black uppercase rounded-full">
                To: {formatBadgeDate(filterEndDate)}
                <button
                  onClick={() => setFilterEndDate(null)}
                  className="hover:text-amber-900"
                >
                  <X size={10} />
                </button>
              </span>
            )}
          </div>
        )}
      </div>

      {/* Data Table */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
        {loading ? (
          <div className="p-6 space-y-4">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="flex items-center justify-between animate-pulse"
              >
                <div className="h-10 w-10 bg-slate-100 rounded-full"></div>
                <div className="h-4 w-32 bg-slate-100 rounded"></div>
                <div className="h-4 w-20 bg-slate-100 rounded"></div>
              </div>
            ))}
          </div>
        ) : filteredData.length === 0 ? (
          <div className="py-16 flex flex-col items-center justify-center text-center">
            <div className="p-4 bg-slate-50 rounded-full mb-3">
              <Calendar size={24} className="text-slate-300" />
            </div>
            <p className="text-sm font-bold text-slate-400 uppercase tracking-widest">
              {hasActiveFilters
                ? "No matches for your filters"
                : "No payments due for this range"}
            </p>
            {hasActiveFilters && (
              <button
                onClick={clearFilters}
                className="mt-3 text-xs font-bold text-indigo-600 hover:underline"
              >
                Clear filters to show all
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Results Count */}
            <div className="px-6 py-3 bg-slate-50 border-b border-slate-100 flex items-center justify-between">
              <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                Showing {filteredData.length} of {data.length} payments
              </span>
              {hasActiveFilters && (
                <span className="text-[10px] font-bold text-indigo-600 flex items-center gap-1">
                  <Filter size={10} /> Filtered
                </span>
              )}
            </div>

            <div className="overflow-x-auto max-h-[400px] overflow-y-auto">
              <table className="min-w-full">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-100">
                    <th className="px-6 py-4 text-left text-[10px] font-black text-slate-400 uppercase tracking-widest">
                      Customer
                    </th>
                    <th className="px-6 py-4 text-center text-[10px] font-black text-slate-400 uppercase tracking-widest">
                      EMI Amount
                    </th>
                    <th className="px-6 py-4 text-right text-[10px] font-black text-slate-400 uppercase tracking-widest">
                      Due Date
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {filteredData.map((item, index) => (
                    <tr
                      key={index}
                      className="group hover:bg-slate-50/50 transition-colors"
                    >
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-lg bg-indigo-50 flex items-center justify-center text-indigo-600 group-hover:scale-110 transition-transform">
                            <User size={14} />
                          </div>
                          <div>
                            <span className="text-sm font-bold text-slate-700 block">
                              {item.customer_name || "Guest Customer"}
                            </span>
                            {item.branch_name && (
                              <span className="text-[10px] text-slate-400 font-medium">
                                {item.branch_name}
                              </span>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4 text-center">
                        <div className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-emerald-50 text-emerald-600 font-black text-xs">
                          <IndianRupee size={12} />
                          {Number(item.monthly_due).toLocaleString("en-IN")}
                        </div>
                      </td>
                      <td className="px-6 py-4 text-right">
                        <div className="flex flex-col items-end">
                          <span className="text-sm font-black text-slate-800">
                            {formatDate(item.next_due_date)}
                          </span>
                          <span className="text-[9px] font-bold text-indigo-500 uppercase tracking-tighter flex items-center gap-1">
                            Collection <ArrowUpRight size={10} />
                          </span>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default EmiDetails;

import React, { useContext, useEffect, useState, useMemo } from "react";
import UserContext from "../Context/UserContext";
import Api from "../api/api";
import {
  AlertTriangle,
  UserX,
  IndianRupee,
  History,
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

const OverDueDetails = ({ selectedBranchId, startDate, endDate }) => {
  const { user } = useContext(UserContext);
  const tenantId = user?.tenant_id;
  const branchId = selectedBranchId || user?.branch_id;

  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);

  // 🔍 Filter states (Date objects for rsuite DatePicker)
  const [customerSearch, setCustomerSearch] = useState("");
  const [filterStartDate, setFilterStartDate] = useState(null);
  const [filterEndDate, setFilterEndDate] = useState(null);

  // Date formatting helper for API query (YYYY-MM-DD)
  const formatApiDate = (date) => {
    if (!date) return null;
    const d = new Date(date);
    return d.toISOString().split("T")[0];
  };

  // Display format for table cells
  const formatDate = (dateInput) => {
    try {
      const date = new Date(dateInput);
      if (isNaN(date)) return "—";
      return new Intl.DateTimeFormat("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      }).format(date);
    } catch {
      return "—";
    }
  };

  const fetchOverdueData = async () => {
    setLoading(true);
    try {
      const headers = {
        "x-client-id": sessionStorage.getItem("client_id"),
      };

      const url = branchId
        ? `/dashboard/getDefaulters/${tenantId}/${branchId}`
        : `/dashboard/getDefaulters/${tenantId}`;

      const response = await Api.get(url, {
        headers,
        params: {
          start_date: formatApiDate(startDate),
          end_date: formatApiDate(endDate),
        },
      });

      setData(response.data?.data || []);
    } catch (error) {
      console.error("Failed to fetch overdue data:", error);
      setData([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (tenantId) fetchOverdueData();
  }, [tenantId, branchId, startDate, endDate]);

  // 🔍 Client-side filter logic
  const filteredData = useMemo(() => {
    return data.filter((item) => {
      // Customer name filter (case-insensitive)
      const matchesCustomer = item.customer_name
        ?.toLowerCase()
        .includes(customerSearch.toLowerCase());

      // Date filters on next_due_date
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

  // 💰 Calculate total overdue amount from filtered data
  const totalOverdue = useMemo(() => {
    return filteredData.reduce(
      (acc, curr) => acc + Number(curr.monthly_due || 0),
      0,
    );
  }, [filteredData]);

  // Format date for display in badges
  const formatBadgeDate = (date) => {
    if (!date) return "";
    return new Intl.DateTimeFormat("en-GB", {
      day: "2-digit",
      month: "short",
    }).format(date);
  };

  return (
    <div className="w-full animate-in fade-in duration-500">
      {/* Header with Critical Indicator */}
      <div className="flex items-center justify-between mb-5 px-1">
        <div>
          <h3 className="text-base font-bold text-slate-800 flex items-center gap-2">
            Overdue Records
            {filteredData.length > 0 && (
              <span className="px-2 py-0.5 bg-red-100 text-red-600 text-[10px] rounded-md font-black animate-pulse">
                CRITICAL
              </span>
            )}
          </h3>
          <p className="text-[11px] text-slate-400 font-bold uppercase tracking-tighter">
            Defaulted payments requiring immediate follow-up
          </p>
        </div>
        <div className="text-right">
          <span className="text-[10px] font-black text-red-500 bg-red-50 px-3 py-1 rounded-full border border-red-100 uppercase tracking-widest">
            {filteredData.length} Cases Pending
          </span>
        </div>
      </div>

      {/* 🔍 Search & Filter Bar with rsuite DatePicker */}
      <div className="mb-4 p-4 bg-red-50/30 rounded-xl border border-red-100">
        <div className="flex flex-col md:flex-row gap-3 items-end">
          {/* Customer Search */}
          <div className="flex-1 min-w-[200px]">
            <label className="block text-[10px] font-black text-red-300 uppercase tracking-widest mb-1">
              Search Defaulter
            </label>
            <div className="relative">
              <Search
                size={14}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-red-300"
              />
              <input
                type="text"
                placeholder="Name, loan ID..."
                value={customerSearch}
                onChange={(e) => setCustomerSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-2 text-sm border border-red-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500 focus:border-transparent bg-white placeholder:text-red-200"
              />
            </div>
          </div>

          {/* Start Date - rsuite DatePicker */}
          <div>
            <label className="block text-[10px] font-black text-red-300 uppercase tracking-widest mb-1">
              Overdue From
            </label>
            <DatePicker
              oneTap
              format="dd-MMM-yyyy"
              value={filterStartDate}
              onChange={(date) => setFilterStartDate(normalizeDate(date))}
              className="w-[180px] rsuite-red-theme"
              placeholder="Select date"
              editable={false}
              cleanable={false}
            />
          </div>

          {/* End Date - rsuite DatePicker */}
          <div>
            <label className="block text-[10px] font-black text-red-300 uppercase tracking-widest mb-1">
              To
            </label>
            <DatePicker
              oneTap
              format="dd-MMM-yyyy"
              value={filterEndDate}
              onChange={(date) => setFilterEndDate(normalizeDate(date))}
              className="w-[180px] rsuite-red-theme"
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
              className="flex items-center gap-1 px-3 py-2 text-xs font-bold text-red-600 hover:bg-red-100 rounded-lg transition-colors"
              title="Clear all filters"
            >
              <X size={14} />
              Clear
            </button>
          )}
        </div>

        {/* Active Filters Badges */}
        {hasActiveFilters && (
          <div className="mt-3 flex flex-wrap gap-2">
            {customerSearch && (
              <span className="inline-flex items-center gap-1 px-2 py-1 bg-red-100 text-red-700 text-[10px] font-black uppercase rounded-full">
                Customer: {customerSearch}
                <button
                  onClick={() => setCustomerSearch("")}
                  className="hover:text-red-900"
                >
                  <X size={10} />
                </button>
              </span>
            )}
            {filterStartDate && (
              <span className="inline-flex items-center gap-1 px-2 py-1 bg-red-100 text-red-700 text-[10px] font-black uppercase rounded-full">
                From: {formatBadgeDate(filterStartDate)}
                <button
                  onClick={() => setFilterStartDate(null)}
                  className="hover:text-red-900"
                >
                  <X size={10} />
                </button>
              </span>
            )}
            {filterEndDate && (
              <span className="inline-flex items-center gap-1 px-2 py-1 bg-red-100 text-red-700 text-[10px] font-black uppercase rounded-full">
                To: {formatBadgeDate(filterEndDate)}
                <button
                  onClick={() => setFilterEndDate(null)}
                  className="hover:text-red-900"
                >
                  <X size={10} />
                </button>
              </span>
            )}
          </div>
        )}
      </div>

      {/* Data Table */}
      <div className="bg-white rounded-2xl border border-red-100 overflow-hidden shadow-sm">
        {loading ? (
          <div className="p-10 space-y-4">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="flex items-center justify-between animate-pulse"
              >
                <div className="h-10 w-48 bg-slate-50 rounded-lg"></div>
                <div className="h-10 w-24 bg-slate-50 rounded-lg"></div>
                <div className="h-10 w-32 bg-slate-50 rounded-lg"></div>
              </div>
            ))}
          </div>
        ) : filteredData.length === 0 ? (
          <div className="py-16 flex flex-col items-center justify-center text-center">
            <div className="p-4 bg-emerald-50 rounded-full mb-3">
              <AlertTriangle size={24} className="text-emerald-400" />
            </div>
            <p className="text-sm font-bold text-slate-400 uppercase tracking-widest">
              {hasActiveFilters
                ? "No matches for your filters"
                : "Zero defaults detected"}
            </p>
            <p className="text-[10px] text-emerald-500 font-bold mt-1 uppercase">
              {hasActiveFilters
                ? "Try adjusting your search"
                : "Excellent Portfolio Health"}
            </p>
            {hasActiveFilters && (
              <button
                onClick={clearFilters}
                className="mt-3 text-xs font-bold text-red-600 hover:underline"
              >
                Clear filters to show all
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Results Count */}
            <div className="px-6 py-3 bg-red-50/30 border-b border-red-100 flex items-center justify-between">
              <span className="text-[10px] font-black text-red-300 uppercase tracking-widest">
                Showing {filteredData.length} of {data.length} defaulters
              </span>
              {hasActiveFilters && (
                <span className="text-[10px] font-bold text-red-600 flex items-center gap-1">
                  <Filter size={10} /> Filtered
                </span>
              )}
            </div>

            <div className="overflow-x-auto max-h-[400px] overflow-y-auto">
              <table className="min-w-full">
                <thead>
                  <tr className="bg-red-50/30 border-b border-red-50">
                    <th className="px-6 py-4 text-left text-[10px] font-black text-red-400 uppercase tracking-widest">
                      Defaulter Name
                    </th>
                    <th className="px-6 py-4 text-center text-[10px] font-black text-red-400 uppercase tracking-widest">
                      Overdue Amount
                    </th>
                    <th className="px-6 py-4 text-center text-[10px] font-black text-red-400 uppercase tracking-widest">
                      Days Overdue
                    </th>
                    <th className="px-6 py-4 text-right text-[10px] font-black text-red-400 uppercase tracking-widest">
                      Last Due Date
                    </th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-red-50/50">
                  {filteredData.map((item, index) => (
                    <tr
                      key={index}
                      className="group hover:bg-red-50/30 transition-colors"
                    >
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-lg bg-red-50 flex items-center justify-center text-red-500 group-hover:rotate-12 transition-transform">
                            <UserX size={14} />
                          </div>
                          <div>
                            <span className="text-sm font-bold text-slate-700 block">
                              {item.customer_name || "Unknown Customer"}
                            </span>
                            {item.branch_name && (
                              <span className="text-[10px] text-slate-400 font-medium">
                                {item.branch_name} Branch
                              </span>
                            )}
                          </div>
                        </div>
                      </td>

                      <td className="px-6 py-4 text-center">
                        <div className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-red-100 text-red-700 font-black text-xs">
                          <IndianRupee size={12} />
                          {Number(item.monthly_due).toLocaleString("en-IN")}
                        </div>
                      </td>

                      {/* Days Overdue Badge */}
                      <td className="px-6 py-4 text-center">
                        <span
                          className={`inline-flex items-center px-2.5 py-1 rounded-md text-[10px] font-black uppercase tracking-wider ${
                            item.days_overdue > 90
                              ? "bg-red-600 text-white animate-pulse"
                              : item.days_overdue > 30
                                ? "bg-orange-100 text-orange-700"
                                : "bg-yellow-100 text-yellow-700"
                          }`}
                        >
                          {item.days_overdue}d
                        </span>
                      </td>

                      <td className="px-6 py-4 text-right">
                        <div className="flex flex-col items-end">
                          <span className="text-sm font-black text-red-600">
                            {formatDate(item.next_due_date)}
                          </span>
                          <span className="text-[9px] font-bold text-slate-400 uppercase tracking-tighter flex items-center gap-1">
                            Settlement Overdue <History size={10} />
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

      {/* Action Footer */}
      {filteredData.length > 0 && (
        <div className="mt-4 p-3 bg-slate-50 rounded-xl border border-slate-100 flex items-center justify-between">
          <p className="text-[10px] font-bold text-slate-500">
            Total overdue risk:{" "}
            <span className="text-red-600 font-black">
              ₹{totalOverdue.toLocaleString("en-IN")}
            </span>
            <span className="text-slate-400 ml-1">
              ({filteredData.length} account
              {filteredData.length !== 1 ? "s" : ""})
            </span>
          </p>

          <button className="text-[10px] font-black text-white bg-red-500 px-4 py-1.5 rounded-lg shadow-sm hover:bg-red-600 transition-colors uppercase tracking-wider flex items-center gap-1">
            <AlertTriangle size={10} />
            Initiate Follow-up
          </button>
        </div>
      )}
    </div>
  );
};

export default OverDueDetails;

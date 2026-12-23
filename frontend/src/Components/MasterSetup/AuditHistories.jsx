import React, { useState, useEffect, useMemo } from "react";
import debounce from "lodash.debounce";
import API from "../../api/api";

const AuditLogViewer = () => {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(false);
  const [selectedLog, setSelectedLog] = useState(null);

  const getLoanStatusLabel = (status) => {
    const statusMap = {
      P: "PENDING",
      A: "APPROVED",
      RN: "RENEWAL",
      C: "COMPLETE",
      O: "OVERDUE",
      R: "REJECTED",
    };
    return statusMap[status] || status;
  };

  const [filters, setFilters] = useState({
    table_name: "",
    action: "",
    changed_by: "",
    start_date: "",
    end_date: "",
    search: "",
  });

  const [pagination, setPagination] = useState({
    page: 1,
    limit: 20,
    total: 0,
    total_pages: 1,
    has_previous: false,
    has_next: false,
  });

  const fetchLogs = async () => {
    setLoading(true);
    try {
      const cleanedFilters = Object.fromEntries(
        Object.entries(filters).filter(([_, v]) => v !== ""),
      );
      const params = new URLSearchParams({
        ...cleanedFilters,
        page: pagination.page,
        limit: pagination.limit,
      });
      const response = await API.get(`/audit/logs?${params}`);
      setLogs(response.data.data || []);
      setPagination((prev) => ({
        ...prev,
        ...response.data.pagination,
      }));
    } catch (error) {
      console.error("Audit log fetch error:", error);
    } finally {
      setLoading(false);
    }
  };

  const debouncedFetch = useMemo(
    () => debounce(fetchLogs, 500),
    [filters, pagination.page],
  );

  useEffect(() => {
    debouncedFetch();
    return () => {
      debouncedFetch.cancel();
    };
  }, [debouncedFetch]);

  const handleFilterChange = (e) => {
    setFilters((prev) => ({
      ...prev,
      [e.target.name]: e.target.value,
    }));
    setPagination((prev) => ({
      ...prev,
      page: 1,
    }));
  };

  const handlePageChange = (newPage) => {
    if (newPage < 1 || newPage > pagination.total_pages) return;
    setPagination((prev) => ({
      ...prev,
      page: newPage,
    }));
  };

  const formatCurrency = (amount) => {
    if (amount === null || amount === undefined) return "-";
    return `₹${Number(amount).toLocaleString("en-IN")}`;
  };

  const formatSimpleDate = (dateString) => {
    if (!dateString) return "-";
    try {
      const date = new Date(dateString);
      const day = String(date.getDate()).padStart(2, "0");
      const month = date.toLocaleString("default", { month: "short" });
      const year = date.getFullYear();
      return `${day} ${month} ${year}`;
    } catch {
      return "-";
    }
  };

  const getBadgeColor = (action) => {
    switch (action) {
      case "INSERT":
        return "bg-emerald-50 text-emerald-700 border-emerald-200";
      case "UPDATE":
        return "bg-ink-50 text-ink-800 border-ink-200";
      case "DELETE":
        return "bg-rose-50 text-rose-700 border-rose-200";
      default:
        return "bg-gray-50 text-gray-700 border-gray-200";
    }
  };

  const getActionIcon = (action) => {
    switch (action) {
      case "INSERT":
        return "➕";
      case "UPDATE":
        return "✏️";
      case "DELETE":
        return "🗑️";
      default:
        return "📌";
    }
  };

  const formatDateTime = (dateString) => {
    if (!dateString) return "-";
    try {
      const date = new Date(dateString);
      const day = String(date.getDate()).padStart(2, "0");
      const month = date
        .toLocaleString("default", { month: "short" })
        .toUpperCase();
      const year = date.getFullYear();
      const time = date.toLocaleTimeString("en-US", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
      });
      return `${day}-${month}-${year} ${time}`;
    } catch {
      return "-";
    }
  };

  const formatFieldLabel = (field) => {
    const customLabels = {
      // Loan fields
      principle_payamount: "Principle Amount",
      actual_loan_amount: "Balance Principle",
      loan_status: "Loan Status",
      loan_amount: "Loan Amount",
      interest_rate: "Interest Rate",
      loan_tenure: "Loan Tenure",
      appraised_value: "Appraised Value",
      gold_rate: "Gold Rate",
      packet_number_code: "Packet Number",
      loan_date: "Loan Date",
      last_paid_date: "Last Paid Date",
      next_due_date: "Next Due Date",
      
      // Payment fields
      payment_status: "Payment Status",
      payment_mode: "Payment Mode",
      due_amount: "Due Amount",
      od_amount: "OverDue Amount",
      other_amount: "Other Amount",
      monthly_due: "Monthly Due",
      total: "Total Amount",
      receipt_number: "Receipt Number",
      receipt_date: "Receipt Date",
      collection_date: "Collection Date",
      dues: "Dues",
      loan_id: "Loan ID",
      
      // Gold fields
      gold_name: "Gold Name",
      gold_type: "Gold Type",
      weight: "Weight (gms)",
      gross_weight: "Gross Weight (gms)",
      stone_weight: "Stone Weight (gms)",
      purity: "Purity (K)",
      quantity: "Quantity",
      hallmark: "Hallmark",
      gold_image: "Gold Image",
      customer_id: "Customer ID",
      
      // Voucher fields
      voucher_type: "Voucher Type",
      voucher_number: "Voucher Number",
      voucher_date: "Voucher Date",
      particular: "Particular",
      amount: "Amount",
      cr_dr: "Credit / Debit",
      ledger_code: "Ledger Code",
      bill_no: "Bill Number",
      source_type: "Source Type",
      source_id: "Source ID",
    };
    return customLabels[field] || field.replace(/_/g, " ").replace(/\b\w/g, (char) => char.toUpperCase());
  };

  const getTableIcon = (tableName) => {
    const icons = {
      payment: "💳",
      loan: "🏦",
      gold: "👑",
      customer: "👤",
      voucher_entry: "📋",
    };
    return icons[tableName] || "📋";
  };

  const getTableColor = (tableName) => {
    const colors = {
      payment: "bg-emerald-50 text-emerald-700 border-emerald-200",
      loan: "bg-ink-50 text-ink-800 border-ink-200",
      gold: "bg-amber-50 text-amber-700 border-amber-200",
      customer: "bg-purple-50 text-purple-700 border-purple-200",
      voucher_entry: "bg-indigo-50 text-indigo-700 border-indigo-200",
    };
    return colors[tableName] || "bg-gray-50 text-gray-700 border-gray-200";
  };

  const isJsonString = (str) => {
    try {
      JSON.parse(str);
      return true;
    } catch {
      return false;
    }
  };

  const formatValue = (value, field = null) => {
    if (value === null || value === undefined) return "-";
    
    // Handle dates
    if (field && field.includes("date") && typeof value === "string") {
      return formatSimpleDate(value);
    }
    
    // Handle status
    if (field === "loan_status" || field === "payment_status") {
      return getLoanStatusLabel(value);
    }
    
    // Handle currency
    if (field && (field.includes("amount") || field.includes("total") || field.includes("value"))) {
      if (typeof value === "number") {
        return formatCurrency(value);
      }
    }
    
    // Handle JSON strings (like gold_image) - convert to readable format
    if (typeof value === "string" && isJsonString(value)) {
      try {
        const parsed = JSON.parse(value);
        if (Array.isArray(parsed)) {
          return parsed.map((item) => item.split('/').pop()).join(', ');
        }
        return JSON.stringify(parsed);
      } catch {
        return value;
      }
    }
    
    return value;
  };

  // Render comparison table for old vs new values
  const renderComparisonTable = (oldData, newData, title = "Changes") => {
    if (!oldData && !newData) return null;

    // Get all unique keys from both objects
    const allKeys = new Set([
      ...(oldData ? Object.keys(oldData) : []),
      ...(newData ? Object.keys(newData) : [])
    ]);

    if (allKeys.size === 0) return null;

    // Filter out keys that have same value or both null/undefined
    const changedKeys = Array.from(allKeys).filter(key => {
      const oldVal = oldData?.[key];
      const newVal = newData?.[key];
      
      // Skip if both are null/undefined
      if (oldVal === undefined || oldVal === null) {
        if (newVal === undefined || newVal === null) return false;
      }
      
      // Skip if values are equal
      if (oldVal === newVal) return false;
      
      return true;
    });

    if (changedKeys.length === 0) {
      return (
        <div className="text-center py-4 text-slate-500">
          <p>No changes detected</p>
        </div>
      );
    }

    return (
      <div className="overflow-x-auto rounded-xl border border-slate-200">
        <table className="w-full">
          <thead>
            <tr className="bg-gradient-to-r from-slate-50 to-slate-100/50 border-b border-slate-200">
              <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">
                Field
              </th>
              <th className="px-4 py-3 text-left text-xs font-semibold text-rose-600 uppercase tracking-wider bg-rose-50/50">
                Old Value
              </th>
              <th className="px-4 py-3 text-left text-xs font-semibold text-emerald-600 uppercase tracking-wider bg-emerald-50/50">
                New Value
              </th>
              <th className="px-4 py-3 text-center text-xs font-semibold text-slate-600 uppercase tracking-wider">
                Status
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {changedKeys.map((key) => {
              const oldVal = oldData?.[key];
              const newVal = newData?.[key];
              const isChanged = oldVal !== newVal;
              const isRemoved = oldVal !== undefined && oldVal !== null && (newVal === undefined || newVal === null);
              const isAdded = (oldVal === undefined || oldVal === null) && newVal !== undefined && newVal !== null;
              
              let statusBadge = null;
              let rowClass = "";
              
              if (isAdded) {
                statusBadge = <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-emerald-100 text-emerald-700">Added</span>;
                rowClass = "bg-emerald-50/30";
              } else if (isRemoved) {
                statusBadge = <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-rose-100 text-rose-700">Removed</span>;
                rowClass = "bg-rose-50/30";
              } else if (isChanged) {
                statusBadge = <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-amber-100 text-amber-700">Modified</span>;
                rowClass = "bg-amber-50/20";
              }

              return (
                <tr key={key} className={`${rowClass} hover:bg-slate-50 transition-colors`}>
                  <td className="px-4 py-3">
                    <span className="text-sm font-medium text-slate-700">
                      {formatFieldLabel(key)}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span className="text-sm text-rose-700 font-mono">
                      {formatValue(oldVal, key)}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span className="text-sm text-emerald-700 font-mono">
                      {formatValue(newVal, key)}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-center">
                    {statusBadge}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  };

  // Render table-specific details
  const renderTableSpecificDetails = (log) => {
    const { table_name, action, changes, summary } = log;

    // For INSERT actions
    if (action === "INSERT") {
      if (changes?.new) {
        // Display as single column list of new values
        const entries = Object.entries(changes.new).filter(([_, v]) => v !== null && v !== undefined);
        if (entries.length === 0) return <p className="text-slate-500">No data available</p>;
        
        return (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {entries.map(([key, value]) => (
              <div key={key} className="bg-emerald-50 rounded-2xl p-4 border border-emerald-200">
                <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">
                  {formatFieldLabel(key)}
                </p>
                <p className="text-lg font-semibold text-emerald-700 mt-1">
                  {formatValue(value, key)}
                </p>
              </div>
            ))}
          </div>
        );
      }
    }

    // For DELETE actions
    if (action === "DELETE") {
      if (changes?.old) {
        const entries = Object.entries(changes.old).filter(([_, v]) => v !== null && v !== undefined);
        if (entries.length === 0) return <p className="text-slate-500">No data available</p>;
        
        return (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {entries.map(([key, value]) => (
              <div key={key} className="bg-rose-50 rounded-2xl p-4 border border-rose-200">
                <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">
                  {formatFieldLabel(key)}
                </p>
                <p className="text-lg font-semibold text-rose-700 mt-1">
                  {formatValue(value, key)}
                </p>
              </div>
            ))}
          </div>
        );
      }
    }

    // For UPDATE actions - show comparison table
    if (action === "UPDATE") {
      // Check if we have diff data
      if (changes?.diff && Object.keys(changes.diff).length > 0) {
        // Convert diff to old/new format
        const oldData = {};
        const newData = {};
        
        Object.entries(changes.diff).forEach(([key, value]) => {
          oldData[key] = value.old;
          newData[key] = value.new;
        });
        
        return renderComparisonTable(oldData, newData);
      }
      
      // If no diff but has old/new
      if (changes?.old && changes?.new) {
        return renderComparisonTable(changes.old, changes.new);
      }
    }

    // Fallback: show raw changes if available
    if (changes) {
      if (changes.old && changes.new) {
        return renderComparisonTable(changes.old, changes.new);
      }
    }

    return <p className="text-slate-500">No detailed changes available</p>;
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-ink-50/30 p-6">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-8">
          <div>
            <div className="flex items-center gap-3">
              <div className="p-3 bg-gradient-to-br from-ink-800 to-ink-800 rounded-2xl shadow-lg shadow-ink-200">
                <svg className="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                </svg>
              </div>
              <div>
                <h1 className="text-3xl font-bold text-slate-800">Audit Logs</h1>
                <p className="text-slate-500 text-sm mt-0.5">
                  Comprehensive audit trail of all system activities
                </p>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-4 bg-white px-6 py-3 rounded-2xl shadow-sm border border-slate-200">
            <div className="flex items-center gap-2">
              <span className="text-sm text-slate-500">Total Records</span>
              <span className="text-2xl font-bold text-slate-800">
                {pagination.total.toLocaleString()}
              </span>
            </div>
            <div className="w-px h-8 bg-slate-200"></div>
            <div className="flex items-center gap-2">
              <span className="text-sm text-slate-500">Page</span>
              <span className="text-lg font-semibold text-slate-800">
                {pagination.page} / {pagination.total_pages}
              </span>
            </div>
          </div>
        </div>

        {/* Filters */}
        <div className="bg-white rounded-2xl shadow-lg shadow-slate-200/50 p-6 mb-6 border border-slate-200/50">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-500 uppercase tracking-wider mb-1.5">
                Table
              </label>
              <select
                name="table_name"
                onChange={handleFilterChange}
                value={filters.table_name}
                className="w-full border border-slate-200 rounded-xl px-3 py-2.5 bg-slate-50 text-sm focus:ring-2 focus:ring-ink-700 focus:border-ink-700 transition-all duration-200"
              >
                <option value="">All Tables</option>
                <option value="payment">💳 Payment</option>
                <option value="loan">🏦 Loan</option>
                <option value="gold">👑 Gold</option>
                <option value="customer">👤 Customer</option>
                <option value="voucher_entry">📋 Voucher</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-500 uppercase tracking-wider mb-1.5">
                Action
              </label>
              <select
                name="action"
                onChange={handleFilterChange}
                value={filters.action}
                className="w-full border border-slate-200 rounded-xl px-3 py-2.5 bg-slate-50 text-sm focus:ring-2 focus:ring-ink-700 focus:border-ink-700 transition-all duration-200"
              >
                <option value="">All Actions</option>
                <option value="INSERT">➕ Insert</option>
                <option value="UPDATE">✏️ Update</option>
                <option value="DELETE">🗑️ Delete</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-500 uppercase tracking-wider mb-1.5">
                User
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <svg className="h-4 w-4 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                  </svg>
                </div>
                <input
                  type="text"
                  name="changed_by"
                  placeholder="Search user..."
                  onChange={handleFilterChange}
                  value={filters.changed_by}
                  className="w-full border border-slate-200 rounded-xl pl-9 pr-3 py-2.5 bg-slate-50 text-sm focus:ring-2 focus:ring-ink-700 focus:border-ink-700 transition-all duration-200"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-500 uppercase tracking-wider mb-1.5">
                Start Date
              </label>
              <input
                type="date"
                name="start_date"
                onChange={handleFilterChange}
                value={filters.start_date}
                className="w-full border border-slate-200 rounded-xl px-3 py-2.5 bg-slate-50 text-sm focus:ring-2 focus:ring-ink-700 focus:border-ink-700 transition-all duration-200"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-500 uppercase tracking-wider mb-1.5">
                End Date
              </label>
              <input
                type="date"
                name="end_date"
                onChange={handleFilterChange}
                value={filters.end_date}
                className="w-full border border-slate-200 rounded-xl px-3 py-2.5 bg-slate-50 text-sm focus:ring-2 focus:ring-ink-700 focus:border-ink-700 transition-all duration-200"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-500 uppercase tracking-wider mb-1.5">
                Search
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <svg className="h-4 w-4 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                  </svg>
                </div>
                <input
                  type="text"
                  name="search"
                  placeholder="Search logs..."
                  onChange={handleFilterChange}
                  value={filters.search}
                  className="w-full border border-slate-200 rounded-xl pl-9 pr-3 py-2.5 bg-slate-50 text-sm focus:ring-2 focus:ring-ink-700 focus:border-ink-700 transition-all duration-200"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Table */}
        <div className="bg-white rounded-2xl shadow-lg shadow-slate-200/50 border border-slate-200/50 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="bg-gradient-to-r from-slate-50 to-slate-100/50 border-b border-slate-200">
                  <th className="px-4 py-3.5 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">S.No</th>
                  <th className="px-4 py-3.5 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">Table</th>
                  <th className="px-4 py-3.5 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">Record</th>
                  <th className="px-4 py-3.5 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">Action</th>
                  <th className="px-4 py-3.5 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">User</th>
                  <th className="px-4 py-3.5 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">Time</th>
                  <th className="px-4 py-3.5 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">Remarks</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan="7" className="text-center py-16">
                      <div className="flex flex-col items-center">
                        <div className="relative">
                          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-ink-800"></div>
                          <div className="absolute inset-0 rounded-full border-2 border-ink-800/20"></div>
                        </div>
                        <span className="mt-4 text-slate-600 font-medium">Loading audit logs...</span>
                      </div>
                    </td>
                  </tr>
                ) : logs.length === 0 ? (
                  <tr>
                    <td colSpan="7" className="text-center py-16">
                      <div className="flex flex-col items-center">
                        <div className="p-4 bg-slate-50 rounded-full mb-4">
                          <svg className="w-12 h-12 text-slate-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9.172 16.172a4 4 0 015.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                          </svg>
                        </div>
                        <span className="text-lg font-medium text-slate-700">No logs found</span>
                        <span className="text-sm text-slate-400 mt-1">Try adjusting your filters</span>
                      </div>
                    </td>
                  </tr>
                ) : (
                  logs.map((log, index) => (
                    <tr
                      key={log.audit_id}
                      onClick={() => setSelectedLog(log)}
                      className="hover:bg-ink-50/50 cursor-pointer transition-all duration-150 group"
                    >
                      <td className="px-4 py-3.5">
                        <span className="text-sm font-mono text-slate-600">
                          {(pagination.page - 1) * pagination.limit + index + 1}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border ${getTableColor(log.table_name)}`}>
                          {getTableIcon(log.table_name)} {log.table_name}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <span className="text-sm font-mono text-slate-600 bg-slate-50 px-2 py-1 rounded">
                          {log.record_id}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border ${getBadgeColor(log.action)}`}>
                          {getActionIcon(log.action)} {log.action}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-full bg-gradient-to-br from-ink-700 to-ink-800 flex items-center justify-center text-white text-xs font-bold shadow-md shadow-ink-200">
                            {log.changed_by?.charAt(0).toUpperCase() || "U"}
                          </div>
                          <span className="text-sm font-medium text-slate-700">
                            {log.changed_by || "SYSTEM"}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="text-sm">
                          <div className="font-medium text-slate-700">
                            {formatDateTime(log.changed_at)}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <span className="text-sm text-slate-600 truncate block max-w-[150px]">
                          {log.remarks || "-"}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {!loading && logs.length > 0 && (
            <div className="border-t border-slate-200 px-6 py-4 bg-slate-50/50">
              <div className="flex flex-col sm:flex-row justify-between items-center gap-4">
                <div className="flex items-center gap-2 text-sm text-slate-600">
                  <span>Showing</span>
                  <span className="font-semibold text-slate-800">
                    {(pagination.page - 1) * pagination.limit + 1}
                  </span>
                  <span>to</span>
                  <span className="font-semibold text-slate-800">
                    {Math.min(pagination.page * pagination.limit, pagination.total)}
                  </span>
                  <span>of</span>
                  <span className="font-semibold text-slate-800">
                    {pagination.total.toLocaleString()}
                  </span>
                  <span>entries</span>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => handlePageChange(pagination.page - 1)}
                    disabled={!pagination.has_previous}
                    className="px-4 py-2 rounded-xl text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-all duration-200"
                  >
                    <span className="flex items-center gap-1">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                      </svg>
                      Previous
                    </span>
                  </button>

                  <div className="flex items-center gap-1">
                    {[...Array(Math.min(5, pagination.total_pages))].map((_, i) => {
                      let pageNum;
                      if (pagination.total_pages <= 5) {
                        pageNum = i + 1;
                      } else if (pagination.page <= 3) {
                        pageNum = i + 1;
                      } else if (pagination.page >= pagination.total_pages - 2) {
                        pageNum = pagination.total_pages - 4 + i;
                      } else {
                        pageNum = pagination.page - 2 + i;
                      }
                      return (
                        <button
                          key={pageNum}
                          onClick={() => handlePageChange(pageNum)}
                          className={`w-10 h-10 rounded-xl text-sm font-medium transition-all duration-200 ${
                            pagination.page === pageNum
                              ? "bg-ink-800 text-white shadow-md shadow-ink-200"
                              : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-50"
                          }`}
                        >
                          {pageNum}
                        </button>
                      );
                    })}
                  </div>

                  <button
                    onClick={() => handlePageChange(pagination.page + 1)}
                    disabled={!pagination.has_next}
                    className="px-4 py-2 rounded-xl text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-all duration-200"
                  >
                    <span className="flex items-center gap-1">
                      Next
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                      </svg>
                    </span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Modal */}
        {selectedLog && (
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex justify-center items-center z-50 p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget) setSelectedLog(null);
            }}
          >
            <div className="bg-white w-full max-w-5xl max-h-[90vh] overflow-y-auto rounded-3xl shadow-2xl p-0 animate-slideUp">
              {/* Modal Header */}
              <div className="sticky top-0 bg-gradient-to-r from-ink-800 to-ink-800 px-8 py-6 rounded-t-3xl z-10">
                <div className="flex justify-between items-start">
                  <div>
                    <div className="flex items-center gap-3">
                      <svg className="w-8 h-8 text-white/80" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                      </svg>
                      <div>
                        <h3 className="text-2xl font-bold text-white">Audit Details</h3>
                        <p className="text-ink-100 text-sm mt-0.5">
                          Audit ID: #{selectedLog.audit_id}
                        </p>
                      </div>
                    </div>
                  </div>
                  <button
                    onClick={() => setSelectedLog(null)}
                    className="text-white/80 hover:text-white transition-colors p-2 hover:bg-white/10 rounded-xl"
                  >
                    <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                </div>
              </div>

              {/* Modal Body */}
              <div className="px-8 py-6">
                {/* Basic Info */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
                  <div className="bg-slate-50 rounded-2xl p-4 border border-slate-200">
                    <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">Table</p>
                    <p className="text-lg font-semibold text-slate-800 mt-1">
                      <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-sm font-medium border ${getTableColor(selectedLog.table_name)}`}>
                        {getTableIcon(selectedLog.table_name)} {selectedLog.table_name}
                      </span>
                    </p>
                  </div>

                  <div className="bg-slate-50 rounded-2xl p-4 border border-slate-200">
                    <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">Action</p>
                    <div className="mt-1">
                      <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-sm font-semibold border ${getBadgeColor(selectedLog.action)}`}>
                        {getActionIcon(selectedLog.action)} {selectedLog.action}
                      </span>
                    </div>
                  </div>

                  <div className="bg-slate-50 rounded-2xl p-4 border border-slate-200">
                    <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">Record ID</p>
                    <p className="text-lg font-semibold text-slate-800 mt-1 font-mono">
                      {selectedLog.record_id}
                    </p>
                  </div>

                  <div className="bg-slate-50 rounded-2xl p-4 border border-slate-200">
                    <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">Changed By</p>
                    <div className="flex items-center gap-2.5 mt-1">
                      <div className="w-10 h-10 rounded-full bg-gradient-to-br from-ink-700 to-ink-800 flex items-center justify-center text-white text-sm font-bold shadow-md shadow-ink-200">
                        {selectedLog.changed_by?.charAt(0).toUpperCase() || "S"}
                      </div>
                      <p className="text-lg font-semibold text-slate-800">
                        {selectedLog.changed_by || "SYSTEM"}
                      </p>
                    </div>
                  </div>

                  <div className="bg-slate-50 rounded-2xl p-4 border border-slate-200 md:col-span-2">
                    <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">Changed At</p>
                    <p className="text-lg font-semibold text-slate-800 mt-1">
                      {formatDateTime(selectedLog.changed_at)}
                    </p>
                  </div>

                  {/* {selectedLog.remarks && (
                    <div className="bg-slate-50 rounded-2xl p-4 border border-slate-200 md:col-span-2">
                      <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">Remarks</p>
                      <p className="text-lg font-semibold text-slate-800 mt-1">
                        {selectedLog.remarks}
                      </p>
                    </div>
                  )} */}

                  {/* {selectedLog.ip_address && (
                    <div className="bg-slate-50 rounded-2xl p-4 border border-slate-200">
                      <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">IP Address</p>
                      <p className="text-sm font-mono text-slate-800 mt-1">
                        {selectedLog.ip_address}
                      </p>
                    </div>
                  )} */}

                  {/* {selectedLog.session_id && (
                    <div className="bg-slate-50 rounded-2xl p-4 border border-slate-200">
                      <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">Session ID</p>
                      <p className="text-sm font-mono text-slate-800 mt-1 truncate">
                        {selectedLog.session_id}
                      </p>
                    </div>
                  )} */}
                </div>

                {/* Changes Details */}
                <div className="border-t border-slate-200 pt-6">
                  <h4 className="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2">
                    <span className="text-2xl">📌</span> Changes Details
                  </h4>

                  {renderTableSpecificDetails(selectedLog)}
                </div>
              </div>

              {/* Modal Footer */}
              <div className="border-t border-slate-200 px-8 py-4 bg-slate-50/50 rounded-b-3xl flex justify-end">
                <button
                  onClick={() => setSelectedLog(null)}
                  className="px-6 py-2.5 bg-slate-200 hover:bg-slate-300 text-slate-700 font-medium rounded-xl transition-all duration-200"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Custom CSS for animation */}
      <style jsx>{`
        @keyframes slideUp {
          from {
            opacity: 0;
            transform: translateY(20px) scale(0.95);
          }
          to {
            opacity: 1;
            transform: translateY(0) scale(1);
          }
        }
        .animate-slideUp {
          animation: slideUp 0.3s ease-out;
        }
      `}</style>
    </div>
  );
};

export default AuditLogViewer;
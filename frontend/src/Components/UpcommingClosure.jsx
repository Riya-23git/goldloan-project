import React, { useContext, useEffect, useState } from "react";
import Api from "../api/api";
import UserContext from "../Context/UserContext";
import User from "../svg/user-circle.svg";
import { CalendarCheck, IndianRupee, Info, X } from "lucide-react";

import { log } from "../utils/logger";
// 1. Accept props from parent
const UpCommingClosure = ({ startDate, endDate, selectedBranchId }) => {
  const { user } = useContext(UserContext);
  const tenantId = user?.tenant_id;
  const role = user?.role;

  // Use the prop selectedBranchId, fallback to user's branch if not provided
  const activeBranchId = selectedBranchId || user?.branch_id;

  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedLoan, setSelectedLoan] = useState(null);

  const formatDate = (dateInput) => {
  try {
    if (!dateInput) return "—";

    // Prevent timezone issue
    const date = new Date(dateInput);

    const day = String(date.getDate()).padStart(2, "0");
    const month = date.toLocaleString("en-GB", { month: "short" });
    const year = date.getFullYear();

    return `${day}-${month}-${year}`;
  } catch {
    return "—";
  }
};

  const fetchData = async () => {
  setLoading(true);
  setError(null);

  try {
    // ✅ SAFE DATE FORMATTER
    const formatLocalDate = (value) => {
      if (!value) return "";

      // Convert safely
      const date = new Date(value);

      // Extract LOCAL date parts
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, "0");
      const day = String(date.getDate()).padStart(2, "0");

      return `${year}-${month}-${day}`;
    };

    // ✅ Correct dates
    const sDate = formatLocalDate(startDate);
    const eDate = formatLocalDate(endDate);

    log.debug("START DATE:", sDate);
    log.debug("END DATE:", eDate);

    let url =
      (role === "A" || role === "admin") && !activeBranchId
        ? `/dashboard/getUpcomingClosure/${tenantId}`
        : `/dashboard/getUpcomingClosure/${tenantId}/${activeBranchId}`;

    const response = await Api.get(url, {
      params: {
        startDate: sDate,
        endDate: eDate,
      },

      headers: {
        "x-client-id": sessionStorage.getItem("client_id"),
      },

      withCredentials: true,
    });

    setData(response.data?.data || []);
  } catch (err) {
    console.error(err);
    setError("Unable to load closures");
  } finally {
    setLoading(false);
  }
};

  // 3. Trigger re-fetch when dates or branch changes
  useEffect(() => {
    if (tenantId) {
      fetchData();
    }
  }, [tenantId, activeBranchId, role, startDate, endDate]);

  return (
    <div className="w-full h-full flex flex-col p-5">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h3 className="text-base font-bold text-slate-800 flex items-center gap-2">
            Upcoming Closures
            <CalendarCheck size={18} className="text-amber-500" />
          </h3>
          <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">
            {startDate && endDate
              ? `${formatDate(startDate)} - ${formatDate(endDate)}`
              : "Maturity Timeline"}
          </p>
        </div>
        <div className="bg-amber-50 p-2 rounded-lg text-amber-600">
          <Info size={16} />
        </div>
      </div>

      {/* List */}
      <div className="flex-1 max-h-[60vh] overflow-y-auto pr-2">
        {loading ? (
          <div className="flex flex-col gap-3">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-16 bg-gray-100 animate-pulse rounded-xl"
              />
            ))}
          </div>
        ) : error ? (
          <p className="text-red-500 text-sm">{error}</p>
        ) : data.length === 0 ? (
          <div className="text-center py-10">
            <p className="text-slate-400 text-sm">
              No closures found for this period
            </p>
          </div>
        ) : (
          <div className="flex-1 min-h-0">
            <div className="h-full overflow-y-auto pr-2 space-y-4">
              {data.map((item, index) => (
                <div
                  key={index}
                  onClick={() => setSelectedLoan(item)}
                  className="cursor-pointer flex justify-between items-center p-3 bg-white border rounded-xl hover:border-amber-300 hover:shadow-md transition-all"
                >
                  <div>
                    <p className="text-sm font-bold text-slate-700">
                      {formatDate(item.expected_closure_date)}
                    </p>
                    <p className="text-xs text-slate-500">
                      {item.customer_name} – {item.branch_name}
                    </p>
                  </div>

                  <div className="flex items-center gap-1 px-2 py-0.5 bg-slate-900 text-white rounded-md">
                    <IndianRupee size={12} />
                    <span className="text-xs font-bold">
                      {Number(item.loan_amount).toLocaleString("en-IN")}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* MODAL (Unchanged logic) */}
      {selectedLoan && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white w-full max-w-md rounded-2xl shadow-2xl overflow-hidden relative">
            <div className="flex items-center justify-between p-4 border-b border-slate-100">
              <h3 className="text-lg font-semibold text-slate-800">
                Loan Details
              </h3>
              <button
                className="p-1 rounded-full hover:bg-slate-100 text-slate-400 hover:text-red-500"
                onClick={() => setSelectedLoan(null)}
              >
                <X size={20} />
              </button>
            </div>
            <div className="p-6">
              <div className="flex items-center gap-4 mb-6 pb-6 border-b border-dashed border-slate-200">
                <div className="h-16 w-16 rounded-full overflow-hidden border bg-slate-50">
                  <img
                    className="h-full w-full object-cover"
                    src={
                      selectedLoan.customer_photo
                        ? `${import.meta.env.VITE_PHOTO_URL}/${
                            selectedLoan.customer_photo
                          }`
                        : User
                    }
                    alt="Customer"
                  />
                </div>
                <div>
                  <h4 className="text-xl font-bold text-slate-900">
                    {selectedLoan.customer_name}
                  </h4>
                  <span className="text-xs font-bold text-green-600">
                    ACTIVE
                  </span>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-4 gap-x-6 text-sm">
                <div>
                  <p className="text-slate-500">Loan Amount</p>
                  <p className="font-semibold text-slate-900">
                    ₹{Number(selectedLoan.loan_amount).toLocaleString("en-IN")}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-slate-500">Tenure</p>
                  <p className="font-semibold text-slate-900">
                    {selectedLoan.loan_tenure}{" "}
                    {selectedLoan.interest_calculation_period}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Branch</p>
                  <p className="font-medium text-slate-700">
                    {selectedLoan.branch_name}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-slate-500">Loan ID</p>
                  <p className="font-mono text-slate-700">
                    {selectedLoan.loan_id}
                  </p>
                </div>
              </div>
            </div>
            <div className="bg-slate-50 px-6 py-4 flex justify-end">
              <button
                onClick={() => setSelectedLoan(null)}
                className="px-6 py-2 bg-slate-900 text-white rounded-xl hover:bg-slate-800"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default UpCommingClosure;

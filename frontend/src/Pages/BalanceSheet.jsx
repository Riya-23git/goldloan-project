import React, { useState, useContext, useRef } from "react";
import UserContext from "../Context/UserContext";
import Api from "../api/api";
import { useEffect } from "react";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

import { toast } from "../utils/toast";
import { log } from "../utils/logger";
function BalanceSheet() {
  const { user } = useContext(UserContext);

  const today = new Date().toISOString().split("T")[0];
  const [fromDate, setFromDate] = useState(today);
  const [toDate, setToDate] = useState(today);

  const [credits, setCredits] = useState({
    interest: 0,
    document: 0,
    fine: 0,
  });

  const [debits, setDebits] = useState({
    commission: 0,
    salary: 0,
    misc: 0,
    soldLoss: 0,
    blockedLoss: 0,
  });

  const formatDateDisplay = (date) => {
    if (!date) return "";
    return new Date(date)
      .toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      })
      .replace(/ /g, "-"); // 12-Jan-2026
  };

  const [incomeDetails, setIncomeDetails] = useState([]);
  const [expenseDetails, setExpenseDetails] = useState([]);
  const [showModalType, setShowModalType] = useState(null);
  // null | "interest" | "document"

  const fetchIncomeExpenseReport = async () => {
    try {
      if (!user?.tenant_id || !user?.branch_id) return;

      const res = await Api.get(
        `/dashboard/getIncomeExpenseFullReport/${user.tenant_id}/${user.branch_id}`,
        {
          params: {
            start_date: fromDate,
            end_date: toDate,
          },
        }
      );

      const data = res.data?.data;

      log.sensitive("Report API Response:", data);

      if (data?.summary) {
        setCredits({
          interest: Number(data.summary.income_breakdown?.interest || 0),
          document: Number(
            data.summary.income_breakdown?.document_charges || 0
          ),
          fine: Number(data.summary.income_breakdown?.fine || 0),
        });

        setDebits({
          salary: Number(data.summary.expense_breakdown?.salary || 0),
          // bonus: Number(data.summary.expense_breakdown?.bonus || 0),
          loanamount: Number(data.summary.expense_breakdown?.loanamount || 0),
          miscellaneous: Number(
            data.summary.expense_breakdown?.miscellaneous || 0
          ),
        });

        setIncomeDetails(data.income_details || []);
        setExpenseDetails(data.expense_details || []);
      }
    } catch (error) {
      console.error(error);
      toast.error?.("Failed to load Income / Expense Report");
    }
  };

  const handleDownloadPDF = () => {
    const doc = new jsPDF("p", "mm", "a4");

    const type = showModalType;

    const rows =
      type === "interest"
        ? interestDetails
        : type === "document"
        ? documentDetails
        : type === "fine"
        ? fineDetails
        : type === "salary"
        ? salaryDetails
        : type === "loanamount"
        ? loanAmountDetails
        : type === "miscellaneous"
        ? miscDetails
        : [];

    if (!rows.length) {
      toast.error?.("No data available to download");
      return;
    }

    const primaryBlue = [30, 58, 138];
    const secondarySlate = [100, 116, 139];

    const title =
      type === "interest"
        ? "Interest Income Details"
        : type === "document"
        ? "Document Charges Details"
        : type === "fine"
        ? "Fine / Overdue Details"
        : type === "salary"
        ? "Salary Expense Details"
        : type === "miscellaneous"
        ? "Miscellaneous Expense Details"
        : "Loan Disbursement Details";

    const fileName =
      type === "interest"
        ? "Interest_Details.pdf"
        : type === "document"
        ? "Document_Charges_Details.pdf"
        : type === "fine"
        ? "Fine_Details.pdf"
        : type === "salary"
        ? "Salary_Details.pdf"
        : type === "miscellaneous"
        ? "Miscellaneous_Details.pdf"
        : "LoanAmount_Details.pdf";

    doc.setFontSize(20);
    doc.setTextColor(...primaryBlue);
    doc.setFont("helvetica", "bold");
    doc.text(title, 14, 20);

    doc.setFontSize(10);
    doc.setTextColor(...secondarySlate);
    doc.text(
      `Statement Period: ${formatDateDisplay(fromDate)} to ${formatDateDisplay(
        toDate
      )}`,
      14,
      28
    );

    let tableColumn = [];
    let tableRows = [];

    if (type === "interest") {
      tableColumn = ["Receipt Date", "Loan ID", "Dues", "Receipt No", "Amount"];
      tableRows = rows.map((item) => [
        formatDateDisplay(item.receipt_date),
        item.business_loan_id,
        item.dues,
        item.receipt_number,
        Number(item.due_amount || 0).toLocaleString(),
      ]);
    } else if (type === "document") {
      tableColumn = ["Loan Date", "Loan ID", "Amount"];
      tableRows = rows.map((item) => [
        formatDateDisplay(item.loan_date),
        item.business_loan_id,
        Number(item.amount || 0).toLocaleString(),
      ]);
    } else if (type === "fine") {
      tableColumn = ["Receipt Date", "Loan ID", "Fine Amount"];
      tableRows = rows.map((item) => [
        formatDateDisplay(item.receipt_date),
        item.business_loan_id,
        Number(item.od_amount || 0).toLocaleString(),
      ]);
    } else if (type === "salary") {
      tableColumn = ["Voucher Date", "Amount"];
      tableRows = rows.map((item) => [
        formatDateDisplay(item.voucher_date),
        Number(item.amount || 0).toLocaleString(),
      ]);
    } else if (type === "miscellaneous") {
      tableColumn = ["Voucher Date", "Amount"];

      tableRows = rows.map((item) => [
        formatDateDisplay(item.voucher_date),
        Number(item.amount || 0).toLocaleString(),
      ]);
    } else if (type === "loanamount") {
      tableColumn = ["Loan ID", "Loan Date", "Amount"];
      tableRows = rows.map((item) => [
        item.business_loan_id,
        formatDateDisplay(item.loan_date),
        Number(item.amount || 0).toLocaleString(),
      ]);
    }

    autoTable(doc, {
      head: [tableColumn],
      body: tableRows,
      startY: 40,
      theme: "striped",
    });

    doc.save(fileName);
  };

  useEffect(() => {
    fetchIncomeExpenseReport();
  }, [user?.tenant_id, user?.branch_id, fromDate, toDate]);

  const creditSum = Object.values(credits).reduce(
    (a, b) => Number(a) + Number(b),
    0
  );
  const debitSum = Object.values(debits).reduce(
    (a, b) => Number(a) + Number(b),
    0
  );
  const netIncome = creditSum - debitSum;

  const fromRef = useRef(null);
  const toRef = useRef(null);

  const handleDownloadModalData = () => {
    const type = showModalType;

    const rows =
      type === "interest"
        ? interestDetails
        : type === "document"
        ? documentDetails
        : type === "fine"
        ? fineDetails
        : type === "salary"
        ? salaryDetails
        : type === "loanamount"
        ? loanAmountDetails
        : type === "miscellaneous"
        ? miscDetails
        : [];

    if (!rows.length) {
      toast.error?.("No data available to download");
      return;
    }

    let csvContent = "";

    if (type === "interest") {
      csvContent += "Receipt Date,Loan ID,Dues,Receipt No,Amount\n";
    } else if (type === "document") {
      csvContent += "Loan Date,Loan ID,Amount\n";
    } else if (type === "fine") {
      csvContent += "Receipt Date,Loan ID,Fine Amount\n";
    } else if (type === "miscellaneous") {
      csvContent += "Voucher Date,Amount\n";
    } else if (type === "salary") {
      csvContent += "Voucher Date,Amount\n";
    } else if (type === "loanamount") {
      csvContent += "Loan ID,Loan Date,Amount\n";
    }

    rows.forEach((item) => {
      if (type === "interest") {
        csvContent += `${formatDateDisplay(item.receipt_date)},${
          item.business_loan_id
        },${item.dues},${item.receipt_number},${item.due_amount}\n`;
      } else if (type === "document") {
        csvContent += `${formatDateDisplay(item.loan_date)},${
          item.business_loan_id
        },${item.amount}\n`;
      } else if (type === "miscellaneous") {
        csvContent += `${formatDateDisplay(item.voucher_date)},${
          item.amount
        }\n`;
      } else if (type === "fine") {
        csvContent += `${formatDateDisplay(item.receipt_date)},${
          item.business_loan_id
        },${item.od_amount}\n`;
      } else if (type === "salary") {
        csvContent += `${formatDateDisplay(item.voucher_date)},${
          item.amount
        }\n`;
      } else if (type === "loanamount") {
        csvContent += `${item.business_loan_id},${formatDateDisplay(
          item.loan_date
        )},${item.amount}\n`;
      }
    });

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");
    link.href = url;
    link.download =
      type === "interest"
        ? "Interest_Details.csv"
        : type === "document"
        ? "Document_Charges_Details.csv"
        : type === "fine"
        ? "Fine_Details.csv"
        : type === "miscellaneous"
        ? "Miscellaneous_Details.csv"
        : type === "salary"
        ? "Salary_Details.csv"
        : "LoanAmount_Details.csv";

    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const interestDetails = incomeDetails.filter(
    (item) => item.ledger_name === "INTEREST"
  );
  const documentDetails = incomeDetails.filter(
    (item) => item.ledger_name === "DOCUMENTCHARGES"
  );
  const fineDetails = incomeDetails.filter(
    (item) => item.ledger_name === "OVERDUE"
  );
  const salaryDetails = expenseDetails.filter(
    (item) => item.ledger_name === "SALARY"
  );

  const loanAmountDetails = expenseDetails.filter(
    (item) => item.ledger_name === "LOANAMOUNT"
  );

  const miscDetails = expenseDetails.filter(
    (item) => item.ledger_name === "MISC"
  );
  return (
    <div className="min-h-screen bg-[#f8fafc] p-2 md:p-10  text-slate-900">
      {/* Container */}
      <div
        id="report-section"
        className="max-w-5xl mx-auto bg-white border border-slate-200 shadow-hallmark rounded-2xl overflow-hidden print:shadow-none print:border-none"
      >
        {/* Header / Letterhead Style */}
        <div className="p-3 border-b border-slate-100 bg-slate-50/50 flex justify-between items-start">
          <div>
            <h1 className="text-3xl font-black text-slate-800 tracking-tight uppercase">
              Balance Sheet
            </h1>
            <p className="text-slate-500 font-medium mt-1">
              Statement Period:{" "}
              <span className="text-slate-800">
                {formatDateDisplay(fromDate)}
              </span>{" "}
              —{" "}
              <span className="text-slate-800">
                {formatDateDisplay(toDate)}
              </span>
            </p>
          </div>
          <div className="text-right hidden sm:block">
            <div className="text-xs font-bold text-slate-400 uppercase tracking-widest">
              Generated By
            </div>
            <div className="text-sm font-semibold text-slate-700">
              {user?.username || "Admin User"}
            </div>
          </div>
        </div>

        <div className="p-3 bg-white border-b border-slate-100 flex gap-4 print:hidden relative">
          <div className="flex-1 relative">
            <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">
              From
            </label>

            {/* Visible formatted input */}
            <input
              type="text"
              value={formatDateDisplay(fromDate)}
              onClick={() => fromRef.current?.showPicker()}
              className="w-full border border-slate-200 rounded-md p-2 text-sm cursor-pointer bg-white"
            />

            {/* Hidden real date input */}
            <input
              ref={fromRef}
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="absolute opacity-0 pointer-events-none"
            />
          </div>

          <div className="flex-1 relative">
            <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">
              To
            </label>

            <input
              type="text"
              value={formatDateDisplay(toDate)}
              readOnly
              onClick={() => toRef.current?.showPicker()}
              className="w-full border border-slate-200 rounded-md p-2 text-sm cursor-pointer bg-white"
            />

            <input
              ref={toRef}
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="absolute opacity-0 pointer-events-none"
            />
          </div>
        </div>

        {/* Ledger Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-slate-100">
          {/* Credits Section */}
          <div className="p-8">
            <h2 className="text-xs font-black text-emerald-600 uppercase tracking-[0.2em] mb-6 border-b border-emerald-100 pb-2">
              Incomes / Credits
            </h2>
            <div className="space-y-4">
              {Object.entries(credits).map(([key, value]) => (
                <div
                  key={key}
                  className="flex justify-between items-center group"
                >
                  <span
                    onClick={() =>
                      (key === "interest" ||
                        key === "document" ||
                        key === "fine") &&
                      setShowModalType(key)
                    }
                    className={`text-sm font-semibold capitalize ${
                      key === "interest" || key === "document" || key === "fine"
                        ? "text-ink-800 cursor-pointer hover:underline"
                        : "text-slate-600"
                    }`}
                  >
                    {key.replace(/([A-Z])/g, " $1")}
                  </span>
                  <input
                    type="number"
                    value={value}
                    readOnly
                    onChange={(e) =>
                      setCredits({ ...credits, [key]: e.target.value })
                    }
                    className="w-24 text-right font-mono text-sm border-b border-transparent group-hover:border-slate-200 focus:border-emerald-500 focus:outline-none transition"
                  />
                </div>
              ))}
            </div>
            <div className="mt-8 pt-4 border-t border-slate-100 flex justify-between font-bold">
              <span className="text-slate-400 text-xs uppercase">
                Total Credits
              </span>
              <span className="text-emerald-600">
                ₹{Number(creditSum).toLocaleString()}
              </span>
            </div>
          </div>

          {/* Debits Section */}
          <div className="p-8">
            <h2 className="text-xs font-black text-rose-600 uppercase tracking-[0.2em] mb-6 border-b border-rose-100 pb-2">
              Expenses / Debits
            </h2>
            <div className="space-y-4">
              {Object.entries(debits).map(([key, value]) => (
                <div
                  key={key}
                  className="flex justify-between items-center group"
                >
                  <span
                    onClick={() =>
                      (key === "salary" ||
                        key === "loanamount" ||
                        key === "miscellaneous") &&
                      setShowModalType(key)
                    }
                    className={`text-sm font-semibold capitalize ${
                      key === "salary" ||
                      key === "loanamount" ||
                      key === "miscellaneous"
                        ? "text-ink-800 cursor-pointer hover:underline"
                        : "text-slate-600"
                    }`}
                  >
                    {key.replace(/([A-Z])/g, " $1")}
                  </span>
                  <input
                    type="number"
                    value={value}
                    onChange={(e) =>
                      setDebits({ ...debits, [key]: e.target.value })
                    }
                    className="w-24 text-right font-mono text-sm border-b border-transparent group-hover:border-slate-200 focus:border-rose-500 focus:outline-none transition"
                  />
                </div>
              ))}
            </div>
            <div className="mt-8 pt-4 border-t border-slate-100 flex justify-between font-bold">
              <span className="text-slate-400 text-xs uppercase">
                Total Debits
              </span>
              <span className="text-rose-600">
                ₹{Number(debitSum).toLocaleString()}
              </span>
            </div>
          </div>
        </div>

        {/* Summary Footer */}
        <div
          className={`p-8 border-t ${
            netIncome >= 0 ? "bg-emerald-50/50" : "bg-rose-50/50"
          }`}
        >
          <div className="flex flex-col items-center">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">
              Net Position
            </span>
            <div
              className={`text-4xl font-black ${
                netIncome >= 0 ? "text-emerald-700" : "text-rose-700"
              }`}
            >
              {netIncome < 0 ? "-" : "+"} ₹
              {Math.abs(netIncome).toLocaleString()}
            </div>
          </div>
        </div>
      </div>

      {showModalType && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-md flex items-center justify-center z-50 p-6">
          {/* Modal Container: Set to 90% height and max-width for professional feel */}
          <div className="bg-white w-full max-w-5xl h-[90vh] rounded-2xl shadow-2xl flex flex-col overflow-hidden border border-slate-200">
            {/* 1. STICKY HEADER - Always visible */}
            <div className="flex items-center justify-between px-8 py-3 bg-white border-b border-slate-100">
              <div>
                <h2 className="text-2xl font-bold text-slate-800 tracking-tight">
                  {showModalType === "interest"
                    ? "Interest Income Details"
                    : showModalType === "document"
                    ? "Document Charges Details"
                    : "Fine / Overdue Details"}
                </h2>
                <p className="text-sm text-slate-500 font-medium">
                  Financial Records •{" "}
                  {showModalType === "interest"
                    ? interestDetails.length
                    : showModalType === "document"
                    ? documentDetails.length
                    : fineDetails.length}{" "}
                  Entries
                </p>
              </div>

              <div className="flex items-center gap-4">
                {/* Action Group */}
                <div className="flex items-center bg-slate-50 border border-slate-200 rounded-2xl p-1 shadow-hallmark">
                  <button
                    onClick={handleDownloadModalData}
                    className="flex items-center gap-2 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-white hover:text-green-600 rounded-lg transition-all"
                  >
                    Excel
                  </button>
                  <div className="w-px h-6 bg-slate-200 mx-1" />
                  <button
                    onClick={handleDownloadPDF}
                    className="flex items-center gap-2 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-white hover:text-red-600 rounded-lg transition-all"
                  >
                    PDF
                  </button>
                </div>

                <button
                  onClick={() => setShowModalType(null)}
                  className="w-10 h-10 flex items-center justify-center rounded-full bg-slate-100 text-slate-500 hover:bg-red-50 hover:text-red-500 transition-all"
                >
                  <span className="text-xl">✕</span>
                </button>
              </div>
            </div>

            {/* 2. SCROLLABLE BODY - This area takes all remaining space */}
            <div className="flex-1 overflow-y-auto overflow-x-hidden custom-scrollbar bg-slate-50/30">
              <table className="w-full border-separate border-spacing-0">
                <thead className="sticky top-0 z-20 shadow-hallmark">
                  <tr className="bg-[#641b2b]">
                    {showModalType === "interest" ? (
                      <>
                        <th className="px-8 py-2 text-left text-xs font-bold text-slate-200 uppercase">
                          Receipt Date
                        </th>
                        <th className="px-8 py-2 text-left text-xs font-bold text-slate-200 uppercase">
                          Loan ID
                        </th>
                        <th className="px-8 py-2 text-left text-xs font-bold text-slate-200 uppercase">
                          Dues
                        </th>
                        <th className="px-8 py-2 text-left text-xs font-bold text-slate-200 uppercase">
                          Receipt No
                        </th>
                        <th className="px-8 py-2 text-right text-xs font-bold text-slate-200 uppercase">
                          Amount
                        </th>
                      </>
                    ) : showModalType === "document" ? (
                      <>
                        <th className="px-8 py-2 text-left text-xs font-bold text-slate-200 uppercase">
                          Loan Date
                        </th>
                        <th className="px-8 py-2 text-left text-xs font-bold text-slate-200 uppercase">
                          Loan ID
                        </th>
                        <th className="px-8 py-2 text-right text-xs font-bold text-slate-200 uppercase">
                          Document Charges
                        </th>
                      </>
                    ) : showModalType === "fine" ? (
                      <>
                        <th className="px-8 py-2 text-left text-xs font-bold text-slate-200 uppercase">
                          Receipt Date
                        </th>
                        <th className="px-8 py-2 text-left text-xs font-bold text-slate-200 uppercase">
                          Loan ID
                        </th>
                        <th className="px-8 py-2 text-right text-xs font-bold text-slate-200 uppercase">
                          Fine Amount
                        </th>
                      </>
                    ) : showModalType === "salary" ? (
                      <>
                        <th className="px-8 py-2 text-left text-xs font-bold text-slate-200 uppercase">
                          Voucher Date
                        </th>
                        <th className="px-8 py-2 text-right text-xs font-bold text-slate-200 uppercase">
                          Amount
                        </th>
                      </>
                    ) : showModalType === "loanamount" ? (
                      <>
                        <th className="px-8 py-2 text-left text-xs font-bold text-slate-200 uppercase">
                          Loan ID
                        </th>
                        <th className="px-8 py-2 text-left text-xs font-bold text-slate-200 uppercase">
                          Loan Date
                        </th>
                        <th className="px-8 py-2 text-right text-xs font-bold text-slate-200 uppercase">
                          Amount
                        </th>
                      </>
                    ) : showModalType === "miscellaneous" ? (
                      <>
                        <th className="px-8 py-2 text-left text-xs font-bold text-slate-200 uppercase">
                          Voucher Date
                        </th>
                        <th className="px-8 py-2 text-right text-xs font-bold text-slate-200 uppercase">
                          Amount
                        </th>
                      </>
                    ) : null}
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100">
                  {(showModalType === "interest"
                    ? interestDetails
                    : showModalType === "document"
                    ? documentDetails
                    : showModalType === "fine"
                    ? fineDetails
                    : showModalType === "salary"
                    ? salaryDetails
                    : showModalType === "loanamount"
                    ? loanAmountDetails
                    : showModalType === "miscellaneous"
                    ? miscDetails
                    : []
                  ).map((item, index) => (
                    <tr
                      key={index}
                      className="group bg-white hover:bg-ink-50/50 transition-colors"
                    >
                      {/* ================= INTEREST ================= */}
                      {showModalType === "interest" ? (
                        <>
                          <td className="px-8 py-2 text-sm text-slate-600">
                            {item.receipt_date
                              ? formatDateDisplay(item.receipt_date)
                              : "-"}
                          </td>

                          <td className="px-8 py-2 text-sm font-semibold text-slate-900">
                            {item.business_loan_id || "-"}
                          </td>

                          <td className="px-8 py-2 text-sm font-semibold text-slate-900">
                            {item.dues || "-"}
                          </td>

                          <td className="px-8 py-2 text-sm font-mono text-slate-500">
                            {item.receipt_number || "-"}
                          </td>

                          <td className="px-8 py-2 text-sm text-right font-bold text-slate-900">
                            ₹ {Number(item.due_amount || 0).toLocaleString()}
                          </td>
                        </>
                      ) : showModalType === "document" ? (
                        /* ================= DOCUMENT ================= */
                        <>
                          <td className="px-8 py-2 text-sm text-slate-600">
                            {item.loan_date
                              ? formatDateDisplay(item.loan_date)
                              : "-"}
                          </td>

                          <td className="px-8 py-2 text-sm font-semibold text-slate-900">
                            {item.business_loan_id || "-"}
                          </td>

                          <td className="px-8 py-2 text-sm text-right font-bold text-slate-900">
                            ₹ {Number(item.amount || 0).toLocaleString()}
                          </td>
                        </>
                      ) : showModalType === "fine" ? (
                        /* ================= FINE ================= */
                        <>
                          <td className="px-8 py-2 text-sm text-slate-600">
                            {item.receipt_date
                              ? formatDateDisplay(item.receipt_date)
                              : "-"}
                          </td>

                          <td className="px-8 py-2 text-sm font-semibold text-slate-900">
                            {item.business_loan_id || "-"}
                          </td>

                          <td className="px-8 py-2 text-sm text-right font-bold text-slate-900">
                            ₹ {Number(item.od_amount || 0).toLocaleString()}
                          </td>
                        </>
                      ) : showModalType === "salary" ? (
                        /* ================= SALARY (EXPENSE) ================= */
                        <>
                          <td className="px-8 py-2 text-sm text-slate-600">
                            {item.voucher_date
                              ? formatDateDisplay(item.voucher_date)
                              : "-"}
                          </td>

                          <td className="px-8 py-2 text-sm text-right font-bold text-slate-900">
                            ₹ {Number(item.amount || 0).toLocaleString()}
                          </td>
                        </>
                      ) : showModalType === "loanamount" ? (
                        /* ================= LOAN DISBURSEMENT (EXPENSE) ================= */
                        <>
                          <td className="px-8 py-2 text-sm font-semibold text-slate-900">
                            {item.business_loan_id || "-"}
                          </td>

                          <td className="px-8 py-2 text-sm text-slate-600">
                            {item.loan_date
                              ? formatDateDisplay(item.loan_date)
                              : "-"}
                          </td>

                          <td className="px-8 py-2 text-sm text-right font-bold text-slate-900">
                            ₹ {Number(item.amount || 0).toLocaleString()}
                          </td>
                        </>
                      ) : showModalType === "miscellaneous" ? (
                        <>
                          <td className="px-8 py-2 text-sm text-slate-600">
                            {item.voucher_date
                              ? formatDateDisplay(item.voucher_date)
                              : "-"}
                          </td>

                          <td className="px-8 py-2 text-sm text-right font-bold text-slate-900">
                            ₹ {Number(item.amount || 0).toLocaleString()}
                          </td>
                        </>
                      ) : null}
                    </tr>
                  ))}
                </tbody>
              </table>

              {/* Placeholder for empty state */}
              {(showModalType === "interest"
                ? interestDetails
                : showModalType === "document"
                ? documentDetails
                : showModalType === "fine"
                ? fineDetails
                : showModalType === "salary"
                ? salaryDetails
                : showModalType === "loanamount"
                ? loanAmountDetails
                : showModalType === "miscellaneous"
                ? miscDetails
                : []
              ).length === 0 && (
                <div className="flex flex-col items-center justify-center h-64 text-slate-400">
                  <p className="text-lg font-medium">
                    No data available to display
                  </p>
                </div>
              )}
            </div>

            {/* 3. STICKY FOOTER - Summary or Actions */}
            <div className="px-8 py-2 bg-white border-t border-slate-100 flex justify-between items-center">
              <span className="text-xs font-medium text-slate-400 uppercase tracking-tight">
                System Generated Report • Confidential
              </span>

              <div className="text-sm font-bold text-slate-700">
                Total: ₹
                {(showModalType === "interest"
                  ? interestDetails
                  : showModalType === "document"
                  ? documentDetails
                  : showModalType === "fine"
                  ? fineDetails
                  : showModalType === "salary"
                  ? salaryDetails
                  : showModalType === "loanamount"
                  ? loanAmountDetails
                  : showModalType === "miscellaneous"
                  ? miscDetails
                  : []
                )
                  .reduce((acc, curr) => {
                    if (showModalType === "interest")
                      return acc + Number(curr.due_amount || 0);

                    if (showModalType === "miscellaneous")
                      return acc + Number(curr.amount || 0);

                    if (showModalType === "document")
                      return acc + Number(curr.amount || 0);

                    if (showModalType === "fine")
                      return acc + Number(curr.od_amount || 0);

                    if (showModalType === "salary")
                      return acc + Number(curr.amount || 0);

                    if (showModalType === "loanamount")
                      return acc + Number(curr.amount || 0);

                    return acc;
                  }, 0)
                  .toLocaleString()}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* CSS for Print Formatting */}
      <style>{`
        @media print {
          body { background: white; padding: 0; }
          .print\\:hidden { display: none !important; }
          .print\\:shadow-none { box-shadow: none !important; }
          .print\\:border-none { border: none !important; }
          #report-section { width: 100%; border: none !important; }
        }
      `}</style>
    </div>
  );
}

export default BalanceSheet;

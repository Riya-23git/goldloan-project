import React, { useState, useEffect, useContext, useCallback } from "react";
import ReactApexChart from "react-apexcharts";
import { X, Search, Phone, Calendar, User, BarChart3 } from "lucide-react";
import UserContext from "../../Context/UserContext";
import Api from "../../api/api";
import * as XLSX from "xlsx";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

const OverViewMatrix = ({ selectedBranchId, startDate, endDate }) => {
  const { user } = useContext(UserContext);
  const [overview, setOverview] = useState({
    total: 0,
    active: 0,
    pending: 0,
    completed: 0,
    overdue: 0,
  });
  const [allLoans, setAllLoans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalTitle, setModalTitle] = useState("");
  const [filteredLoans, setFilteredLoans] = useState([]);
  const [searchQuery, setSearchQuery] = useState("");

  const tenantId = user?.tenant_id;
  const branchId = selectedBranchId || user?.branch_id;

  const formatDate = (date) => {
    return new Date(date).toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  };

  const fetchOverviewData = useCallback(async () => {
    if (!tenantId || !branchId || !startDate || !endDate) return;
    setLoading(true);
    try {
      const res = await Api.get(
        `/dashboard/overViewMetricsByBranchId/${tenantId}/${branchId}`,
        {
          headers: {
            "x-client-id": sessionStorage.getItem("client_id"),
          },
          params: {
            start_date: startDate.toISOString().split("T")[0],
            end_date: endDate.toISOString().split("T")[0],
          },
        },
      );
      const data = res.data?.data || {};
      const loans = data.loans || [];

      const overdueCount = loans.filter(
        (l) =>
          l.loan_status?.toUpperCase() === "O" ||
          l.loan_status?.toUpperCase() === "OD" ||
          l.loan_status?.toUpperCase() === "D" ||
          l.loan_status?.toUpperCase() === "OVERDUE",
      ).length;

      setOverview({
        total: loans.length,
        active: loans.filter((l) => l.loan_status?.toUpperCase() === "A")
          .length,
        pending: loans.filter((l) => l.loan_status?.toUpperCase() === "P")
          .length,
        completed: loans.filter((l) => l.loan_status?.toUpperCase() === "C")
          .length,
        overdue: overdueCount,
      });

      setAllLoans(loans);

      setAllLoans(data.loans || []);
    } catch (err) {
      console.error("Fetch Error:", err);
    } finally {
      setLoading(false);
    }
  }, [tenantId, branchId, startDate, endDate]);

  useEffect(() => {
    fetchOverviewData();
  }, [fetchOverviewData]);

  // Check if there is actually data to show in the chart
  const hasData = overview.total > 0;

  const openLoanModal = (type) => {
    let filtered = [];
    let title = "";
    switch (type) {
      case "ACTIVE":
        filtered = allLoans.filter((l) => l.loan_status?.toUpperCase() === "A");
        title = "Active Loans";
        break;
      case "PENDING":
        filtered = allLoans.filter((l) => l.loan_status?.toUpperCase() === "P");
        title = "Pending Approvals";
        break;
      case "COMPLETED":
        filtered = allLoans.filter((l) => l.loan_status?.toUpperCase() === "C");
        title = "Completed Loans";
        break;
      case "OVERDUE":
        filtered = allLoans.filter(
          (l) =>
            l.loan_status?.toUpperCase() === "O" ||
            l.loan_status?.toUpperCase() === "OD" ||
            l.loan_status?.toUpperCase() === "D" ||
            l.loan_status?.toUpperCase() === "OVERDUE",
        );
        title = "Overdue Loans";
        break;

      default:
        filtered = allLoans;
        title = "All Records";
    }
    setFilteredLoans(filtered);
    setModalTitle(title);
    setSearchQuery("");
    setModalOpen(true);
  };

  const getStatusBadge = (status) => {
    const styles = {
      A: "bg-emerald-100 text-emerald-700 border-emerald-200",
      P: "bg-amber-100 text-amber-700 border-amber-200",
      C: "bg-sky-100 text-sky-700 border-sky-200",
      O: "bg-rose-100 text-rose-700 border-rose-200",
    };
    const labels = { A: "Active", P: "Pending", C: "Closed", O: "Overdue" };
    return (
      <span
        className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
          styles[status] || ""
        }`}
      >
        {labels[status] || status}
      </span>
    );
  };

  const displayedLoans = filteredLoans.filter(
    (loan) =>
      loan.customer_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      loan.phone_number.includes(searchQuery),
  );

  const seriesData = [
    overview.active,
    overview.pending,
    overview.completed,
    overview.overdue,
  ];
  const chartOptions = {
    chart: {
      type: "donut",
      events: {
        dataPointSelection: (event, chartContext, config) => {
          const types = ["ACTIVE", "PENDING", "COMPLETED", "OVERDUE"];
          openLoanModal(types[config.dataPointIndex]);
        },
      },
    },
    labels: ["Active", "Pending", "Completed", "Overdue"],
    colors: ["#10b981", "#f59e0b", "#0ea5e9", "#f43f5e"],
    plotOptions: {
      pie: {
        donut: {
          size: "75%",
          labels: {
            show: true,
            total: {
              show: true,
              label: "Total",
              formatter: () => overview.total,
            },
          },
        },
      },
    },
    legend: { show: false },
    dataLabels: { enabled: false },
    tooltip: { enabled: true },
  };

  const downloadExcel = () => {
    if (!filteredLoans.length) return toast.error("No data to download");

    // Transform Data
    const excelData = filteredLoans.map((loan) => ({
      Company: "Sri Velavan Finance",
      "Loan ID": loan.loan_id,
      "Customer Name": loan.customer_name,
      "Phone Number": loan.phone_number,
      Status:
        loan.loan_status === "A"
          ? "Active"
          : loan.loan_status === "P"
            ? "Pending"
            : loan.loan_status === "C"
              ? "Completed"
              : "Overdue",
      "Loan Creation Date": formatDate(loan.created_at),
    }));

    const worksheet = XLSX.utils.json_to_sheet(excelData);
    const workbook = XLSX.utils.book_new();

    // Set Column Widths (Optional but makes it look much better)
    const wscols = [
      { wch: 20 }, // Company
      { wch: 12 }, // Loan ID
      { wch: 25 }, // Customer Name
      { wch: 15 }, // Phone
      { wch: 12 }, // Status
      { wch: 18 }, // Date
    ];
    worksheet["!cols"] = wscols;

    XLSX.utils.book_append_sheet(workbook, worksheet, "Loan Report");

    const fileName = `Sri_Velavan_${modalTitle}_${formatDate(startDate)}.xlsx`;
    XLSX.writeFile(workbook, fileName);
  };

  const downloadPDF = () => {
    if (!filteredLoans.length) return toast.error("No data to download");

    const doc = new jsPDF();
    const companyName = "SRI VELAVAN FINANCE";
    const reportTitle = `${modalTitle} Report`;
    const dateRange = `Period: ${formatDate(startDate)} to ${formatDate(
      endDate,
    )}`;

    // --- Header Section ---
    doc.setFont("helvetica", "bold");
    doc.setFontSize(20);
    doc.setTextColor(40, 44, 52); // Dark Grey
    doc.text(companyName, 14, 20);

    doc.setFontSize(12);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(100);
    doc.text(reportTitle, 14, 28);
    doc.text(dateRange, 14, 35);

    // Right-aligned Generation Date
    doc.setFontSize(9);
    doc.text(`Generated on: ${formatDate(new Date())}`, 196, 35, {
      align: "right",
    });

    // --- Table Configuration ---
    const tableColumn = [
      "Loan ID",
      "Customer Name",
      "Phone",
      "Status",
      "Created Date",
    ];
    const tableRows = filteredLoans.map((loan) => [
      loan.loan_id,
      loan.customer_name,
      loan.phone_number,
      loan.loan_status === "A"
        ? "Active"
        : loan.loan_status === "P"
          ? "Pending"
          : loan.loan_status === "C"
            ? "Completed"
            : "Overdue",
      formatDate(loan.created_at),
    ]);

    autoTable(doc, {
      head: [tableColumn],
      body: tableRows,
      startY: 45,
      theme: "striped",
      headStyles: {
        fillColor: [41, 128, 185], // Professional Blue
        textColor: 255,
        fontSize: 10,
        fontStyle: "bold",
      },
      alternateRowStyles: { fillColor: [245, 245, 245] },
      styles: { fontSize: 9, cellPadding: 3 },
      margin: { top: 45 },
    });

    const fileName = `Sri_Velavan_${modalTitle}_${formatDate(startDate)}.pdf`;
    doc.save(fileName);
  };

  return (
    <div className="w-full flex flex-col h-full p-2">
      <div className="flex justify-center mb-4 min-h-[220px] items-center">
        {loading ? (
          <div className="w-32 h-32 rounded-full border-4 border-slate-100 border-t-indigo-500 animate-spin" />
        ) : hasData ? (
          <ReactApexChart
            options={chartOptions}
            series={seriesData}
            type="donut"
            width={220}
          />
        ) : (
          /* Empty State View */
          <div className="flex flex-col items-center justify-center text-center p-4">
            {/* You can replace this img src with any professional GIF like 'https://cdn.dribbble.com/users/...' */}
            <div className="w-32 h-32 bg-slate-50 rounded-full flex items-center justify-center mb-2 border border-dashed border-slate-200">
              <BarChart3 className="w-12 h-12 text-slate-300 animate-pulse" />
            </div>
            <p className="text-slate-400 text-xs font-semibold uppercase tracking-wide">
              No Data Available
            </p>
            <p className="text-slate-300 text-[10px]">
              Adjust filters to see results
            </p>
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <MetricCard
          label="Active"
          value={overview.active}
          color="bg-emerald-500"
          onClick={() => openLoanModal("ACTIVE")}
        />
        <MetricCard
          label="Pending"
          value={overview.pending}
          color="bg-amber-500"
          onClick={() => openLoanModal("PENDING")}
        />
        <MetricCard
          label="Completed"
          value={overview.completed}
          color="bg-sky-500"
          onClick={() => openLoanModal("COMPLETED")}
        />
        <MetricCard
          label="Overdue"
          value={overview.overdue}
          color="bg-rose-500"
          onClick={() => openLoanModal("OVERDUE")}
        />
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white w-full max-w-2xl rounded-2xl shadow-2xl flex flex-col max-h-[85vh] animate-in fade-in zoom-in duration-200">
            {/* Modal Header */}
            <div className="flex items-center justify-between p-3 border-b bg-slate-50/50 rounded-t-2xl">
              <div>
                <h3 className="text-xl font-extrabold text-slate-800 tracking-tight">
                  {modalTitle}
                </h3>
                <p className="text-sm text-slate-500">
                  {displayedLoans.length} records found
                </p>
              </div>
              <button
                onClick={() => setModalOpen(false)}
                className="p-2 hover:bg-white rounded-full shadow-sm transition-all text-slate-400 hover:text-rose-500 border border-transparent hover:border-rose-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Search Bar */}
            <div className="p-4 border-b bg-white">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search by name or phone..."
                  className="w-full pl-10 pr-4 py-2 bg-slate-100 border-none rounded-xl text-sm focus:ring-2 focus:ring-indigo-500 transition-all"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3 custom-scrollbar">
              {displayedLoans.length === 0 ? (
                <div className="py-12 text-center">
                  <div className="bg-slate-50 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-3">
                    <User className="w-8 h-8 text-slate-300" />
                  </div>
                  <p className="text-slate-400 font-medium">
                    No matching loan records
                  </p>
                </div>
              ) : (
                displayedLoans.map((loan) => (
                  <div
                    key={loan.loan_id}
                    className="group flex items-center gap-4 p-4 border border-slate-100 rounded-2xl hover:border-indigo-200 hover:bg-indigo-50/30 transition-all duration-200"
                  >
                    <div className="relative">
                      <img
                        src={`${import.meta.env.VITE_PHOTO_URL}/${
                          loan.customer_photo
                        }`}
                        alt={loan.customer_name}
                        className="w-14 h-14 rounded-2xl object-cover border-2 border-white shadow-md group-hover:scale-105 transition-transform"
                      />
                      <div className="absolute -bottom-1 -right-1 w-4 h-4 bg-white rounded-full flex items-center justify-center shadow-sm">
                        <div
                          className={`w-2 h-2 rounded-full ${
                            loan.loan_status === "A"
                              ? "bg-emerald-500"
                              : "bg-slate-300"
                          }`}
                        />
                      </div>
                    </div>

                    <div className="flex-1 min-w-0">
                      <h4 className="font-bold text-slate-800 truncate group-hover:text-indigo-700 transition-colors">
                        {loan.customer_name}
                      </h4>
                      <div className="flex flex-wrap gap-x-4 gap-y-1 mt-1">
                        <div className="flex items-center gap-1.5 text-xs text-slate-500">
                          <Phone className="w-3.5 h-3.5 text-indigo-400" />
                          {loan.phone_number}
                        </div>
                        <div className="flex items-center gap-1.5 text-xs text-slate-500">
                          <Calendar className="w-3.5 h-3.5 text-indigo-400" />
                          {new Date(loan.created_at).toLocaleDateString(
                            undefined,
                            { day: "numeric", month: "short", year: "numeric" },
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="text-right">
                      {getStatusBadge(loan.loan_status)}
                      <p className="text-[10px] text-slate-400 mt-1 font-mono uppercase tracking-wider">
                        ID: #{loan.loan_id}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Footer */}
            <div className="p-4 border-t bg-slate-50/50 flex justify-between rounded-b-2xl">
              <div className="flex gap-3">
                <button
                  onClick={downloadExcel}
                  className="px-5 py-2 rounded-xl bg-emerald-600 text-white text-sm font-bold hover:bg-emerald-700 transition-all"
                >
                  Download Excel
                </button>

                <button
                  onClick={downloadPDF}
                  className="px-5 py-2 rounded-xl bg-rose-600 text-white text-sm font-bold hover:bg-rose-700 transition-all"
                >
                  Download PDF
                </button>
              </div>

              <button
                onClick={() => setModalOpen(false)}
                className="px-6 py-2 rounded-xl bg-white border border-slate-200 text-slate-600 text-sm font-bold shadow-sm hover:bg-slate-50 transition-all"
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

const MetricCard = ({ label, value, color, onClick }) => (
  <button
    onClick={onClick}
    className="flex items-center gap-3 rounded-2xl bg-white border border-slate-100 shadow-sm hover:shadow-md hover:border-indigo-100 transition-all text-left group p-2 -mb-2"
  >
    <div className={`w-1.5 h-4 rounded-full ${color}`} />

    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider group-hover:text-indigo-500">
      {label}
    </span>

    <span className="text-lg font-black text-slate-800 ml-auto">{value}</span>
  </button>
);

export default OverViewMatrix;

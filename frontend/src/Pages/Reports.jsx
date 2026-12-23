import { useEffect, useState, useContext } from "react";
import { Routes, Route } from "react-router-dom";
import MenuBar from "../Components/MenuBar";
import "../Styles/UserDetails.css";
import "../Styles/loan-register.css";
import "../Styles/reports.css";
import UserContext from "../Context/UserContext";
import Header from "../Components/Header";
import {
  DatePicker,
  Button,
  ButtonGroup,
  Input,
  InputGroup,
  Loader,
} from "rsuite";
import Api from "../api/api";
import * as XLSX from "xlsx";
import { saveAs } from "file-saver";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

// Lucide Icons
import {
  Search,
  Download,
  FileDown,
  Filter,
  Calendar,
  RefreshCw,
  FileSpreadsheet,
} from "lucide-react";


function Reports() {
  const [menuVisible, setMenuVisible] = useState(true);
  // Menu stays visible on every screen width, like the Dashboard and Loans pages.
  // Only the Header menu button hides it (it used to auto-hide below 1300px).
  const toggleMenu = () => setMenuVisible((prev) => !prev);
  const handleClickOutside = () => {};

  // Same shell as the Loans page (GoldLoanDetails): LoanDetailsPage +
  // Loan-Content reg-shell, so the background, font and spacing match.
  return (
    <div
      onClick={handleClickOutside}
      className="LoanDetailsPage"
      style={{ position: "relative", display: "flex", minHeight: "100vh" }}
    >
      <MenuBar isVisible={menuVisible} />

      <div className="Loan-Content reg-shell">
        <Header onMenuToggle={toggleMenu} pageName="Reports" />

        <div className="reg">
          <Routes>
            <Route index element={<UpcomingEMI />} />
            <Route path="upcoming-emi" element={<UpcomingEMI />} />
            <Route path="overdue-emi" element={<OverdueEMI />} />
            <Route path="upcoming-closure" element={<UpcomingClosure />} />
            <Route path="loan-status" element={<LoanStatus />} />
            <Route path="income" element={<IncomeReport />} />
            <Route path="expense" element={<ExpenseReport />} />
          </Routes>
        </div>
      </div>
    </div>
  );
}

export default Reports;

// Report Wrapper Components
function UpcomingEMI() {
  return <ReportPage title="Upcoming EMI Report" apiType="upcoming" />;
}

function OverdueEMI() {
  return <ReportPage title="Overdue Report" apiType="overdue" />;
}

function UpcomingClosure() {
  return <ReportPage title="Upcoming Closure Report" apiType="closure" />;
}

function LoanStatus() {
  return <ReportPage title="Loan Status Report" apiType="status" />;
}

function IncomeReport() {
  return <ReportPage title="Income Report" apiType="income" />;
}

function ExpenseReport() {
  return <ReportPage title="Expense Report" apiType="expense" />;
}

const statusMap = {
  A: "Approved",
  P: "Pending",
  C: "Completed",
  R: "Rejected",
  RN: "Renewed",
};

function ReportPage({ title, apiType }) {
  const { user } = useContext(UserContext);

  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const [startDate, setStartDate] = useState(new Date());
  const [endDate, setEndDate] = useState(new Date());

  const selectedBranchId = user?.branch_id;

  const formatDisplayDate = (dateValue) => {
    if (!dateValue) return "";
    const date = new Date(dateValue);
    return date.toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  };

  const downloadExcel = () => {
    const worksheet = XLSX.utils.json_to_sheet(data);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Report");

    const excelBuffer = XLSX.write(workbook, {
      bookType: "xlsx",
      type: "array",
    });

    const fileData = new Blob([excelBuffer], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });

    saveAs(fileData, `${title}.xlsx`);
  };

  const downloadPDF = () => {
    const doc = new jsPDF();

    const formattedStart = formatDisplayDate(startDate);
    const formattedEnd = formatDisplayDate(endDate);

    doc.setFillColor(15, 23, 42);
    doc.rect(0, 0, 210, 40, "F");

    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(20);
    doc.text("SRI VELAVAN FINANCE", 105, 18, { align: "center" });

    doc.setFontSize(9);
    doc.setFont("helvetica", "normal");
    doc.text("1061, Krishnamaraja Nadar Uravinmurai Mahamai Pandu,", 105, 26, {
      align: "center",
    });
    doc.text(
      "Cotton Market, Rajapalayam – 626117 | Phone: +91 7871057654",
      105,
      32,
      { align: "center" },
    );

    doc.setTextColor(0, 0, 0);
    doc.setFontSize(14);
    doc.setFont("helvetica", "bold");
    doc.text(title, 14, 50);

    doc.setFontSize(10);
    doc.setFont("helvetica", "normal");
    doc.text(`Date Range: ${formattedStart} to ${formattedEnd}`, 14, 56);

    let tableColumn = ["Loan ID", "Customer Name"];

    if (apiType === "status") {
      tableColumn.push("Phone", "Loan Status", "Loan Date");
    } else if (apiType === "income") {
      tableColumn = [
        "Receipt Date",
        "Due Amount",
        "Other Amount",
        "Total Income",
      ];
    } else if (apiType === "expense") {
      tableColumn = ["Date", "Total Expense Amount"];
    } else if (apiType === "closure") {
      tableColumn.push(
        "Branch",
        "Loan Amount",
        "Loan Date",
        "Expected Closure",
      );
    } else {
      tableColumn.push("Branch", "Monthly Due", "Next Due Date");
    }

    if (apiType === "overdue") {
      tableColumn.push("Days Overdue");
    }

    const tableRows = data.map((item) => {
      let row = [item.business_loan_id, item.customer_name];

      if (apiType === "status") {
        const statusText =
          item.loan_status?.toUpperCase() === "A"
            ? "Approved"
            : item.loan_status?.toUpperCase() === "P"
              ? "Pending"
              : item.loan_status?.toUpperCase() === "RN"
                ? "Renewed"
                : item.loan_status?.toUpperCase() === "R"
                  ? "Rejected"
                  : item.loan_status?.toUpperCase() === "C"
                    ? "Completed"
                    : item.loan_status?.toUpperCase();

        row.push(
          item.phone_number,
          statusText,
          formatDisplayDate(item.loan_date),
        );
      } else if (apiType === "income") {
        row = [
          formatDisplayDate(item.receipt_date),
          `Rs. ${Number(item.total_due_amount).toLocaleString("en-IN")}`,
          `Rs. ${Number(item.total_other_amount).toLocaleString("en-IN")}`,
          `Rs. ${Number(item.total_income).toLocaleString("en-IN")}`,
        ];
      } else if (apiType === "expense") {
        row = [
          formatDisplayDate(item.loan_date),
          `Rs. ${Number(item.total_loan_amount).toLocaleString("en-IN")}`,
        ];
      } else if (apiType === "closure") {
        row.push(
          item.branch_name,
          `Rs. ${Number(item.loan_amount).toLocaleString("en-IN")}`,
          formatDisplayDate(item.loan_date),
          formatDisplayDate(item.expected_closure_date),
        );
      } else {
        row.push(
          item.branch_name,
          `Rs. ${item.monthly_due}`,
          formatDisplayDate(item.next_due_date),
        );
      }

      if (apiType === "overdue") {
        row.push(`${item.days_overdue} Days`);
      }

      return row;
    });

    autoTable(doc, {
      head: [tableColumn],
      body: tableRows,
      startY: 65,
      styles: { fontSize: 9 },
      headStyles: { fillColor: [30, 41, 59] },
    });

    doc.save(`${title}.pdf`);
  };

  const formatApiDate = (date) => {
    if (!date) return "";
    return date.toISOString().split("T")[0];
  };

  const getApiUrl = () => {
    const base = selectedBranchId
      ? `${user?.tenant_id}/${selectedBranchId}`
      : `${user?.tenant_id}`;

    switch (apiType) {
      case "upcoming":
        return `/dashboard/getUpcomingEMIs/${base}`;
      case "overdue":
        return `/dashboard/getDefaulters/${base}`;
      case "closure":
        return `/dashboard/getUpcomingClosure/${base}`;
      case "income":
        return `/dashboard/getIncomeByBranchId/${user?.tenant_id}/${selectedBranchId}`;
      case "expense":
        return `/dashboard/getExpenseByBranchId/${user?.tenant_id}/${selectedBranchId}`;

      case "status":
        return `/dashboard/overViewMetricsByBranchId/${user?.tenant_id}/${selectedBranchId}`;

      default:
        return "";
    }
  };

  const fetchData = async () => {
    setLoading(true);
    try {
      const headers = {
        "x-client-id": sessionStorage.getItem("client_id"),
      };

      const response = await Api.get(getApiUrl(), {
        headers,
        params: {
          start_date: formatApiDate(startDate),
          end_date: formatApiDate(endDate),
        },
      });

      const resData = response.data?.data;

      // ✅ If Loan Status API (object with loans array)
      if (apiType === "status" && resData?.loans) {
        setData(resData.loans);
      }
      // ✅ Normal APIs (array directly)
      else {
        setData(resData || []);
      }
    } catch (error) {
      console.error(error);
      setData([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [startDate, endDate]);

  // Table header cells: muted label style from the Loans page.
  const headerStyle = {
    color: "#887a76",
    fontWeight: 600,
  };

  // The search box filters by customer name (it was not wired up before).
  const q = searchQuery.trim().toLowerCase();
  const shown = q
    ? data.filter((item) =>
        String(item.customer_name || "").toLowerCase().includes(q),
      )
    : data;

  // Money column summed for the summary band, per report type.
  const totalField = {
    upcoming: "monthly_due",
    overdue: "monthly_due",
    closure: "loan_amount",
    income: "total_income",
    expense: "total_loan_amount",
  }[apiType];
  const total = totalField
    ? shown.reduce((sum, item) => sum + (Number(item[totalField]) || 0), 0)
    : null;

  return (
    <div className="rpt">
      {/* ── Summary band (same cards as the Loans page) ─────────────── */}
      <section className="reg-summary">
        <div>
          <span>Report</span>
          <strong className="rpt-title" title={title}>{title}</strong>
        </div>
        <div>
          <span>Records shown</span>
          <strong>{shown.length}</strong>
        </div>
        <div>
          <span>From – To</span>
          <strong className="rpt-dates">
            {formatDisplayDate(startDate)} – {formatDisplayDate(endDate)}
          </strong>
        </div>
        <div>
          <span>Total amount</span>
          <strong>
            {total === null ? "—" : `₹${total.toLocaleString("en-IN")}`}
          </strong>
        </div>
      </section>

      {/* ── Toolbar ──────────────────────────────────────────────────── */}
      <div className="rpt-bar">
        <div className="reg-search">
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <circle cx="9" cy="9" r="6" /><line x1="13.5" y1="13.5" x2="18" y2="18" />
          </svg>
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by customer name"
            aria-label="Search report"
          />
        </div>

        <div className="rpt-dates-pick">
          <Calendar size={16} color="#887a76" />
          <DatePicker
            value={startDate}
            onChange={setStartDate}
            format="dd-MMM-yyyy"
            placeholder="Start Date"
            cleanable={false}
            style={{ width: 170 }}
          />
          <span>–</span>
          <DatePicker
            value={endDate}
            onChange={setEndDate}
            format="dd-MMM-yyyy"
            placeholder="End Date"
            cleanable={false}
            style={{ width: 170 }}
          />
        </div>

        <button className="reg-btn is-primary" onClick={fetchData}>
          <RefreshCw size={14} /> Filter
        </button>
        <button className="reg-btn" onClick={downloadPDF}>
          <FileDown size={14} /> Export PDF
        </button>
      </div>

      {/* ── Table ────────────────────────────────────────────────────── */}
      <div className="rpt-card">
        {loading ? (
          <div className="rpt-loading">
            <Loader content="Generating report..." vertical />
          </div>
        ) : (
          <div className="rpt-tablewrap">
            <div className="rpt-scroll">
              <table className="table table-hover rpt-table" style={{ margin: 0 }}>
                <thead>
                  <tr>
                    {apiType === "status" ? (
                      <>
                        <th style={headerStyle}>Loan ID</th>
                        <th style={headerStyle}>Customer Name</th>
                        <th style={headerStyle}>Phone</th>
                        <th style={headerStyle}>Loan Status</th>
                        <th style={headerStyle}>Loan Date</th>
                      </>
                    ) : apiType === "closure" ? (
                      <>
                        <th style={headerStyle}>Loan ID</th>
                        <th style={headerStyle}>Customer Name</th>
                        <th style={headerStyle}>Branch</th>
                        <th style={headerStyle}>Loan Amount</th>
                        <th style={headerStyle}>Loan Date</th>
                        <th style={headerStyle}>Expected Closure</th>
                      </>
                    ) : apiType === "income" ? (
                      <>
                        <th style={headerStyle}>Receipt Date</th>
                        <th style={headerStyle}>Due Amount</th>
                        {/* <th style={headerStyle}>OD Amount</th> */}
                        <th style={headerStyle}>Other Amount</th>
                        <th style={{ ...headerStyle, color: "#16a34a" }}>
                          Total Income
                        </th>
                      </>
                    ) : apiType === "expense" ? (
                      <>
                        <th style={headerStyle}>Date</th>
                        <th style={{ ...headerStyle, color: "#dc2626" }}>
                          Total Expense Amount
                        </th>
                      </>
                    ) : (
                      <>
                        <th style={headerStyle}>Loan ID</th>
                        <th style={headerStyle}>Customer Name</th>
                        <th style={headerStyle}>Branch</th>
                        <th style={headerStyle}>Monthly Due</th>
                        <th style={headerStyle}>Next Due Date</th>
                      </>
                    )}

                    {apiType === "overdue" && (
                      <th style={{ ...headerStyle, color: "#dc2626" }}>
                        Days Overdue
                      </th>
                    )}
                  </tr>
                </thead>

                <tbody>
                  {shown.map((item, i) => (
                    <tr key={i} style={{ borderBottom: "1px solid #f0e7df" }}>
                      {/* ================= STATUS REPORT ================= */}
                      {apiType === "status" && (
                        <>
                          <td style={{ color: "#641b2b", fontWeight: 600 }}>
                            {item.business_loan_id}
                          </td>

                          <td>{item.customer_name}</td>

                          <td>{item.phone_number}</td>

                          <td>
                            <span
                              style={{
                                padding: "4px 12px",
                                borderRadius: "20px",
                                fontSize: "12px",
                                fontWeight: 600,
                                backgroundColor:
                                  item.loan_status?.toUpperCase() === "A"
                                    ? "#dcfce7"
                                    : item.loan_status?.toUpperCase() === "P"
                                      ? "#fef9c3"
                                      : item.loan_status?.toUpperCase() === "C"
                                        ? "#f8edf0"
                                        : "#fee2e2",
                                color:
                                  item.loan_status?.toUpperCase() === "A"
                                    ? "#166534"
                                    : item.loan_status?.toUpperCase() === "P"
                                      ? "#854d0e"
                                      : item.loan_status?.toUpperCase() === "C"
                                        ? "#641b2b"
                                        : "#991b1b",
                              }}
                            >
                              {statusMap[item.loan_status?.toUpperCase()] ||
                                item.loan_status?.toUpperCase()}
                            </span>
                          </td>

                          <td>{formatDisplayDate(item.loan_date)}</td>
                        </>
                      )}

                      {/* ================= CLOSURE REPORT ================= */}
                      {apiType === "closure" && (
                        <>
                          <td style={{ color: "#641b2b", fontWeight: 600 }}>
                            {item.business_loan_id}
                          </td>

                          <td>{item.customer_name}</td>

                          <td>{item.branch_name}</td>

                          <td style={{ fontWeight: 600 }}>
                            Rs.{" "}
                            {Number(item.loan_amount).toLocaleString("en-IN")}
                          </td>

                          <td>{formatDisplayDate(item.loan_date)}</td>

                          <td>
                            {formatDisplayDate(item.expected_closure_date)}
                          </td>
                        </>
                      )}

                      {/* ================= INCOME REPORT ================= */}
                      {apiType === "income" && (
                        <>
                          <td style={{ fontWeight: 600 }}>
                            {formatDisplayDate(item.receipt_date)}
                          </td>

                          <td>
                            ₹{" "}
                            {Number(item.total_due_amount).toLocaleString(
                              "en-IN",
                            )}
                          </td>

                          {/* <td>
                            ₹{" "}
                            {Number(item.total_od_amount).toLocaleString(
                              "en-IN"
                            )}
                          </td> */}

                          <td>
                            ₹{" "}
                            {Number(item.total_other_amount).toLocaleString(
                              "en-IN",
                            )}
                          </td>

                          <td
                            style={{
                              fontWeight: 700,
                              color: "#16a34a",
                              fontSize: "15px",
                            }}
                          >
                            ₹{" "}
                            {Number(item.total_income).toLocaleString("en-IN")}
                          </td>
                        </>
                      )}

                      {/* ================= EXPENSE REPORT ================= */}
                      {apiType === "expense" && (
                        <>
                          <td style={{ fontWeight: 600 }}>
                            {formatDisplayDate(item.loan_date)}
                          </td>

                          <td style={{ color: "#dc2626", fontWeight: 700 }}>
                            ₹{" "}
                            {Number(item.total_loan_amount).toLocaleString(
                              "en-IN",
                            )}
                          </td>
                        </>
                      )}

                      {/* ================= DEFAULT EMI ================= */}
                      {apiType !== "status" &&
                        apiType !== "closure" &&
                        apiType !== "income" &&
                        apiType !== "expense" && (
                          <>
                            <td style={{ color: "#641b2b", fontWeight: 600 }}>
                              {item.business_loan_id}
                            </td>

                            <td>{item.customer_name}</td>

                            <td>{item.branch_name}</td>

                            <td style={{ fontWeight: 600 }}>
                              ₹{" "}
                              {Number(item.monthly_due).toLocaleString("en-IN")}
                            </td>

                            <td>{formatDisplayDate(item.next_due_date)}</td>
                          </>
                        )}

                      {/* ================= OVERDUE EXTRA ================= */}
                      {apiType === "overdue" && (
                        <td style={{ color: "#dc2626", fontWeight: 700 }}>
                          {item.days_overdue} Days
                        </td>
                      )}
                    </tr>
                  ))}

                  {!loading && shown.length === 0 && (
                    <tr>
                      <td
                        colSpan="6"
                        style={{
                          textAlign: "center",
                          padding: "40px",
                          color: "var(--ds-faint-2)",
                        }}
                      >
                        No records found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

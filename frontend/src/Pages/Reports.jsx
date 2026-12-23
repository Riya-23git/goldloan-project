import { useEffect, useState, useContext } from "react";
import { Routes, Route } from "react-router-dom";
import MenuBar from "../Components/MenuBar";
import "../Styles/UserDetails.css";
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
  const [menuVisible, setMenuVisible] = useState(window.innerWidth >= 1300);

  const handleResize = () => {
    if (window.innerWidth >= 1300) {
      setMenuVisible(true);
    } else {
      setMenuVisible(false);
    }
  };

  useEffect(() => {
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  const toggleMenu = () => {
    if (window.innerWidth < 1300) {
      setMenuVisible((prev) => !prev);
    }
  };

  const handleClickOutside = (e) => {
    if (
      menuVisible &&
      window.innerWidth < 1300 &&
      !e.target.closest(".MenuBar")
    ) {
      setMenuVisible(false);
    }
  };

  return (
    <div
      onClick={handleClickOutside}
      className="CustomerDetailsPage"
      style={{
        position: "relative",
        display: "flex",
        backgroundColor: "var(--ds-subtle-2)",
        minHeight: "100vh",
      }}
    >
      <MenuBar isVisible={menuVisible} />

      <div
        className="Customer-Content"
        style={{ flex: 1, display: "flex", flexDirection: "column" }}
      >
        <Header onMenuToggle={toggleMenu} pageName="Reports Management" />
        <hr className="divider" style={{ margin: 0, opacity: 0.1 }} />

        <div style={{ padding: "24px", flex: 1 }}>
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

  const headerStyle = {
    color: "#475569",
    fontWeight: 600,
    borderBottom: "1px solid #e2e8f0",
  };

  return (
    <div
      className="report-card"
      style={{
        backgroundColor: "var(--ds-surface)",
        borderRadius: "12px",
        boxShadow: "0 1px 3px rgba(0,0,0,0.1), 0 1px 2px rgba(0,0,0,0.06)",
        overflow: "hidden",
      }}
    >
      <div className="report-header" style={{ padding: "24px" }}>
        {/* Top Section: Title and Search */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: "20px",
          }}
        >
          <h4 style={{ margin: 0, fontWeight: 600, color: "var(--ds-ink-2)" }}>
            {title}
          </h4>

          <div style={{ width: "320px" }}>
            <InputGroup inside>
              <InputGroup.Addon>
                <Search size={16} color="var(--ds-muted-3)" />
              </InputGroup.Addon>
              <Input
                value={searchQuery}
                onChange={(val) => setSearchQuery(val)}
                placeholder="Search by customer name..."
              />
            </InputGroup>
          </div>
        </div>

        {/* Action Bar: Dates and Exports */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            padding: "16px",
            backgroundColor: "#f1f5f9",
            borderRadius: "8px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <Calendar size={18} color="#475569" />
              <DatePicker
                value={startDate}
                onChange={setStartDate}
                format="dd-MMM-yyyy"
                placeholder="Start Date"
                cleanable={false}
                style={{ width: 150 }}
              />
            </div>
            <span style={{ color: "var(--ds-faint-2)" }}>—</span>
            <DatePicker
              value={endDate}
              onChange={setEndDate}
              format="dd-MMM-yyyy"
              placeholder="End Date"
              cleanable={false}
              style={{ width: 150 }}
            />
            <Button
              appearance="primary"
              color="blue"
              onClick={fetchData}
              style={{
                marginLeft: "8px",
                display: "flex",
                alignItems: "center",
                gap: "8px",
              }}
            >
              <RefreshCw size={14} /> Filter
            </Button>
          </div>

          <div style={{ display: "flex", gap: "10px" }}>
            {/* <Button
              onClick={downloadExcel}
              appearance="ghost"
              color="green"
              style={{ display: "flex", alignItems: "center", gap: "8px" }}
            >
              <FileSpreadsheet size={16} /> Export Excel
            </Button> */}
            <Button
              onClick={downloadPDF}
              appearance="ghost"
              color="red"
              style={{ display: "flex", alignItems: "center", gap: "8px" }}
            >
              <FileDown size={16} /> Export PDF
            </Button>
          </div>
        </div>
      </div>

      {/* Table Section */}
      <div style={{ padding: "0 24px 24px 24px" }}>
        {loading ? (
          <div
            style={{
              display: "flex",
              justifyContent: "center",
              padding: "60px",
            }}
          >
            <Loader content="Generating report..." vertical />
          </div>
        ) : (
          <div
            style={{
              border: "1px solid #e2e8f0",
              borderRadius: "8px",
              overflow: "hidden",
            }}
          >
            <div
              style={{
                maxHeight: "450px", // 👈 SET HEIGHT HERE
                overflowY: "auto", // 👈 ENABLE VERTICAL SCROLL
                overflowX: "auto",
              }}
            >
              <table className="table table-hover" style={{ margin: 0 }}>
                <thead style={{ backgroundColor: "var(--ds-subtle-2)" }}>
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
                  {data.map((item, i) => (
                    <tr key={i} style={{ borderBottom: "1px solid #f1f5f9" }}>
                      {/* ================= STATUS REPORT ================= */}
                      {apiType === "status" && (
                        <>
                          <td style={{ color: "#2563eb", fontWeight: 600 }}>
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
                                        ? "#e0e7ff"
                                        : "#fee2e2",
                                color:
                                  item.loan_status?.toUpperCase() === "A"
                                    ? "#166534"
                                    : item.loan_status?.toUpperCase() === "P"
                                      ? "#854d0e"
                                      : item.loan_status?.toUpperCase() === "C"
                                        ? "#3730a3"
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
                          <td style={{ color: "#2563eb", fontWeight: 600 }}>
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
                            <td style={{ color: "#2563eb", fontWeight: 600 }}>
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

                  {!loading && data.length === 0 && (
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

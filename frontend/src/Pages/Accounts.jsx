import React, { useState, useEffect, useContext } from "react";
import MenuBar from "../Components/MenuBar";
import Header from "../Components/Header";
import Api from "../api/api";
import UserContext from "../Context/UserContext";
import showModal from "../Components/PopupModels";
import BalanceSheet from "./BalanceSheet";
import { DatePicker } from "rsuite";
import { Pencil, Trash2, AlertCircle } from "lucide-react";
import Select from "react-select";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

import { toast } from "../utils/toast";
import { log } from "../utils/logger";
import "../Styles/voucher-modern.css";
function Accounts() {
  const { user } = useContext(UserContext);

  const [menuVisible, setMenuVisible] = useState(true);
  const [voucherList, setVoucherList] = useState([]);
  const [selectedVoucher, setSelectedVoucher] = useState("");
  const [voucherNo, setVoucherNo] = useState("");
  const [ledgerList, setLedgerList] = useState([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [errors, setErrors] = useState({});

  // ✅ Ledger Selection States
  const [selectedLedger, setSelectedLedger] = useState(null);
  const [ledgerName, setLedgerName] = useState("");
  const [groupName, setGroupName] = useState("");
  const [nature, setNature] = useState("");
  const [primaryGroup, setPrimaryGroup] = useState("");

  const [billNo, setBillNo] = useState("");
  const [transactionType, setTransactionType] = useState("");
  const [bankName, setBankName] = useState("");
  const [referenceDetails, setReferenceDetails] = useState("");
  const [crDr, setCrDr] = useState("");
  const [voucherDate, setVoucherDate] = useState("");
  const [amount, setAmount] = useState("");
  const [narration, setNarration] = useState("");
  const [voucherTypeCode, setVoucherTypeCode] = useState("");
  const [transactionDate, setTransactionDate] = useState("");

  const [entryList, setEntryList] = useState([]);
  const [editSno, setEditSno] = useState(null);
  const [activePage, setActivePage] = useState("voucher");
  const [filterParticulars, setFilterParticulars] = useState([]);
  const [filterVoucherType, setFilterVoucherType] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  const [loanList, setLoanList] = useState([]);
  const [paymentList, setPaymentList] = useState([]);

  const [selectedSourceId, setSelectedSourceId] = useState("");
  const [sourceType, setSourceType] = useState("");

  const uniqueParticulars = [
    ...new Set(entryList.map((item) => item.particular)),
  ];

  const uniqueVoucherTypes = [
    ...new Set(entryList.map((item) => item.voucher_type)),
  ];

  const filteredEntries = entryList.filter((item) => {
    const itemDate = item.voucher_date?.split("T")[0];

    const matchParticular =
      filterParticulars.length > 0
        ? filterParticulars.includes(item.particular)
        : true;

    const matchStartDate = startDate ? itemDate >= startDate : true;

    const matchEndDate = endDate ? itemDate <= endDate : true;

    return matchParticular && matchStartDate && matchEndDate;
  });

  // Sidebar logic
  const handleResize = () => {
    if (window.innerWidth > 1300) setMenuVisible(true);
    else setMenuVisible(false);
  };

  // ==================== VALIDATION ====================
  const validateForm = () => {
    let newErrors = {};

    if (!user?.tenant_id) newErrors.tenant = "Tenant ID is missing";
    if (!user?.branch_id) newErrors.branch = "Branch ID is missing";

    if (!selectedVoucher || !voucherTypeCode)
      newErrors.voucherType = "Voucher Type is required";

    if (!voucherNo) newErrors.voucherNo = "Voucher Number is required";
    if (!voucherDate) newErrors.voucherDate = "Voucher Date is required";

    if (!selectedLedger?.ledgercode)
      newErrors.ledger = "Please select a Ledger from the list";

    if (!crDr) newErrors.crDr = "Please select Debit or Credit";
    if (!amount || Number(amount) <= 0)
      newErrors.amount = "Amount must be greater than 0";

    if (!transactionDate)
      newErrors.transactionDate = "Transaction Date is required";
    if (!String(billNo || "").trim()) {
      newErrors.billNo = "Bill No is required";
    }
    if (!transactionType?.trim())
      newErrors.transactionType = "Transaction Type is required";

    // Source validation (Loan or Payment)
    if (sourceType && !selectedSourceId) {
      newErrors.source = `Please select ${
        sourceType === "loan_id" ? "Loan" : "Payment"
      }`;
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const resetForm = () => {
    setSelectedVoucher("");
    setVoucherNo("");
    setVoucherTypeCode("");

    setSelectedLedger(null);
    setLedgerName("");
    setGroupName("");
    setNature("");
    setPrimaryGroup("");

    setVoucherDate("");
    setTransactionDate("");
    setCrDr("");
    setAmount("");
    setBillNo("");
    setTransactionType("");
    setBankName("");
    setReferenceDetails("");
    setNarration("");

    setSelectedSourceId("");
    setSourceType("");
    setEditSno(null);
    setErrors({});
  };

  // ==================== API FUNCTIONS ====================
  const fetchVoucherEntries = async () => {
    try {
      const res = await Api.get("/voucherentry/");
      const data = res.data.data || res.data || [];
      setEntryList(data);
    } catch (error) {
      toast.error && toast.error("Failed to load voucher entries");
    }
  };

  const fetchLoans = async () => {
    try {
      const res = await Api.get(
        `/loan/getAllLoanByTenantIdAndBranchId/${user?.tenant_id}/${user?.branch_id}`
      );
      log.sensitive("loans:", res.data.data);
      setLoanList(res.data.data || res.data || []);
    } catch (err) {
      console.error("Failed to load loans");
    }
  };

  const fetchPayments = async () => {
    try {
      const res = await Api.get(
        `/payment/getAllPaymentIdByTenantIdAndBranchId/${user?.tenant_id}/${user?.branch_id}`
      );
      log.sensitive("payments:", res.data.data);
      setPaymentList(res.data.data || res.data || []);
    } catch (err) {
      console.error("Failed to load payments");
    }
  };

  const fetchVouchers = async () => {
    try {
      const res = await Api.get(`/voucher?tenant_id=${user?.tenant_id}`);
      const data = res.data.data || res.data || [];
      setVoucherList(data);
    } catch (err) {
      if (toast.error) toast.error("Failed to load vouchers");
    }
  };

  const fetchLedgers = async () => {
    try {
      const res = await Api.get(`/ledger/getAllFully/${user.tenant_id}`);
      const data = res.data.data || res.data || [];
      setLedgerList(data);
    } catch (err) {
      toast.error("Failed to load ledgers");
    }
  };

  // ==================== USE EFFECTS ====================
  useEffect(() => {
    if (user?.tenant_id) {
      fetchLoans();
      fetchPayments();
      fetchVouchers();
      fetchVoucherEntries();
    }
    fetchLedgers();
  }, [user?.tenant_id]);

  useEffect(() => {
    window.addEventListener("resize", handleResize);
    handleResize();
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  // ==================== HANDLERS ====================
  const handleLedgerSelect = (ledger) => {
    setSelectedLedger(ledger);
    setLedgerName(ledger.ledger_name || "");
    setGroupName(ledger.group_name || "");
    setNature(ledger.nature_of_group || "");
    setPrimaryGroup(ledger.primary_group || "");

    // Clear ledger error when selected
    setErrors((prev) => ({ ...prev, ledger: undefined }));
  };

  const handleVoucherChange = (value) => {
    setSelectedVoucher(value);
    setErrors((prev) => ({ ...prev, voucherType: undefined }));

    const selected = voucherList.find((v) => v.voucher_type === value);

    if (selected) {
      setVoucherNo(selected.voucher_number || "");
      setVoucherTypeCode(selected.voucher_type_code || "");

      if (selected.voucher_type === "LOAN") {
        setSourceType("loan_id");
      } else if (selected.voucher_type === "PAYMENT") {
        setSourceType("payment_id");
      } else {
        setSourceType("");
        setSelectedSourceId("");
      }
    } else {
      setSourceType("");
      setSelectedSourceId("");
    }
  };

  const handleEdit = (item) => {
    setEditSno(item.sno);

    const ledger = ledgerList.find((l) => l.ledgercode === item.ledger_code);

    setSelectedLedger(ledger || null);
    setLedgerName(item.particular);
    setGroupName(ledger?.group_name || "");
    setNature(ledger?.nature_of_group || "");
    setPrimaryGroup(ledger?.primary_group || "");

    setSelectedVoucher(item.voucher_type);
    setVoucherNo(item.voucher_number);
    setVoucherTypeCode(item.voucher_type_code);

    const formatDate = (date) => {
      if (!date) return "";
      return new Date(date).toISOString().split("T")[0];
    };

    setVoucherDate(formatDate(item.voucher_date));
    setTransactionDate(formatDate(item.transaction_date));

    setCrDr(item.cr_dr || "");
    setAmount(item.amount || "");
    setBillNo(item.bill_no ? String(item.bill_no) : "");
    setTransactionType(item.transaction_type || "");
    setBankName(item.bank_name || "");
    setReferenceDetails(item.reference_details || "");
    setNarration(item.narration || "");

    setErrors({});
  };

  const handleUpdateVoucher = async () => {
    if (!validateForm()) {
      toast.error("Please fill all required fields correctly");
      return;
    }

    const result = await showModal("Update Voucher");
    if (!result) return;

    try {
      const payload = {
        tenant_id: user?.tenant_id,
        branch_id: user?.branch_id,
        voucher_type: selectedVoucher,
        voucher_type_code: voucherTypeCode,
        voucher_number: voucherNo,
        voucher_date: voucherDate || null,
        transaction_date: transactionDate || null,
        source_id: Number(selectedSourceId) || null,
        source_type: sourceType || null,
        ledger_code: selectedLedger.ledgercode,
        particular: ledgerName,
        cr_dr: crDr || null,
        amount: Number(amount),
        bill_no: billNo || null,
        transaction_type: transactionType || null,
        bank_name: bankName || null,
        reference_details: referenceDetails || null,
        narration: narration || null,
        updated_by: String(
          user?.user_name || user?.username || user?.name || "System"
        ),
      };

      await Api.put(`/voucherentry/${editSno}`, payload);
      toast.success("Voucher Updated Successfully");

      await fetchVoucherEntries();
      resetForm();
      setErrors({});
    } catch (error) {
      console.error(error);
      toast.error("Failed to Update Voucher");
    }
  };

  const handleDelete = async (sno) => {
    const result = await showModal("Delete Voucher");
    if (!result) return;

    try {
      await Api.delete(`/voucherentry/${sno}`);
      toast.success("Voucher Deleted Successfully");
      await fetchVoucherEntries();
    } catch (error) {
      console.error(error);
      toast.error("Failed to Delete Voucher");
    }
  };

  const handleSaveVoucher = async () => {
    if (!validateForm()) {
      toast.error("Please fill all required fields correctly");
      return;
    }

    const result = await showModal("Save Voucher");
    if (!result) return;

    try {
      const payload = {
        tenant_id: user?.tenant_id,
        branch_id: user?.branch_id,
        voucher_type: selectedVoucher,
        voucher_type_code: voucherTypeCode,
        voucher_number: voucherNo,
        voucher_date: voucherDate || null,
        transaction_date: transactionDate || null,
        ledger_code: selectedLedger.ledgercode,
        particular: ledgerName,
        cr_dr: crDr || null,
        amount: Number(amount),
        source_id: selectedSourceId || null,
        source_type: sourceType || null,
        bill_no: billNo || null,
        transaction_type: transactionType || null,
        bank_name: bankName || null,
        reference_details: referenceDetails || null,
        narration: narration || null,
        created_by: String(
          user?.user_name || user?.username || user?.name || "System"
        ),
      };

      await Api.post("/voucherentry/", payload);
      toast.success("Voucher Saved Successfully");

      await fetchVoucherEntries();
      resetForm();
      setErrors({});
    } catch (error) {
      console.error(error);
      toast.error("Failed to Save Voucher");
    }
  };

  const filteredLedgers = ledgerList.filter((ledger) =>
    ledger.ledger_name?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const totalAmount = filteredEntries.reduce(
    (sum, item) => sum + Number(item.amount || 0),
    0
  );

  const formatDate = (date) => {
  if (!date) return "All";

  return new Date(date).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

 const handleDownloadPDF = () => {
  const doc = new jsPDF();

  const pageWidth = doc.internal.pageSize.getWidth();

  // ================= HEADER =================
  doc.setFontSize(18);
  doc.setFont("helvetica", "bold");

  // Center Header
  doc.text("SRI VELAVAN FINANCE", pageWidth / 2, 18, {
    align: "center",
  });

  doc.setFontSize(10);
  doc.setFont("helvetica", "normal");

  doc.text(
    "1061, Krishnamaraja Nadar Uravinmurai Mahamai Pandu,",
    pageWidth / 2,
    26,
    {
      align: "center",
    }
  );

  doc.text(
    "Cotton Market, Rajapalayam – 626117 | Phone: +91 7871057654",
    pageWidth / 2,
    32,
    {
      align: "center",
    }
  );

  // ================= TITLE =================
  doc.setFontSize(15);
  doc.setFont("helvetica", "bold");

  doc.text("Voucher Report", pageWidth / 2, 45, {
    align: "center",
  });

  // ================= DATE RANGE =================
  doc.setFontSize(10);
  doc.setFont("helvetica", "normal");

  doc.text(
    `Date Range: ${formatDate(startDate) || "All"} to ${
      formatDate(endDate) || "All"
    }`,
    14,
    52
  );

  // ================= TABLE =================
  const tableData = filteredEntries.map((item) => [
    item.voucher_date
      ? new Date(item.voucher_date).toLocaleDateString("en-GB", {
          day: "2-digit",
          month: "short",
          year: "numeric",
        })
      : "-",

    item.voucher_type || "-",
    item.particular || "-",

    Number(item.amount || 0).toLocaleString("en-IN", {
      minimumFractionDigits: 2,
    }),
  ]);

  autoTable(doc, {
    startY: 60,

    head: [["Voucher Date", "Voucher Type", "Particular", "Amount"]],

    body: tableData,

    styles: {
      fontSize: 10,
      cellPadding: 3,
    },

    headStyles: {
      fillColor: [79, 70, 229],
      halign: "center",
    },

    alternateRowStyles: {
      fillColor: [245, 247, 250],
    },

    columnStyles: {
      3: { halign: "right" }, // Amount column right align
    },
  });

  // ================= TOTAL =================
  const finalY = doc.lastAutoTable.finalY + 12;

  doc.setFontSize(12);
  doc.setFont("helvetica", "bold");

  // Right Side Total Amount
  doc.text(
    `Total Amount : Rs. ${totalAmount.toLocaleString("en-IN", {
      minimumFractionDigits: 2,
    })}`,
    pageWidth - 14,
    finalY,
    {
      align: "right",
    }
  );

  // ================= SAVE =================
  doc.save("Voucher_Report.pdf");
};

  // ==================== ERROR HELPERS ====================
  const getErrorClass = (field) =>
    errors[field]
      ? "border-red-500 focus:ring-red-500 focus:border-red-500"
      : "border-slate-300 focus:ring-ink-700 focus:border-ink-700";

  const ErrorMessage = ({ field }) =>
    errors[field] ? (
      <p className="text-red-500 text-xs mt-1 font-medium flex items-center gap-1">
        <AlertCircle size={14} /> {errors[field]}
      </p>
    ) : null;

  const RequiredStar = () => (
    <span className="text-red-500 text-[18px] font-bold ml-1">*</span>
  );

  // ==================== RETURN ====================
  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      {/* Sidebar */}
      <MenuBar isVisible={menuVisible} />

      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <Header
          onMenuToggle={() => setMenuVisible(!menuVisible)}
          pageName="Daily Voucher Entry"
        />

        <main className="vex flex-1 overflow-y-auto p-4 lg:p-6">
          {/* Modern top bar: title + primary action */}
          <div className="vex-topbar max-w-[1600px] mx-auto">
            <div className="vex-title">
              <h1>
                {activePage === "voucher"
                  ? "Daily Voucher Entry"
                  : "Balance Sheet"}
              </h1>
              <p>
                {activePage === "voucher"
                  ? "Record a ledger posting for this branch"
                  : "Account balances at a glance"}
              </p>
            </div>
            <div className="vex-actions">
              <button
                onClick={() =>
                  setActivePage(
                    activePage === "voucher" ? "balancesheet" : "voucher"
                  )
                }
                className="vex-btn vex-btn-gold"
              >
                {activePage === "voucher"
                  ? "Open Balance Sheet"
                  : "Back to Daily Voucher"}
              </button>
            </div>
          </div>

          {activePage === "voucher" && (
            <>
              <div className="vex-layout max-w-[1600px] mx-auto">
                {/* MAIN ENTRY FORM */}
                <div className="vex-col-form">
                  <div className="vex-card">
                    <div className="vex-card-head">
                      <h2>Voucher Details</h2>
                      <span className="vex-sub">All fields marked * are required</span>
                    </div>

                    <div className="vex-card-body vex-grid">
                      {/* Row 1 - Voucher Type */}
                      <div className="vex-field">
                        <label className="vex-label">
                          Voucher Type <RequiredStar />
                        </label>
                        <select
                          className={`vex-select ${errors.voucherType ? "is-error" : ""}`}
                          value={selectedVoucher}
                          onChange={(e) => handleVoucherChange(e.target.value)}
                        >
                          <option value="">Select Voucher</option>
                          {voucherList.map((v) => (
                            <option
                              key={v.vouchertype_code}
                              value={v.voucher_type}
                            >
                              {v.voucher_type}
                            </option>
                          ))}
                        </select>
                        <ErrorMessage field="voucherType" />
                      </div>

                      <div className="vex-field">
                        <label className="vex-label">
                          Voucher No <RequiredStar />
                        </label>
                        <input
                          type="text"
                          readOnly
                          value={voucherNo}
                          className={`vex-input ${errors.voucherNo ? "is-error" : ""}`}
                        />
                        <ErrorMessage field="voucherNo" />
                      </div>

                      <div className="vex-field">
                        <label className="vex-label">
                          Voucher Date <RequiredStar />
                        </label>
                        <DatePicker
                          oneTap
                          format="dd-MMM-yyyy"
                          value={voucherDate ? new Date(voucherDate) : null}
                          onChange={(value) => {
                            if (!value) {
                              setVoucherDate("");
                              return;
                            }
                            const year = value.getFullYear();
                            const month = String(value.getMonth() + 1).padStart(
                              2,
                              "0"
                            );
                            const day = String(value.getDate()).padStart(
                              2,
                              "0"
                            );
                            setVoucherDate(`${year}-${month}-${day}`);
                            setErrors((prev) => ({
                              ...prev,
                              voucherDate: undefined,
                            }));
                          }}
                          style={{ width: "100%" }}
                          placeholder="Select Voucher Date"
                        />
                        <ErrorMessage field="voucherDate" />
                      </div>

                      {/* Dynamic Loan / Payment Dropdown */}
                      {sourceType === "loan_id" && (
                        <div className="vex-field">
                          <label className="vex-label">
                            Select Loan <RequiredStar />
                          </label>
                          <select
                            value={selectedSourceId}
                            onChange={(e) =>
                              setSelectedSourceId(e.target.value)
                            }
                            className={`vex-select ${errors.source ? "is-error" : ""}`}
                          >
                            <option value="">Select Loan</option>
                            {loanList.map((loan) => (
                              <option key={loan.loan_id} value={loan.loan_id}>
                                {loan.business_loan_id}
                              </option>
                            ))}
                          </select>
                          <ErrorMessage field="source" />
                        </div>
                      )}

                      {sourceType === "payment_id" && (
                        <div className="vex-field">
                          <label className="vex-label">
                            Select Payment <RequiredStar />
                          </label>
                          <select
                            value={selectedSourceId}
                            onChange={(e) =>
                              setSelectedSourceId(e.target.value)
                            }
                            className={`vex-select ${errors.source ? "is-error" : ""}`}
                          >
                            <option value="">Select Payment</option>
                            {paymentList.map((payment) => (
                              <option
                                key={payment.payment_id}
                                value={payment.payment_id}
                              >
                                {payment.payment_id}
                              </option>
                            ))}
                          </select>
                          <ErrorMessage field="source" />
                        </div>
                      )}

                      {/* Ledger Info */}
                      <div className="vex-field">
                        <label className="vex-label">
                          Ledger Name <RequiredStar />
                        </label>
                        <input
                          type="text"
                          readOnly
                          value={ledgerName}
                          className={`vex-input ${errors.ledger ? "is-error" : ""}`}
                        />
                        <ErrorMessage field="ledger" />
                      </div>

                      <div className="vex-field">
                        <label className="vex-label">
                          Group Name
                        </label>
                        <input
                          type="text"
                          readOnly
                          value={groupName}
                          className="vex-input"
                        />
                      </div>

                      <div className="vex-field">
                        <label className="vex-label">
                          Nature
                        </label>
                        <input
                          type="text"
                          readOnly
                          value={nature}
                          className="vex-input"
                        />
                      </div>

                      <div className="vex-field">
                        <label className="vex-label">
                          Primary Group
                        </label>
                        <input
                          type="text"
                          readOnly
                          value={primaryGroup}
                          className="vex-input"
                        />
                      </div>

                      {/* Row 2 */}
                      <div className="vex-field">
                        <label className="vex-label">
                          Post To <RequiredStar />
                        </label>
                        <select
                          value={crDr}
                          onChange={(e) => {
                            setCrDr(e.target.value);
                            setErrors((prev) => ({ ...prev, crDr: undefined }));
                          }}
                          className={`vex-select ${errors.crDr ? "is-error" : ""}`}
                        >
                          <option value="">Select</option>
                          <option value="cr">Credit</option>
                          <option value="dr">Debit</option>
                        </select>
                        <ErrorMessage field="crDr" />
                      </div>

                      <div className="vex-field">
                        <label className="vex-label">
                          Amount <RequiredStar />
                        </label>
                        <input
                          type="number"
                          value={amount}
                          onChange={(e) => setAmount(e.target.value)}
                          onWheel={(e) => e.target.blur()}
                          placeholder="0.00"
                          className={`vex-input is-amount ${errors.amount ? "is-error" : ""}`}
                        />
                        <ErrorMessage field="amount" />
                      </div>

                      <div className="vex-field">
                        <label className="vex-label">
                          Bill No <RequiredStar />
                        </label>
                        <input
                          type="text"
                          value={billNo || ""}
                          onChange={(e) => setBillNo(e.target.value)}
                          placeholder="Enter Bill Number"
                          className={`vex-select ${errors.billNo ? "is-error" : ""}`}
                        />
                        <ErrorMessage field="billNo" />
                      </div>

                      {/* Row 3 */}
                      <div className="vex-field">
                        <label className="vex-label">
                          Transaction Type <RequiredStar />
                        </label>
                        <input
                          type="text"
                          value={transactionType}
                          onChange={(e) => setTransactionType(e.target.value)}
                          placeholder="Enter Transaction Type (Cash / Bank / UPI / etc)"
                          className={`vex-select ${errors.transactionType ? "is-error" : ""}`}
                        />
                        <ErrorMessage field="transactionType" />
                      </div>

                      <div className="vex-field">
                        <label className="vex-label">
                          Transaction Date <RequiredStar />
                        </label>
                        <DatePicker
                          oneTap
                          format="dd-MMM-yyyy"
                          value={
                            transactionDate ? new Date(transactionDate) : null
                          }
                          onChange={(value) => {
                            if (!value) {
                              setTransactionDate("");
                              return;
                            }
                            const year = value.getFullYear();
                            const month = String(value.getMonth() + 1).padStart(
                              2,
                              "0"
                            );
                            const day = String(value.getDate()).padStart(
                              2,
                              "0"
                            );
                            setTransactionDate(`${year}-${month}-${day}`);
                            setErrors((prev) => ({
                              ...prev,
                              transactionDate: undefined,
                            }));
                          }}
                          style={{ width: "100%" }}
                          placeholder="Select Transaction Date"
                        />
                        <ErrorMessage field="transactionDate" />
                      </div>

                      <div className="vex-field">
                        <label className="vex-label">
                          Bank Name
                        </label>
                        <input
                          type="text"
                          value={bankName}
                          onChange={(e) => setBankName(e.target.value)}
                          placeholder="Enter Bank Name"
                          className="vex-input"
                        />
                      </div>

                      <div className="vex-field">
                        <label className="vex-label">
                          Reference Details
                        </label>
                        <input
                          type="text"
                          value={referenceDetails}
                          onChange={(e) => setReferenceDetails(e.target.value)}
                          placeholder="Enter Reference Details"
                          className="vex-input"
                        />
                      </div>

                      <div className="vex-field col-span-3">
                        <label className="vex-label">
                          Narration / Remarks
                        </label>
                        <textarea
                          rows="3"
                          value={narration}
                          onChange={(e) => setNarration(e.target.value)}
                          className="vex-input"
                          placeholder="Enter transaction details..."
                        ></textarea>
                      </div>
                    </div>

                    {/* Table with Filters */}
                    <div className="px-6 pb-6">
                      <div className="border border-slate-200 rounded-2xl shadow-hallmark overflow-hidden">
                        <div className="max-h-[400px] min-h-[250px] overflow-y-auto overflow-x-auto">
                          <div className="flex flex-wrap items-end gap-4 p-4 bg-white border-b border-slate-200 sticky top-0 z-20">
                            {/* Particular Multi Select */}
                            <div className="flex flex-col min-w-[280px]">
                              <label className="text-xs font-semibold mb-1 text-slate-600">
                                Particulars
                              </label>

                              <Select
                                isMulti
                                options={uniqueParticulars.map((item) => ({
                                  value: item,
                                  label: item,
                                }))}
                                value={filterParticulars.map((item) => ({
                                  value: item,
                                  label: item,
                                }))}
                                onChange={(selected) => {
                                  setFilterParticulars(
                                    selected
                                      ? selected.map((item) => item.value)
                                      : []
                                  );
                                }}
                                placeholder="Select Particulars..."
                                className="text-sm"
                                classNamePrefix="react-select"
                              />
                            </div>

                            {/* Start Date */}
                            <div className="flex flex-col">
                              <label className="text-xs font-semibold mb-1 text-slate-600">
                                Start Date
                              </label>

                              <DatePicker
                                oneTap
                                format="dd-MMM-yyyy"
                                value={startDate ? new Date(startDate) : null}
                                onChange={(value) => {
                                  if (!value) {
                                    setStartDate("");
                                    return;
                                  }

                                  const year = value.getFullYear();
                                  const month = String(
                                    value.getMonth() + 1
                                  ).padStart(2, "0");
                                  const day = String(value.getDate()).padStart(
                                    2,
                                    "0"
                                  );

                                  setStartDate(`${year}-${month}-${day}`);
                                }}
                                style={{ width: 180 }}
                                placeholder="Start Date"
                              />
                            </div>

                            {/* End Date */}
                            <div className="flex flex-col">
                              <label className="text-xs font-semibold mb-1 text-slate-600">
                                End Date
                              </label>

                              <DatePicker
                                oneTap
                                format="dd-MMM-yyyy"
                                value={endDate ? new Date(endDate) : null}
                                onChange={(value) => {
                                  if (!value) {
                                    setEndDate("");
                                    return;
                                  }

                                  const year = value.getFullYear();
                                  const month = String(
                                    value.getMonth() + 1
                                  ).padStart(2, "0");
                                  const day = String(value.getDate()).padStart(
                                    2,
                                    "0"
                                  );

                                  setEndDate(`${year}-${month}-${day}`);
                                }}
                                style={{ width: 180 }}
                                placeholder="End Date"
                              />
                            </div>

                            {/* Reset */}
                            <button
                              onClick={() => {
                                setFilterParticulars([]);
                                setStartDate("");
                                setEndDate("");
                              }}
                              className="px-5 py-2 bg-gray-200 hover:bg-gray-300 rounded-md font-medium transition"
                            >
                              Reset
                            </button>
                            <button
                              onClick={handleDownloadPDF}
                              className="px-5 py-2 bg-red-600 hover:bg-red-700 text-white rounded-md font-medium transition"
                            >
                              Download PDF
                            </button>
                          </div>

                          <table className="w-full table-auto divide-y divide-slate-200">
                            <thead className="bg-slate-50 sticky top-[65px] z-10">
                              <tr>
                                <th className="px-2 py-3 text-xs font-bold text-left">
                                  S.No
                                </th>
                                <th className="px-3 py-3 text-xs font-bold text-left">
                                  Voucher Date
                                </th>

                                {/* ✅ NEW COLUMN */}
                                <th className="px-3 py-3 text-xs font-bold text-left">
                                  Voucher Type
                                </th>

                                <th className="px-2 py-3 text-xs font-bold text-left">
                                  Particular
                                </th>
                                <th className="px-2 py-3 text-xs font-bold text-center">
                                  Type
                                </th>
                                <th className="px-3 py-3 text-xs font-bold text-right">
                                  Amount
                                </th>
                                <th className="px-2 py-3 text-xs font-bold text-right">
                                  Actions
                                </th>
                              </tr>
                            </thead>
                            <tbody className="bg-white divide-y divide-slate-100">
                              {filteredEntries.length > 0 ? (
                                filteredEntries.map((item) => {
                                  const formattedDate = item.voucher_date
                                    ? new Date(
                                        item.voucher_date.split("T")[0]
                                      ).toLocaleDateString("en-GB", {
                                        day: "2-digit",
                                        month: "short",
                                        year: "numeric",
                                      })
                                    : "-";

                                  return (
                                    <tr
                                      key={item.sno}
                                      className="hover:bg-slate-50"
                                    >
                                      <td className="px-2 py-3 whitespace-nowrap text-sm font-medium">
                                        {item.sno}
                                      </td>
                                      <td className="px-3 py-3 whitespace-nowrap text-sm">
                                        {formattedDate}
                                      </td>
                                      {/* ✅ Voucher Type Column */}
                                      <td className="px-3 py-3 whitespace-nowrap text-sm font-semibold">
                                        <span className="px-2 py-1 bg-gold-100 text-gold-800 rounded text-xs font-bold">
                                          {item.voucher_type || "-"}
                                        </span>
                                      </td>
                                      <td className="px-2 py-3 whitespace-nowrap text-sm font-semibold">
                                        {item.particular}
                                      </td>
                                      <td className="px-2 py-3 text-center whitespace-nowrap">
                                        <span
                                          className={`px-2 py-1 rounded text-xs font-bold ${
                                            item.cr_dr?.toLowerCase() === "dr"
                                              ? "bg-rose-50 text-rose-600"
                                              : "bg-emerald-50 text-emerald-600"
                                          }`}
                                        >
                                          {item.cr_dr}
                                        </span>
                                      </td>
                                      <td className="px-3 py-3 text-right font-bold whitespace-nowrap">
                                        {Number(item.amount).toLocaleString(
                                          "en-IN",
                                          {
                                            minimumFractionDigits: 2,
                                          }
                                        )}
                                      </td>
                                      <td className="px-2 py-3 text-right whitespace-nowrap">
                                        <div className="flex justify-end items-center gap-3">
                                          {["LOAN", "PAYMENT"].includes(
                                            item.voucher_type
                                          ) ? (
                                            // 🔒 SHOW INDICATOR
                                            <div className="flex items-center gap-1 text-gray-400 text-sm">
                                              <span title="Auto-generated entry (cannot edit/delete)">
                                                🔒
                                              </span>
                                            </div>
                                          ) : (
                                            // ✅ NORMAL BUTTONS
                                            <>
                                              <button
                                                onClick={() => handleEdit(item)}
                                                className="transition-colors duration-200 text-amber-600 hover:text-amber-700"
                                                title="Edit item"
                                              >
                                                <Pencil
                                                  size={18}
                                                  strokeWidth={2}
                                                />
                                              </button>

                                              <button
                                                onClick={() =>
                                                  handleDelete(item.sno)
                                                }
                                                className="transition-colors duration-200 text-rose-600 hover:text-rose-800"
                                                title="Delete item"
                                              >
                                                <Trash2
                                                  size={18}
                                                  strokeWidth={2}
                                                />
                                              </button>
                                            </>
                                          )}
                                        </div>
                                      </td>
                                    </tr>
                                  );
                                })
                              ) : (
                                <tr>
                                  <td
                                    colSpan="6"
                                    className="text-center py-16 text-slate-500"
                                  >
                                    <div className="flex flex-col items-center">
                                      <p className="text-sm font-semibold">
                                        No Data Found
                                      </p>
                                      <p className="text-xs text-slate-400 mt-1">
                                        Try changing filter criteria
                                      </p>
                                    </div>
                                  </td>
                                </tr>
                              )}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    </div>

                    {/* Footer */}
                    <div className="vex-formfoot">
                      <div className="flex flex-wrap justify-end gap-3">
                        <button
                          onClick={
                            editSno ? handleUpdateVoucher : handleSaveVoucher
                          }
                          className="vex-btn vex-btn-primary"
                        >
                          {editSno ? "Update Voucher" : "Save Voucher"}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* RIGHT SIDE LEDGER LIST */}
                <div className="vex-col-ledger">
                  <div className="vex-card flex flex-col" style={{ maxHeight: "100%" }}>
                    <div className="vex-card-head">
                      <div>
                        <h2>Ledger Directory</h2>
                        <span className="vex-sub">Pick an account to post against</span>
                      </div>
                      <span className="vex-ledger-group" style={{ background: "var(--vex-gold-soft)", color: "var(--vex-gold)" }}>
                        Quick Pick
                      </span>
                    </div>

                    <div className="px-4 py-3" style={{ borderBottom: "1px solid var(--vex-line)" }}>
                      <div className="relative group">
                        <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                          <svg
                            className="h-4 w-4 text-slate-400 group-focus-within:text-gold-600 transition-colors"
                            fill="none"
                            viewBox="0 0 24 24"
                            stroke="currentColor"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth="2"
                              d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                            />
                          </svg>
                        </div>
                        <input
                          type="text"
                          placeholder="Search ledger by name or group..."
                          value={searchTerm}
                          onChange={(e) => setSearchTerm(e.target.value)}
                          className="vex-input"
                          style={{ paddingLeft: "40px" }}
                        />
                      </div>
                    </div>

                    <div className="flex-1 overflow-y-auto overflow-x-hidden ledger-scroll vex-palette-list" style={{ padding: "8px" }}>
                      {filteredLedgers.length > 0 ? (
                        filteredLedgers.map((ledger, idx) => (
                          <div
                            key={ledger.ledgercode || idx}
                            onClick={() => handleLedgerSelect(ledger)}
                            role="button"
                            tabIndex={0}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" || e.key === " ") {
                                e.preventDefault();
                                handleLedgerSelect(ledger);
                              }
                            }}
                            className={`vex-ledger-row ${
                              selectedLedger?.ledgercode === ledger.ledgercode
                                ? "active"
                                : ""
                            }`}
                          >
                            <div style={{ minWidth: 0 }}>
                              <div className="vex-ledger-name" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                                {ledger.ledger_name}
                              </div>
                              {ledger.nature_of_group && (
                                <div style={{ fontSize: "0.72rem", color: "var(--vex-ink-3)", marginTop: "2px" }}>
                                  {ledger.nature_of_group}
                                </div>
                              )}
                            </div>
                            <span className="vex-ledger-group">
                              {ledger.group_name}
                            </span>
                          </div>
                        ))
                      ) : (
                        <div className="flex flex-col items-center" style={{ padding: "48px 16px" }}>
                          <div className="p-3 bg-slate-50 rounded-full mb-3">
                            <svg className="w-6 h-6 text-slate-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" />
                            </svg>
                          </div>
                          <p className="text-sm font-medium text-slate-500">No ledgers found</p>
                          <p className="text-xs text-slate-400 mt-1">Try adjusting your search terms</p>
                        </div>
                      )}
                    </div>

                    <div className="px-5 py-3 border-t border-slate-100 bg-white">
                      <p className="text-[11px] text-slate-400 font-medium">
                        Showing{" "}
                        <span className="text-slate-700">
                          {filteredLedgers.length}
                        </span>{" "}
                        results
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </>
          )}

          {activePage === "balancesheet" && <BalanceSheet />}
        </main>
      </div>

      {/* Custom Scrollbar Style */}
      <style>
        {`
    .ledger-scroll::-webkit-scrollbar { width: 8px; }
    .ledger-scroll::-webkit-scrollbar-track { background: #f1f5f9; }
    .ledger-scroll::-webkit-scrollbar-thumb { background: #c89a3a; border-radius: 10px; }
    .ledger-scroll::-webkit-scrollbar-thumb:hover { background: #641b2b; }
    .ledger-scroll { scrollbar-width: thin; scrollbar-color: #c89a3a #f7f5f6; }

    /* === REQUIRED FIELD VALIDATION ON BLUR === */
    input[required]:invalid,
    select[required]:invalid,
    textarea[required]:invalid {
      border-color: #ef4444 !important;
      background-color: #fef2f2 !important;
    }

    input[required]:invalid:focus,
    select[required]:invalid:focus,
    textarea[required]:invalid:focus {
      border-color: #ef4444 !important;
      box-shadow: 0 0 0 3px rgba(239, 68, 68, 0.15) !important;
    }
  `}
      </style>
    </div>
  );
}

export default Accounts;

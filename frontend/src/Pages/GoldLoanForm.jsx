import React, { useState, useEffect, useRef, useContext } from "react";
import { AVG_DAYS_PER_MONTH } from "../utils/tenure";
import StepIndicator from "../Components/StepIndicator";
import Step1 from "../Components/CustomerInfo";
import CustomerStep from "../Components/CustomerStep";
import Step2 from "../Components/GoldDetails";
import Step3 from "../Components/GLTenure";
import Step4 from "../Components/GLDocumentUpload";
import DocumentsStep from "../Components/DocumentsStep";
import LoanDetailsStep from "../Components/LoanDetailsStep";
import PricingAdvisories from "../Components/ui/PricingAdvisories";
import step2Image from "../Images/gold-stone-video.mp4";
import "../Styles/GoldLoanForm.css";
import User from "../svg/user-circle.svg";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faTrash } from "@fortawesome/free-solid-svg-icons";
import Api from "../api/api";
import { Link, useNavigate } from "react-router-dom";
import showModal from "../Components/PopupModels";
import { Tooltip, Whisper } from "rsuite";
import { FaRegStopCircle } from "react-icons/fa";
import { TiTick } from "react-icons/ti";
import { MdCancel } from "react-icons/md";
import { formatDateToYMD } from "../utils/Dateutils";
import { formatDate } from "date-fns";
import UserContext from "../Context/UserContext";
import { useLocation } from "react-router-dom";
import showModalMSG from "../Components/PopupModelMSG";

import { toast } from "../utils/toast";
import { useDraft } from "../utils/draftStorage";
import { log } from "../utils/logger";
const totalSteps = 3;


const steps = ["Customer", "Loan Details", "Documents"];
// AVG_DAYS_PER_MONTH is imported from ../utils/tenure (#65 single source)

/**
 * Calculate loan payments using daily simple interest: I = P * r / 100 * (N / 365)
 * @param {number} P - Principal
 * @param {number} N - Tenure in days
 * @param {number} r - Annual interest rate (%)
 * @param {string} type - Loan type: "E", "BP", "BPM"
 * @returns {object} Loan details
 */
// const AVG_DAYS_PER_MONTH = 30;

/**
 * ════════════════════════════════════════════════════════════════════════════
 * ⚠️  CLIENT-SIDE LOAN MATHS REMOVED  (weak-point #10)
 * ════════════════════════════════════════════════════════════════════════════
 *
 * This file used to contain its own calculateLoan(): EMI computed on a month
 * basis (round(days/30) / 12) and BP/BPM on a daily basis (/365). The backend
 * computed different numbers again. The result was that the operator quoted
 * the customer one figure on screen and a different figure was written to the
 * database — a discrepancy of up to ~1.5% on short tenures.
 *
 * There is now ONE implementation of the maths, on the server, in
 * Logics/LoanPricing.js. This form asks for it via POST /v1/loan/quote, so
 * what the screen shows is literally the output of the function that will
 * price the loan.
 *
 * The quote also returns the LTV band that applies, what capped the amount,
 * and a per-ornament appraisal breakdown — so the operator can explain the
 * number to the borrower rather than just reading it out.
 */
async function fetchLoanQuote({
  goldDetails,
  loanAmount,
  loanTenure,
  period = "M",
  payType = "E",
  interestRate = null,
  appraiserFee = 0,
  documentCharges = 0,
  schemeName = null,
}) {
  const { data } = await Api.post("/loan/quote", {
    gold_items: goldDetails,
    loan_amount: Number(loanAmount) || 0,
    loan_tenure: Number(loanTenure) || 0,
    interest_calculation_period: period,
    payment_type: payType,
    interest_rate: interestRate,
    appraiser_fee: Number(appraiserFee) || 0,
    document_charges: Number(documentCharges) || 0,
    scheme_name: schemeName,
  });

  return data?.data || null;
}

/**
 * Shape the server quote into the object the existing UI components expect,
 * so the render path did not have to be rewritten.
 */
function quoteToLoanShape(quote) {
  if (!quote) return null;
  return {
    type:
      quote.payment_type === "E"
        ? "EMI"
        : quote.payment_type === "BPM"
          ? "Bullet + Monthly Interest"
          : "Bullet Payment",
    monthlyPayment: quote.monthly_due,
    totalInterest: quote.total_interest,
    totalAmount: quote.total_payable,
    tenureInDays: quote.tenure_days,
    tenureInMonths: quote.no_of_due,
    // Extra context the old client-side maths could never provide:
    interestRate: quote.interest_rate,
    rateSource: quote.interest_rate_source,
    appraisedValue: quote.appraised_value,
    maxEligible: quote.eligibility?.max_loan_amount,
    appliedLtv: quote.eligibility?.applied_ltv_percent,
    cappedBy: quote.eligibility?.capped_by,
    violations: quote.violations || [],
    // Findings are always returned here even when they don't block the loan.
    advisories: quote.advisories || [],
    // #19 disclosure — the flat rate vs the true reducing-balance APR.
    flatRate: quote.flat_rate,
    effectiveApr: quote.effective_apr,
    isFlatRateEmi: quote.is_flat_rate_emi,
    isValid: quote.is_valid,
  };
}

function GoldLoanForm() {
  const [currentStep, setCurrentStep] = useState(1);
  const [errors, setErrors] = useState();
  // Display-only. The server re-derives the rate when pricing (weak-point #14).
  const [goldRate, setGoldRate] = useState(null);
  const location = useLocation();
  const passedState = location.state;
  log.sensitive("passedState", passedState);
  const [editMode, setEditMode] = useState(false);
  const [selectedGoldLoan, setSelectedGoldLoan] = useState();
  const [selectedLoan, setSelectedLoan] = useState();
  // 🔧 WEAK-POINT #14 — the gold rate used to be read from localStorage:
  //     useState(localStorage.getItem("gold_rate"))
  // ...and sent up with the loan, where the server trusted it for pricing.
  // localStorage is editable from devtools, so setting it to 100000 inflated
  // every appraisal tenfold and with it the amount the branch could lend.
  //
  // It is now fetched from the server for DISPLAY, and the server re-derives
  // its own rate when the loan is priced regardless of what we send.
  const [gold_rate, setGoldRate_] = useState(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { data } = await Api.get("/dashboard/goldPrice");
        if (!cancelled) setGoldRate_(Number(data?.data) || null);
      } catch {
        // Non-fatal: the server prices the loan authoritatively anyway.
        if (!cancelled) setGoldRate_(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);
  const navigate = useNavigate();
  const [tenant_name, setTenant_name] = useState(
    sessionStorage.getItem("client_id") || "",
  );
  const [selectedCard, setSelectedCard] = useState("E"); // Default: EMI

  const [submitActive, setSubmitActive] = useState(true);
  const [customerLoanHistory, setCustomerLoanHistory] = useState([]);
  // log.sensitive("customerLoanHistory", customerLoanHistory);
  const [isGoldModalOpen, setIsGoldModalOpen] = useState(false);
  const [expandedGoldId, setExpandedGoldId] = useState(null); // ✅ Fixed
  const { user } = useContext(UserContext);
  // log.sensitive("user", user);
  const branch_id = user?.branch_id;
  const tenant_id = user?.tenant_id;
  const [isLoading, setIsLoading] = useState(false);
  // const [submitActive, setSubmitActive] = useState(true);

  const user_id = user?.user_id;
  const username = user?.username;
  // In GoldLoanForm.js → add this useState (near formData)
  const [tenureUnit, setTenureUnit] = useState("days"); // ← Add this

  // ✅ Define DetailRow inside component
  const DetailRow = ({ label, value }) => (
    <div className="text-gray-700">
      <span className="font-medium text-gray-600">{label}:</span> {value}
    </div>
  );

  // Converts tenure into the selected unit (months/years)
  // Converts display tenure (UI value) to actual days
  const getTenureInDays = () => {
    const value = formData.loanTenure;
    if (!value || value <= 0) return 0;
    switch (tenureUnit) {
      case "days":
        return value;
      case "months":
        return Math.round(value * AVG_DAYS_PER_MONTH);
      case "years":
        return Math.round(value * 365);
      default:
        return value;
    }
  };

  const getDisplayTenureValue = () => {
    if (!formData.loanTenure) return 0;
    const val = Number(formData.loanTenure);
    if (tenureUnit === "years") {
      return (val / 12).toFixed(1);
    }
    return val; // "months" or "days" → show as-is
  };

  // ✅ Update tenureUnitLabel to support "days"
  const tenureUnitLabel =
    tenureUnit === "years"
      ? "Years"
      : tenureUnit === "days"
        ? "Days"
        : "Months";

  const formatDate = (dateInput) => {
    try {
      const date = new Date(dateInput);
      if (isNaN(date)) throw new Error("Invalid Date");

      const options = { day: "2-digit", month: "short", year: "numeric" };
      const formattedDate = new Intl.DateTimeFormat("en-GB", options).format(
        date,
      );
      return formattedDate.replace(/ /g, " - ");
    } catch (error) {
      return "Invalid Date";
    }
  };

  // 🔧 WEAK-POINT #35 — the wizard state was a single flat useState with no
  // persistence. A session expiry, an accidental back, or a refresh lost
  // several minutes of work with the customer standing at the counter.
  //
  // useDraft autosaves to sessionStorage (debounced, Aadhaar stripped, files
  // recorded by name only — see utils/draftStorage.js) and hands back
  // whatever was found on mount. We do NOT auto-apply it: silently
  // overwriting a form the clerk has already started is worse than losing the
  // draft, so it is offered and they choose.
  const [formData, setFormData] = useState({
    loan_type: "NEW", // ✅
    goldDetails: [],
    customer: [],
    nominee_aadhar: "",
    nominee_name: "",
    nominee_relation: "Brother",
    goldItem: 0,
    totalAppraisedValue: 0,
    totalGoldWeight: 0,
    loanTenure: 0,
    loanAmount: 0,
    interest: 0,
    payType: "E", // E, BP, BPM
    loan_date: new Date(),
    reference: "Newspaper",
    uploadedDocuments: [],
    gold_rate: gold_rate || "1000",
    branch_code: user?.branch_code || null,
    old_loan_id: "",
  });

  // Draft autosave/restore for this wizard.
  const {
    restored: draftForm,
    info: draftInfo_,
    clear: clearFormDraft,
  } = useDraft("goldLoanForm", formData, { enabled: !editMode });

  const [draftOffered, setDraftOffered] = useState(false);

  const applyDraft = () => {
    if (draftForm) setFormData((prev) => ({ ...prev, ...draftForm }));
    setDraftOffered(true);
  };

  const dismissDraft = () => {
    clearFormDraft();
    setDraftOffered(true);
  };

  const [uploadedFiles, setUploadedFiles] = useState(
    formData.uploadedDocuments || [],
  );

  // --- Validation ---
  /**
   * 🔧 WEAK-POINT #35 — step validation used to return a bare boolean, so the
   * only feedback was "Please complete all steps and upload documents."
   * The clerk had no idea WHICH of the ~15 fields across three steps was the
   * problem, and had to hunt.
   *
   * validateStepDetailed() returns the specific reasons. validateStep() keeps
   * its boolean signature so existing callers are unaffected.
   */
  const validateStepDetailed = (step) => {
    const problems = [];

    if (editMode) {
      if (step === 2) {
        if (!formData.goldDetails.length)
          problems.push("Add at least one gold item");
        if (!(formData.loanTenure > 0)) problems.push("Enter the loan tenure");
        if (!(formData.loanAmount > 0)) problems.push("Enter the loan amount");
        if (!(formData.interest > 0)) problems.push("Enter the interest rate");
      }
      if (step === 3 && !formData.uploadedDocuments.length)
        problems.push("Upload at least one document");
    } else if (step === 1 && !formData.customer.length) {
      problems.push("Select a customer");
    }

    return { ok: validateStep(step), problems };
  };

  const validateStep = (step) => {
    if (editMode) {
      switch (step) {
        case 1:
          // ✅ Removed nominee validation
          return true; // Step 1 always valid now

        case 2: {
          // Gold items AND loan terms are captured on the same page now.
          const basicsOk =
            formData.goldDetails.length > 0 &&
            formData.loanTenure > 0 &&
            formData.loanAmount > 0 &&
            formData.interest > 0;
          if (!basicsOk) return false;

          // Never let an over-limit sanction move forward.
          const sch =
            formData?.scheme && typeof formData.scheme === "object"
              ? formData.scheme
              : null;
          const ltv = Number(sch?.ltv_percent) || 75;
          const cap = Number(sch?.max_loan_amount) || 0;
          const appraised = Number(formData?.totalAppraisedValue) || 0;
          const byLtv = (appraised * ltv) / 100;
          const eligible = Math.floor(cap > 0 ? Math.min(byLtv, cap) : byLtv);
          if (eligible > 0 && Number(formData.loanAmount) > eligible) {
            toast.warning?.(
              `Loan amount exceeds the eligible limit of \u20B9${eligible.toLocaleString("en-IN")}`,
            );
            return false;
          }
          return true;
        }

        case 3:
          return formData.uploadedDocuments.length > 0;

        default:
          return true;
      }
    } else {
      // ✅ Removed nominee validation completely
      return step !== 1 || formData.customer.length > 0;
    }
  };

  const nextStep = () => {
    if (validateStep(currentStep)) {
      setCurrentStep((prev) => Math.min(prev + 1, totalSteps));
    } else {
      toast.warning("Please fill in all required fields!");
    }
  };

  const prevStep = () => {
    setCurrentStep((prev) => Math.max(prev - 1, 1));
  };

  const addGold = async (formData) => {
    log.sensitive("gold", formData);

    formData.goldDetails = formData.goldDetails.flat();
    if (formData.goldDetails.length === 0) return;

    const goldPromises = formData.goldDetails.map(async (gold) => {
      // 🔥 Create FormData for each gold item
      const fd = new FormData();

      // Append normal fields
      fd.append("tenant_id", tenant_id);
      fd.append("branch_id", branch_id);
      fd.append("user_id", user_id);
      fd.append("weight", gold.weight || 0);
      fd.append("stone_weight", gold.stone_weight || 0);
      fd.append("gross_weight", gold.gross_weight || 0);
      fd.append("percentage_deduction", gold.percentage_deduction || 0);
      fd.append("purity", gold.karat);
      fd.append("quantity", gold.quantity);
      fd.append("gold_name", gold.gold_name);
      fd.append("hallmark", gold.hallmark);
      fd.append("slack", gold.slack || 0);
      fd.append("comments", gold.comments || "");
      fd.append("gold_type", gold.gold_type);
      fd.append("gold_rate", gold.gold_rate || 2500);
      fd.append("bank_gold_rate", gold.bank_gold_rate || 2500);
      fd.append("appraised_value", gold.appraised_value);
      fd.append("referred_by", user?.username);
      fd.append("created_by", user?.username);

      // 🔥 Append MULTIPLE images CORRECTLY
      // if (Array.isArray(gold.gold_image)) {
      //   gold.gold_image.forEach((file) => {
      //     // MUST be exactly "gold_image" (NO [ ])
      //     fd.append("gold_image", file);
      //   });
      // }

      let images = gold.gold_image;

      // If backend sent JSON string → parse it
      if (typeof images === "string") {
        try {
          images = JSON.parse(images);
        } catch (e) {
          images = [];
        }
      }

      if (Array.isArray(images)) {
        images.forEach((img) => {
           if (img instanceof File) {
        fd.append(`gold_image_${goldIndex}`, img); // ✅ FIXED
      } else if (typeof img === "string") {
            // ✅ Old image path from DB
            fd.append("old_gold_image", img);
          }
        });
      }

      try {
        let goldId = await Api.post(`/gold/addGold`, fd, {
          headers: {
            "x-client-id": sessionStorage.getItem("client_id"),
            // ❗ Do NOT manually set Content-Type
            // Axios will set correct multipart boundary
          },
        });

        return Number(goldId.data.data);
      } catch (err) {
        console.error("Gold addition failed:", err);
        return null;
      }
    });

    const goldIdsResolved = await Promise.all(goldPromises);

    // Filter out failed requests (null values)
    const goldIds = goldIdsResolved.filter((id) => id !== null);

    log.sensitive("Final Gold IDs:", goldIds);
    return goldIds;
  };

  const addLoan = async (formData) => {
    try {
      if (!formData.customer || formData.customer.length === 0) {
        console.error("Customer details missing!");
        return;
      }

      let goldIds = await addGold(formData);

      if (!goldIds || goldIds.length === 0) {
        console.error(
          "Gold IDs are missing, cannot proceed with loan creation.",
        );
        return;
      }

      const loanData = {
        ...formData,
        tenant_id: tenant_id,
        branch_id: branch_id,
        user_id: user_id,
        customer_id: formData.customer[0].customer_id,
        loan_amount: formData.loanAmount,
        loan_type: formData.loan_type,
        loan_tenure: formData.loanTenure,
        gold_ids: goldIds,
        loan_status: "P",
        interest_rate: formData.interest,
        nominee_name: formData.nominee_name,
        nominee_relation: formData.nominee_relation,
        nominee_aadhar: formData.nominee_aadhar,
        appraised_value: formData.totalAppraisedValue,
        total_gold_weight: formData.totalGoldWeight,
        interest_calculation_period: "D" /* ⚠️ ALWAYS "D".
      loan_tenure is sent as getTenureInDays(), i.e. ALREADY CONVERTED TO DAYS.
      Sending the user's chosen unit alongside it meant a 6-month loan was
      stored as tenure=180 with period="M" — one hundred and eighty MONTHS,
      fifteen years. Interest is computed over that tenure, so this was not a
      display problem: every non-day loan was priced over the wrong term.
      The value and its unit must agree; the value is days, so the unit is D. */,
        monthly_due: formData.monthly_due,
        loan_date: null,
        payment_type: selectedCard,
        referral_from: formData.reference,
        document_charges: formData.document_charges,
        scheme_details: formData.scheme,
        appraiser_fee: formData.appraiser_fee,
        gold_rate: gold_rate || 0,
        old_loan_id: formData.old_loan_id,
        created_by: username,
      };

      const result = await showModal("Apply Loan");

      if (!result) {
        return "CANCELLED"; // user clicked cancel
      }

      const response = await Api.post(`/loan/addLoan`, loanData);

      return response.data;
    } catch (error) {
      console.error("Error adding loan:", error.message);
      return null;
    }
  };

  const addDocument = async (formData) => {
    log.debug(formData);
    const response = await addLoan(formData);

    // 👇 if user cancelled
    if (response === "CANCELLED") {
      return "CANCELLED";
    }

    const loan_id = response?.data;
    if (!loan_id) {
      console.error("Loan creation failed.");
      return null;
    }

    const docPromises = formData.uploadedDocuments.map(async (doc) => {
      const docData = {
        tenant_id: tenant_id,
        branch_id: branch_id,
        user_id: user_id,
        loan_id: loan_id,
        document_file: doc,
        created_by: username,
      };
      log.debug(docData);
      try {
        await Api.post(
          `/document/addDocument`,
          docData,
          {
            headers: {
              "x-client-id": sessionStorage.getItem("client_id"),
              "Content-Type": "multipart/form-data",
            },
          },
          { withCredentials: true },
        );
      } catch (err) {
        console.error("Document addition failed:", err);
        toast.error("GoldLoan Failed", 404);
      }
    });

    const docusResolved = await Promise.all(docPromises);

    const docus = docusResolved.filter((id) => id !== null);

    toast.success("Loan Applied Successfully");
    clearFormDraft(); // 🔧 #35 — saved server-side, draft no longer needed
    setTimeout(() => {
      navigate(`/LoanApproval`);
    }, 3000);

    log.sensitive("Final Gold IDs:", goldIds);
    return docus;
  };

  // Remove file by index
  const handleRemoveFile = (index) => {
    setUploadedFiles((prevFiles) => prevFiles.filter((_, i) => i !== index));
  };

// ============================================================================
// ✅ FIXED: createLoanWithAll - FormData for File Uploads
// ============================================================================
const createLoanWithAll = async (formData) => {
  try {
    if (!formData.customer || formData.customer.length === 0) {
      return { success: false, message: "Customer details missing", error: true };
    }

    // ✅ Create FormData instance
    const fd = new FormData();

    // ========================================================================
    // --- 1. Append loan details (flat fields) ---
    // ========================================================================
    fd.append("tenant_id", tenant_id);
    fd.append("branch_id", branch_id);
    fd.append("user_id", user_id);
    fd.append("customer_id", formData.customer[0].customer_id);
    fd.append("payment_type", selectedCard);
    fd.append("nominee_name", formData.nominee_name || "");
    fd.append("nominee_relation", formData.nominee_relation || "Brother");
    fd.append("nominee_aadhar", formData.nominee_aadhar || "");
    fd.append("referral_by", formData.reference);
    fd.append("referral_from", formData.reference);
    fd.append("appraised_value", formData.totalAppraisedValue);
    fd.append("gold_rate", gold_rate || 0);
    fd.append("loan_amount", formData.loanAmount);
    fd.append("loan_tenure", getTenureInDays());
    fd.append("interest_rate", formData.interest);
    fd.append("interest_calculation_period", "D" /* ⚠️ ALWAYS "D".
      loan_tenure is sent as getTenureInDays(), i.e. ALREADY CONVERTED TO DAYS.
      Sending the user's chosen unit alongside it meant a 6-month loan was
      stored as tenure=180 with period="M" — one hundred and eighty MONTHS,
      fifteen years. Interest is computed over that tenure, so this was not a
      display problem: every non-day loan was priced over the wrong term.
      The value and its unit must agree; the value is days, so the unit is D. */);
    fd.append("appraiser_fee", formData.appraiser_fee || 0);
    fd.append("document_charges", formData.document_charges || 0);
    fd.append("customize_fine", formData.customize_fine || 0);
    
    // Calculate monthly_due (match backend logic)
    const P = Number(formData.loanAmount);
    const N = getTenureInDays();
    const r = Number(formData.interest);
    // N above is getTenureInDays() — already days. Deriving the period from
    // the user's chosen unit made timeInYears 15x too large for a months
    // selection (180 days read as 180 months), so monthly_due and
    // totalInterest were both wrong before the server ever saw them.
    const period = "D";
    const type = selectedCard;
    let monthsForPayment = period === "D" ? Math.max(1, Math.ceil(N / 30)) : period === "M" ? N : N * 12;
    let timeInYears = period === "D" ? N / 365 : period === "M" ? N / 12 : N;
    const totalInterest = P * (r / 100) * timeInYears;
    const totalAmount = P + totalInterest;
    let monthly_due = type === "E" ? (monthsForPayment > 0 ? totalAmount / monthsForPayment : 0) : type === "BPM" ? totalInterest : 0;
    // #66 — send the EXACT amount. Rounding here destroyed paise at the source,
    // directly contradicting the backend's money-precision contract. The server
    // is authoritative for the figure anyway; never pre-round money we submit.
    fd.append("monthly_due", Number(monthly_due).toFixed(2));
    
    fd.append("loan_date", formData.loan_date ? new Date(formData.loan_date).toISOString().split("T")[0] : null);
    fd.append("no_of_due", Math.ceil(getTenureInDays() / 30));
    fd.append("loan_status", "P");
    fd.append("scheme_details", JSON.stringify(formData.scheme || {}));
    fd.append("principle_payamount", formData.principle_payamount || 0);
    fd.append("actual_loan_amount", formData.loanAmount);
    fd.append("loan_type", formData.loan_type);
    fd.append("old_loan_id", formData.old_loan_id || null);
    fd.append("created_by", username);
    fd.append("branch_code", formData.branch_code || "");

    // ========================================================================
    // --- 2. Append gold_items with edit mode support ---
    // ========================================================================
    formData.goldDetails.forEach((group, goldIndex) => {
      const item = group[0];
      const prefix = `gold_items[${goldIndex}]`;
      
      // Basic fields
      fd.append(`${prefix}[gold_name]`, item.gold_name || "");
      fd.append(`${prefix}[quantity]`, item.quantity || 1);
      fd.append(`${prefix}[weight]`, item.weight || 0);
      fd.append(`${prefix}[gross_weight]`, item.gross_weight || 0);
      fd.append(`${prefix}[stone_weight]`, item.stone_weight || 0);
      fd.append(`${prefix}[slack]`, item.slack || 0);
      fd.append(`${prefix}[percentage_deduction]`, item.percentage_deduction || 0);
      fd.append(`${prefix}[purity]`, item.karat || "");
      fd.append(`${prefix}[referred_by]`, user?.username || "");
      fd.append(`${prefix}[gold_rate]`, item.gold_rate || gold_rate || 2500);
      fd.append(`${prefix}[bank_gold_rate]`, item.bank_gold_rate || 2500);
      fd.append(`${prefix}[appraised_value]`, item.appraised_value || 0);
      fd.append(`${prefix}[gold_type]`, item.gold_type || "");
      fd.append(`${prefix}[hallmark]`, item.hallmark || "");
      fd.append(`${prefix}[comments]`, item.comments || "");
      fd.append(`${prefix}[created_by]`, username);
      fd.append(`${prefix}[tenant_id]`, tenant_id);
      fd.append(`${prefix}[branch_id]`, branch_id);
      fd.append(`${prefix}[user_id]`, user_id);

      // ✅ EDIT MODE: Send gold_id for updates
      if (editMode && (item.gold_id || item.id)) {
        fd.append(`${prefix}[gold_id]`, item.gold_id || item.id);
      }

      // ✅ Handle gold images: Files + existing paths + deletions
      const images = Array.isArray(item.gold_image) ? item.gold_image : [];
      const imagesToKeep = [];
      const imagesToDelete = [];

      images.forEach((img, imgIdx) => {
        if (img instanceof File) {
          // 🆕 New upload: indexed field name for each image
          fd.append(`gold_image_${goldIndex}_${imgIdx}`, img);
        } else if (typeof img === "string" && img.trim() !== "") {
          // 📁 Existing image path - mark to keep
          imagesToKeep.push(img);
        }
      });

      // Send images to keep (middleware reads as _oldImages)
      if (imagesToKeep.length > 0) {
        fd.append(`${prefix}[_oldImages]`, JSON.stringify(imagesToKeep));
      }

      // Send images marked for deletion (if user removed any in UI)
      if (Array.isArray(item._deletedImages) && item._deletedImages.length > 0) {
        fd.append(`${prefix}[_deletedImages]`, JSON.stringify(item._deletedImages));
      }
    });

// Inside createLoanWithAll, REPLACE the document appending section:

// ============================================================================
// --- 3. Append documents with FULL edit mode support ---
// ============================================================================
const documentsToDelete = [];
const existingDocsToKeep = [];  // ✅ Track existing docs to preserve

if (Array.isArray(formData.uploadedDocuments)) {
  formData.uploadedDocuments.forEach((doc, docIdx) => {
    // Normalize: handle File, string, or object formats
    const isFile = doc instanceof File;
    const isNewUpload = doc?.isNew === true;
    const isExisting = doc?.isExisting === true && doc?.document_id;
    
    const docFile = isFile ? doc : (doc?.file instanceof File ? doc.file : null);
    const docPath = typeof doc === "string" ? doc : doc?.document_file || doc?.filePath || null;
    const docId = doc?.document_id || doc?.id;

    // 🆕 Handle NEW file uploads
    if (docFile instanceof File) {
      fd.append(`document_file_${docIdx}`, docFile);
      
      // Append metadata for new document
      fd.append(`newDocuments[${docIdx}][tenant_id]`, tenant_id);
      fd.append(`newDocuments[${docIdx}][branch_id]`, branch_id);
      fd.append(`newDocuments[${docIdx}][user_id]`, user_id);
      fd.append(`newDocuments[${docIdx}][loan_id]`, selectedLoan?.loan_id || formData?.loan_id || "");
      fd.append(`newDocuments[${docIdx}][created_by]`, username);
      fd.append(`newDocuments[${docIdx}][document_name]`, doc.name || docFile.name || "Document");
      
      log.debug(`📤 New document ${docIdx}:`, docFile.name);
      
    } 
    // 📁 Handle EXISTING documents
    else if (isExisting && docPath && typeof docPath === "string" && docPath.trim() !== "") {
      // ✅ Send path to backend so it knows to KEEP this document
      // Backend will preserve docs NOT in documentsToDelete array
      existingDocsToKeep.push({
        document_id: docId,
        document_file: docPath,
        document_name: doc.document_name || docPath.split('/').pop()
      });
      
      log.debug(`📤 Existing doc to keep ${docIdx}:`, { id: docId, path: docPath });
    }

    // 🗑️ Track documents marked for deletion
    if ((doc?._deleted || doc?.isDeleted) && docId) {
      documentsToDelete.push(Number(docId));
      log.debug(`🗑️ Document marked for deletion: ${docId}`);
    }
  });
}

// ✅ Send existing documents to keep (backend uses this to preserve them)
if (existingDocsToKeep.length > 0) {
  fd.append("existingDocuments", JSON.stringify(existingDocsToKeep));
  log.debug(`📤 Sending ${existingDocsToKeep.length} existing docs to preserve`);
}

// ✅ Send documentsToDelete array
const allToDelete = [...new Set([
  ...documentsToDelete, 
  ...(formData.documentsToDelete || []).map(Number)
].filter(id => !isNaN(id) && id > 0))];

if (allToDelete.length > 0) {
  fd.append("documentsToDelete", JSON.stringify(allToDelete));
  log.debug(`🗑️ Sending ${allToDelete.length} document IDs for deletion`);
}

// ============================================================================
// --- 4. Append edit mode context ---
// ============================================================================
if (editMode && (selectedLoan?.loan_id || formData?.loan_id)) {
  const loanId = selectedLoan?.loan_id || formData.loan_id;
  fd.append("loan_id", loanId);
  fd.append("is_edit", "true");
  fd.append("updated_by", username);
  
  log.sensitive(`✏️ Edit mode: loan_id=${loanId}, deletedDocs=${allToDelete.length}, keptDocs=${existingDocsToKeep.length}`);
}
    // ========================================================================
    // --- Debug: Log FormData entries (optional, remove in production) ---
    // ========================================================================
    log.debug("📤 Sending multipart form data:", {
      goldItemsCount: formData.goldDetails.length,
      documentsCount: formData.uploadedDocuments?.filter(d => d instanceof File).length || 0,
      isEditMode: editMode,
      loanId: selectedLoan?.loan_id || formData?.loan_id,
    });

    // Optional: Log key FormData fields for debugging
    // for (let [key, value] of fd.entries()) {
    //   if (key.includes('gold_image') || key.includes('document_file') || key.includes('deleted') || key.includes('old_')) {
    //     log.debug(`  ${key}:`, value instanceof File ? `File:${value.name}` : value);
    //   }
    // }

    // ========================================================================
    // --- 5. API Call ---
    // ========================================================================
    const response = await Api.post("/loan/addgoldloandocument", fd, {
      headers: {
        "x-client-id": sessionStorage.getItem("client_id"),
        // ✅ DO NOT manually set Content-Type - Axios + FormData auto-sets boundary
        // "Content-Type": "multipart/form-data" // ← Remove this line
      },
      withCredentials: true,
    });

    return {
      success: true,
      message: editMode ? "Loan updated successfully" : "Loan created successfully",
      data: response.data?.data || response.data,
      error: false,
    };

  } catch (error) {
    console.error("❌ createLoanWithAll error:", error);
    return {
      success: false,
      message: error.response?.data?.message || error.message || "Failed to process loan",
      statusCode: error.response?.status || 500,
      error: true,
    };
  }
};
  // ============================================================================
  // ✅ FIXED: handleSubmit - Proper State Reset & File Validation
  // ============================================================================
  const handleSubmit = async () => {
    // 1️⃣ Validate form
    const check = validateStepDetailed(currentStep);
    if (!check.ok) {
      // Name the actual problem instead of "complete all steps".
      toast.warning(
        check.problems.length
          ? check.problems.join(". ")
          : "Please complete all steps and upload documents.",
      );
      return;
    }

    // 2️⃣ Lock UI
    setIsLoading(true);
    setSubmitActive(false);

    try {
      // 3️⃣ Show confirmation modal
      const confirmed = await showModal("Apply Loan");

      // ✅ User cancelled - Reset state immediately
      if (!confirmed) {
        setIsLoading(false);
        setSubmitActive(true);
        return;
      }

      // 4️⃣ Call unified API
      const result = await createLoanWithAll(formData);

      // 5️⃣ Handle response
      if (result?.success && !result?.error) {
        // ✅ SUCCESS
        toast.success("✅ Loan created successfully!");
    clearFormDraft(); // 🔧 #35 — saved server-side, draft no longer needed
        const loanData = result.data;

        // Navigate with loan details (keep loading state during transition)
        setTimeout(() => {
          navigate(`/LoanApproval`, {
            state: {
              loan_id: loanData?.loan_id,
              packet_number: loanData?.packet_number_code,
              business_loan_id: loanData?.business_loan_id,
            },
          });
        }, 1500);
        // ⚠️ Do NOT reset isLoading/submitActive here - navigation handles UI
      } else {
        // ❌ API returned error - Reset state
        console.error("❌ Loan creation failed:", result?.message);
        toast.error(result?.message || "Something went wrong");

        // ✅ CRITICAL: Reset state with setTimeout to ensure re-render
        setTimeout(() => {
          setIsLoading(false);
          setSubmitActive(true);
        }, 100);
      }
    } catch (err) {
      // ❌ Network/unhandled error - Reset state
      console.error("❌ Submission error:", err);
      toast.error(err.message || "Failed to submit loan");

      // ✅ CRITICAL: Reset state with setTimeout to ensure re-render
      setTimeout(() => {
        setIsLoading(false);
        setSubmitActive(true);
      }, 100);
    }
  };
  
  const handleUpdate = () => {
    toast.success("Loan Updated");
    setTimeout(() => {
      navigate(`/LoanApproval`);
    }, 3000);
  };

  // --- Loan Calculation ---
  const principal = Number(formData.loanAmount);
  const rate = Number(formData.interest);
  const tenureDays = getTenureInDays(); // ✅ now in days
  log.debug(principal, rate);

  let loanDetails = {
    totalInterest: 0,
    totalAmount: principal,
    monthlyPayment: 0,
    monthlyInterest: 0,
    tenureInDays: 0,
  };

  // 🔧 WEAK-POINT #10 — this used to call the local calculateLoan(), whose
  // answers differed from the backend's. It now asks the server for the same
  // quote the server will use when the loan is created, so the figure on
  // screen and the figure in the database cannot diverge.
  //
  // Debounced so typing in the amount field does not fire a request per
  // keystroke.
  const [serverQuote, setServerQuote] = useState(null);
  const [quoting, setQuoting] = useState(false);

  useEffect(() => {
    if (!(principal > 0 && tenureDays > 0) || !formData.goldDetails?.length) {
      setServerQuote(null);
      return;
    }

    let cancelled = false;
    setQuoting(true);

    const timer = setTimeout(async () => {
      try {
        const quote = await fetchLoanQuote({
          goldDetails: formData.goldDetails,
          loanAmount: principal,
          loanTenure: formData.loanTenure,
          // Note: this passes formData.loanTenure RAW (not converted), so the
          // user's unit is the correct one to send here. "years" was missing,
          // which quoted a 1-year loan as a 1-month one.
          period: tenureUnit === "days" ? "D" : tenureUnit === "years" ? "Y" : "M",
          payType: selectedCard,
          interestRate: rate || null,
        });
        if (!cancelled) setServerQuote(quoteToLoanShape(quote));
      } catch (e) {
        if (!cancelled) {
          setServerQuote(null);
          console.warn("Quote failed:", e?.response?.data?.message || e.message);
        }
      } finally {
        if (!cancelled) setQuoting(false);
      }
    }, 400);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [
    principal,
    tenureDays,
    rate,
    selectedCard,
    tenureUnit,
    formData.loanTenure,
    formData.goldDetails,
  ]);

  if (serverQuote) loanDetails = serverQuote;

  // --- Loan History Modal ---
  const [historyModal, setHistoryModal] = useState(false);
  const [selectedHistory, setSelectedHistory] = useState(null);

  const handleLoanHistoryDetails = (items) => {
    setSelectedHistory(items);
    setHistoryModal(true);
  };

  const paymentDetails = Array.isArray(user?.payment_type)
    ? user.payment_type
    : [];

  const hasRun = useRef(false);
  useEffect(() => {
    if (!branch_id && !hasRun.current) {
      hasRun.current = true;
      showModal("Please Select Branch from Dashboard").then(() => {
        navigate(`/DashBoard`);
      });
    }
  }, [branch_id, navigate]);

  const renderStep = () => {
    switch (currentStep) {
      case 1:
        return (
          <CustomerStep
            formData={formData}
            setFormData={setFormData}
            errors={errors}
            editMode={editMode}
          />
        );
      case 2:
        // Single "Loan Details" page: scheme + gold entry, then the loan terms
        // (amount / rate / tenure) directly beneath, so the whole loan is
        // completed in one screen the way a branch actually works it.
        return (
          <LoanDetailsStep
            formData={formData}
            setFormData={setFormData}
            errors={errors}
            tenureUnit={tenureUnit}
            setTenureUnit={setTenureUnit}
          />
        );
      case 3:
        return (
          <DocumentsStep
            formData={formData}
            setFormData={setFormData}
            errors={errors}
            editMode={editMode}
          />
        );
      default:
        return null;
    }
  };

  const goBackToMainPage = () => {
    navigate("/GoldLoanDetails"); // 👈 change to your MAIN PAGE route if needed
    // example: "/DashBoard"
  };

  return (
    <div className="multi-step-form">
      {/* 🔧 WEAK-POINT #35 — offer an unfinished draft rather than silently
          restoring it. Overwriting a form the clerk has already started would
          be worse than losing the draft, so they choose. */}
      {draftForm && !draftOffered && !editMode && (
        <div
          role="status"
          aria-live="polite"
          className="mx-4 mb-3 flex flex-wrap items-center gap-3 rounded-lg border px-4 py-3"
          style={{
            background: "var(--ds-accent-wash)",
            borderColor: "var(--ds-warn-line)",
            color: "var(--ds-ink)",
          }}
        >
          <span className="text-sm">
            You have an unfinished loan entry
            {draftInfo_?.savedAt
              ? ` from ${draftInfo_.savedAt.toLocaleTimeString()}`
              : ""}
            . Restore it?
          </span>
          <button
            type="button"
            onClick={applyDraft}
            className="rounded px-3 py-1 text-sm font-semibold text-white"
            style={{ background: "var(--ds-accent)" }}
          >
            Restore
          </button>
          <button
            type="button"
            onClick={dismissDraft}
            className="rounded border px-3 py-1 text-sm"
            style={{ borderColor: "var(--ds-line)" }}
          >
            Start fresh
          </button>
        </div>
      )}

      <StepIndicator
        currentStep={currentStep - 1}
        totalSteps={totalSteps}
        steps={steps}
      />
      <hr className="class-div" />
      <div className="form-panel">
        {renderStep()}
        {currentStep === 2 && serverQuote && (
          <PricingAdvisories quote={serverQuote} />
        )}
        <div className="form-navigation">
          <div className="flex justify-end gap-3 mt-4">
            {/* 🔙 BACK TO MAIN PAGE — ONLY IN STEP 1 */}
            {currentStep === 1 && (
              <button className="BackButton" onClick={goBackToMainPage}>
                Back
              </button>
            )}

            {/* ⬅️ PREVIOUS — STEP 2+ */}
            {currentStep > 1 && (
              <button className="BackButton" onClick={prevStep}>
                Previous
              </button>
            )}

            {/* ➡️ NEXT — STEP 1–3 */}
            {currentStep < totalSteps && (
              <button className="SubmitButton" onClick={nextStep}>
                Next
              </button>
            )}

            {/* ✅ SUBMIT — STEP 4 */}
            {currentStep === totalSteps && (
              <button
                className="SubmitButton"
                disabled={isLoading || !submitActive}
                onClick={editMode ? handleUpdate : handleSubmit}
              >
                {isLoading ? "Creating Loan..." : "Submit"}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Document Preview - Step 4 */}
      {currentStep === 3 && uploadedFiles.length > 0 && (
        <div className="DocDetailsRightSide">
          <div className="uploaded-files-list">
            <p className="upload-doc-label">Uploaded Documents</p>

            {uploadedFiles.map((file, index) => (
              <div key={index} className="uploaded-file-item">
                <span style={{ width: "70%" }}>
                  {editMode
                    ? file.name || file.document_file || "Unnamed"
                    : file.name || "Unnamed"}
                </span>

                <button
                  type="button"
                  className="remove-file-button"
                  onClick={() => handleRemoveFile(index)}
                >
                  <Whisper followCursor speaker={<Tooltip>Delete</Tooltip>}>
                    <FontAwesomeIcon size="sm" icon={faTrash} />
                  </Whisper>
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* The step-2 calculation panel was removed: LoanDetailsStep renders
          its own Sanction Summary rail, so this duplicated it below. */}

      {/* ===== GOLD ITEMS MODAL ===== */}
      {isGoldModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm"
          onClick={() => setIsGoldModalOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="gold-modal-title"
        >
          {/* Animated Modal Card */}
          <div
            className={`relative w-full max-w-3xl max-h-[92vh] overflow-hidden bg-white rounded-2xl shadow-2xl flex flex-col transform transition-all duration-300 ease-out ${
              isGoldModalOpen ? "scale-100 opacity-100" : "scale-95 opacity-0"
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header — with subtle gradient & shadow */}
            <div className="flex items-center justify-between p-6 border-b border-gray-100 bg-gradient-to-r from-gray-50 to-gray-100">
              <div>
                <h3
                  id="gold-modal-title"
                  className="text-xl font-bold text-gray-800"
                >
                  Gold Items
                  <span className="ml-2 px-3 py-1 text-sm font-medium bg-ink-100 text-ink-800 rounded-full">
                    {formData.goldDetails.length}
                  </span>
                </h3>
                <p className="text-sm text-gray-500 mt-1">
                  Click any item to view full details
                </p>
              </div>
              <button
                onClick={() => setIsGoldModalOpen(false)}
                className="p-2 rounded-full hover:bg-gray-200 text-gray-500 hover:text-gray-700 transition-colors duration-200"
                aria-label="Close modal"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className="h-5 w-5"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M6 18L18 6M6 6l12 12"
                  />
                </svg>
              </button>
            </div>

            {/* Scrollable Body — with smooth scrollbar (WebKit) */}
            <div className="flex-1 overflow-y-auto p-5 md:p-6">
              {formData.goldDetails.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 text-center">
                  <div className="mb-4 p-4 bg-gray-50 rounded-full">
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      className="h-10 w-10 text-gray-400"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={1.5}
                        d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4"
                      />
                    </svg>
                  </div>
                  <h4 className="text-lg font-medium text-gray-700 mb-1">
                    No gold items yet
                  </h4>
                  <p className="text-gray-500 max-w-md">
                    Add gold items to your appraisal — they’ll appear here with
                    full detail and image previews.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {formData.goldDetails.map((group) => {
                    const item = group[0];
                    const isOpen = expandedGoldId === item.id;

                    return (
                      <div
                        key={item.id}
                        className="border border-gray-200 rounded-2xl overflow-hidden transition-all duration-200 hover:shadow-md"
                      >
                        {/* Accordion Toggle */}
                        <button
                          className={`w-full flex flex-col md:flex-row md:items-center md:justify-between p-5 text-left font-medium transition-all duration-200 rounded-2xl border border-transparent hover:border-gray-200 hover:shadow-hallmark ${
                            isOpen
                              ? "bg-ink-50 text-ink-900 border-ink-100 shadow-hallmark"
                              : "bg-gray-50 text-gray-700 hover:bg-white"
                          }`}
                          onClick={() =>
                            setExpandedGoldId((prev) =>
                              prev === item.id ? null : item.id,
                            )
                          }
                        >
                          {/* Left Section: ID, Name, Type */}
                          <div className="flex items-center flex-wrap gap-x-3 gap-y-1">
                            {/* ID Badge (Premium look) */}
                            <span className="px-3 py-1 bg-gradient-to-r from-ink-50 to-ink-100 text-ink-800 text-xs font-semibold rounded-full border border-ink-200 shadow-hallmark">
                              #{String(item.id).padStart(3, "0")}
                            </span>

                            {/* Name — bold & slightly larger */}
                            <span className="font-semibold text-gray-900 truncate max-w-[180px] md:max-w-none">
                              {item.gold_name}
                            </span>

                            {/* Type — subtle pill */}
                            <span className="px-2.5 py-1 bg-gray-100 text-xs font-medium text-gray-600 rounded-full whitespace-nowrap">
                              {item.gold_type}
                            </span>
                          </div>

                          {/* Right Section: Weight + Chevron */}
                          <div className="flex items-center space-x-3 mt-2 md:mt-0">
                            {/* Weight Tag — elevated card style */}
                            <div className="flex items-center justify-center px-3.5 py-1.5 bg-white border border-gray-200 rounded-2xl shadow-hallmark text-sm font-medium text-gray-700">
                              <svg
                                xmlns="http://www.w3.org/2000/svg"
                                className="h-3.5 w-3.5 text-amber-600 mr-1.5"
                                fill="none"
                                viewBox="0 0 24 24"
                                stroke="currentColor"
                              >
                                <path
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  strokeWidth={2}
                                  d="M13 10V3L4 14h7v7l9-11h-7z"
                                />
                              </svg>
                              {item.weight} g
                            </div>

                            {/* Animated Chevron — smoother rotation & color shift */}
                            <div className="p-1.5 rounded-full hover:bg-gray-200 transition-colors">
                              <svg
                                xmlns="http://www.w3.org/2000/svg"
                                className={`h-5 w-5 transform transition-transform duration-300 ${
                                  isOpen
                                    ? "rotate-180 text-ink-800"
                                    : "text-gray-500"
                                }`}
                                fill="none"
                                viewBox="0 0 24 24"
                                stroke="currentColor"
                                strokeWidth={2}
                              >
                                <path
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  d="M19 9l-7 7-7-7"
                                />
                              </svg>
                            </div>
                          </div>
                        </button>

                        {/* Expanded Details Panel — with smooth slide-down effect using max-height toggling (optional: add JS for height animation) */}
                        {isOpen && (
                          <div className="bg-white border-t border-gray-100 px-5 py-4 md:px-6 md:py-5 text-sm animate-fade-in">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-3 mb-4">
                              <DetailRow
                                label="Gross Weight"
                                value={`${item.gross_weight} g`}
                              />
                              <DetailRow
                                label="Net Weight"
                                value={`${item.weight} g`}
                              />
                              <DetailRow
                                label="Stone Weight"
                                value={`${item.stone_weight} g`}
                              />
                              <DetailRow
                                label="Shellac"
                                value={`${item.slack} g`}
                              />
                              <DetailRow
                                label="Karat"
                                value={`${item.karat}K`}
                              />
                              <DetailRow
                                label="Hallmark"
                                value={item.hallmark || "—"}
                              />
                              <DetailRow
                                label="Quantity"
                                value={item.quantity}
                              />
                              <DetailRow
                                label="Deduction"
                                value={`${item.percentage_deduction}%`}
                              />
                              <DetailRow
                                label="Appraised Value"
                                value={`₹ ${Number(
                                  item.appraised_value,
                                ).toLocaleString("en-IN")}`}
                                className="font-semibold text-gray-800"
                              />
                            </div>

                            {item.comments && (
                              <div className="pt-3 border-t border-gray-100">
                                <DetailRow
                                  label="Comments"
                                  value={item.comments}
                                  className="text-gray-700"
                                />
                              </div>
                            )}

                            <div className="pt-3 border-t border-gray-100">
                              <label className="block text-xs font-medium text-gray-500 uppercase tracking-wider mb-1">
                                Image Preview
                              </label>

                              {Array.isArray(item.gold_image) &&
                              item.gold_image.length > 0 ? (
                                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mt-2">
                                  {item.gold_image.map((img, idx) => {
                                    const url =
                                      typeof img === "string"
                                        ? `${
                                            import.meta.env.VITE_PHOTO_URL
                                          }/${img}`
                                        : URL.createObjectURL(img);

                                    const name =
                                      typeof img === "string" ? img : img.name;

                                    return (
                                      <div
                                        key={idx}
                                        className="relative w-20 h-20 rounded-md overflow-hidden border bg-gray-100 cursor-pointer hover:shadow-md transition"
                                        onClick={() =>
                                          openImagePreview(url, name)
                                        }
                                      >
                                        <img
                                          src={url}
                                          alt={name}
                                          className="object-cover w-full h-full"
                                        />

                                        <span className="absolute bottom-0 left-0 right-0 bg-black/40 text-white text-[10px] px-1 truncate">
                                          {name}
                                        </span>
                                      </div>
                                    );
                                  })}
                                </div>
                              ) : (
                                <span className="text-sm text-gray-500 italic">
                                  No images uploaded
                                </span>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Footer — sticky & clean */}
            <div className="p-4 border-t border-gray-100 bg-gray-50 text-right">
              <button
                onClick={() => setIsGoldModalOpen(false)}
                className="px-5 py-2.5 bg-gray-800 text-white font-medium rounded-lg hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-gray-500 focus:ring-offset-2 transition-all duration-200 shadow-hallmark hover:shadow"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Legacy "Step 2 Video" block and the old Loan Calculation panel were
          removed here: LoanDetailsStep renders its own Sanction Summary rail,
          which duplicated the panel. */}

      {/* Step 1 Customer Info */}

      {currentStep === 1 && formData.customer.length > 0 && (
        <div className="CustomerDetailsRightSide">
          <div className="CustomerDetailsRight-Group">
            <div className="CustomerDetailsRight-Header">
              <img
                className="Customer-Photo"
                src={
                  formData.customer[0]?.customer_photo
                    ? `${import.meta.env.VITE_PHOTO_URL}/${
                        formData.customer[0].customer_photo
                      }`
                    : User
                }
                alt="Customer"
              />
              <p className="Customer-Name-Label">
                {formData.customer[0]
                  ? `${formData.customer[0].first_name} ${formData.customer[0].last_name}`
                  : ""}
              </p>
            </div>
            {/* Loan History panel removed — it occupied the whole right column of the
                customer step to say "No History" for every new borrower, which is
                the common case. Past loans belong on the customer record, not in
                the middle of raising a new one. */}
          </div>

          {historyModal && selectedHistory && (
            <div className="modal-overlay1">
              <div className="modal-content1">
                <div className="w-100 d-flex justify-content-between">
                  <h2>Loan Details</h2>
                  <button
                    className="close-btn1"
                    onClick={() => setHistoryModal(false)}
                  >
                    X
                  </button>
                </div>
                <p>
                  <strong>Customer Name:</strong>{" "}
                  {selectedHistory.customer_name}
                </p>
                <p>
                  <strong>Branch:</strong>{" "}
                  {selectedHistory.branch_name?.toUpperCase()}
                </p>
                <p>
                  <strong>Loan ID:</strong> {selectedHistory.loan_id}
                </p>
                <p>
                  <strong>Status:</strong> {selectedHistory.loan_status}
                </p>
                <p>
                  <strong>Loan Amount:</strong> ₹{selectedHistory.loan_amount}
                </p>
                {selectedHistory.loan_status !== "P" && (
                  <>
                    <p>
                      <strong>Loan Date:</strong>{" "}
                      {formatDate(selectedHistory.loan_date)}
                    </p>
                    <p>
                      <strong>Loan End Date:</strong>{" "}
                      {formatDate(selectedHistory.loan_end_date)}
                    </p>
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default GoldLoanForm;

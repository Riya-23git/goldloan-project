import { AVG_DAYS_PER_MONTH } from "../utils/tenure";
import React, {
  useContext,
  useEffect,
  useMemo,
  useState,
  useCallback,
} from "react";
import "../Styles/GLDocumentUpload.css";
import { Tooltip, Whisper } from "rsuite";
import DynamicModal from "./MasterModel";
import { DatePicker } from "rsuite";
import Api from "../api/api";
import html2canvas from "html2canvas";
import { jsPDF } from "jspdf";
import UserContext from "../Context/UserContext";

import { toast } from "../utils/toast";
import { log } from "../utils/logger";
// AVG_DAYS_PER_MONTH imported from ../utils/tenure (#65)

const UNIT_TO_PERIOD = {
  days: "D",
  months: "M",
  years: "Y",
};

const PERIOD_TO_UNIT = {
  D: "days",
  M: "months",
  Y: "years",
};

function GLDocumentUpload({
  formData,
  setFormData,
  errors,
  tenureUnit,
  setTenureUnit,
  deletedDocumentIds,
  setDeletedDocumentIds,
}) {
  const [isModalOpen, setIsModalOpen] = useState(false);
  // log.debug(tenureUnit,"Formdata");
  const [ReferralType, SetReferralType] = useState([]);
  const { user } = useContext(UserContext);

  const today = new Date();

  // === HELPERS ===
  const getTenureInDays = () => {
    const val = Number(formData.loanTenure);
    if (!val || val <= 0) return 0;
    const normalizedUnit = tenureUnit;
    switch (normalizedUnit) {
      case "days":
        return val;
      case "months":
        return Math.round(val * AVG_DAYS_PER_MONTH);
      case "years":
        return Math.round(val * 365);
      default:
        return val;
    }
  };

  const getDisplayTenureLabel = () => {
    const val = Number(formData.loanTenure) || 0;

    // ✅ Convert API unit → readable unit
    const unitMap = {
      days: "day",
      months: "month",
      years: "year",
    };
    // log.debug("Current tenureUnit:", tenureUnit);

    const baseUnit = unitMap[tenureUnit] || "month";
    const unit = val === 1 ? baseUnit : `${baseUnit}s`;

    return `${val} ${unit}`;
  };

  // === FETCH REFERRAL TYPES ===
  const fetchReferralType = async () => {
    try {
      const response = await Api.get(
        `${
          import.meta.env.VITE_BACKEND_URL
        }/statusTypeSub/getAllStatusTypeSubByStatusTypeAndTenantId/referral_by/${
          user?.tenant_id
        }`,
        {
          headers: {
            "x-client-id": sessionStorage.getItem("client_id"),
          },
        },
      );
      SetReferralType(response.data);
    } catch (error) {
      toast.error("Failed to load referral types");
    }
  };

  useEffect(() => {
    fetchReferralType();
  }, []);

  useEffect(() => {
    if (!formData?.loan) return;

    // ✅ Set tenure value
    setFormData((prev) => ({
      ...prev,
      loanTenure: formData.loan.loan_tenure,
    }));

    // ✅ Set tenure unit correctly
    const unit =
      PERIOD_TO_UNIT[formData.loan.interest_calculation_period] || "months";

    if (setTenureUnit) {
      setTenureUnit(unit);
    }
  }, [formData.loan]);

  // === MODAL SUBMIT ===
  const handleModalSubmit = async (data) => {
    const updatedDetails = { ...data, created_by: user?.username };
    try {
      const res = await Api.post(
        `${
          import.meta.env.VITE_BACKEND_URL
        }/statusTypeSub/addStatusTypeSub/referral_by/${user?.tenant_id}`,
        updatedDetails,
        {
          headers: {
            "x-client-id": sessionStorage.getItem("client_id"),
          },
        },
      );
      if (res.status === 200) {
        toast.success("Referral Added");
        fetchReferralType();
        setIsModalOpen(false);
      }
    } catch (error) {
      const msg = error.response?.data?.message || "Something went wrong";
      toast.error(msg);
    }
  };

  // === FILE UPLOAD ===
  const docuAllowedTypes = [
    "application/pdf",
    "image/jpeg",
    "image/jpg",
    "image/png",
  ];
  const docMaxSize = 5 * 1024 * 1024;

  const docValidation = (file) => {
    if (file.size > docMaxSize) {
      toast.warning("File size should not exceed 5MB");
      return false;
    }
    if (!docuAllowedTypes.includes(file.type)) {
      toast.warning("Only JPG, JPEG, PNG, and PDF formats are allowed");
      return false;
    }
    return true;
  };

  const handleFileChange = (e) => {
    const files = Array.from(e.target.files);
    const validFiles = files.filter(docValidation);
    if (validFiles.length === 0) return;

    setFormData((prev) => ({
      ...prev,
      uploadedDocuments: [
        ...(Array.isArray(prev.uploadedDocuments)
          ? prev.uploadedDocuments
          : []),
        ...validFiles,
      ],
    }));
  };

  // === INPUT HANDLERS ===
  const handleInputChange = (e) => {
    const { name, value } = e.target;
    if (value === "addNew") {
      setIsModalOpen(true);
    } else if (["document_charges", "appraiser_fee"].includes(name)) {
      setFormData((prev) => ({ ...prev, [name]: value }));
    } else if (name === "reference") {
      setFormData((prev) => ({ ...prev, [name]: value }));
    }
  };

  const handleDateChange = (value) => {
    setFormData((prev) => ({ ...prev, loan_date: value }));
  };

  // === ✅ CORE CALCULATION ===
  const {
    totalInterest,
    totalPayable,
    displayLabel,
    displayValue,
    receivedAmount,
    grandTotal,
  } = useMemo(() => {
    const P = Number(formData.loanAmount) || 0;
    const r = Number(formData.interest) || 0;
    const N = getTenureInDays();

    const DAYS_PER_MONTH = 30;
    const annualRate = r / 100;
    const dailyRate = annualRate / 365;

    const totalInterest = P * dailyRate * N;
    const totalPayable = P + totalInterest;

    let displayLabel = "";
    let displayValue = 0;
    const effectiveMonths = Math.max(1, Math.round(N / DAYS_PER_MONTH));

    switch (formData.payType) {
      case "E": {
        const emi = totalPayable / effectiveMonths;
        displayLabel = "Monthly EMI";
        displayValue = emi;
        break;
      }
      case "BP": {
        displayLabel = "Total Payable at End";
        displayValue = totalPayable;
        break;
      }
      case "BPM": {
        const months = Math.ceil(N / 30);
        const monthlyInterest = Math.ceil(totalInterest / months);
        displayLabel = "Monthly Interest";
        displayValue = monthlyInterest;
        break;
      }
      default:
        displayLabel = "—";
        displayValue = 0;
    }

    const docCharges = Number(formData.document_charges) || 0;
    const appraiserFee = Number(formData.appraiser_fee) || 0;
    const receivedAmount = P - (docCharges + appraiserFee);
    const grandTotal = totalPayable + docCharges + appraiserFee;

    return {
      totalInterest: +totalInterest.toFixed(2),
      totalPayable: +totalPayable.toFixed(2),
      displayLabel,
      displayValue: +displayValue.toFixed(2),
      receivedAmount: +receivedAmount.toFixed(2),
      grandTotal: +grandTotal.toFixed(2),
    };
  }, [
    formData.loanAmount,
    formData.interest,
    formData.loanTenure,
    formData.payType,
    formData.document_charges,
    formData.appraiser_fee,
    tenureUnit,
  ]);

  // ✅ Sync monthly_due AND tenureType for backend
  useEffect(() => {
    const normalizedUnit = tenureUnit;
    // log.debug("🔄tenureUnit:", normalizedUnit);
    setFormData((prev) => ({
      ...prev,
      monthly_due: displayValue,
      tenureType: UNIT_TO_PERIOD[normalizedUnit] || "M",
    }));
  }, [displayValue, tenureUnit, setFormData]);

  // === FLATTEN GOLD DETAILS ===
  const flatGoldDetails = useMemo(() => {
    const details = formData?.goldDetails || [];
    return (Array.isArray(details) ? details.flat(Infinity) : []).filter(
      (item) => item && typeof item === "object" && item.gold_name != null,
    );
  }, [formData.goldDetails]);

  const totalAppraisedValueFromForm = Number(formData.totalAppraisedValue) || 0;

  const canGenerateBill = Boolean(
    formData.customer?.[0] &&
    flatGoldDetails.length > 0 &&
    formData.loanAmount &&
    formData.loan_date,
  );

  // === PDF Generation ===
  const generateBillPDF = () => {
    const input = document.getElementById("gold-loan-bill-hidden");
    if (!input) {
      toast.warning("Bill template not found.");
      return;
    }

    const photoElement = input.querySelector('img[alt="Customer"]');
    let photoPromise = Promise.resolve();

    if (photoElement && photoElement.src) {
      photoPromise = new Promise((resolve) => {
        const img = new Image();
        img.crossOrigin = "anonymous";
        img.src = photoElement.src;
        img.onload = resolve;
        img.onerror = () => {
          console.warn(
            "Customer photo failed to load for PDF — using fallback.",
          );
          resolve();
        };
      });
    }

    photoPromise
      .then(() => {
        input.style.display = "block";
        return html2canvas(input, {
          scale: 1.2,
          useCORS: true,
          logging: false,
        });
      })
      .then((canvas) => {
        input.style.display = "none";
        const imgData = canvas.toDataURL("image/jpeg", 0.85);
        const pdf = new jsPDF("p", "mm", "a4");
        const width = pdf.internal.pageSize.getWidth();
        const height = (canvas.height * width) / canvas.width;
        pdf.addImage(imgData, "JPEG", 0, 0, width, Math.min(height, 290));
        const customerId = formData.customer?.[0]?.customer_id || "draft";
        pdf.save(`GoldLoan_Bill_${customerId}.pdf`);
      })
      .catch((err) => {
        console.error("PDF generation failed:", err);
        toast.error("Failed to generate bill PDF");
        if (input) input.style.display = "none";
      });
  };

  // === ✅ FIXED: Remove Document (with proper state handling) ===
  const removeDocument = useCallback(
    (index, doc_id) => {
      const docs = [...(formData.uploadedDocuments || [])];
      const removed = docs[index];

      // ✅ Track old document ID for deletion (outside setFormData to avoid stale state)
      if (removed && typeof removed !== "string" && removed.document_id) {
        // Use functional update to ensure we get latest state
        setDeletedDocumentIds((prevIds) => {
          const newIds = [...(prevIds || []), removed.document_id];

          return newIds;
        });
      }

      // Remove from display list
      docs.splice(index, 1);
      setFormData((prev) => ({
        ...prev,
        uploadedDocuments: docs,
      }));
    },
    [formData.uploadedDocuments, setFormData, setDeletedDocumentIds],
  );

  // —————————— RENDER ——————————
  return (
    <div className="gold-document-upload-main">
      <div className="gold-document-head">
        <p className="step-head-label">Documents</p>
      </div>

      <div className="gold-document-upload-section">
        <p className="gold-document-upload-labels">Upload Application Form</p>
        <Whisper followCursor speaker={<Tooltip>Upload Files</Tooltip>}>
          <label htmlFor="doc-uploads" className="gold-document-upload-button">
            <i className="bi bi-file-earmark-arrow-up"></i>
          </label>
        </Whisper>
        <input
          id="doc-uploads"
          style={{ display: "none" }}
          type="file"
          accept=".jpg,.jpeg,.png,.pdf"
          multiple
          onChange={handleFileChange}
        />

        {/* ✅ Show all documents (old + new) */}
        {Array.isArray(formData.uploadedDocuments) &&
          formData.uploadedDocuments.length > 0 && (
            <div className="mt-3">
              <p className="upload-doc-label">Uploaded Documents</p>
              <div className="d-flex flex-wrap gap-3">
                {formData.uploadedDocuments.map((doc, index) => {
                  const isOld = !(doc instanceof File);
                  const filePath = isOld
                    ? typeof doc === "string"
                      ? doc
                      : doc.document_file
                    : null;
                  const fileUrl = isOld
                    ? `${import.meta.env.VITE_PHOTO_URL}/${filePath}`
                    : URL.createObjectURL(doc);
                  const isPdf = isOld
                    ? doc.document_file?.toLowerCase().endsWith(".pdf")
                    : doc.type === "application/pdf";

                  return (
                    <div
                      key={isOld ? doc.document_id : doc.name || index}
                      className="border p-2 rounded position-relative"
                    >
                      {isPdf ? (
                        <div
                          style={{
                            width: "100px",
                            height: "100px",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            background: "#f3f4f6",
                            borderRadius: "6px",
                            fontSize: "12px",
                            fontWeight: "600",
                            color: "#dc2626",
                          }}
                        >
                          PDF
                        </div>
                      ) : (
                        <img
                          src={fileUrl}
                          alt="document"
                          style={{
                            width: "100px",
                            height: "100px",
                            objectFit: "cover",
                            borderRadius: "6px",
                          }}
                          onError={(e) => {
                            e.target.src = "/fallback-image.png";
                          }}
                        />
                      )}
                      <button
                        type="button"
                        onClick={() => removeDocument(index, doc.document_id)}
                        style={{
                          position: "absolute",
                          top: "-6px",
                          right: "-6px",
                          background: "red",
                          color: "white",
                          border: "none",
                          borderRadius: "50%",
                          width: "20px",
                          height: "20px",
                          cursor: "pointer",
                        }}
                      >
                        ×
                      </button>
                      <p style={{ fontSize: "11px", marginTop: "4px" }}>
                        {isOld ? "Old document" : "New file"}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
      </div>

      <div className="gold-document-upload-section">
        <p className="gold-document-upload-labels">
          Loan Date <span>*</span>
        </p>
        <DatePicker
          format="dd-MMM-yyyy"
          onChange={(value) => handleDateChange(value)}
          value={formData.loan_date ? new Date(formData.loan_date) : null}
          style={{ width: "200px" }}
          shouldDisableDate={(date) => date > today}
          name="loan_date"
        />
      </div>

      <DynamicModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Add New Reference"
        label1="Reference"
        label2="Reference Type"
        onSubmit={handleModalSubmit}
      />

      <div className="gold-document-head">
        <p className="step-head-label">Reference</p>
        <select
          className="reference-text"
          name="reference"
          value={formData?.reference || ""}
          onChange={handleInputChange}
        >
          {ReferralType.map((item) => (
            <option
              key={item.status_type_sub_ref}
              value={item.status_type_sub_ref}
            >
              {item.status_type_sub_ref}
            </option>
          ))}
          <option value="addNew">Add New</option>
        </select>
      </div>

      {/* ✅ Loan Calculation */}
      <div className="total-loan-tenure-cal-container mt-5">
        <div className="d-flex justify-content-between align-items-center mb-4">
          <p className="upload-doc-label m-0">Loan Calculation</p>
          <span
            className={`px-3 py-1 rounded-pill fw-bold text-white ${
              formData.payType === "E"
                ? "bg-emerald-600"
                : formData.payType === "BP"
                  ? "bg-orange-500"
                  : "bg-ink-800"
            }`}
            style={{ fontSize: "0.85rem" }}
          >
            {formData.payType === "E"
              ? "EMI"
              : formData.payType === "BP"
                ? "Bullet Payment"
                : "Bullet + Monthly Interest"}
          </span>
        </div>

        <div className="total-loan col-12 d-flex justify-content-around">
          <div className="total-loan-left col-6 d-flex flex-column justify-content-between">
            <div className="total-loan-cal-card d-flex justify-content-between col-10 my-1">
              <p className="total-loan-cal-labels">
                Total Gold Appraised Value
              </p>
              <p className="total-loan-cal-val fw-bold m-0">
                ₹{" "}
                {Math.round(Number(totalAppraisedValueFromForm)).toLocaleString(
                  "en-IN",
                )}
              </p>
            </div>
            <div className="total-loan-cal-card d-flex justify-content-between col-10 my-1">
              <p className="total-loan-cal-labels">Eligible Loan Amount</p>
              <p className="total-loan-cal-val fw-bold m-0">
                ₹{" "}
                {Math.round(Number(formData.loanAmount)).toLocaleString(
                  "en-IN",
                )}
              </p>
            </div>
            <div className="total-loan-cal-card d-flex justify-content-between col-10 my-1">
              <p className="total-loan-cal-labels">Interest Rate</p>
              <p className="total-loan-cal-val fw-bold m-0">
                {Number(formData.interest || 0).toFixed(2)} %
              </p>
            </div>
            <div className="total-loan-cal-card d-flex justify-content-between col-10 my-1">
              <p className="total-loan-cal-labels">Loan Tenure</p>
              <p className="total-loan-cal-val fw-bold text-emerald-700 m-0">
                {getDisplayTenureLabel()}
              </p>
            </div>
          </div>

          <div className="total-loan-right col-6 d-flex flex-column justify-content-between">
            <div className="total-loan-cal-card d-flex justify-content-between col-10">
              <p className="total-loan-cal-labels">{displayLabel}</p>
              <p className="total-loan-cal-val fw-bold m-0">
                ₹ {Math.round(Number(displayValue))}
              </p>
            </div>
            <div className="total-loan-cal-card d-flex justify-content-between col-10">
              <p className="total-loan-cal-labels">Document Charges (₹)</p>
              <input
                className="document-text"
                placeholder="0"
                type="text"
                name="document_charges"
                value={formData.document_charges ?? ""}
                onChange={handleInputChange}
                style={{ textAlign: "right" }}
              />
            </div>
            <div className="total-loan-cal-card d-flex justify-content-between my-1 col-10">
              <p className="total-loan-cal-labels">Sanctioned Loan Amount</p>
              <p className="total-loan-cal-val fw-bold text-emerald-700 m-0">
                ₹ {Math.round(Number(receivedAmount))}
              </p>
            </div>
            <div className="total-loan-cal-card d-flex justify-content-between col-10">
              <p className="total-loan-cal-labels">Grand Total Payable</p>
              <p className="total-loan-cal-val fw-bold text-ink-800 m-0">
                ₹ {Math.round(Number(grandTotal))}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default GLDocumentUpload;

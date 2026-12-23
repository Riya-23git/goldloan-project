import React, { useState, useEffect, useContext, useRef } from "react";
import "../Styles/GoldDetails.css";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faAdd,
  faCheck,
  faEdit,
  faRefresh,
  faTrash,
  faCamera,
  faImages,
  faExclamationCircle,
} from "@fortawesome/free-solid-svg-icons";
import { Tooltip, Whisper } from "rsuite";
import DynamicModal from "./MasterModel";
import Api from "../api/api";
import UserContext from "../Context/UserContext";
import CameraModal from "../Pages/CameraModal";

import { toast } from "../utils/toast";
import { dismissBackdrop, clickable } from "../utils/a11y";
function GoldDetails({ formData, setFormData, editMode, errors, nextStep }) {
  const [forms, setForms] = useState([]); // list of added items
  const [formId, setFormId] = useState(1);
  const currentUser = sessionStorage.getItem("username");
  const [GoldType, SetGoldType] = useState([]);
  const goldRateFromSession = parseFloat(localStorage.getItem("gold_rate")) || 0;
  const { user } = useContext(UserContext);

  // ---- Scheme context ------------------------------------------------------
  // Schemes must come from the tenant record, not the session user object:
  // `user.interest_schemes` is only present after Master Setup writes it back,
  // so relying on it left the dropdown empty on a fresh login.
  const [tenantSchemes, setTenantSchemes] = useState([]);
  const [schemesLoading, setSchemesLoading] = useState(false);

  useEffect(() => {
    if (!user?.tenant_id) return;
    let cancelled = false;

    const loadSchemes = async () => {
      try {
        setSchemesLoading(true);
        const res = await Api.get(
          `${import.meta.env.VITE_BACKEND_URL}/tenant/getTenant/${user.tenant_id}`,
          { withCredentials: true },
        );
        const raw = res?.data?.data?.interest_schemes;
        const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
        if (!cancelled) {
          setTenantSchemes(Array.isArray(parsed?.schemes) ? parsed.schemes : []);
        }
      } catch (err) {
        console.error("Failed to load interest schemes:", err);
        if (!cancelled) setTenantSchemes([]);
      } finally {
        if (!cancelled) setSchemesLoading(false);
      }
    };

    loadSchemes();
    return () => {
      cancelled = true;
    };
  }, [user?.tenant_id]);

  // Fall back to whatever the session user carries, in case the fetch fails.
  const availableSchemes = React.useMemo(() => {
    if (tenantSchemes.length) return tenantSchemes;
    try {
      const raw = user?.interest_schemes;
      const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
      return Array.isArray(parsed?.schemes) ? parsed.schemes : [];
    } catch (e) {
      return [];
    }
  }, [tenantSchemes, user?.interest_schemes]);

  // The scheme chosen for this loan (kept on formData so later steps reuse it).
  const selectedScheme = React.useMemo(() => {
    const chosen = formData?.scheme;
    if (!chosen) return null;
    const name = typeof chosen === "string" ? chosen : chosen.name;
    // Prefer the live tenant definition so edits to a scheme take effect.
    return (
      availableSchemes.find((s) => s.name === name) ||
      (typeof chosen === "object" ? chosen : null)
    );
  }, [formData?.scheme, availableSchemes]);

  const schemeLtv = Number(selectedScheme?.ltv_percent) || 75;
  const schemeMaxLoan = Number(selectedScheme?.max_loan_amount) || 0;
  const schemeMinLoan = Number(selectedScheme?.min_loan_amount) || 0;

  const [cameraOpen, setCameraOpen] = useState(false);

  // Single-item form state (gold_image is now an array)
  const [goldData, setgoldData] = useState({
    gold_name: "",
    gold_type: "",
    weight: "",
    karat: "",
    hallmark: "BIS",
    appraised_value: "",
    gold_image: [], // now an array
    comments: "",
    quantity: "", // user-entered total on first time only
    gross_weight: "",
    stone_weight: "",
    percentage_deduction: "", // Reduction field
    slack: "",
    bank_gold_rate: "",
  });

  // Field-level validation errors state
  const [validationErrors, setValidationErrors] = useState({});

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editingItemId, setEditingItemId] = useState(null);
  const [previewImage, setPreviewImage] = useState(null);
  const [previewAlt, setPreviewAlt] = useState("");
  const fileInputRefBack = useRef(null);
  const fileInputRefFront = useRef(null);
  const fileInputRefAny = useRef(null);
  const initializedRef = useRef(false);

  // remaining quantity after first add; null means not yet set (quantity not locked)
  const [remainingQty, setRemainingQty] = useState(null);

  // -------------------------
  // API: Gold types
  // -------------------------
  const handleModalSubmit = async (data) => {
    const updatedDetails = { ...data, created_by: currentUser };
    try {
      const response = await Api.post(
        `/statusTypeSub/addStatusTypeSub/gold_type/${user?.tenant_id}`,
        updatedDetails,
        {
          headers: {
            "x-client-id": sessionStorage.getItem("client_id"),
          },
        }
      );
      if (response.status === 200 || response.status === 201) {
        toast.success("Gold Type Added");
        fetchGoldType();
      }
    } catch (error) {
      const msg = error.response?.data?.message || "Failed to add gold type";
      toast.error(msg);
    }
  };

  const handleCameraCapture = (file) => {
    setgoldData((prev) => ({
      ...prev,
      gold_image: [...prev.gold_image, file],
    }));
    setCameraOpen(false);
  };

  const fetchGoldType = async () => {
    try {
      const response = await Api.get(
        `/statusTypeSub/getAllStatusTypeSubByStatusTypeAndTenantId/gold_type/${user?.tenant_id}`,
        {
          headers: {
            "x-client-id": sessionStorage.getItem("client_id"),
          },
        }
      );
      SetGoldType(response.data || []);
    } catch (error) {
      toast.error("Failed to load gold types");
    }
  };

  useEffect(() => {
    fetchGoldType();

    if (
      !initializedRef.current &&
      Array.isArray(formData?.goldDetails) &&
      formData.goldDetails.length > 0
    ) {
      const flattened = formData.goldDetails.flat();

      const normalized = flattened.map((item) => ({
        ...item,
        gold_image: Array.isArray(item.gold_image)
          ? item.gold_image
          : item.gold_image
          ? [item.gold_image]
          : [],
      }));

      setForms(normalized);

      const maxId = flattened.reduce(
        (m, it) => Math.max(m, Number(it.id || it.gold_id || 0)),
        0
      );
      setFormId(isFinite(maxId) ? maxId + 1 : flattened.length + 1);

      initializedRef.current = true; // ✅ prevent rerun
    }
  }, [formData?.goldDetails]);

  // -------------------------
  // Field Validation Helpers - Reduction & Image Required
  // -------------------------
  const validateAllFields = () => {
    const newErrors = {};

    if (!goldData.gold_name) newErrors.gold_name = "Gold Name is required";
    if (!goldData.gold_type) newErrors.gold_type = "Gold Type is required";
    if (!goldData.karat) newErrors.karat = "Karat is required";
    if (!goldData.gross_weight || parseFloat(goldData.gross_weight) <= 0)
      newErrors.gross_weight = "Gross Weight must be greater than 0";
    if (!goldData.bank_gold_rate || parseFloat(goldData.bank_gold_rate) <= 0)
      newErrors.bank_gold_rate = "Bank Rate is required and must be greater than 0";
    
    // ✅ Reduction is Required
    if (!goldData.percentage_deduction || parseFloat(goldData.percentage_deduction) < 0)
      newErrors.percentage_deduction = "Reduction is required";

    // ✅ At least one image is Required
    if (!Array.isArray(goldData.gold_image) || goldData.gold_image.length === 0)
      newErrors.gold_image = "At least one image is required (Capture Photo or Gallery)";

    setValidationErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const clearAllValidationErrors = () => {
    setValidationErrors({});
  };

  // -------------------------
  // Helpers: calculations
  // -------------------------
  const parseFloatSafe = (v) => {
    const n = parseFloat(v);
    return Number.isFinite(n) ? n : 0;
  };

  const calculateNetWeight = (source = goldData) => {
    const gross = parseFloatSafe(source.gross_weight);
    const stone = parseFloatSafe(source.stone_weight);
    const slack = parseFloatSafe(source.slack);
    const reduction = parseFloatSafe(source.percentage_deduction);

    if (gross <= 0) return 0;

    let net = gross - stone - slack;

    if (reduction > 0) {
      net -= reduction;
    }

    return Math.max(0, net);
  };

  // Valuation benchmark: RBI directs lenders to use 22-karat as the standard
  // reference, so the branch's per-gram rate is treated as a 22K rate.
  const RATE_BASIS_KARAT = 22;

  /**
   * Purity-adjusted appraisal.
   *
   * RBI requires valuation on the PURE GOLD CONTENT, not gross ornament
   * weight — deviations in assaying and net-weight assessment at sanction are
   * exactly what regulators have penalised lenders for.
   *
   *   value = net weight x (karat / 22) x rate per gram
   *
   * Expressed against the rate's own 22K basis, so a 22K ornament values at
   * net x rate (unchanged from before) while 18K correctly values lower.
   * If no karat is recorded, no discount is applied.
   */
  const calculateAppraisedValue = (source = goldData) => {
    const net = calculateNetWeight(source);
    const bankRate = parseFloatSafe(source.bank_gold_rate) || goldRateFromSession;
    const karat = parseFloatSafe(source.karat);
    const factor = karat > 0 ? karat / RATE_BASIS_KARAT : 1;
    return +(net * factor * bankRate).toFixed(2);
  };

  /** Pure gold equivalent in grams, for display on the appraisal summary. */
  const calculatePureGoldEquivalent = (source = goldData) => {
    const net = calculateNetWeight(source);
    const karat = parseFloatSafe(source.karat);
    if (karat <= 0) return net;
    return +(net * (karat / RATE_BASIS_KARAT)).toFixed(3);
  };

  // -------------------------
  // Input handling
  // -------------------------
  const handleInputChange = (e) => {
    const { name, value } = e.target;

    if (value === "addNew") {
      setIsModalOpen(true);
      return;
    }

    let updatedValue = value;

    switch (name) {
      case "bank_gold_rate":
      case "appraised_value":
        if (/^\d*\.?\d{0,2}$/.test(value) || value === "") updatedValue = value;
        else return;
        break;
      case "gross_weight":
      case "stone_weight":
      case "slack":
      case "percentage_deduction":
        if (/^\d*\.?\d{0,3}$/.test(value) || value === "") updatedValue = value;
        else return;
        break;
      case "quantity":
        if (/^\d*$/.test(value)) {
          updatedValue = value === "" ? "" : value;
        } else return;
        break;
      default:
        break;
    }

    setgoldData((prev) => ({ ...prev, [name]: updatedValue }));

    if (validationErrors[name]) {
      setValidationErrors((prev) => {
        const updated = { ...prev };
        delete updated[name];
        return updated;
      });
    }
  };

  // -------------------------
  // Photo handling (multiple images)
  // -------------------------
  const allowedTypes = ["image/jpeg", "image/jpg", "image/png"];
  const maxSize = import.meta.env.VITE_PHOTO_SIZE * 1024 * 1024;

  const photoValidation = (file) => {
    if (!file) return false;
    if (file.size > maxSize) {
      toast.warning("File size should not exceed 2MB");
      return true;
    }
    if (!allowedTypes.includes(file.type)) {
      toast.warning("Only JPG/JPEG/PNG images are allowed");
      return true;
    }
    return false;
  };

  const handlePhotoChange = (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;

    const validFiles = [];
    for (const f of files) {
      if (!photoValidation(f)) validFiles.push(f);
    }
    if (!validFiles.length) return;

    setgoldData((prev) => ({
      ...prev,
      gold_image: [...(prev.gold_image || []), ...validFiles],
    }));

    if (validationErrors.gold_image) {
      setValidationErrors((prev) => {
        const updated = { ...prev };
        delete updated.gold_image;
        return updated;
      });
    }

    e.target.value = "";
  };

  const handleRemoveImageFromCurrent = (index) => {
    setgoldData((prev) => {
      const arr = Array.isArray(prev.gold_image) ? [...prev.gold_image] : [];
      arr.splice(index, 1);
      return { ...prev, gold_image: arr };
    });
  };

// In GoldDetails.js - Update handleRemoveImageFromItem:

const handleRemoveImageFromItem = (itemId, imgIndex) => {
  const updated = forms.map((f) => {
    if ((f.gold_id || f.id) === itemId) {
      const arr = Array.isArray(f.gold_image) ? [...f.gold_image] : [];
      const removedImg = arr[imgIndex];
      
      // ✅ If removing an EXISTING image (string path), track for deletion
      if (typeof removedImg === "string" && removedImg.trim() !== "") {
        f._deletedImages = f._deletedImages || [];
        f._deletedImages.push(removedImg);
      }
      
      // Remove from array
      arr.splice(imgIndex, 1);
      return { ...f, gold_image: arr };
    }
    return f;
  });
  
  setForms(updated);
  updateParentData(updated);
};

// Also update the form loading useEffect to preserve _deletedImages:
useEffect(() => {
  if (
    !initializedRef.current &&
    Array.isArray(formData?.goldDetails) &&
    formData.goldDetails.length > 0
  ) {
    const flattened = formData.goldDetails.flat();
    const normalized = flattened.map((item) => ({
      ...item,
      gold_image: Array.isArray(item.gold_image)
        ? item.gold_image
        : item.gold_image ? [item.gold_image] : [],
      gold_id: item.gold_id || item.id || null,
      _deletedImages: [], // ✅ Initialize deletion tracker
      _oldImages: Array.isArray(item.gold_image) 
        ? item.gold_image.filter(img => typeof img === "string") 
        : [],
    }));
    setForms(normalized);
    // ... rest of init
    initializedRef.current = true;
  }
}, [formData?.goldDetails]);

  // -------------------------
  // Update Parent Data
  // -------------------------
  const updateParentData = (updatedForms) => {
    const totalGoldWeight = updatedForms.reduce(
      (sum, item) => sum + parseFloatSafe(item.weight),
      0
    );
    const totalAppraisedValue = updatedForms.reduce(
      (sum, item) => sum + parseFloatSafe(item.appraised_value),
      0
    );

    setFormData({
      ...formData,
      goldDetails: updatedForms.map((f) => [f]),
      goldItem: updatedForms.length,
      totalGoldWeight,
      totalAppraisedValue,
    });
  };

  // -------------------------
  // Add / Update Logic
  // -------------------------
  const handleAddForm = () => {
    if (isEditing) {
      handleUpdateForm();
      return;
    }

    const qtyEntered = parseInt(goldData.quantity || "1", 10) || 1;

    if (!validateAllFields()) {
      toast.warning("Please fill all required fields correctly.");
      return;
    }

    const netWeight = calculateNetWeight();
    const appraised = calculateAppraisedValue();

    const imagesForItem = Array.isArray(goldData.gold_image)
      ? [...goldData.gold_image]
      : [];

    const newItem = {
      ...goldData,
      id: formId,
      weight: netWeight.toFixed(3),
      appraised_value: (+appraised).toFixed(2),
      quantity: 1,
      gold_image: imagesForItem,
    };

    const updatedForms = [...forms, newItem];
    setForms(updatedForms);
    setFormId((prev) => prev + 1);

    updateParentData(updatedForms);
    clearAllValidationErrors();

    if (remainingQty === null) {
      const rem = Math.max(0, qtyEntered - 1);
      setRemainingQty(rem);

      if (rem === 0) {
        if (typeof nextStep === "function") nextStep();
        resetFormKeepRateAndType();
        return;
      }

      setgoldData((prev) => ({
        ...prev,
        gold_name: "Casting Items",
        weight: "",
        comments: "",
        gross_weight: "",
        stone_weight: "",
        percentage_deduction: "",
        slack: "",
        appraised_value: "",
        gold_image: [],
        quantity: String(rem),
      }));
    } else {
      const rem = Math.max(0, remainingQty - 1);
      setRemainingQty(rem);

      setgoldData((prev) => ({
        ...prev,
        gold_name: "Casting Items",
        weight: "",
        karat: prev.karat || "22",
        hallmark: prev.hallmark || "BIS",
        appraised_value: "",
        gold_image: [],
        comments: "",
        quantity: String(rem),
        gross_weight: "",
        stone_weight: "",
        percentage_deduction: "",
        slack: "",
        bank_gold_rate: prev.bank_gold_rate || "",
      }));

      if (rem === 0) {
        if (typeof nextStep === "function") nextStep();
        resetFormKeepRateAndType();
      }
    }
  };

  // ✅ FIXED UPDATE FUNCTION
  const handleUpdateForm = () => {
    clearAllValidationErrors();

    if (!validateAllFields()) {
      toast.warning("Please fill all required fields correctly.");
      return;
    }

    const netWeight = calculateNetWeight();
    const appraised = calculateAppraisedValue();

    const updatedItem = {
      ...goldData,
      gold_id: editingItemId,
      weight: netWeight.toFixed(3),
      appraised_value: (+appraised).toFixed(2),
      quantity: 1,
      gold_image: Array.isArray(goldData.gold_image) ? [...goldData.gold_image] : [],
      updated_by: user?.username || currentUser,
    };

    const updatedForms = forms.map((form) =>
      (form.gold_id || form.id) === editingItemId ? updatedItem : form
    );

    setForms(updatedForms);
    updateParentData(updatedForms);

    setTimeout(() => {
      resetForm();
    }, 10);
  };

  const handleDeleteForm = (id) => {
    const updatedForms = forms.filter(
      (form) => (form.gold_id || form.id) !== id
    );
    setForms(updatedForms);
    updateParentData(updatedForms);
  };

  const handleEditForm = (id) => {
    const formToEdit = forms.find((form) => (form.gold_id || form.id) === id);
    if (!formToEdit) return;

    const matchedGoldType =
      GoldType.find((gt) => gt.status_type_sub_ref === formToEdit.gold_type)
        ?.status_type_sub_ref || "";

    setgoldData({
      gold_name: formToEdit.gold_name || "",
      gold_type: matchedGoldType,
      weight: formToEdit.weight || "",
      karat: formToEdit.karat || "22",
      hallmark: formToEdit.hallmark || "BIS",
      appraised_value: formToEdit.appraised_value || "",
      gold_image: Array.isArray(formToEdit.gold_image)
        ? [...formToEdit.gold_image]
        : formToEdit.gold_image ? [formToEdit.gold_image] : [],
      comments: formToEdit.comments || "",
      quantity: "1",
      gross_weight: formToEdit.gross_weight || "",
      stone_weight: formToEdit.stone_weight || "",
      percentage_deduction: formToEdit.percentage_deduction || "",
      slack: formToEdit.slack || "",
      bank_gold_rate: formToEdit.bank_gold_rate || "",
    });

    clearAllValidationErrors();
    setIsEditing(true);
    setEditingItemId(id);
  };

  const resetForm = () => {
    setgoldData({
      gold_name: "",
      gold_type: "",
      weight: "",
      karat: "",
      hallmark: "BIS",
      appraised_value: "",
      gold_image: [],
      comments: "",
      quantity: "1",
      gross_weight: "",
      stone_weight: "",
      percentage_deduction: "",
      slack: "",
      bank_gold_rate: "",
    });
    clearAllValidationErrors();
    setIsEditing(false);
    setEditingItemId(null);
  };

  const resetFormKeepRateAndType = () => {
    setgoldData((prev) => ({
      gold_name: "",
      gold_type: prev.gold_type || "",
      weight: "",
      karat: prev.karat || "",
      hallmark: prev.hallmark || "BIS",
      appraised_value: "",
      gold_image: [],
      comments: "",
      quantity: "1",
      gross_weight: "",
      stone_weight: "",
      percentage_deduction: "",
      slack: "",
      bank_gold_rate: prev.bank_gold_rate || "",
    }));
    clearAllValidationErrors();
    setIsEditing(false);
    setEditingItemId(null);
  };

  // -------------------------
  // Image preview handlers
  // -------------------------
  useEffect(() => {
    const handleEsc = (e) => e.key === "Escape" && closeImagePreview();
    if (previewImage) window.addEventListener("keydown", handleEsc);
    return () => window.removeEventListener("keydown", handleEsc);
  }, [previewImage]);

  const getImageUrl = (img) => {
    if (!img) return null;
    if (typeof img === "string") {
      return `${import.meta.env.VITE_PHOTO_URL}/${img}`;
    }
    if (img instanceof File) {
      return URL.createObjectURL(img);
    }
    return null;
  };

  const openImagePreview = (url, altText) => {
    setPreviewImage(url);
    setPreviewAlt(altText || "");
  };

  const closeImagePreview = () => {
    setPreviewImage(null);
    setPreviewAlt("");
  };

  useEffect(() => {
    updateParentData(forms);
  }, [forms]);

  // -------------------------
  // Render - Error Message Component
  // -------------------------
  const ErrorMessage = ({ field }) => {
    if (!validationErrors[field]) return null;
    return (
      <p className="text-xs text-red-500 mt-1 flex items-center gap-1">
        <FontAwesomeIcon icon={faExclamationCircle} />
        {validationErrors[field]}
      </p>
    );
  };

  return (
    <div className="gold-details-form">
      <p className="step-head-label">Gold Details</p>

      {/* ============ STEP 1 OF THIS SCREEN: PICK THE SCHEME ============
          The scheme decides LTV, the maximum loan, and the rate slabs — so it
          has to be chosen before the gold is valued, not after. Everything
          below reacts to this selection. */}
      <div className="mb-3 rounded-2xl overflow-hidden border border-gold-300">
        <div className="royal-surface px-4 py-2 flex items-center justify-between">
          <h4 className="text-xs font-bold uppercase tracking-widest text-gold-200 m-0">
            Step 1 · Select Scheme
          </h4>
          {selectedScheme?.name ? (
            <span className="text-[11px] font-bold text-gold-100 bg-white/10 px-2 py-0.5 rounded-full">
              {selectedScheme.name}
            </span>
          ) : null}
        </div>

        <div className="bg-white p-4">
          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-[220px] flex-1">
              <label className="block text-[10px] font-bold text-gray-500 uppercase tracking-widest mb-1">
                Interest Scheme <span className="text-red-500">*</span>
              </label>
              <select
                className="w-full border border-gold-300 p-2.5 rounded-xl text-sm outline-none focus:ring-2 focus:ring-gold-400 bg-white"
                value={selectedScheme?.name || ""}
                onChange={(e) => {
                  const picked = availableSchemes.find(
                    (s) => s.name === e.target.value,
                  );
                  setFormData((prev) => ({
                    ...prev,
                    scheme: picked || null,
                    interest: picked?.tiers?.[0]?.interest_rate ?? prev.interest,
                  }));
                }}
              >
                <option value="">
                  {schemesLoading
                    ? "Loading schemes..."
                    : availableSchemes.length
                      ? "-- Select Scheme --"
                      : "No schemes configured"}
                </option>
                {availableSchemes.map((s) => (
                  <option key={s.name} value={s.name}>
                    {s.name}
                  </option>
                ))}
              </select>
              {!schemesLoading && availableSchemes.length === 0 && (
                <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2 py-1 mt-1.5 m-0">
                  No interest schemes found for this tenant. Add one in
                  Master Setup → Scheme before creating a loan.
                </p>
              )}
            </div>

            {/* Scheme terms at a glance */}
            {selectedScheme ? (
              <div className="flex flex-wrap gap-2">
                {[
                  { label: "LTV", value: `${schemeLtv}%` },
                  {
                    label: "Min Loan",
                    value: selectedScheme.min_loan_amount
                      ? `₹${Number(selectedScheme.min_loan_amount).toLocaleString("en-IN")}`
                      : "—",
                  },
                  {
                    label: "Max Loan",
                    value: selectedScheme.max_loan_amount
                      ? `₹${Number(selectedScheme.max_loan_amount).toLocaleString("en-IN")}`
                      : "No cap",
                  },
                  {
                    label: "Starting Rate",
                    value: selectedScheme.tiers?.[0]?.interest_rate
                      ? `${selectedScheme.tiers[0].interest_rate}%`
                      : "—",
                  },
                ].map((chip) => (
                  <div
                    key={chip.label}
                    className="px-3 py-1.5 rounded-xl bg-gold-50 border border-gold-200"
                  >
                    <p className="text-[9px] font-bold text-gold-800 uppercase tracking-wider m-0">
                      {chip.label}
                    </p>
                    <p className="text-sm font-black text-ink-900 m-0">
                      {chip.value}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-gray-500 m-0 pb-2">
                Pick a scheme to see its LTV and loan limits.
              </p>
            )}
          </div>
        </div>
      </div>

      <div className="gold-rate-banner">
        <div className="gold-rate-label">Current Gold Rate:</div>
        <div className="gold-rate-value">
          ₹ {goldRateFromSession.toLocaleString("en-IN")} / gram
        </div>
      </div>

      <div className="gold-details-main">
        <div className="gold-details-cards">
          <DynamicModal
            isOpen={isModalOpen}
            onClose={() => setIsModalOpen(false)}
            title="Add Gold Type"
            label1="Gold Type"
            label2="Reference Type"
            onSubmit={handleModalSubmit}
          />

          <form
            className="gold-details-card-items-1"
            onSubmit={(e) => {
              e.preventDefault();
              handleAddForm();
            }}
          >
            {/* Bank Rate */}
            <div className="gold-input-with-label bank-rate-field">
              <label className="gold-input-label required font-bold">
                Bank Rate (₹/gram) <span className="text-red-500 ml-1">*</span>
              </label>
              <input
                className={`gold-details-inputs ${
                  validationErrors.bank_gold_rate ? "border-red-500" : ""
                }`}
                name="bank_gold_rate"
                type="text"
                value={goldData.bank_gold_rate}
                autoComplete="off"
                placeholder="e.g. 6500"
                onChange={handleInputChange}
              />
              <ErrorMessage field="bank_gold_rate" />
            </div>

            <div className="gold-select">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-semibold">
                    Gold Name <span className="text-red-500 ml-1">*</span>
                  </label>
                  <select
                    name="gold_name"
                    value={goldData.gold_name}
                    onChange={handleInputChange}
                    className={`w-full rounded-lg border px-3 py-2 text-sm focus:border-green-500 font-semibold focus:ring focus:ring-green-200 focus:outline-none
                      ${validationErrors.gold_name ? "border-red-500" : "border-gray-300"}`}
                  >
                    <option value="">Select Item Type</option>
                    <option value="Casting Items">Casting Items</option>
                    <option value="Filigree Items">Filigree Items</option>
                    <option value="Open Stone Setting Item">Open Stone Setting Item</option>
                    <option value="Close Stone Setting Item">Close Stone Setting Item</option>
                  </select>
                  <ErrorMessage field="gold_name" />
                </div>

                <div>
                  <label className="block text-sm font-semibold">
                    Gold Type <span className="text-red-500 ml-1">*</span>
                  </label>
                  <select
                    name="gold_type"
                    value={goldData.gold_type}
                    onChange={handleInputChange}
                    className={`w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-2 font-semibold
                      ${validationErrors.gold_type ? "border-red-500" : "border-gray-300"}`}
                  >
                    <option value="">-- Select Gold Type --</option>
                    {GoldType.map((item) => (
                      <option key={item.status_type_sub_ref} value={item.status_type_sub_ref}>
                        {item.status_type_sub_ref}
                      </option>
                    ))}
                  </select>
                  <ErrorMessage field="gold_type" />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
                <div>
                  <label className="block text-sm font-semibold">
                    Karat <span className="text-red-500 ml-1">*</span>
                  </label>
                  <select
                    name="karat"
                    value={goldData.karat}
                    onChange={handleInputChange}
                    className={`w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-2 font-semibold
                      ${validationErrors.karat ? "border-red-500" : "border-gray-300"}`}
                  >
                    <option value="">-- Select Karat --</option>
                    <option value="22">22K</option>
                    <option value="18">18K</option>
                    <option value="20">20K</option>
                    <option value="24">24K</option>
                  </select>
                  <ErrorMessage field="karat" />
                </div>

                {remainingQty === null && !isEditing && (
                  <div>
                    <label className="block text-sm font-semibold">Number of Items</label>
                    <input
                      name="quantity"
                      type="text"
                      autoComplete="off"
                      value={goldData.quantity}
                      onChange={handleInputChange}
                      placeholder="e.g. 1"
                      className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none font-semibold focus:ring-2 focus:ring-green-500"
                    />
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4 mt-3">
              <Whisper followCursor speaker={<Tooltip>Camera</Tooltip>}>
                <button
                  type="button"
                  onClick={() => setCameraOpen(true)}
                  className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 font-semibold transition"
                >
                  <FontAwesomeIcon icon={faCamera} />
                  Capture Photo
                </button>
              </Whisper>

              <input
                id="galleryInput"
                type="file"
                accept="image/*"
                className="hidden"
                multiple
                onChange={handlePhotoChange}
              />

              <label
                htmlFor="galleryInput"
                className="flex items-center gap-2 px-4 py-2 bg-ink-800 text-white rounded-lg hover:bg-ink-800 font-semibold cursor-pointer transition"
              >
                <FontAwesomeIcon icon={faImages} />
                Gallery
              </label>

              {validationErrors.gold_image && (
                <p className="text-xs text-red-500 flex items-center gap-1 mt-1">
                  <FontAwesomeIcon icon={faExclamationCircle} />
                  {validationErrors.gold_image}
                </p>
              )}

              <div className="flex rounded-lg border overflow-hidden">
                <button
                  type="button"
                  onClick={() => setgoldData({ ...goldData, hallmark: "BIS" })}
                  className={`px-4 py-2 text-sm font-semibold transition ${
                    goldData.hallmark === "BIS"
                      ? "bg-green-600 text-white"
                      : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                  }`}
                >
                  BIS
                </button>
                <button
                  type="button"
                  onClick={() => setgoldData({ ...goldData, hallmark: "KDM" })}
                  className={`px-4 py-2 text-sm font-medium transition font-semibold ${
                    goldData.hallmark === "KDM"
                      ? "bg-green-600 text-white"
                      : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                  }`}
                >
                  KDM
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end mt-3">
              <div>
                <label className="block text-sm font-semibold">
                  Gross Weight (g) <span className="text-red-500 ml-1">*</span>
                </label>
                <input
                  type="text"
                  name="gross_weight"
                  autoComplete="off"
                  placeholder="e.g. 0.5g"
                  value={goldData.gross_weight}
                  onChange={handleInputChange}
                  className={`w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-2 font-semibold
                    ${validationErrors.gross_weight ? "border-red-500" : "border-gray-300"}`}
                />
                <ErrorMessage field="gross_weight" />
              </div>

              <div>
                <label className="block text-sm font-semibold">Stone Weight (g)</label>
                <input
                  type="text"
                  name="stone_weight"
                  autoComplete="off"
                  placeholder="e.g. 0.5g"
                  value={goldData.stone_weight}
                  onChange={handleInputChange}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:ring-2 focus:ring-green-500 font-semibold"
                />
              </div>

              {/* Reduction Field with Required Validation */}
              <div>
                <label className="block text-sm font-semibold">
                  Reduction (g)  <span className="text-red-500 ml-1">*</span>
                </label>
                <input
                  type="text"
                  name="percentage_deduction"
                  autoComplete="off"
                  placeholder="e.g. 0.5g"
                  value={goldData.percentage_deduction}
                  onChange={handleInputChange}
                  className={`w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-2 font-semibold
                    ${validationErrors.percentage_deduction ? "border-red-500" : "border-gray-300"}`}
                />
                <ErrorMessage field="percentage_deduction" />
              </div>

              <div>
                <label className="block text-sm font-semibold">Shellac (g)</label>
                <input
                  type="text"
                  name="slack"
                  value={goldData.slack}
                  autoComplete="off"
                  placeholder="e.g. 0.5g"
                  onChange={handleInputChange}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:ring-2 focus:ring-green-500 font-semibold"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">Net Weight</label>
                <div className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm bg-gray-50 font-semibold">
                  {calculateNetWeight().toFixed(3)} g
                </div>
              </div>

              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">Appraised Value</label>
                <div className="w-full rounded-lg border border-green-500 px-3 py-2 text-sm bg-green-50 font-semibold text-green-700 font-semibold">
                  ₹ {calculateAppraisedValue().toFixed(2)}
                </div>
              </div>
            </div>

            {/* ================= APPRAISAL SUMMARY =================
                Shows the full valuation chain the way a branch appraiser
                works it: gross weight, each deduction, net weight, rate,
                appraised value, and — the part that was missing — how much
                can actually be lent at each scheme's LTV. */}
            {calculateNetWeight() > 0 && (
              <div className="mt-4 rounded-2xl overflow-hidden border border-gold-300">
                <div className="royal-surface px-4 py-2">
                  <h4 className="text-xs font-bold uppercase tracking-widest text-gold-200 m-0">
                    Appraisal Summary
                  </h4>
                </div>

                <div className="bg-white p-4">
                  {/* Deduction chain */}
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm mb-3">
                    <span className="font-semibold text-ink-800">
                      {parseFloatSafe(goldData.gross_weight).toFixed(3)} g
                    </span>
                    <span className="text-gray-400 text-xs">gross</span>

                    {[
                      ["stone_weight", "stone"],
                      ["slack", "shellac"],
                      ["percentage_deduction", "reduction"],
                    ].map(([field, label]) =>
                      parseFloatSafe(goldData[field]) > 0 ? (
                        <React.Fragment key={field}>
                          <span className="text-red-500 font-semibold">
                            − {parseFloatSafe(goldData[field]).toFixed(3)} g
                          </span>
                          <span className="text-gray-400 text-xs">{label}</span>
                        </React.Fragment>
                      ) : null,
                    )}

                    <span className="text-gray-400">=</span>
                    <span className="px-2 py-0.5 rounded-lg bg-gold-100 border border-gold-300 font-bold text-ink-900">
                      {calculateNetWeight().toFixed(3)} g net
                    </span>
                  </div>

                  {/* Purity + rate line — RBI requires valuation on pure gold
                      content, so the karat adjustment is shown explicitly. */}
                  <div className="mb-3 pb-3 border-b border-gold-200">
                    {parseFloatSafe(goldData.karat) > 0 ? (
                      <div className="flex flex-wrap items-center gap-2 text-sm mb-1.5">
                        <span className="text-gray-500">
                          {calculateNetWeight().toFixed(3)} g ×
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-gold-100 border border-gold-300 text-[11px] font-bold text-gold-900">
                          {goldData.karat}K purity
                          {" "}
                          ({((parseFloatSafe(goldData.karat) / 24) * 100).toFixed(1)}%)
                        </span>
                        <span className="text-gray-400">=</span>
                        <span className="font-semibold text-ink-800">
                          {calculatePureGoldEquivalent().toFixed(3)} g
                        </span>
                        <span className="text-gray-400 text-xs">
                          pure-gold equivalent (22K basis)
                        </span>
                      </div>
                    ) : (
                      <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2 py-1 mb-1.5 m-0 inline-block">
                        No karat selected — valued at face. Record purity for a
                        compliant valuation.
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      <span className="text-gray-500">
                        {calculatePureGoldEquivalent().toFixed(3)} g ×
                        ₹{(parseFloatSafe(goldData.bank_gold_rate) || goldRateFromSession || 0).toLocaleString("en-IN")}/g
                      </span>
                      <span className="text-gray-400">=</span>
                      <span className="font-bold text-ink-900">
                        ₹ {calculateAppraisedValue().toLocaleString("en-IN")}
                      </span>
                    </div>
                  </div>

                  {/* Eligible loan under the SELECTED scheme, across all
                      items added so far plus the one being entered. */}
                  {(() => {
                    if (!selectedScheme) {
                      return (
                        <p className="text-xs text-gray-500 m-0">
                          Select a scheme above to see the eligible loan amount.
                        </p>
                      );
                    }

                    const addedValue = forms.reduce(
                      (sum, item) => sum + parseFloatSafe(item.appraised_value),
                      0,
                    );
                    const totalValue = addedValue + calculateAppraisedValue();
                    const byLtv = (totalValue * schemeLtv) / 100;
                    const capped =
                      schemeMaxLoan > 0 ? Math.min(byLtv, schemeMaxLoan) : byLtv;
                    const cappedByScheme = schemeMaxLoan > 0 && byLtv > schemeMaxLoan;
                    const belowMin = schemeMinLoan > 0 && capped < schemeMinLoan;

                    return (
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400 mb-2">
                          Eligible Loan Amount · {selectedScheme.name}
                        </p>

                        <div className="flex flex-wrap items-center gap-2 text-sm mb-2">
                          <span className="text-gray-500">
                            Total value ₹{totalValue.toLocaleString("en-IN", { maximumFractionDigits: 0 })}
                          </span>
                          <span className="text-gray-400">×</span>
                          <span className="text-gray-500">{schemeLtv}% LTV</span>
                          <span className="text-gray-400">=</span>
                          <span className="font-semibold text-ink-800">
                            ₹{byLtv.toLocaleString("en-IN", { maximumFractionDigits: 0 })}
                          </span>
                        </div>

                        <div
                          className="inline-block px-4 py-2.5 rounded-xl text-white"
                          /* colour comes from the design system, not an inline gradient */
                        >
                          <p className="text-[10px] font-bold uppercase tracking-widest text-gold-200 m-0">
                            Maximum Loan Available
                          </p>
                          <p className="text-2xl font-black text-white m-0">
                            ₹ {capped.toLocaleString("en-IN", { maximumFractionDigits: 0 })}
                          </p>
                        </div>

                        {cappedByScheme && (
                          <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2 py-1 mt-2 m-0 inline-block">
                            Capped by scheme maximum of ₹{schemeMaxLoan.toLocaleString("en-IN")}.
                          </p>
                        )}
                        {belowMin && (
                          <p className="text-[11px] text-red-700 bg-red-50 border border-red-200 rounded-lg px-2 py-1 mt-2 m-0 inline-block">
                            Below this scheme's minimum of ₹{schemeMinLoan.toLocaleString("en-IN")} — add more gold or choose another scheme.
                          </p>
                        )}
                      </div>
                    );
                  })()}
                </div>
              </div>
            )}

            <div className="mt-4">
              <label className="block text-sm font-semibold text-gray-700 mb-1">Comments</label>
              <input
                type="text"
                name="comments"
                placeholder="Enter comments"
                value={goldData.comments}
                onChange={handleInputChange}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-green-500 font-semibold"
              />
            </div>

            {Array.isArray(goldData.gold_image) && goldData.gold_image.length > 0 && (
              <div className="current-selected-images">
                <p className="upload-doc-label">
                  Selected Images ({goldData.gold_image.length})
                </p>
                <div className="selected-images-row">
                  {goldData.gold_image.map((img, idx) => {
                    const u = getImageUrl(img);
                    const altText = goldData.gold_name
                      ? `${goldData.gold_name} - ${idx + 1}`
                      : `Selected Image ${idx + 1}`;

                    return (
                      <div key={idx} className="selected-image-box">
                        <button
                          type="button"
                          className="selected-thumb-btn"
                          onClick={() => openImagePreview(u, altText)}
                        >
                          <img src={u} alt={altText} className="selected-thumb-img" />
                        </button>
                        <button
                          type="button"
                          className="selected-remove-btn"
                          onClick={() => handleRemoveImageFromCurrent(idx)}
                        >
                          <FontAwesomeIcon icon={faTrash} />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="gold-grp-buttons" style={{ marginTop: 12 }}>
              <Whisper followCursor speaker={<Tooltip>Refresh Form</Tooltip>}>
                <button type="button" className="refresh-gold-button" onClick={resetForm}>
                  <FontAwesomeIcon size="lg" icon={faRefresh} />
                  <span className="gold-btn-label">Reset</span>
                </button>
              </Whisper>

              {isEditing ? (
                <Whisper followCursor speaker={<Tooltip>Update Item</Tooltip>}>
                  <button type="button" className="done-gold-button" onClick={handleUpdateForm}>
                    <FontAwesomeIcon size="xl" icon={faCheck} />
                    <span className="gold-btn-label">Update Item</span>
                  </button>
                </Whisper>
              ) : (
                <Whisper followCursor speaker={<Tooltip>Add New Item</Tooltip>}>
                  <button type="submit" className="done-gold-button">
                    <FontAwesomeIcon size="xl" icon={faCheck} />
                    <span className="gold-btn-label">Save Item</span>
                  </button>
                </Whisper>
              )}

              <Whisper followCursor speaker={<Tooltip>Add New Item</Tooltip>}>
                <button type="button" className="add-gold-button" onClick={handleAddForm}>
                  <FontAwesomeIcon size="xl" icon={faAdd} />
                </button>
              </Whisper>
            </div>
          </form>

          <div className="gold-details-card-items-2">
            {Array.isArray(goldData.gold_image) && goldData.gold_image.length > 0 && (
              <div className="active-gold-preview">
                <img
                  className="gold-photo"
                  src={getImageUrl(goldData.gold_image[0])}
                  alt="Current Gold Preview"
                />
                <p className="preview-label">Current Item (preview)</p>
              </div>
            )}

            {forms.length > 0 && (
              <div className="thumbnail-gallery">
                <p className="gallery-title">Added Items ({forms.length})</p>
                <div className="thumbnails-grid-2col">
                  {forms.map((form, idx) => {
                    const images = Array.isArray(form.gold_image)
                      ? form.gold_image
                      : form.gold_image ? [form.gold_image] : [];
                    const firstImgUrl = images.length ? getImageUrl(images[0]) : null;
                    const itemName = form.gold_name || `Item ${idx + 1}`;

                    return (
                      <div key={`${form.id || form.gold_id}-${idx}`} className="grid-item-card">
                        <div className="card-image-wrapper">
                          <button
                            type="button"
                            onClick={() => firstImgUrl && openImagePreview(firstImgUrl, itemName)}
                            className="main-img-btn"
                          >
                            {firstImgUrl ? (
                              <img src={firstImgUrl} alt={itemName} className="uniform-image" />
                            ) : (
                              <div className="placeholder-box">No Image</div>
                            )}
                            {images.length > 1 && <span className="count-tag">+{images.length}</span>}
                          </button>
                        </div>
                        <div className="card-info">
                          <span className="card-title">{itemName}</span>
                        </div>
                        {images.length > 1 && (
                          <div className="mini-images-row">
                            {images.slice(1, 4).map((img, iidx) => (
                              <img key={iidx} src={getImageUrl(img)} alt="extra" className="tiny-thumb" />
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="gold-grid-compact">
        {forms.map((form) => (
          <div key={form.id || form.gold_id} className="gold-item-card">
            <div className="card-main-info">
              <div className="thumb-container">
                {Array.isArray(form.gold_image) && form.gold_image.length > 0 ? (
                  <img
                    src={getImageUrl(form.gold_image[0])}
                    alt="gold"
                    onClick={() => openImagePreview(getImageUrl(form.gold_image[0]))}
                  />
                ) : (
                  <div className="no-img">N/A</div>
                )}
              </div>

              <div className="title-area">
                <span className="gold-label">{form.gold_name || "Jewelry Item"}</span>
                <span className="gold-id">ID: {form.gold_id || form.id}</span>
              </div>

              <div className="action-icons">
                <button className="mini-btn" onClick={() => handleEditForm(form.gold_id || form.id)}>
                  <FontAwesomeIcon icon={faEdit} />
                </button>
                <button className="mini-btn del" onClick={() => handleDeleteForm(form.gold_id || form.id)}>
                  <FontAwesomeIcon icon={faTrash} />
                </button>
              </div>
            </div>

            <div className="card-data-row">
              <div className="data-point">
                <label>Net Weight</label>
                <p>{parseFloat(form.weight || 0).toFixed(3)}g</p>
              </div>
              <div className="data-point">
                <label>Shellac/Ded.</label>
                <p>
                  {form.slack
                    ? `${form?.slack}g`
                    : form?.percentage_deduction
                    ? `${form?.percentage_deduction}g`
                    : "—"}
                </p>
              </div>
              <div className="data-point price">
                <label>Appraised Value</label>
                <p>₹{parseFloat(form.appraised_value || 0).toLocaleString("en-IN")}</p>
              </div>
            </div>
          </div>
        ))}
      </div>

      <CameraModal
        isOpen={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onCapture={handleCameraCapture}
      />

      <div className="gold-detail-footer">
        <p className="gold-detail-footer-lables">
          No of Gold Items - <span className="gold-values">{forms.length}</span>
        </p>
        <p className="gold-detail-footer-lables">
          Total Appraised Value -{" "}
          <span className="gold-values">
            ₹ {parseFloat(formData.totalAppraisedValue || 0).toFixed(2)}
          </span>
        </p>
        <p className="gold-detail-footer-lables">
          Total Gold Weight -{" "}
          <span className="gold-values">
            {parseFloat(formData.totalGoldWeight || 0).toFixed(3)} g
          </span>
        </p>
      </div>

      {/* a11y (#30): backdrop dismisses on click. Deliberately NOT focusable —
          a backdrop in the tab order is noise, and Escape is the keyboard
          route out. dismissBackdrop also ignores clicks that bubbled up from
          a child, so clicking the image itself no longer closes the preview. */}
      {previewImage && (
        <div
          className="image-preview-overlay"
          {...dismissBackdrop(closeImagePreview)}
        >
          <div className="image-preview-container" onClick={(e) => e.stopPropagation()}>
            <button type="button" className="image-preview-close" onClick={closeImagePreview}>
              &times;
            </button>
            <div className="image-preview-content">
              <img src={previewImage} alt={previewAlt} className="preview-img" />
            </div>
            {previewAlt && <div className="preview-caption">{previewAlt}</div>}
          </div>
        </div>
      )}
    </div>
  );
}

export default GoldDetails;
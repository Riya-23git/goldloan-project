import React, { useEffect, useState, useRef, useContext } from "react";
import { DatePicker } from "rsuite";
import UploadIcon from "../svg/upload.svg";
import Gold from "../Images/handshake.png";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faCamera, faTimes } from "@fortawesome/free-solid-svg-icons";
import Api from "../api/api";
import showModal from "../Components/PopupModels";
import { Tooltip, Whisper } from "rsuite";
import "../Styles/CustomerForm.css";
import UserContext from "../Context/UserContext";
import { faHandshake } from "@fortawesome/free-solid-svg-icons";

import { toast } from "../utils/toast";
import { log } from "../utils/logger";

/* ------------------------------------------------------------------
   Small reusable wrapper: label + (required star) + error + control
------------------------------------------------------------------- */
function Field({ label, required, error, hint, className = "", children }) {
  return (
    <div className={`cf-field ${className}`}>
      <div className="cf-field-top">
        <label className="cf-label">
          {label}
          {required && <span className="cf-star">*</span>}
        </label>
        {error ? (
          <p className="cf-error">{error}</p>
        ) : hint ? (
          <p className="cf-hint">{hint}</p>
        ) : null}
      </div>
      {children}
    </div>
  );
}

function Section({ title, children }) {
  return (
    <div className="cf-section">
      <div className="cf-section-head">
        <span className="cf-section-mark" />
        <h3 className="cf-section-title">{title}</h3>
      </div>
      {children}
    </div>
  );
}

function CustomerForm() {
  const [errors, setErrors] = useState({});
  const location = useLocation();
  const passedState = location.state;
  log.sensitive("passedState", passedState);
  const [imagePreview, setImagePreview] = useState(null);
  const [capturedImage, setCapturedImage] = useState(null);
  const [showCamera, setShowCamera] = useState(false);
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const today = new Date();

  const navigate = useNavigate();
  const { user } = useContext(UserContext);
  const branchId = user?.branch_id;
  const tenantId = user?.tenant_id;
  const userId = user?.user_id;
  const username = user?.username;

  const isEdit = !!(
    passedState?.selectedCustomer?.customer_id || passedState?.customer_id
  );

  // Initialize form data
  const [formData, setFormData] = useState({
    first_name: passedState?.selectedCustomer?.first_name || "",
    last_name: passedState?.selectedCustomer?.last_name || "",
    date_of_birth: passedState?.selectedCustomer?.date_of_birth
      ? new Date(passedState?.selectedCustomer?.date_of_birth)
      : null,
    email: passedState?.selectedCustomer?.email || "",
    address: passedState?.selectedCustomer?.address || "",
    phone_number: passedState?.selectedCustomer?.phone_number || "",
    alter_phone_number: passedState?.selectedCustomer?.alter_phone_number || "",

    gender: passedState?.selectedCustomer?.gender || "M",
    customer_photo: passedState?.selectedCustomer?.customer_photo || "",
    aadhar_card_number: passedState?.selectedCustomer?.aadhar_card_number || "",
    id_card_photo: passedState?.selectedCustomer?.id_card_photo || "",
    pincode: passedState?.selectedCustomer?.pincode || "",
    city: passedState?.selectedCustomer?.city || "",
    district: passedState?.selectedCustomer?.district || "",
    state: passedState?.selectedCustomer?.state || "",
    country: passedState?.selectedCustomer?.country || "",
  });

  const [kyc, setkyc] = useState({
    doc_type: passedState?.selectedCustomer?.kyc?.doc_type || "AADHAR",
    doc_number: passedState?.selectedCustomer?.kyc?.doc_number || "",
    verified: passedState?.selectedCustomer?.kyc?.verified ?? 0,
  });

  log.sensitive("formData", formData);

  useEffect(() => {
    if (passedState?.selectedCustomer?.kyc) {
      setkyc({
        doc_type: passedState.selectedCustomer.kyc.doc_type || "AADHAR",
        doc_number: passedState.selectedCustomer.kyc.doc_number || "",
        verified: passedState.selectedCustomer.kyc.verified ?? 0,
      });
    }
  }, [passedState?.selectedCustomer]);

  // EDIT MODE: when the list navigates here with only { customer_id },
  // fetch the customer and prefill the form.
  useEffect(() => {
    const editId =
      passedState?.customer_id || passedState?.selectedCustomer?.customer_id;
    if (!editId || passedState?.selectedCustomer) return; // already have data
    let cancelled = false;
    (async () => {
      try {
        const res = await Api.get(`/customer/getCustomer/${editId}`);
        // getCustomer returns { success, data: [ {...} ] } — data is an ARRAY.
        const raw = res.data?.data ?? res.data;
        const c = Array.isArray(raw) ? raw[0] : raw;
        if (!c || cancelled) return;
        setFormData((prev) => ({
          ...prev,
          first_name: c.first_name || "",
          last_name: c.last_name || "",
          date_of_birth: c.date_of_birth ? new Date(c.date_of_birth) : "",
          email: c.email || "",
          address: c.address || "",
          phone_number: c.phone_number || "",
          alter_phone_number: c.alter_phone_number || "",
          gender: c.gender || "M",
          customer_photo: c.customer_photo || "",
          aadhar_card_number: c.aadhar_card_number || "",
          id_card_photo: c.id_card_photo || "",
          pincode: c.pincode || "",
          city: c.city || "",
          district: c.district || "",
          state: c.state || "",
          country: c.country || "",
        }));
        if (c.customer_photo) {
          // photo is stored as a relative path — prefix it like getPhotoSrc does
          setImagePreview(
            `${import.meta.env.VITE_PHOTO_URL}/${c.customer_photo}`,
          );
        }
        setkyc((k) => ({
          ...k,
          doc_type: c.kyc?.doc_type || k.doc_type,
          doc_number: c.kyc?.doc_number || c.aadhar_card_number || "",
          verified: c.kyc?.verified ?? k.verified,
        }));
      } catch {
        toast.error("Couldn't load this customer for editing.");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [passedState?.customer_id]);

  // Camera cleanup
  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
      }
    };
  }, []);

  // ---------------- Validation ----------------
  const validateField = (name, value) => {
    let error = "";
    switch (name) {
      case "first_name":
        if (!value || value.trim() === "") {
          error = "First Name is required";
        } else if (!/^[A-Za-z\s]+$/.test(value.trim())) {
          error = "First name must contain only letters";
        }
        break;

      case "last_name":
        if (!value || value.trim() === "") {
          error = "Last Name is required";
        } else if (!/^[A-Za-z\s]+$/.test(value.trim())) {
          error = "Last name must contain only letters";
        }
        break;

      case "date_of_birth":
        if (!value) error = "Date of birth is required";
        break;

      case "email":
        if (value && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
          error = "Invalid email format";
        }
        break;

      case "phone_number":
        if (!value || value.trim() === "") {
          error = "Phone Number is required";
        } else if (!/^[6-9]\d{9}$/.test(value) || value.length !== 10) {
          error = "Invalid phone number (Must start with 6-9 and 10 digits)";
        }
        break;

      case "aadhar_card_number":
        if (!value || value.trim() === "") {
          error = "Aadhaar Number is required";
        } else if (!/^\d{12}$/.test(value)) {
          error = "Aadhaar must be exactly 12 digits";
        }
        break;

      case "pincode":
        if (!value) error = "Pincode is required";
        break;

      case "gender":
        if (!value) error = "Gender is required";
        break;

      case "customer_photo":
        if (!value && !capturedImage) {
          error = "Customer photo is required";
        }
        break;

      case "id_card_photo":
        if (!value) {
          error = "ID proof is required";
        }
        break;

      case "address":
        if (!value || !value.trim()) {
          error = "Address is required";
        } else if (value.length > 250) {
          error = "Address must be ≤ 250 characters";
        }
        break;

      default:
        break;
    }
    setErrors((prev) => ({ ...prev, [name]: error }));
  };

  const handleDateChange = (value) => {
    setFormData((prev) => ({ ...prev, date_of_birth: value }));
    validateField("date_of_birth", value);
  };

  // KYC type "Aadhaar" with an empty KYC Number: the Aadhaar number entered
  // above is the KYC number. Without this, submit stopped with "KYC Number is
  // required" even though the user had already typed their Aadhaar.
  const resolveKyc = () =>
    kyc.doc_type === "AADHAR" && !kyc.doc_number?.trim() && formData.aadhar_card_number
      ? { ...kyc, doc_number: formData.aadhar_card_number }
      : kyc;

  const validateKYC = (kycData = kyc) => {
    let error = "";
    let value = kycData.doc_number?.trim();

    if (!value) {
      toast.warning("KYC Number is required");
      return false;
    }

    switch (kycData.doc_type) {
      case "AADHAR":
        if (!/^\d{12}$/.test(value)) {
          error = "Aadhaar must be exactly 12 digits";
        }
        break;

      case "PAN":
        value = value.toUpperCase();
        if (!/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/.test(value)) {
          error = "Invalid PAN format (ABCDE1234F)";
        }
        break;

      case "VOTER":
        if (!/^[A-Z0-9]{6,15}$/i.test(value)) {
          error = "Invalid Voter ID";
        }
        break;

      case "DL":
        if (!/^[A-Z0-9\-]{6,20}$/i.test(value)) {
          error = "Invalid Driving License";
        }
        break;

      default:
        break;
    }

    if (error) {
      toast.warning(error);
      return false;
    }

    return true;
  };

  const handleChange = (e) => {
    const { name, value, files } = e.target;

    const allowedImageTypes = ["image/jpeg", "image/jpg", "image/png"];
    const allowedDocTypes = ["application/pdf", ...allowedImageTypes];
    const maxFileSize = 10 * 1024 * 1024; // 10MB

    if (name === "customer_photo" || name === "id_card_photo") {
      const file = files[0];
      if (!file) return;

      const isValidType =
        name === "customer_photo"
          ? allowedImageTypes.includes(file.type)
          : allowedDocTypes.includes(file.type);

      if (!isValidType) {
        const msg =
          name === "customer_photo"
            ? "Only JPG/PNG images allowed"
            : "Only PDF, JPG, PNG allowed";
        toast.warning(msg);
        return;
      }

      if (file.size > maxFileSize) {
        toast.warning("File size must be less than 10MB");
        return;
      }

      setFormData((prev) => ({ ...prev, [name]: file }));
      validateField(name, file);
      if (name === "customer_photo") setCapturedImage(null);

      if (name === "customer_photo") {
        const url = URL.createObjectURL(file);
        setImagePreview(url);
      }
    } else {
      let processedValue = value;

      if (
        [
          "phone_number",
          "alter_phone_number",
          "aadhar_card_number",
          "pincode",
        ].includes(name)
      ) {
        processedValue = value.replace(/\D/g, "");
      }
      if (name === "email") processedValue = value.toLowerCase();

      setFormData((prev) => ({ ...prev, [name]: processedValue }));
      validateField(name, processedValue);
    }
  };

  const triggerFileInput = (id) => document.getElementById(id).click();

  // ---------------- Camera ----------------
  const openCamera = async () => {
    if (showCamera) return;

    setShowCamera(true);

    try {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: "user",
          width: { ideal: 640 },
          height: { ideal: 480 },
        },
      });

      streamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;

        await new Promise((resolve) => {
          videoRef.current.onloadedmetadata = () => resolve();
          videoRef.current
            .play()
            .catch((e) => console.error("Error playing video:", e));
        });
      }
    } catch (err) {
      console.error("Camera error:", err);
      toast.warning(
        "Camera access denied or not available. Error: " + err.message,
      );
      setShowCamera(false);
    }
  };

  const closeCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setShowCamera(false);
  };

  const takePhoto = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;

    if (!video || !canvas) {
      console.error("Video or canvas element not found");
      return;
    }

    if (video.readyState !== 4) {
      console.error("Video is not ready for capture");
      toast.warning("Camera not ready, please wait a moment");
      return;
    }

    const context = canvas.getContext("2d");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    context.drawImage(video, 0, 0, canvas.width, canvas.height);

    canvas.toBlob((blob) => {
      if (!blob) {
        console.error("Failed to create blob from canvas");
        toast.warning("Failed to capture photo");
        return;
      }

      const file = new File([blob], "captured_photo.jpg", {
        type: "image/jpeg",
      });

      setFormData((prev) => ({ ...prev, customer_photo: file }));
      setCapturedImage(URL.createObjectURL(blob));
      setImagePreview(null);

      closeCamera();
      validateField("customer_photo", file);
    }, "image/jpeg");
  };

  // ---------------- Submit (Add) ----------------
  const handleSubmit = async (e) => {
    e.preventDefault();

    if (isSubmitting) return;

    const requiredFields = [
      "first_name",
      "last_name",
      "phone_number",
      "gender",
      "aadhar_card_number",
      "pincode",
      "city",
      "id_card_photo",
      "customer_photo",
      "date_of_birth",
      "address",
    ];

    Object.keys(formData).forEach((key) => validateField(key, formData[key]));

    const hasErrors = Object.values(errors).some((err) => err);
    const emptyRequired = requiredFields.filter((field) => {
      if (field === "customer_photo") return !formData[field] && !capturedImage;
      return !formData[field];
    });

    if (hasErrors || emptyRequired.length) {
      // Name the fields, so the user knows what is stopping the submit.
      const labels = {
        first_name: "First Name", last_name: "Last Name", phone_number: "Phone Number",
        gender: "Gender", aadhar_card_number: "Aadhaar Number", pincode: "Pincode",
        city: "City", id_card_photo: "ID Proof", customer_photo: "Customer Photo",
        date_of_birth: "Date of Birth", address: "Address",
      };
      const badFields = Object.entries(errors).filter(([, err]) => err).map(([k]) => k);
      const names = [...new Set([...emptyRequired, ...badFields])].map((k) => labels[k] || k);
      toast.warning(`Please check: ${names.join(", ")}`);
      return;
    }

    const kycToSend = resolveKyc();
    if (!validateKYC(kycToSend)) return;

    const confirm = await showModal("Add Customer");
    if (!confirm) return;

    setIsSubmitting(true);

    try {
      const formattedDate = formData.date_of_birth
        ? new Date(
            formData.date_of_birth.getTime() -
              formData.date_of_birth.getTimezoneOffset() * 60000,
          )
            .toISOString()
            .split("T")[0]
        : "";

      const payload = {
        ...formData,
        date_of_birth: formattedDate,
        created_by: username,
        tenant_id: tenantId,
        branch_id: branchId,
        user_id: userId,
      };

      const formDataToSend = new FormData();
      Object.entries(payload).forEach(([k, v]) => {
        formDataToSend.append(k, v);
      });

      formDataToSend.append(
        "kyc",
        JSON.stringify({
          doc_type: kycToSend.doc_type,
          doc_number: kycToSend.doc_number,
          verified: kycToSend.verified,
        }),
      );

      await Api.post(`/customer/addCustomer`, formDataToSend, {
        headers: {
          "x-client-id": sessionStorage.getItem("client_id"),
          "Content-Type": "multipart/form-data",
        },
      });

      toast.success("Customer Added Successfully");
      setTimeout(() => navigate(`/customerDetails`), 2000);
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to add customer");
    } finally {
      setIsSubmitting(false);
    }
  };

  // ---------------- Submit (Update) ----------------
  const handleUpdate = async (e, id) => {
    e.preventDefault();
    Object.keys(formData).forEach((key) => validateField(key, formData[key]));

    const requiredFields = [
      "first_name",
      "last_name",
      "phone_number",
      "gender",
      "aadhar_card_number",
      "pincode",
      "id_card_photo",
      "customer_photo",
      "date_of_birth",
      "address",
    ];
    const hasErrors = Object.values(errors).some((err) => err);
    const hasEmptyRequired = requiredFields.some((field) => {
      if (field === "customer_photo") return !formData[field] && !capturedImage;
      return !formData[field];
    });

    if (hasErrors || hasEmptyRequired) {
      toast.warning("Please fill all required fields correctly!");
      return;
    }

    if (!validateKYC()) return;

    const formattedDate = formData.date_of_birth
      ? new Date(
          formData.date_of_birth.getTime() -
            formData.date_of_birth.getTimezoneOffset() * 60000,
        )
          .toISOString()
          .split("T")[0]
      : "";

    const payload = {
      ...formData,
      date_of_birth: formattedDate,
      updated_by: username,
      tenant_id: tenantId,
      branch_id: branchId,
      user_id: userId,
    };

    const result = await showModal("Update Customer");
    if (result) {
      const formDataToSend = new FormData();
      Object.entries(payload).forEach(([key, value]) => {
        // On edit, photo fields come back as path STRINGS. Skip them unless
        // the user picked a NEW file; backend keeps the old image otherwise.
        if (
          (key === "customer_photo" || key === "id_card_photo") &&
          !(value instanceof File) &&
          !(value instanceof Blob)
        ) {
          return;
        }
        formDataToSend.append(key, value);
      });

      formDataToSend.append(
        "kyc",
        JSON.stringify({
          doc_type: kyc.doc_type,
          doc_number: kyc.doc_number,
          verified: kyc.verified,
        }),
      );

      try {
        await Api.put(`/customer/updateCustomer/${id}`, formDataToSend, {
          headers: {
            "x-client-id": sessionStorage.getItem("client_id"),
            "Content-Type": "multipart/form-data",
          },
        });
        toast.success("Customer Updated Successfully");
        setTimeout(() => navigate(`/customerDetails`), 2000);
      } catch (err) {
        toast.error(
          err.response?.data?.message || "Failed to update customer",
          404,
        );
      }
    }
  };

  const handleCheckAadhaar = async () => {
    if (
      !formData.aadhar_card_number ||
      formData.aadhar_card_number.length !== 12
    )
      return;
    try {
      const response = await Api.get(
        `customer/getCustomerByAadharNumberAndTenantId/${formData.aadhar_card_number}/${user?.tenant_id}`,
      );
      if (response.success && response.data.length > 0) {
        const branches = response.data.map((res) => res.branch_name).join(", ");
        toast.warning(`Customer already exists in: ${branches}`);
      }
    } catch (err) {
      console.error("Aadhaar check failed:", err);
    }
  };

  // Photo source — prioritize capturedImage
  const getPhotoSrc = () => {
    if (capturedImage) return capturedImage;
    if (imagePreview) return imagePreview;
    if (passedState?.selectedCustomer?.customer_photo) {
      return `${import.meta.env.VITE_PHOTO_URL}/${
        passedState?.selectedCustomer?.customer_photo
      }`;
    }
    return null;
  };

  const inputCls = (name) =>
    errors[name] ? "cf-input cf-input-error" : "cf-input";

  const idProofName =
    formData.id_card_photo instanceof File
      ? formData.id_card_photo.name
      : formData.id_card_photo
        ? formData.id_card_photo.split("/").pop() || "Uploaded Document"
        : "Click to upload ID Proof";

  return (
    <div className="cf-page">
      <div className="cf-card">
        {/* ============ LEFT : BRAND + PHOTO ============ */}
        <aside className="cf-side">
          <div className="cf-side-top">
            <img className="cf-side-icon" src={Gold} alt="Gold Loan" />
            <h1 className="cf-side-title">
              {isEdit ? "Edit Customer Details" : "Customer Registration"}
            </h1>
            <p className="cf-side-sub">
              {isEdit
                ? "Update the customer's details and save your changes."
                : "Add a new customer to start their gold loan."}
            </p>
          </div>

          {/* stacked squares + photo */}
          <div className="cf-stack">
            <span className="cf-stack-layer cf-stack-gold" />
            <span className="cf-stack-layer cf-stack-cream" />
            <div className="cf-stack-layer cf-stack-front">
              <input
                id="customerPhotoInput"
                type="file"
                accept="image/jpeg,image/png"
                onChange={handleChange}
                name="customer_photo"
                style={{ display: "none" }}
              />

              {showCamera ? (
                <div className="cf-photo">
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className="cf-video"
                  />
                  <div className="cf-photo-actions">
                    <button
                      type="button"
                      onClick={takePhoto}
                      className="cf-round-btn"
                      title="Take photo"
                    >
                      <FontAwesomeIcon icon={faCamera} />
                    </button>
                    <button
                      type="button"
                      onClick={closeCamera}
                      className="cf-round-btn cf-round-btn-grey"
                      title="Close camera"
                    >
                      <FontAwesomeIcon icon={faTimes} />
                    </button>
                  </div>
                </div>
              ) : (
                <div
                  className="cf-photo"
                  onClick={() => triggerFileInput("customerPhotoInput")}
                >
                  {getPhotoSrc() ? (
                    <img src={getPhotoSrc()} alt="Customer" />
                  ) : (
                    <div className="cf-photo-empty">
                      <FontAwesomeIcon icon={faCamera} />
                      <span>Upload Photo</span>
                    </div>
                  )}
                </div>
              )}
              
              <canvas ref={canvasRef} style={{ display: "none" }} />
            </div>
             <div className="cf-side-bottom">
            <button
              type="button"
              onClick={openCamera}
              disabled={showCamera}
              className="cf-capture"
              title="Capture from Camera"
            >
              <FontAwesomeIcon icon={faCamera} /> Capture photo
            </button>
            {errors.customer_photo && (
              <p className="cf-side-error">{errors.customer_photo}</p>
            )}
            <p className="cf-side-note">
              Customer photo is required. JPG or PNG, up to 10MB.
            </p>
          </div>
          </div>

         
        </aside>

        {/* ============ RIGHT : FORM ============ */}
        <section className="cf-main">
          <form
            className="cf-form"
            onSubmit={(e) => {
              const editId =
                passedState?.selectedCustomer?.customer_id ||
                passedState?.customer_id;
              return editId ? handleUpdate(e, editId) : handleSubmit(e);
            }}
          >
        <h2 className="cf-form-title">
  <span className="cf-hand">
    <FontAwesomeIcon icon={faHandshake} />
  </span>
  {isEdit ? "Edit customer" : "Register a new customer"}
</h2>

            {/* ---- 1. Personal ---- */}
            <Section title="Personal information">
              <div className="cf-grid">
                <Field
                  label="First Name"
                  required
                  error={errors.first_name}
                >
                  <input
                    name="first_name"
                    className={inputCls("first_name")}
                    value={formData.first_name}
                    onChange={handleChange}
                    placeholder="Ex: John"
                  />
                </Field>

                <Field label="Last Name" required error={errors.last_name}>
                  <input
                    name="last_name"
                    className={inputCls("last_name")}
                    value={formData.last_name}
                    onChange={handleChange}
                    placeholder="Ex: Cena"
                  />
                </Field>

           
<Field
  label="Date of Birth"
  required
  error={errors.date_of_birth}
>
 
<DatePicker
  format="dd-MMM-yyyy"
  editable
  onChange={handleDateChange}
  value={formData.date_of_birth}
  shouldDisableDate={(date) => date > today}
  placeholder="04-Dec-2025"
  className={`cf-input cf-datepicker ${
    errors.date_of_birth ? "cf-input-error" : ""
  }`}
  style={{ width: "100%" }}
  container={() => document.querySelector(".cf-form")}
/>

</Field>


                <Field label="Gender" required error={errors.gender}>
                  <select
                    name="gender"
                    className={inputCls("gender")}
                    value={formData.gender}
                    onChange={handleChange}
                  >
                    <option value="M">Male</option>
                    <option value="F">Female</option>
                    <option value="O">Others</option>
                  </select>
                </Field>
              </div>
            </Section>

            {/* ---- 2. Contact ---- */}
            <Section title="Contact details">
              <div className="cf-grid">
                <Field
                  label="Phone Number"
                  required
                  error={errors.phone_number}
                >
                  <input
                    name="phone_number"
                    className={inputCls("phone_number")}
                    value={formData.phone_number}
                    onChange={handleChange}
                    placeholder="Ex: 9876543210"
                    maxLength={10}
                  />
                </Field>

                <Field
                  label="Alternate Phone Number"
                  error={errors.alter_phone_number}
                >
                  <input
                    name="alter_phone_number"
                    className={inputCls("alter_phone_number")}
                    value={formData.alter_phone_number}
                    onChange={handleChange}
                    placeholder="Ex: 9876543210"
                    maxLength={10}
                  />
                </Field>

                <Field label="Email" error={errors.email} className="cf-span-2">
                  <input
                    name="email"
                    className={inputCls("email")}
                    value={formData.email}
                    onChange={handleChange}
                    placeholder="example@domain.com"
                  />
                </Field>
              </div>
            </Section>

            {/* ---- 3. KYC ---- */}
            <Section title="KYC & identity">
              <div className="cf-grid">
                <Field
                  label="Aadhaar Number"
                  required
                  error={errors.aadhar_card_number}
                >
                  <input
                    name="aadhar_card_number"
                    className={inputCls("aadhar_card_number")}
                    value={formData.aadhar_card_number}
                    onChange={handleChange}
                    onBlur={handleCheckAadhaar}
                    placeholder="123456789012"
                    maxLength={12}
                  />
                </Field>

                <Field label="KYC Type">
                  <select
                    value={kyc.doc_type}
                    onChange={(e) =>
                      setkyc((prev) => ({ ...prev, doc_type: e.target.value }))
                    }
                    className="cf-input"
                  >
                    <option value="AADHAR">Aadhaar</option>
                    <option value="PAN">PAN</option>
                    <option value="VOTER">Voter ID</option>
                    <option value="DL">Driving License</option>
                  </select>
                </Field>

                <Field label="KYC Number">
                  <input
                    value={kyc.doc_number}
                    onChange={(e) => {
                      let val = e.target.value;

                      switch (kyc.doc_type) {
                        case "AADHAR":
                          val = val.replace(/\D/g, "").slice(0, 12);
                          break;
                        case "PAN":
                          val = val.toUpperCase().slice(0, 10);
                          break;
                        case "VOTER":
                          val = val.replace(/[^A-Za-z0-9]/g, "").slice(0, 15);
                          break;
                        case "DL":
                          val = val.replace(/[^A-Za-z0-9-]/g, "").slice(0, 20);
                          break;
                        default:
                          break;
                      }

                      setkyc((prev) => ({ ...prev, doc_number: val }));
                    }}
                    maxLength={
                      kyc.doc_type === "AADHAR"
                        ? 12
                        : kyc.doc_type === "PAN"
                          ? 10
                          : kyc.doc_type === "VOTER"
                            ? 15
                            : 20
                    }
                    className="cf-input"
                    placeholder={
                      kyc.doc_type === "AADHAR"
                        ? "Enter 12 digit Aadhaar"
                        : kyc.doc_type === "PAN"
                          ? "ABCDE1234F"
                          : kyc.doc_type === "VOTER"
                            ? "Enter Voter ID"
                            : "Enter DL Number"
                    }
                  />
                </Field>

                <Field label="KYC Verified">
                  <div className="cf-radios">
                    <label className="cf-radio cf-radio-yes">
                      <input
                        type="radio"
                        name="kyc_verified"
                        checked={kyc.verified === 1}
                        onChange={() => setkyc((p) => ({ ...p, verified: 1 }))}
                      />
                      <span>Yes</span>
                    </label>

                    <label className="cf-radio cf-radio-no">
                      <input
                        type="radio"
                        name="kyc_verified"
                        disabled={user?.role !== "ADMIN"}
                        checked={kyc.verified === 0}
                        onChange={() => setkyc((p) => ({ ...p, verified: 0 }))}
                      />
                      <span>No</span>
                    </label>
                  </div>
                </Field>

                <Field
                  label="ID Proof"
                  required
                  error={errors.id_card_photo}
                  className="cf-span-2"
                >
                  <Whisper
                    placement="top"
                    trigger="hover"
                    speaker={
                      <Tooltip>
                        <b>Allowed Files:</b> PDF, JPG, JPEG, PNG (Max 10MB)
                      </Tooltip>
                    }
                  >
                    <div
                      className={`${inputCls("id_card_photo")} cf-upload`}
                      onClick={() => triggerFileInput("idPhotoInput")}
                    >
                      <span className="cf-upload-name">{idProofName}</span>
                      <img src={UploadIcon} alt="Upload" className="cf-upload-icon" />
                    </div>
                  </Whisper>
                  <input
                    id="idPhotoInput"
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png"
                    onChange={handleChange}
                    name="id_card_photo"
                    style={{ display: "none" }}
                  />
                </Field>
              </div>
            </Section>

            {/* ---- 4. Address ---- */}
            <Section title="Address">
              <div className="cf-grid">
                <Field
                  label="Address"
                  required
                  error={errors.address}
                  hint={`${formData.address.length}/250`}
                  className="cf-span-2"
                >
                  <input
                    name="address"
                    className={inputCls("address")}
                    value={formData.address}
                    onChange={handleChange}
                    placeholder="House No, Street, Area, City"
                    maxLength={250}
                  />
                </Field>

                <Field label="Pin Code" required error={errors.pincode}>
                  <input
                    name="pincode"
                    className={inputCls("pincode")}
                    value={formData.pincode}
                    onChange={handleChange}
                    placeholder="560001"
                    maxLength={6}
                  />
                </Field>

                <Field label="City" required error={errors.city}>
                  <input
                    name="city"
                    className={inputCls("city")}
                    value={formData.city}
                    onChange={handleChange}
                    placeholder="Ex: Madurai"
                  />
                </Field>

                <Field label="District" required error={errors.district}>
                  <input
                    name="district"
                    className={inputCls("district")}
                    value={formData.district}
                    onChange={handleChange}
                    placeholder="Ex: Theni"
                  />
                </Field>

                <Field label="State" required error={errors.state}>
                  <input
                    name="state"
                    className={inputCls("state")}
                    value={formData.state}
                    onChange={handleChange}
                    placeholder="Ex: Tamil Nadu"
                  />
                </Field>

                <Field label="Country" required error={errors.country}>
                  <input
                    name="country"
                    className={inputCls("country")}
                    value={formData.country}
                    onChange={handleChange}
                    placeholder="Ex: India"
                  />
                </Field>
              </div>
            </Section>

            {/* ---- Actions ---- */}
            <div className="cf-actions">
              <Link to="/customerDetails" className="cf-btn cf-btn-back">
                Back
              </Link>
              <button
                type="submit"
                disabled={isSubmitting}
                className="cf-btn cf-btn-submit"
              >
                {isSubmitting
                  ? isEdit
                    ? "Updating..."
                    : "Saving..."
                  : isEdit
                    ? "Update Customer"
                    : "Add Customer"}
              </button>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}

export default CustomerForm;
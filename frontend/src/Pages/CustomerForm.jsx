import React, { useEffect, useState, useRef, useContext } from "react";
import { DatePicker } from "rsuite";
import UploadIcon from "../svg/upload.svg";
import GoldGrowth from "../Images/goldbag.png";
import Gold from "../Images/handshake.png";
import { Link, useNavigate } from "react-router-dom";
import { useLocation } from "react-router-dom";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faCamera, faTimes, faUpload } from "@fortawesome/free-solid-svg-icons";
import Api from "../api/api";
import showModal from "../Components/PopupModels";
import { Tooltip, Whisper } from "rsuite";
import "../Styles/CustomerForm.css";
import UserContext from "../Context/UserContext";

import { toast } from "../utils/toast";
import { log } from "../utils/logger";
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
  const tenant_name = user?.tenant_name;
  const username = user?.username;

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
  // Fetch location on pincode change

  useEffect(() => {
    if (passedState?.selectedCustomer?.kyc) {
      setkyc({
        doc_type: passedState.selectedCustomer.kyc.doc_type || "AADHAR",
        doc_number: passedState.selectedCustomer.kyc.doc_number || "",
        verified: passedState.selectedCustomer.kyc.verified ?? 0,
      });
    }
  }, [passedState?.selectedCustomer]);

  // EDIT MODE: when the list navigates here with only { customer_id } (no full
  // selectedCustomer object), fetch the customer and prefill the form. This is
  // what makes "Edit customer" actually work.
  useEffect(() => {
    const editId =
      passedState?.customer_id ||
      passedState?.selectedCustomer?.customer_id;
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
        if (c.customer_photo) setImagePreview(c.customer_photo);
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

  // Validation logic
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

  // Handlers
  const handleDateChange = (value) => {
    setFormData((prev) => ({ ...prev, date_of_birth: value }));
    validateField("date_of_birth", value);
  };

  const validateKYC = () => {
    let error = "";
    let value = kyc.doc_number?.trim();

    if (!value) {
      toast.warning("KYC Number is required");
      return false;
    }

    switch (kyc.doc_type) {
      case "AADHAR":
        if (!/^\d{12}$/.test(value)) {
          error = "Aadhaar must be exactly 12 digits";
        }
        break;

      case "PAN":
        value = value.toUpperCase(); // 🔥 auto uppercase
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

    const maxFileSize = 10 * 1024 * 1024; // ⭐ 10MB LIMIT

    if (name === "customer_photo" || name === "id_card_photo") {
      const file = files[0];
      if (!file) return;

      // ⭐ Validate file type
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

      // ⭐ Validate file size (10MB)
      if (file.size > maxFileSize) {
        toast.warning("File size must be less than 10MB");
        return;
      }

      // Set file
      setFormData((prev) => ({ ...prev, [name]: file }));
      validateField(name, file);
      setCapturedImage(null);

      // Preview image
      if (name === "customer_photo") {
        const url = URL.createObjectURL(file);
        setImagePreview(url);
        return () => URL.revokeObjectURL(url);
      }
    } else {
      // Normal text fields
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

  const openCamera = async () => {
    // Prevent double click if already opening or open
    if (showCamera) return;

    setShowCamera(true); // Show UI immediately

    try {
      // Stop existing streams
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }

      // Request camera stream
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

        // Wait for video to be loaded before showing it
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

      // Close camera UI if failed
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

    // Check if video is ready to be captured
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

      // Update form data and captured image
      setFormData((prev) => ({ ...prev, customer_photo: file }));
      setCapturedImage(URL.createObjectURL(blob));
      setImagePreview(null); // Clear file preview if any

      // Close camera after capture
      closeCamera();

      // Validate the captured photo
      validateField("customer_photo", file);
    }, "image/jpeg");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (isSubmitting) return; // 🚫 prevent double click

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
    const hasEmptyRequired = requiredFields.some((field) => {
      if (field === "customer_photo") return !formData[field] && !capturedImage;
      return !formData[field];
    });

    if (hasErrors || hasEmptyRequired) {
      toast.warning("Please fill all required fields correctly!");
      return;
    }

    if (!validateKYC()) return;

    const confirm = await showModal("Add Customer");
    if (!confirm) return;

    setIsSubmitting(true); // 🔥 START LOADING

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
          doc_type: kyc.doc_type,
          doc_number: kyc.doc_number,
          verified: kyc.verified,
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
      setIsSubmitting(false); // 🔥 STOP LOADING
    }
  };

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
        // On edit, customer_photo / id_card_photo come back as path STRINGS
        // (not File objects). Sending a string to the file-upload middleware
        // breaks the update, so skip photo fields unless the user picked a NEW
        // file. The backend keeps the existing image when the field is absent.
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

  // Photo source logic — prioritize capturedImage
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

  return (
    <div className="CustomerFormMain">
      <div className="CustomerFormLeft">
        {/* ===== HEADER ===== */}
        <div className="CustomerFormHead">
          <div className="CustomerFormHead-1">
            <h1 className="FormHeading">
              {passedState?.customer_id ||
              passedState?.selectedCustomer?.customer_id
                ? "Edit Customer Details"
                : "Customer Registration Form"}
            </h1>
            <img className="FormHeadIcon" src={Gold} alt="Gold Loan" />
          </div>

          {/* ===== PHOTO UPLOAD ===== */}
          <div className="CustomerFormHead-2">
            <input
              id="customerPhotoInput"
              type="file"
              accept="image/jpeg,image/png"
              onChange={handleChange}
              name="customer_photo"
              style={{ display: "none" }}
              required
            />

            <div
              className="relative"
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
              }}
            >
              {/* Required Star */}
              <span className="absolute top-[-10px] right-[-10px] text-danger text-xl font-bold z-20">
                *
              </span>

              {showCamera ? (
                <div className="customer-photo-container">
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    style={{
                      width: "100%",
                      height: "100%",
                      objectFit: "cover",
                      borderRadius: "50%",
                    }}
                  />
                  <div className="absolute bottom-0 w-full flex justify-center gap-2 mb-2 z-20">
                    <button
                      onClick={takePhoto}
                      className="bg-ink-800 text-white p-2 rounded-full hover:bg-ink-800"
                    >
                      <FontAwesomeIcon icon={faCamera} />
                    </button>
                    <button
                      onClick={closeCamera}
                      className="bg-gray-500 text-white p-2 rounded-full hover:bg-gray-600"
                    >
                      <FontAwesomeIcon icon={faTimes} />
                    </button>
                  </div>
                </div>
              ) : (
                <div
                  className="customer-photo-container"
                  onClick={() => triggerFileInput("customerPhotoInput")}
                >
                  {getPhotoSrc() ? (
                    <img src={getPhotoSrc()} alt="Customer" />
                  ) : (
                    <div className="text-center text-gray-500">
                      <FontAwesomeIcon
                        icon={faCamera}
                        className="text-2xl mb-1"
                      />
                      <div>Upload Photo</div>
                    </div>
                  )}
                </div>
              )}

              <canvas ref={canvasRef} style={{ display: "none" }} />

              {/* Camera Button */}
              <button
                onClick={openCamera}
                disabled={showCamera}
                className="mt-3 bg-ink-800 text-white px-4 py-2 rounded-full shadow hover:bg-ink-800 disabled:opacity-50 disabled:cursor-not-allowed"
                title="Capture from Camera"
              >
                <FontAwesomeIcon icon={faCamera} /> Capture
              </button>
            </div>
          </div>
        </div>

        {/* ===== FORM ===== */}
        <form
          className="CustomerForm"
          onSubmit={(e) => {
            const editId =
              passedState?.selectedCustomer?.customer_id ||
              passedState?.customer_id;
            return editId ? handleUpdate(e, editId) : handleSubmit(e);
          }}
        >
          {/* === Name Fields === */}
          <div className="CustomerForm-1">
            <div className="Fields">
              <div className="feilds-with-err">
                <label className="Labels">
                  First Name <span>*</span>
                </label>
                {errors.first_name && (
                  <p className="error-message">{errors.first_name}</p>
                )}
              </div>
              <div className="relative">
                <input
                  name="first_name"
                  className={
                    errors.first_name ? "InputsText error-feild" : "InputsText"
                  }
                  value={formData.first_name}
                  onChange={handleChange}
                  placeholder="Ex: John"
                />
              </div>
            </div>
            <div className="Fields">
              <div className="feilds-with-err">
                <label className="Labels">
                  Last Name <span>*</span>
                </label>
                {errors.last_name && (
                  <p className="error-message">{errors.last_name}</p>
                )}
              </div>
              <div className="relative">
                <input
                  name="last_name"
                  className={
                    errors.last_name ? "InputsText error-feild" : "InputsText"
                  }
                  value={formData.last_name}
                  onChange={handleChange}
                  placeholder="Ex: Cena"
                />
              </div>
            </div>
          </div>

          {/* === DOB & Gender === */}
          <div className="CustomerForm-1">
            <div className="Fields">
              <div className="feilds-with-err">
                <label className="Labels">
                  Date of Birth <span>*</span>
                </label>
                {errors.date_of_birth && (
                  <p className="error-message">{errors.date_of_birth}</p>
                )}
              </div>
              <div className="relative" style={{ height: "52px" }}>

                <DatePicker
                  format="dd-MMM-yyyy"
                  onChange={handleDateChange}
                  value={formData.date_of_birth}
                  shouldDisableDate={(date) => date > today}
                  placeholder="04-Dec-2025"
                  className={`InputsText ${
                    errors.date_of_birth ? "error-feild" : ""
                  }`}
                  style={{
                    width: "100%",
                    height: "100%",
                    paddingTop: "7px",
                  }}
                  container={() => document.querySelector(".CustomerForm")}
                />
              </div>
            </div>
            <div className="Fields">
              <div className="feilds-with-err">
                <label className="Labels">
                  Gender <span>*</span>
                </label>
                {errors.gender && (
                  <p className="error-message">{errors.gender}</p>
                )}
              </div>
              <div className="relative">
                <select
                  name="gender"
                  className={
                    errors.gender ? "InputsText error-feild" : "InputsText"
                  }
                  value={formData.gender}
                  onChange={handleChange}
                >
                  <option value="M">Male</option>
                  <option value="F">Female</option>
                  <option value="O">OTHERS</option>
                </select>
              </div>
            </div>
          </div>

          {/* === Phone Numbers === */}
          <div className="CustomerForm-1">
            <div className="Fields">
              <div className="feilds-with-err">
                <label className="Labels">
                  Phone Number <span>*</span>
                </label>
                {errors.phone_number && (
                  <p className="error-message">{errors.phone_number}</p>
                )}
              </div>
              <div className="relative">
                <input
                  name="phone_number"
                  className={
                    errors.phone_number
                      ? "InputsText error-feild"
                      : "InputsText"
                  }
                  value={formData.phone_number}
                  onChange={handleChange}
                  placeholder="Ex: 9876543210"
                  maxLength={10}
                />
              </div>
            </div>
            <div className="Fields">
              <div className="feilds-with-err">
                <label className="Labels">Alternate Phone Number</label>
                {errors.alter_phone_number && (
                  <p className="error-message">{errors.alter_phone_number}</p>
                )}
              </div>
              <div className="relative">
                <input
                  name="alter_phone_number"
                  className={
                    errors.alter_phone_number
                      ? "InputsText error-feild"
                      : "InputsText"
                  }
                  value={formData.alter_phone_number}
                  onChange={handleChange}
                  placeholder="Ex: 9876543210"
                  maxLength={10}
                />
              </div>
            </div>
          </div>

          {/* === Aadhaar + KYC === */}

          {/* 🔹 ROW 1: Aadhaar + KYC Type */}
          <div className="CustomerForm-1">
            {/* Aadhaar */}
            <div className="Fields">
              <div className="feilds-with-err">
                <label className="Labels">
                  Aadhaar Number <span>*</span>
                </label>
                {errors.aadhar_card_number && (
                  <p className="error-message">{errors.aadhar_card_number}</p>
                )}
              </div>
              <div className="relative">
                <input
                  name="aadhar_card_number"
                  className={
                    errors.aadhar_card_number
                      ? "InputsText error-feild"
                      : "InputsText"
                  }
                  value={formData.aadhar_card_number}
                  onChange={handleChange}
                  onBlur={handleCheckAadhaar}
                  placeholder="123456789012"
                  maxLength={12}
                />
              </div>
            </div>

            {/* KYC Type */}
            <div className="Fields">
              <label className="Labels">KYC Type</label>
              <select
                value={kyc.doc_type}
                onChange={(e) =>
                  setkyc((prev) => ({ ...prev, doc_type: e.target.value }))
                }
                className="InputsText"
              >
                <option value="AADHAR">Aadhaar</option>
                <option value="PAN">PAN</option>
                <option value="VOTER">Voter ID</option>
                <option value="DL">Driving License</option>
              </select>
            </div>
          </div>

          {/* 🔹 ROW 2: KYC Number + Verified */}
          <div className="CustomerForm-1">
            {/* KYC Number */}
            <div className="Fields">
              <label className="Labels">KYC Number</label>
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

                  setkyc((prev) => ({
                    ...prev,
                    doc_number: val,
                  }));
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
                className="InputsText"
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
            </div>

            {/* KYC Verified */}
            <div className="Fields">
              <label className="Labels">KYC Verified</label>

              <div className="flex gap-4 mt-2">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    name="kyc_verified"
                    checked={kyc.verified === 1}
                    onChange={() => setkyc((p) => ({ ...p, verified: 1 }))}
                  />
                  <span className="text-green-600 font-medium">Yes</span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    name="kyc_verified"
                    disabled={user?.role !== "ADMIN"}
                    checked={kyc.verified === 0}
                    onChange={() => setkyc((p) => ({ ...p, verified: 0 }))}
                  />
                  <span className="text-red-600 font-medium">No</span>
                </label>
              </div>
            </div>
          </div>

          <div className="CustomerForm-1">
            {/* 🔹 ID PROOF */}
            <div className="Fields">
              <div className="feilds-with-err">
                <label className="Labels">
                  ID Proof <span>*</span>
                </label>
                {errors.id_card_photo && (
                  <p className="error-message">{errors.id_card_photo}</p>
                )}
              </div>

              <Whisper
                placement="top"
                trigger="hover"
                speaker={
                  <Tooltip>
                    <b>Allowed Files:</b> PDF, JPG, JPEG, PNG (Max 10MB)
                  </Tooltip>
                }
              >
                <div className="relative">

                  <div
                    className="InputsText flex items-center cursor-pointer pr-4"
                    onClick={() => triggerFileInput("idPhotoInput")}
                  >
                    <span className="flex-1 truncate text-[#4d4e44]">
                      {formData.id_card_photo instanceof File
                        ? formData.id_card_photo.name
                        : formData.id_card_photo
                          ? formData.id_card_photo.split("/").pop() ||
                            "Uploaded Document"
                          : "Click to upload ID Proof"}
                    </span>

                    <img
                      src={UploadIcon}
                      alt="Upload"
                      className="w-5 h-5 ml-auto"
                    />
                  </div>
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
            </div>

            {/* 🔹 EMAIL */}
            <div className="Fields">
              <div className="feilds-with-err">
                <label className="Labels">Email</label>
                {errors.email && (
                  <p className="error-message">{errors.email}</p>
                )}
              </div>

              <div className="relative">
                <input
                  name="email"
                  className={
                    errors.email ? "InputsText error-feild" : "InputsText"
                  }
                  value={formData.email}
                  onChange={handleChange}
                  placeholder="example@domain.com"
                />
              </div>
            </div>
          </div>

          {/* === Address === */}
          <div className="full-Fields">
            <div className="feilds-with-err">
              <label className="Labels">
                Address <span>*</span>
              </label>
              {errors.address ? (
                <p className="error-message">{errors.address}</p>
              ) : (
                <p className="error-message text-gray-500">
                  {formData.address.length}/250
                </p>
              )}
            </div>
            <div className="relative">
              <input
                name="address"
                className={
                  errors.address ? "InputsText error-feild" : "InputsText"
                }
                value={formData.address}
                onChange={handleChange}
                placeholder="House No, Street, Area, City"
                maxLength={250}
              />
            </div>
          </div>

          {/* === Location Fields === */}
          <div className="CustomerForm-1">
            {/* PINCODE */}
            <div className="Fields">
              <div className="feilds-with-err">
                <label className="Labels">
                  Pin Code <span>*</span>
                </label>

                {errors.pincode && (
                  <p className="error-message">{errors.pincode}</p>
                )}
              </div>

              <div className="relative">

                <input
                  name="pincode"
                  className={
                    errors.pincode ? "InputsText error-feild" : "InputsText"
                  }
                  value={formData.pincode}
                  onChange={handleChange}
                  placeholder="560001"
                  maxLength={6}
                />
              </div>
            </div>

            {/* CITY */}
            <div className="Fields">
              <div className="feilds-with-err">
                <label className="Labels">
                  City <span>*</span>
                </label>

                {errors.city && <p className="error-message">{errors.city}</p>}
              </div>

              <div className="relative">

                <input
                  name="city"
                  className={
                    errors.city ? "InputsText error-feild" : "InputsText"
                  }
                  value={formData.city}
                  onChange={handleChange}
                  placeholder="Ex: Madurai"
                />
              </div>
            </div>

            {/* DISTRICT */}
            <div className="Fields">
              <div className="feilds-with-err">
                <label className="Labels">
                  District <span>*</span>
                </label>

                {errors.district && (
                  <p className="error-message">{errors.district}</p>
                )}
              </div>

              <div className="relative">

                <input
                  name="district"
                  className={
                    errors.district ? "InputsText error-feild" : "InputsText"
                  }
                  value={formData.district}
                  onChange={handleChange}
                  placeholder="Ex: Theni"
                />
              </div>
            </div>

            {/* STATE */}
            <div className="Fields">
              <div className="feilds-with-err">
                <label className="Labels">
                  State <span>*</span>
                </label>

                {errors.state && (
                  <p className="error-message">{errors.state}</p>
                )}
              </div>

              <div className="relative">

                <input
                  name="state"
                  className={
                    errors.state ? "InputsText error-feild" : "InputsText"
                  }
                  value={formData.state}
                  onChange={handleChange}
                  placeholder="Ex: Tamil Nadu"
                />
              </div>
            </div>

            {/* COUNTRY */}
            <div className="Fields">
              <div className="feilds-with-err">
                <label className="Labels">
                  Country <span>*</span>
                </label>

                {errors.country && (
                  <p className="error-message">{errors.country}</p>
                )}
              </div>

              <div className="relative">

                <input
                  name="country"
                  className={
                    errors.country ? "InputsText error-feild" : "InputsText"
                  }
                  value={formData.country}
                  onChange={handleChange}
                  placeholder="Ex: India"
                />
              </div>
            </div>
          </div>

          {/* === ACTIONS === */}
          <div className="FooterButtons">
            <div className="d-flex flex-column flex-md-row justify-content-md-between gap-3">
              <Link
                to="/customerDetails"
                className="BackButton w-100 w-md-auto text-center"
              >
                Back
              </Link>
              <button
                type="submit"
                disabled={isSubmitting}
                className="SubmitButton w-100 w-md-auto"
              >
                {(() => {
                  const isEdit =
                    passedState?.selectedCustomer?.customer_id ||
                    passedState?.customer_id;
                  if (isSubmitting) return isEdit ? "Updating..." : "Saving...";
                  return isEdit ? "Update Customer" : "Add Customer";
                })()}
              </button>
            </div>
          </div>
        </form>
      </div>

      <div className="CustomerFormRight">
        <img className="GoldGrowth" src={GoldGrowth} alt="Gold Growth" />
      </div>
    </div>
  );
}

export default CustomerForm;

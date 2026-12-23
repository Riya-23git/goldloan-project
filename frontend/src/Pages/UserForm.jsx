// src/Pages/UserForm.jsx
import React, { useEffect, useState, useRef, useContext } from "react";
import { DatePicker } from "rsuite";
import UploadIcon from "../svg/upload.svg";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faCamera, faTimes } from "@fortawesome/free-solid-svg-icons";
import Api from "../api/api";
import showModal from "../Components/PopupModels";
import UserContext from "../Context/UserContext";
// import axios from "axios";
import { Tooltip, Whisper } from "rsuite";
import "../Styles/UserForm.css";
import "../Styles/entity-form.css";

import { toast } from "../utils/toast";
import { log } from "../utils/logger";
function UserForm() {
  const navigate = useNavigate();
  const { state } = useLocation();

  const passedUser = state?.user || null;
  log.sensitive("passedUser", passedUser);
  const passedTenantId = state?.tenant_id || null;
  const passedTenantName = state?.tenant_name || null;

  const { user, setUser } = useContext(UserContext);
  const currentUserRole = user?.role;
  const tenantId = user?.tenant_id;
  const branchId = user?.branch_id;

  const [branchData, setBranchData] = useState([]);

  const [imagePreview, setImagePreview] = useState(null);
  const [capturedImage, setCapturedImage] = useState(null);
  const [showCamera, setShowCamera] = useState(false);
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);

  const [usernameStatus, setUsernameStatus] = useState(null);
  const [usernameError, setUsernameError] = useState("");

  const [errors, setErrors] = useState({});

  const [formData, setFormData] = useState({
    first_name: passedUser?.first_name || "",
    last_name: passedUser?.last_name || "",
    keycloak_id: passedUser?.keycloak_id || "",
    date_of_birth: passedUser?.date_of_birth
      ? new Date(passedUser.date_of_birth)
      : null,
    email: passedUser?.email || "",
    phone_number: passedUser?.phone_number || "",
    gender: passedUser?.gender || "MALE",
    user_photo: passedUser?.user_photo || "",
    id_card_photo: passedUser?.id_card_photo || "",
    aadhaar_number: passedUser?.aadhaar_number || "",
    address: passedUser?.address || "",
    pincode: passedUser?.pincode || "",
    city: passedUser?.city || "",
    district: passedUser?.district || "",
    state: passedUser?.state || "",
    country: passedUser?.country || "",
    username: passedUser?.username || "",
    password: "",
    role: passedUser?.role || "",
    branch_ids: Array.isArray(passedUser?.branches)
      ? passedUser.branches.map((b) => b.branch_id)
      : [],

    status: passedUser?.status === "IA" ? "IA" : "A",
  });

  // =========== helper: username rules ===========
  const validateUsernameRules = (value) => {
    if (!/[A-Z]/.test(value))
      return "Must contain at least one uppercase letter";
    if (!/[a-z]/.test(value))
      return "Must contain at least one lowercase letter";
    if (!/[0-9]/.test(value)) return "Must contain at least one number";
    if (!/[@$._]/.test(value))
      return "Must contain one special symbol (@, $, ., _)";
    if (!/^[A-Za-z0-9@$._]+$/.test(value))
      return "Only letters, numbers and @ $ . _ allowed";
    if (value.length < 6) return "Username must be at least 6 characters";
    return "";
  };

  // ------------------------------
  // Fetch branch for ADMIN or MANAGER
  // ------------------------------
  const getBranchList = async () => {
    if (!["ADMIN", "MANAGER"].includes(currentUserRole)) return;
    try {
      const res = await Api.get(`/branch/${tenantId}`, {
        headers: {
          "x-client-id": sessionStorage.getItem("client_id"),
        },
      });
      setBranchData(res.data.data || []);
    } catch (err) {
      console.error("getBranchList error:", err);
      toast.error("Failed to fetch branches");
    }
  };

  useEffect(() => {
    getBranchList();
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
    // eslint-disable-next-line
  }, []);

  // ------------------------------
  // FIXED PINCODE AUTO FILL - SAFE VERSION
  // ------------------------------

  // ------------------------------
  // COMPLETE VALIDATION FUNCTION
  // ------------------------------
  const validateField = (name, value) => {
    let error = "";

    switch (name) {
      case "first_name":
        if (!value || value.trim() === "") error = "First Name is required";
        else if (!/^[A-Za-z\s]+$/.test(value.trim()))
          error = "First Name must contain only letters";
        break;

      case "last_name":
        if (!value || value.trim() === "") error = "Last Name is required";
        else if (!/^[A-Za-z\s]+$/.test(value.trim()))
          error = "Last Name must contain only letters";
        break;

      case "username":
        if (!value || value.trim() === "") error = "Username is required";
        break;

      case "password":
        if (!passedUser && (!value || value.trim() === ""))
          error = "Password is required";
        break;

      case "role":
        if (!value) error = "Role is required";
        break;

      case "phone_number":
        if (!value || value.trim() === "") error = "Phone Number is required";
        else if (value.length !== 10 || !/^[6-9]\d{9}$/.test(value))
          error = "Phone Number must be 10 digits and start with 6-9";
        break;

      case "aadhaar_number":
        if (!value || value.trim() === "") error = "Aadhaar Number is required";
        else if (!/^\d{12}$/.test(value))
          error = "Aadhaar Number must be exactly 12 digits";
        break;

      case "pincode":
        if (!value || value.length !== 6)
          error = "Pincode is required (6 digits)";
        break;

      case "city":
      case "district":
      case "state":
      case "country":
        if (!value || value.trim() === "") {
          error = `${name} is required`;
        }
        break;

      case "user_photo":
        if (!value && !capturedImage && !passedUser?.user_photo)
          error = "User Photo is required";
        break;

      case "id_card_photo":
        if (!value && !passedUser?.id_card_photo)
          error = "ID Proof document is required";
        break;

      case "branch_ids":
        if (!value || (Array.isArray(value) && value.length === 0))
          error = "Branch selection is required";
        break;

      case "email":
        if (value && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value))
          error = "Invalid email format";
        break;

      default:
        break;
    }

    setErrors((prev) => ({ ...prev, [name]: error }));
    return error;
  };

  // ------------------------------
  // Camera Logic
  // ------------------------------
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
        await videoRef.current.play();
      }
    } catch (err) {
      toast.warning("Camera not accessible: " + err.message);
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

    const ctx = canvas.getContext("2d");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    canvas.toBlob((blob) => {
      const file = new File([blob], "captured_photo.jpg", {
        type: "image/jpeg",
      });
      setFormData((prev) => ({ ...prev, user_photo: file }));
      setCapturedImage(URL.createObjectURL(blob));
      validateField("user_photo", file);
    });

    closeCamera();
  };

  // ------------------------------
  // Username blur handler
  // ------------------------------
  const handleBlurUsername = async () => {
    const uname = formData.username?.trim() || "";

    if (!uname) {
      setUsernameError("");
      setUsernameStatus(null);
      return;
    }

    const ruleErr = validateUsernameRules(uname);
    if (ruleErr) {
      setUsernameError(ruleErr);
      setUsernameStatus(null);
      setErrors((prev) => ({ ...prev, username: ruleErr }));
      return;
    }

    setUsernameError("");
    setErrors((prev) => ({ ...prev, username: "" }));

    setUsernameStatus("checking");
    try {
      const res = await Api.post(
        "/user/check-username",
        { username: uname },
        { withCredentials: true },
      );

      if (res.data?.existsAnywhere) {
        setUsernameStatus("exists");
        setUsernameError("Username already exists");
        setErrors((prev) => ({ ...prev, username: "Username already exists" }));
      } else {
        setUsernameStatus("available");
        setUsernameError("");
        setErrors((prev) => ({ ...prev, username: "" }));
      }
    } catch (err) {
      console.error("username check failed:", err);
      setUsernameStatus(null);
    }
  };

  // ------------------------------
  // Input Handler
  // ------------------------------
  const handleChange = (e) => {
    const { name, value, files } = e.target;

    if (name === "user_photo" || name === "id_card_photo") {
      const file = files && files[0];
      if (!file) return;

      setFormData((prev) => ({ ...prev, [name]: file }));
      if (name === "user_photo") {
        const url = URL.createObjectURL(file);
        setImagePreview(url);
      }
      validateField(name, file);
      return;
    }

    let cleanValue = value;

    if (["phone_number", "aadhaar_number", "pincode"].includes(name)) {
      cleanValue = value.replace(/\D/g, "");
    }

    if (name === "role") {
      if (cleanValue === "MANAGER") {
        setFormData((prev) => ({
          ...prev,
          role: cleanValue,
          branch_ids: [],
        }));
        validateField("role", cleanValue);
        return;
      }

      if (cleanValue === "OPERATOR") {
        setFormData((prev) => ({
          ...prev,
          role: cleanValue,
          branch_ids:
            prev.branch_ids && prev.branch_ids.length > 0
              ? [prev.branch_ids[0]]
              : [""],
        }));
        validateField("role", cleanValue);
        return;
      }
    }

    setFormData((prev) => ({ ...prev, [name]: cleanValue }));
    validateField(name, cleanValue);
  };

  const triggerFileInput = (id) => document.getElementById(id).click();

  // ------------------------------
  // Aadhaar Check
  // ------------------------------
  const handleCheckAadhaar = async () => {
    if (!formData.aadhaar_number || formData.aadhaar_number.length !== 12)
      return;

    try {
      const res = await Api.get(
        `/user/getUserByAadharNumberAndTenantId/${formData.aadhaar_number}/${tenantId}`,
      );
      if (res.data?.data?.length > 0) {
        toast.warning("User with this Aadhaar already exists");
      }
    } catch (err) {
      console.error("Aadhaar check failed:", err);
    }
  };

  // ------------------------------
  // Get final photo source
  // ------------------------------
  const getPhotoSrc = () => {
    if (capturedImage) return capturedImage;
    if (imagePreview) return imagePreview;
    if (passedUser?.user_photo)
      return `${import.meta.env.VITE_PHOTO_URL}/${passedUser.user_photo}`;
    return null;
  };

  // ------------------------------
  // Submit Logic
  // ------------------------------
  const handleSubmit = async (e) => {
    e.preventDefault();

    let hasError = false;

    const requiredFields = [
      "first_name",
      "last_name",
      "username",
      "password",
      "role",
      "phone_number",
      "aadhaar_number",
      "pincode",
      "user_photo",
      "id_card_photo",
    ];

    requiredFields.forEach((field) => {
      const err = validateField(field, formData[field]);
      if (err) hasError = true;
    });

    if (["ADMIN", "MANAGER"].includes(currentUserRole)) {
      if (
        (formData.role === "MANAGER" || formData.role === "OPERATOR") &&
        (!formData.branch_ids || formData.branch_ids.length === 0)
      ) {
        setErrors((prev) => ({
          ...prev,
          branch_ids:
            formData.role === "MANAGER"
              ? "At least one branch is required"
              : "Branch is required",
        }));
        hasError = true;
      }
    }

    if (usernameError) hasError = true;

    if (hasError) {
      toast.warning("Please fix all errors before submitting");
      return;
    }

    const payload = { ...formData };

    if (currentUserRole === "DEV") {
      payload.tenant_id = passedTenantId || user?.tenant_id;
      payload.branch_id = "";
    }
    if (currentUserRole === "ADMIN") {
      payload.tenant_id = user?.tenant_id;
      payload.branch_ids = formData.branch_ids || [];
    }
    if (currentUserRole === "MANAGER") {
      payload.tenant_id = user?.tenant_id;
      payload.branch_ids = user?.branch_id;
    }

    payload.date_of_birth = formData.date_of_birth
      ? new Date(
          formData.date_of_birth.getTime() -
            formData.date_of_birth.getTimezoneOffset() * 60000,
        )
          .toISOString()
          .split("T")[0]
      : "";

    payload.created_by = user?.username;
    payload.status = formData.status ? "A" : "IA";

    const confirm = await showModal("Add User");
    if (!confirm) return;

    const sendData = new FormData();
    Object.entries(payload).forEach(([k, v]) => {
      sendData.append(k, v);
    });

    try {
      await Api.post(`/user/addUser`, sendData, {
        headers: {
          "x-client-id": sessionStorage.getItem("client_id"),
          "Content-Type": "multipart/form-data",
        },
      });

      toast.success("User Created Successfully");
      setTimeout(() => navigate("/UserDetails"), 2000);
    } catch (err) {
      console.error(err);
      toast.error(err.response?.data?.message || "Failed to add user");
    }
  };

  // ------------------------------
  // Update Logic
  // ------------------------------
  const handleUpdate = async (e, user_id) => {
    e.preventDefault();

    let hasError = false;

    const requiredFields = [
      "first_name",
      "last_name",
      "username",
      "role",
      "phone_number",
      "aadhaar_number",
      "pincode",
      "user_photo",
      "id_card_photo",
    ];

    requiredFields.forEach((field) => {
      const err = validateField(field, formData[field]);
      if (err) hasError = true;
    });

    if (["ADMIN", "MANAGER"].includes(currentUserRole)) {
      if (
        (formData.role === "MANAGER" || formData.role === "OPERATOR") &&
        (!formData.branch_ids || formData.branch_ids.length === 0)
      ) {
        setErrors((prev) => ({
          ...prev,
          branch_ids: "Branch selection is required",
        }));
        hasError = true;
      }
    }

    if (hasError) {
      toast.warning("Please fix all errors before updating");
      return;
    }

    const payload = { ...formData };

    if (currentUserRole === "DEV") {
      payload.tenant_id = passedTenantId;
      payload.branch_id = "";
    }
    if (currentUserRole === "ADMIN") {
      payload.tenant_id = tenantId;
      payload.branch_ids = formData.branch_ids || [];
    }
    if (currentUserRole === "MANAGER") {
      payload.tenant_id = user?.tenant_id;
      payload.branch_ids = user?.branch_id;
    }

    payload.user_id = user_id;
    payload.updated_by = user?.username;

    const confirm = await showModal("Update User");
    if (!confirm) return;

    const sendData = new FormData();
    Object.entries(payload).forEach(([k, v]) => {
      sendData.append(k, v);
    });

    log.sensitive("Updating user with data:", payload);

    try {
      await Api.put(`/user/updateUser/${user_id}`, sendData, {
        headers: {
          "x-client-id": sessionStorage.getItem("client_id"),
          "Content-Type": "multipart/form-data",
        },
      });

      toast.success("User Updated Successfully");
      setTimeout(() => navigate("/UserDetails"), 2000);
    } catch (err) {
      console.error(err);
      toast.error(err.response?.data?.message || "Failed to update user");
    }
  };

  // ------------------------------
  // RENDER UI
  // ------------------------------
  return (
    <div className="CustomerFormMain">
      <div className="CustomerFormLeft">
        <div className="CustomerFormHead">
          <div className="CustomerFormHead-1">
            <h1 className="FormHeading">User Registration Form</h1>
          </div>

          {/* Photo */}
          <div className="CustomerFormHead-2">
            <input
              id="userPhotoInput"
              type="file"
              accept="image/jpeg,image/png"
              onChange={handleChange}
              name="user_photo"
              style={{ display: "none" }}
            />
            <span className="absolute top-[-10px] right-[-10px] text-danger text-xl font-bold z-20">
              *
            </span>

            <div className="relative">
              {showCamera ? (
                <div
                  className="customer-photo-container"
                  style={{
                    width: "160px",
                    height: "160px",
                    borderRadius: "50%",
                    overflow: "hidden",
                    border: "3px solid var(--primary-color)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor: "#f8f9fa",
                    position: "relative",
                  }}
                >
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    style={{
                      width: "100%",
                      height: "100%",
                      objectFit: "cover",
                    }}
                  />

                  <div className="absolute bottom-0 w-full flex justify-center gap-2 mb-2">
                    <button
                      onClick={takePhoto}
                      className="bg-ink-800 text-white p-2 rounded-full"
                    >
                      <FontAwesomeIcon icon={faCamera} />
                    </button>
                    <button
                      onClick={closeCamera}
                      className="bg-gray-500 text-white p-2 rounded-full"
                    >
                      <FontAwesomeIcon icon={faTimes} />
                    </button>
                  </div>
                </div>
              ) : (
                <div
                  className="customer-photo-container"
                  style={{
                    width: "160px",
                    height: "160px",
                    borderRadius: "50%",
                    overflow: "hidden",
                    border: "3px solid var(--primary-color)",
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor: "#f8f9fa",
                  }}
                  onClick={() => triggerFileInput("userPhotoInput")}
                >
                  {getPhotoSrc() ? (
                    <img
                      src={getPhotoSrc()}
                      alt="profile"
                      style={{
                        width: "100%",
                        height: "100%",
                        objectFit: "cover",
                      }}
                    />
                  ) : (
                    <div style={{ textAlign: "center" }}>
                      <FontAwesomeIcon icon={faCamera} size="lg" />
                      <div>Upload Photo</div>
                    </div>
                  )}
                </div>
              )}

              <canvas ref={canvasRef} style={{ display: "none" }} />

              <button
                onClick={openCamera}
                disabled={showCamera}
                className="absolute -bottom-11 right-5 bg-ink-800 text-white px-3.5 py-2.5 rounded-full shadow-lg"
              >
                <FontAwesomeIcon icon={faCamera} />
              </button>
            </div>
          </div>
        </div>

        {currentUserRole === "DEV" && passedTenantId && (
          <p
            style={{
              color: "var(--primary-color)",
              marginTop: "-15px",
              fontWeight: "bold",
            }}
          >
            Creating Admin for Tenant: {passedTenantName}
          </p>
        )}

        <form
          className="CustomerForm"
          onSubmit={(e) =>
            passedUser?.user_id
              ? handleUpdate(e, passedUser.user_id)
              : handleSubmit(e)
          }
        >
          {/* Names */}
          <div className="CustomerForm-1 mt-5">
            <div className="Fields">
              <label className="Labels">
                First Name <span>*</span>
              </label>
              <input
                name="first_name"
                className={`InputsText ${errors.first_name ? "error-feild" : ""}`}
                value={formData.first_name}
                onChange={handleChange}
                placeholder="Ex: John"
              />
              {errors.first_name && (
                <p className="error-message">{errors.first_name}</p>
              )}
            </div>

            <div className="Fields">
              <label className="Labels">
                Last Name <span>*</span>
              </label>
              <input
                name="last_name"
                className={`InputsText ${errors.last_name ? "error-feild" : ""}`}
                value={formData.last_name}
                onChange={handleChange}
                placeholder="Ex: Cena"
              />
              {errors.last_name && (
                <p className="error-message">{errors.last_name}</p>
              )}
            </div>
          </div>

          {/* USERNAME & PASSWORD */}
          <div className="CustomerForm-1">
            <div className="Fields" style={{ position: "relative" }}>
              <label className="Labels">
                Username <span>*</span>
              </label>
              <input
                name="username"
                className={`InputsText ${errors.username || usernameError ? "error-feild" : ""}`}
                value={formData.username}
                onChange={handleChange}
                onBlur={handleBlurUsername}
                placeholder="Ex: Admin@123"
              />
              <div style={{ minHeight: "18px", marginTop: "3px" }}>
                {(errors.username || usernameError) && (
                  <p className="error-message">
                    {errors.username || usernameError}
                  </p>
                )}
                {usernameStatus === "checking" && (
                  <p style={{ color: "#641b2b", fontSize: 13 }}>
                    Checking username...
                  </p>
                )}
                {usernameStatus === "available" && (
                  <p style={{ color: "green", fontSize: 13 }}>
                    Username available ✓
                  </p>
                )}
              </div>
            </div>

            {!passedUser && (
              <div className="Fields">
                <label className="Labels">
                  Password <span>*</span>
                </label>
                <input
                  name="password"
                  type="password"
                  className={`InputsText ${errors.password ? "error-feild" : ""}`}
                  value={formData.password}
                  onChange={handleChange}
                  placeholder="Enter password"
                />
                {errors.password && (
                  <p className="error-message">{errors.password}</p>
                )}
              </div>
            )}
          </div>

          {/* ROLE */}
          <div className="full-Fields">
            <label className="Labels">
              Role <span>*</span>
            </label>
            <select
              name="role"
              className={`InputsText ${errors.role ? "error-feild" : ""}`}
              value={formData.role}
              onChange={handleChange}
            >
              <option value="">-- Select Role --</option>
              {currentUserRole === "DEV" && (
                <option value="ADMIN">Admin</option>
              )}
              {currentUserRole === "ADMIN" && (
                <>
                  <option value="MANAGER">Manager</option>
                  <option value="OPERATOR">Operator</option>
                </>
              )}
              {currentUserRole === "MANAGER" && (
                <option value="OPERATOR">Operator</option>
              )}
            </select>
            {errors.role && <p className="error-message">{errors.role}</p>}
          </div>

          {/* STATUS */}
          <div className="full-Fields">
            <label className="Labels">
              Status <span className="text-red-500">*</span>
            </label>

            <div className="flex items-center gap-3 mt-1">
              <div
                onClick={() =>
                  setFormData((prev) => ({
                    ...prev,
                    status: prev.status === "A" ? "IA" : "A",
                  }))
                }
                className={`relative w-12 h-6 rounded-full cursor-pointer transition-colors duration-300
        ${formData.status === "A" ? "bg-green-500" : "bg-gray-300"}`}
              >
                <div
                  className={`absolute top-[2px] left-[2px] w-5 h-5 bg-white rounded-full shadow-md
          transition-all duration-300
          ${formData.status === "A" ? "translate-x-6" : ""}`}
                />
              </div>
              <span className="font-semibold">
                {formData.status === "A" ? "Active" : "Inactive"}
              </span>
            </div>
          </div>

          {/* BRANCH UI */}
          {["ADMIN", "MANAGER"].includes(currentUserRole) && (
            <div className="full-Fields">
              <label className="Labels">
                Branch <span>*</span>
              </label>

              {formData.role === "MANAGER" && (
                <div
                  style={{
                    border: "1px solid #d1d5db",
                    borderRadius: "10px",
                    padding: "12px 15px",
                    background: "var(--ds-surface)",
                    maxHeight: "180px",
                    overflowY: "auto",
                    boxShadow: "0 1px 2px rgba(0,0,0,0.05)",
                  }}
                >
                  <p
                    style={{
                      marginBottom: "8px",
                      fontSize: "14px",
                      fontWeight: "600",
                      color: "#374151",
                    }}
                  >
                    Select Branches
                  </p>

                  {branchData.length === 0 && (
                    <p style={{ color: "#6b7280", fontSize: "13px" }}>
                      No branches found
                    </p>
                  )}

                  {branchData.map((b) => {
                    const isChecked =
                      Array.isArray(formData.branch_ids) &&
                      formData.branch_ids.includes(b.branch_id);
                    return (
                      <label
                        key={b.branch_id}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          padding: "6px 0",
                          cursor: "pointer",
                          gap: "10px",
                          borderBottom: "1px solid #f1f1f1",
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => {
                            let updated = Array.isArray(formData.branch_ids)
                              ? [...formData.branch_ids]
                              : [];
                            if (isChecked) {
                              updated = updated.filter(
                                (id) => id !== b.branch_id,
                              );
                            } else {
                              updated.push(b.branch_id);
                            }
                            setFormData((prev) => ({
                              ...prev,
                              branch_ids: updated,
                            }));
                            validateField("branch_ids", updated);
                          }}
                        />
                        <span style={{ fontSize: "14px", color: "#111827" }}>
                          {b.branch_name}
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}

              {formData.role === "OPERATOR" && (
                <select
                  name="branch_ids"
                  className={`InputsText ${errors.branch_ids ? "error-feild" : ""}`}
                  value={formData.branch_ids?.[0] || ""}
                  onChange={(e) => {
                    const val = e.target.value;
                    const newVal = val ? [val] : [];
                    setFormData((prev) => ({
                      ...prev,
                      branch_ids: newVal,
                    }));
                    validateField("branch_ids", newVal);
                  }}
                >
                  <option value="">Select Branch</option>
                  {branchData.map((b) => (
                    <option key={b.branch_id} value={b.branch_id}>
                      {b.branch_name}
                    </option>
                  ))}
                </select>
              )}

              {errors.branch_ids && (
                <p className="error-message">{errors.branch_ids}</p>
              )}
            </div>
          )}

          {/* CONTACT */}
          <div className="CustomerForm-1">
            <div className="Fields">
              <label className="Labels">
                Phone Number<span>*</span>
              </label>
              <input
                name="phone_number"
                className={`InputsText ${errors.phone_number ? "error-feild" : ""}`}
                value={formData.phone_number}
                onChange={handleChange}
                maxLength={10}
              />
              {errors.phone_number && (
                <p className="error-message">{errors.phone_number}</p>
              )}
            </div>

            <div className="Fields">
              <label className="Labels">
                Aadhaar Number <span>*</span>
              </label>
              <input
                name="aadhaar_number"
                className={`InputsText ${errors.aadhaar_number ? "error-feild" : ""}`}
                value={formData.aadhaar_number}
                onChange={handleChange}
                // onBlur={handleCheckAadhaar}
                maxLength={12}
              />
              {errors.aadhaar_number && (
                <p className="error-message">{errors.aadhaar_number}</p>
              )}
            </div>
          </div>

          {/* ID Proof */}
          <div className="photoFields">
            <div className="feilds-with-err">
              <label className="Labels">
                ID Proof <span>*</span>
              </label>
            </div>

            <div className="InputsText1">
              <Whisper
                placement="top"
                trigger="hover"
                speaker={
                  <Tooltip>
                    <b>Allowed Files:</b> PDF, JPG, JPEG, PNG
                  </Tooltip>
                }
              >
                <div
                  className="upload-field"
                  onClick={() => triggerFileInput("idPhotoInput")}
                >
                  <i className="bi bi-file-earmark-pdf icon"></i>

                  <span className="upload-text">
                    {formData.id_card_photo instanceof File
                      ? formData.id_card_photo.name
                      : formData.id_card_photo
                        ? formData.id_card_photo.split("/").pop() ||
                          "Uploaded Document"
                        : "Click to upload"}
                  </span>

                  <img src={UploadIcon} alt="Upload" className="Photo-Logo" />
                </div>
              </Whisper>

              <input
                id="idPhotoInput"
                type="file"
                accept=".pdf,.jpg,.jpeg,.png"
                name="id_card_photo"
                onChange={handleChange}
                style={{ display: "none" }}
              />
            </div>
            {errors.id_card_photo && (
              <p className="error-message">{errors.id_card_photo}</p>
            )}
          </div>

          {/* Email */}
          <div className="full-Fields">
            <label className="Labels">Email</label>
            <input
              name="email"
              className={`InputsText ${errors.email ? "error-feild" : ""}`}
              value={formData.email}
              onChange={handleChange}
              placeholder="example@domain.com"
            />
            {errors.email && <p className="error-message">{errors.email}</p>}
          </div>

          {/* Address */}
          <div className="full-Fields">
            <label className="Labels">Address</label>
            <input
              name="address"
              className="InputsText"
              value={formData.address}
              onChange={handleChange}
              placeholder="House No, Street, City"
            />
          </div>

          {/* PIN, City, District, State */}
          <div className="CustomerForm-1">
            {/* PINCODE */}
            <div className="Fields">
              <label className="Labels">
                Pincode <span>*</span>
              </label>

              <input
                name="pincode"
                className={`InputsText ${errors.pincode ? "error-feild" : ""}`}
                value={formData.pincode}
                onChange={handleChange}
                maxLength={6}
                placeholder="600001"
              />

              {errors.pincode && (
                <p className="error-message">{errors.pincode}</p>
              )}
            </div>

            {/* CITY */}
            <div className="Fields">
              <label className="Labels">
                City <span>*</span>
              </label>

              <input
                name="city"
                value={formData.city}
                onChange={handleChange}
                className={`InputsText ${errors.city ? "error-feild" : ""}`}
                placeholder="Ex: Madurai"
              />

              {errors.city && <p className="error-message">{errors.city}</p>}
            </div>

            {/* DISTRICT */}
            <div className="Fields">
              <label className="Labels">
                District <span>*</span>
              </label>

              <input
                name="district"
                value={formData.district}
                onChange={handleChange}
                className={`InputsText ${errors.district ? "error-feild" : ""}`}
                placeholder="Ex: Theni"
              />

              {errors.district && (
                <p className="error-message">{errors.district}</p>
              )}
            </div>

            {/* STATE */}
            <div className="Fields">
              <label className="Labels">
                State <span>*</span>
              </label>

              <input
                name="state"
                value={formData.state}
                onChange={handleChange}
                className={`InputsText ${errors.state ? "error-feild" : ""}`}
                placeholder="Ex: Tamil Nadu"
              />

              {errors.state && <p className="error-message">{errors.state}</p>}
            </div>

            {/* COUNTRY */}
            <div className="Fields">
              <label className="Labels">
                Country <span>*</span>
              </label>

              <input
                name="country"
                value={formData.country}
                onChange={handleChange}
                className={`InputsText ${errors.country ? "error-feild" : ""}`}
                placeholder="Ex: India"
              />

              {errors.country && (
                <p className="error-message">{errors.country}</p>
              )}
            </div>
          </div>

          {/* SUBMIT */}
          <div className="mt-6 p-2 flex w-full items-center justify-between gap-4">
            <Link
              to="/UserDetails"
              className="inline-flex items-center justify-center
               min-w-[120px] px-6 py-2.5
               rounded-md
               text-sm font-medium text-white
               bg-red-400
               hover:bg-red-600
               transition-colors duration-200"
            >
              Back
            </Link>

            <button
              type="submit"
              className="inline-flex items-center justify-center
               min-w-[120px] px-6 py-2.5
               rounded-md
               text-sm font-medium text-white
               bg-ink-500
               hover:bg-ink-800
               transition-colors duration-200"
            >
              {passedUser ? "Update User" : "Add User"}
            </button>
          </div>
        </form>
      </div>

      {/* Right Section Image */}
      <div className="CustomerFormRight">
        <img
          className="GoldGrowth"
          src="https://cdn-icons-png.flaticon.com/512/7828/7828920.png"
          alt="User Form Side"
        />
      </div>
    </div>
  );
}

export default UserForm;

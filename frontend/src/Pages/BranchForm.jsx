// src/Pages/BranchForm.jsx
import React, { useState, useContext, useEffect } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
// import axios from "axios";
import Api from "../api/api";
import showModal from "../Components/PopupModels";
import UserContext from "../Context/UserContext";
import "../Styles/BranchForm.css";
import "../Styles/entity-form.css";

import { toast } from "../utils/toast";
function BranchForm() {
  const navigate = useNavigate();
  const { user } = useContext(UserContext);
  const tenantId = user?.tenant_id;

  const { state } = useLocation();
  const passedBranch = state?.branch || null;

  const [formData, setFormData] = useState({
    branch_name: passedBranch?.branch_name || "",
    address: passedBranch?.address || "",
    city: passedBranch?.city || "",
    state: passedBranch?.state || "",
    pincode: passedBranch?.pincode || "",
    email: passedBranch?.email || "",
    phone: passedBranch?.phone || "",
    branch_code: passedBranch?.branch_code || "",

    // ✅ NEW
    status: passedBranch?.is_active ?? true, // boolean
  });
  // useEffect(() => {
  //   const delay = setTimeout(() => {
  //     if (formData.pincode?.length === 6) {
  //       fetchLocation();
  //     }
  //   }, 500);

  //   return () => clearTimeout(delay);
  // }, [formData.pincode]);

  // 🔥 PINCODE AUTO FETCH
  // const fetchLocation = async () => {
  //   if (!formData.pincode || formData.pincode.length !== 6) return;

  //   try {
  //     const res = await axios.get(
  //       `https://api.postalpincode.in/pincode/${formData.pincode.trim()}`
  //     );

  //     const data = res.data?.[0];

  //     if (data?.Status === "Success" && data?.PostOffice?.length > 0) {
  //       const office = data.PostOffice[0];

  //       setFormData((prev) => ({
  //         ...prev,
  //         city: office.Block || office.Name || "",
  //         state: office.State || "",
  //       }));

  //       setErrors((prev) => ({ ...prev, pincode: "" }));
  //     } else {
  //       throw new Error("Invalid pincode");
  //     }
  //   } catch (err) {
  //     setErrors((prev) => ({ ...prev, pincode: "Invalid PIN code" }));

  //     setFormData((prev) => ({
  //       ...prev,
  //       city: "",
  //       state: "",
  //     }));
  //   }
  // };

  const [errors, setErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Validate single field
  const validateField = (name, value) => {
    let error = "";

    switch (name) {
      case "branch_name":
      case "address":
        if (!value?.trim()) error = `${name.replace("_", " ")} is required`;
        break;

      case "pincode":
        if (!value) error = "Pincode is required";
        else if (value.length !== 6) error = "Pincode must be exactly 6 digits";
        break;

      case "phone":
        if (!value) error = "Phone number is required";
        else if (value.length !== 10) error = "Phone must be exactly 10 digits";
        break;

      case "email":
        if (!value?.trim()) error = "Email is required";
        else if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value))
          error = "Please enter a valid email address";
        break;

      default:
        break;
    }

    setErrors((prev) => ({ ...prev, [name]: error }));
    return !error;
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    let cleanValue = value;

    // Only numbers for pincode & phone
    if (name === "pincode" || name === "phone") {
      cleanValue = value.replace(/\D/g, "");
    }

    setFormData((prev) => ({ ...prev, [name]: cleanValue }));

    // Live validation
    validateField(name, cleanValue);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);

    // Full validation on submit
    let isValid = true;
    Object.keys(formData).forEach((key) => {
      const fieldValid = validateField(key, formData[key]);
      if (!fieldValid) isValid = false;
    });

    if (!isValid) {
      toast.warning("Please fix all highlighted errors before submitting");
      setIsSubmitting(false);
      return;
    }

    const confirm = await showModal(
      passedBranch ? "Update Branch" : "Add Branch",
    );

    if (!confirm) {
      setIsSubmitting(false);
      return;
    }

    try {
      const payload = {
        ...formData,
        tenant_id: tenantId,
        updated_by: user?.username,
        created_by: user?.username,

        // ✅ IMPORTANT
        status: formData.status ? "A" : "IA",
      };

      if (passedBranch) {
        await Api.put(
          `/branch/updateBranch/${passedBranch.branch_id}`,
          payload,
        );
        toast.success("Branch Updated Successfully");
      } else {
        await Api.post(`/branch/addBranch`, payload);
        toast.success("Branch Added Successfully");
      }

      setTimeout(() => navigate("/BranchDetails"), 1500);
    } catch (error) {
      console.error(error);
      toast.error("Failed to save branch. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="CustomerFormMain">
      {/* LEFT FORM AREA */}
      <div className="CustomerFormLeft">
        <div className="CustomerFormHead">
          <div className="CustomerFormHead-1">
            <h1 className="FormHeading">
              {passedBranch ? "Update Branch" : "Add New Branch"}
            </h1>
          </div>
        </div>

        {/* FORM */}
        <form className="CustomerForm" onSubmit={handleSubmit}>
          {/* Branch Name */}
          <div className="full-Fields">
            <label className="Labels">
              Branch Name <span>*</span>
            </label>
            <input
              name="branch_name"
              value={formData.branch_name}
              onChange={handleChange}
              className={`InputsText ${
                errors.branch_name ? "error-feild" : ""
              }`}
              placeholder="Ex: Anna Nagar Branch"
            />
            {errors.branch_name && (
              <p className="error-message">{errors.branch_name}</p>
            )}
          </div>

          {/* Row: Pincode + Phone */}
          <div className="CustomerForm-1">
            <div className="Fields">
              <label className="Labels">
                Pincode <span>*</span>
              </label>
              <input
                name="pincode"
                value={formData.pincode}
                onChange={handleChange}
                maxLength={6}
                className={`InputsText ${errors.pincode ? "error-feild" : ""}`}
                placeholder="600001"
              />
              {errors.pincode && (
                <p className="error-message">{errors.pincode}</p>
              )}
            </div>

            <div className="Fields">
              <label className="Labels">
                City <span>*</span>
              </label>

              <input
                name="city"
                value={formData.city}
                onChange={handleChange}
                className={`InputsText ${errors.city ? "error-feild" : ""}`}
                placeholder="Ex: Chennai"
              />

              {errors.city && <p className="error-message">{errors.city}</p>}
            </div>
          </div>

          {/* Row: City + State */}
          <div className="CustomerForm-1">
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
            <div className="Fields">
              <label className="Labels">
                Phone <span>*</span>
              </label>
              <input
                name="phone"
                value={formData.phone}
                onChange={handleChange}
                maxLength={10}
                className={`InputsText ${errors.phone ? "error-feild" : ""}`}
                placeholder="9876543210"
              />
              {errors.phone && <p className="error-message">{errors.phone}</p>}
            </div>
          </div>

          <div className="CustomerForm-1">
            {/* STATUS */}
            <div className="Fields">
              <label className="Labels">
                Status <span className="text-red-500">*</span>
              </label>

              <div className="flex items-center gap-3 mt-2">
                <div
                  onClick={() =>
                    setFormData((prev) => ({
                      ...prev,
                      status: !prev.status,
                    }))
                  }
                  className={`relative w-12 h-6 rounded-full cursor-pointer transition-colors duration-300
        ${formData.status ? "bg-green-500" : "bg-gray-300"}`}
                >
                  <div
                    className={`absolute top-[2px] left-[2px] w-5 h-5 bg-white rounded-full shadow-md
          transition-all duration-300
          ${formData.status ? "translate-x-6" : ""}`}
                  />
                </div>

                <span className="font-semibold">
                  {formData.status ? "Active" : "Inactive"}
                </span>
              </div>
            </div>

            {/* EMAIL */}
            <div className="Fields">
              <label className="Labels">
                Email <span>*</span>
              </label>
              <input
                name="email"
                value={formData.email}
                onChange={handleChange}
                type="email"
                className={`InputsText ${errors.email ? "error-feild" : ""}`}
                placeholder="branch@example.com"
              />
              {errors.email && <p className="error-message">{errors.email}</p>}
            </div>
          </div>

          {/* Address - Fixed vertically centered text */}
          <div className="full-Fields">
            <label className="Labels">
              Address <span>*</span>
            </label>
            <textarea
              name="address"
              value={formData.address}
              onChange={handleChange}
              rows={3}
              className={`InputsText w-full px-4 py-3 text-base leading-relaxed resize-y
                ${errors.address ? "error-feild" : ""}`}
              placeholder="Street, Area, Near Landmark..."
            />
            {errors.address && (
              <p className="error-message">{errors.address}</p>
            )}
          </div>

          {/* Buttons */}
          <div className="FooterButtons mt-4">
            <div className="container">
              <div className="row">
                <div className="w-full flex items-center justify-between">
                  <Link
                    to="/BranchDetails"
                    className="px-4 py-2 rounded-md bg-gray-200 text-gray-800 hover:bg-gray-300 transition"
                  >
                    Back
                  </Link>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="px-6 py-2.5 rounded-md bg-ink-800 text-white font-medium 
                               hover:bg-ink-800 transition disabled:bg-ink-500 disabled:cursor-not-allowed"
                  >
                    {isSubmitting
                      ? "Saving..."
                      : passedBranch
                        ? "Update Branch"
                        : "Add Branch"}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </form>
      </div>

      {/* RIGHT SIDE IMAGE AREA */}
      <div className="CustomerFormRight">
        <img
          className="GoldGrowth"
          src="src/Images/handshake.png"
          alt="Branch"
        />
      </div>
    </div>
  );
}

export default BranchForm;

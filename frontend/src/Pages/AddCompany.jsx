// src/Pages/AddCompany.jsx
import React, { useState, useEffect, useRef, useContext } from "react";
import { useNavigate, useParams } from "react-router-dom";
// import { ChromePicker } from "react-color";
import API from "../api/api";
import showModal from "../Components/PopupModels";
import UserContext from "../Context/UserContext";
import MenuBar from "../Components/MenuBar";
import Header from "../Components/Header";
import "../Styles/CustomerDetails.css";

import { toast } from "../utils/toast";
// const fonts = ["Poppins", "Nunito", "Roboto", "Inter", "Open Sans"].map(
//   (f) => ({ value: f, label: f }),
// );

// const initialTheme = {
//   background: "var(--ds-subtle-2)",
//   primary: "#059669",
//   secondary: "var(--ds-ink-2)",
//   tertiary: "#f1f5f9",
// };

// const THEME_KEYS = [
//   { key: "background", label: "Background" },
//   { key: "primary", label: "Primary" },
//   { key: "secondary", label: "Secondary" },
//   { key: "tertiary", label: "Tertiary" },
// ];

const Field = ({ label, children, required = false, hint }) => (
  <div className="flex flex-col gap-1">
    <label className="text-sm font-medium text-gray-700">
      {label} {required && <span className="text-red-500">*</span>}
    </label>
    {children}
    {hint && <span className="text-xs text-gray-500">{hint}</span>}
  </div>
);

const inputBase =
  "w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ink-700 focus:border-ink-700 transition";

const AddCompany = () => {
  const navigate = useNavigate();
  const { tenant_id } = useParams();
  const { user } = useContext(UserContext);

  const isEditMode = !!tenant_id;

  const [menuVisible, setMenuVisible] = useState(window.innerWidth > 1300);

  useEffect(() => {
    const handleResize = () => setMenuVisible(window.innerWidth > 1300);
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  /** -------------------------------------
   * FORM STATE
   * -------------------------------------*/
  const [formData, setFormData] = useState({
    tenant_name: "",
    tenant_domain: "",
    tenant_code: "",
    tenant_app_name: "",
    tenant_app_logo: null,
    tenant_app_font: null,
    // tenant_app_themes: [initialTheme],
    tenant_app_themes: [
      {
        background: null,
        primary: null,
        secondary: null,
        tertiary: null,
      },
    ],
    otp_enabled: false,
    otp_type: "sms",
    is_active: 1, // ✅ NEW (default ACTIVE)
    created_by: user?.username ?? "SYSTEM",
    updated_by: user?.username ?? "SYSTEM",
  });

  const [loading, setLoading] = useState(isEditMode);
  // const [openPickers, setOpenPickers] = useState({
  //   background: false,
  //   primary: false,
  //   secondary: false,
  //   tertiary: false,
  // });

  // const refs = {
  //   background: useRef(null),
  //   primary: useRef(null),
  //   secondary: useRef(null),
  //   tertiary: useRef(null),
  // };

  /** -------------------------------------
   * FETCH EXISTING COMPANY (EDIT MODE)
   * -------------------------------------*/
  useEffect(() => {
    if (!isEditMode) {
      setLoading(false);
      return;
    }

    const fetchCompany = async () => {
      try {
        const url = `/tenant/getTenant/${tenant_id}`;
        const res = await API.get(url);

        // FIX: API returns array => convert properly
        let responseData = res.data?.data;
        const company = Array.isArray(responseData)
          ? responseData[0]
          : responseData;

        if (!company) throw new Error("Company not found");

        const parsedThemes = (() => {
          try {
            if (typeof company.tenant_app_themes === "string") {
              return JSON.parse(company.tenant_app_themes);
            }

            if (Array.isArray(company.tenant_app_themes)) {
              return company.tenant_app_themes;
            }

            return [
              {
                background: null,
                primary: null,
                secondary: null,
                tertiary: null,
              },
            ];
          } catch {
            return [
              {
                background: null,
                primary: null,
                secondary: null,
                tertiary: null,
              },
            ];
          }
        })();

        setFormData({
          tenant_name: company.tenant_name || "",
          tenant_domain: company.tenant_domain || "",
          tenant_code: company.tenant_code || "",
          tenant_app_name: company.tenant_app_name || "",
          tenant_app_font: null,

          // ✅ KEEP STRING PATH (for preview)
          tenant_app_logo: company.tenant_app_logo || null,

          // ✅ FIXED THEMES
          tenant_app_themes: parsedThemes,

          // ✅ FIXED OTP
          otp_enabled: company.otp > 0,
          otp_type: company.otp_type ?? "sms",

          // ✅ ACTIVE FLAG
          is_active: company.is_active ?? 1,

          created_by: company.created_by ?? "SYSTEM",
          updated_by: user?.username ?? "SYSTEM",
        });
      } catch (err) {
        console.error("Edit load failed:", err);
        toast.error("❌ Failed to load company");
        navigate("/Company");
      } finally {
        setLoading(false);
      }
    };

    fetchCompany();
  }, [isEditMode, tenant_id]);

  const toggleTenantActive = () => {
    setFormData((prev) => ({
      ...prev,
      is_active: prev.is_active === 1 ? 0 : 1,
    }));
  };

  /** -------------------------------------
   * INPUT HANDLERS
   * -------------------------------------*/
  const handleInput = (e) => {
    const { name, value, checked, type } = e.target;

    setFormData((p) => ({
      ...p,
      [name]: type === "checkbox" ? checked : value,
    }));
  };

  // const handleLogoChange = (e) => {
  //   const file = e.target.files?.[0];
  //   if (!file) return;

  //   setFormData((p) => ({
  //     ...p,
  //     tenant_app_logo: file,
  //   }));
  // };

  // const togglePicker = (key) => {
  //   setOpenPickers((p) =>
  //     Object.fromEntries(
  //       Object.keys(p).map((k) => [k, k === key ? !p[key] : false]),
  //     ),
  //   );
  // };

  // const handleColorChange = (key, color) => {
  //   setFormData((prev) => {
  //     const updated = [...prev.tenant_app_themes];
  //     updated[0] = { ...updated[0], [key]: color.hex };
  //     return { ...prev, tenant_app_themes: updated };
  //   });
  // };

  /** -------------------------------------
   * SUBMIT FORM - CREATE / UPDATE
   * -------------------------------------*/
  const handleSubmit = async (e) => {
    e.preventDefault();

    const action = isEditMode ? "Update" : "Create";
    const confirmed = await showModal(`${action} Company?`);
    if (!confirmed) return;

    try {
      const fd = new FormData();

      fd.append("tenant_name", formData.tenant_name);

      fd.append("tenant_code", formData.tenant_code?.trim().toUpperCase());

      fd.append("tenant_domain", formData.tenant_domain);
      fd.append("tenant_app_name", formData.tenant_app_name);
      fd.append("tenant_app_font", "");
      fd.append("otp", formData.otp_enabled ? 1 : 0);
      fd.append("otp_type", formData.otp_type);
      fd.append("is_active", formData.is_active);
      fd.append("updated_by", formData.updated_by);
      fd.append("created_by", formData.created_by);

      fd.append("tenant_app_logo", "");

      const normalizedTheme = {
        background: null,
        primary: null,
        secondary: null,
        tertiary: null,
      };

      fd.append("tenant_app_themes", JSON.stringify(normalizedTheme));

      let response;

      if (isEditMode) {
        response = await API.put(`/tenant/updateTenant/${tenant_id}`, fd, {
          "Content-Type": "multipart/form-data",
        });
      } else {
        response = await API.post(`/tenant/addTenant`, fd, {
          "Content-Type": "multipart/form-data",
        });
      }

      toast.success(
        `✅ Company ${isEditMode ? "updated" : "created"} successfully!`,
      );

      navigate("/Company");
    } catch (err) {
      console.error("Submit error:", err);
      toast.error(err.response?.data?.message || "❌ Operation failed");
    }
  };

  /** -------------------------------------
   * RENDER
   * -------------------------------------*/
  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen text-gray-500">
        Loading...
      </div>
    );
  }

  // const rawTheme = formData.tenant_app_themes?.[0] || {};
  // const theme = {
  //   background: rawTheme.background || initialTheme.background,
  //   primary: rawTheme.primary || initialTheme.primary,
  //   secondary: rawTheme.secondary || initialTheme.secondary,
  //   tertiary: rawTheme.tertiary || initialTheme.tertiary,
  // };

  // const handleColorChange = (key, color) => {
  //   setFormData((prev) => {
  //     const updatedTheme = {
  //       ...initialTheme,
  //       ...(prev.tenant_app_themes?.[0] || {}),
  //       [key]: color.hex,
  //     };

  //     return {
  //       ...prev,
  //       tenant_app_themes: [updatedTheme],
  //     };
  //   });
  // };

  return (
    <div
      onClick={() => {
        if (menuVisible && window.innerWidth <= 1300) setMenuVisible(false);
      }}
      className="CustomerDetailsPage relative flex"
    >
      <MenuBar isVisible={menuVisible} />

      <div className="Customer-Content flex flex-col h-screen">
        <Header
          onMenuToggle={() => setMenuVisible((p) => !p)}
          pageName={isEditMode ? "Edit Company" : "Add Company"}
        />

        <hr className="border-gray-300" />

        <div className="flex-1 overflow-y-auto p-6">
          <div className="bg-white rounded-2xl shadow-md border p-6 max-w-4xl mx-auto">
            <h2 className="text-2xl font-semibold mb-6">
              {isEditMode ? "Edit Company Settings" : "Create Company"}
            </h2>

            <form onSubmit={handleSubmit} className="space-y-8">
              {/* ================= BASIC INFO ================= */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <Field label="Tenant Name" required>
                  <input
                    name="tenant_name"
                    value={formData.tenant_name}
                    onChange={handleInput}
                    className={inputBase}
                    placeholder="Ex: Brighton Finance"
                  />
                </Field>

                <Field
                  label="Tenant Domain"
                  required
                  hint="Unique tenant identifier"
                >
                  <input
                    name="tenant_domain"
                    value={formData.tenant_domain}
                    onChange={handleInput}
                    className={inputBase}
                    placeholder="brighton"
                  />
                </Field>

                <Field label="Tenant Code" required hint="Unique company code">
                  <input
                    name="tenant_code"
                    value={formData.tenant_code}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        tenant_code: e.target.value
                          .toUpperCase()
                          .replace(/\s/g, ""),
                      }))
                    }
                    className={inputBase}
                    placeholder="Ex: BRIGHTON"
                    maxLength={20}
                    required
                  />
                </Field>

                <Field label="App Name">
                  <input
                    name="tenant_app_name"
                    value={formData.tenant_app_name}
                    onChange={handleInput}
                    className={inputBase}
                    placeholder="Gold Loan App"
                  />
                </Field>

                {/* <Field label="Font">
                  <select
                    name="tenant_app_font"
                    value={formData.tenant_app_font}
                    onChange={handleInput}
                    className={inputBase}
                  >
                    {fonts.map((f) => (
                      <option key={f.value} value={f.value}>
                        {f.label}
                      </option>
                    ))}
                  </select>
                </Field> */}
              </div>
              {/* ================= LOGO ================= */}
              {/* <Field label="App Logo" hint="PNG / JPG recommended">
                <label className="inline-flex items-center gap-3 cursor-pointer">
                  <span className="px-4 py-2 bg-gray-100 rounded-lg border hover:bg-gray-200 transition">
                    Choose File
                  </span>
                  <input
                    type="file"
                    className="hidden"
                    onChange={handleLogoChange}
                    accept="image/*"
                  />
                </label>

                {formData.tenant_app_logo && (
                  <div className="mt-3 flex items-center gap-3">
                    <img
                      src={
                        formData.tenant_app_logo instanceof File
                          ? URL.createObjectURL(formData.tenant_app_logo)
                          : `${import.meta.env.VITE_PHOTO_URL}/${
                              formData.tenant_app_logo
                            }`
                      }
                      alt="Logo Preview"
                      className="h-10 w-10 object-contain rounded border"
                    />
                    <span className="text-sm text-gray-600">
                      {formData.tenant_app_logo instanceof File
                        ? formData.tenant_app_logo.name
                        : "Existing logo"}
                    </span>
                  </div>
                )}
              </Field> */}
              {/* ================= THEME ================= */}
              {/* <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {THEME_KEYS.map(({ key, label }) => (
                  <div key={key} className="relative" ref={refs[key]}>
                    <label className="text-sm font-medium text-gray-700">
                      {label}
                    </label>

                    <div
                      className="h-10 rounded border cursor-pointer mt-1"
                      style={{ backgroundColor: theme[key] }}
                      onClick={() => togglePicker(key)}
                    />

                    <p className="text-xs text-gray-500 mt-1">{theme[key]}</p>

                    {openPickers[key] && (
                      <div className="absolute z-20 mt-2">
                        <ChromePicker
                          color={theme[key]}
                          onChange={(c) => handleColorChange(key, c)}
                        />
                      </div>
                    )}
                  </div>
                ))}
              </div>{" "}
              <div className="border-t pt-6">
                <h3 className="font-semibold text-lg text-gray-800 mb-3 flex items-center gap-2">
                  🎨 Brand Theme
                </h3>
              </div> */}
              {/* <div className="flex gap-2 mt-4">
                {Object.values(theme).map((c, i) => (
                  <div
                    key={i}
                    className="h-6 w-full rounded"
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div> */}
              {/* ================= OTP ================= */}
              <div className="border-t pt-6">
                <Field label="Enable OTP">
                  <label className="flex items-center gap-3">
                    <input
                      type="checkbox"
                      name="otp_enabled"
                      checked={formData.otp_enabled}
                      onChange={handleInput}
                      className="h-4 w-4"
                    />
                    <span className="text-sm text-gray-700">
                      Enable OTP login
                    </span>
                  </label>
                </Field>

                {formData.otp_enabled && (
                  <div className="mt-3 max-w-xs">
                    <Field label="OTP Method">
                      <select
                        name="otp_type"
                        value={formData.otp_type}
                        onChange={handleInput}
                        className={inputBase}
                      >
                        <option value="sms">SMS</option>
                        <option value="email">Email</option>
                        <option value="whatsapp">WhatsApp</option>
                      </select>
                    </Field>
                  </div>
                )}
              </div>
              {/* ================= TENANT STATUS ================= */}
              <div className="border-t pt-6">
                <Field label="Tenant Status">
                  <div
                    className="flex items-center gap-4 cursor-pointer"
                    onClick={toggleTenantActive}
                  >
                    <div
                      className={`w-12 h-6 rounded-full p-1 transition ${
                        formData.is_active ? "bg-green-500" : "bg-gray-400"
                      }`}
                    >
                      <div
                        className={`w-4 h-4 bg-white rounded-full transition ${
                          formData.is_active ? "translate-x-6" : ""
                        }`}
                      />
                    </div>

                    <span
                      className={`text-sm font-semibold ${
                        formData.is_active ? "text-green-600" : "text-red-600"
                      }`}
                    >
                      {formData.is_active
                        ? "Active (Users can login)"
                        : "Inactive (Login disabled)"}
                    </span>
                  </div>
                </Field>

                {!formData.is_active && (
                  <p className="text-sm text-red-500 mt-1">
                    ⚠ Inactive tenants cannot log in or use the system
                  </p>
                )}
              </div>
              {/* ================= BUTTONS ================= */}
              <div className="flex justify-end gap-3 border-t pt-6">
                <button
                  type="button"
                  onClick={() => navigate("/Company")}
                  className="px-5 py-2 bg-gray-100 rounded hover:bg-gray-200"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className={`px-5 py-2 text-white rounded ${
                    !formData.is_active && isEditMode
                      ? "bg-gray-400 cursor-not-allowed"
                      : isEditMode
                        ? "bg-ink-800 hover:bg-ink-800"
                        : "bg-green-600 hover:bg-green-700"
                  }`}
                >
                  {isEditMode ? "Update" : "Create"}
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AddCompany;

/**
 * ============================================================================
 * SCHEME SETUP — interest schemes and tiers
 * ============================================================================
 *
 * Extracted from Components/ThemeSelector.jsx (weak-point #26).
 *
 * That file was 2,543 lines containing SIX independent components — theme
 * pickers, interest schemes, tenant config, and three accounting master-data
 * editors — each with its own state, its own effects and its own API calls,
 * sharing nothing but the import block.
 *
 * Because they lived in one component tree file, any state change re-rendered
 * far more than it needed to, and the file was large enough that two people
 * could not work on Master Setup at once without conflicting.
 *
 * ThemeSelector.jsx is now the shell that composes them.
 */

import React, { useState, useEffect, useContext } from "react";
import { ChromePicker } from "react-color";
import { useTheme } from "../ThemeContext";
import MenuBar from "../MenuBar";
import "../../Styles/ThemeSelector.css";
import Header from "../Header";
import GoldType from "./GoldType";
import NomineeRelation from "./NomineeRelation";
import PaymentType from "./PaymentMethod";
import ReferralType from "./Referral";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faCloudUploadAlt,
  faPlus,
  faTrash,
} from "@fortawesome/free-solid-svg-icons";
import {
  PlusCircle,
  Ticket,
  Hash,
  BookOpen,
  Bookmark,
  FolderTree,
  History,
  LayoutGrid,
  FileText,
  ListTree,
  Edit2,
  MoreVertical,
  Tag,
  Activity,
  Info,
  Trash2,
  Search,
  Save,
  Layers,
  CreditCard,
  Building2,
} from "lucide-react";
import Api from "../../api/api";
import showModal from "../PopupModels";
import UserContext from "../../Context/UserContext";
import AuditLogViewer from "./AuditHistories";

import { toast } from "../../utils/toast";
// Available Fonts
import { fonts, PAYMENT_TYPE_OPTIONS } from "./masterSetupConstants";

const SchemeSetup = () => {
  const { user, setUserRaw } = useContext(UserContext);

  const labels = {
    day: "Day",
    month: "Monthly",
    year: "Yearly",
  };

  const getInitialSchemes = () => {
    try {
      const saved = user?.interest_schemes;
      if (!saved) return null;

      const data = typeof saved === "string" ? JSON.parse(saved) : saved;

      return {
        schemes: (data.schemes || []).map((s, i) => ({
          id: Date.now() + i,
          name: s.name || "",
          scheme_type: s.scheme_type || "month",
            interest_method: s.interest_method || "compound_monthly",
            rebate_rate: s.rebate_rate ?? 0,
            min_loan_amount: s.min_loan_amount ?? 0,
            max_loan_amount: s.max_loan_amount ?? 0,
            ltv_percent: s.ltv_percent ?? 75,
            max_tenure: s.max_tenure ?? 0,
            charges: {
              processing_percent: s.charges?.processing_percent ?? 0,
              processing_min: s.charges?.processing_min ?? 0,
              processing_max: s.charges?.processing_max ?? 0,
              token_charge: s.charges?.token_charge ?? 0,
              notice_charge: s.charges?.notice_charge ?? 0,
              safe_custody_per_gram_per_month:
                s.charges?.safe_custody_per_gram_per_month ?? 0,
              stamp_duty: s.charges?.stamp_duty ?? 0,
            },
          tiers: (s.tiers || []).map((t, j) => ({
            id: Date.now() + i * 100 + j,
            min: t.duration_min,
            max: t.duration_max,
            rate: t.interest_rate,
          })),
        })),
      };
    } catch (err) {
      console.warn("Failed to parse interest_schemes", err);
      return null;
    }
  };

  const initial = getInitialSchemes();

  const [schemeNames, setSchemeNames] = useState(
    initial?.schemes?.length
      ? initial.schemes.map((s) => ({
          id: Date.now() + Math.random(),
          name: s.name,
        }))
      : [{ id: Date.now(), name: "" }],
  );

  const [schemes, setSchemes] = useState(
    initial?.schemes?.length
      ? initial.schemes
      : [
          {
            id: Date.now(),
            name: "",
            scheme_type: "month",
            interest_method: "compound_monthly",
            rebate_rate: 0,
            min_loan_amount: 0,
            max_loan_amount: 0,
            ltv_percent: 75,
            max_tenure: 0,
            charges: {
              processing_percent: 0,
              processing_min: 0,
              processing_max: 0,
              token_charge: 0,
              notice_charge: 0,
              safe_custody_per_gram_per_month: 0,
              stamp_duty: 0,
            },
            tiers: [{ id: Date.now(), min: 1, max: 1, rate: 12 }],
          },
        ],
  );

  useEffect(() => {
    async function loadEditSchemes() {
      if (!user?.tenant_id) return;

      const result = await fetchTenantById(user?.tenant_id);
      if (!result.success) return;

      const data = result.data;
      if (!data?.interest_schemes) return;

      const schemeData = data.interest_schemes;

      setSchemeNames(
        schemeData.schemes.map((s) => ({
          id: Date.now() + Math.random(),
          name: s.name,
        })),
      );

      setSchemes(
        schemeData.schemes.map((s, i) => ({
          id: Date.now() + i,
          name: s.name,
          scheme_type: s.scheme_type || "month",
          tiers: s.tiers.map((t, j) => ({
            id: Date.now() + i * 100 + j,
            min: t.duration_min,
            max: t.duration_max,
            rate: t.interest_rate,
          })),
        })),
      );
    }

    loadEditSchemes();
  }, [user?.tenant_id]);

  const addSchemeNameField = () =>
    setSchemeNames([...schemeNames, { id: Date.now(), name: "" }]);

  const removeSchemeNameField = (id) => {
    if (schemeNames.length > 1) {
      setSchemeNames(schemeNames.filter((item) => item.id !== id));
    }
  };

  const handleSchemeNameChange = (id, value) => {
    setSchemeNames(
      schemeNames.map((item) =>
        item.id === id ? { ...item, name: value } : item,
      ),
    );
  };

  const addNewScheme = () => {
    setSchemes([
      ...schemes,
      {
        id: Date.now(),
        name: "",
        scheme_type: "month",
        interest_method: "compound_monthly",
        rebate_rate: 0,
        min_loan_amount: 0,
        max_loan_amount: 0,
        ltv_percent: 75,
        max_tenure: 0,
        charges: {
          processing_percent: 0,
          processing_min: 0,
          processing_max: 0,
          token_charge: 0,
          notice_charge: 0,
          safe_custody_per_gram_per_month: 0,
          stamp_duty: 0,
        },
        tiers: [{ id: Date.now(), min: 1, max: 1, rate: 12 }],
      },
    ]);
  };

  const removeScheme = (id) => {
    if (schemes.length > 1) {
      setSchemes(schemes.filter((s) => s.id !== id));
    }
  };

  const updateSchemeName = (id, name) => {
    setSchemes(schemes.map((s) => (s.id === id ? { ...s, name } : s)));
  };

  // Update any top-level scheme field (rebate, ltv, bounds, method...)
  const updateSchemeField = (id, field, value) => {
    setSchemes(
      schemes.map((s) => (s.id === id ? { ...s, [field]: value } : s)),
    );
  };

  // Update a nested charge field
  const updateSchemeCharge = (id, field, value) => {
    setSchemes(
      schemes.map((s) =>
        s.id === id
          ? {
              ...s,
              charges: {
                ...(s.charges || {}),
                [field]: value === "" ? "" : Number(value),
              },
            }
          : s,
      ),
    );
  };

  const addTier = (schemeId) => {
    setSchemes(
      schemes.map((s) =>
        s.id === schemeId
          ? {
              ...s,
              tiers: [
                ...s.tiers,
                {
                  id: Date.now(),
                  min: s.tiers.length ? s.tiers[s.tiers.length - 1].max + 1 : 1,
                  max: s.tiers.length ? s.tiers[s.tiers.length - 1].max + 1 : 1,
                  rate: 12,
                },
              ],
            }
          : s,
      ),
    );
  };

  const removeTier = (schemeId, tierId) => {
    setSchemes(
      schemes.map((s) =>
        s.id === schemeId && s.tiers.length > 1
          ? { ...s, tiers: s.tiers.filter((t) => t.id !== tierId) }
          : s,
      ),
    );
  };

  const updateTier = (schemeId, tierId, field, value) => {
    setSchemes(
      schemes.map((s) =>
        s.id === schemeId
          ? {
              ...s,
              tiers: s.tiers.map((t) =>
                t.id === tierId
                  ? {
                      ...t,
                      [field]: value === "" ? "" : Number(value),
                    }
                  : t,
              ),
            }
          : s,
      ),
    );
  };

  async function fetchTenantById(tenantId) {
    try {
      const res = await Api.get(`/tenant/getTenant/${tenantId}`);
      return { success: true, data: res.data.data };
    } catch (err) {
      return { success: false, data: null };
    }
  }

  const handleSubmitSchemes = async (e) => {
    e.preventDefault();

    const invalid = schemes.some(
      (s) =>
        !s.name.trim() ||
        s.tiers.some(
          (t) => t.min < 1 || t.max < t.min || t.rate < 0 || t.rate > 100,
        ),
    );

    if (invalid) {
      toast.error("Please fill all fields correctly");
      return;
    }

    const confirm = await showModal("Save Scheme Configuration?");
    if (!confirm) return;

    const interest_schemes = {
      schemes: schemes.map((s) => ({
        name: s.name.trim()?.toUpperCase(),
        scheme_type: s.scheme_type,
        interest_method: s.interest_method || "compound_monthly",
        rebate_rate: Number(s.rebate_rate) || 0,
        min_loan_amount: Number(s.min_loan_amount) || 0,
        max_loan_amount: Number(s.max_loan_amount) || 0,
        ltv_percent: Number(s.ltv_percent) || 75,
        max_tenure: Number(s.max_tenure) || 0,
        charges: {
          processing_percent: Number(s.charges?.processing_percent) || 0,
          processing_min: Number(s.charges?.processing_min) || 0,
          processing_max: Number(s.charges?.processing_max) || 0,
          token_charge: Number(s.charges?.token_charge) || 0,
          notice_charge: Number(s.charges?.notice_charge) || 0,
          safe_custody_per_gram_per_month:
            Number(s.charges?.safe_custody_per_gram_per_month) || 0,
          stamp_duty: Number(s.charges?.stamp_duty) || 0,
        },
        tiers: s.tiers.map((t) => ({
          duration_min: t.min,
          duration_max: t.max,
          interest_rate: t.rate,
        })),
      })),
    };

    try {
      const tenant = await fetchTenantById(user?.tenant_id);
      const t = tenant.data;

      const updatedUserData = {
        ...t,
        interest_schemes,
        updated_by: user?.username,
      };

      await Api.put(`/tenant/updateTenant/${user?.tenant_id}`, updatedUserData);

      const userdata = {
        ...user,
        tenant_app_logo: t.tenant_app_logo || null,
        tenant_app_name: t.tenant_app_name || null,
        tenant_app_themes: t.tenant_app_themes || "blue",
        tenant_app_font: t.tenant_app_font || "nunito",
        interest_schemes,
      };

      setUserRaw(userdata);
      toast.success("Scheme Saved!");
    } catch (err) {
      // Surface the real cause instead of swallowing it — a silent catch here
      // previously made a *successful* save look like a failure.
      console.error("Scheme save failed:", err);
      toast.error(
        `Failed to save scheme${err?.message ? `: ${err.message}` : ""}`,
      );
    }
  };

  return (
    <div className="p-8 max-w-5xl mx-auto bg-gray-50 min-h-screen font-sans">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h2 className="text-3xl font-extrabold text-gray-900 tracking-tight">
            Scheme Configuration
          </h2>
          <p className="text-gray-500 mt-1">
            Manage labels, durations, and interest tiers.
          </p>
        </div>
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6 mb-8">
        <label className="text-sm font-bold text-gray-700 uppercase tracking-wider block mb-4">
          Scheme Labels{" "}
          <span className="text-gray-400 font-normal normal-case">
            (Optional)
          </span>
        </label>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {schemeNames.map((item) => (
            <div key={item.id} className="flex items-center gap-2 group">
              <div className="relative flex-grow">
                <input
                  type="text"
                  value={item.name}
                  onChange={(e) =>
                    handleSchemeNameChange(item.id, e.target.value)
                  }
                  className="w-full border border-gray-300 p-2.5 rounded-lg focus:ring-2 focus:ring-ink-700 focus:border-ink-700 outline-none transition-all bg-gray-50 focus:bg-white"
                  placeholder="e.g. Gold Loan"
                />
              </div>
              {schemeNames.length > 1 && (
                <button
                  className="text-gray-400 hover:text-red-600 p-2 transition-colors"
                  onClick={() => removeSchemeNameField(item.id)}
                  title="Remove label"
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    className="h-5 w-5"
                    viewBox="0 0 20 20"
                    fill="currentColor"
                  >
                    <path
                      fillRule="evenodd"
                      d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v6a1 1 0 102 0V8a1 1 0 00-1-1z"
                      clipRule="evenodd"
                    />
                  </svg>
                </button>
              )}
            </div>
          ))}
        </div>
        <button
          onClick={addSchemeNameField}
          className="mt-5 text-ink-800 font-bold text-sm flex items-center gap-1 hover:text-ink-800 transition-colors"
        >
          <span className="text-lg">+</span> Add New Label
        </button>
      </div>

      {schemes.map((scheme) => (
        <div
          key={scheme.id}
          className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden mb-8 transition-all hover:shadow-md"
        >
          <div className="bg-gray-50 border-b border-gray-200 px-6 py-4 flex justify-between items-center">
            <h3 className="font-bold text-gray-800 flex items-center gap-2">
              <div className="w-2 h-2 rounded-full bg-ink-700"></div>
              Scheme:{" "}
              <span className="text-ink-800 font-extrabold">
                {scheme.name || "Unnamed"}
              </span>
            </h3>
            {schemes.length > 1 && (
              <button
                className="text-red-500 hover:bg-red-50 px-3 py-1.5 rounded-lg text-xs font-bold transition-all"
                onClick={() => removeScheme(scheme.id)}
              >
                DELETE SCHEME
              </button>
            )}
          </div>

          <div className="p-6">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 mb-8">
              <div>
                <label className="text-xs font-bold text-gray-500 uppercase tracking-widest block mb-2">
                  Display Name
                </label>
                <input
                  type="text"
                  className="w-full border border-gray-300 p-3 rounded-xl focus:ring-2 focus:ring-ink-700 outline-none transition-all"
                  placeholder="Enter specific scheme name..."
                  value={scheme.name}
                  onChange={(e) => updateSchemeName(scheme.id, e.target.value)}
                />
              </div>

              <div>
                <label className="text-xs font-bold text-gray-500 uppercase tracking-widest block mb-2">
                  Duration Type
                </label>
                <div className="flex bg-gray-100 p-1 rounded-xl w-fit">
                  {["day", "month", "year"].map((type) => (
                    <label
                      key={type}
                      className={`flex items-center gap-2 px-5 py-2 rounded-lg cursor-pointer transition-all ${
                        scheme.scheme_type === type
                          ? "bg-white shadow-sm text-ink-800 font-bold"
                          : "text-gray-500 hover:text-gray-700"
                      }`}
                    >
                      <input
                        type="radio"
                        name={`type-${scheme.id}`}
                        value={type}
                        checked={scheme.scheme_type === type}
                        onChange={(e) =>
                          setSchemes(
                            schemes.map((s) =>
                              s.id === scheme.id
                                ? { ...s, scheme_type: e.target.value }
                                : s,
                            ),
                          )
                        }
                        className="hidden"
                      />
                      {labels[type]}
                    </label>
                  ))}
                </div>
              </div>
            </div>

            {/* ============ SCHEME TERMS ============ */}
            <div className="mb-6">
              <div className="flex items-center justify-between border-b border-gray-100 pb-2 mb-3">
                <h4 className="text-sm font-bold text-gray-800 tracking-wide">
                  Scheme Terms
                </h4>
                <span className="text-[10px] text-gray-400 uppercase tracking-wider">
                  Leave 0 to disable a limit
                </span>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                <div>
                  <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest block mb-1">
                    Interest Method
                  </label>
                  <select
                    className="w-full border border-gray-300 p-2 rounded-lg text-sm outline-none focus:ring-2 focus:ring-gold-400"
                    value={scheme.interest_method || "compound_monthly"}
                    onChange={(e) =>
                      updateSchemeField(scheme.id, "interest_method", e.target.value)
                    }
                  >
                    <option value="compound_monthly">Compounded Monthly</option>
                    <option value="simple">Simple Interest</option>
                  </select>
                </div>

                <div>
                  <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest block mb-1">
                    Rebate % (on-time)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    className="w-full border border-gray-300 p-2 rounded-lg text-sm outline-none focus:ring-2 focus:ring-gold-400"
                    value={scheme.rebate_rate ?? 0}
                    onChange={(e) =>
                      updateSchemeField(scheme.id, "rebate_rate", e.target.value)
                    }
                  />
                </div>

                <div>
                  <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest block mb-1">
                    LTV %
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    className="w-full border border-gray-300 p-2 rounded-lg text-sm outline-none focus:ring-2 focus:ring-gold-400"
                    value={scheme.ltv_percent ?? 75}
                    onChange={(e) =>
                      updateSchemeField(scheme.id, "ltv_percent", e.target.value)
                    }
                  />
                </div>

                <div>
                  <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest block mb-1">
                    Min Loan ₹
                  </label>
                  <input
                    type="number"
                    min="0"
                    className="w-full border border-gray-300 p-2 rounded-lg text-sm outline-none focus:ring-2 focus:ring-gold-400"
                    value={scheme.min_loan_amount ?? 0}
                    onChange={(e) =>
                      updateSchemeField(scheme.id, "min_loan_amount", e.target.value)
                    }
                  />
                </div>

                <div>
                  <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest block mb-1">
                    Max Loan ₹
                  </label>
                  <input
                    type="number"
                    min="0"
                    className="w-full border border-gray-300 p-2 rounded-lg text-sm outline-none focus:ring-2 focus:ring-gold-400"
                    value={scheme.max_loan_amount ?? 0}
                    onChange={(e) =>
                      updateSchemeField(scheme.id, "max_loan_amount", e.target.value)
                    }
                  />
                </div>

                <div>
                  <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest block mb-1">
                    Max Tenure ({scheme.scheme_type}s)
                  </label>
                  <input
                    type="number"
                    min="0"
                    className="w-full border border-gray-300 p-2 rounded-lg text-sm outline-none focus:ring-2 focus:ring-gold-400"
                    value={scheme.max_tenure ?? 0}
                    onChange={(e) =>
                      updateSchemeField(scheme.id, "max_tenure", e.target.value)
                    }
                  />
                </div>
              </div>
            </div>

            {/* ============ CHARGES ============ */}
            <div className="mb-6">
              <div className="flex items-center justify-between border-b border-gray-100 pb-2 mb-3">
                <h4 className="text-sm font-bold text-gray-800 tracking-wide">
                  Charges
                </h4>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {[
                  { key: "processing_percent", label: "Processing %" },
                  { key: "processing_min", label: "Processing Min ₹" },
                  { key: "processing_max", label: "Processing Max ₹" },
                  { key: "token_charge", label: "Token ₹" },
                  { key: "notice_charge", label: "Notice ₹" },
                  {
                    key: "safe_custody_per_gram_per_month",
                    label: "Custody ₹/g/mo",
                  },
                  { key: "stamp_duty", label: "Stamp Duty ₹" },
                ].map((f) => (
                  <div key={f.key}>
                    <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest block mb-1">
                      {f.label}
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      className="w-full border border-gray-300 p-2 rounded-lg text-sm outline-none focus:ring-2 focus:ring-gold-400"
                      value={scheme.charges?.[f.key] ?? 0}
                      onChange={(e) =>
                        updateSchemeCharge(scheme.id, f.key, e.target.value)
                      }
                    />
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-gray-100 pb-2">
                <h4 className="text-sm font-bold text-gray-800 tracking-wide">
                  Pricing Tiers{" "}
                  <span className="text-gray-400 font-normal">
                    ({scheme.scheme_type}s)
                  </span>
                </h4>
              </div>

              {scheme.tiers.map((tier) => (
                <div
                  key={tier.id}
                  className="flex flex-wrap md:flex-nowrap gap-4 items-end bg-gray-50/50 p-4 rounded-xl border border-gray-100 group transition-colors hover:bg-gray-50"
                >
                  <div className="flex-1 min-w-[120px]">
                    <label className="text-[10px] font-black text-gray-400 uppercase mb-1 block">
                      Min Duration
                    </label>
                    <input
                      type="number"
                      className="w-full border border-gray-300 p-2 rounded-lg bg-white focus:ring-2 focus:ring-ink-700 outline-none"
                      value={tier.min}
                      onChange={(e) =>
                        updateTier(scheme.id, tier.id, "min", e.target.value)
                      }
                    />
                  </div>
                  <div className="flex-1 min-w-[120px]">
                    <label className="text-[10px] font-black text-gray-400 uppercase mb-1 block">
                      Max Duration
                    </label>
                    <input
                      type="number"
                      className="w-full border border-gray-300 p-2 rounded-lg bg-white focus:ring-2 focus:ring-ink-700 outline-none"
                      value={tier.max}
                      onChange={(e) =>
                        updateTier(scheme.id, tier.id, "max", e.target.value)
                      }
                    />
                  </div>
                  <div className="flex-1 min-w-[120px]">
                    <label className="text-[10px] font-black text-gray-400 uppercase mb-1 block">
                      Interest Rate (%)
                    </label>
                    <div className="relative">
                      <input
                        type="number"
                        step="0.01"
                        className="w-full border border-gray-300 p-2 rounded-lg bg-white focus:ring-2 focus:ring-ink-700 outline-none pr-8"
                        value={tier.rate}
                        onChange={(e) =>
                          updateTier(scheme.id, tier.id, "rate", e.target.value)
                        }
                      />
                      <span className="absolute right-3 top-2 text-gray-400 text-sm">
                        %
                      </span>
                    </div>
                  </div>
                  {scheme.tiers.length > 1 && (
                    <button
                      className="text-gray-300 hover:text-red-500 pb-2 transition-colors"
                      onClick={() => removeTier(scheme.id, tier.id)}
                    >
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        className="h-6 w-6"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                        />
                      </svg>
                    </button>
                  )}
                </div>
              ))}

              <button
                onClick={() => addTier(scheme.id)}
                className="flex items-center gap-2 text-green-600 font-bold text-sm hover:bg-green-50 px-4 py-2 rounded-lg transition-colors border border-transparent hover:border-green-100"
              >
                <span className="text-lg">+</span> Add New Tier
              </button>
            </div>
          </div>
        </div>
      ))}

      <div className="mt-12 flex flex-col sm:flex-row gap-4 justify-between items-center border-t border-gray-200 pt-8 mb-20">
        <button
          onClick={addNewScheme}
          className="w-full sm:w-auto px-6 py-3 border-2 border-gray-300 rounded-xl font-bold text-gray-600 hover:bg-white hover:border-ink-700 hover:text-ink-800 transition-all"
        >
          + Add New Loan Scheme
        </button>
        <button
          onClick={handleSubmitSchemes}
          className="w-full sm:w-auto px-10 py-3 bg-ink-800 text-white rounded-xl font-bold hover:bg-ink-800 shadow-lg shadow-ink-200 transition-all transform active:scale-95 flex items-center justify-center gap-2"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            className="h-5 w-5"
            viewBox="0 0 20 20"
            fill="currentColor"
          >
            <path
              fillRule="evenodd"
              d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
              clipRule="evenodd"
            />
          </svg>
          Save All Configurations
        </button>
      </div>
    </div>
  );
};

// =====================
// CONFIG TAB COMPONENT
// =====================

export default SchemeSetup;

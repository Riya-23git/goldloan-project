/**
 * ============================================================================
 * CONFIG SETUP — tenant configuration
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

const ConfigSetup = () => {
  const { user, setUserRaw } = useContext(UserContext);

  const [selectedTypes, setSelectedTypes] = useState([]);
  const [branches, setBranches] = useState([]);
  const [selectedBranch, setSelectedBranch] = useState("");
  const [tenantCode, setTenantCode] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (Array.isArray(user?.payment_type)) {
      setSelectedTypes(user.payment_type);
    }

    if (user?.tenant_code) {
      setTenantCode(user.tenant_code);
    }

    if (user?.tenant_id) {
      fetchBranches();
    }
  }, [user]);

  useEffect(() => {
    if (!branches.length || !user?.head_branch_id) return;

    const branch = branches.find(
      (b) => String(b.branch_id) === String(user.head_branch_id),
    );

    if (branch) {
      setSelectedBranch(branch.branch_id);
    }
  }, [branches, user?.head_branch_id]);

  const fetchBranches = async () => {
    try {
      const res = await Api.get(`/branch/${user?.tenant_id}`);
      const data = res.data?.data || res.data || [];
      setBranches(data);
    } catch (err) {
      console.error("Failed to fetch branches:", err);
      toast.error("Failed to load branches");
    }
  };

  const toggleType = (value) => {
    setSelectedTypes((prev) =>
      prev.includes(value) ? prev.filter((v) => v !== value) : [...prev, value],
    );
  };

  const handleSubmit = async () => {
    if (selectedTypes.length === 0) {
      toast.error("Please select at least one payment type");
      return;
    }

    if (!selectedBranch) {
      toast.error("Please select a head branch");
      return;
    }

    if (!tenantCode?.trim()) {
      toast.error("Please enter a tenant code");
      return;
    }

    const confirm = await showModal("Save Configuration?");
    if (!confirm) return;

    setLoading(true);

    try {
      const resp = await Api.get(`/tenant/getTenant/${user?.tenant_id}`);
      const tenant = resp.data?.data;

      if (!tenant) {
        throw new Error("Tenant data not found");
      }

      const normalizedTenantCode = tenantCode.trim()?.toUpperCase();

      const updatedData = {
        ...tenant,
        payment_type: selectedTypes,
        head_branch: selectedBranch,
        head_branch_id: selectedBranch,
        tenant_code: normalizedTenantCode,
        updated_by: user?.username || user?.preferred_username,
        updated_at: new Date().toISOString(),
      };

      const updateResponse = await Api.put(
        `/tenant/updateTenant/${user?.tenant_id}`,
        updatedData,
      );

      if (updateResponse.status !== 200 && updateResponse.status !== 201) {
        throw new Error("Failed to update tenant configuration");
      }

      setUserRaw((prevUser) => {
        if (!prevUser) return prevUser;

        return {
          ...prevUser,
          payment_type: selectedTypes,
          head_branch_id: selectedBranch,
          default_branch: selectedBranch,
          tenant_code: normalizedTenantCode,
          tenant_app_logo: prevUser.tenant_app_logo,
          tenant_app_name: prevUser.tenant_app_name,
          tenant_app_themes: prevUser.tenant_app_themes,
          tenant_app_font: prevUser.tenant_app_font,
          interest_schemes: prevUser.interest_schemes,
        };
      });

      localStorage.setItem("head_branch_id", selectedBranch);
      localStorage.setItem("tenant_code", normalizedTenantCode);

      toast.success("Configuration Saved Successfully!");
    } catch (err) {
      console.error("Config save error:", err);

      const errorMessage =
        err?.response?.data?.message ||
        err?.message ||
        "Failed to save configuration";

      toast.error(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="p-6 max-w-5xl mx-auto bg-white rounded-xl shadow-sm border">
      <h2 className="text-2xl font-bold mb-6">Configuration Setup</h2>

      <div className="mb-8 p-5 bg-slate-50 rounded-lg border border-slate-200">
        <div className="flex items-center gap-2 mb-4">
          <Hash className="w-5 h-5 text-ink-800" />
          <h3 className="text-lg font-semibold text-slate-800">Tenant Code</h3>
        </div>
        <p className="text-sm text-slate-500 mb-4">
          Unique identifier for your tenant organization
        </p>

        <div className="max-w-md">
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Tenant Code <span className="text-red-500">*</span>
          </label>
          <input
            type="text"
            value={tenantCode}
            onChange={(e) => setTenantCode(e.target.value)}
            placeholder="e.g. TENANT001"
            className="w-full border border-gray-300 rounded-lg px-4 py-2.5 focus:ring-2 focus:ring-ink-700 focus:border-ink-700 outline-none bg-white uppercase"
            disabled={loading}
            maxLength={50}
          />
          <p className="text-xs text-gray-400 mt-2">
            This code will be used for internal references and API calls
          </p>
        </div>
      </div>

      <div className="mb-8 p-5 bg-slate-50 rounded-lg border border-slate-200">
        <div className="flex items-center gap-2 mb-4">
          <CreditCard className="w-5 h-5 text-ink-800" />
          <h3 className="text-lg font-semibold text-slate-800">
            Payment Types
          </h3>
        </div>
        <p className="text-sm text-slate-500 mb-4">
          Select which payment methods are available for your tenants
        </p>

        <div className="flex flex-wrap gap-3">
          {PAYMENT_TYPE_OPTIONS.map((item) => (
            <button
              key={item.value}
              type="button"
              onClick={() => toggleType(item.value)}
              className={`px-4 py-2 rounded-full border transition-all ${
                selectedTypes.includes(item.value)
                  ? "bg-ink-800 text-white border-ink-800"
                  : "bg-white text-gray-700 border-gray-300 hover:border-ink-500"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="mt-3 text-sm text-slate-600">
          Selected:{" "}
          <span className="font-semibold">
            {selectedTypes.join(", ") || "None"}
          </span>
        </div>
      </div>

      <div className="mb-8 p-5 bg-slate-50 rounded-lg border border-slate-200">
        <div className="flex items-center gap-2 mb-4">
          <Building2 className="w-5 h-5 text-ink-800" />
          <h3 className="text-lg font-semibold text-slate-800">
            Head/Branch Configuration
          </h3>
        </div>
        <p className="text-sm text-slate-500 mb-4">
          Select which branch will be set as the head branch
        </p>

        <div className="max-w-md">
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Select Head Branch
          </label>
          <select
            value={selectedBranch}
            onChange={(e) => setSelectedBranch(e.target.value)}
            className="w-full border border-gray-300 rounded-lg px-4 py-2.5 focus:ring-2 focus:ring-ink-700 focus:border-ink-700 outline-none bg-white"
            disabled={loading}
          >
            <option value="">-- Select Branch --</option>
            {branches.map((branch) => {
              const branchId = branch.branch_id || branch.id;
              const branchName =
                branch.branch_name || branch.name || "Unnamed Branch";
              return (
                <option key={branchId} value={branchId}>
                  {branchName}
                </option>
              );
            })}
          </select>
          {user?.head_branch_id && (
            <p className="text-xs text-gray-500 mt-2">
              Current Head Branch:{" "}
              <span className="font-medium text-ink-800">
                {selectedBranch}
              </span>
            </p>
          )}
        </div>
      </div>

      <div className="flex justify-end border-t pt-6">
        <button
          onClick={handleSubmit}
          disabled={
            selectedTypes.length === 0 ||
            !selectedBranch ||
            !tenantCode?.trim() ||
            loading
          }
          className="px-8 py-3 bg-ink-800 text-white font-semibold rounded-lg hover:bg-ink-800 disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center gap-2"
        >
          {loading ? (
            <>
              <span className="animate-spin">⏳</span> Saving...
            </>
          ) : (
            <>
              <Save className="w-5 h-5" />
              Save Configuration
            </>
          )}
        </button>
      </div>
    </div>
  );
};

// =====================
// GROUP DETAILS COMPONENT
// =====================

export default ConfigSetup;

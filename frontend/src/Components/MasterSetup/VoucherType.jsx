/**
 * ============================================================================
 * VOUCHER TYPE — accounting voucher types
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

const VoucherType = () => {
  const { user } = useContext(UserContext);

  const [voucherData, setVoucherData] = useState({
    voucher_type: "",
    voucher_number: "",
  });

  const [voucherList, setVoucherList] = useState([]);
  const [editingId, setEditingId] = useState(null);

  useEffect(() => {
    if (user?.tenant_id) {
      fetchVouchers();
    }
  }, [user?.tenant_id]);

  const fetchVouchers = async () => {
    try {
      const res = await Api.get(`/voucher?tenant_id=${user?.tenant_id}`);
      const data = res.data?.data || res.data || [];
      setVoucherList(data);
    } catch (err) {
      toast.error("Failed to load vouchers");
    }
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setVoucherData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleSubmit = async () => {
    if (!voucherData.voucher_type || !voucherData.voucher_number) {
      toast.error("Please fill all required fields");
      return;
    }

    const confirm = await showModal(
      editingId
        ? "Update this voucher configuration?"
        : "Confirm new voucher configuration?",
    );
    if (!confirm) return;

    try {
      if (editingId) {
        await Api.put(`/voucher/${editingId}`, {
          voucher_type: voucherData.voucher_type,
          voucher_number: voucherData.voucher_number,
          updated_by: user?.username,
        });
        toast.success("Voucher Updated Successfully!");
      } else {
        await Api.post("/voucher", {
          voucher_type: voucherData.voucher_type,
          voucher_number: voucherData.voucher_number,
          tenant_id: user?.tenant_id,
          created_by: user?.username,
        });
        toast.success("Voucher Type Registered!");
      }

      await fetchVouchers();
      setVoucherData({ voucher_type: "", voucher_number: "" });
      setEditingId(null);
    } catch (err) {
      toast.error("System error: Could not save voucher");
    }
  };

  const handleDelete = async (id) => {
    const confirm = await showModal("Delete this voucher type?");
    if (!confirm) return;

    try {
      await Api.delete(`/voucher/${id}`);
      await fetchVouchers();
      toast.success("Voucher Deleted Successfully!");
    } catch (err) {
      toast.error("Failed to delete voucher");
    }
  };

  const handleEdit = (voucher) => {
    setEditingId(voucher.voucher_type_code);
    setVoucherData({
      voucher_type: voucher.voucher_type,
      voucher_number: voucher.voucher_number,
    });
  };

  return (
    <div className="max-w-7xl mx-auto p-6 bg-slate-50 min-h-screen text-slate-900">
      <div className="flex flex-col md:flex-row md:items-center justify-between mb-10 gap-6">
        <div>
          <h1 className="text-3xl font-extrabold text-slate-800 tracking-tight">
            Voucher Configuration
          </h1>
          <p className="text-slate-500 mt-1 font-medium">
            Define document sequences and sequential numbering for accounting
            records.
          </p>
        </div>

        <div className="flex gap-4">
          <div className="bg-white border border-slate-200 px-3 py-3 rounded-2xl shadow-sm flex items-center gap-4">
            <div className="bg-ink-50 p-1 rounded-lg text-ink-800">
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
                  d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2-2z"
                />
              </svg>
            </div>
            <div>
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                Document Types
              </p>
              <p className="text-lg font-black text-slate-800">
                {voucherList.length}
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-4">
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden sticky top-8">
            <div className="p-6 border-b border-slate-100 bg-white">
              <div className="flex items-center gap-2">
                <div className="p-1.5 bg-slate-900 rounded-md">
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    className="h-4 w-4 text-white"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M12 6v6m0 0v6m0-6h6m-6 0H6"
                    />
                  </svg>
                </div>
                <h3 className="font-bold text-slate-700">
                  {editingId ? "Update Voucher" : "New Voucher"}
                </h3>
              </div>
            </div>

            <div className="p-6 space-y-5">
              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase tracking-wider text-slate-500 ml-1">
                  Voucher Name
                </label>
                <input
                  type="text"
                  name="voucher_type"
                  value={voucherData.voucher_type}
                  onChange={handleChange}
                  placeholder="e.g. Sales Invoice"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 focus:ring-2 focus:ring-ink-700/20 focus:border-ink-700 outline-none transition-all font-medium"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase tracking-wider text-slate-500 ml-1">
                  Starting Number
                </label>
                <input
                  type="number"
                  name="voucher_number"
                  value={voucherData.voucher_number}
                  onChange={handleChange}
                  placeholder="0001"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 focus:ring-2 focus:ring-ink-700/20 focus:border-ink-700 outline-none transition-all font-medium"
                />
              </div>

              <div className="pt-2">
                <button
                  onClick={handleSubmit}
                  className="w-full flex items-center justify-center gap-2 py-3.5 bg-slate-900 text-white font-semibold rounded-xl hover:bg-slate-800 active:scale-[0.98] transition-all shadow-lg shadow-slate-200"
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
                      d="M8 7H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-3m-1 4l-3 3m0 0l-3-3m3 3V4"
                    />
                  </svg>
                  {editingId ? "Update Configuration" : "Initialize Sequence"}
                </button>
                {editingId && (
                  <button
                    onClick={() => {
                      setEditingId(null);
                      setVoucherData({ voucher_type: "", voucher_number: "" });
                    }}
                    className="w-full mt-3 py-2 text-sm text-slate-500 font-medium hover:text-slate-800 transition-colors"
                  >
                    Cancel Edit
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-8">
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden min-h-[350px] flex flex-col">
            <div className="p-3 border-b border-slate-100 bg-slate-50/50 flex justify-between items-center">
              <h3 className="font-bold text-slate-800">Document Registry</h3>
              <div className="flex gap-2">
                <div className="h-2 w-2 rounded-full bg-green-500 animate-pulse"></div>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                  System Active
                </span>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 bg-white">
              {voucherList.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full text-slate-400 py-20">
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    className="h-12 w-12 mb-4 opacity-20"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={1}
                      d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10"
                    />
                  </svg>
                  <p className="text-sm font-medium">
                    No voucher types configured yet.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {voucherList.map((voucher) => (
                    <div
                      key={voucher.voucher_type_code}
                      className="group p-3 border border-slate-100 rounded-2xl bg-white hover:border-ink-200 hover:shadow-md transition-all relative overflow-hidden"
                    >
                      <div className="flex justify-between items-start relative z-10">
                        <div>
                          <span className="text-[10px] font-bold text-ink-800 bg-ink-50 px-2 py-1 rounded mb-2 inline-block">
                            ID: {voucher.voucher_type_code}
                          </span>
                          <h4 className="font-extrabold text-slate-800 text-lg leading-tight group-hover:text-ink-800 transition-colors">
                            {voucher.voucher_type}
                          </h4>
                          <div className="flex items-center gap-2 mt-3 text-slate-500">
                            <span className="text-xs font-semibold uppercase tracking-tight">
                              Sequence starts at
                            </span>
                            <span className="bg-slate-900 text-white text-xs px-2 py-0.5 rounded-md font-mono">
                              {voucher.voucher_number}
                            </span>
                          </div>
                        </div>

                        <div className="flex flex-col gap-1">
                          <button
                            onClick={() => handleEdit(voucher)}
                            className="p-2 text-slate-400 hover:text-ink-800 hover:bg-ink-50 rounded-lg transition-all"
                          >
                            <svg
                              xmlns="http://www.w3.org/2000/svg"
                              className="h-4 w-4"
                              fill="none"
                              viewBox="0 0 24 24"
                              stroke="currentColor"
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth={2}
                                d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z"
                              />
                            </svg>
                          </button>
                          <button
                            onClick={() => handleDelete(voucher.voucher_type_code)}
                            className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-all"
                          >
                            <svg
                              xmlns="http://www.w3.org/2000/svg"
                              className="h-4 w-4"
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
                        </div>
                      </div>
                      <div className="absolute top-0 right-0 -mr-4 -mt-4 w-16 h-16 bg-slate-50 rounded-full group-hover:bg-ink-50 transition-colors z-0" />
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="p-2 bg-slate-50 border-t border-slate-100 text-center">
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-[0.2em]">
                Registry Finalized
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

// =====================
// MAIN THEME SELECTOR
// =====================

export default VoucherType;

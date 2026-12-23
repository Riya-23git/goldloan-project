/**
 * ============================================================================
 * LEDGER DETAILS — accounting ledgers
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

const LedgerDetails = ({ groups = [] }) => {
  const { user } = useContext(UserContext);

  const [ledgerData, setLedgerData] = useState({
    ledger_name: "",
    groupcode: "",
  });

  const [ledgerList, setLedgerList] = useState([]);
  const [editingId, setEditingId] = useState(null);

  useEffect(() => {
    if (user?.tenant_id) {
      fetchLedgers();
    }
  }, [user?.tenant_id]);

  const fetchLedgers = async () => {
    try {
      const res = await Api.get(`/ledger?tenant_id=${user?.tenant_id}`);
      const data = res.data?.data || res.data || [];
      setLedgerList(data);
    } catch (err) {
      toast.error("Failed to load ledgers");
    }
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setLedgerData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async () => {
    if (!ledgerData.ledger_name || !ledgerData.groupcode) {
      toast.error("Please fill all required fields");
      return;
    }

    const confirm = await showModal(
      editingId ? "Update Ledger?" : "Save Ledger?",
    );
    if (!confirm) return;

    try {
      if (editingId) {
        await Api.put(`/ledger/${editingId}`, {
          ledger_name: ledgerData.ledger_name,
          groupcode: ledgerData.groupcode,
          updated_by: user?.username,
        });
        toast.success("Ledger Updated Successfully!");
      } else {
        await Api.post("/ledger", {
          ledger_name: ledgerData.ledger_name,
          groupcode: ledgerData.groupcode,
          tenant_id: user?.tenant_id,
          created_by: user?.username,
        });
        toast.success("Ledger Saved Successfully!");
      }

      await fetchLedgers();
      setLedgerData({ ledger_name: "", groupcode: "" });
      setEditingId(null);
    } catch (err) {
      toast.error("Operation Failed");
    }
  };

  const handleDelete = async (id) => {
    const confirm = await showModal("Delete this ledger?");
    if (!confirm) return;

    try {
      await Api.delete(`/ledger/${id}`);
      await fetchLedgers();
      toast.success("Ledger Deleted Successfully!");
    } catch (err) {
      toast.error("Failed to delete ledger");
    }
  };

  const handleEdit = (ledger) => {
    setEditingId(ledger.ledgercode);
    setLedgerData({
      ledger_name: ledger.ledger_name,
      groupcode: ledger.groupcode,
    });
  };

  return (
    <div className="max-w-7xl mx-auto p-8 bg-slate-50 min-h-screen">
      <div className="mb-8">
        <h1 className="text-3xl font-extrabold text-slate-800 tracking-tight">
          Ledger Accounts
        </h1>
        <p className="text-slate-500 mt-1">
          Create and manage individual ledgers linked to your account groups.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-5 h-fit sticky top-8">
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
            <div className="p-6 border-b border-slate-100 bg-white">
              <div className="flex items-center gap-2">
                <PlusCircle className="w-5 h-5 text-ink-800" />
                <h3 className="font-bold text-slate-700">
                  {editingId ? "Modify Ledger" : "Create New Ledger"}
                </h3>
              </div>
            </div>

            <div className="p-6 space-y-5">
              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase tracking-wider text-slate-500 ml-1">
                  Ledger Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  name="ledger_name"
                  value={ledgerData.ledger_name}
                  onChange={handleChange}
                  placeholder="e.g. HDFC Bank A/c"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 focus:ring-2 focus:ring-ink-700/20 focus:border-ink-700 outline-none transition-all"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase tracking-wider text-slate-500 ml-1">
                  Parent Group <span className="text-red-500">*</span>
                </label>
                <select
                  name="groupcode"
                  value={ledgerData.groupcode}
                  onChange={handleChange}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 focus:ring-2 focus:ring-ink-700/20 focus:border-ink-700 outline-none transition-all cursor-pointer appearance-none"
                >
                  <option value="">Select Group</option>
                  {groups.map((group) => (
                    <option key={group.groupcode} value={group.groupcode}>
                      {group.group_name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  onClick={handleSubmit}
                  className="flex-1 flex items-center justify-center gap-2 py-3.5 bg-ink-800 text-white font-semibold rounded-xl hover:bg-ink-800 active:scale-[0.98] transition-all shadow-md shadow-ink-200"
                >
                  <Save className="w-5 h-5" />
                  {editingId ? "Update Ledger" : "Save Ledger"}
                </button>

                {editingId && (
                  <button
                    onClick={() => {
                      setEditingId(null);
                      setLedgerData({ ledger_name: "", groupcode: "" });
                    }}
                    className="px-5 py-3.5 bg-slate-100 text-slate-600 font-semibold rounded-xl hover:bg-slate-200 transition-all"
                  >
                    Cancel
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-7">
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 flex flex-col h-[400px] overflow-hidden">
            <div className="p-4 border-b border-slate-100 bg-slate-50/50 flex justify-between items-center">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-ink-800 rounded-lg">
                  <BookOpen className="w-5 h-5 text-white" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-800 text-md">
                    Ledger Registry
                  </h3>
                  <p className="text-[14px] text-slate-500 font-medium">
                    Verified Accounts
                  </p>
                </div>
              </div>
              <span className="bg-white text-slate-600 text-xs font-bold px-3 py-1.5 rounded-lg border border-slate-200 shadow-sm">
                {ledgerList.length} Ledgers
              </span>
            </div>

            <div className="flex-1 overflow-y-auto bg-white">
              {ledgerList.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full text-center p-8 text-slate-400">
                  <div className="bg-slate-50 p-6 rounded-full mb-4">
                    <Layers className="w-12 h-12 text-slate-200" />
                  </div>
                  <p className="text-sm">No ledgers created yet.</p>
                </div>
              ) : (
                <div className="divide-y divide-slate-50">
                  {ledgerList.map((ledger) => (
                    <div
                      key={ledger.ledgercode}
                      className="group flex items-center justify-between p-4 hover:bg-ink-50/40 transition-all"
                    >
                      <div className="flex items-center gap-4">
                        <div className="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center text-slate-400 group-hover:bg-ink-100 group-hover:text-ink-800 transition-colors">
                          <Hash className="w-5 h-5" />
                        </div>
                        <div>
                          <h4 className="font-semibold text-slate-700 text-lg group-hover:text-ink-900">
                            {ledger.ledger_name}
                          </h4>
                          <div className="flex items-center gap-2 mt-0.5">
                            <span className="text-[12px] bg-slate-100 text-gray-400 px-2 py-0.5 rounded font-semibold uppercase tracking-tight group-hover:bg-ink-50 group-hover:text-ink-800">
                              {ledger?.group_name || "Unknown Group"}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 opacity-70 group-hover:opacity-100 transition-all duration-200">
                        <button
                          onClick={() => handleEdit(ledger)}
                          className="p-2 text-slate-400 hover:text-ink-800 hover:bg-white rounded-lg shadow-sm border border-transparent hover:border-ink-100 transition-all"
                          title="Edit"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDelete(ledger.ledgercode)}
                          className="p-2 text-slate-400 hover:text-red-600 hover:bg-white rounded-lg shadow-sm border border-transparent hover:border-red-100 transition-all"
                          title="Delete"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="p-3 bg-slate-50 border-t border-slate-100 text-[10px] text-center text-slate-400 font-bold uppercase tracking-widest">
              End of Registry
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

// =====================
// VOUCHER TYPE COMPONENT
// =====================

export default LedgerDetails;

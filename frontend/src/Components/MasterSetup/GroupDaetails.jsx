/**
 * ============================================================================
 * GROUP DETAILS — accounting groups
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

const GroupDaetails = ({ groups, setGroups }) => {
  const { user } = useContext(UserContext);
  const [editingId, setEditingId] = useState(null);

  const [groupData, setGroupData] = useState({
    group_name: "",
    primary_group: "",
    nature_of_group: "",
  });

  useEffect(() => {
    if (user?.tenant_id) {
      fetchGroups();
    }
  }, [user?.tenant_id]);

  const fetchGroups = async () => {
    try {
      const res = await Api.get(`/group?tenant_id=${user?.tenant_id}`);
      const data = res.data?.data || res.data || [];
      setGroups(data);
    } catch (err) {
      console.error(err);
      toast.error("Failed to load groups");
    }
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setGroupData((prev) => ({ ...prev, [name]: value }));
  };

  const handleUpdate = async (id) => {
    if (!id) {
      toast.error("Invalid Group ID");
      return;
    }

    if (!groupData.group_name || !groupData.primary_group) {
      toast.error("Please fill all required fields");
      return;
    }

    const confirm = await showModal("Update Group?");
    if (!confirm) return;

    try {
      await Api.put(`/group/${id}`, {
        ...groupData,
        updated_by: user?.username,
      });

      await fetchGroups();

      setEditingId(null);
      setGroupData({
        group_name: "",
        primary_group: "",
        nature_of_group: "",
      });

      toast.success("Group Updated Successfully!");
    } catch (err) {
      toast.error("Failed to update group");
    }
  };

  const handleDelete = async (id) => {
    if (!id) {
      toast.error("Invalid Group ID");
      return;
    }

    const confirm = await showModal("Delete this group?");
    if (!confirm) return;

    try {
      await Api.delete(`/group/${id}`);
      await fetchGroups();
      toast.success("Group Deleted Successfully!");
    } catch (err) {
      toast.error("Failed to delete group");
    }
  };

  const handleSubmit = async () => {
    if (!groupData.group_name || !groupData.primary_group) {
      toast.error("Please fill all required fields");
      return;
    }

    const confirm = await showModal("Save Group Details?");
    if (!confirm) return;

    try {
      await Api.post("/group", {
        ...groupData,
        tenant_id: user?.tenant_id,
        created_by: user?.username,
      });

      await fetchGroups();

      setGroupData({
        group_name: "",
        primary_group: "",
        nature_of_group: "",
      });

      toast.success("Group Saved Successfully!");
    } catch (err) {
      toast.error("Failed to save group");
    }
  };

  return (
    <div className="max-w-6xl mx-auto p-8 bg-slate-50 min-h-screen">
      <div className="mb-8">
        <h1 className="text-3xl font-extrabold text-slate-800 tracking-tight">
          Group Management
        </h1>
        <p className="text-slate-500 mt-1">
          Configure and organize your organizational group hierarchies.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-5">
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
            <div className="p-6 border-b border-slate-100 bg-white">
              <div className="flex items-center gap-2">
                <PlusCircle className="w-5 h-5 text-ink-800" />
                <h3 className="font-bold text-slate-700">Add New Group</h3>
              </div>
            </div>

            <div className="p-6 space-y-5">
              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase tracking-wider text-slate-500 ml-1">
                  Group Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  name="group_name"
                  value={groupData.group_name}
                  onChange={handleChange}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 focus:ring-2 focus:ring-ink-700/20 focus:border-ink-700 outline-none transition-all placeholder:text-slate-400"
                  placeholder="e.g. Sales Department"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase tracking-wider text-slate-500 ml-1">
                  Primary <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  name="primary_group"
                  value={groupData.primary_group}
                  onChange={handleChange}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 focus:ring-2 focus:ring-ink-700/20 focus:border-ink-700 outline-none transition-all placeholder:text-slate-400"
                  placeholder="Primary Category"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase tracking-wider text-slate-500 ml-1">
                  Nature of Group
                </label>
                <input
                  type="text"
                  name="nature_of_group"
                  value={groupData.nature_of_group}
                  onChange={handleChange}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 focus:ring-2 focus:ring-ink-700/20 focus:border-ink-700 outline-none transition-all placeholder:text-slate-400"
                  placeholder="e.g. Internal / External"
                />
              </div>

              <button
                onClick={() =>
                  editingId ? handleUpdate(editingId) : handleSubmit()
                }
                className="w-full flex items-center justify-center gap-2 py-3.5 bg-ink-800 text-white font-semibold rounded-xl hover:bg-ink-800 active:scale-[0.98] transition-all shadow-md shadow-ink-200 mt-4"
              >
                <Save className="w-5 h-5" />
                {editingId ? "Update Group" : "Save Group Details"}
              </button>
            </div>
          </div>
        </div>

        <div className="lg:col-span-7">
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 flex flex-col h-[500px] overflow-hidden">
            <div className="p-3 border-b border-slate-100 bg-slate-50/50 flex justify-between items-center">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-ink-800 rounded-lg">
                  <ListTree className="w-5 h-5 text-white" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-800">Existing Groups</h3>
                  <p className="text-xs text-slate-500 font-medium">
                    Manage and organize your group categories
                  </p>
                </div>
              </div>
              <span className="bg-ink-100 text-ink-800 text-xs font-bold px-3 py-1.5 rounded-full border border-ink-200">
                {groups.length} Total Units
              </span>
            </div>

            <div className="flex-1 overflow-y-auto bg-white">
              {groups.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full text-center p-8">
                  <div className="bg-slate-50 p-6 rounded-full mb-4 ring-8 ring-slate-50/50">
                    <Layers className="w-12 h-12 text-slate-300" />
                  </div>
                  <h4 className="text-slate-800 font-bold text-lg">
                    No Groups Found
                  </h4>
                  <p className="text-slate-500 text-sm max-w-[240px] mt-1">
                    It looks like you haven't created any groups yet. Start by
                    adding one to the system.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {groups.map((group) => (
                    <div
                      key={group.groupcode}
                      className="group flex items-center justify-between p-4 hover:bg-slate-50/80 transition-all duration-200"
                    >
                      <div className="flex items-center gap-4 flex-1">
                        <div className="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center text-slate-500 group-hover:bg-ink-100 group-hover:text-ink-800 transition-colors">
                          <Tag className="w-5 h-5" />
                        </div>

                        <div className="flex flex-col">
                          <h5 className="font-bold text-slate-700 group-hover:text-slate-900 transition-colors">
                            {group.group_name}
                          </h5>
                          <div className="flex items-center gap-4 mt-1">
                            <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 uppercase tracking-wider">
                              <Layers className="w-3 h-3 text-slate-400" />
                              <span className="text-gray-400 font-semibold text-[12px]">
                                Primary:{" "}
                                <span className="text-slate-700">
                                  {group.primary_group}
                                </span>
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 uppercase tracking-wider">
                              <Activity className="w-3 h-3 text-slate-400" />
                              <span className="text-gray-400 font-semibold text-[12px]">
                                Nature:{" "}
                                <span className="text-slate-700">
                                  {group.nature_of_group || "N/A"}
                                </span>
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 ml-4">
                        <button
                          onClick={() => {
                            setEditingId(group.groupcode);
                            setGroupData({
                              group_name: group.group_name,
                              primary_group: group.primary_group,
                              nature_of_group: group.nature_of_group,
                            });
                          }}
                          className="p-2 text-slate-400 hover:text-ink-800 hover:bg-ink-50 rounded-lg transition-all"
                          title="Edit Group"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>

                        <button
                          onClick={() => handleDelete(group.groupcode)}
                          className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-all"
                          title="Delete Group"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>

                        <div className="w-px h-4 bg-slate-200 mx-1" />

                        <button className="p-2 text-slate-300 hover:text-slate-600 rounded-lg transition-colors">
                          <Info className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="p-3 bg-slate-50 border-t border-slate-100 text-[10px] text-center text-slate-400 font-medium uppercase tracking-[0.1em]">
              End of List
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

// =====================
// LEDGER DETAILS COMPONENT
// =====================

export default GroupDaetails;

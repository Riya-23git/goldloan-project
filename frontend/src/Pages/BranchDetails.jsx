import React, { useEffect, useState, useContext, useCallback } from "react";
import MenuBar from "../Components/MenuBar";
import Header from "../Components/Header";
import Api from "../api/api";
import "../Styles/UserDetails.css";
import showModal from "../Components/PopupModels";
import { Link, useNavigate } from "react-router-dom";
import UserContext from "../Context/UserContext";
import { toast } from "../utils/toast";
import { log } from "../utils/logger";
import {
  Building2,
  MapPin,
  Phone,
  Hash,
  Crown,
  Edit2,
  Trash2,
  Plus,
  Search,
  ChevronRight,
  AlertCircle,
  RefreshCw,
} from "lucide-react";

function BranchDetails() {
  const { user, updateHeadBranch } = useContext(UserContext);
  const tenantId = user?.tenant_id;

  // Track head branch from context for auto-sync
  const contextHeadBranchId = user?.head_branch_id;

  // Local state
  const [menuVisible, setMenuVisible] = useState(true);
  const [branchList, setBranchList] = useState([]);
  const [selectedBranch, setSelectedBranch] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [lastSyncedHeadBranch, setLastSyncedHeadBranch] = useState(null);
  const [isSyncing, setIsSyncing] = useState(false);

  const navigate = useNavigate();

  // Handle responsive menu
  // Handle responsive menu
  const handleResize = () => {
    setMenuVisible(window.innerWidth >= 1300);
  };

  const toggleMenu = () => setMenuVisible((prev) => !prev);

  useEffect(() => {
    window.addEventListener("resize", handleResize);
    handleResize();
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  // ✅ Fetch branches with head branch normalization
  const getBranches = useCallback(
    async (showSyncMessage = false) => {
      if (!tenantId) return;

      setLoading(true);
      if (showSyncMessage) setIsSyncing(true);

      if (showSyncMessage) setIsSyncing(true);

      try {
        const res = await Api.get(`/branch/${tenantId}`, {
          headers: {
            "x-client-id": sessionStorage.getItem("client_id"),
          },
        });

        const branches = res.data?.data || [];

        // ✅ Normalize: Mark branch matching context head_branch_id as head branch
        const normalizedBranches = branches.map((b) => ({
          ...b,
          is_head_branch:
            String(b.branch_id) === String(contextHeadBranchId) ||
            b.is_head_branch === true,
        }));

        setBranchList(normalizedBranches);

        // ✅ Update selected branch if it exists in new list
        if (selectedBranch?.branch_id) {
          const updatedSelected = normalizedBranches.find(
            (b) => String(b.branch_id) === String(selectedBranch.branch_id)
          );
          if (updatedSelected) {
            setSelectedBranch(updatedSelected);
          }
        }

        if (showSyncMessage && toast.success) {
          toast.success("Branch list updated");
        }
      } catch (err) {
        console.error("Branch fetch failed:", err);
        if (toast.error) toast.error("Failed to load branches");
      } finally {
        setLoading(false);
        if (showSyncMessage) setIsSyncing(false);
        if (showSyncMessage) setIsSyncing(false);
      }
    },
    [tenantId, contextHeadBranchId, selectedBranch?.branch_id]
  );

  // ✅ Initial load on mount
  useEffect(() => {
    if (tenantId) {
      getBranches();
      setLastSyncedHeadBranch(contextHeadBranchId);
      setLastSyncedHeadBranch(contextHeadBranchId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenantId]);

  // ✅ KEY: Auto-refresh when head_branch_id changes in UserContext
  useEffect(() => {
    if (!tenantId) return;

    // Skip initial load (handled above)
    if (lastSyncedHeadBranch === null) {
      setLastSyncedHeadBranch(contextHeadBranchId);
      return;
    }

    // Detect head branch change and refresh
    if (String(lastSyncedHeadBranch) !== String(contextHeadBranchId)) {
      log.debug(
        `🔄 Head branch changed: ${lastSyncedHeadBranch} → ${contextHeadBranchId}`
      );
      getBranches(true); // Show sync message
      setLastSyncedHeadBranch(contextHeadBranchId);
    }
  }, [contextHeadBranchId, tenantId, lastSyncedHeadBranch, getBranches]);

  // ✅ Cross-tab sync: Listen for localStorage changes
  useEffect(() => {
    const handleStorageChange = (e) => {
      if (e.key === "head_branch_id" && tenantId) {
        log.debug("🔄 Head branch changed in another tab");
        getBranches();
      }
    };

    window.addEventListener("storage", handleStorageChange);
    return () => window.removeEventListener("storage", handleStorageChange);
  }, [tenantId, getBranches]);

  const deleteBranch = async (id) => {
    const confirm = await showModal(
      "Are you sure you want to delete this branch?"
    );
    if (!confirm) return;
    try {
      const res = await Api.delete(`/branch/deleteBranch/${id}`, {
        headers: {
          "x-client-id": sessionStorage.getItem("client_id"),
        },
      });

      if (res.status === 200) {
        toast.success("Branch deleted successfully");
        await getBranches();

        // If deleted branch was selected or was head branch, clear selection
        if (selectedBranch?.branch_id === id) {
          setSelectedBranch(null);
        }

        // If deleted branch was head branch, update context
        if (String(id) === String(contextHeadBranchId) && updateHeadBranch) {
          updateHeadBranch(null);
          localStorage.removeItem("head_branch_id");
        }
      }
    } catch (err) {
      console.error(err);
      toast.error(
        err.response?.data?.message || "Failed to delete branch"
      );
    }
  };

  // ✅ Manual refresh handler
  const handleManualRefresh = async () => {
    if (loading) return;
    setLoading(true);
    try {
      await getBranches();
      toast.success("Branches refreshed");
    } finally {
      setLoading(false);
    }
  };

  // ✅ Search filter
  const filteredBranches = branchList.filter(
    (b) =>
      b.branch_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      b.branch_code?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (b.address || b.branch_address || "")
        .toLowerCase()
        .includes(searchQuery.toLowerCase())
  );

  return (
    <div
      onClick={() => {
        if (menuVisible && window.innerWidth < 1300) {
          setMenuVisible(false);
        }
      }}
      className="CustomerDetailsPage"
      style={{ position: "relative" }}
    >
      <MenuBar isVisible={menuVisible} />

      <div className="Customer-Content">
        <Header onMenuToggle={toggleMenu} pageName="Branch Management" />
        <hr className="divider" />

        {/* Page Header Section — royal toolbar */}
        <div className="royal-surface px-5 py-3.5 shadow-hallmark border-b-2 border-gold-500/50">
          <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h1 className="text-xl font-bold text-white flex items-center gap-2 m-0">
                <Building2 className="w-5 h-5 text-gold-300" />
                Branch Management
              </h1>
              <p className="text-xs text-gold-200/80 mt-0.5 m-0">
                Manage your organization's branches and locations
              </p>
            </div>

            <div className="flex items-center gap-2.5 flex-wrap">
              {/* Search Input */}
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gold-600" />
                <input
                  type="text"
                  placeholder="Search branches..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-10 pr-4 py-2 w-56 bg-white border border-gold-300 rounded-xl focus:ring-2 focus:ring-gold-400 focus:border-gold-500 outline-none text-sm transition-all"
                />
              </div>

              {/* Refresh Button */}
              <button
                onClick={handleManualRefresh}
                disabled={loading || isSyncing}
                className={`
                  flex items-center gap-2 px-3 py-2 rounded-xl border transition-all
                  ${
                    loading || isSyncing
                      ? "bg-white/10 text-gold-200/40 border-gold-400/20 cursor-not-allowed"
                      : "bg-white/10 text-gold-100 border-gold-400/40 hover:bg-white/20"
                  }
                `}
                title="Refresh branches"
              >
                <RefreshCw
                  className={`w-4 h-4 ${
                    loading || isSyncing ? "animate-spin" : ""
                  }`}
                />
              </button>

              {/* Add Branch Button */}
              <button
                onClick={() => navigate("/BranchForm")}
                className="flex items-center gap-2 px-4 py-2 bg-gold-600 text-white font-bold rounded-xl active:scale-[0.98] transition-all"
              >
                <Plus className="w-4 h-4" />
                Add Branch
              </button>
            </div>
          </div>
        </div>

        {/* Main Content Grid */}
        <div className="p-6">
          <div className="max-w-7xl mx-auto">
            <div className="flex flex-col gap-5">
              {/* Branch Cards Grid */}
              <div>
                <div>
                  {/* List Header */}
                  <div className="mb-3 flex justify-between items-center">
                    <div className="flex items-center gap-2">
                      <div className="p-2 royal-surface rounded-lg shadow-hallmark">
                        <Building2 className="w-4 h-4 text-gold-300" />
                      </div>
                      <span className="font-bold text-lg" style={{ color: "#7B1E3A" }}>
                        All Branches
                      </span>
                    </div>
                    <span className="text-xs font-bold text-gold-800 bg-gold-100 border border-gold-300 px-3 py-1 rounded-full">
                      {filteredBranches.length}{" "}
                      {filteredBranches.length === 1 ? "Branch" : "Branches"}
                    </span>
                  </div>

                  <div>
                    {loading && branchList.length === 0 ? (
                      <div className="p-8 flex flex-col items-center justify-center text-slate-400">
                        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-ink-800 mb-3"></div>
                        <p className="text-sm">Loading branches...</p>
                      </div>
                    ) : isSyncing ? (
                      <div className="p-8 flex flex-col items-center justify-center text-slate-400">
                        <RefreshCw className="w-8 h-8 animate-spin mb-3 text-ink-700" />
                        <p className="text-sm">Syncing with configuration...</p>
                      </div>
                    ) : !Array.isArray(branchList) ||
                      branchList.length === 0 ? (
                      <div className="p-8 flex flex-col items-center justify-center text-center">
                        <div className="w-16 h-16 bg-slate-100 rounded-full flex items-center justify-center mb-4">
                          <Building2 className="w-8 h-8 text-slate-300" />
                        </div>
                        <p className="text-slate-500 font-medium">
                          {searchQuery
                            ? "No branches match your search"
                            : "No branches found"}
                        </p>
                        <button
                          onClick={() => navigate("/BranchForm")}
                          className="mt-4 px-4 py-2 bg-ink-800 text-white text-sm rounded-lg hover:bg-ink-800 transition"
                        >
                          + Add First Branch
                        </button>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                        {filteredBranches.map((b) => {
                          const branchId =
                            b?.branch_id || `fallback-${Math.random()}`;
                          const isHeadBranch = b?.is_head_branch === true;
                          const isSelected =
                            selectedBranch?.branch_id === b.branch_id;

                          return (
                            <div
                              key={b.branch_id}
                              onClick={() => setSelectedBranch(b)}
                              className={`group relative p-4 cursor-pointer transition-all duration-200 rounded-2xl bg-white shadow-hallmark border-2
                                ${
                                  isSelected
                                    ? "border-gold-500 ring-2 ring-gold-300/40"
                                    : "border-transparent hover:border-gold-300 hover:shadow-lg"
                                }`}
                            >
                              {isHeadBranch && (
                                <div className="absolute top-3 right-3">
                                  <span className="inline-flex items-center gap-1 px-2 py-1 bg-amber-100 text-amber-700 text-[10px] font-bold uppercase tracking-wider rounded-full border border-amber-200">
                                    <Crown className="w-3 h-3" />
                                    Head
                                  </span>
                                </div>
                              )}

                              <div className="flex items-start gap-3 pr-16">
                                <div
                                  className={`w-11 h-11 rounded-2xl flex items-center justify-center flex-shrink-0
                                  ${
                                    isSelected
                                      ? "royal-surface text-gold-300 shadow-lg"
                                      : "bg-gold-100 text-gold-800 group-hover:bg-gold-200"
                                  }`}
                                >
                                  <Building2 className="w-5 h-5" />
                                </div>

                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center gap-2 mb-1">
                                    <h3
                                      className={`font-bold truncate ${
                                        isSelected
                                          ? "text-ink-900"
                                          : "text-slate-800"
                                      }`}
                                    >
                                      {b.branch_name}
                                    </h3>
                                    {isHeadBranch && (
                                      <span className="text-amber-500">★</span>
                                    )}
                                  </div>

                                  <div className="space-y-1">
                                    <p className="text-xs text-gray-500 flex items-center gap-1.5 m-0">
                                      <Hash className="w-3 h-3 flex-shrink-0 text-gold-600" />
                                      {b.branch_code || "No code"}
                                    </p>
                                    <p className="text-xs text-gray-500 flex items-center gap-1.5 m-0">
                                      <MapPin className="w-3 h-3 flex-shrink-0 text-gold-600" />
                                      {b.address ||
                                        b.branch_address ||
                                        "No address"}
                                    </p>
                                  </div>
                                </div>
                              </div>

                              <div
                                className={`absolute right-4 bottom-4 flex items-center gap-1.5 transition-opacity duration-200
                                ${
                                  isSelected
                                    ? "opacity-100"
                                    : "opacity-0 group-hover:opacity-100"
                                }`}
                              >
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    navigate("/BranchForm", {
                                      state: { branch: b },
                                    });
                                  }}
                                  className="p-2 text-slate-400 hover:text-ink-800 hover:bg-ink-50 rounded-lg transition-all"
                                  title="Edit Branch"
                                >
                                  <Edit2 className="w-4 h-4" />
                                </button>
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    deleteBranch(b.branch_id);
                                  }}
                                  className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-all"
                                  title="Delete Branch"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                </div>
              </div>

              {/* Branch Details — flows below the grid when selected */}
              <div>
                {selectedBranch ? (
                  <div className="bg-white rounded-2xl shadow-hallmark border border-gold-200 overflow-hidden">
                    {/* Details Header */}
                    <div
                      className={`
                      p-6 border-b border-slate-100
                      ${
                        selectedBranch.is_head_branch
                          ? "bg-gradient-to-r from-amber-50 to-orange-50"
                          : "bg-gradient-to-r from-gold-50 to-gold-100"
                      }
                    `}
                    >
                      <div className="flex items-start justify-between">
                        <div className="flex items-center gap-4">
                          <div
                            className={`w-14 h-14 rounded-2xl flex items-center justify-center
                            ${
                              selectedBranch.is_head_branch
                                ? "bg-amber-100 text-amber-600"
                                : "bg-ink-100 text-ink-800"
                            }`}
                          >
                            <Building2 className="w-7 h-7" />
                          </div>
                          <div>
                            <div className="flex items-center gap-2 mb-1">
                              <h2 className="text-xl font-bold text-slate-800">
                                {selectedBranch.branch_name}
                              </h2>
                              {selectedBranch.is_head_branch && (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-amber-100 text-amber-700 text-xs font-bold uppercase tracking-wider rounded-full border border-amber-200">
                                  <Crown className="w-3.5 h-3.5" />
                                  Head Branch
                                </span>
                              )}
                            </div>
                            <p className="text-sm text-slate-500 flex items-center gap-1.5">
                              <Hash className="w-4 h-4" />
                              {selectedBranch.branch_code || "No branch code"}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <Link
                            to="/BranchForm"
                            state={{ branch: selectedBranch }}
                            className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-ink-800 bg-ink-50 rounded-lg hover:bg-ink-100 transition-colors"
                          >
                            <Edit2 className="w-4 h-4" />
                            Edit
                          </Link>
                          <button
                            onClick={() =>
                              deleteBranch(selectedBranch.branch_id)
                            }
                            className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-red-600 bg-red-50 rounded-lg hover:bg-red-100 transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                            Delete
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Details Content */}
                    <div className="p-6">
                      <div className="flex items-center justify-center gap-4 mb-6">
                        <div className="h-px flex-1 bg-gradient-to-r from-transparent via-slate-200 to-transparent"></div>
                        <span className="text-xs font-bold text-slate-400 uppercase tracking-[0.2em]">
                          Branch Information
                        </span>
                        <div className="h-px flex-1 bg-gradient-to-l from-transparent via-slate-200 to-transparent"></div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        {/* Branch Code */}
                        {/* Branch Code */}
                        <div className="group">
                          <label className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
                            <Hash className="w-4 h-4" />
                            Branch Code
                          </label>
                          <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200">
                            <p className="text-lg font-semibold text-slate-800">
                              {selectedBranch.branch_code || (
                                <span className="text-slate-400 italic">
                                  Not set
                                </span>
                              )}
                            </p>
                          </div>
                        </div>

                        {/* Contact Number */}
                        <div className="group">
                          <label className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
                            <Phone className="w-4 h-4" />
                            Contact Number
                          </label>
                          <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200">
                            <p className="text-lg font-semibold text-slate-800">
                              {selectedBranch.phone || (
                                <span className="text-slate-400 italic">
                                  Not provided
                                </span>
                              )}
                            </p>
                          </div>
                        </div>

                        {/* Branch Address */}
                        <div className="md:col-span-2 group">
                          <label className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
                            <MapPin className="w-4 h-4" />
                            Branch Address
                          </label>
                          <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200">
                            <p className="text-lg font-semibold text-slate-800">
                              {selectedBranch.address || (
                                <span className="text-slate-400 italic">
                                  No address
                                </span>
                              )}
                            </p>
                          </div>
                        </div>

                        {/* Status */}
                        <div className="md:col-span-2">
                          <label className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
                            <AlertCircle className="w-4 h-4" />
                            Status
                          </label>
                          <div className="flex items-center gap-3">
                            <span
                              className="
                              inline-flex items-center gap-2 px-4 py-2 rounded-full text-sm font-semibold
                             
                                   bg-green-100 text-green-700 border border-green-200
                                 
                              }
                            "
                            >
                              <span
                                className="w-2 h-2 rounded-full 
                                    bg-green-500
                                    "
                              ></span>
                              Active
                            </span>

                            {selectedBranch.is_head_branch && (
                              <span className="inline-flex items-center gap-2 px-4 py-2 bg-amber-100 text-amber-700 rounded-full text-sm font-semibold border border-amber-200">
                                <Crown className="w-4 h-4" />
                                Head Branch
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Action Buttons */}
                      {/* Action Buttons */}
                      <div className="mt-8 pt-6 border-t border-slate-100 flex flex-wrap gap-3">
                        <Link
                          to="/BranchForm"
                          state={{ branch: selectedBranch }}
                          className="flex-1 min-w-[140px] flex items-center justify-center gap-2 px-4 py-3 bg-ink-800 text-white font-semibold rounded-2xl hover:bg-ink-800 transition-all"
                        >
                          <Edit2 className="w-5 h-5" />
                          Edit Details
                        </Link>
                        <button
                          onClick={() => deleteBranch(selectedBranch.branch_id)}
                          className="flex-1 min-w-[140px] flex items-center justify-center gap-2 px-4 py-3 bg-red-50 text-red-600 font-semibold rounded-2xl hover:bg-red-100 border border-red-200 transition-all"
                        >
                          <Trash2 className="w-5 h-5" />
                          Delete
                        </button>
                      </div>
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default BranchDetails;

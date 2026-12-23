import React, { useContext, useEffect, useState, useRef } from "react";
import Api from "../api/api";
import UserContext from "../Context/UserContext";
import { ChevronDown, MapPin, Search, Check } from "lucide-react";

import { toast } from "../utils/toast";
const DropdownButton = ({ setSelectedBranchId, selectedBranchId }) => {
  const { user, updateUserBranch } = useContext(UserContext);
  
  // State for display name (what user sees in dropdown)
  const [selectedBranch, setSelectedBranch] = useState("Select Branch");
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const dropdownRef = useRef(null);
  const [branchData, setBranchData] = useState([]);
  const [branchesLoading, setBranchesLoading] = useState(true);

  const tenantId = user?.tenant_id;

  /* ============================
     Fetch Branch List
  ============================ */
  const getAllBranch = async () => {
    try {
      let url = "";
      if (user?.role === "ADMIN") {
        url = `/branch/${user?.tenant_id}`;
      } else if (["MANAGER", "OPERATOR"].includes(user?.role)) {
        url = `/branchAndUserId/${user?.tenant_id}/${user?.user_id}`;
      } else {
        setBranchesLoading(false);
        return;
      }

      const response = await Api.get(url, {
        headers: {
          "x-client-id": sessionStorage.getItem("client_id"),
        },
        withCredentials: true,
      });

      const branches = response.data.data || [];
      setBranchData(branches);
      
      // Auto-select after data loads if not already selected
      if (!selectedBranchId && user?.head_branch_id) {
        const matchedBranch = branches.find(
          (b) => String(b.branch_id) === String(user.head_branch_id)
        );
        if (matchedBranch) {
          const branchId = matchedBranch.branch_id;
          const branchName = matchedBranch.branch_name || `Branch ${branchId}`;
          const branchCode = matchedBranch.branch_code || '';
          
          setSelectedBranch(branchName);
          setSelectedBranchId(branchId);
          updateUserBranch(branchId, branchName, branchCode);
        }
      }
    } catch (error) {
      console.error("Branch fetch error:", error);
      toast.error?.(error?.response?.data?.message || error.message);
    } finally {
      setBranchesLoading(false);
    }
  };

  useEffect(() => {
    getAllBranch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.role, user?.tenant_id, user?.user_id]);

  /* ============================
     Sync display name when selectedBranchId or branchData changes
  ============================ */
  useEffect(() => {
    if (!selectedBranchId || !branchData?.length) return;

    const matchedBranch = branchData.find(
      (b) => String(b.branch_id) === String(selectedBranchId)
    );

    if (matchedBranch) {
      const displayName = matchedBranch.branch_name || `Branch ${matchedBranch.branch_id}`;
      // Only update if name actually changed (prevents re-render loops)
      if (selectedBranch !== displayName) {
        setSelectedBranch(displayName);
      }
    }
  }, [selectedBranchId, branchData, selectedBranch]);

  /* ============================
     Handle branch selection
  ============================ */
  const handleChange = async (branchId, branchName, branchCode) => {
    try {
      await Api.get(
        `/branch/getBranchByTenantIdAndBranchId/${tenantId}/${branchId}`,
        {
          withCredentials: true,
        }
      );
    } catch (err) {
      console.warn("Branch validation failed");
    }

    // Safe fallbacks for undefined values
    const safeBranchName = branchName || `Branch ${branchId}`;
    const safeBranchCode = branchCode || '';

    setSelectedBranch(safeBranchName);
    setSelectedBranchId(branchId);
    updateUserBranch(branchId, safeBranchName, safeBranchCode);
    setIsOpen(false);
    setSearchTerm("");
  };

  /* ============================
     Close dropdown on click outside
  ============================ */
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  /* ============================
     Filter branches based on search
  ============================ */
  const filteredBranches = branchData?.filter((b) =>
    b.branch_name?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="relative w-full" ref={dropdownRef}>
      {/* Label */}
      <label className="block text-[10px] font-black text-slate-400 uppercase tracking-[0.15em] mb-1.5 ml-1">
        Current Location
      </label>

      {/* Trigger Button */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        disabled={branchesLoading}
        className={`
          w-full flex items-center justify-between px-4 py-2.5 
          bg-white border rounded-2xl transition-all duration-200
          ${
            isOpen
              ? "border-indigo-500 ring-4 ring-indigo-50 shadow-hallmark"
              : "border-slate-200 hover:border-slate-300"
          }
          ${branchesLoading ? "opacity-70 cursor-not-allowed" : ""}
        `}
      >
        <div className="flex items-center gap-2.5 overflow-hidden">
          <div className="p-1.5 bg-slate-50 rounded-lg text-slate-500">
            <MapPin size={16} />
          </div>
          <span className="text-sm font-bold text-slate-700 truncate">
            {branchesLoading ? "Loading..." : selectedBranch}
          </span>
        </div>
        <ChevronDown
          size={18}
          className={`text-slate-400 transition-transform duration-300 ${
            isOpen ? "rotate-180" : ""
          }`}
        />
      </button>

      {/* Dropdown Menu */}
      {isOpen && !branchesLoading && (
        <div className="absolute z-[100] mt-2 w-full bg-white border border-slate-200 rounded-2xl shadow-xl overflow-hidden animate-in fade-in slide-in-from-top-2 duration-200">
          {/* Search Input */}
          <div className="p-2 border-b border-slate-50 bg-slate-50/50">
            <div className="relative">
              <Search
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                size={14}
              />
              <input
                type="text"
                placeholder="Search branches..."
                className="w-full pl-9 pr-4 py-2 bg-white border border-slate-200 rounded-lg text-xs font-medium focus:outline-none focus:border-indigo-400 transition-colors"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                onClick={(e) => e.stopPropagation()}
              />
            </div>
          </div>

          {/* Options List */}
          <ul className="max-h-60 overflow-y-auto custom-scrollbar py-1">
            {filteredBranches?.length > 0 ? (
              filteredBranches.map((bd) => {
                const branchId = bd.branch_id;
                const branchName = bd.branch_name || `Branch ${branchId}`;
                const branchCode = bd.branch_code || '';
                const isSelected = String(selectedBranchId) === String(branchId);

                return (
                  <li
                    key={branchId}
                    onClick={() => handleChange(branchId, branchName, branchCode)}
                    className={`
                      flex items-center justify-between px-4 py-2.5 cursor-pointer text-sm
                      transition-colors group
                      ${
                        isSelected
                          ? "bg-indigo-50 text-indigo-700 font-bold"
                          : "text-slate-600 hover:bg-slate-50 hover:text-indigo-600"
                      }
                    `}
                  >
                    <div className="flex flex-col">
                      <span>{branchName}</span>
                      <span className="text-[10px] text-slate-400 font-medium group-hover:text-indigo-300">
                        Code: {branchCode}
                      </span>
                    </div>
                    {isSelected && <Check size={16} className="text-indigo-600" />}
                  </li>
                );
              })
            ) : (
              <li className="px-4 py-8 text-center text-slate-400 text-xs font-bold uppercase tracking-widest">
                No branches found
              </li>
            )}
          </ul>
        </div>
      )}
    </div>
  );
};

export default DropdownButton;
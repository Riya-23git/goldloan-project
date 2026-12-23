import React, { useState, useEffect, useContext } from "react";
import MenuBar from "../Components/MenuBar";
import Header from "../Components/Header";
import Api from "../api/api";
import UserContext from "../Context/UserContext";

import { toast } from "../utils/toast";
function LogDownload() {
  const [menuVisible, setMenuVisible] = useState(true);

  const [tenantData, setTenantData] = useState([]);
  const [branchData, setBranchData] = useState([]);
  const [userList, setUserList] = useState([]);

  const { user } = useContext(UserContext);

  const [selectedTenantId, setSelectedTenantId] = useState("");
  const [selectedBranchId, setSelectedBranchId] = useState("");
  const [selectedUserId, setSelectedUserId] = useState("");
  const [logType, setLogType] = useState("");

  // Responsive menu
  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth > 1300) setMenuVisible(true);
      else setMenuVisible(false);
    };
    window.addEventListener("resize", handleResize);
    handleResize();
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  // ===== APIs (same as UserDetails.jsx) =====
  const getAllTenants = async () => {
    const res = await Api.get(`/tenant/getAllTenant`, {
      headers: {
        "x-client-id": sessionStorage.getItem("client_id"),
      },
    });
    setTenantData(res.data.data || []);
  };

  const getAllBranch = async (tenantId) => {
    const res = await Api.get(
      `/branch/${tenantId}`,
      {
        headers: {
          "x-client-id": sessionStorage.getItem("client_id"),
        },
      }
    );
    setBranchData(res.data.data || []);
  };

  const getAllUsers = async (tenantId, branchId) => {
    // let url = branchId
    //   ? `/user/getAllUsersByTenantIdAndBranchId/${tenantId}/${branchId}`
    //   : `/user/getAllUsersByTenantId/${tenantId}`;

    let url=`/user/getAllUsersByTenantId/${tenantId}`;

    const res = await Api.get(url, {
      headers: {
        "x-client-id": sessionStorage.getItem("client_id"),
      },
    });

    setUserList(res.data.data || []);
  };

  // DEV → load tenants
  useEffect(() => {
    if (user?.role === "DEV") {
      getAllTenants();
    } else {
      // non DEV → tenant fixed
      setSelectedTenantId(user?.tenant_id || "");
    }
  }, []);

  // when tenant selected → load branches
  useEffect(() => {
    if (selectedTenantId) {
      getAllBranch(selectedTenantId);
      setSelectedBranchId("");
      setSelectedUserId("");
      setLogType("");
    }
  }, [selectedTenantId]);

  // when branch selected → load users
  useEffect(() => {
    if (selectedTenantId && selectedBranchId) {
      getAllUsers(selectedTenantId, selectedBranchId);
      setSelectedUserId("");
      setLogType("");
    }
  }, [selectedBranchId]);

  const handleDownload = async () => {
    if (!selectedTenantId || !selectedBranchId || !selectedUserId || !logType) {
      return toast.error("Please select all fields");
    }

    const url =
      logType === "server"
        ? `/logs/download-server-log?tenantId=${selectedTenantId}&branchId=${selectedBranchId}&userId=${selectedUserId}`
        : `/logs/download-user-activity?tenantId=${selectedTenantId}&branchId=${selectedBranchId}&userId=${selectedUserId}`;

    const response = await Api.get(url, {
      responseType: "blob",
      headers: {
        "x-client-id": sessionStorage.getItem("client_id"),
      },
    });

    const blob = new Blob([response.data]);
    const downloadUrl = window.URL.createObjectURL(blob);

    const a = document.createElement("a");
    a.href = downloadUrl;
    a.download = `${logType}-log.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();

    toast.success("Log downloaded");
  };

  return (
    <div className="CustomerDetailsPage">
      <MenuBar isVisible={menuVisible} />
      <div className="Customer-Content">
        <Header pageName="Log Download" />

        <div className="p-4 text-white" style={{ maxWidth: "400px" }}>
          {/* Tenant */}
          {user.role === "DEV" && (
            <>
              <label>Tenant</label>
              <select
                className="InputsText"
                value={selectedTenantId}
                onChange={(e) => setSelectedTenantId(e.target.value)}
              >
                <option value="">Select Tenant</option>
                {tenantData.map((t) => (
                  <option key={t.tenant_id} value={t.tenant_id}>
                    {t.tenant_name?.toUpperCase()}
                  </option>
                ))}
              </select>
            </>
          )}

          {/* Branch */}
          <label className="mt-2">Branch</label>
          <select
            className="InputsText"
            value={selectedBranchId}
            onChange={(e) => setSelectedBranchId(e.target.value)}
            disabled={!selectedTenantId}
          >
            <option value="">Select Branch</option>
            {branchData.map((b) => (
              <option key={b.branch_id} value={b.branch_id}>
                {b.branch_name?.toUpperCase()}
              </option>
            ))}
          </select>

          {/* User */}
          <label className="mt-2">User</label>
          <select
            className="InputsText"
            value={selectedUserId}
            onChange={(e) => setSelectedUserId(e.target.value)}
            disabled={!selectedBranchId}
          >
            <option value="">Select User</option>
            {userList.map((u) => (
              <option key={u.user_id} value={u.user_id}>
                {u.first_name} {u.last_name}
              </option>
            ))}
          </select>

          {/* Log Type */}
          <label className="mt-2">Log Type</label>
          <select
            className="InputsText"
            value={logType}
            onChange={(e) => setLogType(e.target.value)}
            disabled={!selectedUserId}
          >
            <option value="">Select Log</option>
            <option value="server">Server Log</option>
            <option value="userActivity">User Activity Log</option>
          </select>

          <button
            className="Add-Customer-Btn mt-3"
            onClick={handleDownload}
            disabled={!logType}
          >
            Download Log
          </button>
        </div>
      </div>
    </div>
  );
}

export default LogDownload;

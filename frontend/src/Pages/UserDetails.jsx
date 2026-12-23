// src/Pages/UserDetails.jsx
import React, { useState, useEffect, useContext } from "react";
import { useNavigate } from "react-router-dom";
import MenuBar from "../Components/MenuBar";
import "../Styles/UserDetails.css"; // re-uses same styles
import Header from "../Components/Header";
import UserAvatar from "../svg/user-circle.svg";
import { Link } from "react-router-dom";
import Api from "../api/api";
import showModal from "../Components/PopupModels";
import showModalMSG from "../Components/PopupModelMSG";
import { Tooltip, Whisper } from "rsuite";
import "../Styles/loan-register.css";
import "../Styles/users.css";
import UserContext from "../Context/UserContext";

import { toast } from "../utils/toast";
function UserDetails() {
  const [menuVisible, setMenuVisible] = useState(true);
  const [userList, setUserList] = useState([]);
  const [branchData, setBranchData] = useState([]);
  const [tenantData, setTenantData] = useState([]);
  const { user } = useContext(UserContext);
  const [selectedUser, setSelectedUser] = useState({});
  const [photoSrc, setPhotoSrc] = useState("");
  const [selectedBranchId, setSelectedBranchId] = useState(
    user?.branch_id || ""
  );
  const [selectedTenantId, setSelectedTenantId] = useState(
    user?.tenant_id || ""
  );
  const navigate = useNavigate();

  // Menu stays visible on every screen width, like the Dashboard and Loans pages.
  // Only the Header menu button hides it (it used to auto-hide below 1300px).


  const getAllUsers = async (tenantIdOverride) => {
    try {
      const tenantId = tenantIdOverride || selectedTenantId || user?.tenant_id;

      if (!tenantId) {
        console.warn("No tenantId available");
        return;
      }

      // If branch selected → load based on branch
      if (selectedBranchId) {
        await getAllUsersByTenantAndBranch(selectedBranchId);
        return;
      }

      const res = await Api.get(`/user/getAllUsersByTenantId/${tenantId}`, {
        headers: {
          "x-client-id": sessionStorage.getItem("client_id"),
        },
      });

      setUserList(res.data.data || []);
    } catch (err) {
      console.error("getAllUsers error:", err);
      toast.error("Something went Wrong");
    }
  };

  const getAllUsersByTenantAndBranch = async (branchId) => {
    try {
      const res = await Api.get(
        `/user/getAllUsersByTenantIdAndBranchId/${user?.tenant_id}/${branchId}`,
        {
          headers: {
            "x-client-id": sessionStorage.getItem("client_id"),
          },
        },
        { withCredentials: true }
      );
      setUserList(res.data.data || []);
    } catch (err) {
      console.error("getAllUsersByTenantAndBranch error:", err);
      toast.error("Something went Wrong");
    }
  };

  const getAllBranch = async () => {
    try {
      const res = await Api.get(
        `/branch/${user?.tenant_id}`,
        {
          headers: {
            "x-client-id": sessionStorage.getItem("client_id"),
          },
        },
        { withCredentials: true }
      );
      setBranchData(res.data.data || []);
    } catch (err) {
      console.error("getAllBranch error:", err);
      toast.error("Something went Wrong");
    }
  };
  const getAllTenants = async () => {
    try {
      const res = await Api.get(
        `/tenant/getAllTenant`,
        {
          headers: {
            "x-client-id": sessionStorage.getItem("client_id"),
          },
        },
        { withCredentials: true }
      );
      setTenantData(res.data.data || []);
    } catch (err) {
      console.error("getAllBranch error:", err);
      toast.error("Something went Wrong");
    }
  };

  const getUser = (u) => {
    if (!u) return;

    setSelectedUser(u);

    if (u.user_photo) {
      setPhotoSrc(`${import.meta.env.VITE_PHOTO_URL}/${u.user_photo}`);
    } else {
      setPhotoSrc("");
    }
  };

  useEffect(() => {
    if (user?.role === "DEV") {
      getAllTenants();
      if (selectedTenantId) {
        getAllUsers(selectedTenantId);
        getAllBranch(selectedTenantId);
      }
    } else {
      getAllUsers();
      getAllBranch();
    }
  }, [selectedTenantId, selectedBranchId]);

  const handleClickOutside = () => {};

  const toggleMenu = () => setMenuVisible((prev) => !prev);

  return (
    <>
      {/* Same shell as the Loans page (GoldLoanDetails) so the background,
          font and spacing match. */}
      <div
        onClick={handleClickOutside}
        style={{ position: "relative", display: "flex", minHeight: "100vh" }}
        className="LoanDetailsPage"
      >
        <MenuBar isVisible={menuVisible} />
        <div className="Loan-Content reg-shell">
          <Header onMenuToggle={toggleMenu} pageName="User Management" />
          <UserList
            branchData={branchData}
            tenantData={tenantData}
            setBranchData={setBranchData}
            userList={userList}
            setUserList={setUserList}
            getAllUsers={getAllUsers}
            selectedUser={selectedUser}
            setSelectedUser={setSelectedUser}
            getUser={getUser}
            photoSrc={photoSrc}
            selectedBranchId={selectedBranchId}
            setSelectedBranchId={setSelectedBranchId}
            selectedTenantId={selectedTenantId}
            setSelectedTenantId={setSelectedTenantId}
          />
        </div>
      </div>
    </>
  );
}

export default UserDetails;

/* ---------------------- Child component: UserList ---------------------- */
function UserList({
  branchData,
  userList,
  getAllUsers,
  getUser,
  selectedUser,
  setSelectedUser,
  selectedBranchId,
  setSelectedBranchId,
  photoSrc,
  tenantData,
  selectedTenantId,
  setSelectedTenantId,
}) {
  const [searchQuery, setSearchQuery] = useState("");
  const [flag, setFlag] = useState(true);
  const { user, setUser } = useContext(UserContext);
  const role = user?.role;
  const navigate = useNavigate();

  const roleHierarchy = {
    DEV: ["ADMIN", "MANAGER", "OPERATOR"],
    ADMIN: ["MANAGER", "OPERATOR"],
    MANAGER: ["OPERATOR"],
    OPERATOR: [],
  };

  // Filter users based on role
  const allowedRoles = roleHierarchy[user.role] || [];

  let filteredList = userList.filter((u) => allowedRoles.includes(u.role));

  // Allowed roles based on logged-in user

  const formatDate = (dateInput) => {
    try {
      const date = new Date(dateInput);
      if (isNaN(date)) throw new Error("Invalid Date");
      const options = { day: "2-digit", month: "short", year: "numeric" };
      return new Intl.DateTimeFormat("en-GB", options)
        .format(date)
        .replace(/ /g, "-");
    } catch (error) {
      return "Invalid Date";
    }
  };

  const handleDelete = async (id) => {
    if (!id) return toast.error("Invalid user ID");
    const result = await showModal("Delete User");
    if (!result) return;
    try {
      setFlag(false);
      const res = await Api.delete(
        `/user/deleteUser/${id}`,
        {
          headers: {
            "x-client-id": sessionStorage.getItem("client_id"),
          },
        },
        { withCredentials: true }
      );
      if (res.status === 200) {
        toast.success("User Deleted Successfully");
        await getAllUsers();
        setSelectedUser({});
      } else {
        toast.error("Failed to delete user");
      }
    } catch (err) {
      console.error("delete user error:", err);
      toast.error(err.response?.data?.message || "Something went wrong");
    } finally {
      setFlag(true);
    }
  };

  const openForm = (u) => {
    // Add User
    if (!u) {
      navigate("/UserForm");
      return;
    }

    // Edit User
    navigate("/UserForm", {
      state: {
        user: u, // ✅ FIXED
        tenant_id: selectedTenantId,
        tenant_name: tenantData?.find((t) => t.tenant_id === selectedTenantId)
          ?.tenant_name,
      },
    });
  };

  const handleConfirm = async (id) => {
    await handleDelete(id);
  };

  /* =========================================================================
     USER MANAGEMENT
     =========================================================================

     WHAT THE OLD SCREEN MISSED

       It showed name, phone and email — an address book again. For a screen
       whose entire purpose is controlling WHO CAN DO WHAT, it never showed a
       single role. Two users looked identical whether one was an operator who
       can raise loans or an admin who can approve them and change the gold
       rate.

       It also gave Edit and Delete equal weight, stacked. Deleting a user is
       the rarest and most destructive action here, and it was as prominent as
       the one people actually use.

     WHAT THIS SHOWS

       Role first, as the thing the row is about, with a plain-language line
       saying what that role can do. Then status, branch, and when they last
       signed in — because a dormant account with approval rights is a real
       risk and nothing surfaced it.

     THE SHAPE

       Grouped by role, strongest first. A manager scanning this wants to know
       "who has admin?" before "who is on the list", and grouping answers that
       without reading a single name.
     ========================================================================= */

  const ROLES = {
    ADMIN: {
      label: "Administrators",
      can: "Full access — approve loans, set the gold rate, manage users",
      tone: "admin",
    },
    MANAGER: {
      label: "Managers",
      can: "Approve loans, view every branch report",
      tone: "manager",
    },
    OPERATOR: {
      label: "Operators",
      can: "Raise loans, take payments, add customers",
      tone: "operator",
    },
    DEV: {
      label: "Developers",
      can: "System configuration and logs",
      tone: "dev",
    },
  };

  const searched = filteredList.filter((u) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      `${u.first_name || ""} ${u.last_name || ""}`.toLowerCase().includes(q) ||
      String(u.username || "").toLowerCase().includes(q) ||
      String(u.phone_number || "").includes(q)
    );
  });

  const grouped = ["ADMIN", "MANAGER", "OPERATOR", "DEV"]
    .map((r) => ({ role: r, ...ROLES[r], users: searched.filter((u) => u.role === r) }))
    .filter((g) => g.users.length);

  const initials = (u) =>
    `${(u.first_name || u.username || "?")[0] || ""}${(u.last_name || "")[0] || ""}`
      .toUpperCase() || "?";

  /* ⚠️ UserList renders CONTENT ONLY.
     The parent UserDetails owns the page shell — MenuBar, Header and the
     scrolling column — and menuVisible is its state. An earlier version of
     this render duplicated that shell here and referenced menuVisible from the
     wrong scope: "ReferenceError: menuVisible is not defined". */
  const activeCount = searched.filter((u) => !u.status || u.status === "A").length;
  const managerCount = searched.filter((u) => u.role === "MANAGER").length;
  const neverCount = searched.filter((u) => !u.last_login).length;
  return (
    <div className="reg um">
      <div className="um-wrap">
            {/* ── Summary band (same cards as the Loans page) ────────── */}
            <section className="reg-summary">
              <div>
                <span>Users shown</span>
                <strong>{searched.length}</strong>
              </div>
              <div>
                <span>Active</span>
                <strong>{activeCount}</strong>
              </div>
              <div>
                <span>Managers</span>
                <strong>{managerCount}</strong>
              </div>
              <div>
                <span>Never signed in</span>
                <strong className={neverCount ? "is-late" : ""}>{neverCount}</strong>
              </div>
            </section>

            {/* Title lives in the top Header ("User Management"), like the Loans page. */}

            <div className="um-bar">
              <div className="um-search">
                <svg viewBox="0 0 20 20" aria-hidden="true">
                  <circle cx="9" cy="9" r="6" /><line x1="13.5" y1="13.5" x2="18" y2="18" />
                </svg>
                <input
                  type="search" value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Name, username or phone"
                  aria-label="Search users"
                />
              </div>

              <label className="um-branch">
                <span>Branch</span>
                <select
                  value={selectedBranchId || ""}
                  onChange={(e) => setSelectedBranchId(Number(e.target.value))}
                >
                  {branchData?.map((b) => (
                    <option key={b.branch_id} value={b.branch_id}>
                      {b.branch_name}
                    </option>
                  ))}
                </select>
              </label>

              <span className="um-count">
                {searched.length} user{searched.length === 1 ? "" : "s"}
              </span>
              <button className="um-add" onClick={() => openForm(null)}>
                <span aria-hidden="true">+</span> Add user
              </button>
            </div>

            {grouped.length === 0 ? (
              <div className="um-empty">
                <h2>{searchQuery ? "Nothing matches" : "No users yet"}</h2>
                <p>
                  {searchQuery
                    ? `Nothing found for “${searchQuery}”.`
                    : "Add the first user for this branch."}
                </p>
                {!searchQuery && (
                  <button className="um-add" onClick={() => openForm(null)}>
                    <span aria-hidden="true">+</span> Add user
                  </button>
                )}
              </div>
            ) : (
              grouped.map((g) => (
                <section className={`um-group is-${g.tone}`} key={g.role}>
                  <header>
                    <h2>{g.label}</h2>
                    <span className="um-pill">{g.users.length}</span>
                    <em>{g.can}</em>
                  </header>

                  <ul className="um-list">
                    {g.users.map((u) => {
                      const inactive = u.status && u.status !== "A";
                      const self = u.user_id === user?.user_id;
                      return (
                        <li key={u.user_id} className={inactive ? "is-off" : ""}>
                          <span className="um-av" aria-hidden="true">
                            {u.user_photo ? (
                              <img
                                src={`${import.meta.env.VITE_PHOTO_URL}/${u.user_photo}`}
                                alt=""
                              />
                            ) : (
                              initials(u)
                            )}
                          </span>

                          <span className="um-who">
                            <strong>
                              {[u.first_name, u.last_name].filter(Boolean).join(" ") ||
                                u.username}
                              {self && <em className="um-you">you</em>}
                            </strong>
                            <em>@{u.username}</em>
                          </span>

                          <span className="um-meta">
                            <b>{u.phone_number || "—"}</b>
                            <em>{u.email || "no email"}</em>
                          </span>

                          <span className="um-meta">
                            <b>{inactive ? "Disabled" : "Active"}</b>
                            <em>
                              {u.last_login
                                ? `last in ${formatDate(u.last_login)}`
                                : "never signed in"}
                            </em>
                          </span>

                          <span className="um-acts">
                            <button className="um-btn" onClick={() => openForm(u)}>
                              Edit
                            </button>
                            {/* Deleting a user is the rarest and most
                                destructive action on this screen, and you
                                must not be able to delete yourself. */}
                            <button
                              className="um-btn is-danger"
                              disabled={self}
                              title={self ? "You cannot delete your own account" : "Delete"}
                              onClick={() => handleDelete(u.user_id)}
                            >
                              Delete
                            </button>
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ))
      )}
      </div>
    </div>
  );
}

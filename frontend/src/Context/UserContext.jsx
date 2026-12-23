import React, { createContext, useEffect, useState, useRef, useCallback } from "react";
import { toast } from "../utils/toast";
import API from "../api/api";

const UserContext = createContext();

export const UserProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const hasInitialized = useRef(false);

  // ======================================
  // Assign user data after login (single source of truth)
  // ======================================
 const assignUserData = (data) => {
  if (!data) return;

  const savedBranch = localStorage.getItem("selectedBranch");
  const parsedBranch = savedBranch ? JSON.parse(savedBranch) : null;

  // ✅ Helper: Get branch value with clear fallback chain
  const getBranchValue = (key) => {
    if (parsedBranch?.[key]) return parsedBranch[key];
    if (["OPERATOR", "APPRAISER"].includes(data.role) && data.branches?.[0]?.[key]) {
      return data.branches[0][key];
    }
    return data[`default_${key}`] || data[key] || null;
  };

  // ✅ Keep ALL original fields + add missing ones safely
  const userData = {
    // Session
    session_id: data.session_id || null,

    // Tenant
    tenant_code: data.tenant_code,
    tenant_name: data.tenant_name,
    tenant_domain: data.tenant_domain,

    // Theme (safe nested access)
    tenant_app_logo: data.tenant_app_logo || null,
    tenant_app_name: data.tenant_app_name || null,
    tenant_app_themes: data.tenant_app_themes?.colors?.primary || 
                       data.tenant_app_themes || "blue",
    tenant_app_font: data.tenant_app_font?.font?.family || 
                     data.tenant_app_font || "Poppins",

    // User
    username: data.username,
    keycloak_user_id: data.keycloak_user_id,
    displayName: data.displayName,
    preferred_username: data.preferred_username,
    profile_picture: data.profile_picture,
    tenant_id: data.tenant_id,
    user_id: data.user_id,
    user_table_id: data.user_table_id,
    role: data.role || null,
    payment_type: data.payment_type || "standard",

    // Branch (with fallback logic)
    branch_id: getBranchValue("branch_id"),
    branch_name: getBranchValue("branch_name"),
    branch_code: getBranchValue("branch_code"),

    // Head branch
    head_branch_id: data.head_branch_id,

    // ✅ Keep ALL branches array for dropdowns/selections
    branches: Array.isArray(data.branches) ? data.branches : [],

    // ✅ Keep any extra fields frontend might use
    ...data.extra_fields, // Optional: spread any additional data
  };

  // Session id is NOT persisted here (#11). It lives only in the httpOnly
  // cookie the backend set on login, which the browser sends automatically.
  // Clean up any legacy value from an older build.
  try {
    localStorage.removeItem("session_id");
  } catch {
    /* private mode */
  }

  // Persist branch selection
  if (!savedBranch && userData.branch_id) {
    localStorage.setItem(
      "selectedBranch",
      JSON.stringify({
        branch_id: userData.branch_id,
        branch_name: userData.branch_name,
        branch_code: userData.branch_code,
      })
    );
  }

  // Persist user ID
  if (userData.user_id) {
    localStorage.setItem("uid", JSON.stringify(userData.user_id));
  }

  // ✅ Set user in context
  setUser(userData);
};

  // ======================================
  // Restore session on app start (safe async)
  // ======================================
  useEffect(() => {
    if (hasInitialized.current) return;
    hasInitialized.current = true;

    const restoreSession = async () => {
      try {
        // Session restore relies on the httpOnly session cookie (#11). We no
        // longer read a session_id from localStorage or send a session-id
        // header — we just ask /me, and the browser attaches the cookie. If
        // there is no valid session cookie the backend returns 401 and we fall
        // through to the catch.
        const res = await API.get("/ssoAuth/me", { withCredentials: true });

        if (res?.data?.user_id || res?.data?.role === "DEV") {
          assignUserData(res.data);
        } else {
          throw new Error("Invalid session data");
        }
      } catch (err) {
        console.warn("Session restore failed:", err.message);
        try {
          localStorage.removeItem("session_id"); // legacy cleanup
        } catch {
          /* ignore */
        }
        setUser(null);
      } finally {
        setLoading(false);
      }
    };

    restoreSession();
  }, [assignUserData]);

  // ======================================
  // Update Branch (working branch)
  // ======================================
  const updateUserBranch = useCallback((branch_id, branch_name, branch_code) => {
    if (!user) return;
    const updated = { ...user, branch_id, branch_name, branch_code };
    setUser(updated);
    localStorage.setItem("selectedBranch", JSON.stringify({ branch_id, branch_name, branch_code }));
  }, [user]);

  // ======================================
  // Update Head Branch
  // ======================================
  const updateHeadBranch = useCallback((head_branch_id) => {
    setUser(prev => prev ? { ...prev, head_branch_id } : prev);
    if (head_branch_id) localStorage.setItem("head_branch_id", head_branch_id);
  }, []);

  // ======================================
  // Update Both Branch & Head Branch (atomic)
  // ======================================
  const updateBranchConfiguration = useCallback(({ branch_id, branch_name, branch_code, head_branch_id }) => {
    if (!user) return;
    const updated = {
      ...user,
      branch_id,
      branch_name,
      branch_code,
      head_branch_id: head_branch_id ?? user.head_branch_id,
    };
    setUser(updated);
    if (branch_id) {
      localStorage.setItem("selectedBranch", JSON.stringify({ branch_id, branch_name, branch_code }));
    }
    if (head_branch_id) {
      localStorage.setItem("head_branch_id", head_branch_id);
    }
  }, [user]);

  // ======================================
  // Theme update with proper error handling
  // ======================================
  const updateUserTheme = useCallback(async (updatedThemeData) => {
    if (!user) return;
    try {
      const payload = {
        ...updatedThemeData,
        updated_by: user.username || user.preferred_username,
      };

      const res = await API.put(`/tenant/updatetenant/${user.tenant_id}`, payload);
      
      if (res.status === 200) {
        setUser(prev => prev ? ({
          ...prev,
          tenant_app_name: payload.tenant_app_name,
          tenant_app_logo: payload.tenant_app_logo,
          tenant_app_themes: payload.tenant_app_themes,
          tenant_app_font: payload.tenant_app_font,
        }) : prev);
        toast.success("Theme updated successfully!");
      }
    } catch (err) {
      console.error("Theme update failed:", err);
      toast.error("Failed to update theme. Please try again.");
    }
  }, [user]);

  // ======================================
  // Apply CSS variables (with cleanup)
  // ======================================
  useEffect(() => {
    if (!user) return;

    const colorMap = {
      blue: "#2563eb", green: "#16a34a", yellow: "#ca8a04",
      red: "#EF4444", pink: "#db2777", purple: "#9333ea",
    };
    const fontMap = {
      nunito: "Nunito", roboto: "Roboto", inter: "Inter",
      poppins: "Poppins", lato: "Lato",
    };

    document.documentElement.style.setProperty("--primary", colorMap[user.tenant_app_themes] || "#2563eb");
    document.documentElement.style.setProperty("--font-family", fontMap[user.tenant_app_font] || "Nunito");

    // Cleanup on unmount
    return () => {
      document.documentElement.style.removeProperty("--primary");
      document.documentElement.style.removeProperty("--font-family");
    };
  }, [user]);

  // ======================================
  // Logout - FIXED: Wait for API, then clear
  // ======================================
  const logoutUser = useCallback(async (navigate) => {
    try {
      // 1. Call backend logout FIRST
      await API.post("/ssoAuth/logout", {}, { withCredentials: true });
      
      // 2. ONLY THEN clear frontend state
      setUser(null);
      localStorage.clear();
      sessionStorage.clear();
      
      // 3. Redirect after cleanup
      navigate("/", { replace: true });
      
    } catch (err) {
      console.error("Logout API failed, forcing local cleanup:", err);
      // Still clear locally even if API fails
      setUser(null);
      localStorage.clear();
      sessionStorage.clear();
      navigate("/", { replace: true });
    }
  }, []);

  return (
    <UserContext.Provider
      value={{
        user,
        setUser: assignUserData, // Expose the correct setter
        // Raw state setter for partial/in-place updates (e.g. saving schemes
        // or theme from Master Setup). assignUserData() reshapes the whole
        // object for login responses and would drop fields on a partial
        // update, so callers that already spread `...user` need this instead.
        // Supports both setUserRaw(obj) and setUserRaw(prev => next).
        setUserRaw: setUser,
        updateUserTheme,
        logoutUser,
        loading,
        updateUserBranch,
        updateHeadBranch,
        updateBranchConfiguration,
      }}
    >
      {children}
    </UserContext.Provider>
  );
};

export default UserContext;
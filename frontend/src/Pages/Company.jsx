// src/Pages/Company.jsx
import React, { useState, useEffect, useContext } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import MenuBar from "../Components/MenuBar";
import Header from "../Components/Header";
import UserContext from "../Context/UserContext";
import "../Styles/CustomerDetails.css";
import showModal from "../Components/PopupModels";

import { toast } from "../utils/toast";
const Company = () => {
  const navigate = useNavigate();
  const { user } = useContext(UserContext);

  const [menuVisible, setMenuVisible] = useState(window.innerWidth > 1300);
  const [companies, setCompanies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // show up to 9 cards by default (3x3). Toggle to show all.
  const [showAll, setShowAll] = useState(false);
  const MAX_CARDS = 9;

  /** ------------------------------
   *  WINDOW RESIZE HANDLER
   * ------------------------------*/
  useEffect(() => {
    const handleResize = () => setMenuVisible(window.innerWidth > 1300);
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  const handleClickOutside = () => {
    if (menuVisible && window.innerWidth <= 1300) {
      setMenuVisible(false);
    }
  };

  const toggleMenu = () => setMenuVisible((prev) => !prev);

  const handleAddCompany = () => {
    navigate("/AddCompany");
  };

  // outside useEffect
  const fetchCompanies = async () => {
    try {
      setLoading(true);

      const url = user?.role!=='DEV'
        ? `${import.meta.env.VITE_BACKEND_URL}/tenant/getTenant/${
            user.tenant_id
          }`
        : `${import.meta.env.VITE_BACKEND_URL}/tenant/getAllTenant`;

      const response = await axios.get(url, { withCredentials: true });

      let list = response.data?.data;
      if (!Array.isArray(list)) list = list ? [list] : [];

      list = list.map((item) => ({
        ...item,
        tenant_app_themes: Array.isArray(item.tenant_app_themes)
          ? item.tenant_app_themes
          : item.tenant_app_themes
          ? [item.tenant_app_themes]
          : [],
      }));

      setCompanies(list);
    } catch (err) {
      console.error("Failed to fetch companies:", err);
      setError("Failed to load companies.");
    } finally {
      setLoading(false);
    }
  };

  // useEffect to load on page open
  useEffect(() => {
    fetchCompanies();
  }, [user?.tenant_id]);

  /** ------------------------------
   *  THEME COLOR FIXED HANDLER
   * ------------------------------*/
  const getThemeColor = (themes, key = "primary") => {
    if (!themes) return "#059669";

    if (Array.isArray(themes)) {
      return themes[0]?.[key] || "#059669";
    }

    if (typeof themes === "object") {
      return themes[key] || "#059669";
    }

    return "#059669";
  };

  /** ------------------------------
   *  LOGO URL HANDLER
   * ------------------------------*/
  const getLogoUrl = (logo) => {
    if (!logo) return null;
    return logo.startsWith("http")
      ? logo
      : `${import.meta.env.VITE_PHOTO_URL}/${logo}`;
  };

  // slice companies for 3x3 view
  const visibleCompanies = showAll ? companies : companies.slice(0, MAX_CARDS);

  const handleDelete = async (tenantId) => {
    const result = await showModal("Delete Tenant");

    try {
      if (result) {
        await axios.delete(
          `${import.meta.env.VITE_BACKEND_URL}/tenant/deleteTenant/${tenantId}`,
          { withCredentials: true }
        );

        toast.success?.("Company deleted successfully");

        // reload list
        fetchCompanies();
      }
    } catch (err) {
      console.error("Delete error:", err);
      toast.error?.("❌ Could not delete company");
    }
  };

  /** ------------------------------
   *  RENDER UI
   * ------------------------------*/
  return (
    <div
      onClick={handleClickOutside}
      className="CustomerDetailsPage relative flex"
    >
      <MenuBar isVisible={menuVisible} />

      <div
        className="Customer-Content flex flex-col"
        style={{ height: "100vh" }}
      >
        {/* HEADER */}
        <div className="flex items-center justify-between px-6 py-4">
          <Header onMenuToggle={toggleMenu} pageName="Company Details" />
        </div>

        <hr className="my-2 border-gray-300" />

        {/* CONTENT */}
        <div className="flex-1 overflow-y-auto p-6">
          {/* Loading */}
          {loading ? (
            <div className="flex justify-center items-center h-full">
              <div className="text-gray-500">Loading companies...</div>
            </div>
          ) : error ? (
            <div className="bg-red-50 text-red-700 p-4 rounded-lg text-center max-w-2xl mx-auto">
              {error}
            </div>
          ) : companies.length === 0 ? (
            <div className="bg-white rounded-2xl shadow-md p-12 text-center border border-gray-200 max-w-2xl mx-auto">
              <h3 className="text-xl font-medium text-gray-700 mb-2">
                No companies found
              </h3>
              <p className="text-gray-500 mb-6">
                Create your first company to get started.
              </p>
              <button
                onClick={handleAddCompany}
                className="px-6 py-2.5 bg-gold-600 text-white rounded-lg hover:bg-gold-700 font-medium"
              >
                + Create Company
              </button>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-xl font-semibold text-gray-800">
                  Active Companies
                </h2>
                <button
                  onClick={handleAddCompany}
                  className="px-5 py-2.5 bg-gold-600 text-white rounded-lg hover:bg-gold-700 font-medium shadow-hallmark flex items-center gap-2"
                >
                  <span>+</span> New Company
                </button>
                {companies.length > MAX_CARDS && (
                  <button
                    onClick={() => setShowAll((s) => !s)}
                    className="text-sm px-3 py-1.5 rounded bg-gray-100 hover:bg-gray-200"
                  >
                    {showAll ? "Show less" : `Show all (${companies.length})`}
                  </button>
                )}
              </div>

              {/* Responsive 3x3 grid using Tailwind */}
              {/* 1 col on xs, 2 cols on sm, 3 cols on md and up */}
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-6">
                {visibleCompanies.map((company) => {
                  const themePrimary = getThemeColor(company.tenant_app_themes);
                  const logoUrl = getLogoUrl(company.tenant_app_logo);
                  const tenantId = company.tenant_id || company._id;

                  return (
                    <div
                      key={tenantId}
                      className="bg-white rounded-2xl shadow-hallmark border border-gray-200 overflow-hidden hover:shadow-md transition flex flex-col"
                    >
                      {/* color stripe */}
                      <div
                        className="h-2 w-full"
                        style={{ backgroundColor: themePrimary }}
                      />

                      {/* card body */}
                      <div className="p-4 flex-1 flex flex-col">
                        {/* logo row */}
                        <div className="flex items-start gap-4 mb-4">
                          {/* square logo holder using aspect-square */}
                          <div
                            className="flex-shrink-0 w-16 h-16 rounded-lg bg-gray-100 flex items-center justify-center overflow-hidden aspect-square"
                            style={{
                              backgroundColor: logoUrl
                                ? "transparent"
                                : themePrimary,
                            }}
                          >
                            {logoUrl ? (
                              <img
                                src={logoUrl}
                                alt={company.tenant_app_name}
                                className="w-10 h-10 object-contain"
                              />
                            ) : (
                              <span className="text-white font-bold text-lg">
                                {company.tenant_name?.charAt(0)?.toUpperCase() ||
                                  "?"}
                              </span>
                            )}
                          </div>

                          <div className="flex-1 min-w-0">
                            <h3 className="font-semibold text-gray-800 truncate">
                              {company.tenant_app_name || company.tenant_name}
                            </h3>
                            <p className="text-sm text-gray-500 truncate">
                              {company.tenant_domain}
                            </p>
                          </div>
                        </div>

                        {/* info */}
                        <div className="space-y-2 text-sm flex-1">
                          <div className="flex justify-between">
                            <span className="text-gray-500">Tenant:</span>
                            <span className="font-medium">
                              {company.tenant_name}
                            </span>
                          </div>

                          <div className="flex justify-between">
                            <span className="text-gray-500">App Font:</span>
                            <span>{company.tenant_app_font || "Poppins"}</span>
                          </div>

                          <div className="flex justify-between items-center">
                            <span className="text-gray-500">OTP:</span>
                            {company.otp && company.otp > 0 ? (
                              <span className="px-2 py-0.5 bg-green-100 text-green-700 rounded text-xs">
                                ✅ {company.otp_type?.toUpperCase()}
                              </span>
                            ) : (
                              <span className="text-gray-400 text-xs">
                                ❌ Disabled
                              </span>
                            )}
                          </div>

                          <div className="flex justify-between">
                            <span className="text-gray-500">Created By:</span>
                            <span className="font-medium">
                              {company.created_by || "-"}
                            </span>
                          </div>
                        </div>

                        {/* actions */}
                        <div className="mt-4 pt-3 border-t border-gray-100 flex gap-2">
                          <button
                            onClick={() =>
                              tenantId && navigate(`/AddCompany/${tenantId}`)
                            }
                            className="flex-1 px-3 py-1.5 text-sm bg-gray-100 hover:bg-gray-200 rounded"
                          >
                            Edit
                          </button>

                          <button
                            onClick={() => handleDelete(tenantId)}
                            className="flex-1 px-3 py-1.5 text-sm bg-red-100 text-red-700 hover:bg-red-200 rounded"
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default Company;

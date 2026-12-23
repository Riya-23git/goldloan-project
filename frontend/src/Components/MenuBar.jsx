




import React, { useContext, useState, useEffect } from "react";
import Logo from "../Images/goldlogo.png";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";

import {
  faDashboard,
  faBuilding,
  faCodeBranch,
  faPaintBrush,
  faReceipt,
  faMoneyBill,
  faUsers,
  faDiamond,
  faCheckCircle,
  faUserGear,
  faBookOpen,
  faRotate,
  faBars,
  faChevronRight,
  faLandmark,
} from "@fortawesome/free-solid-svg-icons";

import UserContext from "../Context/UserContext";
import API from "../api/api";

import "../Styles/MenuBar.css";

function MenuBar(props) {
  const { user } = useContext(UserContext);
  const location = useLocation();
  const navigate = useNavigate();

  // Full menu is open initially
const [collapsed, setCollapsed] = useState(() => {
  return sessionStorage.getItem("sidebarCollapsed") === "true";
});

useEffect(() => {
  sessionStorage.setItem("sidebarCollapsed", String(collapsed));
}, [collapsed]);

const [openMenu, setOpenMenu] = useState(null);


  const role = String(user?.role || "").toUpperCase();
  const logo = user?.tenant_app_logo;
  const tenantname = user?.tenant_name;

  const RoleAccess = {
    DEV: ["Company Details", "User Details", "Logs"],

    OPERATOR: [
      "Customer Details",
      "Gold Loan",
      "Receipt",
      "Renewal",
      "Reports",
      "Accounts",
      "Bank Pledge",
    ],

    MANAGER: [
      "Dashboard",
      "User Details",
      "Customer Details",
      "Gold Loan",
      "Loan Approval",
      "Receipt",
      "Renewal",
      "Reports",
      "Accounts",
      "Bank Pledge",
    ],

    ADMIN: [
      "Dashboard",
      "Branch Details",
      "Master Setup",
      "User Details",
      "Customer Details",
      "Gold Loan",
      "Loan Approval",
      "Receipt",
      "Renewal",
      "Reports",
      "Accounts",
      "Bank Pledge",
    ],
  };

  const MenuLists = [
    {
      section: "Today",
      name: "Dashboard",
      icon: faDashboard,
      path: "/DashBoard",
    },
    {
      section: "Setup",
      name: "Company Details",
      icon: faBuilding,
      path: "/Company",
    },
    {
      section: "Setup",
      name: "Branch Details",
      icon: faCodeBranch,
      path: "/BranchDetails",
    },
    {
      section: "Setup",
      name: "Master Setup",
      icon: faPaintBrush,
      path: "/ThemeSelector",
    },
    {
      section: "Insight",
      name: "Reports",
      icon: faReceipt,
      submenu: [
        { name: "Upcoming EMIs", path: "/Reports/upcoming-emi" },
        { name: "Overdue EMIs", path: "/Reports/overdue-emi" },
        { name: "Upcoming Closure", path: "/Reports/upcoming-closure" },
        { name: "Loan Status", path: "/Reports/loan-status" },
        { name: "Income", path: "/Reports/income" },
        { name: "Expense", path: "/Reports/expense" },
      ],
    },
    {
      section: "Insight",
      name: "Bank Pledge",
      icon: faLandmark,
      submenu: [
        { name: "Overview", path: "/BankPledge/overview" },
        { name: "Gold Tracking", path: "/BankPledge/tracking" },
        { name: "Pockets", path: "/BankPledge/pockets" },
        { name: "Bank Pledges", path: "/BankPledge/pledges" },
        { name: "Redemption", path: "/BankPledge/redemption" },
        { name: "Movements", path: "/BankPledge/movements" },
        { name: "Reports", path: "/BankPledge/reports" },
        { name: "Banks", path: "/BankPledge/banks" },
      ],
    },
    {
      section: "Insight",
      name: "Accounts",
      icon: faMoneyBill,
      path: "/Accounts",
    },
    {
      section: "Today",
      name: "Customer Details",
      icon: faUsers,
      path: "/CustomerDetails",
    },
    {
      section: "Today",
      name: "Gold Loan",
      icon: faDiamond,
      path: "/GoldLoanDetails",
    },
    {
      section: "Today",
      name: "Loan Approval",
      icon: faCheckCircle,
      path: "/LoanApproval",
    },
    {
      section: "Today",
      name: "Receipt",
      icon: faMoneyBill,
      path: "/LoanPayment",
    },
    {
      section: "Today",
      name: "Renewal",
      icon: faRotate,
      path: "/LoanRenewal",
    },
    {
      section: "Setup",
      name: "User Details",
      icon: faUserGear,
      path: "/UserDetails",
    },
    {
      section: "Setup",
      name: "Logs",
      icon: faBookOpen,
      path: "/logs",
    },
  ];

  const allowedPages = RoleAccess[role] || [];

  const allowedMenu = MenuLists.filter((item) =>
    allowedPages.includes(item.name)
  );

  const sectionOrder = ["Today", "Insight", "Setup"];

  const groupedMenu = sectionOrder
    .map((section) => ({
      section,
      items: allowedMenu.filter((item) => item.section === section),
    }))
    .filter((group) => group.items.length > 0);

const toggleSidebar = () => {
  setCollapsed((prev) => !prev);
  setOpenMenu(null);
};

const handleNavigation = () => {
  setOpenMenu(null);
};

  const handleSubmenuClick = (name) => {
    // When collapsed, expand the sidebar so the submenu is accessible.
    if (collapsed) {
      setCollapsed(false);
      setOpenMenu(name);
      return;
    }

    setOpenMenu((previous) => (previous === name ? null : name));
  };

  const handleLogout = async () => {
    try {
      await API.post(
        "/ssoAuth/logout",
        {},
        {
          withCredentials: true,
          headers: { "x-realm": user?.tenant_name },
        }
      );

      localStorage.clear();
      sessionStorage.clear();
      navigate("/");
    } catch (error) {
      console.error("Logout failed", error);
    }
  };

  return (
    <aside
      className={`gl-menu ${collapsed ? "is-collapsed" : ""} ${
        props.isVisible === false ? "is-hidden" : ""
      }`}
    >
      {/* Logo and sidebar toggle */}
      <div className="gl-head">
         <h1 className="gl-title">
          {user?.tenant_app_name || tenantname || "Instant Loan"}
        </h1>
        <div className="gl-topbar">
          <button
            type="button"
            className="gl-toggle btn"
            onClick={toggleSidebar}
            title={collapsed ? "Expand menu" : "Collapse menu"}
            aria-label={collapsed ? "Expand menu" : "Collapse menu"}
            aria-expanded={!collapsed}
          >
            <FontAwesomeIcon icon={faBars} />
          </button>
        </div>

       
      </div>

      {/* Navigation */}
      <nav className="gl-nav custom-scrollbar">
        {groupedMenu.map((group) => (
          <div key={group.section} className="gl-group">
            <span className="gl-section">{group.section}</span>

            {group.items.map((item) => {
              const isActive = item.path
                ? location.pathname === item.path
                : item.submenu?.some(
                    (sub) =>
                      location.pathname === sub.path ||
                      location.pathname.startsWith(`${sub.path}/`)
                  );

              const isSubmenuActive = item.submenu?.some(
                (sub) =>
                  location.pathname === sub.path ||
                  location.pathname.startsWith(`${sub.path}/`)
              );

              const isOpen =
                openMenu === item.name || Boolean(isSubmenuActive);

              const linkClass = `gl-link ${
                isActive || isOpen ? "active" : ""
              }`;

              return (
                <div key={item.name} className="gl-item">
                  {item.submenu ? (
                    <button
                      type="button"
                      className={linkClass}
                      onClick={() => handleSubmenuClick(item.name)}
                      title={collapsed ? item.name : undefined}
                      aria-expanded={isOpen}
                    >
                      <span className="gl-ico">
                        <FontAwesomeIcon icon={item.icon} />
                      </span>

                      <span className="gl-label">{item.name}</span>

                      <span
                        className={`gl-caret ${
                          isOpen ? "is-open" : ""
                        }`}
                      >
                        <FontAwesomeIcon icon={faChevronRight} />
                      </span>
                    </button>
                  ) : (
     <Link
  to={item.path}
  className={linkClass}
  title={collapsed ? item.name : undefined}
  onClick={handleNavigation}
>
  <span className="gl-ico">
    <FontAwesomeIcon icon={item.icon} />
  </span>

  <span className="gl-label">{item.name}</span>
</Link>
                  )}

                  {/* Reports submenu */}
                  {item.submenu && (
                    <div
                      className={`gl-sub ${
                        isOpen && !collapsed ? "is-open" : ""
                      }`}
                    >
                      {item.submenu.map((sub) => {
                        const subActive = location.pathname === sub.path;

                        return (
                          <Link
                            key={sub.path}
                            to={sub.path}
                            className={`gl-sub-link ${
                              subActive ? "active" : ""
                            }`}
                          >
                            <span className="gl-sub-dot" />
                            <span>{sub.name}</span>
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </nav>
    </aside>
  );
}

export default MenuBar;

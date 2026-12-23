import React, { useContext, useState } from "react";
import Logo from "../Images/goldlogo.png";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faCheckCircle,
  faDashboard,
  faDiamond,
  faMoneyBill,
  faPaintBrush,
  faReceipt,
  faUserCircle,
  faSignOutAlt,
  faPencil,
  // Added so each destination is distinguishable. Five entries previously
  // shared faUserCircle — Company, Branch, Customer and User all looked
  // identical, which makes the icon column decoration rather than navigation.
  faBuilding,
  faCodeBranch,
  faUsers,
  faUserGear,
  faChartLine,
  faBookOpen,
  faRotate,
} from "@fortawesome/free-solid-svg-icons";
import UserContext from "../Context/UserContext";
import API from "../api/api";

function MenuBar(props) {
  const { user } = useContext(UserContext);
  const location = useLocation();
  const navigate = useNavigate();

  const role = user?.role;
  const logo = user?.tenant_app_logo;
  const tenantname = user?.tenant_name;
  const [openMenu, setOpenMenu] = useState(null);

 const RoleAccess = {
  DEV: ["Company Details", "User Details", "Logs"],

  OPERATOR: [
    "Customer Details",
    "Gold Loan",
    "Receipt",
    "Renewal",
    "Reports",
    "Accounts",
  ],

  MANAGER: [
    "Dashboard",
    // "Company Details",
    "User Details",
    "Customer Details",
    "Gold Loan",
    "Loan Approval",
    "Receipt",
    "Renewal",
    "Reports",
    "Accounts",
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
  ],
};


const MenuLists = [
  { section: "Today", name: "Dashboard", icon: faDashboard, path: `/DashBoard` },
  { section: "Setup", name: "Company Details", icon: faBuilding, path: `/Company` },
  { section: "Setup", name: "Branch Details", icon: faCodeBranch, path: `/BranchDetails` },
  { section: "Setup", name: "Master Setup", icon: faPaintBrush, path: `/ThemeSelector` },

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

  // ✅ NEW MENU
  {
    section: "Insight",
    name: "Accounts",
    icon: faMoneyBill,
    path: "/Accounts",
  },

  { section: "Today", name: "Customer Details", icon: faUsers, path: `/CustomerDetails` },
  { section: "Today", name: "Gold Loan", icon: faDiamond, path: `/GoldLoanDetails` },
  { section: "Today", name: "Loan Approval", icon: faCheckCircle, path: `/LoanApproval` },
  { section: "Today", name: "Receipt", icon: faMoneyBill, path: `/LoanPayment` },
  { section: "Today", name: "Renewal", icon: faRotate, path: `/LoanRenewal` },
  { section: "Setup", name: "User Details", icon: faUserGear, path: `/UserDetails` },
  { section: "Setup", name: "Logs", icon: faBookOpen, path: `/logs` },
];

  const filterMenuByRole = () => {
    // 🔧 FIX #43 — this used `RoleAccess[role] || RoleAccess["ADMIN"]`, so an
    // unrecognised or undefined role was shown the ADMIN menu (fail OPEN). An
    // unknown role now gets NO menu items (fail closed).
    const allowedPages = RoleAccess[String(role || "").toUpperCase()] || [];
    return MenuLists.filter((item) => allowedPages.includes(item.name));
  };

  /**
   * Group the allowed items by section, preserving declaration order.
   *
   * A flat list of thirteen destinations gives no sense of which are used
   * hourly and which are visited twice a year. "Today" is the counter work,
   * "Insight" is reporting, "Setup" is configuration — so a clerk's eye lands
   * in the right third before reading a single label.
   *
   * The ROLE GATE ABOVE IS UNCHANGED. Grouping is presentational only; an
   * empty section simply does not render.
   */
  const groupedMenu = () => {
    const order = ["Today", "Insight", "Setup"];
    const allowed = filterMenuByRole();
    return order
      .map((s) => ({ section: s, items: allowed.filter((i) => i.section === s) }))
      .filter((g) => g.items.length);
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
      className={`${
        props.isVisible ? "flex" : "hidden"
      } w-[18%] h-screen sticky top-0 bg-[var(--background-color)] flex-col shadow-2xl border-r border-white/5
      max-[1300px]:fixed max-[1300px]:left-0 max-[1300px]:z-[99] max-[1300px]:w-[280px]`}
    >
      {/* Header: Fixed Height */}
      <div className="p-6 flex flex-col items-center justify-center shrink-0">
        <div className="relative">
          <img
            src={logo ? `${import.meta.env.VITE_PHOTO_URL}/${logo}` : Logo}
            alt="Logo"
            className="w-14 h-14 rounded-2xl object-cover shadow-xl border border-white/20"
          />
          <div className="absolute -bottom-1 -right-1 w-4 h-4 bg-green-500 border-2 border-[var(--background-color)] rounded-full"></div>
        </div>
        <h1 className="mt-4 text-lg font-bold text-white text-center leading-tight tracking-tight uppercase">
          {user?.tenant_app_name || tenantname || "Instant Loan"}
        </h1>
      </div>

      {/* Scrollable Menu Area */}
      <nav className="flex-1 overflow-y-auto px-4 py-3 custom-scrollbar">
        <p className="text-[10px] font-bold text-white/40 uppercase tracking-[2px] mb-4 ml-2">
          Main Menu
        </p>
        <div className="space-y-1">
          {groupedMenu().map((group) => (
            <div key={group.section} className="mb-sect">
              <span className="mb-sect-t">{group.section}</span>
              {group.items.map((item, index) => {
            const isActive = item.path && location.pathname === item.path;

            const isSubmenuActive =
              item.submenu &&
              item.submenu.some((sub) =>
                location.pathname.startsWith(sub.path)
              );

            const isOpen = openMenu === item.name || isSubmenuActive;

            return (
              <div key={index}>
                {/* Main Menu Item */}
                {item.submenu ? (
                  <div
                    onClick={() => setOpenMenu(isOpen ? null : item.name)}
                    className={`flex items-center hover:no-underline px-4 py-2 rounded-xl transition-all duration-200 group cursor-pointer
            ${
              isOpen || isSubmenuActive
                ? "bg-white/10 text-white shadow-lg border border-white/10"
                : "text-white/60 hover:bg-white/5 hover:text-white"
            }`}
                  >
                    <FontAwesomeIcon icon={item.icon} className="w-5 h-5" />

                    <span className="ml-4 text-white text-sm font-medium flex-1">
                      {item.name}
                    </span>

                    {/* Arrow */}
                    <span
                      className={`transition-transform text-white duration-300 ${
                        isOpen ? "rotate-90" : ""
                      }`}
                    >
                      ▶
                    </span>
                  </div>
                ) : (
                  <Link
                    to={item.path}
                    className={`flex items-center hover:no-underline px-4 py-2 rounded-xl transition-all duration-200 group
            ${
              isActive
                ? "bg-white/10 text-white shadow-lg border border-white/10"
                : "text-white/60 hover:bg-white/5 hover:text-white"
            }`}
                  >
                    <FontAwesomeIcon icon={item.icon} className="w-5 h-5" />
                    <span className="ml-4 text-white text-sm font-medium">
                      {item.name}
                    </span>
                  </Link>
                )}

                {/* Submenu */}
                {item.submenu && (
                  <div
                    className={`overflow-hidden transition-all duration-300 ${
                      isOpen ? "max-h-60 mt-1" : "max-h-0"
                    }`}
                  >
                    {item.submenu.map((sub, subIndex) => {
                      const isSubActive = location.pathname === sub.path;

                      return (
                        <Link
                          key={subIndex}
                          to={sub.path}
                          className={`flex items-center px-10 hover:no-underline rounded-xl py-2 text-sm transition-all
      ${
        isSubActive
          ? "bg-white/10 text-white font-semibold hover:no-underline border border-white/10"
          : "text-white/60 hover:bg-white/5 hover:text-white"
      }`}
                        >
                          {sub.name}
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
        </div>
      </nav>

      <style>{`
        /* Section labels. A flat list of thirteen destinations gave no sense
           of which are used hourly and which twice a year. */
        .mb-sect + .mb-sect { margin-top: 14px; }
        .mb-sect-t {
          display: block;
          padding: 0 14px 6px;
          font-size: 9px;
          font-weight: 800;
          letter-spacing: .14em;
          text-transform: uppercase;
          color: rgba(255,255,255,.32);
        }
        .custom-scrollbar::-webkit-scrollbar {
          width: 4px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: transparent;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: rgba(255, 255, 255, 0.1);
          border-radius: 10px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background: rgba(255, 255, 255, 0.2);
        }
      `}</style>
    </aside>
  );
}

export default MenuBar;

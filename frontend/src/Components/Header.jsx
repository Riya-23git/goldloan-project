// import React, { useState, useEffect, useContext } from "react";
// import Logo from "../Images/goldlogo.png";
// import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
// import { faBars, faDoorOpen } from "@fortawesome/free-solid-svg-icons"; // Changed to faDoorOpen for better UX
// import { useNavigate } from "react-router-dom";
// import UserContext from "../Context/UserContext";
// import API from "../api/api";
// import "../Styles/header.css";

// function Header(props) {
//   const navigate = useNavigate();

//   const { user,logoutUser } = useContext(UserContext);
//   const branch_id = user?.branch_id;
//   const tenant_id = user?.tenant_id;
//   console.log("User Context:", user);
// console.log("Branch Name:", user?.branch_name);

//   // Session info
//   // const [branchName, setBranchName] = useState(user?.branch_name);
//   const branchName = user?.branch_name;
//   const tenantName = user?.tenant_name;
//   const userId = user?.user_id;
//   const userName = user?.username;

//   // Date & time state
//   const [dateTime, setDateTime] = useState("");

//   const updateDateTime = () => {
//     const date = new Date();
//     const day = String(date.getDate()).padStart(2, "0");
//     const monthNames = [
//       "Jan",
//       "Feb",
//       "Mar",
//       "Apr",
//       "May",
//       "Jun",
//       "Jul",
//       "Aug",
//       "Sep",
//       "Oct",
//       "Nov",
//       "Dec",
//     ];
//     const month = monthNames[date.getMonth()];
//     const year = date.getFullYear();

//     let hours = date.getHours();
//     const minutes = String(date.getMinutes()).padStart(2, "0");
//     const seconds = String(date.getSeconds()).padStart(2, "0");
//     const ampm = hours >= 12 ? "PM" : "AM";

//     hours = hours % 12 || 12;
//     const formattedTime = `${String(hours).padStart(
//       2,
//       "0"
//     )}:${minutes}:${seconds} ${ampm}`;
//     const formattedDate = `${day}-${month}-${year} ${formattedTime}`;
//     setDateTime(formattedDate);
//   };

//   useEffect(() => {
//     const timer = setInterval(updateDateTime, 1000);
//     return () => clearInterval(timer);
//   }, []);

//   // const handleExit = () => {
//   //   sessionStorage.clear();
//   //   navigate(`/`);
//   // };

// const handleLogout = async () => {
//     await logoutUser(navigate);
//   };
  

//   return (
//     <header className="w-full bg-white shadow-sm border-b border-gray-200 px-4 py-3">
//       <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
//         {/* Left Section: Menu Toggle & Page Name */}
//         <div className="flex items-center">
//           {/* Menu Toggle (visible on small screens) */}
//           {/* <FontAwesomeIcon
//             className="text-gray-700 cursor-pointer mr-3 text-xl max-[1300px]:block min-[1300px]:hidden hover:text-gold-700 transition-colors"
//             icon={faBars}
//             onClick={props.onMenuToggle}
//             title="Toggle Menu"
//           /> */}

//           {/* Page Name */}
//           <h1 className=" text-ink-900 font-medium text-xl md:text-2xl tracking-tight">
//             {props.pageName}
//           </h1>
//         </div>

//         {/* Right Section: Branch, DateTime, Logo + Company, Logout */}
//         <div className="flex flex-wrap items-center justify-end gap-3 md:gap-6">
//           {/* Branch */}
//           {branchName && (
//             <div className="text-gray-600 text-xs sm:text-sm">
//               <span className="font-medium hidden sm:inline">Branch:</span>{" "}
//               <span className="font-semibold text-gray-800">
//                 {branchName?.toUpperCase() || "PC"}
//               </span>
//             </div>
            
//           )}

//           {/* User name */}
//           <div className="text-gray-600 text-xs sm:text-sm font-mono hidden sm:block">
//             <h5 className="m-0">{userName?.toUpperCase()}</h5>
//           </div>

//           {/* Date & Time — hidden on the smallest screens to avoid crowding */}
//           <div className="text-gray-600 text-xs sm:text-sm font-mono hidden md:block">{dateTime}</div>

//           {/* Logout Button */}
//           <button
//             onClick={handleLogout}
//             className="flex items-center text-gray-600 hover:text-gold-700 transition-colors group"
//           >
//             <FontAwesomeIcon
//               icon={faDoorOpen}
//               className="text-lg group-hover:scale-110 transition-transform"
//             />
//             <span className="ml-1 text-sm hidden sm:inline">Logout</span>
//           </button>
//         </div>
        
//       </div>
//     </header>
//   );
// }

// export default Header;




import React, { useState, useEffect, useContext, useRef } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faChevronDown,faPowerOff} from "@fortawesome/free-solid-svg-icons";
import { useNavigate } from "react-router-dom";
import UserContext from "../Context/UserContext";
import "../Styles/header.css";

// Un photo vachukanum na inga import pannunga:
// import AdminImg from "../Images/admin.png";

const MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];

function formatDateTime(date) {
  const day = String(date.getDate()).padStart(2, "0");
  const month = MONTHS[date.getMonth()];
  const year = date.getFullYear();
  let hours = date.getHours();
  const minutes = String(date.getMinutes()).padStart(2, "0");
  const seconds = String(date.getSeconds()).padStart(2, "0");
  const ampm = hours >= 12 ? "PM" : "AM";
  hours = hours % 12 || 12;
  return `${day}-${month}-${year} ${String(hours).padStart(2, "0")}:${minutes}:${seconds} ${ampm}`;
}

function Header(props) {
  const navigate = useNavigate();
  const { user, logoutUser } = useContext(UserContext);

  const branchName = user?.branch_name;
  const userName = user?.username;

  // Image source: user data la irundhu edukkum. Illana initial letter kaattum.
  // Direct image use panna: const avatarSrc = AdminImg;
  const avatarSrc = user?.profile_image || user?.avatar || null;
  const initial = (userName || "U").charAt(0).toUpperCase();
  const [imgFailed, setImgFailed] = useState(false);

  const [dateTime, setDateTime] = useState(() => formatDateTime(new Date()));
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    const timer = setInterval(() => setDateTime(formatDateTime(new Date())), 1000);
    return () => clearInterval(timer);
  }, []);

  // Veliya click panna / Esc press panna menu close aagum
  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) setMenuOpen(false);
    };
    const onKey = (e) => e.key === "Escape" && setMenuOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  const handleLogout = async () => {
    setMenuOpen(false);
    await logoutUser(navigate);
  };

  return (
    <header className="w-full bg-white shadow-sm border-b border-gray-200 px-4 py-3">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        {/* Left: Page name */}
        <div className="flex items-center">
          <h1 className=" text-ink-900 font-medium text-xl md:text-2xl tracking-tight">
            {props.pageName}
          </h1>
        </div>

        {/* Right: Branch, DateTime, Avatar menu */}
        <div className="flex flex-wrap items-center justify-end gap-3 md:gap-6">
          {branchName && (
            <div className=" text-xs sm:text-sm">
              <span className="font-medium hidden sm:inline tle" >Branch:</span>{" "}
              <span className="font-semibold text-gray-800">
                {branchName.toUpperCase() || "PC"}
              </span>
            </div>
          )}

          <div className="text-gray-600 text-xs sm:text-sm font-mono hidden md:block">
            {dateTime}
          </div>

          {/* Avatar + dropdown */}
          <div className="hdr-user" ref={menuRef}>
            <button
              type="button"
              className="hdr-user__btn"
              onClick={() => setMenuOpen((o) => !o)}
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              aria-label="Account menu"
            >
              {avatarSrc && !imgFailed ? (
                <img
                  src={avatarSrc}
                  alt=""
                  className="hdr-user__img"
                  onError={() => setImgFailed(true)}
                />
              ) : (
                <span className="hdr-user__initial">{initial}</span>
              )}
              <FontAwesomeIcon
                icon={faChevronDown}
                className={`hdr-user__chev${menuOpen ? " is-open" : ""}`}
              />
            </button>

            {menuOpen && (
              <div className="hdr-menu" role="menu">
                <div className="hdr-menu__head">
                  <span className="hdr-menu__name">{userName}</span>
                  {branchName && <span className="hdr-menu__sub">{branchName}</span>}
                  <span className="hdr-menu__time">{dateTime}</span>
                </div>
                <button
                  type="button"
                  role="menuitem"
                  className="hdr-menu__item"
                  onClick={handleLogout}
                >
                  <FontAwesomeIcon icon={faPowerOff} />
                  <span>Logout</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}

export default Header;
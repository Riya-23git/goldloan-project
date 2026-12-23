import React, { useState, useEffect, useContext } from "react";
import Logo from "../Images/goldlogo.png";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faBars, faDoorOpen } from "@fortawesome/free-solid-svg-icons"; // Changed to faDoorOpen for better UX
import { useNavigate } from "react-router-dom";
import UserContext from "../Context/UserContext";
import API from "../api/api";

function Header(props) {
  const navigate = useNavigate();

  const { user,logoutUser } = useContext(UserContext);
  const branch_id = user?.branch_id;
  const tenant_id = user?.tenant_id;

  // Session info
  const [branchName, setBranchName] = useState(user?.branch_name);
  const tenantName = user?.tenant_name;
  const userId = user?.user_id;
  const userName = user?.username;

  // Date & time state
  const [dateTime, setDateTime] = useState("");

  const updateDateTime = () => {
    const date = new Date();
    const day = String(date.getDate()).padStart(2, "0");
    const monthNames = [
      "Jan",
      "Feb",
      "Mar",
      "Apr",
      "May",
      "Jun",
      "Jul",
      "Aug",
      "Sep",
      "Oct",
      "Nov",
      "Dec",
    ];
    const month = monthNames[date.getMonth()];
    const year = date.getFullYear();

    let hours = date.getHours();
    const minutes = String(date.getMinutes()).padStart(2, "0");
    const seconds = String(date.getSeconds()).padStart(2, "0");
    const ampm = hours >= 12 ? "PM" : "AM";

    hours = hours % 12 || 12;
    const formattedTime = `${String(hours).padStart(
      2,
      "0"
    )}:${minutes}:${seconds} ${ampm}`;
    const formattedDate = `${day}-${month}-${year} ${formattedTime}`;
    setDateTime(formattedDate);
  };

  useEffect(() => {
    const timer = setInterval(updateDateTime, 1000);
    return () => clearInterval(timer);
  }, []);

  // const handleExit = () => {
  //   sessionStorage.clear();
  //   navigate(`/`);
  // };

const handleLogout = async () => {
    await logoutUser(navigate);
  };

  return (
    <header className="w-full bg-white shadow-sm border-b border-gray-200 px-4 py-3">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        {/* Left Section: Menu Toggle & Page Name */}
        <div className="flex items-center">
          {/* Menu Toggle (visible on small screens) */}
          <FontAwesomeIcon
            className="text-gray-700 cursor-pointer mr-3 text-xl max-[1300px]:block min-[1300px]:hidden hover:text-gold-700 transition-colors"
            icon={faBars}
            onClick={props.onMenuToggle}
            title="Toggle Menu"
          />

          {/* Page Name */}
          <h1 className="font-display text-ink-900 font-medium text-xl md:text-2xl tracking-tight">
            {props.pageName}
          </h1>
        </div>

        {/* Right Section: Branch, DateTime, Logo + Company, Logout */}
        <div className="flex flex-wrap items-center justify-end gap-3 md:gap-6">
          {/* Branch */}
          {branchName && (
            <div className="text-gray-600 text-xs sm:text-sm">
              <span className="font-medium hidden sm:inline">Branch:</span>{" "}
              <span className="font-semibold text-gray-800">
                {branchName?.toUpperCase() || "PC"}
              </span>
            </div>
          )}

          {/* User name */}
          <div className="text-gray-600 text-xs sm:text-sm font-mono hidden sm:block">
            <h5 className="m-0">{userName?.toUpperCase()}</h5>
          </div>

          {/* Date & Time — hidden on the smallest screens to avoid crowding */}
          <div className="text-gray-600 text-xs sm:text-sm font-mono hidden md:block">{dateTime}</div>

          {/* Logout Button */}
          <button
            onClick={handleLogout}
            className="flex items-center text-gray-600 hover:text-gold-700 transition-colors group"
          >
            <FontAwesomeIcon
              icon={faDoorOpen}
              className="text-lg group-hover:scale-110 transition-transform"
            />
            <span className="ml-1 text-sm hidden sm:inline">Logout</span>
          </button>
        </div>
      </div>
    </header>
  );
}

export default Header;



import React, { useState, useEffect } from "react";
import { AlertTriangle, XCircle } from "lucide-react";
import "../Styles/toast.css";
import { Player } from "@lottiefiles/react-lottie-player";
import tick from "../svg/tick.json";
import { subscribe } from "../utils/toast";

const ToastMessage = ({ message, type, onClose }) => {
  useEffect(() => {
    const timer = setTimeout(() => {
      onClose();
    }, type === "success" ? 2000 : 5000);

    return () => clearTimeout(timer);
  }, [onClose, type]);

  const getIcon = () => {
    switch (type) {
      case "success":
        return (
          <div className="success-popup">
            <Player
              autoplay
              keepLastFrame
              background="transparent"
              src={tick}
              style={{ height: "220px", width: "220px" }}
            />
          </div>
        );
      case "warning":
        return <AlertTriangle size={24} color="#ffa500" />;
      case "error":
        return <XCircle size={24} color="#ff4d4f" />;
      default:
        return null;
    }
  };

  return (
    <div className={`custom-toast ${type}`}>
      {getIcon()}
      {type !== "success" && <span className="toast-message">{message}</span>}
    </div>
  );
};

const ToastContainer = () => {
  const [toasts, setToasts] = useState([]);

  const addToast = (message, type) => {
    const id = crypto.randomUUID(); // ✅ UNIQUE
    setToasts((prev) => [...prev, { id, message, type }]);
  };

  const removeToast = (id) => {
    setToasts((prev) => prev.filter((toast) => toast.id !== id));
  };

  // ✅ WEAK-POINT #27 — these three lines used to be:
  //
  //     window.SuccessMSG = () => addToast("", "success");
  //     window.WarningMSG = (msg) => addToast(msg, "warning");
  //     window.FailedMSG  = (msg) => addToast(msg, "error");
  //
  // Assigning globals DURING RENDER. React may render a component more than
  // once before commit (and does so deliberately in StrictMode), so this was
  // a render side effect of exactly the kind concurrent React is allowed to
  // break. It also meant the functions did not exist until this component
  // first rendered — so anything firing a toast during bootstrap, such as the
  // api.jsx 401 interceptor, called `undefined`.
  //
  // Now a subscription, registered in an effect after mount, with messages
  // fired before mount buffered rather than lost.
  useEffect(() => subscribe(({ message, type }) => addToast(message, type)), []);

  return (
    <>
      {/* Blur screen when success toast is active */}
      {toasts.some((t) => t.type === "success") && (
        <div className="toast-overlay" />
      )}

      <div className="toast-container">
        {toasts.map((toast) => (
          <ToastMessage
            key={toast.id}
            message={toast.message}
            type={toast.type}
            onClose={() => removeToast(toast.id)}
          />
        ))}
      </div>
    </>
  );
};


export default ToastContainer;

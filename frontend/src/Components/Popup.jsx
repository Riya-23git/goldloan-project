import React, { useEffect, useRef } from "react";
import "../Styles/Popup.css";

const Popup = ({ isOpen, onClose, onOk }) => {
  const overlayRef = useRef(null);

  useEffect(() => {
    if (!isOpen && overlayRef.current) {
      overlayRef.current.classList.add("exit");
      const timer = setTimeout(() => {
        onClose();
      }, 400); // Match the duration of the fadeOut animation
      return () => clearTimeout(timer);
    }
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div ref={overlayRef} className="modal-overlay">
      <div className="modal-content zoom" style={{ animationName: "zoomIn" }}>
        <h2>Are you sure?</h2>
        <p>This is a confirmation modal.</p>
        <div className="modal-actions">
          <button onClick={onClose} className="modal-btn cancel">
            Cancel
          </button>
          <button onClick={onOk} className="modal-btn ok">
            OK
          </button>
        </div>
      </div>
    </div>
  );
};

export default Popup;

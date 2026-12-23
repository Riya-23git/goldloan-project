import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { createPortal } from 'react-dom';
import '../Styles/Popup.css';

let modalResolve;

const DynamicModal = ({ message, modalContainer }) => {
  const [isOpen, setIsOpen] = useState(true);

  const closeModal = (result) => {
    setIsOpen(false);
    modalResolve(result);
    setTimeout(() => {
      const root = createRoot(modalContainer);
      root.unmount();
      document.body.removeChild(modalContainer);
    }, 300); // Allow fade-out animation
  };

  if (!isOpen) return null;

  return createPortal(
    <div className="modal-overlay">
      <div className="modal-content zoom" style={{ animationName: "zoomIn" }}>
        <h2>Ooops!</h2>
        <p>{message}</p>
        <div className="modal-actions">
          <button onClick={() => closeModal(false)} className="modal-btn cancel">
            Cancel
          </button>
          <button onClick={() => closeModal(true)} className="modal-btn ok">
            OK
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};

const showModal = (message) => {
  return new Promise((resolve) => {
    modalResolve = resolve;
    const modalContainer = document.createElement("div");
    document.body.appendChild(modalContainer);
    const root = createRoot(modalContainer);
    root.render(<DynamicModal message={message} modalContainer={modalContainer} />);
  });
};

export default showModal;

import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { createPortal } from 'react-dom';
import '../Styles/Popup.css';

const DynamicModal = ({ message, onResolve, modalContainer, root }) => {
  const [isOpen, setIsOpen] = useState(true);

  const closeModal = (result) => {
    setIsOpen(false);
    onResolve(result);

    setTimeout(() => {
      root.unmount(); // ✅ Use existing root (NO createRoot again)
      document.body.removeChild(modalContainer);
    }, 300);
  };

  if (!isOpen) return null;

  return createPortal(
    <div className="modal-overlay">
      <div className="modal-content zoom">
        <h2>Confirmation</h2>
        <p>{message}</p>
        <div className="modal-actions1">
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
    const modalContainer = document.createElement('div');
    document.body.appendChild(modalContainer);

    const root = createRoot(modalContainer); // ✅ Create only once

    root.render(
      <DynamicModal
        message={message}
        onResolve={resolve}
        modalContainer={modalContainer}
        root={root} // ✅ Pass root
      />
    );
  });
};

export default showModal;

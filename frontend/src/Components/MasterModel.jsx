import React from "react";
import '../Styles/MasterModel.css';

import { toast } from "../utils/toast";
const DynamicModal = ({ isOpen, onClose, title, label1, label2, onSubmit }) => {
    if (!isOpen) return null;

    const handleInputChange = (e) => {
      const { name, value } = e.target;
      const cleanedValue = value
        .replace(/[^A-Za-z\s]/g, "") // Remove non-letters and non-space
        .replace(/\s+/g, " ")        // Collapse multiple spaces into one
        .trim()                      // Remove leading/trailing spaces
        ?.toUpperCase();              // Convert to uppercase
    
      const isValid = /^[A-Z]+( [A-Z]+)*$/.test(cleanedValue);
    
      if (isValid || cleanedValue === "") {
        e.target.value = cleanedValue;
      }
    };
    
    const handleSubmit = (e) => {
      e.preventDefault();
      const data = {
          status_type_sub: e.target.status_type_sub.value,
          status_type_sub_ref: e.target.status_type_sub_ref.value,
      };
      if (data.status_type_sub && data.status_type_sub_ref) {
          onSubmit(data); // Call the parent's submit function
          onClose();      // Close the modal
      } else {
          toast.warning("Both fields are required!");
      }
  };
  
  
    return (
      <div className="master-modal-backdrop">
        <div className="master-modal-container">
          <h4>{title}</h4>
          <form onSubmit={handleSubmit}>
            <input
              type="text"
              name="status_type_sub"
              placeholder={label1}
              className="master-modal-input"
              required
              onChange={handleInputChange} 
            />
            <input
              type="text"
              name="status_type_sub_ref"
              placeholder={label2}
              className="master-modal-input"
              required
              onChange={handleInputChange} 
            />
            <div className="master-modal-actions">
              <button
                type="button"
                onClick={onClose}
                className="master-modal-btn master-modal-btn-cancel"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="master-modal-btn master-modal-btn-submit"
              >
                Submit
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  };
  
export default DynamicModal;

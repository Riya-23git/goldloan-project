import Api from "../api/api";
import React, { useState } from "react";

import { log } from "../utils/logger";
const DevRegister = () => {
  const [formData, setFormData] = useState({
    name: "",
    username: "", // New field
    email: "",
    password: "",
    confirmPassword: "", // New field
    role: "DEV",
    phoneNumber: "",
    status: "ACTIVE", // Updated to match typical status values
  });

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
    // Clear messages when user types
    if (error) setError("");
    if (success) setSuccess("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");

    // Password match validation
    if (formData.password !== formData.confirmPassword) {
      setError("Passwords do not match!");
      return;
    }

    // Prepare payload - exclude confirmPassword before sending
    const { confirmPassword, ...payload } = formData;
    payload["tenant_id"] = sessionStorage.getItem("tenant_id");

    try {
      const response = await Api.post(
        `/adminregister`, // Updated endpoint
        payload,
        {
          headers: {
            "x-client-id": sessionStorage.getItem("client_id"),
          },
        }
      );
      
      const user = response.data?.data;
      log.debug("Registration successful:", user);
      setSuccess("User registered successfully!");
      
      // Optional: Reset form after success
      setFormData({
        name: "",
        username: "",
        email: "",
        password: "",
        confirmPassword: "",
        role: "ADMIN",
        phoneNumber: "",
        status: "ACTIVE",
      });
    } catch (err) {
      console.error("Registration Error:", err);
      setError(err.response?.data?.message || "Registration failed. Please try again.");
    }
  };

  return (
    <div className="container-fluid d-flex justify-content-center align-items-center vh-100" style={{ background: "#0F1115" }}>
      <div
        className="card p-4 border-0"
        style={{ width: "400px", borderRadius: "1.25rem", boxShadow: "0 20px 60px -15px rgba(15,17,21,0.45)", borderTop: "3px solid #C9973D" }}
      >
        <h4 className="text-center mb-4">DevRegister</h4>
        
        {error && <div className="alert alert-danger">{error}</div>}
        {success && <div className="alert alert-success">{success}</div>}
        
        <form onSubmit={handleSubmit}>
          <div className="mb-3">
            <label className="form-label">Name</label>
            <input
              type="text"
              name="name"
              className="form-control"
              placeholder="Enter name"
              value={formData.name}
              onChange={handleChange}
              required
            />
          </div>

          <div className="mb-3">
            <label className="form-label">Username</label>
            <input
              type="text"
              name="username"
              className="form-control"
              placeholder="Enter username"
              value={formData.username}
              onChange={handleChange}
              required
            />
          </div>

          <div className="mb-3">
            <label className="form-label">Email</label>
            <input
              type="email"
              name="email"
              className="form-control"
              placeholder="Enter email"
              value={formData.email}
              onChange={handleChange}
              required
            />
          </div>

          <div className="mb-3">
            <label className="form-label">Password</label>
            <input
              type="password"
              name="password"
              className="form-control"
              placeholder="Enter password"
              value={formData.password}
              onChange={handleChange}
              required
              minLength={6}
            />
          </div>

          <div className="mb-3">
            <label className="form-label">Confirm Password</label>
            <input
              type="password"
              name="confirmPassword"
              className="form-control"
              placeholder="Confirm password"
              value={formData.confirmPassword}
              onChange={handleChange}
              required
              minLength={6}
            />
          </div>

          <div className="mb-3">
            <label className="form-label">Role</label>
            <select
              name="role"
              className="form-control"
              value={formData.role}
              onChange={handleChange}
            >
              <option value="ADMIN">Admin</option>
              <option value="M">Manager</option>
              <option value="O">Operator</option>
            </select>
          </div>

          <div className="mb-3">
            <label className="form-label">Phone Number</label>
            <input
              type="text"
              name="phoneNumber"
              className="form-control"
              placeholder="Enter phone number"
              value={formData.phoneNumber}
              onChange={handleChange}
              required
            />
          </div>

          <div className="mb-3">
            <label className="form-label">Status</label>
            <select
              name="status"
              className="form-control"
              value={formData.status}
              onChange={handleChange}
            >
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
            </select>
          </div>

          <button type="submit" className="btn btn-warning w-100">
            DevRegister
          </button>
        </form>
      </div>
    </div>
  );
};

export default DevRegister;
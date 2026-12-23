import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import Api from '../api/api';
import SessionTracking from '../Components/SessionTrack';

const Login = () => {
  const [formData, setFormData] = useState({ full_name: "", password: "" });
  const [userId, setUserId] = useState(null); // State to track user ID
  const navigate = useNavigate();

  const tenantDomain = sessionStorage.getItem('tenant_domain');
  const tenantId = sessionStorage.getItem('tenant_id');

  const handleChange = (e) => {
    const { name, value } = e.target;

    if (name === "full_name") {
      if (value === "" || /^[A-Za-z]+$/.test(value)) {
        setFormData((prevData) => ({
          ...prevData,
          [name]: value?.toUpperCase(),
        }));
      }
    } else {
      setFormData({ ...formData, [name]: value });
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    formData['tenant_id'] = tenantId;
    try {
      await Api.post('/user/loginUser', formData)
        .then(async (response) => {
          const userId = response.data[0].user_id;
          setUserId(userId); // Set the user ID for session tracking
          sessionStorage.setItem('username', response.data[0].full_name);
          sessionStorage.setItem('user_id', userId);
          sessionStorage.setItem('role', response.data[0].role);

          if (response.data[0].role !== 'A') {
            const branchId = response.data[0].branch_id;
            await Api.get(`/branch/getBranchByTenantIdAndBranchId/${tenantId}/${branchId}`)
              .then((res) => {
                sessionStorage.setItem('branch_name', res.data[0].branch_name);
                sessionStorage.setItem('branch_id', response.data[0].branch_id);
              })
              .catch((err) => console.log(err.message));
          }
          navigate(`/`);
        })
        .catch((err) => console.log(err.message));
    } catch (err) {
      window.FailedMSG('Something Went Wrong');
    }
  };

  return (
    <>
      {userId && <SessionTracking userId={userId} />}
      <div className="container d-flex justify-content-center align-items-center vh-100 bg-dark">
        <div className="card p-4 shadow-lg text-warning" style={{ width: "350px" }}>
          <h4 className="text-center mb-4">Login</h4>
          <form onSubmit={handleSubmit}>
            <div className="mb-3">
              <label className="form-label">Username</label>
              <input
                type="text"
                name="full_name"
                className="form-control"
                placeholder="Enter Username"
                value={formData.full_name}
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
              />
            </div>
            <button type="submit" className="btn btn-warning w-100">
              Login
            </button>
          </form>
        </div>
      </div>
    </>
  );
};

export default Login;

import React, { useContext, useEffect, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faEdit, faTrash } from "@fortawesome/free-solid-svg-icons";
import "../../Styles/ThemeSelector.css";
import Api from '../../api/api'
import UserContext from "../../Context/UserContext";

import { toast } from "../../utils/toast";
// import Api from '../api/api'
// import React, { useState, useContext, useEffect } from "react";
// import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
// import { faEdit, faTrash } from "@fortawesome/free-solid-svg-icons";
// import UserContext from "../../contexts/UserContext";

export default function GoldType() {
  const [GoldType, SetGoldType] = useState([]);
  const [SelectedType, SetSelectedType] = useState({});
  const { user } = useContext(UserContext);

  const tenantId =
    user?.tenant_id || sessionStorage.getItem("tenant_id") || null;
  const currentUser =
    user?.username || sessionStorage.getItem("username") || null;

  const InitState = {
    status_type_sub: "",
    status_type_sub_ref: "",
  };

  const [Details, setDetails] = useState(InitState);

  // ------------------ INPUT CLEANERS -------------------
  const cleanString = (value) =>
    value
      .replace(/[^A-Za-z\s]/g, "")
      .replace(/\s+/g, " ")
      .trim()
      ?.toUpperCase();

  const handleChange = (e) => {
    const { name, value } = e.target;
    const cleanedValue = cleanString(value);

    const isValid = /^[A-Z]+( [A-Z]+)*$/.test(cleanedValue);
    if (isValid || cleanedValue === "") {
      setDetails((prev) => ({ ...prev, [name]: cleanedValue }));
    }
  };

  const handleUpdate = (e) => {
    const { name, value } = e.target;
    const cleanedValue = cleanString(value);

    const isValid = /^[A-Z]+( [A-Z]+)*$/.test(cleanedValue);
    if (isValid || cleanedValue === "") {
      SetSelectedType((prev) => ({ ...prev, [name]: cleanedValue }));
    }
  };

  // ------------------ EDIT HANDLER -------------------
  const handleEdit = (item) => {
    SetSelectedType({
      status_type_sub_id: item.status_type_sub_id,
      status_type_id: item.status_type_id,
      status_type_sub: item.status_type_sub,
      status_type_sub_ref: item.status_type_sub_ref,
    });
  };

  // ----------------- FETCH DATA -----------------------
  const fetchGoldType = async () => {
    if (!tenantId) return;

    try {
      const response = await Api.get(
        `/statusTypeSub/getAllStatusTypeSubByStatusTypeAndTenantId/gold_type/${tenantId}`,
        {
          headers: {
            "x-client-id": sessionStorage.getItem("client_id"),
          },
        }
      );
      SetGoldType(response.data);
    } catch (error) {
      toast.error(
        error?.response?.data?.message || "Unable to fetch",
        error?.response?.status || 500
      );
    }
  };

  useEffect(() => {
    if (tenantId) {
      fetchGoldType();
    }
  }, [tenantId]);

  // ------------------ ADD NEW -----------------------
  const handleSubmit = async (e) => {
    e.preventDefault();
    const payload = { ...Details, created_by: currentUser };

    try {
      const res = await Api.post(
        `/statusTypeSub/addStatusTypeSub/gold_type/${tenantId}`,
        payload,
        {
          headers: {
            "x-client-id": sessionStorage.getItem("client_id"),
          },
        }
      );

      if (res.status === 200) toast.success("Gold Type Added");
      if (res.status === 201) toast.warning(res.data.message);

      setDetails(InitState);
      fetchGoldType();
      e.target.reset();
    } catch (error) {
      toast.error(
        error?.response?.data?.message || "Error",
        error?.response?.status || 500
      );
    }
  };

  // ------------------ UPDATE -----------------------
  const UpdateForm = async (e) => {
    e.preventDefault();

    try {
      await Api.put(
        `/statusTypeSub/updateStatusTypeSub/${SelectedType.status_type_id}/${tenantId}`,
        SelectedType,
        {
          // headers: {
          //   "x-client-id": sessionStorage.getItem("client_id"),
          // },
          withCredentials:true
        }
      );

      toast.success("Gold Type Updated");
      SetSelectedType({});
      fetchGoldType();
      e.target.reset();
    } catch (error) {
      toast.error(
        error?.response?.data?.message || "Error",
        error?.response?.status || 500
      );
    }
  };

  // ------------------ DELETE -----------------------
  const handleDelete = async (item) => {
    try {
      await Api.delete(
        `/statusTypeSub/deleteStatusTypeSub/${item.status_type_sub_id}/${tenantId}`,
        {
          headers: {
            "x-client-id": sessionStorage.getItem("client_id"),
          },
        }
      );

      toast.success("Gold Type Deleted");
      fetchGoldType();
    } catch (error) {
      toast.error(
        error?.response?.data?.message || "Error",
        error?.response?.status || 500
      );
    }
  };

  return (
    <div className="MSContainer">
      <div className="MSContainerChild">
        <p className="MSCHead">Gold Type</p>

        <form
          className="MSForm"
          onSubmit={
            SelectedType.status_type_id ? UpdateForm : handleSubmit
          }
        >
          <div className="MSFormInputs">
            <input
              className="MSFormInput1"
              type="text"
              value={
                SelectedType.status_type_id
                  ? SelectedType.status_type_sub
                  : Details.status_type_sub
              }
              onChange={
                SelectedType.status_type_id ? handleUpdate : handleChange
              }
              name="status_type_sub"
              placeholder="Enter Type"
              required
            />
            <input
              className="MSFormInput1"
              type="text"
              value={
                SelectedType.status_type_id
                  ? SelectedType.status_type_sub_ref
                  : Details.status_type_sub_ref
              }
              onChange={
                SelectedType.status_type_id ? handleUpdate : handleChange
              }
              name="status_type_sub_ref"
              placeholder="Reference Type"
              required
            />
          </div>
          <button className="MSFormSubmitBtn" type="submit">
            Save
          </button>
        </form>
      </div>

      <div className="MSContainerChild1">
        <div className="MSCTHeads">
          <p className="MSCTHLabels">Type</p>
          <p className="MSCTHLabels">Reference Type</p>
          <div className="MSCTBtns"></div>
        </div>

        {GoldType.length < 1 ? (
          <p style={{ textAlign: "center" }}>No Type Found</p>
        ) : (
          GoldType.map((item, i) => (
            <div className="MSCTiles" key={i}>
              <p className="MSCTLabels">{item.status_type_sub}</p>
              <p className="MSCTLabels">{item.status_type_sub_ref}</p>
              <div className="MSCTBtns">
                <FontAwesomeIcon
                  className="MSCTEditIcon"
                  title="Edit"
                  onClick={() => handleEdit(item)}
                  icon={faEdit}
                />
                <FontAwesomeIcon
                  className="MSCTDeleteIcon"
                  title="Delete"
                  onClick={() => handleDelete(item)}
                  icon={faTrash}
                />
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}


import React, { useContext, useEffect, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faEdit, faTrash } from "@fortawesome/free-solid-svg-icons";
import "../../Styles/ThemeSelector.css";
import Api from "../../api/api";
import UserContext from "../../Context/UserContext";

import { toast } from "../../utils/toast";
import { log } from "../../utils/logger";
export default function NomineeRelation() {
  const [nomineeRelation, SetnomineeRelation] = useState([]);
  const { user } = useContext(UserContext);
  const tenantId = user.tenant_id;
  const currentUser = user.username;

  const InitState = {
    status_type_sub: "",
    status_type_sub_ref: "",
  };

  const [Details, setDetails] = useState(InitState);

  const [SelectedType, SetSelectedType] = useState({});

  const handleChange = (e) => {
    const { name, value } = e.target;
    const cleanedValue = value
      .replace(/[^A-Za-z\s]/g, "") // Remove non-letters and non-space
      .replace(/\s+/g, " ") // Collapse multiple spaces into one
      .trim() // Remove leading/trailing spaces
      ?.toUpperCase(); // Convert to uppercase

    const isValid = /^[A-Z]+( [A-Z]+)*$/.test(cleanedValue);

    if (isValid || cleanedValue === "") {
      setDetails((prevDetails) => ({
        ...prevDetails,
        [name]: cleanedValue,
      }));
    }
  };

  const handleUpdate = (e) => {
    const { name, value } = e.target;
    const cleanedValue = value
      .replace(/[^A-Za-z\s]/g, "") // Remove non-letter, non-space characters
      .replace(/\s+/g, " ") // Replace multiple spaces with one
      .trim() // Remove leading/trailing spaces
      ?.toUpperCase(); // Convert to uppercase

    const isValid = /^[A-Z]+( [A-Z]+)*$/.test(cleanedValue);

    if (isValid || cleanedValue === "") {
      SetSelectedType((prev) => ({
        ...prev,
        [name]: cleanedValue,
      }));
    }
  };

  const handleEdit = (items) => {
    const InitStateEdit = {
      status_type_sub_id: items.status_type_sub_id,
      status_type_id: items.status_type_id,
      status_type_sub: items.status_type_sub,
      status_type_sub_ref: items.status_type_sub_ref,
    };
    SetSelectedType(InitStateEdit);

  };

  const fetchnomineeRelation = async () => {
    try {
      const response = await Api.get(
        `/statusTypeSub/getAllStatusTypeSubByStatusTypeAndTenantId/nominee_relation/${user?.tenant_id}`,
        {
          headers: {
            "x-client-id": sessionStorage.getItem("client_id"),
          },
        },
        { withCredentials: true }
      );
      SetnomineeRelation(response.data);
    } catch (error) {
      if (error.response) {
        // Server responded with an error (like 409 Conflict)
        toast.error(
          error.response.data.message,
          error.response.data.statusCode
        );
      } else if (error.request) {
        // Request was made but no response received
        toast.error("No response from server. Please try again.", 500);
      } else {
        // Something else happened while setting up the request
        toast.error("An unexpected error occurred.", 500);
      }
    }
  };

  useEffect(() => {
    fetchnomineeRelation();
  }, []);

  const UpdateForm = async (event) => {
    event.preventDefault();
    try {
      await Api
        .put(
          `/statusTypeSub/updateStatusTypeSub/${SelectedType.status_type_id}/${user?.tenant_id}`,
          SelectedType,
          {
            headers: {
            },
          }
        )
        .then((res) => {
          toast.success("Nominee Relation Updated");
          SetSelectedType({});
          setDetails(InitState);
          fetchnomineeRelation();
        });
      event.target.reset();
    } catch (error) {
      if (error.response) {
        // Server responded with an error (like 409 Conflict)
        toast.error(
          error.response.data.message,
          error.response.data.statusCode
        );
      } else if (error.request) {
        // Request was made but no response received
        toast.error("No response from server. Please try again.", 500);
      } else {
        // Something else happened while setting up the request
        toast.error("An unexpected error occurred.", 500);
      }
    }
  };

 const handleDelete = async (items) => {
  try {
    await Api.delete(
      `/statusTypeSub/deleteStatusTypeSub/${items.status_type_sub_id}/${user?.tenant_id}`,
      {
        headers: {
        },
      }
    );

    toast.success("Nominee Relation Deleted");
    fetchnomineeRelation();
  } catch (error) {
    log.debug("DELETE ERROR:", error); // 👈 add this

    if (error.response) {
      toast.error(
        error.response.data.message,
        error.response.data.statusCode
      );
    } else if (error.request) {
      toast.error("No response from server. Please try again.", 500);
    } else {
      toast.error("An unexpected error occurred.", 500);
    }
  }
};

  const handleSubmit = async (event) => {
    event.preventDefault();
    const updatedDetails = { ...Details, created_by: currentUser };
    try {
      await Api.post(
        `/statusTypeSub/addStatusTypeSub/nominee_relation/${user?.tenant_id}`,
        updatedDetails,
        {
          headers: {
          },
        }
      ).then((res) => {
        if (res.status === 200) {
          toast.success("Nominee Relation Added");
        }
        setDetails([]);
        fetchnomineeRelation();
      });
      event.target.reset();
    } catch (error) {
      if (error.response) {
        // Server responded with an error (like 409 Conflict)
        toast.error(
          error.response.data.message,
          error.response.data.statusCode
        );
      } else if (error.request) {
        // Request was made but no response received
        toast.error("No response from server. Please try again.", 500);
      } else {
        // Something else happened while setting up the request
        toast.error("An unexpected error occurred.", 500);
      }
    }
  };

  return (
    <>
      <div className="MSContainer">
        <div className="MSContainerChild">
          <p className="MSCHead">Nominee Relation</p>
          <form
            className="MSForm"
            onSubmit={
              SelectedType.status_type_sub_id ? UpdateForm : handleSubmit
            }
          >
            <div className="MSFormInputs">
              <input
                className="MSFormInput1"
                type="text"
                value={
                  SelectedType.status_type_sub ?? Details.status_type_sub ?? ""
                }
                onChange={SelectedType.status_type_sub_id ? null : handleChange}
                name="status_type_sub"
                placeholder="Enter Relation"
                required
              />
              <input
                className="MSFormInput1"
                type="text"
                value={
                  SelectedType.status_type_sub_ref ??
                  Details.status_type_sub_ref ??
                  ""
                }
                onChange={
                  SelectedType.status_type_sub_id ? handleUpdate : handleChange
                }
                name="status_type_sub_ref"
                placeholder="Reference Relation"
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
            <p className="MSCTHLabels">Relation</p>
            <p className="MSCTHLabels">Reference Relation</p>
            <div className="MSCTBtns"></div>
          </div>
          {nomineeRelation.length < 1 ? (
            <p style={{ textAlign: "center" }}> No Relation Found</p>
          ) : (
            nomineeRelation.map((items, i) => {
              return (
                <div className="MSCTiles" key={i}>
                  <p className="MSCTLabels">{items.status_type_sub}</p>
                  <p className="MSCTLabels">{items.status_type_sub_ref}</p>
                  <div className="MSCTBtns">
                    <FontAwesomeIcon
                      className="MSCTEditIcon"
                      title="Edit"
                      onClick={() => handleEdit(items)}
                      icon={faEdit}
                    ></FontAwesomeIcon>
                    <FontAwesomeIcon
                      className="MSCTDeleteIcon"
                      title="Delete"
                      onClick={() => handleDelete(items)}
                      icon={faTrash}
                    ></FontAwesomeIcon>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </>
  );
}

//<FontAwesomeIcon className='MSCTDeleteIcon' title='Delete' onClick={()=>handleDelete(items)} icon={faTrash}></FontAwesomeIcon>

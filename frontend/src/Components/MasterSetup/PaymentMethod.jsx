import React, {useContext, useEffect, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faEdit, faTrash } from "@fortawesome/free-solid-svg-icons";
import "../../Styles/ThemeSelector.css";
import Api from '../../api/api'
import UserContext from "../../Context/UserContext";
import { toast } from "../../utils/toast";
import { log } from "../../utils/logger";
export default function PaymentType() {
  const [PaymentType, SetPaymentType] = useState([]);
  const [SelectedType, SetSelectedType] = useState([]);
  const { user } = useContext(UserContext);
  const tenantId=user.tenant_id
  const currentUser=user.username

  const InitState = {
    status_type_sub: null,
    status_type_sub_ref: null,
  };

  const [Details, setDetails] = useState(InitState);


  const handleChange = (e) => {
    const { name, value } = e.target;
    const cleanedValue = value
      .replace(/[^A-Za-z\s]/g, "") // Remove non-letters and non-space
      .replace(/\s+/g, " ")        // Collapse multiple spaces into one
      .trim()                      // Remove leading/trailing spaces
      ?.toUpperCase();              // Convert to uppercase
  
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
      .replace(/\s+/g, " ")        // Replace multiple spaces with one
      .trim()                      // Remove leading/trailing spaces
      ?.toUpperCase();              // Convert to uppercase
  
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
      status_type_sub_id:items.status_type_sub_id,
      status_type_id: items.status_type_id,
      status_type_sub: items.status_type_sub,
      status_type_sub_ref: items.status_type_sub_ref,
    };
    SetSelectedType(InitStateEdit);
    //log.debug(InitStateEdit);
  };

  const fetchPaymentType = async () => {
    try {
      const response = await Api.get(
        `/statusTypeSub/getAllStatusTypeSubByStatusTypeAndTenantId/payment_mode/${user?.tenant_id}`,
        {
          headers: {
            'x-client-id':sessionStorage.getItem("client_id")
          },
        },
        { withCredentials: true }
      );
      SetPaymentType(response.data);
    } catch (error) {
      if (error.response) {
        // Server responded with an error (like 409 Conflict)
        toast.error(error.response.data.message, error.response.data.statusCode);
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
    fetchPaymentType();
  }, []);

  const UpdateForm = async(event) => {
    event.preventDefault();
    try {
     await Api
      .put(
        `/statusTypeSub/updateStatusTypeSub/${SelectedType.status_type_id}/${user?.tenant_id}`,
        SelectedType,
        {
          headers: {
            'x-client-id':sessionStorage.getItem("client_id")
          },
        },
        { withCredentials: true }
        )
        .then((res) => {
          toast.success("Mode of Payment Updated");
          SetSelectedType([]);
          fetchPaymentType();
        })
      event.target.reset();
    } catch (error) {
      if (error.response) {
        // Server responded with an error (like 409 Conflict)
        toast.error(error.response.data.message, error.response.data.statusCode);
      } else if (error.request) {
        // Request was made but no response received
        toast.error("No response from server. Please try again.", 500);
      } else {
        // Something else happened while setting up the request
        toast.error("An unexpected error occurred.", 500);
      }
    }
  };

  const handleDelete = async(items) => {
    try {
      await Api
      .delete(`/statusTypeSub/deleteStatusTypeSub/${items.status_type_sub_id}/${user?.tenant_id}`, items,{
        headers: {
          'x-client-id':sessionStorage.getItem("client_id")
        },
      },
      { withCredentials: true }
        )
        .then((res) => {
          toast.success("Mode of Payment Deleted");
          fetchPaymentType();
        })
        .catch((err) => {
          if (err.response)
            toast.error("Something went Wrong");
        });
    } catch (error) {
      if (error.response) {
        // Server responded with an error (like 409 Conflict)
        toast.error(error.response.data.message, error.response.data.statusCode);
      } else if (error.request) {
        // Request was made but no response received
        toast.error("No response from server. Please try again.", 500);
      } else {
        // Something else happened while setting up the request
        toast.error("An unexpected error occurred.", 500);
      }
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const updatedDetails = { ...Details,
      created_by:currentUser,
     };
    try {
     await Api.post(`/statusTypeSub/addStatusTypeSub/payment_mode/${user?.tenant_id}`,updatedDetails,{
      headers: {
        'x-client-id':sessionStorage.getItem("client_id")
      },
    },
    { withCredentials: true })
        .then((res) => {
          if (res.status === 200) {
            toast.success("Mode of Payment Added");
          }
          setDetails([]);
          fetchPaymentType();
        })
      event.target.reset();
    } catch (error) {
      if (error.response) {
        // Server responded with an error (like 409 Conflict)
        toast.error(error.response.data.message, error.response.data.statusCode);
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
          <p className="MSCHead">Payment Type</p>
          <form
            className="MSForm"
            onSubmit={SelectedType.status_type_sub_id ? UpdateForm : handleSubmit}
          >
            <div className="MSFormInputs">
              <input
                className="MSFormInput1"
                type="text"
                value={
                  SelectedType.status_type_sub ? SelectedType.status_type_sub : Details.status_type_sub
                }
                onChange={SelectedType.status_type_sub_id ? null : handleChange}
                name="status_type_sub"
                placeholder="Enter Type"
                required
              ></input>
              <input
                className="MSFormInput1"
                type="text"
                value={
                  SelectedType.status_type_sub_ref
                    ? SelectedType.status_type_sub_ref
                    : Details.status_type_sub_ref
                }
                onChange={SelectedType.status_type_sub_id ? handleUpdate : handleChange}
                name="status_type_sub_ref"
                placeholder="Reference Type"
                required
              ></input>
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
          {PaymentType.length < 1 ? (
            <p style={{"textAlign":"center"}}> No Payment Found</p>
          ) : (
            PaymentType.map((items,i) => {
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

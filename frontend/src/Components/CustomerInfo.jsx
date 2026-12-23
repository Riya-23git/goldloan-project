import React, { useContext, useEffect, useState } from "react";
import "../Styles/CustomerInfo.css";
import Api from "../api/api";
import DynamicModal from "./MasterModel";
import UserContext from "../Context/UserContext";

import { toast } from "../utils/toast";
import { clickable } from "../utils/a11y";
import { log } from "../utils/logger";
const formatDate = (dateInput) => {
  try {
    const date = new Date(dateInput);
    if (isNaN(date)) throw new Error("Invalid Date");

    const options = { day: "2-digit", month: "short", year: "numeric" };
    const formattedDate = new Intl.DateTimeFormat("en-GB", options).format(
      date
    );

    // Replace the default space separator with hyphens
    return formattedDate.replace(/ /g, " - ");
  } catch (error) {
    return "Invalid Date";
  }
};

function CustomerInfo({
  formData,
  setFormData,
  errors,
  editMode,
  setCustomerLoanHistory,
  setUploadedFiles,
  setSelectedCard,
  editLoanData,
  loanIds,
}) {
  const { user } = useContext(UserContext);
  const tenantId = user.tenant_id;
  const currentUser = user.username;

  const [searchQuery, setSearchQuery] = useState("");
  const [searchAadharQuery, setSearchAadharQuery] = useState("");
  const [searchLoanQuery, setSearchLoanQuery] = useState("");

  const [isActive, setIsActive] = useState(false);
  const [isAadharActive, setIsAadharActive] = useState(false);
  const [isLoan, setIsLoan] = useState(false);
  const [selectedCustomer, setSelectedCustomer] = useState();
  const [customerData, setCustomerData] = useState([]);
  const [loanData, setLoanData] = useState([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [nomineeRelation, SetnomineeRelation] = useState([]);

  const [loanDetails, setLoanDetails] = useState({});

  const branchId = user?.branch_id;

  //   useEffect(() => {
  //   if (!editMode || !editLoanData) return;

  //   log.sensitive("CustomerInfo received 👉", editLoanData);

  //   setSelectedCustomer(editLoanData.customer);
  // }, [editMode, editLoanData]);

  const handleModalSubmit = async (data) => {
    const updatedDetails = { ...data, created_by: currentUser };
    try {
      Api.post(
        `/statusTypeSub/addStatusTypeSub/nominee_relation/${user?.tenant_id}`,
        updatedDetails,
        {
          headers: {
            "x-client-id": sessionStorage.getItem("client_id"),
          },
        },
        { withCredentials: true }
      )
        .then((res) => {
          if (res.status === 200) {
            toast.success("Nominee Relation Added");
            fetchnomineeRelation();
          } // Refresh data
        })
        .catch((error) => {
          toast.error(
            error.response.data.message,
            error.response.data.statusCode
          );
        });
    } catch (error) {
      if (error.response) {
        toast.error(
          error.response.data.message,
          error.response.data.statusCode
        );
      } else if (error.request) {
        toast.error("No response from server. Please try again.");
      } else {
        toast.error("An unexpected error occurred.", 500);
      }
    }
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
      if (error.response && error.response.status !== 200)
        toast.error("Something went Wrong");
    }
  };

  useEffect(() => {
    fetchnomineeRelation();
  }, []);

  const getAllCustomers = async () => {
    try {
      const response = await Api.get(
        `/customer/getAllCustomerByTenantId/${user?.tenant_id}`,
        {
          headers: {
            "x-client-id": sessionStorage.getItem("client_id"),
          },
        },
        { withCredentials: true }
      );
      log.sensitive("all customers", response.data.data);
      setCustomerData(response.data.data);
    } catch (error) {
      if (error.response && error.response.status !== 200)
        toast.error("Something went Wrong");
    }
  };

  const getCustomersByTenantIdAndBranchId = async () => {
    try {
      const response = await Api.get(
        `/customer/getAllCustomerByTenantIdAndBranchId/${user?.tenant_id}/${branchId}`,
        {
          headers: {
            "x-client-id": sessionStorage.getItem("client_id"),
          },
        },
        { withCredentials: true }
      );
      // log.sensitive("all customers", response.data.data);
      setCustomerData(response.data.data);
    } catch (error) {
      if (error.response && error.response.status !== 200)
        toast.error("Something went Wrong");
    }
  };

  const getAllLoanByTenantIdBranchId = async () => {
    try {
      const response = await Api.get(
        `/loan/getAllLoanByTenantIdAndBranchId/${user?.tenant_id}/${branchId}`,
        {
          headers: {
            "x-client-id": sessionStorage.getItem("client_id"),
          },
        },
        { withCredentials: true }
      );
      log.debug(response.data.data);
      setLoanData(response.data.data);
    } catch (err) {
      log.debug(err.message);
    }
  };

  const getIndividualLoan = async (items) => {
    log.debug(items);
    setLoanDetails({ ...loanDetails, sdl: items });
    try {
      const response = await Api.get(
        `/loan/getLoan/${items.loan_id}`,
        {
          headers: {
            "x-client-id": sessionStorage.getItem("client_id"),
          },
        },
        { withCredentials: true }
      );
      log.debug("res:", response.data.data[0]);
      const loanData = response.data.data[0];
      setLoanDetails({ ...loanDetails, loanData });
      const goldIds = loanDetails.gold_ids || [];
      const customerId = loanDetails.customer_id;
      const loanId = loanDetails.loan_id;

      log.sensitive("loandeatilsL", loanDetails);
      let totalGolds = await Promise.all(
        goldIds.map(async (items) => {
          const goldResponse = await Api.get(
            `/gold/getGold/${items.gold_id}`,
            {
              headers: {
                Authorization: `Bearer ${sessionStorage.getItem(
                  "access_token"
                )}`,
                "x-client-id": sessionStorage.getItem("client_id"),
              },
            },
            { withCredentials: true }
          );
          return goldResponse.data.data;
        })
      );
      log.debug(totalGolds);
      const customerResponse = await Api.get(
        `/customer/getCustomer/${customerId}`,
        {
          headers: {
            "x-client-id": sessionStorage.getItem("client_id"),
          },
        },
        { withCredentials: true }
      );
      const customer = customerResponse.data.data;

      const documentResponse = await Api.get(
        `/document/getAllDocumentByLoanId/${loanId}`,
        {
          headers: {
            "x-client-id": sessionStorage.getItem("client_id"),
          },
        },
        { withCredentials: true }
      );
      const document = documentResponse.data.data;
      log.debug(document);

      setFormData((prevFormData) => ({
        ...prevFormData,
        loan_id: loanDetails.loan_id,
        goldDetails: totalGolds,
        customer: customer,
        loan_type: loanDetails.loan_type || "NEW", // ✅ ADD
        nominee_aadhar: loanDetails.nominee_aadhar,
        nominee_name: loanDetails.nominee_name,
        nominee_relation: loanDetails.nominee_relation,
        goldItem: 0,
        totalAppraisedValue: loanDetails.appraised_value || 0,
        totalGoldWeight: 0,
        loanTenure: loanDetails.loan_tenure,
        loanAmount: loanDetails.loan_amount,
        interest: loanDetails.interest_rate,
        payType: loanDetails.payment_type,
        loan_date: new Date(loanDetails.loan_date),
        appraiser_fee: loanDetails.appraiser_fee,
        document_charges: loanDetails.document_charges,
        reference: loanDetails.referral_from,
        uploadedDocuments: document,
        gold_rate: 0,
      }));
      setUploadedFiles(document);
      setSelectedCard(loanDetails.payment_type);

      if (Array.isArray(customer) && customer.length > 0) {
        setSelectedCustomer(customer[0]);
      } else {
        console.error("Customer data is empty or not an array");
      }
    } catch (err) {
      log.debug(err.message);
    }
  };

  const handleAddCustomer = async (item) => {
    if (item) {
      setFormData({
        ...formData,
        customer: [item],
      });
      const response = await Api.get(
        `loan/getLoanAndBranchByCustomerIdAndTenantId/${item.tenant_id}/${item.customer_id}`
      );
      log.debug(response);
      if (response.success) {
        setCustomerLoanHistory(response.data);
      }
    }
    if (isAadharActive === true) handleToggle1();
    if (isActive === true) handleToggle();
  };

  const validateNomineeAadhar = async (e) => {
    if (formData?.customer[0].aadhar_card_number === e.target.value) {
      toast.warning("Customer and Nominee Aadharnumber is Same");
      return;
    }
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;

    if (value === "addNew") {
      setIsModalOpen(true);
      return;
    }

    // validation
    if (name === "nominee_name" && !/^[A-Za-z ]*$/.test(value)) return;
    if (
      name === "nominee_aadhar" &&
      (!/^[0-9]*$/.test(value) || value.length > 12)
    )
      return;

    if (editMode) {
      // ✏️ UPDATE customer[0]
      setFormData((prev) => ({
        ...prev,
        customer: [
          {
            ...prev.customer[0],
            [name]: value,
          },
        ],
      }));
    } else {
      // 🆕 UPDATE normal formData
      setFormData((prev) => ({
        ...prev,
        [name]: value,
      }));
    }
  };

  const handleToggle = () => {
    setIsActive(!isActive);
  };

  const handleToggle1 = () => {
    setIsAadharActive(!isAadharActive);
  };

  const handleToggle2 = () => {
    setIsLoan(!isLoan);
  };

  useEffect(() => {
    if (user?.branchId === null) {
      getAllCustomers();
    } else {
      getCustomersByTenantIdAndBranchId();
    }
  }, [sessionStorage.getItem("branch_id")]);

  useEffect(() => {
    getAllLoanByTenantIdBranchId();
  }, [isLoan]);

  const filteredCustomerList = searchQuery
    ? customerData.filter((item) => item.phone_number.includes(searchQuery))
    : customerData;

  const filteredAadharCustomerList = searchAadharQuery
    ? customerData.filter((item) =>
        item.aadhar_card_number.includes(searchAadharQuery)
      )
    : customerData;

  const filteredLoanList = searchLoanQuery
    ? loanData.filter((item) =>
        item.loan_id.toString().includes(searchLoanQuery)
      )
    : loanData;

  const [modalOpenPhone, setModalOpenPhone] = useState(false);
  const [modalOpenAadhar, setModalOpenAadhar] = useState(false);

  const CustomerSearchModalPhone = React.memo(
    ({
      isOpen,
      onClose,
      searchQuery,
      setSearchQuery,
      filteredCustomerList,
      setSelectedCustomer,
      handleAddCustomer,
    }) => {
      if (!isOpen) return null;

      return (
        <div className="modal-overlay">
          <div className="modal-content1">
            <h3>Enter Mobile Number</h3>

            <button
              className="close-btn"
              onClick={onClose}
              aria-label="Close modal"
            >
              ×
            </button>

            <div className="search-customer">
              <input
                className="customer-search-box"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by phone number"
                type="text"
              />
            </div>

            <ul className="customer-number">
              {filteredCustomerList?.map((item) => {
                const photoUrl = item?.customer_photo
                  ? `${import.meta.env.VITE_PHOTO_URL}/${item.customer_photo}`
                  : "/default-user.png";

                return (
                  <li
                    key={item.customer_id}
                    className="customer-number-each"
                    onClick={() => {
                      setSelectedCustomer(item);
                      handleAddCustomer(item);
                      onClose();
                    }}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "10px",
                    }}
                  >
                    <img
                      src={photoUrl}
                      alt="Customer"
                      style={{
                        width: "40px",
                        height: "40px",
                        borderRadius: "50%",
                        objectFit: "cover",
                      }}
                    />

                    <div>
                      <div style={{ fontWeight: "600" }}>{item.full_name}</div>
                      <div>{item.phone_number}</div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      );
    }
  );

  const CustomerSearchModalAadhar = React.memo(
    ({
      isOpen,
      onClose,
      searchAadharQuery,
      setSearchAadharQuery,
      filteredAadharCustomerList,
      setSelectedCustomer,
      handleAddCustomer,
    }) => {
      if (!isOpen) return null;

      return (
        <div className="modal-overlay">
          <div className="modal-content1">
            <h3>Enter Aadhaar Number</h3>

            <button
              className="close-btn"
              onClick={onClose}
              aria-label="Close modal"
            >
              ×
            </button>

            <div className="search-customer">
              <input
                className="customer-search-box"
                value={searchAadharQuery}
                onChange={(e) => setSearchAadharQuery(e.target.value)}
                placeholder="Search by Aadhaar number"
                type="text"
              />
            </div>

            <ul className="customer-number">
              {filteredAadharCustomerList?.map((item) => {
                const photoUrl = item?.customer_photo
                  ? `${import.meta.env.VITE_PHOTO_URL}/${item.customer_photo}`
                  : "/default-user.png";

                return (
                  <li
                    key={item.customer_id}
                    className="customer-number-each"
                    onClick={() => {
                      setSelectedCustomer(item);
                      handleAddCustomer(item);
                      onClose();
                    }}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "10px",
                    }}
                  >
                    <img
                      src={photoUrl}
                      alt="Customer"
                      style={{
                        width: "40px",
                        height: "40px",
                        borderRadius: "50%",
                        objectFit: "cover",
                      }}
                    />

                    <div>
                      <div style={{ fontWeight: "600" }}>{item.full_name}</div>
                      <div>{item.aadhar_card_number}</div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      );
    }
  );

  const filteredLoanIds =
    selectedCustomer && loanIds
      ? loanIds.filter(
          (l) =>
            Number(l.customer_id) === Number(selectedCustomer.customer_id) &&
            l.loan_status?.toUpperCase() === "C"
        )
      : [];

  log.sensitive("filteredLoanIds:", filteredLoanIds, selectedCustomer, loanIds);

  return (
    <>
      <DynamicModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Add New Relation"
        label1="Relation"
        label2="Reference Relation"
        onSubmit={handleModalSubmit}
      />

      <form className="customer-select-form">
        <div className="customer-select-header">
          <p className="step-head-label">Customer</p>

          <div className="customer-select-grps">
            {!editMode && (
              <div className="customer-select-grp">
                <div
                  className="customer-select"
                  onClick={() => setModalOpenPhone(true)}
                >
                  <span className="phone-number-label">Phone Number</span>
                </div>
                <CustomerSearchModalPhone
                  isOpen={modalOpenPhone}
                  onClose={() => setModalOpenPhone(false)}
                  searchQuery={searchQuery} // ✅ Pass as props
                  setSearchQuery={setSearchQuery} // ✅ Pass as props
                  filteredCustomerList={filteredCustomerList} // ✅ Ensure this is defined
                  setSelectedCustomer={setSelectedCustomer}
                  handleAddCustomer={handleAddCustomer}
                />
              </div>
            )}
            {!editMode && (
              <div className="customer-select-grp">
                <div
                  className="customer-select"
                  onClick={() => setModalOpenAadhar(true)}
                >
                  <span className="phone-number-label">Aadhaar Number</span>
                </div>

                <CustomerSearchModalAadhar
                  isOpen={modalOpenAadhar}
                  onClose={() => setModalOpenAadhar(false)}
                  searchAadharQuery={searchAadharQuery}
                  setSearchAadharQuery={setSearchAadharQuery}
                  filteredAadharCustomerList={filteredAadharCustomerList}
                  setSelectedCustomer={setSelectedCustomer}
                  handleAddCustomer={handleAddCustomer}
                />
              </div>
            )}

            {editMode && (
              <div className="customer-select-grp">
                <div
                  className="customer-select"
                  {...clickable(handleToggle2, "Select customer")}
                >
                  <span className="phone-number-label">Load Id</span>
                  <i class="bi bi-caret-down-fill"></i>
                </div>
                <div
                  className="customer-search-content"
                  style={{ display: isLoan ? "block" : "none" }}
                >
                  <div className="search-customer">
                    <input
                      className="customer-search-box"
                      value={searchLoanQuery}
                      onChange={(e) => {
                        setSearchLoanQuery(e.target.value);
                      }}
                      placeholder="Search"
                      type="text"
                    ></input>
                  </div>
                  <ul className="customer-number">
                    {filteredLoanList.map((items) => {
                      return (
                        <li
                          className="customer-number-each"
                          onClick={() => {
                            log.debug("sld:", items);
                            // setLoanDetails(items)
                            handleToggle2();
                            getIndividualLoan(items);
                          }}
                        >
                          {items.loan_id}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="customer-select-field-grp">
          <div classNameName="customer-select-fields">
            <label className="Labels">
              First Name <span>*</span>
            </label>
            <br></br>
            <input
              type="text"
              name="first_name"
              readOnly
              value={
                formData?.customer?.[0]?.first_name
                  ? formData.customer?.[0]?.first_name
                  : selectedCustomer
                  ? selectedCustomer.first_name
                  : ""
              }
              className="customer-select-field"
            ></input>
          </div>
          <div classNameName="customer-select-fields">
            <label className="Labels">
              Last Name <span>*</span>
            </label>
            <br></br>
            <input
              type="text"
              name="last_name"
              readOnly
              value={
                formData?.customer?.[0]?.last_name
                  ? formData.customer?.[0].last_name
                  : selectedCustomer
                  ? selectedCustomer.last_name
                  : ""
              }
              className="customer-select-field"
            ></input>
          </div>
          <div classNameName="customer-select-fields">
            <label className="Labels">
              Date of Birth <span>*</span>
            </label>
            <br></br>
            <input
              type="text"
              name="date_of_birth"
              readOnly
              value={
                formData?.customer?.[0]?.date_of_birth
                  ? formatDate(formData.customer?.[0]?.date_of_birth)
                  : selectedCustomer
                  ? formatDate(selectedCustomer.date_of_birth)
                  : ""
              }
              className="customer-select-field"
            ></input>
          </div>
        </div>

        <div className="customer-select-field-grp">
          <div classNameName="customer-select-fields">
            <label className="Labels">
              Phone Number <span>*</span>
            </label>
            <br></br>
            <input
              type="text"
              name="phone_number"
              readOnly
              value={
                formData?.customer?.[0]?.phone_number
                  ? formData.customer?.[0].phone_number
                  : selectedCustomer
                  ? selectedCustomer.phone_number
                  : ""
              }
              className="customer-select-field"
            ></input>
          </div>
          <div classNameName="customer-select-fields">
            <label className="Labels">
              Id Card Type <span>*</span>
            </label>
            <br></br>
            <input
              type="text"
              name="id_card_type"
              readOnly
              value={"Aadhar Card"}
              className="customer-select-field"
            ></input>
          </div>
          <div classNameName="customer-select-fields">
            <label className="Labels">
              Id Card Number <span>*</span>
            </label>
            <br></br>
            <input
              type="text"
              name="aadhar_card_number"
              readOnly
              value={
                formData?.customer?.[0]?.aadhar_card_number
                  ? formData.customer?.[0].aadhar_card_number
                  : selectedCustomer
                  ? selectedCustomer.aadhar_card_number
                  : ""
              }
              className="customer-select-field"
            ></input>
          </div>
        </div>

        <div className="customer-select-field-lgrp">
          <div classNameName="customer-select-lfields">
            <label className="Labels">
              Address <span>*</span>
            </label>
            <br></br>
            <textarea
              type="text"
              name="address"
              readOnly
              value={
                formData?.customer?.[0]?.address
                  ? formData.customer?.[0].address
                  : selectedCustomer
                  ? selectedCustomer.address
                  : ""
              }
              className="customer-select-lfield"
            ></textarea>
          </div>
        </div>
        <h4 class="text-lg font-semibold text-gray-600 mt-4">
          Nominee Details
        </h4>

        <div
          className="customer-select-field-grp border-3 p-4 "
          style={{
            borderColor: "var(--tertiary-color)",
            borderStyle: "solid",
            borderRadius: "8px",
          }}
        >
          <div classNameName="customer-select-fields">
            <label className="Labels">Nominee Name</label>
            <br></br>
            <input
              type="text"
              name="nominee_name"
              onChange={(e) => handleInputChange(e)}
              value={
                editMode
                  ? formData?.customer?.[0]?.nominee_name || ""
                  : formData?.nominee_name || ""
              }
              className="customer-select-field"
            ></input>
          </div>
          <div classNameName="customer-select-fields">
            <label className="Labels">Relation</label>
            <br></br>
            <select
              className="select-customer-select-field"
              value={
                formData?.nominee_relation
                  ? formData.nominee_relation
                  : selectedCustomer?.customer?.[0]?.nominee_relation
                  ? selectedCustomer.customer?.[0]?.nominee_relation
                  : nomineeRelation?.[0]?.status_type_sub_ref || ""
              }
              name="nominee_relation"
              onChange={handleInputChange}
            >
              {nomineeRelation.map((item, i) => (
                <option key={i} value={item.status_type_sub_ref}>
                  {item.status_type_sub_ref}
                </option>
              ))}
              <option value="addNew">Add New</option>
            </select>
          </div>
          <div classNameName="customer-select-fields">
            <label className="Labels">Nominee Aadhaar Number </label>
            <br></br>
            <input
              type="text"
              name="nominee_aadhar"
              onChange={(e) => handleInputChange(e)}
              onBlur={(e) => validateNomineeAadhar(e)}
              value={
                editMode
                  ? formData?.customer?.[0]?.nominee_aadhar || ""
                  : formData?.nominee_aadhar || ""
              }
              className="customer-select-field"
            ></input>
          </div>
        </div>

        <h4 className="text-lg font-semibold text-gray-600 mt-4">Loan Type</h4>

        <div
          className="customer-select-field-grp border-3 p-4"
          style={{
            borderColor: "var(--tertiary-color)",
            borderStyle: "solid",
            borderRadius: "8px",
          }}
        >
          <div className="customer-select-fields">
            <label className="Labels">Loan Type</label>
            <br />
            <select
              className="select-customer-select-field"
              name="loan_type"
              value={formData.loan_type || "NEW"}
              onChange={(e) =>
                setFormData((prev) => ({
                  ...prev,
                  loan_type: e.target.value,
                }))
              }
            >
              <option value="NEW">NEW</option>
              <option value="RELOAN">RELOAN</option>
            </select>
          </div>

          {formData.loan_type === "RELOAN" && selectedCustomer && (
            <div className="customer-select-fields">
              <label className="Labels">
                Select Old Loan ID <span>*</span>
              </label>
              <br />
              <select
                className="select-customer-select-field"
                value={formData.old_loan_id || ""}
                required={formData.loan_type === "RELOAN"} // ✅ REQUIRED CONDITION
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    old_loan_id: e.target.value,
                  }))
                }
              >
                <option value="">-- Select Old Loan --</option>

                {filteredLoanIds.map((item, index) => (
                  <option key={index} value={item.loan_id}>
                    {item.business_loan_id}
                  </option>
                ))}
              </select>

              {/* ✅ Optional error UI */}
              {formData.loan_type === "RELOAN" && !formData.old_loan_id && (
                <small style={{ color: "red" }}>
                  Old Loan ID is required for reloan
                </small>
              )}
            </div>
          )}
        </div>
      </form>
    </>
  );
}

export default CustomerInfo;

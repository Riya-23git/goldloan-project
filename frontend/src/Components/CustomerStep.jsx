import React, { useState, useMemo, useEffect, useContext } from "react";
import "../Styles/CustomerStep.css";
import Api from "../api/api";
import UserContext from "../Context/UserContext";
import User from "../svg/user-circle.svg";

/**
 * ============================================================================
 * CustomerStep — new UI (mockup implementation)
 * ============================================================================
 *
 * A drop-in replacement for Components/CustomerInfo.jsx, rendered only when the
 * `newUI` flag is on (see Pages/GoldLoanForm.jsx). The legacy component is left
 * completely untouched so this can be switched off instantly.
 *
 * DATA CONTRACT — identical to the legacy step, so nothing downstream changes:
 *   fields: first_name, last_name, date_of_birth, phone_number,
 *           id_card_type, aadhar_card_number, address,
 *           nominee_name, nominee_relation, nominee_aadhar
 *   In editMode those live under formData.customer[0]; otherwise on formData
 *   directly. Both shapes are handled here, exactly as the legacy step does.
 *
 * WHAT'S NEW vs the legacy step:
 *   1. A real "Find Existing Customer" card — the two unlabelled floating
 *      buttons became a segmented control + search + result, so duplicates are
 *      caught before anyone retypes a name.
 *   2. Fields grouped into Identity / Nominee cards instead of one flat run.
 *   3. A completion summary rail, so the operator can see what's outstanding.
 *   4. Inline validation messages instead of toasts.
 */
/**
 * Defined at module scope on purpose.
 *
 * When this lived inside CustomerStep, React saw a brand-new component type on
 * every render, so it unmounted and remounted each input — which threw away
 * focus after a single keystroke. Hoisting it keeps the element identity
 * stable across renders.
 */
function Field({ name, label, required, type = "text", value, onChange, error, note, children }) {
  return (
    <div className="cs-field">
      <label htmlFor={`cs-${name}`}>
        {label} {required && <span className="cs-req">*</span>}
      </label>
      {children || (
        <input
          id={`cs-${name}`}
          name={name}
          type={type}
          value={value}
          onChange={onChange}
          autoComplete="off"
          className={error ? "cs-invalid" : ""}
          aria-describedby={error ? `cs-${name}-err` : undefined}
        />
      )}
      {error && <p className="cs-err" id={`cs-${name}-err`}>{error}</p>}
      {note && !error && <p className="cs-note">{note}</p>}
    </div>
  );
}

function CustomerStep({
  formData,
  setFormData,
  errors = {},
  editMode = false,
  onFindCustomer,     // optional async lookup: (mode, term) resolving to a customer
  nomineeRelations,   // optional: string[] from master setup
  idCardTypes,        // optional: string[] from master setup
}) {
  const [query, setQuery] = useState("");
  const [allCustomers, setAllCustomers] = useState([]);
  const [listLoading, setListLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState(null);
  const [searched, setSearched] = useState(false);
  const { user } = useContext(UserContext);
  const [historyModal, setHistoryModal] = useState(false);
  const [selectedHistory, setSelectedHistory] = useState(null);

  const formatDate = (dateInput) => {
    try {
      const date = new Date(dateInput);
      if (Number.isNaN(date.getTime())) return "Invalid Date";
      return new Intl.DateTimeFormat("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      }).format(date).replace(/ /g, " - ");
    } catch {
      return "Invalid Date";
    }
  };

  const handleLoanHistoryDetails = (items) => {
    setSelectedHistory(items);
    setHistoryModal(true);
  };

  // The whole branch list is small enough to hold client-side, which makes
  // filtering instant and lets the field show every customer on focus.
  useEffect(() => {
    if (!user?.tenant_id) return;
    let dead = false;
    (async () => {
      try {
        setListLoading(true);
        const url = user?.branch_id
          ? `/customer/getAllCustomerByTenantIdAndBranchId/${user.tenant_id}/${user.branch_id}`
          : `/customer/getAllCustomerByTenantId/${user.tenant_id}`;
        const res = await Api.get(url, {
          headers: {
            "x-client-id": sessionStorage.getItem("client_id"),
          },
          withCredentials: true,
        });
        const payload = res?.data;
        const list = Array.isArray(payload) ? payload : payload?.data;
        if (!dead && Array.isArray(list)) setAllCustomers(list);
      } catch (e) {
        console.error("Customer list load failed:", e);
      } finally {
        if (!dead) setListLoading(false);
      }
    })();
    return () => { dead = true; };
  }, [user?.tenant_id, user?.branch_id]);

  /**
   * Work out what the operator is typing, so one field serves all three
   * lookups: 10 digits reads as a phone, 12 as an Aadhaar, anything with
   * letters as a name, and a short number as a customer ID.
   */
  const detected = useMemo(() => {
    const t = query.trim();
    if (!t) return null;
    const digits = t.replace(/\D/g, "");
    if (/[A-Za-z]/.test(t)) return "name";
    if (digits.length >= 11) return "aadhaar";
    if (digits.length >= 6) return "phone";
    return "id";
  }, [query]);

  const matches = useMemo(() => {
    const t = query.trim().toLowerCase();
    const digits = t.replace(/\D/g, "");
    const list = allCustomers;
    if (!t) return list.slice(0, 50);           // focus with no query -> show all
    return list
      .filter((c) => {
        const name = `${c.first_name || ""} ${c.last_name || ""}`.toLowerCase();
        const phone = String(c.phone_number || "").replace(/\D/g, "");
        const aadhaar = String(c.aadhar_card_number || "").replace(/\D/g, "");
        const id = String(c.business_customer_id ?? c.customer_id ?? "");
        if (detected === "name") return name.includes(t);
        if (detected === "phone") return phone.includes(digits);
        if (detected === "aadhaar") return aadhaar.includes(digits);
        return id.includes(digits) || phone.includes(digits) || name.includes(t);
      })
      .slice(0, 50);
  }, [query, allCustomers, detected]);

  const authHeaders = () => ({
    headers: {
      "x-client-id": sessionStorage.getItem("client_id"),
    },
    withCredentials: true,
  });

  /**
   * Look a customer up.
   *
   *   aadhaar -> dedicated backend route
   *   id      -> fetch by customer_id
   *   phone   -> the backend has no phone route, so the branch's customer list
   *              is fetched and matched client-side on the last 10 digits.
   *
   * Returns a customer object or null. Never throws to the caller.
   */
  const findCustomer = async (mode, term) => {
    const tenantId = user?.tenant_id;
    const branchId = user?.branch_id;
    if (!tenantId) return null;

    const digits = String(term).replace(/\D/g, "");

    if (mode === "aadhaar") {
      const res = await Api.get(
        `/customer/getCustomerByAadharNumberAndTenantId/${digits}/${tenantId}`,
        authHeaders()
      );
      const d = res?.data?.data;
      return Array.isArray(d) ? d[0] || null : d || null;
    }

    if (mode === "id") {
      const res = await Api.get(`/customer/getCustomer/${digits}`, authHeaders());
      const d = res?.data?.data;
      return Array.isArray(d) ? d[0] || null : d || null;
    }

    // phone
    const res = await Api.get(
      branchId
        ? `/customer/getAllCustomerByTenantIdAndBranchId/${tenantId}/${branchId}`
        : `/customer/getAllCustomerByTenantId/${tenantId}`,
      authHeaders()
    );
    const list = res?.data?.data;
    if (!Array.isArray(list)) return null;
    const tail = digits.slice(-10);
    return (
      list.find(
        (c) => String(c.phone_number || "").replace(/\D/g, "").slice(-10) === tail
      ) || null
    );
  };

  // ---- read/write helpers -------------------------------------------------
  // editMode nests everything under customer[0]; keep both paths working.
  const source = editMode ? formData?.customer?.[0] || {} : formData || {};

  const get = (name) => source?.[name] ?? "";

  const setField = (name, value) => {
    if (editMode) {
      setFormData((prev) => ({
        ...prev,
        customer: [{ ...(prev.customer?.[0] || {}), [name]: value }],
      }));
    } else {
      // The wizard validates step 1 with `formData.customer.length > 0`, and
      // downstream steps read customer[0]. Mirror the flat fields into that
      // array so both shapes stay consistent.
      setFormData((prev) => {
        const next = { ...prev, [name]: value };
        const base = prev.customer?.[0] || {};
        next.customer = [{ ...base, [name]: value }];
        return next;
      });
    }
  };

  // Same field-level validation the legacy step applies, kept verbatim so
  // behaviour does not change between the two UIs.
  const handleChange = (e) => {
    const { name, value } = e.target;
    if (name === "nominee_name" && !/^[A-Za-z ]*$/.test(value)) return;
    if (name === "nominee_aadhar" && (!/^[0-9]*$/.test(value) || value.length > 12)) return;
    if (name === "phone_number" && (!/^[0-9]*$/.test(value) || value.length > 10)) return;
    setField(name, value);
  };

  // ---- completion state ---------------------------------------------------
  const identityDone = useMemo(
    () =>
      ["first_name", "last_name", "date_of_birth", "phone_number", "id_card_type",
       "aadhar_card_number", "address"].every((f) => String(get(f) || "").trim() !== ""),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [source]
  );
  const nomineeDone = useMemo(
    () => String(get("nominee_name") || "").trim() !== "",
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [source]
  );

  const initials = `${String(get("first_name")).charAt(0)}${String(get("last_name")).charAt(0)}`
    .toUpperCase() || "—";

  const maskedId = (() => {
    const v = String(get("aadhar_card_number") || "");
    return v.length > 4 ? `•••• ${v.slice(-4)}` : v || "—";
  })();

  // ---- search -------------------------------------------------------------
  // runSearch/findCustomer were removed with the segmented control: the
  // typeahead filters the already-loaded branch list, so no per-keystroke
  // request is made. The old handler still referenced searchMode, which no
  // longer exists.

  const useResult = () => {
    if (!result) return;
    const fields = [
      "first_name", "last_name", "date_of_birth", "phone_number",
      "id_card_type", "aadhar_card_number", "address",
      "nominee_name", "nominee_relation", "nominee_aadhar",
    ];

    // Customer records store the document type under kyc_type, and the value
    // ("Aadhaar") doesn't match this select's option text ("Aadhar Card"), so
    // the dropdown showed "-- Select --" for a customer who plainly had one.
    const normaliseIdType = (raw) => {
      const t = String(raw || "").toLowerCase();
      if (!t) return "";
      if (t.includes("aadh")) return "Aadhar Card";
      if (t.includes("pan")) return "PAN Card";
      if (t.includes("voter")) return "Voter ID";
      if (t.includes("driv") || t.includes("licence") || t.includes("license"))
        return "Driving Licence";
      if (t.includes("pass")) return "Passport";
      return raw;
    };
    const resolvedIdType = normaliseIdType(
      result.id_card_type || result.kyc_type || result.id_type
    );
    if (editMode) {
      setFormData((prev) => ({
        ...prev,
        customer: [{ ...(prev.customer?.[0] || {}),
          ...Object.fromEntries(fields.map((f) => [f, result[f] ?? ""])),
          id_card_type: resolvedIdType,
          aadhar_card_number:
            result.aadhar_card_number || result.kyc_number || "" }],
      }));
    } else {
      setFormData((prev) => ({
        ...prev,
        ...Object.fromEntries(fields.map((f) => [f, result[f] ?? ""])),
        id_card_type: resolvedIdType,
        aadhar_card_number:
          result.aadhar_card_number || result.kyc_number || "",
        customer_id: result.customer_id ?? prev.customer_id,
        customer: [{ ...(prev.customer?.[0] || {}), ...result }],
      }));
    }
  };

  const relations = Array.isArray(nomineeRelations) && nomineeRelations.length
    ? nomineeRelations
    : ["FATHER", "MOTHER", "SPOUSE", "SON", "DAUGHTER", "BROTHER", "SISTER"];
  const idTypes = Array.isArray(idCardTypes) && idCardTypes.length
    ? idCardTypes
    : ["Aadhar Card", "PAN Card", "Voter ID", "Driving Licence", "Passport"];

  return (
    <div className="cs-wrap">
      <div className="cs-main">
        <div className="cs-page-head">
          <h2>Customer</h2>
          <span className="cs-hint cs-span1">Search first to avoid creating a duplicate.</span>
        </div>

        {/* ---------- Find existing ---------- */}
        <section className="ds-card">
          <header className="ds-card-head">
            <span className="ds-card-title">Find Existing Customer</span>
          </header>
          <div className="ds-card-body">
            <div className="cs-typeahead">
              <div className="cs-ta-input">
                <span className="cs-ta-icon" aria-hidden="true">⌕</span>
                <input
                  aria-label="Search customers by name, phone, Aadhaar or ID"
                  aria-expanded={open}
                  aria-autocomplete="list"
                  placeholder="Search by name, phone, Aadhaar or customer ID…"
                  value={query}
                  onChange={(e) => { setQuery(e.target.value); setOpen(true); }}
                  onFocus={() => setOpen(true)}
                  onBlur={() => setTimeout(() => setOpen(false), 150)}
                />
                {detected && (
                  <span className="cs-ta-tag">
                    {detected === "name" ? "name"
                      : detected === "phone" ? "phone"
                        : detected === "aadhaar" ? "Aadhaar" : "ID"}
                  </span>
                )}
              </div>

              {!open && (
                <p className="cs-ta-help">
                  {listLoading
                    ? "Loading customers…"
                    : allCustomers.length
                      ? `Click to browse all ${allCustomers.length} customers, or type a name, phone, Aadhaar or ID.`
                      : "No customers on this branch yet — fill the form below to create one."}
                </p>
              )}

              {open && (
                <div className="cs-ta-list" role="listbox">
                  {listLoading && <div className="cs-ta-empty">Loading customers…</div>}

                  {!listLoading && matches.length === 0 && (
                    <div className="cs-ta-empty">
                      {allCustomers.length === 0
                        ? "No customers loaded for this branch. Check the branch selection, or fill the form below to create one."
                        : "No match — fill the form below to create a new customer."}
                    </div>
                  )}

                  {!listLoading && matches.length > 0 && (
                    <div className="cs-ta-count">
                      {query.trim()
                        ? `${matches.length} match${matches.length > 1 ? "es" : ""}`
                        : `${matches.length} customer${matches.length > 1 ? "s" : ""} on this branch`}
                    </div>
                  )}

                  {matches.map((c, i) => (
                    <button
                      type="button"
                      role="option"
                      aria-selected="false"
                      className="cs-ta-row"
                      key={c.customer_id ?? i}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => { setResult(c); setOpen(false); setSearched(true); }}
                    >
                      <span className="cs-avatar cs-avatar-sm">
                        {`${String(c.first_name || "?").charAt(0)}${String(c.last_name || "").charAt(0)}`.toUpperCase()}
                      </span>
                      <span className="cs-ta-main">
                        <span className="cs-ta-name">
                          {c.first_name} {c.last_name}
                        </span>
                        <span className="cs-hint">
                          {c.phone_number || "—"}
                          {c.aadhar_card_number
                            ? ` · ${String(c.aadhar_card_number).slice(-4).padStart(8, "•")}`
                            : ""}
                        </span>
                      </span>
                      <span className="cs-ta-id">
                        #{c.business_customer_id ?? c.customer_id}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {result && (
              <div className="cs-result">
                <div className="cs-avatar">
                  {`${String(result.first_name || "").charAt(0)}${String(result.last_name || "").charAt(0)}`.toUpperCase()}
                </div>
                <div className="cs-result-body">
                  <div className="cs-result-name">
                    {result.first_name} {result.last_name}
                  </div>
                  <div className="cs-hint">
                    {result.phone_number} · {result.id_card_type || "ID"} on file
                  </div>
                </div>
                <button type="button" className="cs-btn" onClick={useResult}>
                  Use this customer
                </button>
              </div>
            )}

            {/* {searched && !result && !searching && (
              <p className="cs-note">No match found — fill the form below to create a new customer.</p>
            )} */}
            {searched && !result && (
  <p className="cs-note">No match found — fill the form below to create a new customer.</p>
)}
          </div>
        </section>

        {/* ---------- Identity ---------- */}
        <section className="ds-card">
          <header className="ds-card-head">
            <span className="ds-card-title">Identity</span>
            <span className={`ds-badge ${identityDone ? "ds-badge-ok" : "ds-badge-warn"}`}>
              {identityDone ? "Complete" : "Incomplete"}
            </span>
          </header>
          <div className="ds-card-body">
            <div className="cs-grid">
              <Field name="first_name" label="First Name" required  value={get("first_name")} onChange={handleChange} error={errors?.first_name}/>
              <Field name="last_name" label="Last Name" required  value={get("last_name")} onChange={handleChange} error={errors?.last_name}/>
              <Field name="date_of_birth" label="Date of Birth" required type="date"  value={get("date_of_birth")} onChange={handleChange} error={errors?.date_of_birth}/>
              <Field name="phone_number" label="Phone Number" required  value={get("phone_number")} onChange={handleChange} error={errors?.phone_number}/>
              <Field name="id_card_type" label="ID Type" required value={get("id_card_type")} onChange={handleChange} error={errors?.id_card_type}>
                <select
                  id="cs-id_card_type"
                  name="id_card_type"
                  value={get("id_card_type")}
                  onChange={handleChange}
                >
                  <option value="">-- Select --</option>
                  {idTypes.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </Field>
              <Field
                name="aadhar_card_number"
                label="ID Number"
                required
                note="Must match the document uploaded in step 3."
               value={get("aadhar_card_number")} onChange={handleChange} error={errors?.aadhar_card_number}/>
              <div className="cs-field cs-span-3">
                <label htmlFor="cs-address">Address <span className="cs-req">*</span></label>
                <textarea
                  id="cs-address"
                  name="address"
                  rows={2}
                  value={get("address")}
                  onChange={handleChange}
                />
              </div>
            </div>
          </div>
        </section>

        {/* ---------- Nominee ---------- */}
        <section className="ds-card">
          <header className="ds-card-head">
            <span className="ds-card-title">Nominee</span>
            <span className="cs-hint">Required for pledge release</span>
          </header>
          <div className="ds-card-body">
            <div className="cs-grid">
              <Field name="nominee_name" label="Nominee Name"  value={get("nominee_name")} onChange={handleChange} error={errors?.nominee_name}/>
              <Field name="nominee_relation" label="Relation" value={get("nominee_relation")} onChange={handleChange} error={errors?.nominee_relation}>
                <select
                  id="cs-nominee_relation"
                  name="nominee_relation"
                  value={get("nominee_relation")}
                  onChange={handleChange}
                >
                  <option value="">-- Select --</option>
                  {relations.map((r) => <option key={r} value={r}>{r}</option>)}
                </select>
              </Field>
              <Field name="nominee_aadhar" label="Nominee Aadhaar"  value={get("nominee_aadhar")} onChange={handleChange} error={errors?.nominee_aadhar}/>
            </div>
          </div>
        </section>
      </div>

      {/* ---------- Summary rail ---------- */}
      <aside className="cs-rail">
        <section className="ds-card">
          <header className="ds-card-head">
            <span className="ds-card-title">Customer Summary</span>
          </header>
          <div className="ds-card-body">
            <div className="cs-ident">
              
<div className="cs-ident">
  <img
    className="Customer-Photo cs-summary-photo"
    src={
      formData.customer?.[0]?.customer_photo
        ? `${import.meta.env.VITE_PHOTO_URL}/${formData.customer[0].customer_photo}`
        : User
    }
    alt="Customer"
  />

  <div className="cs-ident-info">
    <div className="cs-result-name">
      {`${get("first_name")} ${get("last_name")}`.trim() ||
        "New customer"}
    </div>

    <div className="cs-hint">
      {editMode ? "Editing" : "New"}
    </div>
  </div>
</div>

            </div>

            <p className="ds-section-title">Completion</p>
            <div className="ds-row">
              <span className="k">Identity</span>
              <span className="v">
                <span className={`ds-badge ${identityDone ? "ds-badge-ok" : "ds-badge-warn"}`}>
                  {identityDone ? "Complete" : "Pending"}
                </span>
              </span>
            </div>
            <div className="ds-row">
              <span className="k">Nominee</span>
              <span className="v">
                <span className={`ds-badge ${nomineeDone ? "ds-badge-ok" : "ds-badge-warn"}`}>
                  {nomineeDone ? "Complete" : "Pending"}
                </span>
              </span>
            </div>

            <p className="ds-section-title" style={{ marginTop: 14 }}>Declared ID</p>
            <div className="ds-row">
              <span className="k">Type</span>
              <span className="v">{get("id_card_type") || "—"}</span>
            </div>
            <div className="ds-row">
              <span className="k">Number</span>
              <span className="v ds-mono">{maskedId}</span>
            </div>
          </div>
        </section>
      </aside>

      {/* {formData.customer?.length > 0 && (
        <div className="CustomerDetailsRightSide">
          <div className="CustomerDetailsRight-Group">
            <div className="CustomerDetailsRight-Header">
              <img
                className="Customer-Photo"
                src={
                  formData.customer[0]?.customer_photo
                    ? `${import.meta.env.VITE_PHOTO_URL}/${formData.customer[0].customer_photo}`
                    : User
                }
                alt="Customer"
              />
              <p className="Customer-Name-Label">
                {formData.customer[0]
                  ? `${formData.customer[0].first_name} ${formData.customer[0].last_name}`
                  : ""}
              </p>
            </div>
          </div>

          {historyModal && selectedHistory && (
            <div className="modal-overlay1">
              <div className="modal-content1">
                <div className="w-100 d-flex justify-content-between">
                  <h2>Loan Details</h2>
                  <button
                    className="close-btn1"
                    onClick={() => setHistoryModal(false)}
                  >
                    X
                  </button>
                </div>
                <p>
                  <strong>Customer Name:</strong>{" "}
                  {selectedHistory.customer_name}
                </p>
                <p>
                  <strong>Branch:</strong>{" "}
                  {selectedHistory.branch_name?.toUpperCase()}
                </p>
                <p>
                  <strong>Loan ID:</strong> {selectedHistory.loan_id}
                </p>
                <p>
                  <strong>Status:</strong> {selectedHistory.loan_status}
                </p>
                <p>
                  <strong>Loan Amount:</strong> ₹{selectedHistory.loan_amount}
                </p>
                {selectedHistory.loan_status !== "P" && (
                  <>
                    <p>
                      <strong>Loan Date:</strong>{" "}
                      {formatDate(selectedHistory.loan_date)}
                    </p>
                    <p>
                      <strong>Loan End Date:</strong>{" "}
                      {formatDate(selectedHistory.loan_end_date)}
                    </p>
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      )} */}
    </div>
  );
}

export default CustomerStep;

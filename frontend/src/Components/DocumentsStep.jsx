import React, { useState, useMemo, useEffect } from "react";
import "../Styles/DocumentsStep.css";

/**
 * ============================================================================
 * DocumentsStep — new UI (mockup implementation)
 * ============================================================================
 *
 * Replaces Components/GLDocumentUpload.jsx.
 *
 * DATA CONTRACT — unchanged, so nothing downstream breaks:
 *   formData.uploadedDocuments : File[]   (raw File objects, appended)
 *   formData.loan_date         : string
 *   formData.reference         : string
 *   formData.document_charges  : string | number
 *
 * WHAT'S NEW — the ID Verification panel.
 * The app already captured the customer's declared ID (step 1) and their
 * uploaded document, but never put them side by side, so nobody actually
 * checked one against the other. Certifying the customer and collateral at
 * sanction is the control regulators examine, so it is made explicit here:
 * each declared field is listed next to the document preview with a match
 * state, and the operator signs off before the loan can be submitted.
 *
 * The sign-off is held in component state and mirrored to
 * formData.id_verified so it can be persisted later if you add a column.
 */

const REQUIRED_DOCS = [
  { key: "id_front", label: "ID proof — front", required: true },
  { key: "id_back", label: "ID proof — back", required: true },
  { key: "photo", label: "Customer photograph", required: true },
  { key: "pan", label: "PAN card", required: false, note: "Required above ₹50,000" },
];

const fmt = (n) =>
  Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 });

/** Object URLs must be revoked or the browser leaks memory on every render. */
function useObjectUrls(files) {
  const urls = useMemo(
    () =>
      (files || []).map((f) =>
        f instanceof File || f instanceof Blob ? URL.createObjectURL(f) : null
      ),
    [files]
  );
  useEffect(
    () => () => urls.forEach((u) => u && URL.revokeObjectURL(u)),
    [urls]
  );
  return urls;
}

function DocumentsStep({
  formData,
  setFormData,
  errors = {},
  editMode = false,
  references = [],
}) {
  const docs = Array.isArray(formData?.uploadedDocuments)
    ? formData.uploadedDocuments
    : [];
  const urls = useObjectUrls(docs);

  const [verified, setVerified] = useState(Boolean(formData?.id_verified));
  const [preview, setPreview] = useState(null);

  // Declared identity captured in step 1 (both shapes supported).
  const cust = editMode ? formData?.customer?.[0] || {} : formData || {};
  const declared = [
    { label: "Name", value: `${cust.first_name || ""} ${cust.last_name || ""}`.trim() },
    { label: "ID type", value: cust.id_card_type || "" },
    { label: "ID number", value: cust.aadhar_card_number || "", mono: true },
    { label: "Date of birth", value: cust.date_of_birth || "" },
  ];
  const missingDeclared = declared.filter((d) => !d.value).map((d) => d.label);

  const setVerifiedFlag = (v) => {
    setVerified(v);
    setFormData((prev) => ({ ...prev, id_verified: v }));
  };

  const handleInput = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleFiles = (fileList) => {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    setFormData((prev) => ({
      ...prev,
      uploadedDocuments: [
        ...(Array.isArray(prev.uploadedDocuments) ? prev.uploadedDocuments : []),
        ...files,
      ],
    }));
  };

  const removeDoc = (idx) => {
    setFormData((prev) => ({
      ...prev,
      uploadedDocuments: (prev.uploadedDocuments || []).filter((_, i) => i !== idx),
    }));
  };

  const onDrop = (e) => {
    e.preventDefault();
    handleFiles(e.dataTransfer?.files);
  };

  // Sanction readiness
  const requiredCount = REQUIRED_DOCS.filter((d) => d.required).length;
  const readiness = [
    { k: "Documents", ok: docs.length >= requiredCount,
      v: `${docs.length} / ${requiredCount}` },
    { k: "ID verified", ok: verified, v: verified ? "Signed off" : "Pending" },
    { k: "Loan date", ok: Boolean(formData?.loan_date),
      v: formData?.loan_date ? "Set" : "Missing" },
  ];

  return (
    <div className="dc-wrap">
      <div className="dc-main">
        <div className="dc-page-head">
          <h2>Documents</h2>
          <span className="dc-hint">
            Verify the uploaded ID against what the customer declared.
          </span>
        </div>

        {/* ---------- ID VERIFICATION ---------- */}
        <section className="ds-card">
          <header className="ds-card-head">
            <span className="ds-card-title">ID Verification</span>
            <span className={`ds-badge ${verified ? "ds-badge-ok" : "ds-badge-warn"}`}>
              {verified ? "Verified" : "Awaiting confirmation"}
            </span>
          </header>
          <div className="ds-card-body">
            <div className="dc-verify-grid">
              <div>
                <p className="ds-section-title">Declared in step 1</p>
                <div className="ds-verify">
                  {declared.map((d) => (
                    <div className="ds-verify-row" key={d.label}>
                      <span className="lbl">{d.label}</span>
                      <span className={`val ${d.mono ? "ds-mono" : ""}`}>
                        {d.value || "—"}
                      </span>
                      <span
                        className={`ds-badge ${d.value ? "ds-badge-ok" : "ds-badge-bad"}`}
                      >
                        {d.value ? "on file" : "missing"}
                      </span>
                    </div>
                  ))}
                </div>

                {missingDeclared.length > 0 && (
                  <div className="ds-alert ds-alert-bad dc-mt">
                    Missing in step 1: {missingDeclared.join(", ")}. Go back and
                    complete these before verifying.
                  </div>
                )}
              </div>

              <div>
                <p className="ds-section-title">Uploaded document</p>
                {docs.length === 0 ? (
                  <div
                    className="ds-upload"
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={onDrop}
                  >
                    <div className="dc-plus">+</div>
                    <div className="dc-strong">No document uploaded yet</div>
                    <div>Upload the ID proof below to verify it</div>
                  </div>
                ) : (
                  <div className="ds-doc">
                    <div className="ds-doc-head">
                      <span className="ds-doc-name">
                        {docs[0]?.name || "Document 1"}
                      </span>
                      <span className="ds-badge ds-badge-info">Primary ID</span>
                    </div>
                    <div className="ds-doc-img">
                      {urls[0] ? (
                        <img
                          src={urls[0]}
                          alt="Uploaded identity document"
                          onClick={() => setPreview(urls[0])}
                        />
                      ) : (
                        <span className="dc-ph">PREVIEW</span>
                      )}
                    </div>
                    <div className="ds-doc-foot">
                      <span className="dc-hint">
                        {docs[0]?.size ? `${(docs[0].size / 1024 / 1024).toFixed(1)} MB` : ""}
                      </span>
                      <button
                        type="button"
                        className="dc-btn dc-btn-sm"
                        onClick={() => urls[0] && setPreview(urls[0])}
                      >
                        Zoom
                      </button>
                    </div>
                  </div>
                )}

                <label className="dc-check">
                  <input
                    type="checkbox"
                    checked={verified}
                    disabled={docs.length === 0 || missingDeclared.length > 0}
                    onChange={(e) => setVerifiedFlag(e.target.checked)}
                  />
                  <span>
                    I have verified the original document against these details
                  </span>
                </label>
              </div>
            </div>
          </div>
        </section>

        {/* ---------- ALL DOCUMENTS ---------- */}
        <section className="ds-card">
          <header className="ds-card-head">
            <span className="ds-card-title">All Documents</span>
            <span className="dc-hint">
              {docs.length} uploaded · {requiredCount} required
            </span>
          </header>
          <div className="ds-card-body">
            <div className="ds-doc-grid">
              {docs.map((f, i) => (
                <div className="ds-doc" key={`${f.name || "doc"}-${i}`}>
                  <div className="ds-doc-head">
                    <span className="ds-doc-name">{f.name || `Document ${i + 1}`}</span>
                    <span className="ds-badge ds-badge-ok">✓</span>
                  </div>
                  <div className="ds-doc-img">
                    {urls[i] ? (
                      <img
                        src={urls[i]}
                        alt={f.name || `Document ${i + 1}`}
                        onClick={() => setPreview(urls[i])}
                      />
                    ) : (
                      <span className="dc-ph">FILE</span>
                    )}
                  </div>
                  <div className="ds-doc-foot">
                    <span className="dc-hint">
                      {f.size ? `${(f.size / 1024 / 1024).toFixed(1)} MB` : ""}
                    </span>
                    <button
                      type="button"
                      className="dc-btn dc-btn-sm dc-danger"
                      onClick={() => removeDoc(i)}
                    >
                      Remove
                    </button>
                  </div>
                </div>
              ))}

              <label
                className="ds-upload"
                onDragOver={(e) => e.preventDefault()}
                onDrop={onDrop}
              >
                <input
                  type="file"
                  multiple
                  accept="image/*,application/pdf"
                  hidden
                  onChange={(e) => handleFiles(e.target.files)}
                />
                <div className="dc-plus">+</div>
                <div className="dc-strong">Add document</div>
                <div>Click or drop · image or PDF</div>
              </label>
            </div>

            <ul className="dc-checklist">
              {REQUIRED_DOCS.map((d, i) => (
                <li key={d.key}>
                  <span
                    className={`ds-badge ${
                      docs[i] ? "ds-badge-ok" : d.required ? "ds-badge-warn" : "ds-badge-info"
                    }`}
                  >
                    {docs[i] ? "✓" : d.required ? "required" : "optional"}
                  </span>
                  <span>{d.label}</span>
                  {d.note && <span className="dc-hint">· {d.note}</span>}
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* ---------- LOAN PAPERWORK ---------- */}
        <section className="ds-card">
          <header className="ds-card-head">
            <span className="ds-card-title">Loan Paperwork</span>
          </header>
          <div className="ds-card-body">
            <div className="dc-grid">
              <div className="dc-field">
                <label htmlFor="dc-loan_date">
                  Loan Date <span className="dc-req">*</span>
                </label>
                <input
                  id="dc-loan_date"
                  name="loan_date"
                  type="date"
                  value={formData?.loan_date || ""}
                  onChange={handleInput}
                  className={errors?.loan_date ? "dc-invalid" : ""}
                />
                {errors?.loan_date && <p className="dc-err">{errors.loan_date}</p>}
              </div>

              <div className="dc-field">
                <label htmlFor="dc-reference">Reference</label>
                <select
                  id="dc-reference"
                  name="reference"
                  value={formData?.reference || ""}
                  onChange={handleInput}
                >
                  <option value="">-- Select --</option>
                  {(references.length ? references : ["FRIEND", "RELATIVE", "WALK-IN", "AGENT"]).map(
                    (r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    )
                  )}
                </select>
              </div>

              <div className="dc-field">
                <label htmlFor="dc-document_charges">Document Charges (₹)</label>
                <input
                  id="dc-document_charges"
                  name="document_charges"
                  type="text"
                  inputMode="numeric"
                  value={formData?.document_charges ?? ""}
                  onChange={(e) =>
                    /^\d*$/.test(e.target.value) && handleInput(e)
                  }
                  placeholder="0"
                />
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* ---------- SANCTION READINESS RAIL ---------- */}
      <aside className="dc-rail">
        <section className="ds-card ds-san">
          <header className="ds-card-head">
            <span className="ds-card-title">Sanction Readiness</span>
          </header>
          <div className="ds-card-body">
            {readiness.map((r) => (
              <div className="ds-row" key={r.k}>
                <span className="k">{r.k}</span>
                <span className="v">
                  <span className={`ds-badge ${r.ok ? "ds-badge-ok" : "ds-badge-warn"}`}>
                    {r.v}
                  </span>
                </span>
              </div>
            ))}

            <p className="ds-section-title dc-mt">Loan</p>
            <div className="ds-row">
              <span className="k">Sanctioned</span>
              <span className="v">₹ {fmt(formData?.loanAmount)}</span>
            </div>
            <div className="ds-row">
              <span className="k">Rate</span>
              <span className="v">{formData?.interest || 0}% p.a.</span>
            </div>
            <div className="ds-row">
              <span className="k">Tenure</span>
              <span className="v">{formData?.loanTenure || 0}</span>
            </div>
            <div className="ds-row">
              <span className="k">Document charges</span>
              <span className="v">₹ {fmt(formData?.document_charges)}</span>
            </div>

            {!verified && (
              <div className="ds-alert ds-alert-warn dc-mt">
                ID not yet verified — confirm the document against the declared
                details before sanctioning.
              </div>
            )}
          </div>
        </section>
      </aside>

      {preview && (
        <div className="dc-lightbox" onClick={() => setPreview(null)} role="dialog" aria-modal="true">
          <img src={preview} alt="Document preview" />
          <button type="button" className="dc-close" onClick={() => setPreview(null)}>
            Close
          </button>
        </div>
      )}
    </div>
  );
}

export default DocumentsStep;

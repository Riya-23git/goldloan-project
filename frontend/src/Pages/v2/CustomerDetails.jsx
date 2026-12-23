/**
 * ============================================================================
 * CUSTOMER DETAILS
 * ============================================================================
 *
 * Rewrite of Pages/CustomerDetails.jsx (1,357 lines → this).
 *
 * The size difference is almost entirely ListScreen: the old file carried its
 * own search box, its own table markup, its own sort handling and no
 * pagination at all. This is the first page to demonstrate that pattern, and
 * the same shape covers UserDetails, BranchDetails, GoldLoanDetails and
 * Payments.
 *
 * A note on the columns: `first_name` and `last_name` are separate in the
 * schema. The old UI referenced `customer_name`, which does not exist as a
 * column — the backend was concatenating it in SQL. The paged endpoint does
 * the same, so the column below is safe, but be aware the field is derived.
 */

import React, { useState } from "react";
import { useNavigate } from "react-router-dom";

import { Page, Button, Pill, Money, Modal, Note, Actions } from "../Components/ui";
import ListScreen from "../Components/ui/ListScreen";

import MenuBar from "../Components/MenuBar";
import Header from "../Components/Header";

const KYC_TONE = {
  VERIFIED: "credit",
  PENDING: "warn",
  REJECTED: "debit",
};

const LOAN_STATE = {
  O:  { label: "Open",           tone: "info" },
  C:  { label: "Closed",         tone: "neutral" },
  FP: { label: "Fully paid",     tone: "credit" },
  PC: { label: "Partly closed",  tone: "warn" },
  FC: { label: "Force closed",   tone: "debit" },
  B:  { label: "Blacklisted",    tone: "debit" },
};

export default function CustomerDetails() {
  const navigate = useNavigate();
  const [preview, setPreview] = useState(null);

  const columns = [
    {
      key: "customer_code",
      header: "Code",
      width: "110px",
      render: (c) => <span className="num">{c.customer_code || c.business_customer_id || "—"}</span>,
    },
    {
      key: "name",
      header: "Customer",
      render: (c) => (
        <span className="cust-name">
          {[c.first_name, c.last_name].filter(Boolean).join(" ") || "—"}
        </span>
      ),
    },
    {
      key: "phone_number",
      header: "Phone",
      render: (c) => <span className="num">{c.phone_number || "—"}</span>,
    },
    {
      key: "kyc_status",
      header: "KYC",
      render: (c) => (
        <Pill tone={KYC_TONE[c.kyc_status] || "neutral"}>
          {c.kyc_status || "Pending"}
        </Pill>
      ),
    },
    {
      key: "loan_status",
      header: "Loans",
      render: (c) => {
        const s = LOAN_STATE[c.loan_status];
        return s ? <Pill tone={s.tone}>{s.label}</Pill> : <span className="ui-hint">—</span>;
      },
    },
  ];

  return (
    <>
      <Header />
      <div className="app-body">
        <MenuBar />
        <Page
          title="Customers"
          actions={
            <Button variant="primary" onClick={() => navigate("/CustomerForm")}>
              New customer
            </Button>
          }
        >
          <ListScreen
            endpoint="/customers"
            title="All customers"
            searchPlaceholder="Name, phone or code"
            sort="created_at"
            columns={columns}
            rowKey={(c) => c.customer_id}
            onRowClick={(c) => setPreview(c)}
            empty="No customers on record for this branch yet."
          />

          <Modal
            open={!!preview}
            onClose={() => setPreview(null)}
            title={preview ? [preview.first_name, preview.last_name].filter(Boolean).join(" ") : ""}
            footer={
              <>
                <Button variant="ghost" onClick={() => setPreview(null)}>Close</Button>
                <Button
                  variant="secondary"
                  onClick={() =>
                    navigate("/CustomerForm", { state: { customer_id: preview.customer_id } })
                  }
                >
                  Edit
                </Button>
                <Button
                  variant="primary"
                  onClick={() =>
                    navigate("/GoldLoanForm", { state: { customer_id: preview.customer_id } })
                  }
                >
                  New loan
                </Button>
              </>
            }
          >
            {preview && (
              <dl className="cust-preview">
                <div><dt>Code</dt><dd className="num">{preview.customer_code || "—"}</dd></div>
                <div><dt>Phone</dt><dd className="num">{preview.phone_number || "—"}</dd></div>
                <div><dt>Email</dt><dd>{preview.email || "—"}</dd></div>
                <div>
                  <dt>KYC</dt>
                  <dd>
                    <Pill tone={KYC_TONE[preview.kyc_status] || "neutral"}>
                      {preview.kyc_status || "Pending"}
                    </Pill>
                  </dd>
                </div>
                <div className="is-wide">
                  <dt>Address</dt>
                  <dd>
                    {[preview.address, preview.city, preview.district, preview.state, preview.pincode]
                      .filter(Boolean).join(", ") || "—"}
                  </dd>
                </div>
              </dl>
            )}

            {preview?.kyc_status !== "VERIFIED" && (
              <Note tone="warn" title="KYC is not verified.">
                A loan cannot be approved for this customer until their identity
                documents are verified.
              </Note>
            )}
          </Modal>
        </Page>
      </div>
    </>
  );
}

/**
 * ============================================================================
 * REGISTERS — user, branch and payment lists
 * ============================================================================
 *
 * Three screens in one file because they are the same screen: a paged,
 * searchable register with a different column set. Combined they replace
 * roughly 2,600 lines of near-duplicate code.
 *
 * They live together deliberately. When the fourth register is needed, the
 * temptation is to copy the closest existing file and edit it — which is how
 * the original app ended up with five list screens that had drifted apart.
 * Keeping them adjacent makes the duplication visible and the shared pattern
 * obvious.
 *
 * If any one of these grows past ~120 lines it has earned its own file.
 */

import React, { useState } from "react";
import { useNavigate } from "react-router-dom";

import {
  Page, Button, Pill, Money, Segmented,
} from "../Components/ui";
import ListScreen from "../Components/ui/ListScreen";

import MenuBar from "../Components/MenuBar";
import Header from "../Components/Header";

const Shell = ({ children }) => (
  <>
    <Header />
    <div className="app-body">
      <MenuBar />
      {children}
    </div>
  </>
);

const formatDate = (d) => {
  if (!d) return "—";
  const date = new Date(d);
  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
};

/* ===========================================================================
   USERS
   ===========================================================================
   Note the columns: `first_name` and `last_name` are separate in the schema.
   The old UI referenced `full_name`, which does not exist as a column — the
   query that used it would have thrown ER_BAD_FIELD_ERROR.
   =========================================================================== */

const ROLE_TONE = {
  DEV: "info", ADMIN: "debit", MANAGER: "warn",
  OPERATOR: "neutral", APPRAISER: "neutral", STAFF: "neutral",
};

export function UserDetails() {
  const navigate = useNavigate();

  return (
    <Shell>
      <Page
        title="Users"
        actions={
          <Button variant="primary" onClick={() => navigate("/UserForm")}>
            New user
          </Button>
        }
      >
        <ListScreen
          endpoint="/user"
          title="Staff accounts"
          searchPlaceholder="Name or username"
          sort="created_at"
          rowKey={(u) => u.user_id}
          onRowClick={(u) => navigate("/UserForm", { state: { user_id: u.user_id } })}
          empty="No staff accounts for this branch yet."
          columns={[
            {
              key: "name",
              header: "Name",
              render: (u) =>
                [u.first_name, u.last_name].filter(Boolean).join(" ") || u.username || "—",
            },
            {
              key: "username",
              header: "Username",
              render: (u) => <span className="num">{u.username}</span>,
            },
            {
              key: "role",
              header: "Role",
              render: (u) => (
                <Pill tone={ROLE_TONE[u.role] || "neutral"}>{u.role || "—"}</Pill>
              ),
            },
            {
              key: "phone_number",
              header: "Phone",
              render: (u) => <span className="num">{u.phone_number || "—"}</span>,
            },
            {
              key: "status",
              header: "Status",
              render: (u) =>
                u.status === "A"
                  ? <Pill tone="credit">Active</Pill>
                  : <Pill tone="neutral">Inactive</Pill>,
            },
            {
              key: "last_login",
              header: "Last seen",
              render: (u) => formatDate(u.last_login),
            },
          ]}
        />
      </Page>
    </Shell>
  );
}

/* ===========================================================================
   BRANCHES
   =========================================================================== */

export function BranchDetails() {
  const navigate = useNavigate();

  return (
    <Shell>
      <Page
        title="Branches"
        actions={
          <Button variant="primary" onClick={() => navigate("/BranchForm")}>
            New branch
          </Button>
        }
      >
        <ListScreen
          endpoint="/branch"
          title="All branches"
          searchPlaceholder="Name or code"
          sort="branch_name"
          order="ASC"
          rowKey={(b) => b.branch_id}
          onRowClick={(b) => navigate("/BranchForm", { state: { branch_id: b.branch_id } })}
          empty="No branches configured yet."
          columns={[
            {
              key: "branch_code",
              header: "Code",
              width: "100px",
              render: (b) => <span className="num">{b.branch_code || "—"}</span>,
            },
            { key: "branch_name", header: "Branch" },
            {
              key: "city",
              header: "Location",
              render: (b) => [b.city, b.state].filter(Boolean).join(", ") || "—",
            },
            {
              key: "phone",
              header: "Phone",
              render: (b) => <span className="num">{b.phone || "—"}</span>,
            },
            { key: "email", header: "Email" },
          ]}
        />
      </Page>
    </Shell>
  );
}

/* ===========================================================================
   PAYMENTS
   ===========================================================================
   The collection register. Read-only by design: a payment is corrected by a
   reversal, not by editing the row. Editing a receipt after the fact breaks
   the reconciliation against the physical book.
   =========================================================================== */

const MODES = [
  { value: "", label: "All" },
  { value: "CASH", label: "Cash" },
  { value: "UPI", label: "UPI" },
  { value: "BANK", label: "Bank" },
];

export function Payments() {
  const [mode, setMode] = useState("");

  return (
    <Shell>
      <Page title="Payments" subtitle="Collections recorded at this branch">
        <div className="loans-filter">
          <Segmented
            name="payment_mode_filter"
            label="Filter by payment mode"
            value={mode}
            onChange={setMode}
            options={MODES}
          />
        </div>

        <ListScreen
          endpoint="/payment"
          title="Collection register"
          searchPlaceholder="Receipt number or borrower"
          sort="collection_date"
          params={mode ? { payment_mode: mode } : {}}
          rowKey={(p) => p.payment_id}
          empty="No payments collected yet."
          columns={[
            {
              key: "receipt_number",
              header: "Receipt",
              render: (p) => <span className="num loan-ref">{p.receipt_number}</span>,
            },
            {
              key: "collection_date",
              header: "Collected",
              render: (p) => formatDate(p.collection_date),
            },
            { key: "customer_name", header: "Borrower" },
            { key: "payment_mode", header: "Mode" },
            {
              key: "due_amount",
              header: "Interest",
              align: "right",
              render: (p) => <Money value={p.due_amount} symbol={false} size="sm" />,
            },
            {
              key: "od_amount",
              header: "Overdue",
              align: "right",
              render: (p) => <Money value={p.od_amount} symbol={false} size="sm" />,
            },
            {
              key: "total",
              header: "Total",
              align: "right",
              render: (p) => <Money value={p.total} symbol={false} />,
            },
          ]}
        />
      </Page>
    </Shell>
  );
}

export default { UserDetails, BranchDetails, Payments };

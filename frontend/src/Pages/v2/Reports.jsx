/**
 * ============================================================================
 * REPORTS
 * ============================================================================
 *
 * Rewrite of Pages/Reports.jsx (750 lines).
 *
 * Six reports — upcoming instalments, overdue, upcoming closures, loan status,
 * income, expense — which in the old code were six near-identical blocks with
 * their own fetch, their own table markup and their own export button.
 *
 * They are now one component driven by a definition table. Adding a seventh
 * report is a dozen lines of configuration rather than another 120-line block.
 *
 * ── ON EXPORT ─────────────────────────────────────────────────────────────
 *   The old screen built XLSX in the browser with SheetJS, which meant it
 *   could only export the rows already fetched — and since nothing paginated,
 *   "export" quietly meant "export whatever happened to be loaded".
 *
 *   Export now asks the server for the file. That is the only way the figures
 *   in a spreadsheet a manager sends to head office can be trusted to match
 *   the ledger.
 */

import React, { useState } from "react";
import { useParams, useNavigate } from "react-router-dom";

import Api from "../api/api";
import { toast } from "../utils/toast";
import { useSubmitGuard } from "../utils/useSubmitGuard";

import {
  Page, Panel, Button, Actions, Money, Field, Input, Grid, Note, LoanStatus, Pill,
} from "../Components/ui";
import ListScreen from "../Components/ui/ListScreen";

import MenuBar from "../Components/MenuBar";
import Header from "../Components/Header";

/* ---------------------------------------------------------------------------
   Report definitions
   ---------------------------------------------------------------------------
   Everything that differs between the six reports lives here. If you find
   yourself adding an `if (report.key === ...)` below, add a field to the
   definition instead.
   --------------------------------------------------------------------------- */
const money = (key) => ({
  key, align: "right",
  render: (r) => <Money value={r[key]} symbol={false} size="sm" />,
});

const date = (key) => ({
  key,
  render: (r) => {
    const d = new Date(r[key]);
    return Number.isNaN(d.getTime())
      ? "—"
      : d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
  },
});

const REPORTS = {
  "upcoming-emi": {
    title: "Upcoming instalments",
    blurb: "Loans with an instalment falling due in the selected window.",
    endpoint: "/loan/reports/upcoming-emi",
    dateRange: true,
    columns: [
      { key: "packet_number_code", header: "Loan" },
      { key: "customer_name", header: "Borrower" },
      { ...date("next_due_date"), header: "Due" },
      { ...money("monthly_due"), header: "Instalment" },
      { key: "phone_number", header: "Phone" },
    ],
  },

  overdue: {
    title: "Overdue loans",
    blurb: "Loans past their due date. Interest continues to accrue daily.",
    endpoint: "/loan/reports/overdue",
    tone: "debit",
    columns: [
      { key: "packet_number_code", header: "Loan" },
      { key: "customer_name", header: "Borrower" },
      { ...date("next_due_date"), header: "Was due" },
      { key: "days_overdue", header: "Days", align: "right" },
      { ...money("due_amount"), header: "Interest" },
      { ...money("od_amount"), header: "Overdue" },
      { key: "phone_number", header: "Phone" },
    ],
  },

  closure: {
    title: "Upcoming closures",
    blurb: "Loans reaching the end of their tenure.",
    endpoint: "/loan/reports/upcoming-closure",
    dateRange: true,
    columns: [
      { key: "packet_number_code", header: "Loan" },
      { key: "customer_name", header: "Borrower" },
      { ...date("tenure_end_date"), header: "Matures" },
      { ...money("loan_amount"), header: "Advanced" },
      { ...money("outstanding"), header: "Outstanding" },
    ],
  },

  "loan-status": {
    title: "Loan status",
    blurb: "Every loan and its current state.",
    endpoint: "/loans",
    columns: [
      { key: "packet_number_code", header: "Loan" },
      { key: "customer_name", header: "Borrower" },
      { ...money("loan_amount"), header: "Advanced" },
      { ...date("loan_date"), header: "Raised" },
      { key: "loan_status", header: "Status", render: (r) => <LoanStatus status={r.loan_status} /> },
    ],
  },

  income: {
    title: "Income",
    blurb: "Interest, overdue charges and fees collected.",
    endpoint: "/loan/reports/income",
    dateRange: true,
    tone: "credit",
    columns: [
      { ...date("collection_date"), header: "Date" },
      { key: "receipt_number", header: "Receipt" },
      { ...money("due_amount"), header: "Interest" },
      { ...money("od_amount"), header: "Overdue" },
      { ...money("other_amount"), header: "Fees" },
      { ...money("total"), header: "Total" },
    ],
  },

  expense: {
    title: "Expense",
    blurb: "Amounts paid out from this branch.",
    endpoint: "/loan/reports/expense",
    dateRange: true,
    columns: [
      { ...date("transaction_date"), header: "Date" },
      { key: "particular", header: "Particular" },
      { key: "ledger_name", header: "Ledger" },
      { ...money("amount"), header: "Amount" },
    ],
  },
};

const firstOfMonth = () => {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), 1).toISOString().slice(0, 10);
};
const today = () => new Date().toISOString().slice(0, 10);

/* ---------------------------------------------------------------------------
   Page
   --------------------------------------------------------------------------- */
export default function Reports() {
  const { reportKey = "upcoming-emi" } = useParams();
  const navigate = useNavigate();
  const { guard, isSubmitting } = useSubmitGuard();

  const [from, setFrom] = useState(firstOfMonth());
  const [to, setTo] = useState(today());

  const report = REPORTS[reportKey];

  const exportFile = guard(async () => {
    try {
      const res = await Api.get(`${report.endpoint}/export`, {
        params: report.dateRange ? { from, to } : {},
        responseType: "blob",
      });
      const url = URL.createObjectURL(new Blob([res.data]));
      const a = document.createElement("a");
      a.href = url;
      a.download = `${reportKey}-${today()}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      toast.fromError(err, "Could not export this report");
    }
  });

  if (!report) {
    return (
      <Shell>
        <Page title="Reports">
          <Note tone="debit" title="No such report.">
            Choose one from the menu.
          </Note>
        </Page>
      </Shell>
    );
  }

  return (
    <Shell>
      <Page
        title={report.title}
        subtitle={report.blurb}
        actions={
          <Button variant="secondary" busy={isSubmitting} busyLabel="Preparing" onClick={exportFile}>
            Export
          </Button>
        }
      >
        <nav className="rep-tabs" aria-label="Reports">
          {Object.entries(REPORTS).map(([key, r]) => (
            <button
              key={key}
              type="button"
              className={key === reportKey ? "is-current" : ""}
              aria-current={key === reportKey ? "page" : undefined}
              onClick={() => navigate(`/Reports/${key}`)}
            >
              {r.title}
            </button>
          ))}
        </nav>

        {report.dateRange && (
          <Panel title="Period">
            <Grid cols={3}>
              <Field label="From">
                {(a) => (
                  <Input {...a} type="date" className="num" value={from}
                    onChange={(e) => setFrom(e.target.value)} />
                )}
              </Field>
              <Field label="To">
                {(a) => (
                  <Input {...a} type="date" className="num" value={to} max={today()}
                    onChange={(e) => setTo(e.target.value)} />
                )}
              </Field>
            </Grid>
          </Panel>
        )}

        <ListScreen
          key={reportKey}
          endpoint={report.endpoint}
          title={report.title}
          searchPlaceholder="Borrower or loan number"
          params={report.dateRange ? { from, to } : {}}
          columns={report.columns}
          rowKey={(r) => r.loan_id ?? r.payment_id ?? r.id ?? JSON.stringify(r).slice(0, 40)}
          empty="Nothing in this period."
        />

        <Note tone="neutral">
          Exports are generated by the server from the full result set, not
          from the rows shown on this page.
        </Note>
      </Page>
    </Shell>
  );
}

const Shell = ({ children }) => (
  <>
    <Header />
    <div className="app-body">
      <MenuBar />
      {children}
    </div>
  </>
);

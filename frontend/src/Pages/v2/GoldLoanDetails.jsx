/**
 * ============================================================================
 * GOLD LOAN DETAILS
 * ============================================================================
 *
 * Rewrite of Pages/GoldLoanDetails.jsx (2,140 lines).
 *
 * The loan register: every loan for the branch, with a detail view and the
 * actions that follow from it — take a payment, renew, view the bill.
 *
 * WHAT CHANGED
 *
 *   Paginated. The old screen fetched every loan for the branch and rendered
 *   all of them. Invisible at 186 loans, a locked tab at 20,000
 *   (weak-point #21).
 *
 *   Status filtering moved to the server. The old screen pulled everything
 *   and filtered in JavaScript, so "show me overdue loans" searched only what
 *   had already been fetched.
 *
 *   The detail view leads with the assay. What the gold is and what it is
 *   worth is the first thing a clerk needs when a customer walks in with a
 *   query — not the loan id.
 *
 *   Actions are gated by state, not hidden. A closed loan cannot take a
 *   payment; the button is disabled with a reason rather than absent, so the
 *   clerk isn't left wondering where it went.
 *
 * DATA CONTRACT
 *   GET /v1/loans?status=&page=&search=    paged register
 *   GET /v1/loans/:loan_id                 full particulars
 */

import React, { useState } from "react";
import { useNavigate } from "react-router-dom";

import Api from "../api/api";
import { toast } from "../utils/toast";

import {
  Page, Panel, Money, Stat, Button, Grid, Segmented,
  Modal, Note, Loading, LoanStatus, Actions,
} from "../Components/ui";
import ListScreen from "../Components/ui/ListScreen";
import AssayStrip from "../Components/ui/AssayStrip";

import MenuBar from "../Components/MenuBar";
import Header from "../Components/Header";

const FILTERS = [
  { value: "",   label: "All" },
  { value: "P",  label: "Pending" },
  { value: "A",  label: "Active" },
  { value: "O",  label: "Overdue" },
  { value: "C",  label: "Closed" },
];

/* ---------------------------------------------------------------------------
   Detail drawer
   --------------------------------------------------------------------------- */
function LoanDetail({ loanId, onClose }) {
  const navigate = useNavigate();
  const [loan, setLoan] = useState(null);
  const [loading, setLoading] = useState(true);

  React.useEffect(() => {
    if (!loanId) return undefined;
    let cancelled = false;
    setLoading(true);
    (async () => {
      try {
        const { data } = await Api.get(`/loans/${loanId}`);
        if (!cancelled) setLoan(data?.data ?? null);
      } catch (err) {
        if (!cancelled) toast.fromError(err, "Could not load this loan");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [loanId]);

  const status = String(loan?.loan_status || "").toUpperCase();
  const isOpen = status === "A" || status === "O";
  const isClosed = status === "C";

  return (
    <Modal
      open={!!loanId}
      onClose={onClose}
      title={loan ? `Loan ${loan.packet_number_code || loan.business_loan_id}` : "Loan"}
      width={760}
      footer={
        loan && (
          <>
            <Button variant="ghost" onClick={onClose}>Close</Button>
            <Button
              variant="secondary"
              disabled={!isOpen}
              title={!isOpen ? "Only an active loan can be renewed" : undefined}
              onClick={() => navigate("/LoanRenewal", { state: { loan_id: loan.loan_id } })}
            >
              Renew
            </Button>
            <Button
              variant="primary"
              disabled={!isOpen}
              title={
                isClosed ? "This loan is closed"
                : status === "P" ? "This loan is not yet approved"
                : undefined
              }
              onClick={() => navigate("/LoanPayment", { state: { loan_id: loan.loan_id } })}
            >
              Take payment
            </Button>
          </>
        )
      }
    >
      {loading ? (
        <Loading rows={4} />
      ) : !loan ? (
        <Note tone="debit">This loan could not be loaded.</Note>
      ) : (
        <>
          <AssayStrip
            grossWeight={loan.gross_weight}
            stoneWeight={Number(loan.stone_weight || 0) + Number(loan.slack || 0)}
            netWeight={loan.net_weight}
            purityKarat={loan.purity}
            ratePerGram={loan.gold_rate}
            appraisedValue={loan.appraised_value}
            loanAmount={loan.loan_amount}
            appliedLtv={loan.applied_ltv}
            cappedBy={loan.capped_by}
            maxLoanAmount={loan.max_loan_amount}
          />

          <div style={{ marginTop: "var(--s4)" }}>
            <Grid cols={3}>
              <Stat label="Borrower">{loan.customer_name || "—"}</Stat>
              <Stat label="Phone"><span className="num">{loan.phone_number || "—"}</span></Stat>
              <Stat label="Status"><LoanStatus status={loan.loan_status} /></Stat>

              <Stat label="Advanced"><Money value={loan.loan_amount} /></Stat>
              <Stat label="Repaid"><Money value={loan.principle_payamount} tone="credit" /></Stat>
              <Stat label="Outstanding">
                <Money
                  value={Number(loan.loan_amount || 0) - Number(loan.principle_payamount || 0)}
                  tone="debit"
                />
              </Stat>

              <Stat label="Rate">{loan.interest_rate}% p.a.</Stat>
              <Stat label="Raised">{formatDate(loan.loan_date)}</Stat>
              <Stat label="Next due">{formatDate(loan.next_due_date)}</Stat>
            </Grid>
          </div>

          {status === "O" && (
            <Note tone="debit" title="This loan is overdue.">
              Interest continues to accrue daily and an overdue charge applies.
            </Note>
          )}
          {status === "P" && (
            <Note tone="warn" title="Awaiting approval.">
              No money has been released against this gold yet.
            </Note>
          )}
        </>
      )}
    </Modal>
  );
}

/* ---------------------------------------------------------------------------
   Page
   --------------------------------------------------------------------------- */
export default function GoldLoanDetails() {
  const navigate = useNavigate();
  const [status, setStatus] = useState("");
  const [openId, setOpenId] = useState(null);

  const columns = [
    {
      key: "packet",
      header: "Loan",
      render: (l) => (
        <span className="num loan-ref">{l.packet_number_code || l.business_loan_id}</span>
      ),
    },
    { key: "customer_name", header: "Borrower" },
    {
      key: "loan_amount",
      header: "Advanced",
      align: "right",
      render: (l) => <Money value={l.loan_amount} symbol={false} size="sm" />,
    },
    {
      key: "outstanding",
      header: "Outstanding",
      align: "right",
      render: (l) => (
        <Money
          value={Number(l.loan_amount || 0) - Number(l.principle_payamount || 0)}
          symbol={false}
          size="sm"
        />
      ),
    },
    {
      key: "next_due_date",
      header: "Next due",
      render: (l) => formatDate(l.next_due_date),
    },
    {
      key: "loan_status",
      header: "Status",
      render: (l) => <LoanStatus status={l.loan_status} />,
    },
  ];

  return (
    <>
      <Header />
      <div className="app-body">
        <MenuBar />
        <Page
          title="Loans"
          actions={
            <Button variant="primary" onClick={() => navigate("/GoldLoanForm")}>
              New loan
            </Button>
          }
        >
          <div className="loans-filter">
            <Segmented
              name="loan_status_filter"
              label="Filter by status"
              value={status}
              onChange={setStatus}
              options={FILTERS}
            />
          </div>

          <ListScreen
            endpoint="/loans"
            title="Loan register"
            searchPlaceholder="Packet number or borrower"
            sort="loan_date"
            params={status ? { status } : {}}
            columns={columns}
            rowKey={(l) => l.loan_id}
            onRowClick={(l) => setOpenId(l.loan_id)}
            empty={
              status
                ? "No loans with this status."
                : "No loans raised at this branch yet."
            }
          />

          <LoanDetail loanId={openId} onClose={() => setOpenId(null)} />
        </Page>
      </div>
    </>
  );
}

/* --------------------------------------------------------------------------- */

const formatDate = (d) => {
  if (!d) return "—";
  const date = new Date(d);
  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
};

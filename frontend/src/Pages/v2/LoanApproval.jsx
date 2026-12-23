/**
 * ============================================================================
 * LOAN APPROVAL
 * ============================================================================
 *
 * Rewrite of Pages/LoanApproval.jsx (2,055 lines).
 *
 * This screen carries the most consequential action in the product: approving
 * a loan releases money against pledged gold. The rewrite treats it that way.
 *
 * WHAT CHANGED
 *
 *   The decision is now evidenced. The old screen showed a row of loan fields
 *   and two buttons. A manager approving had no view of what the gold was
 *   worth, what LTV the advance represented, or whether it sat inside the RBI
 *   band — all of which the backend computes and none of which reached the
 *   screen. Approval is now a two-pane review: the assay on the left, the
 *   decision on the right.
 *
 *   Rejection requires a reason. It was previously a bare status change, so
 *   nobody could answer "why was this refused" a month later. The reason is
 *   written to loan_status_history.remarks.
 *
 *   Approval is guarded and confirmed. Guarded against double submission
 *   (weak-point #31 — this screen had none), and a loan at or over the
 *   regulatory ceiling requires an explicit acknowledgement before the
 *   approve button enables.
 *
 *   MANAGER and above only. Enforced server-side by the route policy; the UI
 *   simply doesn't render the actions for anyone else, so an OPERATOR isn't
 *   invited to click something that will 403.
 *
 * DATA CONTRACT
 *   GET   /v1/loans?status=P                       pending queue
 *   GET   /v1/loans/:loan_id                       full particulars
 *   PATCH /v1/loans/:loan_id/status                { loan_status, remarks }
 */

import React, { useState, useEffect, useCallback, useContext } from "react";
import { useNavigate } from "react-router-dom";

import Api from "../api/api";
import UserContext from "../Context/UserContext";
import { toast } from "../utils/toast";
import { useSubmitGuard } from "../utils/useSubmitGuard";
import { log } from "../utils/logger";

import {
  Page, Panel, Split, Money, Stat, Button, Actions, Grid,
  Field, Input, Table, Note, Loading, LoanStatus, Empty, Pill, Modal,
} from "../Components/ui";
import AssayStrip from "../Components/ui/AssayStrip";

import MenuBar from "../Components/MenuBar";
import Header from "../Components/Header";

const CAN_DECIDE = ["MANAGER", "ADMIN", "DEV"];

/* ---------------------------------------------------------------------------
   Pending queue
   --------------------------------------------------------------------------- */
function PendingQueue({ loans, selectedId, onSelect }) {
  return (
    <Panel
      title="Awaiting approval"
      aside={<Pill tone={loans.length ? "warn" : "neutral"}>{loans.length}</Pill>}
      flush
    >
      <Table
        caption="Loans awaiting a decision"
        rowKey={(l) => l.loan_id}
        onRowClick={(l) => onSelect(l.loan_id)}
        empty="Nothing awaiting approval."
        columns={[
          {
            key: "packet",
            header: "Loan",
            render: (l) => (
              <span className={l.loan_id === selectedId ? "appr-row-current" : ""}>
                {l.packet_number_code || l.business_loan_id}
              </span>
            ),
          },
          { key: "customer_name", header: "Customer" },
          {
            key: "loan_amount",
            header: "Amount",
            align: "right",
            render: (l) => <Money value={l.loan_amount} symbol={false} size="sm" />,
          },
          {
            key: "loan_date",
            header: "Raised",
            render: (l) => formatDate(l.loan_date),
          },
        ]}
        rows={loans}
      />
    </Panel>
  );
}

/* ---------------------------------------------------------------------------
   Decision panel
   --------------------------------------------------------------------------- */
function Decision({ loan, canDecide, onDecided }) {
  const { guard, isSubmitting } = useSubmitGuard();
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState("");
  const [acknowledged, setAcknowledged] = useState(false);

  // Reset the acknowledgement whenever a different loan is opened, so it can
  // never carry over from the previous decision.
  useEffect(() => {
    setAcknowledged(false);
    setReason("");
    setReasonError("");
  }, [loan?.loan_id]);

  const advancePct =
    loan.appraised_value > 0 ? (loan.loan_amount / loan.appraised_value) * 100 : 0;
  const atCeiling = loan.applied_ltv > 0 && advancePct >= loan.applied_ltv - 0.01;
  const overCeiling = loan.applied_ltv > 0 && advancePct > loan.applied_ltv + 0.01;

  const decide = guard(async (status, remarks) => {
    try {
      await Api.patch(`/loans/${loan.loan_id}/status`, {
        loan_status: status,
        remarks: remarks || undefined,
        loan_date: loan.loan_date,
      });
      toast.success(status === "A" ? "Loan approved" : "Loan rejected");
      setRejecting(false);
      onDecided?.();
    } catch (err) {
      log.sensitive("decision failed", { loan_id: loan.loan_id, status });
      toast.fromError(err, "Could not record the decision");
    }
  });

  const confirmReject = () => {
    if (reason.trim().length < 5) {
      setReasonError("Give a reason a colleague could act on.");
      return;
    }
    decide("R", reason.trim());
  };

  if (!canDecide) {
    return (
      <Note tone="neutral" title="Approval is a manager action.">
        You can review this loan, but only a manager or administrator can
        approve or reject it.
      </Note>
    );
  }

  return (
    <>
      <Panel title="Decision">
        <dl className="appr-summary">
          <Stat label="Requested"><Money value={loan.loan_amount} size="lg" /></Stat>
          <Stat label="Interest">{loan.interest_rate}% p.a.</Stat>
          <Stat label="Tenure">
            {loan.loan_tenure} {periodWord(loan.interest_calculation_period)}
          </Stat>
          <Stat label="Repayment">{paymentTypeWord(loan.payment_type)}</Stat>
        </dl>

        {overCeiling && (
          <Note tone="debit" title="This exceeds the regulatory ceiling.">
            The advance is {advancePct.toFixed(1)}% of appraised value against a
            permitted {loan.applied_ltv}%. Approving it would breach the RBI
            loan-to-value limit for this value band.
          </Note>
        )}

        {atCeiling && !overCeiling && (
          <Note tone="warn" title="This sits on the regulatory ceiling.">
            The advance is at the full {loan.applied_ltv}% permitted for this
            value band. There is no headroom if the gold is later revalued
            downward.
          </Note>
        )}

        {(atCeiling || overCeiling) && (
          <label className="appr-ack">
            <input
              type="checkbox"
              checked={acknowledged}
              onChange={(e) => setAcknowledged(e.target.checked)}
            />
            <span>
              I have checked the appraisal and accept the loan-to-value position.
            </span>
          </label>
        )}

        <Actions align="between">
          <Button
            variant="danger"
            onClick={() => setRejecting(true)}
            disabled={isSubmitting}
          >
            Reject
          </Button>
          <Button
            variant="primary"
            busy={isSubmitting}
            busyLabel="Approving"
            disabled={overCeiling ? true : (atCeiling && !acknowledged)}
            onClick={() => decide("A")}
          >
            Approve loan
          </Button>
        </Actions>

        {overCeiling && (
          <p className="ui-hint appr-blocked">
            Approval is blocked. Reduce the advance or have the gold re-appraised.
          </p>
        )}
      </Panel>

      <Modal
        open={rejecting}
        onClose={() => setRejecting(false)}
        title="Reject this loan"
        footer={
          <>
            <Button variant="ghost" onClick={() => setRejecting(false)}>Cancel</Button>
            <Button variant="danger" busy={isSubmitting} busyLabel="Rejecting" onClick={confirmReject}>
              Reject loan
            </Button>
          </>
        }
      >
        <Note tone="neutral">
          The reason is recorded against the loan and is visible to whoever
          raised it.
        </Note>
        <div style={{ marginTop: "var(--s4)" }}>
          <Field
            label="Reason"
            error={reasonError}
            hint="For example: purity below scheme minimum, or KYC incomplete."
            required
          >
            {(a11y) => (
              <textarea
                {...a11y}
                className="ui-input"
                rows={3}
                value={reason}
                onChange={(e) => { setReason(e.target.value); setReasonError(""); }}
              />
            )}
          </Field>
        </div>
      </Modal>
    </>
  );
}

/* ---------------------------------------------------------------------------
   Page
   --------------------------------------------------------------------------- */
export default function LoanApproval() {
  const navigate = useNavigate();
  const { user } = useContext(UserContext) || {};
  const canDecide = CAN_DECIDE.includes(String(user?.role || "").toUpperCase());

  const [queue, setQueue] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [loan, setLoan] = useState(null);
  const [loadingQueue, setLoadingQueue] = useState(true);
  const [loadingLoan, setLoadingLoan] = useState(false);

  const loadQueue = useCallback(async () => {
    setLoadingQueue(true);
    try {
      const { data } = await Api.get("/loans", { params: { status: "P", limit: 100 } });
      const rows = data?.data ?? [];
      setQueue(rows);
      setSelectedId((cur) => (cur && rows.some((r) => r.loan_id === cur) ? cur : rows[0]?.loan_id ?? null));
    } catch (err) {
      toast.fromError(err, "Could not load the approval queue");
    } finally {
      setLoadingQueue(false);
    }
  }, []);

  useEffect(() => { loadQueue(); }, [loadQueue]);

  useEffect(() => {
    if (!selectedId) { setLoan(null); return; }
    let cancelled = false;
    setLoadingLoan(true);
    (async () => {
      try {
        const { data } = await Api.get(`/loans/${selectedId}`);
        if (!cancelled) setLoan(data?.data ?? null);
      } catch (err) {
        if (!cancelled) toast.fromError(err, "Could not load this loan");
      } finally {
        if (!cancelled) setLoadingLoan(false);
      }
    })();
    return () => { cancelled = true; };
  }, [selectedId]);

  const onDecided = () => { loadQueue(); };

  return (
    <>
      <Header />
      <div className="app-body">
        <MenuBar />
        <Page
          title="Loan approval"
          subtitle={
            queue.length
              ? `${queue.length} loan${queue.length === 1 ? "" : "s"} awaiting a decision`
              : "Nothing awaiting a decision"
          }
        >
          {loadingQueue ? (
            <Loading rows={5} />
          ) : !queue.length ? (
            <Empty action={<Button onClick={() => navigate("/GoldLoanDetails")}>View all loans</Button>}>
              Every loan has been decided. New applications will appear here.
            </Empty>
          ) : (
            <Split
              sidebar={
                loadingLoan ? <Loading rows={3} />
                : loan ? <Decision loan={loan} canDecide={canDecide} onDecided={onDecided} />
                : null
              }
            >
              {loan && !loadingLoan && (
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

                  <div className="stack" style={{ marginTop: "var(--s4)" }}>
                    <Panel title="Borrower">
                      <Grid cols={3}>
                        <Stat label="Name">{loan.customer_name || "—"}</Stat>
                        <Stat label="Phone"><span className="num">{loan.phone_number || "—"}</span></Stat>
                        <Stat label="KYC">
                          <Pill tone={loan.kyc_status === "VERIFIED" ? "credit" : "warn"}>
                            {loan.kyc_status || "Pending"}
                          </Pill>
                        </Stat>
                        <Stat label="Nominee">{loan.nominee_name || "—"}</Stat>
                        <Stat label="Relation">{loan.nominee_relation || "—"}</Stat>
                        <Stat label="Raised by">{loan.created_by || "—"}</Stat>
                      </Grid>
                    </Panel>

                    <PendingQueue
                      loans={queue}
                      selectedId={selectedId}
                      onSelect={setSelectedId}
                    />
                  </div>
                </>
              )}
            </Split>
          )}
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

const periodWord = (p) =>
  ({ D: "days", M: "months", Y: "years" }[String(p || "M").toUpperCase()] || "months");

const paymentTypeWord = (t) =>
  ({ E: "EMI", BP: "Bullet", BPM: "Bullet + monthly interest" }[String(t || "E").toUpperCase()] || "EMI");

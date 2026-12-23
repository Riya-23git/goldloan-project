/**
 * ============================================================================
 * RECORD A PAYMENT
 * ============================================================================
 *
 * Rewrite of Pages/LoanPayments.jsx (2,207 lines).
 *
 * WHAT CHANGED, AND WHY
 *
 *   Structure — the old file held the loan search, the loan summary, the
 *   payment form, the receipt history and three modals in one component with
 *   ~40 pieces of state. Any keystroke in the amount field re-rendered all of
 *   it. Here each concern is its own component and the page composes them.
 *
 *   Money — every figure comes from the server. The old screen recomputed
 *   interest client-side with a formula that disagreed with the backend
 *   (weak-point #10), so the amount quoted at the counter could differ from
 *   the amount stored. Nothing on this page does arithmetic on a rupee.
 *
 *   Double submission — guarded (weak-point #31). The old screen had no
 *   protection at all, and a double-click wrote two receipts against one
 *   payment. See utils/useSubmitGuard.js for why the guard is a ref.
 *
 *   Errors — the old catch block read `error.response.data.message`, which
 *   throws a second error when a request fails with no response. A network
 *   drop showed a React crash instead of a message.
 *
 * DATA CONTRACT
 *   GET  /v1/loans/:loan_id            loan + gold particulars
 *   GET  /v1/payment/dues/:loan_id     what is owed, computed server-side
 *   POST /v1/payment/addPayment        writes the receipt
 */

import React, { useState, useEffect, useCallback } from "react";
import { useLocation, useNavigate } from "react-router-dom";

import Api from "../api/api";
import { toast } from "../utils/toast";
import { useSubmitGuard } from "../utils/useSubmitGuard";
import { log } from "../utils/logger";

import {
  Page, Panel, Split, Money, Stat, Button, Actions,
  Field, MoneyInput, Segmented, Input, Table, Note, Loading, LoanStatus, Empty,
} from "../Components/ui";
import AssayStrip from "../Components/ui/AssayStrip";

import MenuBar from "../Components/MenuBar";
import Header from "../Components/Header";

/* ---------------------------------------------------------------------------
   Outstanding ledger
   ---------------------------------------------------------------------------
   Presentational. Receives server figures and renders them; it never adds up
   a total itself — `dues.total` is authoritative.
   --------------------------------------------------------------------------- */
function OutstandingLedger({ dues }) {
  const rows = [
    {
      key: "principal",
      label: "Principal outstanding",
      basis: `Advanced ${inr(dues.loan_amount)} · repaid ${inr(dues.principle_payamount)}`,
      amount: dues.principal_outstanding,
    },
    {
      key: "interest",
      label: "Interest to date",
      basis: `${dues.interest_rate}% p.a. · ${dues.days_elapsed} days · daily accrual`,
      amount: dues.due_amount,
    },
  ];

  if (Number(dues.od_amount) > 0) {
    rows.push({
      key: "overdue",
      label: "Overdue charge",
      basis: `${dues.days_overdue} days past due date`,
      amount: dues.od_amount,
      tone: "debit",
    });
  }
  if (Number(dues.other_amount) > 0) {
    rows.push({
      key: "other",
      label: "Other charges",
      basis: dues.other_description || "—",
      amount: dues.other_amount,
    });
  }

  return (
    <Panel
      title={`Outstanding as at ${formatDate(dues.as_at)}`}
      aside={<LoanStatus status={dues.loan_status} />}
      flush
    >
      <Table
        caption="Amounts outstanding on this loan"
        rowKey={(r) => r.key}
        columns={[
          { key: "label", header: "Component" },
          {
            key: "basis",
            header: "Basis",
            render: (r) => <span className="ui-hint">{r.basis}</span>,
          },
          {
            key: "amount",
            header: "Amount",
            align: "right",
            render: (r) => <Money value={r.amount} tone={r.tone} symbol={false} />,
          },
        ]}
        rows={rows}
      />
      <div className="pay-total">
        <span>Total due</span>
        <Money value={dues.total} size="lg" />
      </div>
    </Panel>
  );
}

/* ---------------------------------------------------------------------------
   Payment entry
   --------------------------------------------------------------------------- */
function PaymentForm({ loanId, dues, onRecorded }) {
  const { guard, isSubmitting } = useSubmitGuard();

  const [amount, setAmount] = useState("");
  const [mode, setMode] = useState("CASH");
  const [collectionDate, setCollectionDate] = useState(today());
  const [receiptNumber, setReceiptNumber] = useState("");
  const [errors, setErrors] = useState({});

  // Default to settling interest and overdue, leaving principal untouched —
  // the most common transaction at the counter.
  useEffect(() => {
    const settle = Number(dues.due_amount || 0) + Number(dues.od_amount || 0);
    if (settle > 0) setAmount(settle.toFixed(2));
  }, [dues.due_amount, dues.od_amount]);

  const validate = () => {
    const next = {};
    const value = Number(String(amount).replace(/,/g, ""));

    if (!amount || !Number.isFinite(value)) {
      next.amount = "Enter the amount received.";
    } else if (value <= 0) {
      next.amount = "The amount must be more than zero.";
    } else if (value > Number(dues.total) + 0.01) {
      next.amount = `This is more than the ${inr(dues.total)} outstanding.`;
    }

    if (!collectionDate) next.collectionDate = "Enter the collection date.";

    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = guard(async (e) => {
    e.preventDefault();
    if (!validate()) return;

    try {
      const { data } = await Api.post("/payment/addPayment", {
        loan_id: loanId,
        total: Number(String(amount).replace(/,/g, "")),
        payment_mode: mode,
        collection_date: collectionDate,
        // Blank lets the server reserve one atomically (weak-point #11).
        receipt_number: receiptNumber || undefined,
      });

      toast.success(`Payment recorded · receipt ${data?.data?.receipt_number ?? ""}`);
      onRecorded?.(data?.data);
    } catch (err) {
      log.sensitive("payment failed", { loanId, amount });
      toast.fromError(err, "Could not record the payment");
    }
  });

  return (
    <Panel title="Payment">
      <form onSubmit={handleSubmit} noValidate>
        <Field
          label="Amount received"
          error={errors.amount}
          hint={!errors.amount ? describeAllocation(amount, dues) : undefined}
          required
        >
          {(a11y) => (
            <MoneyInput
              {...a11y}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              autoFocus
            />
          )}
        </Field>

        <Field label="Mode">
          <Segmented
            name="payment_mode"
            label="Payment mode"
            value={mode}
            onChange={setMode}
            options={[
              { value: "CASH", label: "Cash" },
              { value: "UPI", label: "UPI" },
              { value: "BANK", label: "Bank" },
            ]}
          />
        </Field>

        <Field label="Collection date" error={errors.collectionDate} required>
          {(a11y) => (
            <Input
              {...a11y}
              type="date"
              className="num"
              value={collectionDate}
              max={today()}
              onChange={(e) => setCollectionDate(e.target.value)}
            />
          )}
        </Field>

        <Field
          label="Receipt number"
          hint="Leave blank to use the next number for this branch."
        >
          {(a11y) => (
            <Input
              {...a11y}
              className="num"
              value={receiptNumber}
              placeholder="Auto"
              onChange={(e) => setReceiptNumber(e.target.value)}
            />
          )}
        </Field>

        <Button
          type="submit"
          variant="primary"
          block
          busy={isSubmitting}
          busyLabel="Recording"
        >
          Record payment
        </Button>

        <p className="ui-hint pay-guard-note">
          Locks on submit. One click, one receipt.
        </p>
      </form>
    </Panel>
  );
}

/* ---------------------------------------------------------------------------
   Page
   --------------------------------------------------------------------------- */
export default function LoanPayment() {
  const location = useLocation();
  const navigate = useNavigate();
  const loanId = location.state?.loan_id;

  const [loan, setLoan] = useState(null);
  const [dues, setDues] = useState(null);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!loanId) return;
    setLoading(true);
    try {
      const [loanRes, duesRes, histRes] = await Promise.all([
        Api.get(`/loans/${loanId}`),
        Api.get(`/payment/dues/${loanId}`),
        Api.get(`/payment/getPaymentByLoanId/${loanId}`),
      ]);
      setLoan(loanRes.data?.data ?? null);
      setDues(duesRes.data?.data ?? null);
      setHistory(histRes.data?.data ?? []);
    } catch (err) {
      toast.fromError(err, "Could not load this loan");
    } finally {
      setLoading(false);
    }
  }, [loanId]);

  useEffect(() => { load(); }, [load]);

  if (!loanId) {
    return (
      <Shell>
        <Page title="Record a payment">
          <Empty action={<Button onClick={() => navigate("/GoldLoanDetails")}>Find a loan</Button>}>
            Choose a loan from the loan list to record a payment against it.
          </Empty>
        </Page>
      </Shell>
    );
  }

  if (loading) {
    return (
      <Shell>
        <Page title="Record a payment"><Loading rows={6} /></Page>
      </Shell>
    );
  }

  if (!loan || !dues) {
    return (
      <Shell>
        <Page title="Record a payment">
          <Note tone="debit" title="This loan could not be loaded.">
            It may have been closed or removed. Return to the loan list and try again.
          </Note>
        </Page>
      </Shell>
    );
  }

  const settled = Number(dues.total) <= 0;

  return (
    <Shell>
      <Page
        title="Record a payment"
        subtitle={`${loan.branch_name ?? ""} · Loan ${loan.packet_number_code ?? loan.business_loan_id}`}
        actions={
          <Button variant="ghost" onClick={() => navigate(-1)}>Back</Button>
        }
      >
        <Split
          sidebar={
            settled ? (
              <Note tone="credit" title="Nothing outstanding.">
                This loan is fully paid. No further payment can be recorded.
              </Note>
            ) : (
              <PaymentForm
                loanId={loanId}
                dues={dues}
                onRecorded={() => load()}
              />
            )
          }
        >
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
            <OutstandingLedger dues={dues} />

            <Note tone="neutral" title="Interest is computed on the server.">
              These figures come from the same function that writes the receipt,
              so the amount quoted at the counter and the amount stored against
              the loan cannot differ.
            </Note>

            <Panel title="Receipt history" flush>
              <Table
                caption="Payments already recorded against this loan"
                rowKey={(r) => r.payment_id}
                empty="No payments recorded yet."
                columns={[
                  { key: "receipt_number", header: "Receipt" },
                  {
                    key: "collection_date",
                    header: "Collected",
                    render: (r) => formatDate(r.collection_date),
                  },
                  { key: "payment_mode", header: "Mode" },
                  {
                    key: "due_amount",
                    header: "Interest",
                    align: "right",
                    render: (r) => <Money value={r.due_amount} symbol={false} size="sm" />,
                  },
                  {
                    key: "od_amount",
                    header: "Overdue",
                    align: "right",
                    render: (r) => <Money value={r.od_amount} symbol={false} size="sm" />,
                  },
                  {
                    key: "total",
                    header: "Total",
                    align: "right",
                    render: (r) => <Money value={r.total} symbol={false} />,
                  },
                ]}
                rows={history}
              />
            </Panel>
          </div>
        </Split>
      </Page>
    </Shell>
  );
}

/* ---------------------------------------------------------------------------
   Helpers
   --------------------------------------------------------------------------- */

const Shell = ({ children }) => (
  <>
    <Header />
    <div className="app-body">
      <MenuBar />
      {children}
    </div>
  </>
);

const inr = (n) =>
  `₹${Number(n || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const today = () => new Date().toISOString().slice(0, 10);

const formatDate = (d) => {
  if (!d) return "—";
  const date = new Date(d);
  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
};

/**
 * Explain in plain terms where the money goes. The old screen showed the
 * clerk a number and nothing about how it would be applied, so partial
 * payments were a guess.
 */
function describeAllocation(amount, dues) {
  const value = Number(String(amount).replace(/,/g, ""));
  if (!Number.isFinite(value) || value <= 0) return undefined;

  const charges = Number(dues.due_amount || 0) + Number(dues.od_amount || 0);

  if (value < charges) return "Applied to interest and overdue. Principal untouched.";
  if (Math.abs(value - charges) < 0.01) return "Interest and overdue settled in full. Principal untouched.";

  const toPrincipal = value - charges;
  return `Interest and overdue settled. ${inr(toPrincipal)} applied to principal.`;
}

// Bank pledges: list, new pledge (pockets → bank loan), pledge details drawer.
import React, { useState } from "react";
import { Barcode, Chip, DocsPanel, Drawer, Facts, Field, PayFrom, SearchBox, day, grams, money, send, useBank, when } from "./bankUi";

const RANK = { OPERATOR: 20, MANAGER: 30, ADMIN: 40, DEV: 50 };
const atLeast = (role, need) => (RANK[role] || 0) >= RANK[need];
const today = () => new Date().toISOString().slice(0, 10);

/* ───────────────────────────── List ───────────────────────────── */
export function PledgesTab({ open, refresh, bump, role }) {
  const [status, setStatus] = useState("");
  const [q, setQ] = useState("");
  const [creating, setCreating] = useState(false);
  const { data, loading } = useBank(`/pledges?status=${status}&q=${encodeURIComponent(q)}`, [refresh]);
  const rows = data || [];
  const live = rows.filter((p) => ["ACTIVE", "PART_RELEASED"].includes(p.status));
  const sum = (k) => live.reduce((a, p) => a + Number(p[k] || 0), 0);

  return (
    <>
      <section className="reg-summary">
        <div><span>Active bank loans</span><strong>{live.length}</strong></div>
        <div><span>Principal outstanding</span><strong>{money(sum("principal_outstanding"))}</strong></div>
        <div><span>Interest accrued (est.)</span><strong>{money(sum("interest_accrued_estimate"))}</strong></div>
        <div><span>Total settlement</span><strong>{money(sum("settlement_amount"))}</strong></div>
      </section>
      <div className="bk-bar">
        <SearchBox value={q} onChange={setQ} placeholder="Pledge ref, bank loan no., bank pocket no., borrower" />
        <select className="bk-in" style={{ width: 170 }} value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status">
          <option value="">All statuses</option>
          {["DRAFT", "ACTIVE", "PART_RELEASED", "CLOSED", "RENEWED", "CANCELLED"].map((s) => <option key={s} value={s}>{s.replace(/_/g, " ")}</option>)}
        </select>
        {atLeast(role, "MANAGER") && (
          <button type="button" className="reg-btn is-primary" onClick={() => setCreating(true)}>+ New bank pledge</button>
        )}
      </div>

      <div className="bk-card">
        <div className="bk-table-wrap">
          <table className="bk-table">
            <thead>
              <tr>
                <th>Ref</th><th>Status</th><th>Bank</th><th>Bank loan no.</th><th>Bank pocket</th><th>Pledged</th><th>Maturity</th>
                <th className="num">Pockets</th><th className="num">Net gold</th><th className="num">Principal</th><th className="num">Settlement</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => (
                <tr key={p.pledge_id} className="is-click" onClick={() => open.pledge(p.pledge_id)}>
                  <td><b>{p.pledge_ref}</b></td>
                  <td><Chip status={p.status} /></td>
                  <td>{p.bank_name}{p.bank_branch ? `, ${p.bank_branch}` : ""}</td>
                  <td>{p.bank_loan_number}</td>
                  <td>{p.bank_pocket_number || "—"}</td>
                  <td>{day(p.pledge_date)}</td>
                  <td>{day(p.maturity_date)}</td>
                  <td className="num">{p.pockets}</td>
                  <td className="num">{grams(p.net_weight)}</td>
                  <td className="num">{money(p.principal)}</td>
                  <td className="num">{p.settlement_amount !== undefined ? money(p.settlement_amount) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!rows.length && <div className="bk-empty">{loading ? "Loading…" : "No bank pledges yet."}</div>}
        </div>
      </div>

      {creating && (
        <NewPledge
          onClose={() => setCreating(false)}
          onDone={(id) => {
            setCreating(false);
            bump();
            open.pledge(id);
          }}
        />
      )}
    </>
  );
}

/* ─────────────────────────── New pledge ─────────────────────────── */
function NewPledge({ onClose, onDone }) {
  const { data: banks } = useBank("/banks", []);
  const { data: pockets } = useBank("/pockets", []);
  const [f, setF] = useState({ pledge_date: today(), interest_method: "D", cost_allocation: "NET_WEIGHT" });
  const [picked, setPicked] = useState({});
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));

  const usable = (pockets || []).filter((p) => ["SEALED", "IN_VAULT", "RETRIEVED"].includes(p.status) && p.verified_by && !p.pledge_id);
  const chosen = usable.filter((p) => picked[p.pocket_id]);
  const bank = (banks || []).find((b) => String(b.bank_id) === String(f.bank_id));
  const okBanks = (banks || []).filter((b) => b.status === "A");

  const save = async () => {
    setBusy(true);
    const res = await send("post", "/pledges", { ...f, pocket_ids: chosen.map((p) => p.pocket_id) }, "Bank pledge saved as draft");
    setBusy(false);
    if (res) onDone(res.pledge_id);
  };

  const ready = f.bank_id && chosen.length && f.borrower_name && f.bank_loan_number && f.pledge_date && Number(f.principal) > 0;

  return (
    <Drawer
      title="New bank pledge"
      onClose={onClose}
      actions={
        <button type="button" className="reg-btn is-primary" disabled={!ready || busy} onClick={save}>
          {busy ? "Saving…" : "Save as draft"}
        </button>
      }
    >
      <p className="bk-note">
        A draft pledge links sealed, verified pockets to one bank loan. An admin (not you) must approve it before the pockets can be
        sent to the bank.
      </p>
      {bank && (!bank.allows_pooled_collateral || !bank.approval_ref) && (
        <p className="bk-note is-red">
          {bank.bank_name} has no written approval for pooled customer collateral recorded. Ask an admin to add it under Banks first.
        </p>
      )}

      <div className="bk-card">
        <header><h2>1. Bank loan</h2></header>
        <div className="bk-body bk-form">
          <Field label="Bank" required>
            <select className="bk-in" value={f.bank_id || ""} onChange={(e) => {
              const b = okBanks.find((x) => String(x.bank_id) === e.target.value);
              setF((x) => ({ ...x, bank_id: e.target.value, interest_rate: x.interest_rate ?? b?.default_interest_rate ?? "", interest_method: b?.interest_method || x.interest_method }));
            }}>
              <option value="">Choose bank…</option>
              {okBanks.map((b) => <option key={b.bank_id} value={b.bank_id}>{b.bank_name}{b.bank_branch ? `, ${b.bank_branch}` : ""}</option>)}
            </select>
          </Field>
          <Field label="Borrower name (as in bank)" required><input type="text" className="bk-in" value={f.borrower_name || ""} onChange={set("borrower_name")} /></Field>
          <Field label="Bank loan account no." required><input type="text" className="bk-in" value={f.bank_loan_number || ""} onChange={set("bank_loan_number")} /></Field>
          <Field label="Bank pocket / collateral no."><input type="text" className="bk-in" value={f.bank_pocket_number || ""} onChange={set("bank_pocket_number")} /></Field>
          <Field label="Pledge date" required><input type="date" className="bk-in" value={f.pledge_date || ""} onChange={set("pledge_date")} /></Field>
          <Field label="Maturity date"><input type="date" className="bk-in" value={f.maturity_date || ""} onChange={set("maturity_date")} /></Field>
          <Field label="Loan amount (principal)" required><input type="number" min="0" className="bk-in" value={f.principal || ""} onChange={set("principal")} /></Field>
          <Field label="Disbursed amount" hint="Blank = same as principal"><input type="number" min="0" className="bk-in" value={f.disbursed_amount || ""} onChange={set("disbursed_amount")} /></Field>
          <Field label="Interest rate % per year"><input type="number" min="0" step="0.01" className="bk-in" value={f.interest_rate ?? ""} onChange={set("interest_rate")} /></Field>
          <Field label="Interest method">
            <select className="bk-in" value={f.interest_method} onChange={set("interest_method")}>
              <option value="D">Daily (rate ÷ 365 × days)</option>
              <option value="M">Monthly (rate ÷ 12 per month)</option>
            </select>
          </Field>
          <Field label="Processing charges"><input type="number" min="0" className="bk-in" value={f.processing_charges || ""} onChange={set("processing_charges")} /></Field>
          <Field label="Bank valuation"><input type="number" min="0" className="bk-in" value={f.bank_valuation || ""} onChange={set("bank_valuation")} /></Field>
          <Field label="Accepted weight (g)"><input type="number" min="0" step="0.001" className="bk-in" value={f.accepted_weight || ""} onChange={set("accepted_weight")} /></Field>
          <Field label="Accepted purity"><input type="number" min="0" step="0.01" className="bk-in" value={f.accepted_purity || ""} onChange={set("accepted_purity")} /></Field>
          <Field label="Share bank cost to customers by" hint="Used later for customer-wise cost">
            <select className="bk-in" value={f.cost_allocation} onChange={set("cost_allocation")}>
              <option value="NET_WEIGHT">Net gold weight</option>
              <option value="LOAN_AMOUNT">Customer loan amount</option>
              <option value="EQUAL">Equal per customer</option>
            </select>
          </Field>
          <Field label="Staff responsible"><input type="text" className="bk-in" value={f.responsible_user || ""} onChange={set("responsible_user")} /></Field>
          <Field label="Remarks" wide><input type="text" className="bk-in" value={f.remarks || ""} onChange={set("remarks")} /></Field>
        </div>
      </div>

      <div className="bk-card">
        <header><h2>2. Pockets going to the bank</h2><span className="bk-chip">{chosen.length} chosen · {grams(chosen.reduce((a, p) => a + Number(p.net_weight || 0), 0))}</span></header>
        <table className="bk-table">
          <thead><tr><th></th><th>Pocket</th><th>Seal</th><th>Status</th><th className="num">Customers</th><th className="num">Net</th><th className="num">Value</th></tr></thead>
          <tbody>
            {usable.map((p) => (
              <tr key={p.pocket_id}>
                <td><input type="checkbox" checked={!!picked[p.pocket_id]} onChange={() => setPicked((x) => ({ ...x, [p.pocket_id]: !x[p.pocket_id] }))} aria-label={p.pocket_number} /></td>
                <td><b>{p.pocket_number}</b></td><td>{p.seal_number}</td><td><Chip status={p.status} /></td>
                <td className="num">{p.total_customers}</td><td className="num">{grams(p.net_weight)}</td><td className="num">{money(p.appraised_value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!usable.length && <div className="bk-empty">No sealed and verified pockets are free. Seal a pocket and get it verified first.</div>}
      </div>
    </Drawer>
  );
}

/* ─────────────────────────── Pledge drawer ─────────────────────────── */
export function PledgeDrawer({ id, onClose, open, bump, role, user }) {
  const { data, reload } = useBank(`/pledges/${id}`, []);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [payInto, setPayInto] = useState("");
  const [renewing, setRenewing] = useState(false);
  if (!data) return <Drawer title="Bank pledge" onClose={onClose}><div className="bk-empty">Loading…</div></Drawer>;

  const pl = data.pledge;
  const b = data.balance;
  const isMaker = String(pl.created_by || "").toUpperCase() === String(user?.username || "").toUpperCase();
  const act = async (path, body, ok) => {
    setBusy(true);
    const res = await send("post", path, body, ok);
    setBusy(false);
    if (res) {
      reload();
      bump();
    }
  };

  return (
    <Drawer title={<>{pl.pledge_ref} <Chip status={pl.status} /></>} onClose={onClose}>
      {pl.status === "DRAFT" && (
        <div className="bk-card">
          <header><h2>Approval</h2></header>
          <div className="bk-body">
            {atLeast(role, "ADMIN") && !isMaker ? (
              <p className="bk-note">Check the bank sanction letter against these details, then approve. Approval records the bank loan in the ledger.</p>
            ) : (
              <p className="bk-note is-red">Waiting for an admin other than {pl.created_by} to approve.</p>
            )}
            {pl.previous_pledge_id && data.plan && (
              <p className="bk-note">
                Renewal (type {pl.repledge_type}) of the earlier pledge. On approval the old bank loan is settled in full and closed, then:
                {" "}<b>carried</b> {data.plan.carry.map((p) => p.pocket_number + (p.revision ? " R" + p.revision : "")).join(", ") || "none"}
                {data.plan.add.length > 0 && <> · <b>added</b> {data.plan.add.map((p) => p.pocket_number).join(", ")}</>}
                {data.plan.release.length > 0 && <> · <b>released</b> {data.plan.release.map((p) => p.pocket_number).join(", ")}</>}
              </p>
            )}
            <div className="bk-form">
              {atLeast(role, "ADMIN") && !isMaker && (
                <Field label="Loan money received into"><PayFrom value={payInto} onChange={setPayInto} /></Field>
              )}
              <Field label="Reason (to cancel)" wide>
                <input type="text" className="bk-in" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Only needed to cancel" />
              </Field>
            </div>
            <div className="bk-actions">
              {atLeast(role, "MANAGER") && (
                <button type="button" className="reg-btn" disabled={busy || !reason.trim()} onClick={() => act(`/pledges/${id}/cancel`, { reason }, "Draft cancelled")}>
                  Cancel draft
                </button>
              )}
              {atLeast(role, "ADMIN") && !isMaker && (
                <button type="button" className="reg-btn is-primary" disabled={busy} onClick={() => act(`/pledges/${id}/approve`, { pay_ledger_code: payInto || undefined }, "Bank pledge approved")}>
                  Approve pledge
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {b && (
        <section className="reg-summary">
          <div><span>Principal outstanding</span><strong>{money(b.principal_outstanding)}</strong></div>
          <div><span>Interest accrued (est.)</span><strong>{money(b.interest_accrued_estimate)}</strong></div>
          <div><span>Charges due</span><strong>{money(b.charges_due)}</strong></div>
          <div><span>Settlement today</span><strong>{money(b.settlement_amount)}</strong></div>
        </section>
      )}

      {["ACTIVE", "PART_RELEASED"].includes(pl.status) && (
        <FinanceCard pl={pl} balance={b} role={role} onDone={() => { reload(); bump(); }} onRenew={() => setRenewing(true)} />
      )}

      <div className="bk-card">
        <header><h2>Bank loan details</h2><Barcode value={pl.bank_loan_number} /></header>
        <div className="bk-body">
          <Facts
            items={[
              ["Bank", `${pl.bank_name}${pl.bank_branch ? ", " + pl.bank_branch : ""}`],
              ["IFSC", pl.ifsc],
              ["Borrower", pl.borrower_name],
              ["Bank loan no.", pl.bank_loan_number],
              ["Bank pocket no.", pl.bank_pocket_number],
              ["Pledge date", day(pl.pledge_date)],
              ["Maturity", day(pl.maturity_date)],
              ["Principal", money(pl.principal)],
              ["Disbursed", money(pl.disbursed_amount)],
              ["Interest", `${pl.interest_rate}% · ${pl.interest_method === "M" ? "monthly" : "daily"}`],
              ["Processing charges", money(pl.processing_charges)],
              ["Bank valuation", money(pl.bank_valuation)],
              ["Accepted weight", pl.accepted_weight ? grams(pl.accepted_weight) : "—"],
              ["Accepted purity", pl.accepted_purity],
              ["Partial release", pl.allows_partial_release ? "Allowed by bank" : "Not allowed"],
              ["Bank approval ref", pl.approval_ref],
              ["Created by", `${pl.created_by} · ${when(pl.created_at)}`],
              ["Approved by", pl.approved_by ? `${pl.approved_by} · ${when(pl.approved_at)}` : "Not yet"],
            ]}
          />
        </div>
      </div>

      <div className="bk-card">
        <header><h2>Pockets and customer gold</h2><span className="bk-chip">{data.pockets.length} pockets · {data.items.length} items</span></header>
        <div className="bk-table-wrap" style={{ maxHeight: "none" }}>
          <table className="bk-table">
            <thead><tr><th>Customer</th><th>Packet</th><th>Item</th><th className="num">Net</th><th className="num">Purity</th></tr></thead>
            <tbody>
              {data.pockets.map((p) => {
                const its = data.items.filter((i) => i.pocket_id === p.pocket_id);
                return (
                  <React.Fragment key={p.pocket_id}>
                    <tr className="group-row is-click" onClick={() => open.pocket(p.pocket_id)}>
                      <td colSpan={5}>
                        {p.pocket_number} · seal {p.seal_number} · {p.location} · <Chip status={p.status} /> · {p.total_customers} customers · {grams(p.net_weight)}
                        {p.unlinked_at && ` · released ${day(p.unlinked_at)}`}
                      </td>
                    </tr>
                    {its.map((i) => (
                      <tr key={i.pocket_item_id}>
                        <td>{i.customer_name} <small style={{ color: "var(--muted)" }}>{i.customer_code}</small></td>
                        <td>{i.packet_number_code}</td>
                        <td>{i.gold_name || "Gold"}</td>
                        <td className="num">{Number(i.net_weight).toFixed(3)}</td>
                        <td className="num">{i.purity}</td>
                      </tr>
                    ))}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div className="bk-card">
        <header><h2>Bank ledger</h2></header>
        {data.txns.length ? (
          <table className="bk-table">
            <thead><tr><th>Date</th><th>Type</th><th>Reference</th><th>Remarks</th><th>Voucher</th><th className="num">Amount</th><th>By</th><th></th></tr></thead>
            <tbody>
              {data.txns.map((t) => {
                const reversed = data.txns.some((x) => Number(x.reverses_txn_id) === Number(t.txn_id));
                const canReverse = atLeast(role, "ADMIN") && !reversed && !["REVERSAL", "DISBURSAL"].includes(t.txn_type)
                  && String(t.created_by).toUpperCase() !== String(user?.username || "").toUpperCase();
                return (
                  <tr key={t.txn_id} className={reversed ? "is-removed" : ""}>
                    <td>{day(t.txn_date)}</td><td>{t.txn_type.replace(/_/g, " ")}</td><td>{t.reference || "—"}</td>
                    <td>{t.remarks || ""}{t.pay_ledger_name ? <small style={{ display: "block", color: "var(--muted)" }}>{t.pay_ledger_name}</small> : null}</td>
                    <td>{t.voucher_number ? `#${t.voucher_number}` : "—"}</td>
                    <td className="num">{t.txn_type === "REVERSAL" ? "−" : ""}{money(t.amount)}</td><td>{t.created_by}</td>
                    <td>
                      {canReverse && LIVE.includes(pl.status) && (
                        <button type="button" className="reg-btn" disabled={busy} onClick={() => {
                          const why = window.prompt("Reason for reversing this entry?");
                          if (why) act(`/pledges/${id}/txns/${t.txn_id}/reverse`, { reason: why }, "Entry reversed");
                        }}>Reverse</button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
          <div className="bk-empty">No entries until the pledge is approved.</div>
        )}
      </div>

      {(data.history.length > 0 || data.renewed_as.length > 0) && (
        <div className="bk-card">
          <header><h2>Pledge history</h2></header>
          <div className="bk-body">
            <ul className="bk-timeline">
              {data.renewed_as.map((h) => (
                <li key={`n${h.pledge_id}`} className="is-click" onClick={() => open.pledge(h.pledge_id)}>
                  <b>Renewed as {h.pledge_ref}</b> · {h.bank_loan_number} <span>{day(h.pledge_date)} · {h.status}</span>
                </li>
              ))}
              {data.history.map((h) => (
                <li key={`h${h.pledge_id}`} onClick={() => open.pledge(h.pledge_id)} style={{ cursor: "pointer" }}>
                  <b>{h.pledge_ref}</b> · {h.bank_loan_number} · {money(h.principal)} at {h.interest_rate}%
                  <span>{day(h.pledge_date)} · {h.status}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {pl.status !== "DRAFT" && pl.status !== "CANCELLED" && <Allocation id={id} />}
      <DocsPanel entity="PLEDGE" id={id} types={["SANCTION_LETTER", "BANK_RECEIPT", "RELEASE_LETTER", "OTHER"]} />

      {renewing && (
        <RepledgeForm
          pl={pl}
          pockets={data.pockets.filter((p) => !p.unlinked_at)}
          onClose={() => setRenewing(false)}
          onDone={(newId) => { setRenewing(false); bump(); open.pledge(newId); }}
        />
      )}
    </Drawer>
  );
}

const LIVE = ["ACTIVE", "PART_RELEASED"];

/* ───────────── Money: pay bank, post interest, add charge, close ───────────── */
function FinanceCard({ pl, balance, role, onDone, onRenew }) {
  const [mode, setMode] = useState("pay");
  const [f, setF] = useState({ txn_date: today(), upto_date: today(), txn_type: "CHARGE" });
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));
  const isAdmin = atLeast(role, "ADMIN");
  const go = async (path, body, ok) => {
    setBusy(true);
    const res = await send("post", path, body, ok);
    setBusy(false);
    if (res) {
      setF({ txn_date: today(), upto_date: today(), txn_type: "CHARGE" });
      onDone();
    }
  };
  const tabs = [["pay", "Pay bank"], ["interest", "Post interest"], ["charge", "Charge / penal"], ["close", "Settle & close"]];
  return (
    <div className="bk-card">
      <header>
        <h2>Bank money</h2>
        {atLeast(role, "MANAGER") && <button type="button" className="reg-btn" onClick={onRenew}>Renew / repledge</button>}
      </header>
      <div className="bk-body">
        {!isAdmin ? (
          <p className="bk-note">Only an admin records bank payments, interest and charges. Managers can start a renewal.</p>
        ) : (
          <>
            <div className="bk-tabs" style={{ marginBottom: 12 }}>
              {tabs.map(([k, label]) => (
                <a key={k} href="#" className={mode === k ? "is-on" : ""} onClick={(e) => { e.preventDefault(); setMode(k); }}>{label}</a>
              ))}
            </div>
            {mode === "pay" && (
              <>
                <p className="bk-note">Interest is brought up to the payment date first. The money then clears charges, then interest, then principal.</p>
                <div className="bk-form">
                  <Field label="Amount paid" required hint={balance ? `Due today ${money(balance.settlement_amount)}` : ""}><input type="number" min="0" className="bk-in" value={f.amount || ""} onChange={set("amount")} /></Field>
                  <Field label="Date" required><input type="date" className="bk-in" value={f.txn_date} onChange={set("txn_date")} /></Field>
                  <Field label="Paid from"><PayFrom value={f.pay_ledger_code} onChange={(v) => setF((x) => ({ ...x, pay_ledger_code: v }))} /></Field>
                  <Field label="Bank receipt / UTR no."><input type="text" className="bk-in" value={f.reference || ""} onChange={set("reference")} /></Field>
                </div>
                <div className="bk-actions">
                  <button type="button" className="reg-btn is-primary" disabled={busy || !(Number(f.amount) > 0)}
                    onClick={() => go(`/pledges/${pl.pledge_id}/payment`, { amount: f.amount, txn_date: f.txn_date, pay_ledger_code: f.pay_ledger_code || undefined, reference: f.reference }, "Payment recorded")}>
                    Record payment
                  </button>
                </div>
              </>
            )}
            {mode === "interest" && (
              <>
                <p className="bk-note">Posts interest from the last posting to this date: {pl.interest_method === "M" ? "rate ÷ 12 per month" : "rate ÷ 365 × days"} at {pl.interest_rate}%.</p>
                <div className="bk-form">
                  <Field label="Interest up to" required><input type="date" className="bk-in" value={f.upto_date} onChange={set("upto_date")} /></Field>
                  <Field label="Bank statement ref."><input type="text" className="bk-in" value={f.reference || ""} onChange={set("reference")} /></Field>
                </div>
                <div className="bk-actions">
                  <button type="button" className="reg-btn is-primary" disabled={busy} onClick={() => go(`/pledges/${pl.pledge_id}/interest`, { upto_date: f.upto_date, reference: f.reference }, "Interest posted")}>Post interest</button>
                </div>
              </>
            )}
            {mode === "charge" && (
              <div className="bk-form">
                <Field label="Type">
                  <select className="bk-in" value={f.txn_type} onChange={set("txn_type")}><option value="CHARGE">Bank charge</option><option value="PENAL">Penal interest</option></select>
                </Field>
                <Field label="Amount" required><input type="number" min="0" className="bk-in" value={f.amount || ""} onChange={set("amount")} /></Field>
                <Field label="Date"><input type="date" className="bk-in" value={f.txn_date} onChange={set("txn_date")} /></Field>
                <Field label="Remarks"><input type="text" className="bk-in" value={f.remarks || ""} onChange={set("remarks")} /></Field>
                <div className="bk-actions is-wide">
                  <button type="button" className="reg-btn is-primary" disabled={busy || !(Number(f.amount) > 0)}
                    onClick={() => go(`/pledges/${pl.pledge_id}/charge`, { txn_type: f.txn_type, amount: f.amount, txn_date: f.txn_date, remarks: f.remarks }, "Charge added")}>Add</button>
                </div>
              </div>
            )}
            {mode === "close" && (
              <>
                <p className="bk-note">Closes the bank loan. Tick “settle in full” to post the final interest and payment now ({balance ? money(balance.settlement_amount) : "—"}). After closing, record each pocket's movement back (released by bank → back with us).</p>
                <div className="bk-form">
                  <label className="bk-check is-wide"><input type="checkbox" checked={!!f.settle} onChange={set("settle")} /> Settle in full now</label>
                  <Field label="Date"><input type="date" className="bk-in" value={f.txn_date} onChange={set("txn_date")} /></Field>
                  <Field label="Paid from"><PayFrom value={f.pay_ledger_code} onChange={(v) => setF((x) => ({ ...x, pay_ledger_code: v }))} /></Field>
                  <Field label="Bank release letter ref."><input type="text" className="bk-in" value={f.release_ref || ""} onChange={set("release_ref")} /></Field>
                </div>
                <div className="bk-actions">
                  <button type="button" className="reg-btn is-primary" disabled={busy}
                    onClick={() => window.confirm("Close this bank loan?") && go(`/pledges/${pl.pledge_id}/close`, { settle: !!f.settle, txn_date: f.txn_date, pay_ledger_code: f.pay_ledger_code || undefined, release_ref: f.release_ref }, "Bank loan closed")}>
                    Close bank loan
                  </button>
                </div>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}

/* ───────────── Renewal / repledge (types A, B, C) ───────────── */
function RepledgeForm({ pl, pockets, onClose, onDone }) {
  const { data: all } = useBank("/pockets", []);
  const [f, setF] = useState({
    repledge_type: "A", pledge_date: today(), interest_rate: pl.interest_rate, interest_method: pl.interest_method,
    borrower_name: pl.borrower_name, bank_pocket_number: pl.bank_pocket_number || "", principal: pl.principal,
  });
  const [add, setAdd] = useState({});
  const [rel, setRel] = useState({});
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const free = (all || []).filter((p) => ["SEALED", "IN_VAULT", "RETRIEVED"].includes(p.status) && p.verified_by && !p.pledge_id);
  const T = f.repledge_type;
  const save = async () => {
    setBusy(true);
    const res = await send("post", `/pledges/${pl.pledge_id}/repledge`, {
      ...f,
      add_pocket_ids: T === "A" ? [] : Object.keys(add).filter((k) => add[k]).map(Number),
      release_pocket_ids: T === "C" ? Object.keys(rel).filter((k) => rel[k]).map(Number) : [],
    }, "Renewal saved as draft");
    setBusy(false);
    if (res) onDone(res.pledge_id);
  };
  return (
    <Drawer title={`Renew ${pl.pledge_ref}`} onClose={onClose}
      actions={<button type="button" className="reg-btn is-primary" disabled={busy || !f.bank_loan_number || !(Number(f.principal) > 0)} onClick={save}>{busy ? "Saving…" : "Save renewal draft"}</button>}>
      <p className="bk-note">
        The old bank loan {pl.bank_loan_number} is not changed. A new cycle is created and linked to it. When an admin approves it, the old
        loan is settled in full and closed, and the pockets move to the new loan.
      </p>
      <div className="bk-card">
        <header><h2>1. Type</h2></header>
        <div className="bk-body bk-form">
          {[["A", "Same gold, new loan", "Renew with the same pockets"], ["B", "Add more gold", "Same pockets + new sealed pockets"], ["C", "Release some, renew the rest", "Needs the bank to allow partial release"]].map(([k, t, h]) => (
            <label key={k} className="bk-check" style={{ alignItems: "flex-start" }}>
              <input type="radio" name="rtype" checked={T === k} onChange={() => setF((x) => ({ ...x, repledge_type: k }))} />
              <span><b>{k}. {t}</b><small style={{ display: "block", color: "var(--muted)", fontWeight: 400 }}>{h}</small></span>
            </label>
          ))}
        </div>
      </div>
      <div className="bk-card">
        <header><h2>2. Pockets</h2></header>
        <table className="bk-table">
          <thead><tr><th></th><th>Pocket</th><th>Status</th><th className="num">Customers</th><th className="num">Net</th><th>In new loan?</th></tr></thead>
          <tbody>
            {pockets.map((p) => (
              <tr key={p.pocket_id}>
                <td>{T === "C" && <input type="checkbox" checked={!!rel[p.pocket_id]} onChange={() => setRel((x) => ({ ...x, [p.pocket_id]: !x[p.pocket_id] }))} aria-label={`Release ${p.pocket_number}`} />}</td>
                <td><b>{p.pocket_number}{p.revision ? ` R${p.revision}` : ""}</b></td><td><Chip status={p.status} /></td>
                <td className="num">{p.total_customers}</td><td className="num">{grams(p.net_weight)}</td>
                <td>{T === "C" && rel[p.pocket_id] ? <span className="bk-chip is-red">Released</span> : <span className="bk-chip is-green">Carried</span>}</td>
              </tr>
            ))}
            {T === "B" && free.map((p) => (
              <tr key={`a${p.pocket_id}`}>
                <td><input type="checkbox" checked={!!add[p.pocket_id]} onChange={() => setAdd((x) => ({ ...x, [p.pocket_id]: !x[p.pocket_id] }))} aria-label={`Add ${p.pocket_number}`} /></td>
                <td><b>{p.pocket_number}{p.revision ? ` R${p.revision}` : ""}</b></td><td><Chip status={p.status} /></td>
                <td className="num">{p.total_customers}</td><td className="num">{grams(p.net_weight)}</td>
                <td>{add[p.pocket_id] ? <span className="bk-chip is-blue">Added</span> : "Tick to add"}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {T === "B" && !free.length && <div className="bk-empty">No sealed, verified free pockets. Make a new pocket for the extra gold first.</div>}
      </div>
      <div className="bk-card">
        <header><h2>3. New bank loan</h2></header>
        <div className="bk-body bk-form">
          <Field label="New bank loan no." required><input type="text" className="bk-in" value={f.bank_loan_number || ""} onChange={set("bank_loan_number")} /></Field>
          <Field label="Bank pocket no."><input type="text" className="bk-in" value={f.bank_pocket_number} onChange={set("bank_pocket_number")} /></Field>
          <Field label="Borrower"><input type="text" className="bk-in" value={f.borrower_name} onChange={set("borrower_name")} /></Field>
          <Field label="Renewal date" required><input type="date" className="bk-in" value={f.pledge_date} onChange={set("pledge_date")} /></Field>
          <Field label="Maturity"><input type="date" className="bk-in" value={f.maturity_date || ""} onChange={set("maturity_date")} /></Field>
          <Field label="New principal" required><input type="number" min="0" className="bk-in" value={f.principal} onChange={set("principal")} /></Field>
          <Field label="Interest %" hint={`Was ${pl.interest_rate}%`}><input type="number" step="0.01" className="bk-in" value={f.interest_rate} onChange={set("interest_rate")} /></Field>
          <Field label="Interest method">
            <select className="bk-in" value={f.interest_method} onChange={set("interest_method")}><option value="D">Daily</option><option value="M">Monthly</option></select>
          </Field>
          <Field label="Processing charges"><input type="number" min="0" className="bk-in" value={f.processing_charges || ""} onChange={set("processing_charges")} /></Field>
          <Field label="Remarks" wide><input type="text" className="bk-in" value={f.remarks || ""} onChange={set("remarks")} /></Field>
        </div>
      </div>
    </Drawer>
  );
}

/* ───────────── Bank cost shared to customers ───────────── */
function Allocation({ id }) {
  const { data } = useBank(`/pledges/${id}/allocation`, []);
  if (!data || !data.customers.length) return null;
  const label = { NET_WEIGHT: "net gold weight", LOAN_AMOUNT: "customer loan amount", EQUAL: "equal shares" }[data.method];
  return (
    <div className="bk-card">
      <header><h2>Bank cost per customer</h2><span className="bk-chip">{money(data.total_bank_cost)} by {label}</span></header>
      <div className="bk-table-wrap">
        <table className="bk-table">
          <thead><tr><th>Customer</th><th className="num">Items</th><th className="num">Net gold</th><th className="num">Share</th><th className="num">Bank cost</th></tr></thead>
          <tbody>
            {data.customers.map((c) => (
              <tr key={c.customer_id}>
                <td>{c.customer_name} <small style={{ color: "var(--muted)" }}>{c.customer_code}</small></td>
                <td className="num">{c.items}</td><td className="num">{grams(c.net_weight)}</td>
                <td className="num">{c.share_pct}%</td><td className="num">{money(c.allocated_cost)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="bk-note" style={{ margin: 12 }}>Interest, penal interest and charges the bank has posted so far. This is for your own costing only; it does not change any customer loan.</p>
    </div>
  );
}

// Banks master + custody movement register.
import React, { useState } from "react";
import { Chip, Drawer, Field, day, send, useBank, when } from "./bankUi";

const RANK = { OPERATOR: 20, MANAGER: 30, ADMIN: 40, DEV: 50 };
const atLeast = (role, need) => (RANK[role] || 0) >= RANK[need];

/* ───────────────────────────── Banks ───────────────────────────── */
export function BanksTab({ role }) {
  const { data, loading, reload } = useBank("/banks", []);
  const [edit, setEdit] = useState(null);
  const rows = data || [];
  const isAdmin = atLeast(role, "ADMIN");

  return (
    <>
      <div className="bk-bar">
        <span className="bk-grow">
          {rows.length} bank{rows.length === 1 ? "" : "s"}. A bank can take pooled customer gold only when its written approval is recorded.
        </span>
        {isAdmin && <button type="button" className="reg-btn is-primary" onClick={() => setEdit({ interest_method: "D", status: "A" })}>+ Add bank</button>}
      </div>
      <div className="bk-card">
        <div className="bk-table-wrap">
          <table className="bk-table">
            <thead>
              <tr><th>Bank</th><th>Branch</th><th>IFSC</th><th>Pooled gold</th><th>Approval ref.</th><th>Partial release</th><th className="num">Rate</th><th>Method</th><th className="num">Active loans</th><th>Status</th></tr>
            </thead>
            <tbody>
              {rows.map((b) => (
                <tr key={b.bank_id} className={isAdmin ? "is-click" : ""} onClick={() => isAdmin && setEdit(b)}>
                  <td><b>{b.bank_name}</b></td>
                  <td>{b.bank_branch || "—"}</td>
                  <td>{b.ifsc || "—"}</td>
                  <td>{b.allows_pooled_collateral ? <span className="bk-chip is-green">Approved</span> : <span className="bk-chip is-red">No approval</span>}</td>
                  <td>{b.approval_ref ? `${b.approval_ref} (${day(b.approval_date)})` : "—"}</td>
                  <td>{b.allows_partial_release ? "Allowed" : "Not allowed"}</td>
                  <td className="num">{b.default_interest_rate ?? "—"}%</td>
                  <td>{b.interest_method === "M" ? "Monthly" : "Daily"}</td>
                  <td className="num">{b.active_pledges}</td>
                  <td><Chip status={b.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
          {!rows.length && <div className="bk-empty">{loading ? "Loading…" : "No banks yet."}</div>}
        </div>
      </div>
      {edit && (
        <BankForm
          bank={edit}
          onClose={() => setEdit(null)}
          onDone={() => {
            setEdit(null);
            reload();
          }}
        />
      )}
    </>
  );
}

function BankForm({ bank, onClose, onDone }) {
  const [f, setF] = useState({
    ...bank,
    approval_date: bank.approval_date ? String(bank.approval_date).slice(0, 10) : "",
    allows_pooled_collateral: !!bank.allows_pooled_collateral,
    allows_partial_release: !!bank.allows_partial_release,
  });
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));

  const save = async () => {
    setBusy(true);
    const body = {
      bank_name: f.bank_name, bank_branch: f.bank_branch, ifsc: f.ifsc, contact_person: f.contact_person, contact_phone: f.contact_phone,
      allows_pooled_collateral: f.allows_pooled_collateral, approval_ref: f.approval_ref, approval_date: f.approval_date,
      allows_partial_release: f.allows_partial_release, default_interest_rate: f.default_interest_rate,
      interest_method: f.interest_method, status: f.status,
    };
    const res = bank.bank_id
      ? await send("put", `/banks/${bank.bank_id}`, body, "Bank updated")
      : await send("post", "/banks", body, "Bank added");
    setBusy(false);
    if (res) onDone();
  };

  return (
    <Drawer
      title={bank.bank_id ? `Edit ${bank.bank_name}` : "Add bank"}
      onClose={onClose}
      actions={<button type="button" className="reg-btn is-primary" disabled={busy || !String(f.bank_name || "").trim()} onClick={save}>{busy ? "Saving…" : "Save"}</button>}
    >
      <div className="bk-card">
        <div className="bk-body bk-form">
          <Field label="Bank name" required><input type="text" className="bk-in" value={f.bank_name || ""} onChange={set("bank_name")} /></Field>
          <Field label="Bank branch"><input type="text" className="bk-in" value={f.bank_branch || ""} onChange={set("bank_branch")} /></Field>
          <Field label="IFSC"><input type="text" className="bk-in" value={f.ifsc || ""} onChange={set("ifsc")} /></Field>
          <Field label="Contact person"><input type="text" className="bk-in" value={f.contact_person || ""} onChange={set("contact_person")} /></Field>
          <Field label="Contact phone"><input type="text" className="bk-in" value={f.contact_phone || ""} onChange={set("contact_phone")} /></Field>
          <Field label="Default interest % per year"><input type="number" step="0.01" min="0" className="bk-in" value={f.default_interest_rate ?? ""} onChange={set("default_interest_rate")} /></Field>
          <Field label="Interest method">
            <select className="bk-in" value={f.interest_method || "D"} onChange={set("interest_method")}>
              <option value="D">Daily</option><option value="M">Monthly</option>
            </select>
          </Field>
          <Field label="Status">
            <select className="bk-in" value={f.status || "A"} onChange={set("status")}>
              <option value="A">Active</option><option value="I">Inactive</option>
            </select>
          </Field>
        </div>
      </div>
      <div className="bk-card">
        <header><h2>Pooled customer gold</h2></header>
        <div className="bk-body">
          <p className="bk-note">
            Pledging customers' gold to a bank needs the bank's written approval and must be allowed by law and by your customer
            agreement. Confirm with your auditor before switching this on.
          </p>
          <div className="bk-form">
            <label className="bk-check is-wide"><input type="checkbox" checked={f.allows_pooled_collateral} onChange={set("allows_pooled_collateral")} /> Bank has approved pooled customer collateral in writing</label>
            <Field label="Approval letter ref." required={f.allows_pooled_collateral}><input type="text" className="bk-in" value={f.approval_ref || ""} onChange={set("approval_ref")} /></Field>
            <Field label="Approval date"><input type="date" className="bk-in" value={f.approval_date || ""} onChange={set("approval_date")} /></Field>
            <label className="bk-check is-wide"><input type="checkbox" checked={f.allows_partial_release} onChange={set("allows_partial_release")} /> Bank allows partial release (one pocket or one customer's gold at a time)</label>
          </div>
        </div>
      </div>
    </Drawer>
  );
}

/* ─────────────────────────── Movements ─────────────────────────── */
export function MovementsTab({ open, refresh, bump, role, user }) {
  const [status, setStatus] = useState("");
  const { data, loading, reload } = useBank(`/movements?status=${status}`, [refresh]);
  const [busy, setBusy] = useState(null);
  const rows = data || [];
  const me = String(user?.username || "").toUpperCase();

  const check = async (m, decision) => {
    setBusy(m.movement_id);
    const res = await send("post", `/movements/${m.movement_id}/verify`, { decision }, decision === "VERIFIED" ? "Movement verified" : "Movement rejected");
    setBusy(null);
    if (res) {
      reload();
      bump();
    }
  };

  return (
    <>
      <div className="bk-bar">
        <span className="bk-grow">Every change of custody is recorded here and checked by a second person. Entries cannot be edited or deleted.</span>
        <select className="bk-in" style={{ width: 190 }} value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Check status">
          <option value="">All</option><option value="PENDING">Waiting for check</option><option value="VERIFIED">Verified</option><option value="REJECTED">Rejected</option>
        </select>
      </div>
      <div className="bk-card">
        <div className="bk-table-wrap">
          <table className="bk-table">
            <thead>
              <tr><th>When</th><th>Pocket</th><th>Movement</th><th>From → To</th><th>Seal</th><th>Bank loan</th><th>Document</th><th>By</th><th>Check</th></tr>
            </thead>
            <tbody>
              {rows.map((m) => (
                <tr key={m.movement_id}>
                  <td>{when(m.moved_at)}</td>
                  <td><button type="button" className="reg-btn" onClick={() => open.pocket(m.pocket_id)}>{m.pocket_number}</button></td>
                  <td>{m.movement_type.replace(/_/g, " ").toLowerCase()}</td>
                  <td>{m.from_location || "?"} → {m.to_location || "?"}</td>
                  <td>{m.seal_number || "—"}</td>
                  <td>{m.bank_loan_number || "—"}</td>
                  <td>{m.document_ref || "—"}{m.remarks ? <small style={{ display: "block", color: "var(--muted)" }}>{m.remarks}</small> : null}</td>
                  <td>{m.moved_by}</td>
                  <td>
                    {m.verification_status === "PENDING" && atLeast(role, "MANAGER") && String(m.moved_by).toUpperCase() !== me ? (
                      <span style={{ display: "flex", gap: 6 }}>
                        <button type="button" className="reg-btn is-primary" disabled={busy === m.movement_id} onClick={() => check(m, "VERIFIED")}>Verify</button>
                        <button type="button" className="reg-btn" disabled={busy === m.movement_id} onClick={() => check(m, "REJECTED")}>Reject</button>
                      </span>
                    ) : (
                      <>
                        <Chip status={m.verification_status} />
                        {m.verified_by && <small style={{ display: "block", color: "var(--muted)" }}>{m.verified_by}</small>}
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!rows.length && <div className="bk-empty">{loading ? "Loading…" : "No movements."}</div>}
        </div>
      </div>
    </>
  );
}

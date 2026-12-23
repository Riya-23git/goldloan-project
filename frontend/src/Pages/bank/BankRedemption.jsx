// Gold redemption: give one customer's gold back, even from a combined pocket
// at a bank. Ten guided steps; each step is checked again on the server.
import React, { useState } from "react";
import { Chip, DocsPanel, Drawer, Facts, Field, PayFrom, SearchBox, day, grams, money, send, useBank, when } from "./bankUi";
import Api from "../../api/api";

const RANK = { OPERATOR: 20, MANAGER: 30, ADMIN: 40, DEV: 50 };
const atLeast = (role, need) => (RANK[role] || 0) >= RANK[need];

const MODE_TEXT = {
  BRANCH: "Gold is in the branch (never pocketed)",
  POCKET: "Gold is in a pocket in our custody (no bank loan)",
  BANK_PARTIAL: "With the bank — the bank releases part of the collateral",
  BANK_FULL: "With the bank — the bank does NOT allow partial release: the whole bank loan must be settled",
};

export function RedemptionTab({ refresh, bump, role, user }) {
  const [status, setStatus] = useState("OPEN");
  const [creating, setCreating] = useState(false);
  const [openId, setOpenId] = useState(null);
  const { data, loading } = useBank(`/redemptions?status=${status}`, [refresh]);
  const rows = data || [];
  return (
    <>
      <div className="bk-bar">
        <span className="bk-grow">Give a customer's gold back. The app finds the pocket and bank loan, works out what the bank needs, and walks you through every step.</span>
        <select className="bk-in" style={{ width: 160 }} value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status">
          <option value="OPEN">Open</option><option value="RELEASED">Released</option><option value="CANCELLED">Cancelled</option><option value="">All</option>
        </select>
        <button type="button" className="reg-btn is-primary" onClick={() => setCreating(true)}>+ New redemption</button>
      </div>
      <div className="bk-card">
        <div className="bk-table-wrap">
          <table className="bk-table">
            <thead><tr><th>Ref</th><th>Customer</th><th className="num">Items</th><th>Where</th><th>Bank loan</th><th>Step</th><th>Status</th><th>Started</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.redemption_id} className="is-click" onClick={() => setOpenId(r.redemption_id)}>
                  <td><b>{r.redemption_ref}</b></td>
                  <td>{r.customer_name} <small style={{ color: "var(--muted)" }}>{r.customer_code}</small></td>
                  <td className="num">{String(r.gold_ids).split(",").length}</td>
                  <td>{r.pocket_number || "Branch"}</td>
                  <td>{r.bank_loan_number ? `${r.bank_name} · ${r.bank_loan_number}` : "—"}</td>
                  <td>{r.step} / 10</td>
                  <td><Chip status={r.status} /></td>
                  <td>{when(r.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!rows.length && <div className="bk-empty">{loading ? "Loading…" : "No redemptions."}</div>}
        </div>
      </div>
      {creating && (
        <NewRedemption
          onClose={() => setCreating(false)}
          onDone={(id) => { setCreating(false); bump(); setOpenId(id); }}
        />
      )}
      {openId && <RedemptionDrawer id={openId} onClose={() => setOpenId(null)} bump={bump} role={role} user={user} />}
    </>
  );
}

/* ───────────── Steps 1–2: customer and gold ───────────── */
function NewRedemption({ onClose, onDone }) {
  const [q, setQ] = useState("");
  const [found, setFound] = useState(null);
  const [cust, setCust] = useState(null);
  const [gold, setGold] = useState([]);
  const [picked, setPicked] = useState({});
  const [busy, setBusy] = useState(false);

  const search = async () => {
    try {
      const res = await Api.get(`/bank/customers?q=${encodeURIComponent(q)}`);
      setFound(res.data?.data || []);
    } catch {
      setFound([]);
    }
  };
  const pick = async (c) => {
    setCust(c);
    setPicked({});
    const res = await Api.get(`/bank/customers/${c.customer_id}/gold`);
    setGold(res.data?.data || []);
  };
  const chosen = gold.filter((g) => picked[g.gold_id]);
  const pocketOf = chosen[0]?.pocket_id || 0;
  const start = async () => {
    setBusy(true);
    const res = await send("post", "/redemptions", { customer_id: cust.customer_id, gold_ids: chosen.map((g) => g.gold_id) }, "Redemption started");
    setBusy(false);
    if (res) onDone(res.redemption_id);
  };

  return (
    <Drawer title="New redemption" onClose={onClose}
      actions={<button type="button" className="reg-btn is-primary" disabled={!chosen.length || busy} onClick={start}>{busy ? "Starting…" : `Start (${chosen.length} item${chosen.length === 1 ? "" : "s"})`}</button>}>
      <div className="bk-card">
        <header><h2>Step 1 · Customer</h2></header>
        <div className="bk-body">
          <div className="bk-bar" style={{ boxShadow: "none" }}>
            <SearchBox value={q} onChange={setQ} onEnter={search} placeholder="Customer name, mobile or code" />
            <button type="button" className="reg-btn is-primary" onClick={search} disabled={q.trim().length < 2}>Search</button>
          </div>
          {found && (
            <table className="bk-table">
              <tbody>
                {found.map((c) => (
                  <tr key={c.customer_id} className="is-click" onClick={() => pick(c)} style={cust?.customer_id === c.customer_id ? { outline: "2px solid var(--maroon)" } : null}>
                    <td><b>{c.customer_name}</b></td><td>{c.customer_code}</td><td>{c.phone_number}</td>
                  </tr>
                ))}
                {!found.length && <tr><td className="bk-empty">No customer found.</td></tr>}
              </tbody>
            </table>
          )}
        </div>
      </div>
      {cust && (
        <div className="bk-card">
          <header><h2>Step 2 · Gold to give back</h2><span className="bk-chip">{cust.customer_name}</span></header>
          <p className="bk-note" style={{ margin: 12 }}>Pick items from one pocket at a time. Items already being returned are locked.</p>
          <table className="bk-table">
            <thead><tr><th></th><th>Item</th><th className="num">Net</th><th>Packet</th><th>Pocket</th><th>Bank</th></tr></thead>
            <tbody>
              {gold.map((g) => {
                const lock = !!g.open_redemption || (pocketOf !== 0 && (g.pocket_id || 0) !== pocketOf && !picked[g.gold_id]) || (chosen.length > 0 && !pocketOf && g.pocket_id && !picked[g.gold_id]);
                return (
                  <tr key={g.gold_id}>
                    <td><input type="checkbox" disabled={lock} checked={!!picked[g.gold_id]} onChange={() => setPicked((x) => ({ ...x, [g.gold_id]: !x[g.gold_id] }))} aria-label={g.gold_name || "gold"} /></td>
                    <td>{g.gold_name || "Gold"} <small style={{ color: "var(--muted)" }}>#{g.gold_id}</small>{g.open_redemption && <span className="bk-chip is-red" style={{ marginLeft: 6 }}>{g.open_redemption}</span>}</td>
                    <td className="num">{grams(g.net_weight)}</td>
                    <td>{g.packet_number_code}</td>
                    <td>{g.pocket_number ? `${g.pocket_number}${g.revision ? " R" + g.revision : ""}` : "Branch"} {g.pocket_status && <Chip status={g.pocket_status} />}</td>
                    <td>{g.bank_loan_number ? `${g.bank_name} · ${g.bank_loan_number}` : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {!gold.length && <div className="bk-empty">This customer has no gold on record that can be returned.</div>}
        </div>
      )}
    </Drawer>
  );
}

/* ───────────── Steps 3–10 ───────────── */
function RedemptionDrawer({ id, onClose, bump, role, user }) {
  const { data, reload } = useBank(`/redemptions/${id}`, []);
  const [f, setF] = useState({});
  const [busy, setBusy] = useState(false);
  if (!data) return <Drawer title="Redemption" onClose={onClose}><div className="bk-empty">Loading…</div></Drawer>;
  const r = data.redemption;
  const step = Number(r.step);
  const next = r.status !== "OPEN" ? null : data.steps.find((s) => !s.done && !s.skipped);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const act = async (path, body, ok) => {
    setBusy(true);
    const res = await send("post", `/redemptions/${id}/${path}`, body, ok);
    setBusy(false);
    if (res) { setF({}); reload(); bump(); }
  };
  const me = String(user?.username || "").toUpperCase();

  return (
    <Drawer title={<>{r.redemption_ref} <Chip status={r.status} /></>} onClose={onClose}>
      <div className="bk-steps">
        {data.steps.map((s) => (
          <div key={s.no} className={`${s.done ? "is-done" : ""} ${next && next.no === s.no ? "is-now" : ""} ${s.skipped ? "is-skip" : ""}`}>
            <span>Step {s.no}{s.done ? " ✓" : ""}</span>
            <b>{s.label}</b>
          </div>
        ))}
      </div>

      <div className="bk-card">
        <div className="bk-body">
          <p className={`bk-note ${r.mode === "BANK_FULL" ? "is-red" : ""}`}>{MODE_TEXT[r.mode]}</p>
          <Facts items={[
            ["Customer", `${r.customer_name} · ${r.customer_code || ""}`],
            ["Mobile", r.phone_number],
            ["Pocket", r.pocket_number ? `${r.pocket_number}${r.revision ? " R" + r.revision : ""} · ${r.pocket_status}` : "—"],
            ["Seal", r.seal_number],
            ["Location", r.location || "BRANCH"],
            ["Bank", r.bank_name],
            ["Bank loan", r.bank_loan_number],
            ["Bank pocket", r.bank_pocket_number],
            ["Bank needs now", r.required_amount !== null ? money(r.required_amount) : "—"],
            ["Bank settlement (whole loan)", data.balance ? money(data.balance.settlement_amount) : "—"],
            ["Bank paid", r.paid_amount !== null ? money(r.paid_amount) : "—"],
            ["Bank release ref", r.bank_release_ref],
            ["Seal check", r.seal_checked_by_2 ? `${r.seal_checked_by_1} + ${r.seal_checked_by_2}` : r.seal_checked_by_1 ? `${r.seal_checked_by_1} (waiting for 2nd)` : "—"],
            ["Released", r.released_at ? `${r.released_by} · ${when(r.released_at)}` : "—"],
            ["Leftover gold now in", r.new_pocket_number ? `${r.new_pocket_number} R${r.new_revision}` : "—"],
          ]} />
        </div>
      </div>

      <div className="bk-card">
        <header><h2>Gold being returned</h2></header>
        <table className="bk-table">
          <thead><tr><th>Item</th><th>Packet</th><th className="num">Gross</th><th className="num">Net</th><th className="num">Purity</th><th>Customer loan</th></tr></thead>
          <tbody>
            {data.items.map((g) => (
              <tr key={g.gold_id}>
                <td>{g.gold_name} <small style={{ color: "var(--muted)" }}>#{g.gold_id}</small></td><td>{g.packet_number_code}</td>
                <td className="num">{Number(g.gross_weight).toFixed(3)}</td><td className="num">{Number(g.net_weight).toFixed(3)}</td><td className="num">{g.purity}</td>
                <td>{g.loan_status === "C" ? <span className="bk-chip is-green">Closed</span> : <span className="bk-chip is-red">Open — collect payment first</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {next && (
        <div className="bk-card">
          <header><h2>Step {next.no} · {next.label}</h2></header>
          <div className="bk-body">
            {next.no === 6 && (atLeast(role, "ADMIN") ? (
              <>
                <p className="bk-note">{r.mode === "BANK_FULL" ? `Pay the whole bank loan: ${data.balance ? money(data.balance.settlement_amount) : ""}. Interest is posted up to today.` : `Pay the bank's release amount: ${money(r.required_amount)} (this gold's share by weight). If the bank quotes a lower figure, enter it and say why.`}</p>
                <div className="bk-form">
                  {r.mode === "BANK_PARTIAL" && <Field label="Amount paid"><input type="number" min="0" className="bk-in" value={f.amount ?? ""} placeholder={r.required_amount} onChange={set("amount")} /></Field>}
                  {r.mode === "BANK_PARTIAL" && <Field label="Bank's figure note"><input type="text" className="bk-in" value={f.bank_figure_note || ""} onChange={set("bank_figure_note")} /></Field>}
                  <Field label="Paid from"><PayFrom value={f.pay_ledger_code} onChange={(v) => setF((x) => ({ ...x, pay_ledger_code: v }))} /></Field>
                  <Field label="Receipt / UTR"><input type="text" className="bk-in" value={f.reference || ""} onChange={set("reference")} /></Field>
                </div>
                <div className="bk-actions"><button type="button" className="reg-btn is-primary" disabled={busy} onClick={() => act("pay-bank", { ...f, pay_ledger_code: f.pay_ledger_code || undefined }, "Bank paid")}>Record bank payment</button></div>
              </>
            ) : <p className="bk-note is-red">An admin must record the bank payment.</p>)}

            {next.no === 7 && (atLeast(role, "MANAGER") ? (
              <>
                <p className="bk-note">Enter the bank's release letter / reference. Upload the letter below.</p>
                <div className="bk-form"><Field label="Bank release ref." required><input type="text" className="bk-in" value={f.release_ref || ""} onChange={set("release_ref")} /></Field></div>
                <div className="bk-actions"><button type="button" className="reg-btn is-primary" disabled={busy || !f.release_ref} onClick={() => act("bank-release", f, "Bank release recorded")}>Confirm bank release</button></div>
              </>
            ) : <p className="bk-note is-red">A manager must confirm the bank release.</p>)}

            {next.no === 8 && (
              <>
                <p className="bk-note">Bring the pocket back from the bank / vault and record that it is with us.</p>
                <div className="bk-form">
                  <Field label="Now at"><input type="text" className="bk-in" value={f.to_location || ""} placeholder="BRANCH" onChange={set("to_location")} /></Field>
                  <Field label="Remarks"><input type="text" className="bk-in" value={f.remarks || ""} onChange={set("remarks")} /></Field>
                </div>
                <div className="bk-actions"><button type="button" className="reg-btn is-primary" disabled={busy} onClick={() => act("retrieve", f, "Pocket back with us")}>Pocket received</button></div>
              </>
            )}

            {next.no === 9 && (
              <>
                <p className="bk-note">Two different people look at the unopened pocket and type the seal number they see. Do not open it if it does not match.</p>
                {r.seal_checked_by_1 && String(r.seal_checked_by_1).toUpperCase() === me ? (
                  <p className="bk-note is-red">You did the first check. A second person must do this one.</p>
                ) : (
                  <>
                    <div className="bk-form"><Field label={r.seal_checked_by_1 ? "Second check: seal number" : "First check: seal number"} required><input type="text" className="bk-in" value={f.seal_number || ""} onChange={set("seal_number")} /></Field></div>
                    <div className="bk-actions"><button type="button" className="reg-btn is-primary" disabled={busy || !f.seal_number} onClick={() => act("seal-check", f, "Seal checked")}>Record seal check</button></div>
                  </>
                )}
              </>
            )}

            {next.no === 10 && (atLeast(role, "MANAGER") ? (
              <>
                <p className="bk-note">Open the pocket, hand these items to the customer and get their signature. If other customers' gold stays in the pocket, re-seal it and enter the new seal number: it becomes a new revision of the same pocket{r.mode === "BANK_PARTIAL" ? " and goes back under the same bank loan" : ""}.</p>
                <div className="bk-form"><Field label="New seal for leftover gold" hint="Leave empty only if the pocket is now empty"><input type="text" className="bk-in" value={f.new_seal_number || ""} onChange={set("new_seal_number")} /></Field></div>
                <div className="bk-actions"><button type="button" className="reg-btn is-primary" disabled={busy} onClick={() => window.confirm("Hand the gold to the customer now?") && act("release", f, "Gold released to customer")}>Release gold to customer</button></div>
              </>
            ) : <p className="bk-note is-red">A manager must do the final release.</p>)}
          </div>
        </div>
      )}

      {r.status === "OPEN" && atLeast(role, "MANAGER") && !(step >= 6 && r.mode.startsWith("BANK")) && (
        <div className="bk-actions" style={{ marginBottom: 16 }}>
          <button type="button" className="reg-btn" disabled={busy} onClick={() => {
            const why = window.prompt("Why cancel this redemption?");
            if (why) act("cancel", { reason: why }, "Redemption cancelled");
          }}>Cancel redemption</button>
        </div>
      )}
      {r.status === "RELEASED" && <p className="bk-note is-green">Released to the customer on {day(r.released_at)} by {r.released_by}.</p>}

      <DocsPanel entity="REDEMPTION" id={id} types={["RELEASE_LETTER", "BANK_RECEIPT", "PHOTO", "OTHER"]} />
    </Drawer>
  );
}

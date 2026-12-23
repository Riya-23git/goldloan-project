// Pockets: list, new pocket (group customer gold), pocket details drawer.
import React, { useMemo, useState } from "react";
import { toast } from "../../utils/toast";

const toastOk = (m) => toast.success(m);
const toastBad = (m) => toast.error(m);
import { Barcode, Chip, DocsPanel, Drawer, Facts, Field, SearchBox, day, grams, money, send, useBank, when, printPocketLabel } from "./bankUi";

const RANK = { OPERATOR: 20, MANAGER: 30, ADMIN: 40, DEV: 50 };
const atLeast = (role, need) => (RANK[role] || 0) >= RANK[need];

const POCKET_STATUSES = ["DRAFT", "SEALED", "IN_VAULT", "DISPATCHED", "AT_BANK", "RELEASED_BY_BANK", "RETRIEVED", "CLOSED"];

const MOVE_TEXT = {
  IN_VAULT: "Move to vault",
  DISPATCHED: "Send to bank",
  AT_BANK: "Bank received it",
  RELEASED_BY_BANK: "Bank released it",
  RETRIEVED: "Brought back to branch",
  CLOSED: "Close pocket",
};

/* ───────────────────────────── List ───────────────────────────── */
export function PocketsTab({ open, refresh, bump, role }) {
  const [status, setStatus] = useState("");
  const [q, setQ] = useState("");
  const [creating, setCreating] = useState(false);
  const { data, loading } = useBank(`/pockets?status=${status}`, [refresh]);
  const rows = (data || []).filter(
    (p) => !q || `${p.pocket_number} ${p.seal_number || ""} ${p.bank_loan_number || ""}`.toLowerCase().includes(q.toLowerCase()),
  );
  const totalNet = rows.reduce((a, p) => a + Number(p.net_weight || 0), 0);

  return (
    <>
      <section className="reg-summary">
        <div><span>Pockets shown</span><strong>{rows.length}</strong></div>
        <div><span>Net gold</span><strong>{grams(totalNet)}</strong></div>
        <div><span>Customers</span><strong>{rows.reduce((a, p) => a + Number(p.total_customers || 0), 0)}</strong></div>
        <div><span>Waiting for checker</span><strong>{rows.filter((p) => p.status === "SEALED" && !p.verified_by).length}</strong></div>
      </section>
      <div className="bk-bar">
        <SearchBox value={q} onChange={setQ} placeholder="Pocket no., seal no. or bank loan no." />
        <select className="bk-in" style={{ width: 190 }} value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status">
          <option value="">All statuses</option>
          {POCKET_STATUSES.map((s) => <option key={s} value={s}>{s.replace(/_/g, " ")}</option>)}
        </select>
        <button type="button" className="reg-btn is-primary" onClick={() => setCreating(true)}>+ New pocket</button>
      </div>

      <div className="bk-card">
        <div className="bk-table-wrap">
          <table className="bk-table">
            <thead>
              <tr>
                <th>Pocket</th><th>Status</th><th>Seal</th><th>Branch</th><th className="num">Customers</th>
                <th className="num">Items</th><th className="num">Net weight</th><th>Location</th><th>Bank loan</th><th>Checker</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => (
                <tr key={p.pocket_id} className="is-click" onClick={() => open.pocket(p.pocket_id)}>
                  <td><b>{p.pocket_number}</b>{p.revision ? ` R${p.revision}` : ""}</td>
                  <td><Chip status={p.status} /></td>
                  <td>{p.seal_number || "—"}</td>
                  <td>{p.branch_name || p.branch_id}</td>
                  <td className="num">{p.total_customers}</td>
                  <td className="num">{p.total_items}</td>
                  <td className="num">{grams(p.net_weight)}</td>
                  <td>{p.location}</td>
                  <td>{p.bank_loan_number ? `${p.bank_name} · ${p.bank_loan_number}` : "—"}</td>
                  <td>{p.verified_by || (p.status === "DRAFT" ? "—" : <span className="bk-chip is-red">Pending</span>)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!rows.length && <div className="bk-empty">{loading ? "Loading…" : "No pockets yet. Click “New pocket” to group customer gold."}</div>}
        </div>
      </div>

      {creating && (
        <NewPocket
          onClose={() => setCreating(false)}
          onDone={(id) => {
            setCreating(false);
            bump();
            open.pocket(id);
          }}
        />
      )}
    </>
  );
}

/* ─────────────────────── New pocket / add items ─────────────────────── */
export function NewPocket({ onClose, onDone, pocket }) {
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState({});
  const [busy, setBusy] = useState(false);
  const { data, loading } = useBank("/eligible-gold", []);
  const all = data || [];
  const lockedBranch = pocket?.branch_id || all.find((g) => picked[g.gold_id])?.branch_id;

  const rows = all.filter(
    (g) => !q || `${g.customer_name} ${g.phone_number || ""} ${g.packet_number_code || ""} ${g.customer_code || ""}`.toLowerCase().includes(q.toLowerCase()),
  );
  const groups = useMemo(() => {
    const m = new Map();
    rows.forEach((g) => {
      if (!m.has(g.customer_id)) m.set(g.customer_id, []);
      m.get(g.customer_id).push(g);
    });
    return [...m.values()];
  }, [rows]);

  const chosen = all.filter((g) => picked[g.gold_id]);
  const sum = (k) => chosen.reduce((a, g) => a + Number(g[k] || 0), 0);
  const toggle = (g) => setPicked((p) => ({ ...p, [g.gold_id]: !p[g.gold_id] }));
  const toggleCustomer = (list) => {
    const allOn = list.every((g) => picked[g.gold_id]);
    setPicked((p) => {
      const n = { ...p };
      list.forEach((g) => {
        if (!lockedBranch || g.branch_id === lockedBranch || allOn) n[g.gold_id] = !allOn;
      });
      return n;
    });
  };

  const save = async () => {
    setBusy(true);
    const ids = chosen.map((g) => g.gold_id);
    const res = pocket
      ? await send("post", `/pockets/${pocket.pocket_id}/items`, { gold_ids: ids }, `${ids.length} item(s) added`)
      : await send("post", "/pockets", { branch_id: lockedBranch, gold_ids: ids }, "Pocket created");
    setBusy(false);
    if (res) onDone(pocket ? pocket.pocket_id : res.pocket_id);
  };

  return (
    <Drawer
      title={pocket ? `Add gold to ${pocket.pocket_number}` : "New internal pocket"}
      onClose={onClose}
      actions={
        <button type="button" className="reg-btn is-primary" disabled={!chosen.length || busy} onClick={save}>
          {busy ? "Saving…" : pocket ? `Add ${chosen.length} item(s)` : `Create pocket (${chosen.length})`}
        </button>
      }
    >
      <p className="bk-note">
        Pick the gold of active customer loans to put in one physical pocket. Gold already in another pocket is not shown. One
        pocket holds gold of one branch. Ownership stays with each customer.
      </p>
      <section className="reg-summary">
        <div><span>Customers</span><strong>{new Set(chosen.map((g) => g.customer_id)).size}</strong></div>
        <div><span>Items</span><strong>{chosen.length}</strong></div>
        <div><span>Gross / net</span><strong style={{ fontSize: 20 }}>{sum("gross_weight").toFixed(3)} / {sum("net_weight").toFixed(3)} g</strong></div>
        <div><span>Appraised value</span><strong>{money(sum("appraised_value"))}</strong></div>
      </section>
      <div className="bk-bar">
        <SearchBox value={q} onChange={setQ} placeholder="Customer, mobile or packet no." />
      </div>
      <div className="bk-card">
        <div className="bk-table-wrap" style={{ maxHeight: "none" }}>
          <table className="bk-table">
            <thead>
              <tr><th style={{ width: 40 }}></th><th>Packet</th><th>Item</th><th className="num">Gross</th><th className="num">Stone</th><th className="num">Net</th><th className="num">Purity</th><th className="num">Loan</th></tr>
            </thead>
            <tbody>
              {groups.map((list) => {
                const h = list[0];
                const disabled = lockedBranch && h.branch_id !== lockedBranch;
                return (
                  <React.Fragment key={h.customer_id}>
                    <tr className="group-row">
                      <td>
                        <input type="checkbox" disabled={disabled} checked={list.every((g) => picked[g.gold_id])} onChange={() => toggleCustomer(list)} aria-label={`All gold of ${h.customer_name}`} />
                      </td>
                      <td colSpan={7}>
                        {h.customer_name} · {h.customer_code || `#${h.customer_id}`} · {h.phone_number || ""} · branch {h.branch_id}
                        {disabled && " (other branch)"}
                      </td>
                    </tr>
                    {list.map((g) => (
                      <tr key={g.gold_id}>
                        <td><input type="checkbox" disabled={disabled} checked={!!picked[g.gold_id]} onChange={() => toggle(g)} aria-label={`Gold ${g.gold_id}`} /></td>
                        <td>{g.packet_number_code || `Loan #${g.loan_id}`}</td>
                        <td>{g.gold_name || g.gold_type || "Gold"} {g.quantity ? `× ${g.quantity}` : ""}</td>
                        <td className="num">{Number(g.gross_weight).toFixed(3)}</td>
                        <td className="num">{Number(g.stone_weight).toFixed(3)}</td>
                        <td className="num">{Number(g.net_weight).toFixed(3)}</td>
                        <td className="num">{g.purity}</td>
                        <td className="num">{money(g.loan_amount)}</td>
                      </tr>
                    ))}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
          {!groups.length && <div className="bk-empty">{loading ? "Loading…" : "No free gold of active loans."}</div>}
        </div>
      </div>
    </Drawer>
  );
}

/* ─────────────────────────── Pocket drawer ─────────────────────────── */
export function PocketDrawer({ id, onClose, open, bump, role, user }) {
  const { data, reload } = useBank(`/pockets/${id}`, []);
  const [seal, setSeal] = useState("");
  const [moveTo, setMoveTo] = useState("");
  const [moveNote, setMoveNote] = useState("");
  const [docRef, setDocRef] = useState("");
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [check, setCheck] = useState({});
  if (!data) return <Drawer title="Pocket" onClose={onClose}><div className="bk-empty">Loading…</div></Drawer>;

  const p = data.pocket;
  const items = data.items || [];
  const live = items.filter((i) => !i.removed_at);
  const me = String(user?.username || "").toUpperCase();
  const isMaker = String(p.created_by || "").toUpperCase() === me;
  const activeLink = (data.pledges || []).find((l) => !l.released_at);

  const act = async (method, path, body, ok) => {
    setBusy(true);
    const res = await send(method, path, body, ok);
    setBusy(false);
    if (res) {
      setSeal("");
      setMoveTo("");
      setMoveNote("");
      setDocRef("");
      reload();
      bump();
    }
  };

  // Group items by customer for the table.
  const byCustomer = [];
  items.forEach((i) => {
    let g = byCustomer.find((x) => x.id === i.customer_id);
    if (!g) byCustomer.push((g = { id: i.customer_id, name: i.customer_name, code: i.customer_code, rows: [] }));
    g.rows.push(i);
  });

  return (
    <Drawer
      title={<>{p.pocket_number}{p.revision ? ` R${p.revision}` : ""} <Chip status={p.status} /></>}
      onClose={onClose}
      actions={<button type="button" className="reg-btn" onClick={() => printPocketLabel(p, items)}>Print label</button>}
    >
      <div className="bk-card">
        <div className="bk-body">
          <div style={{ marginBottom: 12 }}><Barcode value={p.pocket_number + (p.revision ? "-R" + p.revision : "")} /></div>
          <Facts
            items={[
              ["Branch", p.branch_name || p.branch_id],
              ["Seal number", p.seal_number || "Not sealed"],
              ["Location", p.location],
              ["Custodian", p.custodian],
              ["Customers", p.total_customers],
              ["Items", p.total_items],
              ["Gross weight", grams(p.gross_weight)],
              ["Stone / deduction", grams(p.stone_weight)],
              ["Net weight", grams(p.net_weight)],
              ["Appraised value", money(p.appraised_value)],
              ["Created by", `${p.created_by} · ${when(p.created_at)}`],
              ["Verified by", p.verified_by ? `${p.verified_by} · ${when(p.verified_at)}` : "Not yet"],
              ["Bank pledge", activeLink ? `${activeLink.bank_name} · ${activeLink.bank_loan_number}` : "None"],
            ]}
          />
        </div>
      </div>

      {/* ── Actions by status ── */}
      <div className="bk-card">
        <header><h2>Next step</h2></header>
        <div className="bk-body">
          {p.status === "DRAFT" && (
            <>
              <p className="bk-note">Check every item, put them in the pocket, seal it, then type the seal number. After sealing nothing can be added or removed.</p>
              <div className="bk-form">
                <Field label="Seal number" required>
                  <input type="text" className="bk-in" value={seal} onChange={(e) => setSeal(e.target.value)} placeholder="e.g. SL-004512" />
                </Field>
              </div>
              <div className="bk-actions">
                <button type="button" className="reg-btn" onClick={() => setAdding(true)}>+ Add gold</button>
                <button type="button" className="reg-btn is-primary" disabled={busy || !seal.trim() || !live.length} onClick={() => act("post", `/pockets/${id}/seal`, { seal_number: seal }, "Pocket sealed")}>
                  Seal pocket
                </button>
              </div>
            </>
          )}

          {p.status !== "DRAFT" && !p.verified_by && (
            atLeast(role, "MANAGER") && !isMaker ? (
              <>
                <p className="bk-note">Second-person check: look at the sealed pocket and type the seal number you see on it.</p>
                <div className="bk-form">
                  <Field label="Seal number on the pocket" required>
                    <input type="text" className="bk-in" value={seal} onChange={(e) => setSeal(e.target.value)} />
                  </Field>
                </div>
                <div className="bk-actions">
                  <button type="button" className="reg-btn is-primary" disabled={busy || !seal.trim()} onClick={() => act("post", `/pockets/${id}/verify`, { seal_number: seal }, "Pocket verified")}>
                    Verify pocket
                  </button>
                </div>
              </>
            ) : (
              <p className="bk-note is-red">
                Waiting for a manager (not {p.created_by}) to check the seal and verify this pocket. It cannot move until then.
              </p>
            )
          )}

          {p.verified_by && data.allowed_moves?.length > 0 && (
            <>
              {["IN_VAULT", "SEALED", "RETRIEVED"].includes(p.status) && !activeLink && (
                <p className="bk-note">To send this pocket to a bank, first add it to a bank pledge (Bank Pledges → New pledge).</p>
              )}
              <div className="bk-form">
                <Field label="Move to" required>
                  <select className="bk-in" value={moveTo} onChange={(e) => setMoveTo(e.target.value)}>
                    <option value="">Choose…</option>
                    {data.allowed_moves.map((s) => <option key={s} value={s}>{MOVE_TEXT[s] || s}</option>)}
                  </select>
                </Field>
                <Field label="Document / receipt ref." required={moveTo === "RELEASED_BY_BANK"} hint="Bank receipt, release letter or dispatch register no.">
                  <input type="text" className="bk-in" value={docRef} onChange={(e) => setDocRef(e.target.value)} />
                </Field>
                <Field label="Remarks" wide>
                  <input type="text" className="bk-in" value={moveNote} onChange={(e) => setMoveNote(e.target.value)} placeholder="Who carried it, vehicle, etc." />
                </Field>
              </div>
              <div className="bk-actions">
                <button type="button" className="reg-btn is-primary" disabled={busy || !moveTo} onClick={() => act("post", `/pockets/${id}/move`, { to_status: moveTo, remarks: moveNote, document_ref: docRef }, "Movement recorded")}>
                  Record movement
                </button>
              </div>
            </>
          )}
          {p.verified_by && !data.allowed_moves?.length && <p className="bk-note is-green">No further movement for this pocket.</p>}
        </div>
      </div>

      {/* ── Physical stock check ── */}
      {p.status !== "DRAFT" && !["DISPATCHED", "AT_BANK", "CLOSED", "SUPERSEDED"].includes(p.status) && (
        <div className="bk-card">
          <header><h2>Physical stock check</h2></header>
          <div className="bk-body">
            <p className="bk-note">Look at the pocket in the vault: type the seal number you see and the number of items on its list. A mismatch is recorded and shows in the reconciliation report.</p>
            <div className="bk-form">
              <Field label="Seal number seen" required><input type="text" className="bk-in" value={check.seal || ""} onChange={(e) => setCheck((c) => ({ ...c, seal: e.target.value }))} /></Field>
              <Field label="Items counted"><input type="number" min="0" className="bk-in" value={check.count ?? ""} onChange={(e) => setCheck((c) => ({ ...c, count: e.target.value }))} /></Field>
              <Field label="Remarks"><input type="text" className="bk-in" value={check.remarks || ""} onChange={(e) => setCheck((c) => ({ ...c, remarks: e.target.value }))} /></Field>
            </div>
            <div className="bk-actions">
              <button type="button" className="reg-btn is-primary" disabled={busy || !String(check.seal || "").trim()} onClick={async () => {
                setBusy(true);
                const res = await send("post", `/pockets/${id}/physical-check`, { seal_number: check.seal, item_count: check.count, remarks: check.remarks });
                setBusy(false);
                if (res) {
                  res.match ? toastOk("Matches the system") : toastBad("MISMATCH recorded: " + (!res.seal_ok ? "seal " : "") + (!res.count_ok ? "item count" : ""));
                  setCheck({});
                  reload();
                  bump();
                }
              }}>Record check</button>
            </div>
          </div>
        </div>
      )}

      {/* ── Items by customer ── */}
      <div className="bk-card">
        <header><h2>Customer gold in this pocket</h2><span className="bk-chip">{live.length} items</span></header>
        <div className="bk-table-wrap" style={{ maxHeight: "none" }}>
          <table className="bk-table">
            <thead>
              <tr><th>Packet</th><th>Item</th><th className="num">Gross</th><th className="num">Stone</th><th className="num">Net</th><th className="num">Purity</th><th>Added</th>{p.status === "DRAFT" && <th></th>}</tr>
            </thead>
            <tbody>
              {byCustomer.map((g) => (
                <React.Fragment key={g.id}>
                  <tr className="group-row"><td colSpan={8}>{g.name} · {g.code || `#${g.id}`}</td></tr>
                  {g.rows.map((i) => (
                    <tr key={i.pocket_item_id} className={i.removed_at ? "is-removed" : ""}>
                      <td>{i.packet_number_code}</td>
                      <td>{i.gold_name || "Gold"} {i.quantity ? `× ${i.quantity}` : ""}</td>
                      <td className="num">{Number(i.gross_weight).toFixed(3)}</td>
                      <td className="num">{Number(i.stone_weight).toFixed(3)}</td>
                      <td className="num">{Number(i.net_weight).toFixed(3)}</td>
                      <td className="num">{i.purity}</td>
                      <td>{day(i.added_at)}{i.removed_at ? ` · removed ${day(i.removed_at)}` : ""}</td>
                      {p.status === "DRAFT" && (
                        <td>
                          {!i.removed_at && (
                            <button type="button" className="reg-btn" disabled={busy} onClick={() => act("post", `/pockets/${id}/items/${i.pocket_item_id}/remove`, { reason: "Removed before sealing" }, "Item removed")}>
                              Remove
                            </button>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </React.Fragment>
              ))}
            </tbody>
            <tfoot>
              <tr><td colSpan={2}>Total ({p.total_customers} customers)</td><td className="num">{Number(p.gross_weight).toFixed(3)}</td><td className="num">{Number(p.stone_weight).toFixed(3)}</td><td className="num">{Number(p.net_weight).toFixed(3)}</td><td colSpan={3}></td></tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* ── Pledges + movements ── */}
      {(data.pledges || []).length > 0 && (
        <div className="bk-card">
          <header><h2>Bank pledges</h2></header>
          <table className="bk-table">
            <tbody>
              {data.pledges.map((l) => (
                <tr key={l.link_id} className="is-click" onClick={() => open.pledge(l.pledge_id)}>
                  <td><b>{l.pledge_ref}</b></td><td>{l.bank_name}</td><td>{l.bank_loan_number}</td><td>{l.bank_pocket_number || "—"}</td>
                  <td><Chip status={l.status} /></td><td>{day(l.linked_at)}{l.released_at ? ` → ${day(l.released_at)}` : ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="bk-card">
        <header><h2>Custody history</h2></header>
        <div className="bk-body">
          {(data.movements || []).length ? (
            <ul className="bk-timeline">
              {data.movements.map((m) => (
                <li key={m.movement_id}>
                  <b>{m.movement_type.replace(/_/g, " ").toLowerCase()}</b> — {m.from_location || "?"} → {m.to_location || "?"} <Chip status={m.verification_status} />
                  <span>
                    {when(m.moved_at)} by {m.moved_by}
                    {m.verified_by && ` · checked by ${m.verified_by}`}
                    {m.document_ref && ` · doc ${m.document_ref}`}
                    {m.remarks && ` · ${m.remarks}`}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <div className="bk-empty">No movements yet.</div>
          )}
        </div>
      </div>

      <DocsPanel entity="POCKET" id={id} types={["PHOTO", "DISPATCH_NOTE", "BANK_RECEIPT", "OTHER"]} />

      {adding && (
        <NewPocket
          pocket={p}
          onClose={() => setAdding(false)}
          onDone={() => {
            setAdding(false);
            reload();
            bump();
          }}
        />
      )}
    </Drawer>
  );
}

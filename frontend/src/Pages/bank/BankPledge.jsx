// Bank Pledge module: one page, six tabs (/BankPledge/<tab>).
import React, { useContext, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import MenuBar from "../../Components/MenuBar";
import Header from "../../Components/Header";
import UserContext from "../../Context/UserContext";
import "../../Styles/loan-register.css";
import "../../Styles/bank.css";
import { Chip, SearchBox, useBank, money, grams, day } from "./bankUi";
import { PocketsTab, PocketDrawer } from "./BankPockets";
import { PledgesTab, PledgeDrawer } from "./BankPledges";
import { BanksTab, MovementsTab } from "./BankSetup";
import { RedemptionTab } from "./BankRedemption";
import { ReportsTab } from "./BankReports";
import Api from "../../api/api";
import { toast } from "../../utils/toast";

const TABS = [
  ["overview", "Overview"],
  ["tracking", "Gold Tracking"],
  ["pockets", "Pockets"],
  ["pledges", "Bank Pledges"],
  ["redemption", "Redemption"],
  ["movements", "Movements"],
  ["reports", "Reports"],
  ["banks", "Banks"],
];

export default function BankPledge() {
  const [menuVisible, setMenuVisible] = useState(true);
  const { user } = useContext(UserContext);
  const role = String(user?.role || "").toUpperCase();
  const location = useLocation();
  const tab = location.pathname.split("/")[2] || "overview";
  const title = (TABS.find((t) => t[0] === tab) || TABS[0])[1];

  // Drawers can be opened from any tab.
  const [pocketId, setPocketId] = useState(null);
  const [pledgeId, setPledgeId] = useState(null);
  const [refresh, setRefresh] = useState(0);
  const bump = () => setRefresh((n) => n + 1);
  const open = { pocket: setPocketId, pledge: setPledgeId };

  return (
    <div style={{ position: "relative", display: "flex", minHeight: "100vh" }} className="LoanDetailsPage">
      <MenuBar isVisible={menuVisible} />
      <div className="Loan-Content reg-shell">
        <Header onMenuToggle={() => setMenuVisible((v) => !v)} pageName={`Bank Pledge · ${title}`} />
        <div className="reg bk">
          <nav className="bk-tabs" aria-label="Bank pledge sections">
            {TABS.map(([key, label]) => (
              <Link key={key} to={`/BankPledge/${key}`} className={tab === key ? "is-on" : ""}>
                {label}
              </Link>
            ))}
          </nav>

          {tab === "overview" && <Overview open={open} refresh={refresh} />}
          {tab === "tracking" && <Tracking open={open} />}
          {tab === "pockets" && <PocketsTab open={open} refresh={refresh} bump={bump} role={role} user={user} />}
          {tab === "pledges" && <PledgesTab open={open} refresh={refresh} bump={bump} role={role} />}
          {tab === "movements" && <MovementsTab open={open} refresh={refresh} bump={bump} role={role} user={user} />}
          {tab === "redemption" && <RedemptionTab refresh={refresh} bump={bump} role={role} user={user} />}
          {tab === "reports" && <ReportsTab />}
          {tab === "banks" && <BanksTab role={role} />}

          {pocketId && (
            <PocketDrawer id={pocketId} onClose={() => setPocketId(null)} open={open} bump={bump} role={role} user={user} />
          )}
          {pledgeId && (
            <PledgeDrawer id={pledgeId} onClose={() => setPledgeId(null)} open={open} bump={bump} role={role} user={user} />
          )}
        </div>
      </div>
    </div>
  );
}

/* ───────────────────────────── Overview ───────────────────────────── */
function Overview({ open, refresh }) {
  const { data: s } = useBank("/summary", [refresh]);
  const { data: pledges } = useBank("/pledges?status=ACTIVE", [refresh]);
  const navigate = useNavigate();
  const v = s || {};
  const soon = (pledges || [])
    .filter((p) => p.maturity_date)
    .sort((a, b) => new Date(a.maturity_date) - new Date(b.maturity_date))
    .slice(0, 8);

  return (
    <>
      <section className="reg-summary">
        <div><span>Bank outstanding</span><strong>{money(v.bank_outstanding)}</strong></div>
        <div><span>Bank principal</span><strong>{money(v.bank_principal)}</strong></div>
        <div><span>Interest accrued (est.)</span><strong>{money(v.accrued_interest)}</strong></div>
        <div><span>Gold in pockets</span><strong>{grams(v.gold_weight_in_pockets)}</strong></div>
      </section>
      <section className="reg-summary">
        <div><span>Active pockets</span><strong>{v.active_pockets ?? "—"}</strong></div>
        <div><span>Pockets at bank</span><strong>{v.pockets_at_bank ?? "—"}</strong></div>
        <div><span>Customers linked to banks</span><strong>{v.customers_linked ?? "—"}</strong></div>
        <div><span>Active bank pledges</span><strong>{v.active_pledges ?? "—"}</strong></div>
      </section>

      <div className="bk-card">
        <header><h2>Needs attention</h2></header>
        <div className="bk-body">
          <table className="bk-table">
            <tbody>
              {[
                ["Pockets sealed but not verified by a second person", v.pockets_awaiting_verification, "/BankPledge/pockets"],
                ["Pockets sent to bank, bank receipt not recorded", v.awaiting_bank_ack, "/BankPledge/pockets"],
                ["Draft bank pledges waiting for admin approval", v.draft_pledges, "/BankPledge/pledges"],
                ["Bank loans maturing in the next 30 days", v.upcoming_maturities, "/BankPledge/pledges"],
                ["Custody movements waiting for a checker", v.movements_awaiting_check, "/BankPledge/movements"],
                ["Customer gold releases in progress", v.open_redemptions, "/BankPledge/redemption"],
              ].map(([label, count, to]) => (
                <tr key={label} className="is-click" onClick={() => navigate(to)}>
                  <td>{label}</td>
                  <td className="num">
                    <span className={`bk-chip ${count ? "is-red" : "is-green"}`}>{count ?? 0}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="bk-card">
        <header><h2>Upcoming bank maturities</h2></header>
        {soon.length ? (
          <div className="bk-table-wrap">
            <table className="bk-table">
              <thead>
                <tr><th>Maturity</th><th>Bank</th><th>Bank loan no.</th><th>Pockets</th><th className="num">Settlement</th></tr>
              </thead>
              <tbody>
                {soon.map((p) => (
                  <tr key={p.pledge_id} className="is-click" onClick={() => open.pledge(p.pledge_id)}>
                    <td>{day(p.maturity_date)}</td>
                    <td>{p.bank_name}</td>
                    <td>{p.bank_loan_number}</td>
                    <td>{p.pockets}</td>
                    <td className="num">{money(p.settlement_amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="bk-empty">No active bank pledges.</div>
        )}
      </div>
    </>
  );
}

/* ─────────────────────────── Gold tracking ─────────────────────────── */
function Tracking({ open }) {
  const [q, setQ] = useState("");
  const [rows, setRows] = useState(null);
  const [busy, setBusy] = useState(false);

  const search = async () => {
    if (q.trim().length < 2) {
      toast.warning("Type at least 2 characters");
      return;
    }
    setBusy(true);
    try {
      const res = await Api.get(`/bank/trace?q=${encodeURIComponent(q.trim())}`);
      setRows(res.data?.data || []);
    } catch (err) {
      toast.error(err?.response?.data?.message || "Search failed");
    } finally {
      setBusy(false);
    }
  };

  // Group rows by customer, keep each customer's gold together.
  const groups = [];
  (rows || []).forEach((r) => {
    let g = groups.find((x) => x.customer_id === r.customer_id);
    if (!g) groups.push((g = { customer_id: r.customer_id, head: r, items: [] }));
    g.items.push(r);
  });

  return (
    <>
      <div className="bk-bar">
        <SearchBox
          value={q}
          onChange={setQ}
          onEnter={search}
          placeholder="Customer, mobile, packet no., pocket no., seal no., bank loan no. — or scan a barcode"
        />
        <button type="button" className="reg-btn is-primary" onClick={search} disabled={busy}>
          {busy ? "Searching…" : "Find gold"}
        </button>
      </div>

      {rows === null && (
        <p className="bk-note">
          Search anything: a customer, a mobile number, a gold loan packet number, an internal pocket (PCK-…), a seal
          number, or a bank loan / bank pocket number. A bank loan number shows every customer's gold under it.
        </p>
      )}
      {rows && !rows.length && <div className="bk-card"><div className="bk-empty">Nothing found for “{q}”.</div></div>}

      <div className="bk-trace">
        {groups.map((g) => (
          <div className="bk-card bk-trace-cust" key={g.customer_id}>
            <header>
              <h2>
                {g.head.customer_name} <small>· {g.head.customer_code || `#${g.customer_id}`} · {g.head.phone_number || "no mobile"}</small>
              </h2>
              <span className="bk-chip">{g.items.length} item{g.items.length > 1 ? "s" : ""}</span>
            </header>
            <div className="bk-body">
              {g.items.map((r) => (
                <div className="bk-gold-row" key={`${r.gold_id}-${r.loan_id}`}>
                  <h3>
                    {r.gold_name || r.gold_type || "Gold item"} · {grams(r.net_weight)}{" "}
                    <small style={{ color: "var(--muted)" }}>(gold #{r.gold_id}{r.quantity ? `, qty ${r.quantity}` : ""})</small>
                  </h3>
                  <p className="bk-where">📍 {r.current_location}</p>
                  <div className="bk-chain">
                    <div className={!r.pocket_id ? "is-here" : ""}>
                      <span>Customer packet</span>
                      <b>{r.packet_number_code || `Loan #${r.loan_id}`}</b>
                    </div>
                    <i>→</i>
                    <div
                      className={r.pocket_id && !r.pledge_id ? "is-here" : ""}
                      style={{ cursor: r.pocket_id ? "pointer" : "default" }}
                      onClick={() => r.pocket_id && open.pocket(r.pocket_id)}
                    >
                      <span>Internal pocket</span>
                      <b>{r.pocket_number || "—"}</b>
                      {r.pocket_status && <Chip status={r.pocket_status} />}
                    </div>
                    <i>→</i>
                    <div
                      className={r.pledge_id ? "is-here" : ""}
                      style={{ cursor: r.pledge_id ? "pointer" : "default" }}
                      onClick={() => r.pledge_id && open.pledge(r.pledge_id)}
                    >
                      <span>Bank</span>
                      <b>{r.bank_name || "—"}</b>
                      {r.pledge_status && <Chip status={r.pledge_status} />}
                    </div>
                    <i>→</i>
                    <div>
                      <span>Bank loan / pocket</span>
                      <b>{r.bank_loan_number || "—"}</b>
                      <b style={{ fontWeight: 400 }}>{r.bank_pocket_number || ""}</b>
                    </div>
                  </div>
                  {r.bank_balance && (
                    <p style={{ margin: "0 0 6px" }}>
                      Bank outstanding: <b>{money(r.bank_balance.settlement_amount)}</b> (principal{" "}
                      {money(r.bank_balance.principal_outstanding)} + interest ~{money(r.bank_balance.interest_accrued_estimate)})
                      {r.maturity_date && <> · matures {day(r.maturity_date)}</>}
                    </p>
                  )}
                  <p style={{ margin: "0 0 6px", color: "var(--muted)" }}>
                    Seal: {r.seal_number || "—"} · Custody: {r.location || "BRANCH"}{r.custodian ? ` (${r.custodian})` : ""} · Customer loan{" "}
                    {money(r.loan_amount)} from {day(r.loan_date)}
                  </p>
                  <p className="bk-note" style={{ marginBottom: 6 }}>To give back: {r.redemption}</p>
                  {r.history?.length > 0 && (
                    <details>
                      <summary style={{ cursor: "pointer", color: "var(--maroon)", fontWeight: 600 }}>
                        Pocket &amp; pledge history ({r.history.length})
                      </summary>
                      <ul className="bk-timeline" style={{ marginTop: 10 }}>
                        {r.history.map((h, i) => (
                          <li key={i}>
                            <b>{h.pocket_number}{h.revision ? ` R${h.revision}` : ""}</b>
                            {h.pledge_ref && <> → {h.bank_name} · {h.bank_loan_number} ({h.pledge_status})</>}
                            <span>
                              Added {day(h.added_at)}
                              {h.removed_at && ` · removed ${day(h.removed_at)} (${h.removal_reason || ""})`}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

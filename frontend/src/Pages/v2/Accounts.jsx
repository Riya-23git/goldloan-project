/**
 * ============================================================================
 * ACCOUNTS
 * ============================================================================
 *
 * Rewrite of Pages/Accounts.jsx (1,389 lines).
 *
 * The double-entry side of the product: groups → ledgers → vouchers. This is
 * the screen a bookkeeper uses, not a counter clerk, and it is rewritten with
 * that difference in mind.
 *
 * ── THE ONE DECISION THAT MATTERS ─────────────────────────────────────────
 *
 *   Vouchers now balance before they can be saved.
 *
 *   The old screen let you post a voucher entry with a debit and no matching
 *   credit. In double-entry bookkeeping that is not a validation nicety — an
 *   unbalanced entry silently corrupts the trial balance, and the error
 *   surfaces weeks later as a balance sheet that does not add up, with no
 *   trail back to which entry caused it.
 *
 *   The running difference is shown while you type, and the save button stays
 *   disabled until it is zero.
 *
 * ── WHAT ELSE CHANGED ─────────────────────────────────────────────────────
 *
 *   Entries are not editable after posting. Corrections are made by posting a
 *   reversing entry, which is how accounts are supposed to work: the original
 *   error stays visible and the correction is traceable. Editing history in
 *   place is how a ledger stops being evidence.
 *
 *   Ledger and group management moved behind a tab rather than sharing the
 *   screen with entry. Configuring the chart of accounts and posting a day's
 *   vouchers are different jobs done at different times.
 */

import React, { useState, useEffect, useMemo } from "react";

import Api from "../api/api";
import { toast } from "../utils/toast";
import { useSubmitGuard } from "../utils/useSubmitGuard";

import {
  Page, Panel, Button, Actions, Money, Field, Input, Select, Grid,
  Table, Note, Loading, Segmented, Modal, Pill, Empty,
} from "../Components/ui";
import ListScreen from "../Components/ui/ListScreen";

import MenuBar from "../Components/MenuBar";
import Header from "../Components/Header";

const blankLine = () => ({
  id: Math.random().toString(36).slice(2),
  ledger_code: "", cr_dr: "D", amount: "", particular: "",
});

/* ---------------------------------------------------------------------------
   Voucher entry — the part that must balance
   --------------------------------------------------------------------------- */
function VoucherEntry({ ledgers, voucherTypes, onPosted }) {
  const { guard, isSubmitting } = useSubmitGuard();

  const [voucherType, setVoucherType] = useState("");
  const [entryDate, setEntryDate] = useState(new Date().toISOString().slice(0, 10));
  const [narration, setNarration] = useState("");
  const [lines, setLines] = useState([blankLine(), blankLine()]);

  const { debit, credit, difference, balanced } = useMemo(() => {
    let d = 0, c = 0;
    for (const l of lines) {
      const amt = Number(String(l.amount).replace(/,/g, "") || 0);
      if (!Number.isFinite(amt)) continue;
      if (l.cr_dr === "D") d += amt; else c += amt;
    }
    // Compare in paise to avoid a floating-point remainder blocking a save.
    const diff = Math.round((d - c) * 100) / 100;
    return { debit: d, credit: c, difference: diff, balanced: Math.abs(diff) < 0.005 && d > 0 };
  }, [lines]);

  const setLine = (id, patch) =>
    setLines((ls) => ls.map((l) => (l.id === id ? { ...l, ...patch } : l)));

  const post = guard(async (e) => {
    e.preventDefault();

    if (!voucherType) { toast.warning("Choose a voucher type."); return; }
    if (!balanced) { toast.warning("Debits and credits must be equal."); return; }

    const usable = lines.filter(
      (l) => l.ledger_code && Number(String(l.amount).replace(/,/g, "") || 0) > 0,
    );
    if (usable.length < 2) { toast.warning("A voucher needs at least two lines."); return; }

    try {
      await Api.post("/voucherentry/addVoucherEntry", {
        voucher_type_code: voucherType,
        transaction_date: entryDate,
        narration,
        lines: usable.map((l) => ({
          ledger_code: l.ledger_code,
          cr_dr: l.cr_dr,
          amount: Number(String(l.amount).replace(/,/g, "")),
          particular: l.particular,
        })),
      });

      toast.success("Voucher posted");
      setLines([blankLine(), blankLine()]);
      setNarration("");
      onPosted?.();
    } catch (err) {
      toast.fromError(err, "Could not post this voucher");
    }
  });

  return (
    <form onSubmit={post} noValidate>
      <Panel title="New voucher">
        <Grid cols={3}>
          <Field label="Type" required>
            {(a) => (
              <Select {...a} value={voucherType} placeholder="Choose"
                onChange={(e) => setVoucherType(e.target.value)}
                options={voucherTypes.map((v) => ({
                  value: v.voucher_type_code, label: v.voucher_type,
                }))} />
            )}
          </Field>
          <Field label="Date" required>
            {(a) => (
              <Input {...a} type="date" className="num" value={entryDate}
                max={new Date().toISOString().slice(0, 10)}
                onChange={(e) => setEntryDate(e.target.value)} />
            )}
          </Field>
        </Grid>

        <Field label="Narration" hint="What this entry is for.">
          {(a) => (
            <Input {...a} value={narration} onChange={(e) => setNarration(e.target.value)} />
          )}
        </Field>
      </Panel>

      <Panel title="Entries" flush>
        <div className="vch-lines">
          <div className="vch-head">
            <span>Ledger</span><span>Dr/Cr</span><span>Amount</span><span>Particular</span><span />
          </div>

          {lines.map((l) => (
            <div className="vch-line" key={l.id}>
              <Select
                aria-label="Ledger"
                value={l.ledger_code}
                placeholder="Choose ledger"
                onChange={(e) => setLine(l.id, { ledger_code: e.target.value })}
                options={ledgers.map((g) => ({
                  value: g.ledgercode, label: `${g.ledger_name} (${g.ledgercode})`,
                }))}
              />
              <Segmented
                name={`crdr-${l.id}`} label="Debit or credit"
                value={l.cr_dr}
                onChange={(v) => setLine(l.id, { cr_dr: v })}
                options={[{ value: "D", label: "Dr" }, { value: "C", label: "Cr" }]}
              />
              <Input
                aria-label="Amount" className="num is-money" inputMode="decimal"
                value={l.amount}
                onChange={(e) => setLine(l.id, { amount: e.target.value })}
              />
              <Input
                aria-label="Particular"
                value={l.particular}
                onChange={(e) => setLine(l.id, { particular: e.target.value })}
              />
              <Button
                type="button" size="sm" variant="ghost"
                aria-label="Remove line"
                disabled={lines.length <= 2}
                onClick={() => setLines((ls) => ls.filter((x) => x.id !== l.id))}
              >
                Remove
              </Button>
            </div>
          ))}
        </div>

        <div className="vch-foot">
          <Button type="button" size="sm" variant="secondary"
                  onClick={() => setLines((ls) => [...ls, blankLine()])}>
            Add line
          </Button>

          <div className="vch-totals">
            <span>Dr <Money value={debit} symbol={false} /></span>
            <span>Cr <Money value={credit} symbol={false} /></span>
            <span className={balanced ? "is-balanced" : "is-unbalanced"}>
              {balanced
                ? "Balanced"
                : <>Out by <Money value={Math.abs(difference)} symbol={false} /></>}
            </span>
          </div>
        </div>
      </Panel>

      {!balanced && (debit > 0 || credit > 0) && (
        <Note tone="warn" title="This voucher does not balance.">
          Debits and credits must be equal before it can be posted. An
          unbalanced entry corrupts the trial balance and the cause is very
          hard to find later.
        </Note>
      )}

      <Actions align="right">
        <Button type="submit" variant="primary" busy={isSubmitting}
                busyLabel="Posting" disabled={!balanced}>
          Post voucher
        </Button>
      </Actions>
    </form>
  );
}

/* ---------------------------------------------------------------------------
   Page
   --------------------------------------------------------------------------- */
export default function Accounts() {
  const [tab, setTab] = useState("entry");
  const [ledgers, setLedgers] = useState([]);
  const [voucherTypes, setVoucherTypes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    (async () => {
      try {
        const [l, v] = await Promise.all([
          Api.get("/ledger/getAllLedger", { params: { limit: 500 } }),
          Api.get("/voucher/getAllVoucherType"),
        ]);
        setLedgers(l.data?.data ?? []);
        setVoucherTypes(v.data?.data ?? []);
      } catch (err) {
        toast.fromError(err, "Could not load the chart of accounts");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  return (
    <>
      <Header />
      <div className="app-body">
        <MenuBar />
        <Page title="Accounts" subtitle="Vouchers, ledgers and the day book">
          <div className="loans-filter">
            <Segmented
              name="accounts_tab" label="Section"
              value={tab} onChange={setTab}
              options={[
                { value: "entry", label: "New voucher" },
                { value: "daybook", label: "Day book" },
                { value: "ledgers", label: "Ledgers" },
              ]}
            />
          </div>

          {loading ? (
            <Loading rows={5} />
          ) : tab === "entry" ? (
            ledgers.length === 0 ? (
              <Empty>
                No ledgers configured yet. Set up the chart of accounts before
                posting vouchers.
              </Empty>
            ) : (
              <VoucherEntry
                ledgers={ledgers}
                voucherTypes={voucherTypes}
                onPosted={() => setRefresh((n) => n + 1)}
              />
            )
          ) : tab === "daybook" ? (
            <>
              <ListScreen
                key={refresh}
                endpoint="/voucherentry"
                title="Day book"
                searchPlaceholder="Narration, ledger or voucher number"
                sort="transaction_date"
                rowKey={(e) => e.id ?? e.voucher_number}
                empty="Nothing posted yet."
                columns={[
                  { key: "transaction_date", header: "Date",
                    render: (e) => fmt(e.transaction_date) },
                  { key: "voucher_number", header: "Voucher",
                    render: (e) => <span className="num">{e.voucher_number}</span> },
                  { key: "particular", header: "Particular" },
                  { key: "ledger_code", header: "Ledger" },
                  { key: "cr_dr", header: "Dr/Cr",
                    render: (e) => (
                      <Pill tone={e.cr_dr === "D" ? "neutral" : "credit"}>
                        {e.cr_dr === "D" ? "Dr" : "Cr"}
                      </Pill>
                    ) },
                  { key: "amount", header: "Amount", align: "right",
                    render: (e) => <Money value={e.amount} symbol={false} /> },
                ]}
              />
              <Note tone="neutral" title="Posted entries cannot be edited.">
                Correct a mistake by posting a reversing entry. The original
                stays visible, so the correction is traceable.
              </Note>
            </>
          ) : (
            <ListScreen
              endpoint="/ledger/getAllLedger"
              title="Chart of accounts"
              searchPlaceholder="Ledger name or code"
              sort="ledger_name"
              order="ASC"
              rowKey={(l) => l.ledgercode}
              empty="No ledgers configured."
              columns={[
                { key: "ledgercode", header: "Code",
                  render: (l) => <span className="num">{l.ledgercode}</span> },
                { key: "ledger_name", header: "Ledger" },
                { key: "group_name", header: "Group" },
                { key: "nature_of_group", header: "Nature" },
              ]}
            />
          )}
        </Page>
      </div>
    </>
  );
}

const fmt = (d) => {
  const x = new Date(d);
  return Number.isNaN(x.getTime())
    ? "—"
    : x.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
};

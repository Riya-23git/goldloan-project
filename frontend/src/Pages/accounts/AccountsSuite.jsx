import React, { useState } from "react";
import VoucherEntry from "./VoucherEntry";
import DayBook from "./DayBook";
import TrialBalance from "./TrialBalance";
import "../../Styles/accounts-suite.css";

/**
 * AccountsSuite — the three accounting pages under one tabbed workspace:
 * Voucher Entry (double-entry), Day Book, and Trial Balance.
 */
const TABS = [
  { id: "entry", label: "Voucher Entry", el: VoucherEntry },
  { id: "daybook", label: "Day Book", el: DayBook },
  { id: "trial", label: "Trial Balance", el: TrialBalance },
];

export default function AccountsSuite() {
  const [tab, setTab] = useState("entry");
  const Active = TABS.find((t) => t.id === tab).el;

  return (
    <div className="acx-root">
      <div className="acx-tabs">
        {TABS.map((t) => (
          <button
            key={t.id}
            className={`acx-tab ${tab === t.id ? "on" : ""}`}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div className="acx-tabbody">
        <Active />
      </div>
    </div>
  );
}

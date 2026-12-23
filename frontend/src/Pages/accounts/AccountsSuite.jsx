import React, { useContext, useState } from "react";
import VoucherEntry from "./VoucherEntry";
import DayBook from "./DayBook";
import TrialBalance from "./TrialBalance";
import MenuBar from "../../Components/MenuBar";
import Header from "../../Components/Header";
import UserContext from "../../Context/UserContext";
import "../../Styles/accounts-suite.css";

/**
 * AccountsSuite — the three accounting pages under one tabbed workspace:
 * Voucher Entry (double-entry), Day Book, and Trial Balance.
 *
 * Wrapped in the same MenuBar + Header shell as the Dashboard and the other
 * pages, so the side menu stays visible on /Accounts.
 */
const TABS = [
  { id: "entry", label: "Voucher Entry", el: VoucherEntry },
  { id: "daybook", label: "Day Book", el: DayBook },
  { id: "trial", label: "Trial Balance", el: TrialBalance },
];

export default function AccountsSuite() {
  const { user } = useContext(UserContext) || {};
  const [menuVisible, setMenuVisible] = useState(true);
  const [tab, setTab] = useState("entry");
  const Active = TABS.find((t) => t.id === tab).el;

  return (
    <div className="LoanDetailsPage d-flex" style={{ minHeight: "100vh" }}>
      <MenuBar isVisible={menuVisible} username={user?.username || "User"} />

      <div className="Loan-Content flex-grow-1" style={{ minWidth: 0 }}>
        <Header
          onMenuToggle={() => setMenuVisible((v) => !v)}
          pageName="Accounts"
        />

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
      </div>
    </div>
  );
}

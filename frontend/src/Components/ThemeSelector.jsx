/**
 * ============================================================================
 * THEME SELECTOR — Master Setup shell
 * ============================================================================
 *
 * WEAK-POINT #26: this file was 2,543 lines holding SIX independent
 * components — theme/font pickers, interest scheme setup, tenant config, and
 * three accounting master-data editors. Each had its own state, effects and
 * API calls; they shared nothing but the import block.
 *
 * Consequences of that:
 *   - any state change in one re-rendered the whole tree
 *   - two people could not work on Master Setup without conflicting
 *   - the file was too big to review, so changes went in unread
 *
 * The five panels now live in Components/MasterSetup/:
 *
 *   SchemeSetup.jsx     760 lines   interest schemes and tiers
 *   VoucherType.jsx     352         accounting voucher types
 *   GroupDaetails.jsx   313         accounting groups   [sic — see below]
 *   ConfigSetup.jsx     279         tenant configuration
 *   LedgerDetails.jsx   259         accounting ledgers
 *
 * This file is now just the shell that composes them.
 *
 * NOTE on "GroupDaetails": the typo is in the original component name and is
 * preserved here deliberately, so this split is a pure move with no behaviour
 * change. Rename it in a separate commit where the diff is obviously a rename.
 */

import React, { useState, useEffect, useContext } from "react";
import { ChromePicker } from "react-color";
import { useTheme } from "./ThemeContext";
import MenuBar from "./MenuBar";
import "../Styles/ThemeSelector.css";
import "../Styles/master-setup.css";
import Header from "./Header";
import GoldType from "./MasterSetup/GoldType";
import NomineeRelation from "./MasterSetup/NomineeRelation";
import PaymentType from "./MasterSetup/PaymentMethod";
import ReferralType from "./MasterSetup/Referral";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faCloudUploadAlt,
  faPlus,
  faTrash,
} from "@fortawesome/free-solid-svg-icons";
import {
  PlusCircle,
  Ticket,
  Hash,
  BookOpen,
  Bookmark,
  FolderTree,
  History,
  LayoutGrid,
  FileText,
  ListTree,
  Edit2,
  MoreVertical,
  Tag,
  Activity,
  Info,
  Trash2,
  Search,
  Save,
  Layers,
  CreditCard,
  Building2,
} from "lucide-react";
import Api from "../api/api";
import showModal from "./PopupModels";
import UserContext from "../Context/UserContext";
import AuditLogViewer from "./MasterSetup/AuditHistories";

import { toast } from "../utils/toast";
// Available Fonts

// ── Extracted panels (weak-point #26) ──
import SchemeSetup from "./MasterSetup/SchemeSetup";
import ConfigSetup from "./MasterSetup/ConfigSetup";
import GroupDaetails from "./MasterSetup/GroupDaetails";
import LedgerDetails from "./MasterSetup/LedgerDetails";
import VoucherType from "./MasterSetup/VoucherType";
import { fonts, PAYMENT_TYPE_OPTIONS } from "./MasterSetup/masterSetupConstants";

const ThemeSelector = () => {
  const [menuVisible, setMenuVisible] = useState(true);

  const handleResize = () => {
    if (window.innerWidth > 1300) setMenuVisible(true);
    if (window.innerWidth < 1300) setMenuVisible(false);
  };

  useEffect(() => {
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  const handleClickOutside = () => {
    if (menuVisible && window.innerWidth < 1300) {
      setMenuVisible(false);
    }
  };

  const toggleMenu = () => setMenuVisible((prev) => !prev);

  return (
    <div
      onClick={handleClickOutside}
      style={{ position: "relative" }}
      className="LoanDetailsPage"
    >
      <MenuBar isVisible={menuVisible} username="John" />
      <div className="Tenentcontent">
        <Header onMenuToggle={toggleMenu} pageName="Master Setup" />
        <hr className="divider" />
        <ThemeMain />
      </div>
    </div>
  );
};

export default ThemeSelector;

// =====================
// THEME MAIN COMPONENT
// =====================
function ThemeMain() {
  const { user, setUserRaw } = useContext(UserContext);
  const { theme, updateTheme } = useTheme();
  const [groups, setGroups] = useState([]);
  const [accountLabel, setAccountLabel] = useState("Group Details");

  const [backgroundColor, setBackgroundColor] = useState(
    theme.colors.background,
  );
  const [primaryColor, setPrimaryColor] = useState(theme.colors.primary);
  const [secondaryColor, setSecondaryColor] = useState(theme.colors.secondary);
  const [tertiaryColor, setTertiaryColor] = useState(theme.colors.tertiary);
  const [appLogo, setAppLogo] = useState("");
  const [currentForm, setCurrentForm] = useState("goldType");
  const [isActive, setIsActive] = useState(0);
  const [openDropdown, setOpenDropdown] = useState(false);

  const [selectedFont, setSelectedFont] = useState(
    user?.tenant_app_font || "Nunito",
  );

  const [formData, setFormData] = useState({
    tenant_app_name: user?.tenant_app_name || "",
    tenant_app_logo: user?.tenant_app_logo || "",
    tenant_app_font: user?.tenant_app_font || theme.font || "Nunito",
    tenant_app_themes: theme.colors,
    updated_by: user?.username,
    tenant_name: user?.displayName,
    tenant_id: user?.tenant_id,
  });

  const handleFontChange = (e, font) => {
    e.preventDefault();
    setSelectedFont(font);
    updateTheme({ ...theme, font });
  };

  const handlePrimaryChange = (color) => {
    setPrimaryColor(color.hex);
    updateTheme({
      ...theme,
      colors: {
        background: backgroundColor,
        primary: color.hex,
        secondary: secondaryColor,
        tertiary: tertiaryColor,
      },
    });
  };

  useEffect(() => {
    const handleClickOutside = () => {
      setOpenDropdown(false);
    };

    window.addEventListener("click", handleClickOutside);
    return () => window.removeEventListener("click", handleClickOutside);
  }, []);

  const handleSecondaryChange = (color) => {
    setSecondaryColor(color.hex);
    updateTheme({
      ...theme,
      colors: {
        background: backgroundColor,
        primary: primaryColor,
        secondary: color.hex,
        tertiary: tertiaryColor,
      },
    });
  };

  const handleBackgroundChange = (color) => {
    setBackgroundColor(color.hex);
    updateTheme({
      ...theme,
      colors: {
        background: color.hex,
        primary: primaryColor,
        secondary: secondaryColor,
        tertiary: tertiaryColor,
      },
    });
  };

  const handleTertiaryChange = (color) => {
    setTertiaryColor(color.hex);
    updateTheme({
      ...theme,
      colors: {
        background: backgroundColor,
        primary: primaryColor,
        secondary: secondaryColor,
        tertiary: color.hex,
      },
    });
  };

  const renderForm = () => {
    switch (currentForm) {
      case "goldType":
        return <GoldType />;
      case "nomineeRelation":
        return <NomineeRelation />;
      case "referral":
        return <ReferralType />;
      case "paymentMethod":
        return <PaymentType />;
      case "scheme":
        return <SchemeSetup />;
      case "config":
        return <ConfigSetup />;
      case "groupDetails":
        return <GroupDaetails groups={groups} setGroups={setGroups} />;
      case "ledgerDetails":
        return <LedgerDetails groups={groups} />;
      case "voucherType":
        return <VoucherType />;
      case "histories":
        return <AuditLogViewer />;
      default:
        return null;
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    const res = await Api.get(`/tenant/getTenant/${user?.tenant_id}`, {
      withCredentials: true,
    });
    const t1 = res.data.data;
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;

    const form = new FormData();
    form.append("tenant_app_name", formData.tenant_app_name);
    form.append("tenant_app_logo", formData.tenant_app_logo);
    form.append("tenant_app_font", theme.font);
    form.append("is_active", t1.is_active);
    form.append("otp", t1.otp);
    form.append("otp_type", t1.otp_type);
    form.append("tenant_id", user?.tenant_id);
    form.append("updated_by", user?.username);
    form.append("timezone", timezone);
    form.append("tenant_app_themes", JSON.stringify(theme.colors));
    if (user?.payment_type) {
      form.append("payment_type", JSON.stringify(user.payment_type));
    }

    const result = await showModal("Update Themes?");
    if (!result) return;

    try {
      await Api.put(`/tenant/updateTenantCustomize/${user?.tenant_id}`, form, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      toast.success("Updated Successfully");
    } catch (err) {
      toast.error("Something went wrong");
      return;
    }

    const response = await Api.get(`/tenant/getTenant/${user?.tenant_id}`, {
      withCredentials: true,
    });
    const t = response.data.data;

    const updatedUserData = {
      ...user,
      tenant_app_name: t.tenant_app_name,
      tenant_app_logo: t.tenant_app_logo,
      tenant_app_font: t.tenant_app_font,
      tenant_app_themes: t.tenant_app_themes,
      interest_schemes: t.interest_schemes,
      payment_type: t.payment_type || [],
    };

    setUserRaw(updatedUserData);

    setFormData((prev) => ({
      ...prev,
      tenant_app_logo: t.tenant_app_logo,
      tenant_app_name: t.tenant_app_name,
    }));

    setAppLogo(null);

    updateTheme({
      name: updatedUserData.tenant_app_name,
      logo: updatedUserData.tenant_app_logo,
      font: updatedUserData.tenant_app_font || "Nunito",
      colors: {
        background: updatedUserData.tenant_app_themes.background,
        primary: updatedUserData.tenant_app_themes.primary,
        secondary: updatedUserData.tenant_app_themes.secondary,
        tertiary: updatedUserData.tenant_app_themes.tertiary,
      },
    });
  };

  const handleChange = (e) => {
    const { name, value, files } = e.target;

    if (name === "tenant_app_logo") {
      const file = files ? files[0] : null;
      if (file) {
        setAppLogo(URL.createObjectURL(file));
      }
      setFormData((prev) => ({ ...prev, tenant_app_logo: file }));
      return;
    }

    if (name === "tenant_app_name") {
      setFormData((prev) => ({ ...prev, [name]: value }));
      updateTheme({ ...theme, name: value });
    }
  };

  /* ── Sections ────────────────────────────────────────────────────────────
     Pill tabs across the top, one row, in the order a branch actually sets
     things up: the lists first, then lending rules, then accounts, then
     branding.

     Each carries the label for its own "Add" button, so the primary action is
     always specific — "Add gold type", not a generic "New". A button that
     names what it will create is the difference between confident clicking
     and hesitation.
     ------------------------------------------------------------------------ */
  const TABS = [
    { key: "goldType",        label: "Gold Types",    add: "Add gold type" },
    { key: "nomineeRelation", label: "Nominee",       add: "Add relation" },
    { key: "paymentMethod",   label: "Payment",       add: "Add method" },
    { key: "referral",        label: "Referral",      add: "Add source" },
    { key: "scheme",          label: "Schemes",       add: "Add scheme" },
    { key: "config",          label: "Config",        add: null },
    { key: "groupDetails",    label: "Groups",        add: "Add group" },
    { key: "ledgerDetails",   label: "Ledgers",       add: "Add ledger" },
    { key: "voucherType",     label: "Vouchers",      add: "Add voucher type" },
    { key: "branding",        label: "Appearance",    add: null },
    { key: "histories",       label: "Histories",     add: null },
  ];

  const active = TABS.find((t) => t.key === currentForm) || TABS[0];

  return (
    <div className="ms">
      <div className="ms-wrap">

        <header className="ms-head">
          <div>
            <h1>Master Setup</h1>
            <p>
              Company setup data — the lists clerks pick from, lending schemes,
              the chart of accounts and this branch's appearance.
            </p>
          </div>
          {active.add && (
            <button
              className="ms-add"
              onClick={() => {
                // The panels each own their own form; this focuses it rather
                // than duplicating form state in the shell.
                const el = document.querySelector(".ms-body input, .ms-body select");
                if (el) el.focus();
              }}
            >
              <span aria-hidden="true">+</span> {active.add}
            </button>
          )}
        </header>

        <nav className="ms-tabs" aria-label="Master setup sections">
          {TABS.map((t) => (
            <button
              key={t.key}
              className={currentForm === t.key ? "is-on" : ""}
              aria-current={currentForm === t.key ? "page" : undefined}
              onClick={() => setCurrentForm(t.key)}
            >
              {t.label}
            </button>
          ))}
        </nav>

        <div className="ms-body">
          {currentForm === "ledgerDetails" && (
            <p className="ms-warn">
              <strong>Six of these names are read by the application.</strong>
              INTEREST, PRINCIPLE, OVERDUE, OTHERS, LOANAMOUNT and
              DOCUMENTCHARGES are looked up by name when a payment posts its
              double entry. Rename one and payments stop with
              “ledger_code is required”.
            </p>
          )}

          {currentForm === "branding" ? (
            <form className="ms-brand" onSubmit={handleSubmit}>
              <div className="ms-field">
                <label htmlFor="ms-name">Application name</label>
                <input
                  id="ms-name" className="ms-input" type="text"
                  name="tenant_app_name" value={formData.tenant_app_name}
                  onChange={handleChange} placeholder="Gold Loan"
                />
                <span className="ms-hint">Shown in the sidebar and on printed receipts.</span>
              </div>

              <div className="ms-field">
                <label htmlFor="ms-logo">Logo</label>
                <div className="ms-logo">
                  <span className="ms-logo-prev">
                    {appLogo || formData.tenant_app_logo ? (
                      <img
                        src={appLogo || `${import.meta.env.VITE_PHOTO_URL}/${formData.tenant_app_logo}`}
                        alt="Current logo"
                      />
                    ) : (
                      <em>No logo</em>
                    )}
                  </span>
                  <input
                    id="ms-logo" className="ms-input" type="file"
                    name="tenant_app_logo" accept="image/*" onChange={handleChange}
                  />
                </div>
              </div>

              <div className="ms-field">
                <label>Typeface</label>
                <div className="ms-fonts">
                  {fonts.map((f) => (
                    <button
                      key={f} type="button"
                      className={theme.font === f ? "is-on" : ""}
                      style={{ fontFamily: f }}
                      onClick={() => updateTheme({ ...theme, font: f })}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </div>

              <div className="ms-field">
                <label>Colours</label>
                <div className="ms-colors">
                  {[
                    ["background", "Sidebar"],
                    ["primary", "Primary"],
                    ["secondary", "Secondary"],
                    ["tertiary", "Accent"],
                  ].map(([k, label]) => (
                    <label className="ms-swatch" key={k}>
                      <input
                        type="color"
                        value={theme.colors?.[k] || "#2B1B4C"}
                        onChange={(e) =>
                          updateTheme({
                            ...theme,
                            colors: { ...theme.colors, [k]: e.target.value },
                          })
                        }
                      />
                      <span>{label}</span>
                      <em>{theme.colors?.[k]}</em>
                    </label>
                  ))}
                </div>
                <span className="ms-hint">
                  Applies immediately across the app for everyone in this tenant.
                </span>
              </div>

              <div className="ms-actions">
                <button type="submit" className="ms-add">Save appearance</button>
              </div>
            </form>
          ) : (
            renderForm()
          )}
        </div>
      </div>
    </div>
  );
}

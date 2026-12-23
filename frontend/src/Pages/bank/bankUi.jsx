// Shared helpers for the Bank Pledge pages.
import React, { useCallback, useEffect, useState } from "react";
import Api from "../../api/api";
import { toast } from "../../utils/toast";

export const money = (v) =>
  v === null || v === undefined || v === ""
    ? "—"
    : "₹" + Number(v).toLocaleString("en-IN", { maximumFractionDigits: 2 });

export const grams = (v) =>
  v === null || v === undefined || v === "" ? "—" : `${Number(v).toFixed(3)} g`;

export const day = (v) => {
  if (!v) return "—";
  const d = new Date(v);
  if (isNaN(d)) return String(v);
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
};

export const when = (v) => {
  if (!v) return "—";
  // The DB session runs in UTC (DB_TIMEZONE=+00:00), so "YYYY-MM-DD HH:MM:SS"
  // strings are UTC: mark them so the browser shows local (IST) time.
  const str = String(v);
  const d = new Date(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(str) ? str.replace(" ", "T") + "Z" : str);
  if (isNaN(d)) return String(v);
  return d.toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
};

const STATUS_TONE = {
  DRAFT: "is-grey",
  SEALED: "",
  IN_VAULT: "is-blue",
  DISPATCHED: "is-red",
  AT_BANK: "is-maroon",
  RELEASED_BY_BANK: "is-blue",
  RETRIEVED: "is-green",
  CLOSED: "is-grey",
  SUPERSEDED: "is-grey",
  ACTIVE: "is-maroon",
  PART_RELEASED: "is-blue",
  RENEWED: "is-grey",
  CANCELLED: "is-grey",
  PENDING: "",
  VERIFIED: "is-green",
  REJECTED: "is-red",
  A: "is-green",
  I: "is-grey",
};

const STATUS_TEXT = {
  IN_VAULT: "In vault",
  DISPATCHED: "Sent to bank",
  AT_BANK: "At bank",
  RELEASED_BY_BANK: "Released by bank",
  PART_RELEASED: "Part released",
  A: "Active",
  I: "Inactive",
};

export function Chip({ status }) {
  if (!status) return null;
  const text = STATUS_TEXT[status] || String(status).replace(/_/g, " ").toLowerCase().replace(/^./, (c) => c.toUpperCase());
  return <span className={`bk-chip ${STATUS_TONE[status] ?? ""}`}>{text}</span>;
}

export const errMsg = (err, fallback = "Something went wrong") =>
  err?.response?.data?.message || err?.message || fallback;

/** GET /bank/... → data, with loading + reload. */
export function useBank(path, deps = []) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const load = useCallback(async () => {
    if (!path) return;
    setLoading(true);
    try {
      const res = await Api.get(`/bank${path}`);
      setData(res.data?.data ?? null);
    } catch (err) {
      if (err?.name !== "CanceledError") toast.error(errMsg(err, "Could not load"));
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, ...deps]);
  useEffect(() => {
    load();
  }, [load]);
  return { data, loading, reload: load, setData };
}

/** POST/PUT with toast. Returns data or null on error. */
export async function send(method, path, body, okText) {
  try {
    const res = await Api[method](`/bank${path}`, body || {});
    if (okText) toast.success(okText);
    return res.data?.data ?? {};
  } catch (err) {
    toast.error(errMsg(err));
    return null;
  }
}

export function Drawer({ title, onClose, children, actions }) {
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <>
      <div className="bk-drawer-back" onClick={onClose} />
      <aside className="bk-drawer" role="dialog" aria-label={typeof title === "string" ? title : "Details"}>
        <header>
          <h2>{title}</h2>
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            {actions}
            <button type="button" className="bk-x" onClick={onClose} aria-label="Close">×</button>
          </div>
        </header>
        <div className="bk-drawer-body">{children}</div>
      </aside>
    </>
  );
}

export function Field({ label, required, hint, wide, children }) {
  return (
    <div className={`bk-field${wide ? " is-wide" : ""}`}>
      <label>
        {label} {required && <i>*</i>}
      </label>
      {children}
      {hint && <small>{hint}</small>}
    </div>
  );
}

export function Facts({ items }) {
  return (
    <div className="bk-facts">
      {items.filter(Boolean).map(([k, v]) => (
        <div key={k}>
          <span>{k}</span>
          <b title={typeof v === "string" ? v : undefined}>{v ?? "—"}</b>
        </div>
      ))}
    </div>
  );
}

export function SearchBox({ value, onChange, placeholder, onEnter }) {
  return (
    <label className="reg-search">
      <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
        <circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" strokeWidth="2" />
        <path d="M20 20l-4-4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg>
      <input
        type="search"
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && onEnter && onEnter()}
      />
    </label>
  );
}

const esc = (v) =>
  String(v ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

/** Printable pocket label: pocket no, seal, totals and the customer list. */
export function printPocketLabel(pocket, items) {
  const live = (items || []).filter((i) => !i.removed_at);
  const rows = live
    .map(
      (i, n) =>
        `<tr><td>${n + 1}</td><td>${esc(i.customer_code || i.customer_id)}</td><td>${esc(i.customer_name)}</td>` +
        `<td>${esc(i.packet_number_code)}</td><td>${esc(i.gold_name || "")}</td>` +
        `<td style="text-align:right">${Number(i.net_weight).toFixed(3)}</td></tr>`,
    )
    .join("");
  const w = window.open("", "_blank", "width=800,height=900");
  if (!w) {
    toast.error("Allow pop-ups to print the label");
    return;
  }
  w.document.write(`<!doctype html><html><head><title>${esc(pocket.pocket_number)}</title>
<style>
  body{font-family:Arial,sans-serif;margin:24px;color:#222}
  .lbl{border:2px solid #641f2c;border-radius:10px;padding:16px 20px;margin-bottom:18px}
  .no{font-size:34px;font-weight:800;letter-spacing:2px;color:#641f2c;font-family:'Courier New',monospace}
  .grid{display:grid;grid-template-columns:repeat(3,1fr);gap:6px 18px;margin-top:10px;font-size:13px}
  .grid b{display:block;font-size:15px}
  table{width:100%;border-collapse:collapse;font-size:12px}
  th,td{border:1px solid #ccc;padding:5px 7px;text-align:left}
  th{background:#f5ebd4}
  .sign{display:grid;grid-template-columns:repeat(3,1fr);gap:20px;margin-top:40px;font-size:12px}
  .sign div{border-top:1px solid #333;padding-top:4px}
</style></head><body>
<div class="lbl">
  <div>INTERNAL POCKET</div>
  <div style="display:flex;justify-content:space-between;align-items:center;gap:16px">
    <div class="no">${esc(pocket.pocket_number)}${pocket.revision ? " / R" + esc(pocket.revision) : ""}</div>
    <div>${barcodeSvg(pocket.pocket_number + (pocket.revision ? "-R" + pocket.revision : ""))}</div>
  </div>
  <div class="grid">
    <div>Seal no.<b>${esc(pocket.seal_number || "—")}</b></div>
    <div>Branch<b>${esc(pocket.branch_name || pocket.branch_id)}</b></div>
    <div>Status<b>${esc(pocket.status)}</b></div>
    <div>Customers<b>${esc(pocket.total_customers)}</b></div>
    <div>Items<b>${esc(pocket.total_items)}</b></div>
    <div>Net weight<b>${Number(pocket.net_weight).toFixed(3)} g</b></div>
    <div>Created by<b>${esc(pocket.created_by)}</b></div>
    <div>Verified by<b>${esc(pocket.verified_by || "—")}</b></div>
    <div>Printed<b>${new Date().toLocaleString("en-IN")}</b></div>
  </div>
</div>
<table><thead><tr><th>#</th><th>Cust. code</th><th>Customer</th><th>Packet</th><th>Item</th><th>Net g</th></tr></thead>
<tbody>${rows}</tbody></table>
<div class="sign"><div>Packed by</div><div>Verified by</div><div>Received by</div></div>
<script>window.onload=function(){window.print()}</script>
</body></html>`);
  w.document.close();
}

/* ───────────────────────── Code 128 barcode ─────────────────────────
   Pocket and pledge numbers print as Code 128-B barcodes, which any USB
   barcode scanner reads. The scanner types the number + Enter, so the Gold
   Tracking search box works as the scan field without extra setup. */
const C128 = ("212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 " +
  "123122 123221 223211 221132 221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 232121 " +
  "111323 131123 131321 112313 132113 132311 211313 231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 " +
  "231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 314111 221411 431111 111224 111422 121124 121421 " +
  "141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 111242 121142 121241 114212 " +
  "124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 114131 " +
  "311141 411131 211412 211214 211232 2331112").split(" ");

export function barcodeSvg(text, { height = 48, module = 1.6 } = {}) {
  const chars = String(text || "").split("").map((c) => Math.min(95, Math.max(0, c.charCodeAt(0) - 32)));
  let sum = 104;
  chars.forEach((v, i) => { sum += v * (i + 1); });
  const codes = [104, ...chars, sum % 103, 106];
  let x = 10 * module;
  let bars = "";
  codes.forEach((code) => {
    C128[code].split("").forEach((w, i) => {
      const width = Number(w) * module;
      if (i % 2 === 0) bars += `<rect x="${x.toFixed(2)}" y="0" width="${width.toFixed(2)}" height="${height}"/>`;
      x += width;
    });
  });
  const total = x + 10 * module;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${total.toFixed(0)}" height="${height + 16}" viewBox="0 0 ${total.toFixed(2)} ${height + 16}" role="img" aria-label="Barcode ${esc(text)}"><rect width="100%" height="100%" fill="#fff"/><g fill="#000">${bars}</g><text x="${(total / 2).toFixed(1)}" y="${height + 13}" font-family="monospace" font-size="12" text-anchor="middle">${esc(text)}</text></svg>`;
}

export function Barcode({ value }) {
  if (!value) return null;
  return <span className="bk-barcode" dangerouslySetInnerHTML={{ __html: barcodeSvg(value) }} />;
}

/* ───────────────────────── files ───────────────────────── */
export const fileUrl = (rel) => {
  const base = String(import.meta.env.VITE_PHOTO_URL || "").replace(/\/$/, "");
  return /\/uploads$/i.test(base) ? `${base}/${rel}` : `${base}/Uploads/${rel}`;
};

const DOC_LABEL = { PHOTO: "Photo", BANK_RECEIPT: "Bank receipt", SANCTION_LETTER: "Sanction letter", RELEASE_LETTER: "Release letter", APPROVAL_LETTER: "Approval letter", DISPATCH_NOTE: "Dispatch note", OTHER: "Other" };

/** Upload + list documents for a bank record. Files are never deleted. */
export function DocsPanel({ entity, id, types = ["PHOTO", "BANK_RECEIPT", "OTHER"] }) {
  const { data, reload } = useBank(`/documents?entity=${entity}&id=${id}`, []);
  const [type, setType] = useState(types[0]);
  const [busy, setBusy] = useState(false);
  const upload = async (file) => {
    if (!file) return;
    const fd = new FormData();
    fd.append("entity_type", entity);
    fd.append("entity_id", String(id));
    fd.append("doc_type", type);
    fd.append("file", file);
    setBusy(true);
    try {
      await Api.post("/bank/documents", fd, { headers: { "Content-Type": "multipart/form-data" } });
      toast.success("File saved");
      reload();
    } catch (err) {
      toast.error(errMsg(err, "Upload failed"));
    } finally {
      setBusy(false);
    }
  };
  const docs = data || [];
  return (
    <div className="bk-card">
      <header>
        <h2>Documents &amp; photos</h2>
        <span style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <select className="bk-in" style={{ width: 170 }} value={type} onChange={(e) => setType(e.target.value)} aria-label="Document type">
            {types.map((t) => <option key={t} value={t}>{DOC_LABEL[t] || t}</option>)}
          </select>
          <label className="reg-btn" style={{ cursor: busy ? "wait" : "pointer", margin: 0 }}>
            {busy ? "Uploading…" : "Upload file"}
            <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" hidden disabled={busy}
              onChange={(e) => { upload(e.target.files[0]); e.target.value = ""; }} />
          </label>
        </span>
      </header>
      {docs.length ? (
        <table className="bk-table">
          <tbody>
            {docs.map((d) => (
              <tr key={d.bank_document_id}>
                <td>{DOC_LABEL[d.doc_type] || d.doc_type}</td>
                <td><a href={fileUrl(d.file_path)} target="_blank" rel="noreferrer">{d.original_name || d.file_path.split("/").pop()}</a></td>
                <td>{d.size_bytes ? `${Math.ceil(d.size_bytes / 1024)} KB` : ""}</td>
                <td>{d.uploaded_by} · {when(d.uploaded_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className="bk-empty">No files yet. JPG, PNG, WEBP or PDF up to 5 MB.</div>
      )}
    </div>
  );
}

/** Cash / bank accounts the money can come from or go to. */
export function PayFrom({ value, onChange }) {
  const { data } = useBank("/pay-ledgers", []);
  return (
    <select className="bk-in" value={value || ""} onChange={(e) => onChange(e.target.value)}>
      <option value="">Cash (default)</option>
      {(data || []).map((l) => <option key={l.ledgercode} value={l.ledgercode}>{l.ledger_name} · {l.group_name}</option>)}
    </select>
  );
}

export function downloadCsv(name, rows) {
  if (!rows || !rows.length) return;
  const cols = Object.keys(rows[0]);
  const cell = (v) => {
    const t = v === null || v === undefined ? "" : String(v);
    return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
  };
  const csv = [cols.join(","), ...rows.map((r) => cols.map((c) => cell(r[c])).join(","))].join("\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }));
  a.download = `${name}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

// Admin: run the product-archive maintenance (preview / archive / restore).
// These hit the no-auth /portal/archive-stale/* endpoints. If ARCHIVE_KEY is set
// on the backend, paste it below (remembered in this browser) and it's sent as ?key=.
import React, { useState } from "react";
import { api } from "../api.js";
import { C, PageHead, Card, Btn, ErrorNote, Spinner, inputStyle } from "../ui.jsx";

const KEY_LS = "spp_archive_key";

export default function AdminArchive() {
  const [key, setKey] = useState(() => { try { return localStorage.getItem(KEY_LS) || ""; } catch { return ""; } });
  const [months, setMonths] = useState("2");
  const [preview, setPreview] = useState(null);     // array of {category, wouldArchive|error}
  const [runResult, setRunResult] = useState(null); // array of per-category results
  const [restoreCat, setRestoreCat] = useState("");
  const [restoreId, setRestoreId] = useState("");
  const [restoreResult, setRestoreResult] = useState(null);
  const [busy, setBusy] = useState("");             // which action is running
  const [error, setError] = useState(null);

  const saveKey = (v) => { setKey(v); try { v ? localStorage.setItem(KEY_LS, v) : localStorage.removeItem(KEY_LS); } catch { /* ignore */ } };

  async function doPreview() {
    setBusy("preview"); setError(null); setRunResult(null);
    try { const r = await api.archivePreview(months, key); setPreview(r.databases || (r.category ? [r] : [])); }
    catch (e) { setError(e); } finally { setBusy(""); }
  }
  async function doArchiveAll() {
    if (!confirm(`Archive out-of-stock products not updated in over ${months} month(s), across ALL categories? They move to <category>_archive.db and the working DBs are vacuumed.`)) return;
    setBusy("run"); setError(null);
    try { const r = await api.archiveRun(months, "", key); setRunResult(r.databases || [r]); doPreview(); }
    catch (e) { setError(e); } finally { setBusy(""); }
  }
  async function doArchiveOne(category) {
    if (!confirm(`Archive stale out-of-stock products in "${category}"?`)) return;
    setBusy("run:" + category); setError(null);
    try { const r = await api.archiveRun(months, category, key); setRunResult([r]); doPreview(); }
    catch (e) { setError(e); } finally { setBusy(""); }
  }
  async function doRestore() {
    if (!restoreCat.trim()) { setError(new Error("Enter a category to restore from.")); return; }
    const scope = restoreId.trim() ? `product ${restoreId} in "${restoreCat}"` : `the ENTIRE "${restoreCat}" archive`;
    if (!confirm(`Restore ${scope} back into the live DB?`)) return;
    setBusy("restore"); setError(null); setRestoreResult(null);
    try { setRestoreResult(await api.archiveRestore(restoreCat.trim(), restoreId.trim(), key)); }
    catch (e) { setError(e); } finally { setBusy(""); }
  }

  const lbl = { fontSize: 11, color: "#6b7688", marginBottom: 5 };

  return (
    <div>
      <PageHead title="Archive & cleanup" sub="Move stale out-of-stock products into archive DBs to keep the working catalogue light. Preview is read-only; archive & restore change data." />

      <Card style={{ marginBottom: 16 }}>
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "flex-end" }}>
          <div style={{ flex: 1, minWidth: 220 }}>
            <div style={lbl}>ARCHIVE_KEY (only if set on the backend)</div>
            <input style={inputStyle} value={key} onChange={(e) => saveKey(e.target.value)} placeholder="leave blank if ARCHIVE_KEY is not set" type="password" />
          </div>
          <div>
            <div style={lbl}>Older than (months)</div>
            <input style={{ ...inputStyle, width: 120 }} type="number" min="0" step="0.5" value={months} onChange={(e) => setMonths(e.target.value)} />
          </div>
        </div>
      </Card>

      <ErrorNote error={error} />

      <Card style={{ marginBottom: 16 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap", marginBottom: 12 }}>
          <strong style={{ fontSize: 15 }}>Archive stale out-of-stock products</strong>
          <div style={{ display: "flex", gap: 8 }}>
            <Btn tone="ghost" onClick={doPreview} disabled={!!busy}>{busy === "preview" ? "Checking…" : "Preview counts"}</Btn>
            <Btn tone="danger" onClick={doArchiveAll} disabled={!!busy}>{busy === "run" ? "Archiving…" : "Archive all"}</Btn>
          </div>
        </div>

        {busy === "preview" && !preview ? <Spinner /> : preview && (
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
            <thead><tr style={{ textAlign: "left", color: "#6b7688", fontSize: 11.5 }}><th style={th}>Category</th><th style={th}>Would archive</th><th style={th}></th></tr></thead>
            <tbody>
              {preview.map((d) => (
                <tr key={d.category} style={{ borderTop: "1px solid #eef1f6" }}>
                  <td style={td}>{d.category}</td>
                  <td style={td}>{d.error ? <span style={{ color: "#b23a48" }}>{d.error}</span> : <b>{d.wouldArchive}</b>}</td>
                  <td style={{ ...td, textAlign: "right" }}>
                    {!d.error && d.wouldArchive > 0 && <Btn small tone="danger" onClick={() => doArchiveOne(d.category)} disabled={!!busy}>{busy === "run:" + d.category ? "…" : "Archive"}</Btn>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {runResult && (
          <div style={{ marginTop: 12, background: "#f1fbf6", border: "1px solid #cdeadd", borderRadius: 10, padding: 12, fontSize: 12.5 }}>
            {runResult.map((r) => (
              <div key={r.category} style={{ padding: "2px 0" }}>
                <b>{r.category}</b>: {r.error ? <span style={{ color: "#b23a48" }}>{r.error}</span> : `archived ${r.archivedNow}${r.migratedLegacy ? ` (+${r.migratedLegacy} legacy)` : ""}, ${r.productsRemaining} live, ${r.archiveTotal} in archive${r.vacuumed ? ", vacuumed ✓" : ""}`}
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card>
        <strong style={{ fontSize: 15 }}>Restore from archive</strong>
        <p style={{ fontSize: 12.5, color: "#6b7688", margin: "6px 0 12px" }}>Move product(s) back into the live DB (keeps the original id). Leave the id blank to restore the whole category.</p>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "flex-end" }}>
          <div><div style={lbl}>Category *</div><input style={{ ...inputStyle, width: 160 }} value={restoreCat} onChange={(e) => setRestoreCat(e.target.value)} placeholder="e.g. shoes" /></div>
          <div><div style={lbl}>Product id (optional)</div><input style={{ ...inputStyle, width: 140 }} value={restoreId} onChange={(e) => setRestoreId(e.target.value)} placeholder="e.g. 1" /></div>
          <Btn tone="lime" onClick={doRestore} disabled={!!busy || !restoreCat.trim()}>{busy === "restore" ? "Restoring…" : "Restore"}</Btn>
        </div>
        {restoreResult && (
          <div style={{ marginTop: 12, background: "#f1fbf6", border: "1px solid #cdeadd", borderRadius: 10, padding: 12, fontSize: 12.5 }}>
            {restoreResult.error ? <span style={{ color: "#b23a48" }}>{restoreResult.error}</span>
              : `Restored ${restoreResult.restored} product(s) to "${restoreResult.category}". ${restoreResult.liveTotal} live, ${restoreResult.archiveRemaining} left in archive.`}
          </div>
        )}
      </Card>
    </div>
  );
}

const th = { padding: "6px 8px", fontWeight: 600 };
const td = { padding: "8px" };

import React, { useEffect, useMemo, useState } from "react";
import { Search, RefreshCw } from "lucide-react";
import { api } from "../api.js";
import { C, PageHead, Card, Btn, Badge, Spinner, ErrorNote, Empty, Modal, inputStyle } from "../ui.jsx";

export default function AdminSources() {
  const [sources, setSources] = useState(null);
  const [error, setError] = useState(null);
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("all");
  const [active, setActive] = useState(null); // source being inspected (categories)
  const [editing, setEditing] = useState(null); // source being edited
  const [refreshingAll, setRefreshingAll] = useState(false);
  const [batch, setBatch] = useState({ batchRunning: false, depth: 0 }); // /devproductupdates status
  const [scraping, setScraping] = useState(null); // source id being queued
  const [jdOpen, setJdOpen] = useState(false); // JD wholesalers picker
  const [linkOpen, setLinkOpen] = useState(null); // change-site-link modal: { from, to }
  const [cartpeOpen, setCartpeOpen] = useState(false); // cartpe link audit modal

  useEffect(() => {
    api.adminSources().then((r) => setSources(r.sources || [])).catch(setError);
  }, []);

  // Poll the scrape status so "Scrape now" disables while the big update runs.
  useEffect(() => {
    const load = () => api.adminScrapeStatus().then(setBatch).catch(() => {});
    load();
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, []);

  async function scrapeNow(s) {
    setScraping(s.id);
    try {
      const r = await api.adminScrapeSource(s.id);
      if (typeof r.depth === "number") setBatch((b) => ({ ...b, depth: r.depth }));
      alert(`Queued a scrape for ${s.name || s.id}.${r.depth > 1 ? ` ${r.depth} in the queue.` : ""}`);
    } catch (e) { alert(e.message); }
    finally { setScraping(null); }
  }

  const filtered = useMemo(() => {
    if (!sources) return [];
    return sources.filter((s) =>
      (cat === "all" || s.category === cat) &&
      (!q || s.id.toLowerCase().includes(q.toLowerCase()) || (s.name || "").toLowerCase().includes(q.toLowerCase()) || (s.base_url || "").toLowerCase().includes(q.toLowerCase()))
    );
  }, [sources, q, cat]);

  // categories are free-form now — build the filter from what actually exists
  const cats = useMemo(
    () => [...new Set((sources || []).map((s) => s.category).filter(Boolean))].sort(),
    [sources]
  );

  // Pause = the rotator stops scraping it AND it disappears from the client
  // pickers (the /portal/sources route only returns active). Products already
  // synced to stores stay untouched. Activate reverses it.
  async function setStatus(s, status) {
    if (status === "paused" && !window.confirm(`Pause ${s.name || s.id}? It stops being scraped and clients can no longer attach it.`)) return;
    try {
      await api.adminSetSourceStatus(s.id, status);
      setSources((list) => list.map((x) => (x.id === s.id ? { ...x, status } : x)));
    } catch (e) { alert(e.message); }
  }

  async function remove(s) {
    if (!window.confirm(`Delete ${s.name || s.id}? This removes it from the registry. Scraped products already synced to stores are untouched.`)) return;
    try {
      await api.adminDeleteSource(s.id);
      setSources((list) => list.filter((x) => x.id !== s.id));
    } catch (e) { alert(e.message); }
  }

  async function purgeProducts(s) {
    if (!window.confirm(`Delete ALL scraped products for ${s.name || s.id}? This clears them from the catalogue and every store feed (live + archive). The source stays; a re-scrape would refill it.`)) return;
    try {
      const r = await api.adminDeleteSourceProducts(s.id);
      alert(r.deleted
        ? `Removed ${r.deleted} product(s).`
        : `Removed 0 — no products matched this source on the server.\nCategory: ${r.category || "?"}\nMatched on: ${(r.keys || []).join(", ") || "(no key)"}\n\nThis source may have no scraped products on this backend yet.`);
      setSources((list) => list.map((x) => (x.id === s.id ? { ...x, product_count: 0 } : x)));
    } catch (e) { alert(e.message); }
  }

  function onSaved(updated) {
    setSources((list) => list.map((x) => (x.id === updated.id ? { ...x, ...updated } : x)));
    setEditing(null);
  }

  async function refreshAll() {
    if (!window.confirm("Re-derive every source's categories (+ in-stock counts) from the stored products? Takes a few seconds.")) return;
    setRefreshingAll(true);
    try { const r = await api.adminRefreshAllCategories(); alert(`Refreshed ${r.categories} categories across all sources.`); }
    catch (e) { alert(e.message); }
    finally { setRefreshingAll(false); }
  }

  return (
    <div>
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12 }}>
        <PageHead title="Sources" sub={sources ? `${sources.length} sources in the registry` : "Loading…"} />
        <div style={{ display: "flex", gap: 8, flexShrink: 0 }}>
          <Btn tone="lime" onClick={() => setJdOpen(true)}>+ JD wholesalers</Btn>
          <Btn tone="ghost" onClick={() => setLinkOpen({ from: "", to: "" })}>Change site link</Btn>
          <Btn tone="ghost" onClick={() => setCartpeOpen(true)}>Check cartpe links</Btn>
          <Btn tone="ghost" onClick={refreshAll} disabled={refreshingAll}>
            <RefreshCw size={14} style={{ verticalAlign: "-2px" }} /> {refreshingAll ? "Refreshing…" : "Refresh all categories"}
          </Btn>
        </div>
      </div>
      <ErrorNote error={error} />
      {batch.batchRunning && (
        <div style={{ background: "#fff6e5", border: "1px solid #f0d98a", color: "#8a6100", padding: "8px 12px", borderRadius: 8, fontSize: 12.5, marginBottom: 12 }}>
          A full product update (<code>/devproductupdates</code>) is running — per-source “Scrape now” is paused until it finishes.
        </div>
      )}

      <div style={{ display: "flex", gap: 10, marginBottom: 14 }}>
        <div style={{ position: "relative", flex: 1, maxWidth: 320 }}>
          <Search size={15} style={{ position: "absolute", left: 11, top: 10, color: "#9aa3b2" }} />
          <input style={{ ...inputStyle, paddingLeft: 32 }} placeholder="Search id or name…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <select style={{ ...inputStyle, width: 160 }} value={cat} onChange={(e) => setCat(e.target.value)}>
          <option value="all">All categories</option>
          {cats.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      </div>

      {!sources ? <Spinner /> : (
        <Card style={{ padding: 0, overflow: "hidden" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
            <thead>
              <tr style={{ background: "#f7f8fb", color: "#6b7688", textAlign: "left" }}>
                <th style={th}>Source</th><th style={th}>Category</th><th style={th}>Method</th><th style={th}>Status</th><th style={th}></th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((s) => (
                <tr key={s.id} style={{ borderTop: "1px solid #eef1f6" }}>
                  <td style={td}>
                    <div style={{ fontWeight: 600 }}>{s.name}</div>
                    <div style={{ fontSize: 11.5, color: "#9aa3b2" }}>{s.id} · {s.search_key}</div>
                    {s.base_url && (
                      <a href={s.base_url} target="_blank" rel="noopener noreferrer"
                        style={{ fontSize: 11.5, color: C.sky || "#2f7bd6", textDecoration: "none", wordBreak: "break-all" }}>
                        {s.base_url}
                      </a>
                    )}
                  </td>
                  <td style={td}>{s.category}</td>
                  <td style={td}><code style={{ fontSize: 11.5 }}>{s.method}</code></td>
                  <td style={td}><Badge status={s.status} /></td>
                  <td style={{ ...td, textAlign: "right", whiteSpace: "nowrap" }}>
                    <Btn small tone="lime" disabled={batch.batchRunning || scraping === s.id || s.method === "MANUAL"} onClick={() => scrapeNow(s)}>
                      {scraping === s.id ? "Queued…" : "Scrape now"}
                    </Btn>{" "}
                    <Btn small tone="ghost" onClick={() => setActive(s)}>Categories</Btn>{" "}
                    <Btn small tone="ghost" onClick={() => setEditing(s)}>Edit</Btn>{" "}
                    {!String(s.base_url || "").includes("?") && (
                      <><Btn small tone="ghost" onClick={() => setLinkOpen({ from: hostOf(s.base_url), to: hostOf(s.base_url) })}>Change link</Btn>{" "}</>
                    )}
                    {s.status === "active"
                      ? <Btn small tone="ghost" onClick={() => setStatus(s, "paused")}>Pause</Btn>
                      : <Btn small tone="lime" onClick={() => setStatus(s, "active")}>Activate</Btn>}{" "}
                    <Btn small tone="ghost" onClick={() => purgeProducts(s)}>Delete products</Btn>{" "}
                    <Btn small tone="ghost" onClick={() => remove(s)}>Delete</Btn>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {filtered.length === 0 && <Empty msg="No sources match." />}
        </Card>
      )}

      {active && <CategoriesModal source={active} onClose={() => setActive(null)} />}
      {editing && <EditSourceModal source={editing} onClose={() => setEditing(null)} onSaved={onSaved} />}
      {cartpeOpen && <CartpeAuditModal onClose={(changed) => { setCartpeOpen(false); if (changed) api.adminSources().then((r) => setSources(r.sources || [])).catch(() => {}); }} />}
      {linkOpen && <ChangeLinkModal initial={linkOpen} onClose={(changed) => { setLinkOpen(null); if (changed) api.adminSources().then((r) => setSources(r.sources || [])).catch(() => {}); }} />}
      {jdOpen && <JdWholesalerModal onClose={() => { setJdOpen(false); api.adminSources().then((r) => setSources(r.sources || [])).catch(() => {}); }} />}
    </div>
  );
}

// Browse JD Web & Ship wholesalers and add any one as its own source (so it can
// then be attached to a vendor's store like any other source).
function JdWholesalerModal({ onClose }) {
  const [list, setList] = useState(null);
  const [error, setError] = useState(null);
  const [q, setQ] = useState("");
  const [adding, setAdding] = useState(null); // wholesaler_id being added
  const [addingAll, setAddingAll] = useState(false);
  const [agg, setAgg] = useState(null); // the old "all wholesalers" source, if still present
  const [delAgg, setDelAgg] = useState(false);

  const load = () => {
    api.jdWholesalers().then((r) => setList(r.wholesalers || [])).catch(setError);
    api.jdAggregate().then((r) => setAgg(r.aggregate || null)).catch(() => {});
  };
  useEffect(load, []);

  const [rebuilding, setRebuilding] = useState(false);
  async function rebuild() {
    if (!confirm("Delete ALL JD products from every catalogue and re-crawl every JD source? Use this after a product-format change. Catalogues refill in the background.")) return;
    setRebuilding(true); setError(null);
    try { const r = await api.jdRebuild(); alert(`Wiped ${r.deleted} JD product(s). Re-crawling ${r.recrawling} source(s) in the background.`); }
    catch (e) { setError(e); } finally { setRebuilding(false); }
  }

  async function removeAggregate() {
    if (!confirm("Delete the old \u201cJD Search (all wholesalers)\u201d source and its catalogue? Per-wholesaler sources replace it.")) return;
    setDelAgg(true); setError(null);
    try { const r = await api.jdDeleteAggregate(); alert(r.removed ? `Removed. ${r.products || 0} aggregate product(s) cleared.` : "Already gone."); load(); }
    catch (e) { setError(e); } finally { setDelAgg(false); }
  }

  async function addAll() {
    if (!confirm("Add every new JD wholesaler as a source? Existing jdwebnship versions will be replaced.")) return;
    setAddingAll(true); setError(null);
    try { const r = await api.jdAddAllWholesalers(); alert(`Added ${r.added} wholesaler(s)${r.superseded ? `, replaced ${r.superseded} old jdwebnship source(s)` : ""}${r.failed ? `, ${r.failed} failed` : ""}. They're crawling in the background.`); load(); }
    catch (e) { setError(e); } finally { setAddingAll(false); }
  }

  async function add(w) {
    setAdding(w.wholesaler_id); setError(null);
    try {
      await api.jdAddWholesaler(w.wholesaler_id, w.store_name);
      setList((cur) => cur.map((x) => x.wholesaler_id === w.wholesaler_id ? { ...x, added: true, justAdded: true } : x));
    } catch (e) { setError(e); } finally { setAdding(null); }
  }

  const term = q.trim().toLowerCase();
  const rows = (list || []).filter((w) => !term || String(w.store_name).toLowerCase().includes(term));

  return (
    <Modal title="JD wholesalers" onClose={onClose}>
      <p style={{ fontSize: 12.5, color: "#6b7688", margin: "0 0 10px" }}>
        Add a wholesaler as its own source (METHOD_D). Once added it appears in Sources and can be attached to any vendor's store.
      </p>
      <div style={{ display: "flex", gap: 8 }}>
        <input style={{ ...inputStyle, flex: 1 }} placeholder="Search wholesaler…" value={q} onChange={(e) => setQ(e.target.value)} />
        <Btn tone="lime" onClick={addAll} disabled={addingAll || !list}>{addingAll ? "Adding all…" : "Add all new"}</Btn>
        <Btn tone="danger" onClick={rebuild} disabled={rebuilding}>{rebuilding ? "Rebuilding…" : "Rebuild JD"}</Btn>
      </div>
      {agg && (
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, margin: "10px 0 0", padding: "8px 10px", background: "#fff6ed", border: "1px solid #f0d6b8", borderRadius: 8 }}>
          <span style={{ fontSize: 12.5, color: "#8a5a1a" }}>Old aggregate source <b>{agg.name}</b> still active — it shows products as "JD Search". Remove it once per-wholesaler sources have crawled.</span>
          <Btn small tone="danger" disabled={delAgg} onClick={removeAggregate}>{delAgg ? "Removing…" : "Remove aggregate"}</Btn>
        </div>
      )}
      <ErrorNote error={error} />
      {!list ? <Spinner /> : (
        <div style={{ maxHeight: 420, overflowY: "auto", marginTop: 10 }}>
          {rows.map((w) => (
            <div key={w.wholesaler_id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, padding: "8px 2px", borderTop: "1px solid #eef1f6" }}>
              <div style={{ fontSize: 13, fontWeight: 600 }}>{w.store_name}</div>
              {w.added
                ? <span style={{ fontSize: 12, color: "#2e7d32", fontWeight: 600 }}>{w.justAdded ? "Added · crawling…" : "Added"}</span>
                : <Btn small tone="lime" disabled={adding === w.wholesaler_id} onClick={() => add(w)}>{adding === w.wholesaler_id ? "Adding…" : "Add"}</Btn>}
            </div>
          ))}
          {rows.length === 0 && <Empty msg="No wholesalers match." />}
        </div>
      )}
    </Modal>
  );
}

// Edit a source's config. id is the primary key (referenced by stores) so it's
// read-only; everything else the admin can change. Category is slugged server-side.
function EditSourceModal({ source, onClose, onSaved }) {
  const [form, setForm] = useState({
    name: source.name || "",
    category: source.category || "",
    method: source.method || "METHOD_A",
    base_url: source.base_url || "",
    search_key: source.search_key || "",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  async function save() {
    setBusy(true); setError(null);
    try {
      const r = await api.adminUpdateSource(source.id, form);
      onSaved(r.source || { id: source.id, ...form });
    } catch (e) { setError(e); setBusy(false); }
  }

  return (
    <Modal title={`Edit ${source.name || source.id}`} onClose={onClose}>
      <ErrorNote error={error} />
      <div style={{ fontSize: 11.5, color: "#9aa3b2", marginBottom: 12 }}>Source id <code>{source.id}</code> can't be changed — stores reference it.</div>
      <label style={lbl}>Name
        <input style={inputStyle} value={form.name} onChange={(e) => set("name", e.target.value)} placeholder="Display name" />
      </label>
      <label style={lbl}>Category
        <input style={inputStyle} value={form.category} onChange={(e) => set("category", e.target.value)} placeholder="e.g. watches" />
      </label>
      <label style={lbl}>Method
        <select style={inputStyle} value={form.method} onChange={(e) => set("method", e.target.value)}>
          <option value="METHOD_A">METHOD_A (cartpe classic)</option>
          <option value="METHOD_B">METHOD_B (jdwebnship /categories)</option>
          <option value="METHOD_C">METHOD_C (cartpe.in encrypted API)</option>
          <option value="METHOD_D">METHOD_D (JD Web &amp; Ship API)</option>
          <option value="MANUAL">MANUAL (not auto-scraped)</option>
        </select>
      </label>
      <label style={lbl}>Base URL
        <input style={inputStyle} value={form.base_url} onChange={(e) => set("base_url", e.target.value)} placeholder="https://…" />
      </label>
      <div style={{ fontSize: 11.5, color: "#9aa3b2", margin: "-6px 0 12px" }}>Editing the URL here does not update its products. If the wholesaler moved to a new link, use "Change link" instead.</div>
      <label style={lbl}>Search key
        <input style={inputStyle} value={form.search_key} onChange={(e) => set("search_key", e.target.value)} placeholder="productFetchedFrom LIKE value" />
      </label>
      <div style={{ display: "flex", gap: 8, marginTop: 14 }}>
        <Btn tone="lime" onClick={save} disabled={busy}>{busy ? "Saving…" : "Save changes"}</Btn>
        <Btn tone="ghost" onClick={onClose}>Cancel</Btn>
      </div>
    </Modal>
  );
}

const hostOf = (u) => String(u || "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").split(/[/?#]/)[0];

// Check every cartpe source's link and fix it: existing loads -> keep; moved to the
// other TLD -> switch + rewrite products; both dead -> pause + mark products OOS.
function CartpeAuditModal({ onClose }) {
  const [rep, setRep] = useState(null);     // report (apply:false or true)
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [applied, setApplied] = useState(false);

  async function run(apply) {
    if (apply && !window.confirm("Apply changes? Sources that moved will be switched to the working link (and their products rewritten); sources dead on both links will be paused and all their products set out of stock. Old orders keep their link.")) return;
    setBusy(true); setError(null);
    try { const r = await api.adminCartpeAudit(apply); setRep(r); setApplied(apply); }
    catch (e) { setError(e); }
    finally { setBusy(false); }
  }
  const byAction = (a) => (rep ? rep.sources.filter((x) => x.action === a) : []);
  const Section = ({ action, title, tone }) => {
    const rows = byAction(action);
    if (!rows.length) return null;
    return (
      <div style={{ marginTop: 12 }}>
        <div style={{ fontSize: 12, fontWeight: 700, color: tone, marginBottom: 4 }}>{title} ({rows.length})</div>
        <div style={{ maxHeight: 180, overflowY: "auto", border: "1px solid #e6e9f0", borderRadius: 8 }}>
          {rows.map((x) => (
            <div key={x.id} style={{ padding: "6px 10px", borderBottom: "1px solid #f0f2f6", fontSize: 11.5, color: "#42505f", wordBreak: "break-all" }}>
              <b>{x.name || x.id}</b>{" "}
              {x.action === "moved" && <span>{x.host} → {x.new_host} · {x.products} products</span>}
              {x.action === "deactivated" && <span>{x.host} · {applied ? x.zeroed : x.in_stock} products {applied ? "set out of stock" : "in stock will be hidden"}</span>}
              {x.action === "keep" && <span style={{ color: "#9aa3b2" }}>{x.host}</span>}
            </div>
          ))}
        </div>
      </div>
    );
  };

  return (
    <Modal title="Check cartpe links" onClose={() => onClose(applied)}>
      <ErrorNote error={error} />
      <div style={{ fontSize: 12, color: "#6b7688", marginBottom: 12 }}>
        Probes every cartpe source. Run a check first to see the plan, then apply.
        Checking hits ~80 live sites and takes up to a minute.
      </div>
      {!rep && <Btn tone="lime" onClick={() => run(false)} disabled={busy}>{busy ? "Checking…" : "Check now"}</Btn>}
      {rep && (
        <>
          <div style={{ fontSize: 12.5, fontWeight: 600, color: "#42505f" }}>
            {applied ? "Applied" : "Plan"}: {rep.keep} keep · {rep.moved} move · {rep.deactivated} deactivate
          </div>
          <Section action="moved" title="Moving to the working link" tone="#2a7d5b" />
          <Section action="deactivated" title="Dead on both — pause + out of stock" tone="#b4462f" />
          <Section action="keep" title="Working — no change" tone="#6b7688" />
          {!applied && (rep.moved > 0 || rep.deactivated > 0) && (
            <div style={{ display: "flex", gap: 8, marginTop: 14 }}>
              <Btn tone="lime" onClick={() => run(true)} disabled={busy}>{busy ? "Applying…" : "Apply changes"}</Btn>
              <Btn tone="ghost" onClick={() => setRep(null)} disabled={busy}>Re-check</Btn>
            </div>
          )}
          {applied && <div style={{ marginTop: 14, background: "#eaf7f0", border: "1px solid #bfe3d0", color: "#1f6b4a", padding: "10px 12px", borderRadius: 8, fontSize: 12.5 }}>Done.</div>}
        </>
      )}
    </Modal>
  );
}

// A wholesaler moved to a new site link. Rewrites the source AND its products so
// the next scrape updates them instead of adding every product again. "Old" can
// be one full host (4foxindia.cartpe.in) or a domain many sources share (cartpe.in).
function ChangeLinkModal({ initial, onClose }) {
  const [from, setFrom] = useState(initial.from);
  const [to, setTo] = useState(initial.to);
  const [preview, setPreview] = useState(null); // { sources: [...] }
  const [picked, setPicked] = useState({});     // id -> bool
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [done, setDone] = useState(null);
  const [progress, setProgress] = useState(0);

  async function check() {
    setBusy(true); setError(null); setDone(null);
    try {
      const r = await api.adminChangeSourceLink({ from, to });
      setPreview(r);
      setPicked(Object.fromEntries(r.sources.map((x) => [x.id, true])));
    } catch (e) { setError(e); setPreview(null); }
    finally { setBusy(false); }
  }
  const ids = preview ? preview.sources.filter((x) => picked[x.id]).map((x) => x.id) : [];
  const total = preview ? preview.sources.filter((x) => picked[x.id]).reduce((n, x) => n + x.products, 0) : 0;

  async function apply() {
    if (!window.confirm(`Change the site link of ${ids.length} source(s) and ${total} product(s)? Old orders keep the old link.`)) return;
    // One source per request: a whole domain is ~200k products, too slow for a
    // single HTTP call. Re-running is safe, so a failure part-way just means retry.
    setBusy(true); setError(null);
    const changed = [];
    try {
      for (const id of ids) {
        const r = await api.adminChangeSourceLink({ from, to, ids: [id], apply: true });
        changed.push(...r.sources);
        setProgress(changed.length);
      }
      setPreview(null);
    } catch (e) { setError(e); }
    finally { if (changed.length) setDone({ sources: changed }); setBusy(false); setProgress(0); }
  }

  return (
    <Modal title="Change site link" onClose={() => onClose(!!done)}>
      <ErrorNote error={error} />
      <div style={{ fontSize: 12, color: "#6b7688", marginBottom: 12 }}>
        Use this when a wholesaler's site moved to a new address but the product pages are the same.
        Enter one store (<code>4foxindia.cartpe.in</code>) or a whole domain (<code>cartpe.in</code>) to find every source on it.
      </div>
      <label style={lbl}>Old link
        <input style={inputStyle} value={from} onChange={(e) => { setFrom(e.target.value); setPreview(null); }} placeholder="cartpe.in" />
      </label>
      <label style={lbl}>New link
        <input style={inputStyle} value={to} onChange={(e) => { setTo(e.target.value); setPreview(null); }} placeholder="cartpe.shop" />
      </label>
      <Btn tone="lime" onClick={check} disabled={busy || !from.trim() || !to.trim()}>{busy && !preview ? "Checking…" : "Preview"}</Btn>

      {preview && preview.sources.length === 0 && <Empty msg="No source uses that link." />}
      {preview && preview.sources.length > 0 && (
        <div style={{ marginTop: 14 }}>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, fontWeight: 600, color: "#42505f", marginBottom: 6 }}>
            <span>{ids.length} of {preview.sources.length} sources · {total} products</span>
            <span>
              <a style={{ cursor: "pointer", color: "#2a7d5b" }} onClick={() => setPicked(Object.fromEntries(preview.sources.map((x) => [x.id, true])))}>All</a>{" · "}
              <a style={{ cursor: "pointer", color: "#2a7d5b" }} onClick={() => setPicked({})}>None</a>
            </span>
          </div>
          <div style={{ maxHeight: 280, overflowY: "auto", border: "1px solid #e6e9f0", borderRadius: 8 }}>
            {preview.sources.map((x) => (
              <label key={x.id} style={{ display: "flex", gap: 8, alignItems: "flex-start", padding: "7px 10px", borderBottom: "1px solid #f0f2f6", fontSize: 12, cursor: "pointer" }}>
                <input type="checkbox" checked={!!picked[x.id]} onChange={(e) => setPicked((p) => ({ ...p, [x.id]: e.target.checked }))} />
                <span style={{ flex: 1, minWidth: 0 }}>
                  <b>{x.name || x.id}</b>{x.status !== "active" && <span style={{ color: "#9aa3b2" }}> ({x.status})</span>}
                  <div style={{ color: "#6b7688", wordBreak: "break-all" }}>{x.old_url} → {x.new_url}</div>
                  {x.duplicates > 0 && <div style={{ color: "#8a6100" }}>{x.duplicates} already exist under the new link — the old copies will be removed.</div>}
                  {x.search_key_changed && <div style={{ color: "#8a6100" }}>Search key will become {x.search_key_changed}.</div>}
                </span>
                <span style={{ color: "#42505f", whiteSpace: "nowrap" }}>{x.products} products</span>
              </label>
            ))}
          </div>
          <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
            <Btn tone="lime" onClick={apply} disabled={busy || ids.length === 0}>{busy ? `Changing… ${progress} / ${ids.length}` : `Change ${ids.length} source(s)`}</Btn>
            <Btn tone="ghost" onClick={() => onClose(!!done)}>Cancel</Btn>
          </div>
        </div>
      )}
      {done && (
        <div style={{ marginTop: 14, background: "#eaf7f0", border: "1px solid #bfe3d0", color: "#1f6b4a", padding: "10px 12px", borderRadius: 8, fontSize: 12.5 }}>
          Done — {done.sources.length} source(s) and {done.sources.reduce((n, x) => n + x.products, 0)} product(s) now use the new link.
        </div>
      )}
    </Modal>
  );
}

const lbl = { display: "block", fontSize: 12, fontWeight: 600, color: "#42505f", marginBottom: 12 };

function CategoriesModal({ source, onClose }) {
  const [cats, setCats] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  async function load() {
    setError(null);
    try { setCats((await api.adminSourceCategories(source.id)).categories || []); } catch (e) { setError(e); }
  }
  useEffect(() => { load(); }, [source.id]);

  async function toggle(c) {
    try { await api.adminToggleCategory(source.id, c.cat_name, !c.enabled); load(); } catch (e) { alert(e.message); }
  }
  async function rescrape() {
    setBusy(true);
    try { await api.adminRefreshCategories(source.id, "scrape"); await load(); } catch (e) { setError(e); } finally { setBusy(false); }
  }
  async function refreshFromDb() {
    setBusy(true);
    try { await api.adminRefreshCategories(source.id, "db"); await load(); } catch (e) { setError(e); } finally { setBusy(false); }
  }

  return (
    <Modal title={`${source.name} — categories`} onClose={onClose}>
      <ErrorNote error={error} />
      <div style={{ display: "flex", gap: 8, marginBottom: 12, flexWrap: "wrap" }}>
        <Btn small tone="lime" onClick={refreshFromDb} disabled={busy}>
          <RefreshCw size={13} style={{ verticalAlign: "-2px" }} /> {busy ? "Working…" : "Refresh from products"}
        </Btn>
        <Btn small tone="ghost" onClick={rescrape} disabled={busy}>
          <RefreshCw size={13} style={{ verticalAlign: "-2px" }} /> {busy ? "Scraping…" : "Re-scrape from site"}
        </Btn>
      </div>
      {cats && cats.length > 0 && (
        <div style={{ fontSize: 12, color: "#42505f", marginBottom: 10, padding: "8px 11px", background: "#f7f8fb", borderRadius: 8 }}>
          <strong>{cats.reduce((s, c) => s + (c.product_count || 0), 0).toLocaleString("en-IN")}</strong> total products ·{" "}
          <strong>{cats.reduce((s, c) => s + (c.in_stock_count || 0), 0).toLocaleString("en-IN")}</strong> in stock ·{" "}
          {cats.length} categories
        </div>
      )}
      {!cats ? <Spinner /> : cats.length === 0 ? <Empty msg="No categories. Try refresh from products." /> : (
        <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
          {cats.map((c) => (
            <div key={c.cat_name} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "8px 11px", border: "1px solid #eef1f6", borderRadius: 9 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
                {c.img && <img src={c.img} alt="" style={{ width: 30, height: 30, borderRadius: 6, objectFit: "cover" }} />}
                <div>
                  <div style={{ fontSize: 13, fontWeight: 600, display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    {c.cat_name}
                    {c.no_stock && <span style={{ fontSize: 9.5, fontWeight: 700, color: "#b26a00", background: "#fff3e0", padding: "1px 6px", borderRadius: 4 }}>NO STOCK</span>}
                  </div>
                  <div style={{ fontSize: 11.5, color: "#9aa3b2" }}>{c.product_count} products · {c.in_stock_count} in stock</div>
                </div>
              </div>
              <button onClick={() => toggle(c)} style={{ border: "none", background: c.enabled ? C.lime : "#e6e9f0", color: c.enabled ? C.ink : "#6b7688", padding: "4px 10px", borderRadius: 999, fontSize: 11.5, fontWeight: 700, cursor: "pointer" }}>
                {c.enabled ? "Enabled" : "Disabled"}
              </button>
            </div>
          ))}
        </div>
      )}
    </Modal>
  );
}

const th = { padding: "10px 14px", fontWeight: 600, fontSize: 12 };
const td = { padding: "10px 14px" };

import React, { useEffect, useState, useMemo } from "react";
import { ExternalLink, Plus, ArrowLeft, Search, ArrowRight, Copy, Trash2 } from "lucide-react";
import { api } from "../api.js";
import ShipmentModal from "../components/ShipmentModal.jsx";
import { C, PageHead, Card, Btn, Badge, Field, inputStyle, Spinner, ErrorNote, Empty, Modal, fmtDate, fmtDateTime, storeUrl, ownerPreviewUrl, useIsMobile, useCopyToast } from "../ui.jsx";
import AnalyticsView, { exportAnalyticsCsv } from "../components/AnalyticsView.jsx";
import AudiencePanel from "../components/AudiencePanel.jsx";
import OrderDetailView from "./OrderDetailView.jsx";

const ORDER_STATUSES = ["pending", "confirmed", "shipped", "delivered", "cancelled"];

// Shareable preview access for a not-yet-live store: the link + password anyone
// needs to view the preview copy (like a Shopify store password).
function PreviewAccess({ site, copy }) {
  if (!site.preview_password) return null;
  const url = storeUrl(site.slug);
  const chip = { display: "inline-flex", alignItems: "center", gap: 6, background: "#fff", border: "1px solid #d4d9e3", borderRadius: 8, padding: "4px 8px", fontSize: 12.5, fontFamily: "ui-monospace, monospace" };
  return (
    <div style={{ marginTop: 12, paddingTop: 12, borderTop: "1px dashed #d9dde6", display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10, fontSize: 12.5, color: "#42505f" }}>
      <span style={{ fontWeight: 600 }}>Preview access:</span>
      <a href={url} target="_blank" rel="noreferrer" style={{ ...chip, color: "#3b6fd8", textDecoration: "none" }} title="Open preview">
        {url} <ExternalLink size={12} />
      </a>
      <button type="button" onClick={() => copy(url, "Link copied")} style={{ ...chip, cursor: "pointer" }} title="Copy link">
        <Copy size={12} /> Copy link
      </button>
      <button type="button" onClick={() => copy(site.preview_password, "Password copied")} style={{ ...chip, cursor: "pointer" }} title="Copy password">
        password: <strong>{site.preview_password}</strong>
      </button>
      <span style={{ color: "#8a93a3" }}>Share these to let anyone view the preview before launch.</span>
    </div>
  );
}

// manageId/onExit: the admin Storefronts screen opens ONE store (any owner, e.g.
// after transferring it to a client) straight into its editor.
export default function MyStorefronts({ manageId, onExit } = {}) {
  const [sites, setSites] = useState(null);
  const [error, setError] = useState(null);
  const [creating, setCreating] = useState(false);
  const [selected, setSelected] = useState(null); // site object, or null for list view

  async function load() {
    setError(null);
    try { const s = (await api.myHostedSites(manageId)).sites || []; setSites(s); return s; }
    catch (e) { setError(e); return []; }
  }
  useEffect(() => { load().then((s) => { if (manageId) setSelected(s.find((x) => x.id === manageId) || null); }); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Right after creating a store, jump straight into its guided setup (the new
  // draft is not active, so StoreDetail opens in wizard mode automatically).
  async function openNewSite(newId) {
    setCreating(false);
    const s = await load();
    const ns = s.find((x) => x.id === newId);
    if (ns) setSelected(ns);
  }

  // keep the open detail view's own data (status/expiry) fresh after an edit
  useEffect(() => {
    if (selected && sites) {
      const fresh = sites.find((s) => s.id === selected.id);
      if (fresh) setSelected(fresh);
    }
  }, [sites]); // eslint-disable-line react-hooks/exhaustive-deps

  if (selected) return <StoreDetail site={selected} onBack={() => (manageId ? onExit?.() : setSelected(null))} onChanged={load} />;
  if (manageId) return error ? <ErrorNote error={error} /> : sites ? <Card><Empty msg="Store not found." /><Btn small tone="ghost" onClick={onExit}>Back</Btn></Card> : <Spinner />;

  if (error) return (<div><PageHead title="My storefront" /><ErrorNote error={error} /></div>);
  if (!sites) return (<div><PageHead title="My storefront" /><Spinner /></div>);

  return (
    <div>
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
        <PageHead title="My storefront" sub="A hosted storefront that shows your own branding and your selected products. Buyers check out via WhatsApp." />
        <span data-tour="new-store"><Btn tone="lime" onClick={() => setCreating(true)}><Plus size={15} style={{ verticalAlign: "-2px" }} /> New storefront</Btn></span>
      </div>
      {creating && <CreateSiteModal onClose={() => setCreating(false)} onDone={openNewSite} />}

      {sites.length === 0 ? <div data-tour="store-list"><Card><Empty msg="No storefronts yet. Create one to get a link you can share." /></Card></div> : (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }} data-tour="store-list">
          {sites.map((s) => (
            <Card key={s.id} style={{ cursor: "pointer" }}>
              <div onClick={() => setSelected(s)} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                  {s.logo_url
                    ? <img src={s.logo_url} alt="" style={{ width: 36, height: 36, borderRadius: 8, objectFit: "cover" }} />
                    : <div style={{ width: 36, height: 36, borderRadius: 8, background: "#eef1f6" }} />}
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 14.5 }}>{s.store_name}</div>
                    <div style={{ fontSize: 12, color: "#6b7688", marginTop: 2 }}>
                      {s.slug} · {s.status === "active" ? `expires ${fmtDate(s.expiry_date)}` : "not live yet"}
                    </div>
                  </div>
                </div>
                <Badge status={s.status} />
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

function CreateSiteModal({ onClose, onDone }) {
  const [storeName, setStoreName] = useState("");
  const [slug, setSlug] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  async function submit() {
    if (!storeName.trim()) { setError(new Error("Store name required")); return; }
    setBusy(true); setError(null);
    try { const r = await api.createHostedSite(storeName.trim(), slug.trim() || undefined); onDone(r.site?.id); }
    catch (e) { setError(e); setBusy(false); }
  }

  return (
    <Modal title="New storefront" onClose={onClose}>
      <ErrorNote error={error} />
      <div style={{ fontSize: 12.5, color: "#6b7688", marginBottom: 12 }}>
        Starts as a <strong>draft</strong> — set up branding, products and everything else at your own pace.
        When it's ready, hit <strong>Submit for review</strong> and an admin approves it before it goes live.
      </div>
      <Field label="Store name">
        <input style={inputStyle} value={storeName} onChange={(e) => setStoreName(e.target.value)} placeholder="Your store name" autoFocus />
      </Field>
      <Field label="Link (optional — auto-generated from the name if left blank)">
        <input style={inputStyle} value={slug} onChange={(e) => setSlug(e.target.value)} placeholder="your-store-name" />
      </Field>
      <div style={{ display: "flex", gap: 8, marginTop: 16 }}>
        <Btn tone="lime" onClick={submit} disabled={busy}>{busy ? "Creating…" : "Create storefront"}</Btn>
        <Btn tone="ghost" onClick={onClose}>Cancel</Btn>
      </div>
    </Modal>
  );
}

// Shown in place of a section the live store's plan doesn't include.
function PlanLockNote({ title }) {
  return (
    <Card style={{ background: "#faf7f0", border: "1px solid #ecdfc4" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13.5, color: "#8a6d2f", fontWeight: 700 }}>
        🔒 {title} — not in your plan
      </div>
      <div style={{ fontSize: 12.5, color: "#9a7f45", marginTop: 4 }}>
        Upgrade your plan to unlock this. Ask an admin to move you to a plan that includes it.
      </div>
    </Card>
  );
}

function StoreDetail({ site, onBack, onChanged }) {
  const [srcVer, setSrcVer] = useState(0); // bumped on source change → NavigationPanel refetches its category list
  // New/not-yet-live stores get the step-by-step guided setup; once active the
  // full single-page editor (what we had) is the default. Toggle either way.
  const [mode, setMode] = useState(site.status === "active" ? "edit" : "wizard");
  const [submitting, setSubmitting] = useState(false);
  const [copy, toast] = useCopyToast();
  const bumpSrc = () => setSrcVer((v) => v + 1);
  const isLive = site.status === "active";
  // After a store is live, sections for plan features it doesn't include are
  // locked. Only lock when the plan actually carries a limits object — a missing
  // one (legacy/no plan) means "unknown", so we don't hide features.
  const planLimits = site.plan_limits;
  const locked = (flag) => isLive && !!flag && !!planLimits && !planLimits[flag];

  async function submitForReview() {
    setSubmitting(true);
    try { await api.submitHostedSite(site.id); onChanged?.(); }
    catch (e) { alert(e.message); }
    finally { setSubmitting(false); }
  }

  async function deleteStore() {
    if (!window.confirm(`Delete “${site.store_name}”? This permanently removes the storefront and can't be undone.`)) return;
    try { await api.deleteHostedSite(site.id); onBack(); onChanged?.(); }
    catch (e) { alert(e.message); }
  }

  return (
    <div>
      {toast}
      <button onClick={onBack} style={{ display: "flex", alignItems: "center", gap: 6, background: "none", border: "none", cursor: "pointer", color: "#6b7688", fontSize: 13, padding: 0, marginBottom: 14 }}>
        <ArrowLeft size={15} /> All storefronts
      </button>

      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12, marginBottom: 20 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 22, fontWeight: 700, color: "#1b2230" }}>{site.store_name}</h1>
          <div style={{ marginTop: 6, display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <Badge status={site.status} />
            {site.plan_name && (
              <span title="This storefront's plan" style={{ fontSize: 11.5, fontWeight: 700, color: "#1b2230", background: "#eef6ff", border: "1px solid #cfe0fb", borderRadius: 999, padding: "2px 10px" }}>
                {site.plan_name} plan
              </span>
            )}
            <a href={storeUrl(site.slug)} target="_blank" rel="noreferrer" style={{ fontSize: 12.5, color: "#3b6fd8", display: "flex", alignItems: "center", gap: 4, textDecoration: "none" }}>
              {storeUrl(site.slug)} <ExternalLink size={12} />
            </a>
            <button type="button" onClick={() => copy(storeUrl(site.slug), "Link copied")} title="Copy link" style={{ display: "inline-flex", alignItems: "center", gap: 4, background: "none", border: "none", cursor: "pointer", color: "#6b7688", fontSize: 12 }}>
              <Copy size={13} />
            </button>
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
          <Btn tone="ghost" small onClick={() => setMode((m) => (m === "wizard" ? "edit" : "wizard"))}>
            {mode === "wizard" ? "Edit all settings" : (isLive ? "Customise storefront" : "Guided setup")}
          </Btn>
          {/* Delete is available only while NOT live — an active plan must be
              cancelled first (also enforced server-side). */}
          {!isLive && (
            <button type="button" onClick={deleteStore} title="Delete storefront"
              style={{ display: "inline-flex", alignItems: "center", gap: 5, background: "none", border: "1px solid #f0c2c2", color: "#c0392b", borderRadius: 8, padding: "6px 11px", fontSize: 12.5, fontWeight: 600, cursor: "pointer" }}>
              <Trash2 size={14} /> Delete
            </button>
          )}
        </div>
      </div>

      {site.status === "paused" && (
        <Card style={{ marginBottom: 18, background: "#fdecef", border: "1px solid #f3c2cc" }}>
          <div style={{ fontSize: 13, color: "#a23a4b" }}>
            This storefront is <strong>paused</strong> — buyers can't reach it. It paused because the renewal wasn't paid within the 5-day grace after expiry. Renew from the <strong>Payment</strong> step to bring it back online.
          </div>
          {/* while paused the public store is down, but the owner can still preview
              (and share) it with the preview password */}
          <PreviewAccess site={site} copy={copy} />
        </Card>
      )}
      {site.status === "draft" && (
        <Card style={{ marginBottom: 18, background: "#f4f6fa", border: "1px solid #dfe4ee" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
            <div style={{ fontSize: 13, color: "#42505f", flex: 1, minWidth: 220 }}>
              This storefront is a <strong>draft</strong> — only people with the preview password can see it. Finish setting it up, then submit it for review.
              An admin approves it before it goes live.
            </div>
            <Btn tone="lime" onClick={submitForReview} disabled={submitting}>
              {submitting ? "Submitting…" : "Submit for review"}
            </Btn>
          </div>
          <PreviewAccess site={site} copy={copy} />
        </Card>
      )}
      {site.status !== "active" && site.status !== "paused" && site.status !== "draft" && (
        <Card style={{ marginBottom: 18, background: "#fff7e6", border: "1px solid #f0d9a8" }}>
          <div style={{ fontSize: 13, color: "#8a6d2f" }}>
            This storefront is <strong>{site.status}</strong> — it goes live once an admin approves it and the first payment is made.
            Set up branding and products now so it's ready the moment you pay.
          </div>
          <PreviewAccess site={site} copy={copy} />
        </Card>
      )}

      {mode === "wizard" ? (
        <StoreSetupWizard site={site} srcVer={srcVer} bumpSrc={bumpSrc} onChanged={onChanged} locked={locked} />
      ) : (
        <>
          {locked("analytics") ? <PlanLockNote title="Analytics dashboard" /> : <AnalyticsPanel site={site} />}
          <div style={{ height: 18 }} />
          <ProductsPanel siteId={site.id} onChanged={bumpSrc} />
          <div style={{ height: 18 }} />
          <NavigationPanel key={srcVer} siteId={site.id} />
          <div style={{ height: 18 }} />
          <CategoryMapPanel key={`cm${srcVer}`} site={site} />
          <div style={{ height: 18 }} />
          <HomepagePresetPanel site={site} />
          <div style={{ height: 18 }} />
          <BoxOptionsPanel siteId={site.id} />
          <div style={{ height: 18 }} />
          {locked("custom_domain") ? <PlanLockNote title="Custom domain" /> : <CustomDomainPanel site={site} onChanged={onChanged} />}
          <div style={{ height: 18 }} />
          <SettingsPanel siteId={site.id} />
          <div style={{ height: 18 }} />
          <PaymentPanel site={site} />
          <div style={{ height: 18 }} />
          <FulfilmentPanel site={site} onChanged={onChanged} />
          <div style={{ height: 18 }} />
          <OrdersPanel siteId={site.id} />
        </>
      )}
    </div>
  );
}

// Step-by-step guided setup. Required steps (branding, products) can't be
// skipped; optional ones can. Payment is last and skippable — but the store only
// goes live once it's paid.
function StoreSetupWizard({ site, srcVer, bumpSrc, onChanged, locked = () => false }) {
  const mobile = useIsMobile();
  // "Save & continue" must actually save the current panel first. Each panel that
  // can save registers its save fn here (via registerSave); the nav handler awaits
  // it before advancing, so a half-typed step (esp. uploaded review images) is
  // persisted, not dropped. Stable identity → SettingsPanel registers once/mount.
  const saveRef = React.useRef(null);
  const registerSave = React.useCallback((fn) => { saveRef.current = fn; }, []);
  // Fewer fields per step: the old giant "Branding" panel is split into basics /
  // payments / colours / homepage-content / store-info slices (SettingsPanel
  // section=…), each saving only its own fields.
  const steps = [
    { key: "basics", title: "Store basics", required: true, hint: "Name, logo, contact — the essentials.", render: (v, reg) => <SettingsPanel siteId={site.id} section="basics" onValid={v} registerSave={reg} /> },
    { key: "storeinfo", title: "Store info", required: false, hint: "Optional — address & social links.", render: (v, reg) => <SettingsPanel siteId={site.id} section="storeinfo" registerSave={reg} /> },
    { key: "products", title: "Products", required: true, hint: "Pick sources, then tidy their category names.", render: (v) => (
      <>
        <ProductsPanel siteId={site.id} onChanged={bumpSrc} onValid={v} />
        <div style={{ height: 14 }} />
        {/* Category mapping — populates once at least one source is selected & saved. */}
        <CategoryMapPanel key={`cm-wiz-${srcVer}`} site={site} />
      </>
    ) },
    { key: "homepage", title: "Homepage layout", required: false, hint: "Optional — pick a ready-made layout, and offer paid boxes on your products.", render: (v, reg) => (<>
      <HomepagePresetPanel site={site} />
      <div style={{ height: 18 }} />
      <BoxOptionsPanel siteId={site.id} registerSave={reg} />
    </>) },
    { key: "colours", title: "Colours", required: false, hint: "Optional — your brand palette.", render: (v, reg) => <SettingsPanel siteId={site.id} section="theme" registerSave={reg} /> },
    { key: "content", title: "Homepage content", required: false, hint: "Optional — hero, announcement, reviews.", render: (v, reg) => <SettingsPanel siteId={site.id} section="content" registerSave={reg} /> },
    { key: "productpage", title: "Product page blocks", required: false, hint: "Optional — shipping info, policy accordions, how-it-works, prepaid banner.", render: (v, reg) => <SettingsPanel siteId={site.id} section="productpage" registerSave={reg} /> },
    { key: "offerpopup", title: "Offer popup", required: false, hint: "Optional — a WhatsApp lead-capture popup shown on every page.", render: (v, reg) => <SettingsPanel siteId={site.id} section="offerpopup" registerSave={reg} /> },
    { key: "navigation", title: "Navigation & front page", required: false, hint: "Optional — curate your menu and home page.", render: (v, reg) => <NavigationPanel key={srcVer} siteId={site.id} registerSave={reg} /> },
    { key: "pricing", title: "Pricing markup", required: false, hint: "Optional — markup bands over cost price.", render: (v, reg) => <SettingsPanel siteId={site.id} section="pricing" registerSave={reg} /> },
    { key: "policies", title: "Policies", required: false, hint: "Optional — shipping, returns, privacy, terms.", render: (v, reg) => <SettingsPanel siteId={site.id} section="policies" registerSave={reg} /> },
    { key: "analytics", title: "Analytics pixels", required: false, hint: "Optional — GA4 & Meta Pixel IDs.", render: (v, reg) => <SettingsPanel siteId={site.id} section="analytics" registerSave={reg} /> },
    { key: "payments", title: "Own payment gateway", required: false, hint: "Optional — your UPI for direct checkout.", render: (v, reg) => <SettingsPanel siteId={site.id} section="payments" site={site} registerSave={reg} /> },
    { key: "shipping", title: "Courier accounts", required: false, hint: "Optional — connect Selloship or JD Web & Ship to book parcels.", render: () => <Card><CourierAccounts site={site} bare /></Card> },
    { key: "domain", title: "Custom domain", required: false, lockFlag: "custom_domain", hint: "Optional — use your own domain.", render: () => <CustomDomainPanel site={site} onChanged={onChanged} /> },
    { key: "golive", title: "Submit & go live", required: false, hint: "Pick a plan, submit for approval, and pay to go live.", render: () => <GoLivePanel site={site} onChanged={onChanged} /> },
  ];
  const [i, setI] = useState(0);
  const step = steps[i];
  const last = i === steps.length - 1;
  // Per-step validation: required steps can't advance until valid.
  const [curValid, setCurValid] = useState(true);
  useEffect(() => { setCurValid(!steps[i].required); }, [i]); // eslint-disable-line react-hooks/exhaustive-deps
  const blocked = step.required && !curValid;
  const stepLocked = locked(step.lockFlag);

  // A step shows ✓ once it's behind us OR it already holds saved data, so jumping
  // around keeps completed sections ticked (not just the ones before the cursor).
  const [settings, setSettings] = useState(null);
  const refreshSettings = () => api.hostedSiteSettings(site.id).then((r) => setSettings(r.settings || {})).catch(() => {});
  useEffect(() => { refreshSettings(); }, [site.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const hasData = (key) => {
    const s = settings || {};
    switch (key) {
      case "basics": return !!(s.store_name && s.logo_url);
      case "payments": return !!s.upi_id;
      case "content": return !!(s.announcement || s.hero?.title || s.about || (s.reviews || []).filter((u) => String(u).trim()).length);
      case "storeinfo": return !!(s.address?.line1 || Object.values(s.social_urls || {}).some(Boolean));
      case "policies": return !!(s.policies && Object.values(s.policies).some((v) => String(v || "").trim()));
      case "pricing": return !!(s.pricing && s.pricing.bands && !s.pricing.using_default);
      case "analytics": return !!(s.analytics?.ga4_id || s.analytics?.meta_pixel_id);
      case "domain": return !!site.custom_domain;
      default: return false;
    }
  };
  const done = (j) => j < i || hasData(steps[j].key);

  // Save the current panel (if it registered a save), then advance. On a save
  // error we stay put so the panel's own error note is seen and nothing is lost.
  const goNext = async () => {
    try { if (saveRef.current && (await saveRef.current()) === false) return; } catch { return; }
    await refreshSettings();
    setI((n) => n + 1);
  };

  // On the last step we visit the storefront (live if active, else the preview).
  const visitSite = () => window.open(ownerPreviewUrl(site), "_blank", "noopener");

  if (mobile) return (
    <div>
      {/* horizontal step chips */}
      <div style={{ display: "flex", gap: 6, overflowX: "auto", paddingBottom: 8, marginBottom: 14, WebkitOverflowScrolling: "touch" }}>
        {steps.map((s, j) => (
          <button key={s.key} onClick={() => setI(j)}
            style={{ flex: "0 0 auto", display: "flex", alignItems: "center", gap: 6, border: "none", cursor: "pointer",
              background: j === i ? "#1b2230" : "#eef1f6", color: j === i ? "#fff" : "#42505f", borderRadius: 999, padding: "7px 12px", fontSize: 12.5, fontWeight: j === i ? 700 : 500 }}>
            <span style={{ width: 18, height: 18, borderRadius: 999, display: "grid", placeItems: "center", fontSize: 10.5, background: done(j) ? "#34C08A" : j === i ? "#fff" : "#d4d9e3", color: "#1b2230" }}>{done(j) && j !== i ? "✓" : j + 1}</span>
            {s.title}
          </button>
        ))}
      </div>
      <div style={{ marginBottom: 12 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <h2 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: "#1b2230" }}>{step.title}</h2>
          <Badge status={step.required ? "required" : "optional"} />
        </div>
        <div style={{ fontSize: 12.5, color: "#6b7688", marginTop: 4 }}>{step.hint}</div>
      </div>
      <div key={step.key}>{stepLocked ? <PlanLockNote title={step.title} /> : step.render(setCurValid, registerSave)}</div>
      {blocked && <div style={{ fontSize: 12, color: "#b26a00", marginTop: 10 }}>Fill the required fields on this step to continue.</div>}
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 18, position: "sticky", bottom: 0, background: C.paper, paddingTop: 10, paddingBottom: 6 }}>
        <Btn tone="ghost" disabled={i === 0} onClick={() => setI((n) => Math.max(0, n - 1))}>← Back</Btn>
        <div style={{ flex: 1 }} />
        {!last && <Btn tone="lime" disabled={blocked} onClick={goNext}>Save &amp; continue →</Btn>}
        {last && <Btn tone="lime" onClick={visitSite}>Visit my site ↗</Btn>}
      </div>
    </div>
  );

  return (
    <div style={{ display: "grid", gridTemplateColumns: "220px 1fr", gap: 20, alignItems: "start" }}>
      {/* step rail */}
      <Card style={{ position: "sticky", top: 16 }}>
        <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 10 }}>Setup steps</div>
        <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
          {steps.map((s, j) => (
            <button key={s.key} onClick={() => setI(j)}
              style={{ display: "flex", alignItems: "center", gap: 9, textAlign: "left", border: "none", cursor: "pointer",
                background: j === i ? "#eef6ff" : "transparent", borderRadius: 8, padding: "8px 10px", fontSize: 12.5,
                color: j === i ? "#1b2230" : "#42505f", fontWeight: j === i ? 700 : 500 }}>
              <span style={{ width: 20, height: 20, borderRadius: 999, display: "grid", placeItems: "center", fontSize: 11,
                background: done(j) && j !== i ? "#34C08A" : j === i ? "#1b2230" : "#e6e9f0", color: j === i ? "#fff" : "#1b2230" }}>
                {done(j) && j !== i ? "✓" : j + 1}
              </span>
              <span style={{ flex: 1 }}>{s.title}</span>
              {!s.required && <span style={{ fontSize: 10, color: "#9aa3b2" }}>optional</span>}
            </button>
          ))}
        </div>
      </Card>

      {/* current step */}
      <div>
        <div style={{ marginBottom: 12 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700, color: "#1b2230" }}>{step.title}</h2>
            <Badge status={step.required ? "required" : "optional"} />
          </div>
          <div style={{ fontSize: 12.5, color: "#6b7688", marginTop: 4 }}>{step.hint}</div>
        </div>

        <div key={step.key}>{stepLocked ? <PlanLockNote title={step.title} /> : step.render(setCurValid, registerSave)}</div>
        {blocked && <div style={{ fontSize: 12, color: "#b26a00", marginTop: 10 }}>Fill the required fields on this step to continue.</div>}

        <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 18 }}>
          <Btn tone="ghost" disabled={i === 0} onClick={() => setI((n) => Math.max(0, n - 1))}>← Back</Btn>
          <div style={{ flex: 1 }} />
          {!step.required && !last && <Btn tone="ghost" onClick={() => setI((n) => n + 1)}>Skip</Btn>}
          {!last && <Btn tone="lime" disabled={blocked} onClick={goNext}>Save &amp; continue →</Btn>}
          {last && <Btn tone="lime" onClick={visitSite}>Visit my storefront ↗</Btn>}
        </div>
      </div>
    </div>
  );
}

// Final wizard step: pick a plan, submit the draft for admin approval, then pay
// to go live. Adapts to the store's current status so the one panel carries the
// whole journey draft → pending → approved → active.
function GoLivePanel({ site, onChanged }) {
  const [plans, setPlans] = useState(null);
  const [planId, setPlanId] = useState(site.plan_id || null);
  const [invoices, setInvoices] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    api.publicPlans().then((r) => { const ps = r.plans || []; setPlans(ps); setPlanId((p) => p || ps[0]?.id || null); }).catch(setError);
    api.invoices().then((r) => setInvoices((r.invoices || []).filter((iv) => iv.enrollment_id === site.id))).catch(() => {});
  }, [site.id]);

  const unpaid = (invoices || []).find((iv) => iv.status !== "paid");
  const planCur = (v, p) => (p.currency === "INR" || !p.currency ? "₹" : p.currency + " ") + (Number(v) || 0).toLocaleString("en-IN");
  const planMoney = (p) => planCur(p.price, p) + " / " + (p.interval || "month");
  const previewUrl = ownerPreviewUrl(site);

  async function submit() {
    if (!planId) { setError(new Error("Pick a plan first")); return; }
    setBusy(true); setError(null);
    try { await api.submitHostedSite(site.id, { plan_id: planId }); onChanged?.(); }
    catch (e) { setError(e); } finally { setBusy(false); }
  }
  async function pay(id) {
    setBusy(true); setError(null);
    try { const r = await api.payInvoice(id); if (r.payment_url) window.location.href = r.payment_url; else setError(new Error("No payment URL returned.")); }
    catch (e) { setError(e); setBusy(false); }
  }

  return (
    <Card>
      <ErrorNote error={error} />

      {site.status === "active" ? (
        <div>
          <div style={{ fontSize: 15, fontWeight: 700, color: "#2e7d32", marginBottom: 4 }}>✓ Your storefront is live</div>
          <div style={{ fontSize: 12.5, color: "#6b7688", marginBottom: 14 }}>
            {site.expiry_date ? `Renews on ${fmtDate(site.expiry_date)}.` : ""} Share your link and start selling.
          </div>
          <a href={previewUrl} target="_blank" rel="noreferrer"><Btn tone="lime">Visit your live site ↗</Btn></a>
        </div>
      ) : (
        <>
          {/* plan picker — editable while it's still a draft */}
          <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 4 }}>Pick a plan</div>
          <div style={{ fontSize: 12.5, color: "#6b7688", marginBottom: 12 }}>Choose the plan your storefront runs on. You'll pay once an admin approves it.</div>
          {!plans ? <Spinner /> : plans.length === 0 ? (
            <div style={{ fontSize: 13, color: "#8a6d2f", marginBottom: 12 }}>No plans available yet — an admin needs to publish one.</div>
          ) : (
            <div style={{ display: "grid", gap: 8, marginBottom: 16 }}>
              {plans.map((p) => {
                const on = planId === p.id;
                const locked = site.status !== "draft";
                return (
                  <button key={p.id} disabled={locked} onClick={() => setPlanId(p.id)}
                    style={{ textAlign: "left", cursor: locked ? "default" : "pointer", border: on ? "2px solid #34C08A" : "1px solid #e6e9f0", borderRadius: 10, padding: "11px 13px", background: "#fff", opacity: locked && !on ? 0.5 : 1 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                      <span style={{ fontWeight: 700, fontSize: 14 }}>{p.name}</span>
                      <span style={{ fontWeight: 700, fontSize: 13.5 }}>
                        {p.discount_price != null && p.discount_price !== ""
                          ? <>{planCur(p.discount_price, p)} <span style={{ textDecoration: "line-through", color: "#9aa3b2", fontWeight: 400 }}>{planCur(p.price, p)}</span> / {p.interval || "month"}</>
                          : planMoney(p)}
                      </span>
                    </div>
                    {p.description && <div style={{ fontSize: 12, color: "#6b7688", marginTop: 3 }}>{p.description}</div>}
                    {Array.isArray(p.features) && p.features.length > 0 && (
                      <ul style={{ margin: "6px 0 0", padding: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: 2 }}>
                        {p.features.map((ft, i) => <li key={i} style={{ fontSize: 11.5, color: "#42505f" }}>✓ {ft}</li>)}
                      </ul>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {/* status-adaptive action */}
          {site.status === "draft" && (
            <Btn tone="lime" disabled={busy || !planId} onClick={submit}>{busy ? "Submitting…" : "Submit for approval"}</Btn>
          )}
          {site.status === "pending" && (
            <div style={{ fontSize: 13, color: "#8a6d2f", background: "#fff7e6", border: "1px solid #f0d9a8", borderRadius: 10, padding: 12 }}>
              ⏳ Submitted — <strong>awaiting admin approval</strong>. You'll get an invoice to pay here the moment it's approved.
            </div>
          )}
          {site.status === "approved" && (
            !invoices ? <Spinner /> : unpaid ? (
              <div style={{ border: "1px solid #eef1f6", borderRadius: 10, padding: 14, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 14 }}>{unpaid.invoice_no} · ₹{Number(unpaid.amount).toLocaleString("en-IN")}</div>
                  <div style={{ fontSize: 12, color: "#6b7688", marginTop: 2 }}>Approved — pay to go live.</div>
                </div>
                <Btn tone="lime" disabled={busy} onClick={() => pay(unpaid.id)}>{busy ? "Redirecting…" : "Pay now"}</Btn>
              </div>
            ) : (
              <div style={{ fontSize: 13, color: "#2e7d32" }}>✓ Approved — your invoice is being prepared.</div>
            )
          )}

          <div style={{ marginTop: 14, paddingTop: 12, borderTop: "1px dashed #e6e9f0", fontSize: 12.5 }}>
            <a href={previewUrl} target="_blank" rel="noreferrer" style={{ color: "#3b6fd8", textDecoration: "none" }}>Preview your storefront ↗</a>
            <span style={{ color: "#9aa3b2" }}> — see it before it goes live (uses your preview password).</span>
          </div>
        </>
      )}
    </Card>
  );
}

// Payment step: shows the store's latest invoice and a Pay button. Paying
// activates the store (and renews it when it's expired/paused).
function PaymentPanel({ site }) {
  const [invoices, setInvoices] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.invoices().then((r) => setInvoices((r.invoices || []).filter((iv) => iv.enrollment_id === site.id))).catch(setError);
  }, [site.id]);

  async function pay(id) {
    setBusy(true); setError(null);
    try { const r = await api.payInvoice(id); if (r.payment_url) window.location.href = r.payment_url; else setError(new Error("No payment URL returned.")); }
    catch (e) { setError(e); setBusy(false); }
  }

  const unpaid = (invoices || []).find((iv) => iv.status !== "paid");

  return (
    <Card>
      <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 4 }}>Payment &amp; go live</div>
      <div style={{ fontSize: 12.5, color: "#6b7688", marginBottom: 12 }}>
        Your storefront goes live once payment is made. It stays active for a month; near expiry you'll be reminded, with a 5-day grace before it pauses.
      </div>
      <ErrorNote error={error} />
      {site.status === "active" && (
        <div style={{ fontSize: 13, color: "#2e7d32", marginBottom: 10 }}>
          ✓ This storefront is <strong>live</strong>{site.expiry_date ? ` — renews on ${fmtDate(site.expiry_date)}` : ""}.
        </div>
      )}
      {!invoices ? <Spinner /> : unpaid ? (
        <div style={{ border: "1px solid #eef1f6", borderRadius: 10, padding: 14, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
          <div>
            <div style={{ fontWeight: 700, fontSize: 14 }}>{unpaid.invoice_no} · ₹{Number(unpaid.amount).toLocaleString("en-IN")}</div>
            <div style={{ fontSize: 12, color: "#6b7688", marginTop: 2 }}>{unpaid.status}{unpaid.due_date ? ` · due ${fmtDate(unpaid.due_date)}` : ""}</div>
          </div>
          <Btn tone="lime" disabled={busy} onClick={() => pay(unpaid.id)}>{busy ? "Redirecting…" : "Pay now"}</Btn>
        </div>
      ) : invoices.length === 0 ? (
        <div style={{ fontSize: 13, color: "#8a6d2f" }}>
          No invoice yet — your store is awaiting admin approval. An invoice appears here the moment it's approved; pay it to go live.
        </div>
      ) : (
        <div style={{ fontSize: 13, color: "#2e7d32" }}>✓ All invoices paid.</div>
      )}
    </Card>
  );
}

// Which product sources feed this storefront. The vendor picks from the active
// source catalogue; the storefront then shows only those sources' products.
function ProductsPanel({ siteId, onChanged, onValid }) {
  const [data, setData] = useState(null); // { available, attached, categories }
  const [sel, setSel] = useState(null);   // Set of selected source ids
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    api.hostedSiteSources(siteId)
      .then((r) => { setData(r); setSel(new Set(r.attached)); })
      .catch(setError);
  }, [siteId]);

  // A store needs at least one product source to be worth launching.
  useEffect(() => { if (onValid) onValid(!!(sel && sel.size > 0)); }, [sel, onValid]);

  function toggle(id) {
    setSaved(false);
    setSel((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  }

  async function save() {
    setBusy(true); setError(null); setSaved(false);
    try { await api.saveHostedSiteSources(siteId, [...sel]); setSaved(true); onChanged?.(); }
    catch (e) { setError(e); }
    finally { setBusy(false); }
  }

  if (error) return <Card><div style={{ fontWeight: 700, fontSize: 15, marginBottom: 8 }}>Products</div><ErrorNote error={error} /></Card>;
  if (!data) return <Card><Spinner msg="Loading sources…" /></Card>;

  const term = q.trim().toLowerCase();
  const shown = data.available.filter((s) => !term || s.name.toLowerCase().includes(term) || s.id.toLowerCase().includes(term));
  // Selected sources bubble to the top; the rest stay grouped by category below.
  const selList = shown.filter((s) => sel.has(s.id));
  const restByCat = shown.filter((s) => !sel.has(s.id)).reduce((m, s) => { (m[s.category] ||= []).push(s); return m; }, {});
  const groupHead = { padding: "8px 14px 4px", fontSize: 11, textTransform: "uppercase", letterSpacing: 0.5, color: "#9aa3b2", fontWeight: 700 };
  const row = (s) => (
    <label key={s.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "7px 14px", cursor: "pointer", fontSize: 13 }}>
      <input type="checkbox" checked={sel.has(s.id)} onChange={() => toggle(s.id)} />
      <span style={{ color: "#1b2230" }}>{s.name}</span>
      <span style={{ color: "#b3bccb", fontSize: 11 }}>{s.id}</span>
      {s.base_url && (
        <a href={s.base_url} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}
          title="Visit source site" style={{ marginLeft: "auto", display: "inline-flex", alignItems: "center", gap: 3, color: "#3b6fd8", fontSize: 11.5, textDecoration: "none" }}>
          Visit <ExternalLink size={11} />
        </a>
      )}
    </label>
  );

  return (
    <Card>
      <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 4 }}>Products</div>
      <div style={{ fontSize: 12.5, color: "#6b7688", marginBottom: 12 }}>
        Choose which product sources feed this storefront. Your shop shows only the products from the sources you pick.
        <strong> {sel.size}</strong> selected.
      </div>
      <ErrorNote error={error} />
      <input style={{ ...inputStyle, marginBottom: 12 }} placeholder="Filter sources…" value={q} onChange={(e) => setQ(e.target.value)} />
      <div style={{ maxHeight: 320, overflowY: "auto", border: "1px solid #eef1f6", borderRadius: 8, padding: "4px 0" }}>
        {selList.length > 0 && (
          <div>
            <div style={{ ...groupHead, color: "#2e7d32" }}>✓ Selected ({selList.length})</div>
            {selList.map(row)}
          </div>
        )}
        {Object.keys(restByCat).sort().map((cat) => (
          <div key={cat}>
            <div style={groupHead}>{cat}</div>
            {restByCat[cat].map(row)}
          </div>
        ))}
        {shown.length === 0 && <div style={{ padding: 14, color: "#9aa3b2", fontSize: 12.5 }}>No sources match "{q}".</div>}
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 12 }}>
        <Btn tone="lime" onClick={save} disabled={busy}>{busy ? "Saving…" : "Save products"}</Btn>
        {saved && <span style={{ fontSize: 12.5, color: "#2e7d32" }}>Saved ✓ — live on your storefront now</span>}
      </div>
    </Card>
  );
}

// Which categories (and, under each, which brands) appear in the storefront's
// menu and home page — with vendor-controlled ORDER and per-item THUMBNAILS.
// nav = { items:  [{ category, label, on_home, thumbnail }],
//         brands: [{ category, brand, label, on_home, thumbnail }] }
// Empty items = storefront shows all attached categories in default order.
// Per-store category grouping — map the store's raw scraped catNames to clean
// canonical sub-categories, store-wide. Each row has a link to preview that
// category on the live storefront.
const CatMapRow = React.memo(function CatMapRow({ siteId, c, onSaved, onError }) {
  const [canon, setCanon] = useState(c.canonical || "");
  const [busy, setBusy] = useState(false);
  useEffect(() => { setCanon(c.canonical || ""); }, [c.canonical]);
  async function save() {
    setBusy(true);
    try { await api.hostedSiteSaveCategoryMap(siteId, c.db_name, c.name, canon.trim()); onSaved(); }
    catch (e) { onError(e); } finally { setBusy(false); }
  }
  return (
    <div style={{ display: "grid", gridTemplateColumns: "1fr auto 1fr auto auto", gap: 7, alignItems: "center", border: "1px solid #eef1f6", borderRadius: 8, padding: "7px 9px" }}>
      <div style={{ fontSize: 12.5, minWidth: 0 }}>
        <div style={{ color: c.canonical ? "#1b2230" : "#a23a4b", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{c.name}</div>
        <div style={{ fontSize: 10.5, color: "#b3bccb" }}><span style={{ textTransform: "uppercase" }}>{c.db_name}</span> · {c.count}{c.canonical ? "" : " · unmapped"}</div>
      </div>
      <ArrowRight size={13} color="#c4ccd8" />
      <input style={{ ...inputStyle, padding: "6px 8px", fontSize: 12.5 }} placeholder="Canonical sub-category…" value={canon} onChange={(e) => setCanon(e.target.value)} />
      <Btn small tone="lime" disabled={busy} onClick={save}>{c.canonical ? "Update" : "Map"}</Btn>
      {c.url
        ? <a href={c.url} target="_blank" rel="noreferrer" title="Open the original category on the supplier site" style={{ color: "#3b6fd8", display: "flex" }}><ExternalLink size={14} /></a>
        : <span style={{ width: 14 }} />}
    </div>
  );
});

function CategoryMapPanel({ site }) {
  const [cats, setCats] = useState(null);
  const [q, setQ] = useState("");
  const [error, setError] = useState(null);
  function load() { api.hostedSiteAllCategories(site.id).then((r) => setCats(r.categories || [])).catch(setError); }
  useEffect(() => { load(); }, [site.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const shown = useMemo(() => {
    if (!cats) return null;
    const ql = q.trim().toLowerCase();
    return cats
      .filter((c) => !ql || c.name.toLowerCase().includes(ql) || (c.canonical || "").toLowerCase().includes(ql))
      .sort((a, b) => ((a.canonical ? 1 : 0) - (b.canonical ? 1 : 0)) || a.db_name.localeCompare(b.db_name) || a.name.localeCompare(b.name));
  }, [cats, q]);
  const mapped = (cats || []).filter((c) => c.canonical).length;

  const [auto, setAuto] = useState(null);       // { rows:[{db_name,name,count,canonical,score,source,include}] }
  const [autoBusy, setAutoBusy] = useState(false);
  async function previewAuto() {
    setAutoBusy(true); setError(null);
    try {
      const r = await api.hostedSiteAutoCategoryMap(site.id, { dryRun: true });
      setAuto({ rows: (r.suggestions || []).map((s) => ({ ...s, include: true })) });
    } catch (e) { setError(e); } finally { setAutoBusy(false); }
  }
  function setRow(i, patch) { setAuto((a) => ({ rows: a.rows.map((r, j) => (j === i ? { ...r, ...patch } : r)) })); }
  async function applyAuto() {
    const items = auto.rows.filter((r) => r.include && (r.canonical || "").trim())
      .map((r) => ({ db_name: r.db_name, cat_name: r.name, canonical: r.canonical.trim() }));
    if (!items.length) { setAuto(null); return; }
    setAutoBusy(true); setError(null);
    try { await api.hostedSiteAutoCategoryMap(site.id, { items }); setAuto(null); load(); }
    catch (e) { setError(e); } finally { setAutoBusy(false); }
  }

  return (
    <Card>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 4 }}>
        <div style={{ fontWeight: 700, fontSize: 15 }}>Category grouping</div>
        {cats && <div style={{ fontSize: 11.5, color: "#9aa3b2" }}>{cats.length} in this store · {mapped} mapped</div>}
      </div>
      <div style={{ fontSize: 12.5, color: "#6b7688", marginBottom: 10 }}>
        Fold the store's raw scraped categories into clean sub-categories. Unmapped first; the ↗ opens the original category on the supplier site.
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
        <Btn small tone="lime" disabled={autoBusy} onClick={previewAuto}>
          {autoBusy && !auto ? "Scanning…" : "Auto-map from previous data"}
        </Btn>
        <span style={{ fontSize: 11.5, color: "#9aa3b2" }}>Suggests canonicals for unmapped categories from what you &amp; other stores already mapped. You can edit each before applying.</span>
      </div>

      {auto && (
        <div style={{ border: "1px solid #e6e9f0", borderRadius: 10, padding: 12, marginBottom: 12, background: "#fbfcfe" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
            <div style={{ fontWeight: 700, fontSize: 13 }}>Suggestions — {auto.rows.length} · review &amp; edit, then apply</div>
            <div style={{ display: "flex", gap: 8 }}>
              <Btn small tone="ghost" disabled={autoBusy} onClick={() => setAuto(null)}>Cancel</Btn>
              <Btn small tone="lime" disabled={autoBusy || auto.rows.every((r) => !r.include || !(r.canonical || "").trim())} onClick={applyAuto}>
                {autoBusy ? "Applying…" : `Apply ${auto.rows.filter((r) => r.include && (r.canonical || "").trim()).length}`}
              </Btn>
            </div>
          </div>
          {auto.rows.length === 0 ? <Empty msg="Nothing to suggest — no close matches in previous data." /> : (
            <div style={{ maxHeight: 320, overflowY: "auto", display: "flex", flexDirection: "column", gap: 4 }}>
              {auto.rows.map((r, i) => (
                <div key={`${r.db_name}::${r.name}`} style={{ display: "grid", gridTemplateColumns: "auto 1fr auto 1fr auto", gap: 7, alignItems: "center", fontSize: 12.5, padding: "3px 0", borderBottom: "1px solid #f0f2f6" }}>
                  <input type="checkbox" checked={r.include} onChange={(e) => setRow(i, { include: e.target.checked })} />
                  <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", opacity: r.include ? 1 : 0.5 }} title={r.name}>
                    {r.name} <span style={{ color: "#b3bccb", fontSize: 10.5, textTransform: "uppercase" }}>{r.db_name}</span>
                  </span>
                  <ArrowRight size={12} color="#c4ccd8" />
                  <input style={{ ...inputStyle, padding: "5px 8px", fontSize: 12.5 }} value={r.canonical} disabled={!r.include}
                    onChange={(e) => setRow(i, { canonical: e.target.value })} />
                  <span style={{ color: r.source === "exact" || r.source === "default" ? "#14663a" : "#8a93a3", fontSize: 10.5, whiteSpace: "nowrap" }}>
                    {r.source === "default" ? "default" : r.source === "exact" ? "exact" : `${Math.round((r.score || 0) * 100)}%`}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <ErrorNote error={error} />
      <div style={{ position: "relative", marginBottom: 10 }}>
        <Search size={15} style={{ position: "absolute", left: 11, top: 10, color: "#9aa3b2" }} />
        <input style={{ ...inputStyle, paddingLeft: 32 }} placeholder="Search categories…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {!shown ? <Spinner /> : shown.length === 0 ? <Empty msg="No categories." /> : (
        <div style={{ maxHeight: 420, overflowY: "auto", display: "flex", flexDirection: "column", gap: 6 }}>
          {shown.map((c) => <CatMapRow key={`${c.db_name}::${c.name}`} siteId={site.id} c={c} onSaved={load} onError={setError} />)}
        </div>
      )}
    </Card>
  );
}

// Compact URL + upload control for the small thumbnail fields in the nav panel
// (categories and featured brands). Uploads to R2 via the storefront endpoint.
function ThumbInput({ value, onChange, canUpload, placeholder = "Thumbnail image URL (optional)" }) {
  const [busy, setBusy] = useState(false);
  async function pick(e) {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    setBusy(true);
    try { const r = await api.uploadStorefrontImages([f]); if (r.urls && r.urls[0]) onChange(r.urls[0]); }
    catch (err) { alert(err.message || "Upload failed"); }
    finally { setBusy(false); e.target.value = ""; }
  }
  return (
    <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
      {value && <img src={value} alt="" style={{ width: 30, height: 30, borderRadius: 6, objectFit: "cover", flex: "0 0 auto", border: "1px solid #e6e9f0" }} />}
      <input style={{ ...inputStyle, flex: 1, minWidth: 0 }} value={value || ""} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} />
      {canUpload && (
        <label style={{ flex: "0 0 auto", cursor: busy ? "default" : "pointer", background: "#16361b", color: "#34C08A", borderRadius: 8, padding: "8px 12px", fontSize: 12.5, fontWeight: 600, whiteSpace: "nowrap" }}>
          {busy ? "…" : "Upload"}
          <input type="file" accept="image/*" hidden onChange={pick} disabled={busy} />
        </label>
      )}
    </div>
  );
}

function NavigationPanel({ siteId, registerSave }) {
  const [order, setOrder] = useState(null);       // category names, in display order
  const [items, setItems] = useState({});         // cat -> { include, on_home, label, thumbnail }
  const [brandsAvail, setBrandsAvail] = useState({}); // cat -> [{name,count}] | "loading"
  const [brandSel, setBrandSel] = useState({});   // "cat.brand" -> { on_home, label, thumbnail } (presence = featured)
  const [openCat, setOpenCat] = useState(null);   // which category's brand list is expanded
  const [brandQuery, setBrandQuery] = useState({}); // cat -> search term for the featured-brand picker
  const [subcatsAvail, setSubcatsAvail] = useState({});     // cat -> [{name,count}] | "loading"
  const [subcatSel, setSubcatSel] = useState({});           // "cat::subcat" -> { category, subcat, label, on_home }
  const [openSubcatCat, setOpenSubcatCat] = useState(null);
  const [subbrandsAvail, setSubbrandsAvail] = useState({}); // "cat::brand" -> [{name,count}] | "loading"
  const [subbrandSel, setSubbrandSel] = useState({});       // "cat::brand::sub" -> { category, brand, sub_brand, label, on_home }
  const [openSubbrand, setOpenSubbrand] = useState(null);   // "cat::brand"
  const [subbrandQuery, setSubbrandQuery] = useState({});   // "cat::brand" -> search term
  const [links, setLinks] = useState([]);                   // custom nav links [{ label, url }]
  const [hideUnmapped, setHideUnmapped] = useState(false); // hide sub-categories not renamed in your map
  const [navLayout, setNavLayout] = useState("single");    // single | double (logo-centred + second nav row)
  const [showCats, setShowCats] = useState(true);          // show categories in the menu
  const [showBrands, setShowBrands] = useState(false);     // show featured brands in the menu
  const [showSubcats, setShowSubcats] = useState(true);    // show featured sub-categories in the menu
  const [subcatStyle, setSubcatStyle] = useState("link");  // featured sub-categories: individual links | under their category
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState(null);
  const [canUpload, setCanUpload] = useState(false);
  useEffect(() => { api.uploadStatus().then((r) => setCanUpload(!!r.configured)).catch(() => {}); }, []);

  const bkey = (c, b) => `${c}.${b}`;

  useEffect(() => {
    Promise.all([api.hostedSiteSources(siteId), api.hostedSiteSettings(siteId)])
      .then(([src, s]) => {
        const available = src.categories || [];
        const nav = s.settings?.nav || {};
        const navItems = nav.items || [];
        const byCat = Object.fromEntries(navItems.map((i) => [i.category, i]));
        // display order: saved order first (still-available only), then any new categories
        const savedOrder = navItems.map((i) => i.category).filter((c) => available.includes(c));
        setOrder([...savedOrder, ...available.filter((c) => !savedOrder.includes(c))]);
        // "In menu" (include) and "On home" (on_home) are INDEPENDENT. A never-curated
        // store shows all categories in menu + on home (matches the storefront fallback),
        // so default both true when nothing is saved yet. Old saved items have no
        // `include` field but were all in-menu → include !== false → true.
        const curated = navItems.length > 0;
        setItems(Object.fromEntries(available.map((c) => {
          const cur = byCat[c];
          return [c, {
            include: cur ? (cur.include !== false) : !curated,
            // curated store + category not in the saved set → it was hidden before,
            // so keep it off home too; never-curated → everything on home.
            on_home: cur ? (cur.on_home !== false) : !curated,
            label: (cur && cur.label) || cap(c),
            thumbnail: (cur && cur.thumbnail) || "",
          }];
        })));
        setBrandSel(Object.fromEntries((nav.brands || []).map((b) =>
          [bkey(b.category, b.brand), { category: b.category, brand: b.brand, on_home: b.on_home !== false, label: b.label || b.brand, thumbnail: b.thumbnail || "" }])));
        setHideUnmapped(!!nav.hide_unmapped);
        setNavLayout(nav.layout === "double" ? "double" : "single");
        setShowCats(nav.show_categories !== false);
        setShowBrands(!!nav.show_brands);
        setShowSubcats(nav.show_subcats !== false);
        setSubcatStyle(nav.subcat_style === "under" ? "under" : "link");
        setSubcatSel(Object.fromEntries((nav.subcats || []).map((s) =>
          [`${s.category}::${s.subcat}`, { category: s.category, subcat: s.subcat, label: s.label || s.subcat, on_home: s.on_home !== false }])));
        setSubbrandSel(Object.fromEntries((nav.subbrands || []).map((s) =>
          [`${s.category}::${s.brand}::${s.sub_brand}`, { category: s.category, brand: s.brand, sub_brand: s.sub_brand, label: s.label || s.sub_brand, on_home: s.on_home !== false }])));
        setLinks(Array.isArray(nav.links) ? nav.links.map((l) => ({ label: l.label || "", url: l.url || "", include: l.include !== false, on_home: !!l.on_home, thumbnail: l.thumbnail || "" })) : []);
      })
      .catch(setError);
  }, [siteId]);

  function set(cat, key, val) { setSaved(false); setItems((m) => ({ ...m, [cat]: { ...m[cat], [key]: val } })); }
  function move(i, dir) {
    setSaved(false);
    setOrder((o) => { const n = [...o]; const j = i + dir; if (j < 0 || j >= n.length) return o; [n[i], n[j]] = [n[j], n[i]]; return n; });
  }

  async function toggleBrandList(c) {
    if (openCat === c) { setOpenCat(null); return; }
    setOpenCat(c);
    if (!brandsAvail[c]) {
      setBrandsAvail((m) => ({ ...m, [c]: "loading" }));
      try { const r = await api.hostedSiteBrands(siteId, c); setBrandsAvail((m) => ({ ...m, [c]: r.brands || [] })); }
      catch { setBrandsAvail((m) => ({ ...m, [c]: [] })); }
    }
  }
  function toggleBrand(c, b) {
    setSaved(false);
    setBrandSel((m) => { const k = bkey(c, b); const n = { ...m }; if (n[k]) delete n[k]; else n[k] = { category: c, brand: b, on_home: true, label: b, thumbnail: "" }; return n; });
  }
  function setBrand(c, b, key, val) { setSaved(false); setBrandSel((m) => ({ ...m, [bkey(c, b)]: { ...m[bkey(c, b)], [key]: val } })); }

  // ---- sub-categories ----
  const skey = (c, s) => `${c}::${s}`;
  async function toggleSubcatList(c) {
    if (openSubcatCat === c) { setOpenSubcatCat(null); return; }
    setOpenSubcatCat(c);
    if (!subcatsAvail[c]) {
      setSubcatsAvail((m) => ({ ...m, [c]: "loading" }));
      try { const r = await api.hostedSiteSubcategories(siteId, c); setSubcatsAvail((m) => ({ ...m, [c]: r.subcategories || [] })); }
      catch { setSubcatsAvail((m) => ({ ...m, [c]: [] })); }
    }
  }
  function toggleSubcat(c, s) {
    setSaved(false);
    setSubcatSel((m) => { const k = skey(c, s); const n = { ...m }; if (n[k]) delete n[k]; else n[k] = { category: c, subcat: s, label: s, on_home: true }; return n; });
  }
  function setSubcat(c, s, key, val) { setSaved(false); setSubcatSel((m) => ({ ...m, [skey(c, s)]: { ...m[skey(c, s)], [key]: val } })); }

  // ---- sub-brands (under a featured brand) ----
  const sbkey = (c, b, s) => `${c}::${b}::${s}`;
  async function toggleSubbrandList(c, b) {
    const k = `${c}::${b}`;
    if (openSubbrand === k) { setOpenSubbrand(null); return; }
    setOpenSubbrand(k);
    if (!subbrandsAvail[k]) {
      setSubbrandsAvail((m) => ({ ...m, [k]: "loading" }));
      try { const r = await api.hostedSiteSubBrands(siteId, c, b); setSubbrandsAvail((m) => ({ ...m, [k]: r.subbrands || [] })); }
      catch { setSubbrandsAvail((m) => ({ ...m, [k]: [] })); }
    }
  }
  function toggleSubbrand(c, b, s) {
    setSaved(false);
    setSubbrandSel((m) => { const k = sbkey(c, b, s); const n = { ...m }; if (n[k]) delete n[k]; else n[k] = { category: c, brand: b, sub_brand: s, label: s, on_home: true }; return n; });
  }

  // ---- custom links ----
  function addLink() { setSaved(false); setLinks((l) => [...l, { label: "", url: "", include: true, on_home: false, thumbnail: "" }]); }
  function moveLink(i, dir) { setSaved(false); setLinks((l) => { const n = [...l]; const j = i + dir; if (j < 0 || j >= n.length) return l; [n[i], n[j]] = [n[j], n[i]]; return n; }); }
  function setLink(i, key, val) { setSaved(false); setLinks((l) => l.map((row, j) => j === i ? { ...row, [key]: val } : row)); }
  function removeLink(i) { setSaved(false); setLinks((l) => l.filter((_, j) => j !== i)); }

  async function save() {
    setBusy(true); setError(null); setSaved(false);
    try {
      const nav = {
        // Save EVERY category with its include/on_home flags (not just in-menu ones),
        // so turning a category OFF home while leaving it out of the menu persists.
        items: (order || []).map((c) => ({
          category: c, label: (items[c]?.label || cap(c)).trim(), include: !!items[c]?.include, on_home: !!items[c]?.on_home, thumbnail: (items[c]?.thumbnail || "").trim(),
        })),
        brands: Object.values(brandSel).map((v) => ({
          category: v.category, brand: v.brand, label: (v.label || v.brand).trim(), on_home: !!v.on_home, thumbnail: (v.thumbnail || "").trim(),
        })),
        subcats: Object.values(subcatSel).map((v) => ({ category: v.category, subcat: v.subcat, label: (v.label || v.subcat).trim(), on_home: !!v.on_home })),
        subbrands: Object.values(subbrandSel).map((v) => ({ category: v.category, brand: v.brand, sub_brand: v.sub_brand, label: (v.label || v.sub_brand).trim(), on_home: !!v.on_home })),
        links: links.map((l) => ({ label: (l.label || "").trim(), url: (l.url || "").trim(), include: !!l.include, on_home: !!l.on_home, thumbnail: (l.thumbnail || "").trim() })).filter((l) => l.label && l.url),
        hide_unmapped: hideUnmapped,
        layout: navLayout,
        show_categories: showCats,
        show_brands: showBrands,
        show_subcats: showSubcats,
        subcat_style: subcatStyle,
      };
      await api.saveHostedSiteSettings(siteId, { nav });
      setSaved(true);
    } catch (e) { setError(e); }
    finally { setBusy(false); }
  }

  // Also let the setup wizard's "Save & continue" persist this panel — otherwise
  // category/on-home changes here are lost when the user advances the wizard. The
  // panel keeps its own "Save navigation" button for the full editor too.
  const saveRef = React.useRef();
  saveRef.current = save;
  React.useEffect(() => {
    if (!registerSave) return;
    registerSave(() => saveRef.current && saveRef.current());
    return () => registerSave(null);
  }, [registerSave]);

  const th = { width: 84 };

  return (
    <Card>
      <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 4 }}>Navigation & front page</div>
      <div style={{ fontSize: 12.5, color: "#6b7688", marginBottom: 12 }}>
        Choose which categories (and brands under them) appear in your menu and on the home page, in the order you want,
        each with its own thumbnail. Leave everything unticked to show all your categories automatically, in default order.
      </div>
      <ErrorNote error={error} />
      {!order ? <Spinner msg="Loading categories…" /> : (
        <>
          {order.length === 0
            ? <Empty msg="No categories yet — add product sources above to curate them. You can still set custom links, menu style and layout below, then Save." />
            : order.map((c, i) => {
            const it = items[c] || {};
            const av = brandsAvail[c];
            return (
              <div key={c} style={{ border: "1px solid #eef1f6", borderRadius: 10, padding: 12, marginBottom: 10 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                  <div style={{ display: "flex", flexDirection: "column" }}>
                    <button type="button" onClick={() => move(i, -1)} disabled={i === 0} style={arrowBtn(i === 0)}>▲</button>
                    <button type="button" onClick={() => move(i, +1)} disabled={i === order.length - 1} style={arrowBtn(i === order.length - 1)}>▼</button>
                  </div>
                  <span style={{ fontSize: 13, fontWeight: 700, color: "#1b2230", minWidth: 70, textTransform: "capitalize" }}>{c}</span>
                  <label style={ckLbl}><input type="checkbox" checked={!!it.include} onChange={(e) => set(c, "include", e.target.checked)} /> In menu</label>
                  <label style={ckLbl}><input type="checkbox" checked={!!it.on_home} onChange={(e) => set(c, "on_home", e.target.checked)} /> On home</label>
                  <button type="button" onClick={() => toggleSubcatList(c)} style={{ marginLeft: "auto", ...linkBtn }}>
                    {openSubcatCat === c ? "Hide sub-cats ▲" : "Sub-cats ▼"}
                  </button>
                  <button type="button" onClick={() => toggleBrandList(c)} style={{ ...linkBtn }}>
                    {openCat === c ? "Hide brands ▲" : "Brands ▼"}
                  </button>
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 8 }}>
                  <input style={inputStyle} value={it.label || ""} onChange={(e) => set(c, "label", e.target.value)} placeholder={`Menu label (${cap(c)})`} />
                  <ThumbInput value={it.thumbnail || ""} onChange={(v) => set(c, "thumbnail", v)} canUpload={canUpload} />
                </div>

                {openSubcatCat === c && (() => {
                  const sav = subcatsAvail[c];
                  return (
                    <div style={{ marginTop: 10, borderTop: "1px dashed #e6e9f0", paddingTop: 10 }}>
                      <div style={{ fontSize: 11, textTransform: "uppercase", letterSpacing: 0.4, color: "#9aa3b2", marginBottom: 6 }}>Featured sub-categories in {cap(c)}</div>
                      {sav === "loading" || !sav ? <Spinner msg="Loading…" /> : sav.length === 0 ? (
                        <div style={{ fontSize: 12, color: "#9aa3b2" }}>No sub-categories in this category yet.</div>
                      ) : (
                        <div style={{ maxHeight: 240, overflowY: "auto", display: "flex", flexDirection: "column", gap: 6 }}>
                          {sav.map((sc) => {
                            const sel = subcatSel[skey(c, sc.name)];
                            return (
                              <div key={sc.name} style={{ border: "1px solid #f0f2f6", borderRadius: 8, padding: "7px 9px" }}>
                                <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12.5, cursor: "pointer" }}>
                                  <input type="checkbox" checked={!!sel} onChange={() => toggleSubcat(c, sc.name)} />
                                  <span style={{ color: "#1b2230" }}>{sc.name}</span>
                                  <span style={{ color: "#b3bccb", fontSize: 11 }}>{sc.count}</span>
                                </label>
                                {sel && (
                                  <div style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: 6, marginTop: 6 }}>
                                    <input style={inputStyle} value={sel.label || ""} onChange={(e) => setSubcat(c, sc.name, "label", e.target.value)} placeholder={`Label (${sc.name})`} />
                                    <label style={{ ...ckLbl, whiteSpace: "nowrap" }}><input type="checkbox" checked={sel.on_home !== false} onChange={(e) => setSubcat(c, sc.name, "on_home", e.target.checked)} /> Home</label>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })()}

                {openCat === c && (
                  <div style={{ marginTop: 10, borderTop: "1px dashed #e6e9f0", paddingTop: 10 }}>
                    <div style={{ fontSize: 11, textTransform: "uppercase", letterSpacing: 0.4, color: "#9aa3b2", marginBottom: 6 }}>Featured brands in {cap(c)}</div>
                    {av === "loading" || !av ? <Spinner msg="Loading brands…" /> : av.length === 0 ? (
                      <div style={{ fontSize: 12, color: "#9aa3b2" }}>No brands with in-stock products in this category yet.</div>
                    ) : (() => {
                      const q = (brandQuery[c] || "").toLowerCase();
                      const shown = q ? av.filter((br) => br.name.toLowerCase().includes(q)) : av;
                      return (
                      <>
                      <input style={{ ...inputStyle, marginBottom: 8 }} value={brandQuery[c] || ""} onChange={(e) => setBrandQuery((m) => ({ ...m, [c]: e.target.value }))} placeholder={`Search brands (${av.length})…`} />
                      {shown.length === 0 ? <div style={{ fontSize: 12, color: "#9aa3b2" }}>No brands match.</div> : (
                      <div style={{ maxHeight: 260, overflowY: "auto", display: "flex", flexDirection: "column", gap: 6 }}>
                        {shown.map((br) => {
                          const sel = brandSel[bkey(c, br.name)];
                          return (
                            <div key={br.name} style={{ border: "1px solid #f0f2f6", borderRadius: 8, padding: "7px 9px" }}>
                              <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12.5, cursor: "pointer" }}>
                                <input type="checkbox" checked={!!sel} onChange={() => toggleBrand(c, br.name)} />
                                <span style={{ color: "#1b2230" }}>{br.name}</span>
                                <span style={{ color: "#b3bccb", fontSize: 11 }}>{br.count}</span>
                              </label>
                              {sel && (<>
                                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr auto", gap: 6, marginTop: 6 }}>
                                  <input style={inputStyle} value={sel.label || ""} onChange={(e) => setBrand(c, br.name, "label", e.target.value)} placeholder={`Label (${br.name})`} />
                                  <ThumbInput value={sel.thumbnail || ""} onChange={(v) => setBrand(c, br.name, "thumbnail", v)} canUpload={canUpload} placeholder="Thumbnail URL" />
                                  <label style={{ ...ckLbl, whiteSpace: "nowrap" }}><input type="checkbox" checked={sel.on_home !== false} onChange={(e) => setBrand(c, br.name, "on_home", e.target.checked)} /> Home</label>
                                </div>
                                <button type="button" onClick={() => toggleSubbrandList(c, br.name)} style={{ ...linkBtn, marginTop: 6 }}>
                                  {openSubbrand === `${c}::${br.name}` ? "Hide sub-brands ▲" : "Sub-brands ▼"}
                                </button>
                                {openSubbrand === `${c}::${br.name}` && (() => {
                                  const sbav = subbrandsAvail[`${c}::${br.name}`];
                                  if (sbav === "loading" || !sbav) return <Spinner msg="Loading…" />;
                                  if (sbav.length === 0) return <div style={{ fontSize: 11.5, color: "#9aa3b2", marginTop: 4 }}>No sub-brands for {br.name} here.</div>;
                                  const sbk = `${c}::${br.name}`;
                                  const sq = (subbrandQuery[sbk] || "").toLowerCase();
                                  const sbshown = sq ? sbav.filter((sb) => sb.name.toLowerCase().includes(sq)) : sbav;
                                  return (
                                    <>
                                      <input style={{ ...inputStyle, marginTop: 6 }} value={subbrandQuery[sbk] || ""} onChange={(e) => setSubbrandQuery((m) => ({ ...m, [sbk]: e.target.value }))} placeholder={`Search sub-brands (${sbav.length})…`} />
                                      {sbshown.length === 0 ? <div style={{ fontSize: 11.5, color: "#9aa3b2", marginTop: 4 }}>No match.</div> : (
                                        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 6 }}>
                                          {sbshown.map((sb) => {
                                            const on = !!subbrandSel[sbkey(c, br.name, sb.name)];
                                            return (
                                              <label key={sb.name} style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 11.5, border: `1px solid ${on ? "#34C08A" : "#eef1f6"}`, borderRadius: 6, padding: "3px 7px", cursor: "pointer" }}>
                                                <input type="checkbox" checked={on} onChange={() => toggleSubbrand(c, br.name, sb.name)} /> {sb.name} <span style={{ color: "#b3bccb" }}>{sb.count}</span>
                                              </label>
                                            );
                                          })}
                                        </div>
                                      )}
                                    </>
                                  );
                                })()}
                              </>)}
                            </div>
                          );
                        })}
                      </div>
                      )}
                      </>
                      );
                    })()}
                  </div>
                )}
              </div>
            );
          })}

          <div style={{ borderTop: "1px solid #eef1f6", marginTop: 14, paddingTop: 12 }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: "#1b2230", marginBottom: 4 }}>Custom links</div>
            <div style={{ fontSize: 11, color: "#9aa3b2", marginBottom: 8 }}>Work like top categories — a sale page, a full external URL, a lookbook. Tick "In menu" and/or "On home" (a home tile needs a thumbnail), and reorder with the arrows.</div>
            {links.map((l, i) => (
              <div key={i} style={{ border: "1px solid #eef1f6", borderRadius: 10, padding: 12, marginBottom: 10 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                  <div style={{ display: "flex", flexDirection: "column" }}>
                    <button type="button" onClick={() => moveLink(i, -1)} disabled={i === 0} style={arrowBtn(i === 0)}>▲</button>
                    <button type="button" onClick={() => moveLink(i, +1)} disabled={i === links.length - 1} style={arrowBtn(i === links.length - 1)}>▼</button>
                  </div>
                  <input style={{ ...inputStyle, flex: 1, minWidth: 120 }} value={l.label} onChange={(e) => setLink(i, "label", e.target.value)} placeholder="Label (e.g. Sale)" />
                  <label style={ckLbl}><input type="checkbox" checked={!!l.include} onChange={(e) => setLink(i, "include", e.target.checked)} /> In menu</label>
                  <label style={ckLbl}><input type="checkbox" checked={!!l.on_home} onChange={(e) => setLink(i, "on_home", e.target.checked)} /> On home</label>
                  <button type="button" onClick={() => removeLink(i)} style={{ border: "none", background: "none", cursor: "pointer", color: "#c4505f", fontSize: 16 }} title="Remove">✕</button>
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 8 }}>
                  <input style={inputStyle} value={l.url} onChange={(e) => setLink(i, "url", e.target.value)} placeholder="/c/shoes?sort=discount  or  https://…" />
                  <ThumbInput value={l.thumbnail || ""} onChange={(v) => setLink(i, "thumbnail", v)} canUpload={canUpload} />
                </div>
              </div>
            ))}
            <button type="button" onClick={addLink} style={{ ...linkBtn, marginTop: 2 }}>+ Add link</button>
          </div>

          <div style={{ borderTop: "1px solid #eef1f6", marginTop: 14, paddingTop: 12 }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: "#1b2230", marginBottom: 8 }}>Menu style</div>
            <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap", marginBottom: 8 }}>
              <label style={ckLbl}>
                <input type="radio" name="navLayout" checked={navLayout === "single"} onChange={() => { setSaved(false); setNavLayout("single"); }} /> Single row
              </label>
              <label style={ckLbl}>
                <input type="radio" name="navLayout" checked={navLayout === "double"} onChange={() => { setSaved(false); setNavLayout("double"); }} /> Double row (logo centred, menu below)
              </label>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
              <label style={ckLbl}><input type="checkbox" checked={showCats} onChange={(e) => { setSaved(false); setShowCats(e.target.checked); }} /> Show categories</label>
              <label style={ckLbl}><input type="checkbox" checked={showSubcats} onChange={(e) => { setSaved(false); setShowSubcats(e.target.checked); }} /> Show featured sub-categories</label>
              <label style={ckLbl}><input type="checkbox" checked={showBrands} onChange={(e) => { setSaved(false); setShowBrands(e.target.checked); }} /> Show featured brands</label>
            </div>
            <div style={{ fontSize: 11, color: "#9aa3b2", marginTop: 5 }}>Pick either or both. Featured brands / sub-categories are the ones you tick under each category above.</div>
            <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap", marginTop: 8 }}>
              <span style={{ fontSize: 12, color: "#42505f" }}>Featured sub-categories:</span>
              <label style={ckLbl}><input type="radio" name="subcatStyle" checked={subcatStyle === "link"} onChange={() => { setSaved(false); setSubcatStyle("link"); }} /> Individual links</label>
              <label style={ckLbl}><input type="radio" name="subcatStyle" checked={subcatStyle === "under"} onChange={() => { setSaved(false); setSubcatStyle("under"); }} /> Grouped under their category</label>
            </div>
          </div>
          <label style={{ ...ckLbl, marginTop: 12, fontSize: 12.5 }}>
            <input type="checkbox" checked={hideUnmapped} onChange={(e) => { setSaved(false); setHideUnmapped(e.target.checked); }} />
            Hide un-mapped sub-categories from the menu (show only the ones you renamed in your category map)
          </label>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 10 }}>
            <Btn tone="lime" onClick={save} disabled={busy}>{busy ? "Saving…" : "Save navigation"}</Btn>
            {saved && <span style={{ fontSize: 12.5, color: "#2e7d32" }}>Saved ✓</span>}
          </div>
        </>
      )}
    </Card>
  );
}

const arrowBtn = (disabled) => ({ border: "none", background: "none", cursor: disabled ? "default" : "pointer", color: disabled ? "#cfd6e0" : "#6b7688", fontSize: 9, lineHeight: "11px", padding: 0 });
const ckLbl = { display: "flex", alignItems: "center", gap: 5, fontSize: 12, color: "#42505f" };
const linkBtn = { background: "none", border: "none", color: "#3b6fd8", fontSize: 12, cursor: "pointer", padding: 0 };

const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : "");

// Best achievable text contrast on a colour (using black OR white text), as a
// WCAG contrast ratio. < 4.5 means even the better of black/white fails AA.
function _rgb(hex) { let h = String(hex || "").replace("#", "").trim(); if (h.length === 3) h = h.split("").map((c) => c + c).join(""); if (!/^[0-9a-fA-F]{6}$/.test(h)) return null; return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)); }
function bestContrast(hex) {
  const rgb = _rgb(hex); if (!rgb) return 21;
  const [r, g, b] = rgb.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
  const L = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return Math.max(1.05 / (L + 0.05), (L + 0.05) / 0.05); // vs white, vs black
}

function CustomDomainPanel({ site, onChanged }) {
  const [domain, setDomain] = useState(site.custom_domain || "");
  const [busy, setBusy] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [msg, setMsg] = useState(null);
  const [status, setStatus] = useState(null); // { hostname, ssl } live from Cloudflare
  const [dnsRecs, setDnsRecs] = useState(site.dns_records || null);
  const [error, setError] = useState(null);
  const [copy, toast] = useCopyToast();
  const verified = !!site.custom_domain_verified_at;

  async function save() {
    setBusy(true); setError(null); setMsg(null); setStatus(null);
    try {
      const r = await api.setHostedSiteCustomDomain(site.id, domain.trim());
      setDnsRecs(r.dns_records || null);
      setStatus(r.status || null);
      setMsg(domain.trim()
        ? "Domain saved. Add the DNS records below at your registrar — the SSL certificate is issued automatically, usually within a few minutes. Then click Check status."
        : "Domain cleared.");
      if (r.warning) setError(new Error(r.warning));
      onChanged();
    } catch (e) { setError(e); }
    finally { setBusy(false); }
  }

  async function verifyNow() {
    setVerifying(true); setError(null); setMsg(null);
    try {
      const r = await api.verifyHostedSiteDomain(site.id);
      if (r.verified) { setMsg("✓ " + (r.note || "Your domain is live.")); onChanged(); }
      else {
        setMsg("⏳ " + (r.note || "Not live yet — add the DNS records and give it a few minutes."));
        if (r.dns_records) setDnsRecs(r.dns_records);
        if (r.status) setStatus(r.status);
      }
    } catch (e) { setError(e); }
    finally { setVerifying(false); }
  }

  const recs = dnsRecs || site.dns_records || null;
  return (
    <Card>
      {toast}
      <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 4 }}>Custom domain</div>
      <div style={{ fontSize: 12.5, color: "#6b7688", marginBottom: 12 }}>
        Point your own domain (like <code style={{ background: "#f5f6f9", padding: "1px 6px", borderRadius: 4 }}>yourbrand.com</code>) at your storefront instead of the platform subdomain. Just add a couple of DNS records — no nameserver change — and HTTPS is set up for you automatically.
      </div>
      <ErrorNote error={error} />
      <div style={{ display: "flex", gap: 8, alignItems: "flex-start", flexWrap: "wrap" }}>
        <input
          style={{ ...inputStyle, flex: 1, minWidth: 240 }}
          placeholder="yourbrand.com"
          value={domain}
          onChange={(e) => setDomain(e.target.value)}
        />
        <Btn tone="lime" disabled={busy} onClick={save}>{busy ? "Saving…" : "Save domain"}</Btn>
      </div>
      {msg && <div style={{ fontSize: 12.5, color: "#2e7d32", marginTop: 8 }}>{msg}</div>}
      {site.custom_domain && (
        <div style={{ marginTop: 12, padding: "12px 14px", background: verified ? "#e6f5eb" : "#fff7e6", border: `1px solid ${verified ? "#c8e6d0" : "#f0d9a8"}`, borderRadius: 8, fontSize: 12.5 }}>
          {verified ? (
            <span style={{ color: "#2e7d32" }}>✓ <strong>{site.custom_domain}</strong> is verified — shoppers reach your storefront through it.</span>
          ) : (
            <div style={{ color: "#8a6d2f" }}>
              <div style={{ marginBottom: 8 }}>⏳ <strong>{site.custom_domain}</strong> is not verified yet.</div>
              <div style={{ fontSize: 12, color: "#42505f", marginBottom: 8 }}>
                Add these records at your domain's DNS / registrar. HTTPS is set up automatically once they're detected — usually a few minutes, sometimes up to a few hours. Then click Check status.
              </div>
              {status && (
                <div style={{ fontSize: 12, color: "#8a6d2f", marginBottom: 8 }}>
                  Domain: <strong>{status.hostname}</strong> · Certificate: <strong>{status.ssl}</strong>
                </div>
              )}
              {recs ? (
                <div style={{ overflowX: "auto", marginBottom: 10 }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12, background: "#fff", borderRadius: 8, overflow: "hidden" }}>
                    <thead><tr style={{ background: "#f4f6fa", color: "#6b7688", textAlign: "left" }}>
                      <th style={{ padding: "6px 8px" }}>Type</th><th style={{ padding: "6px 8px" }}>Host / Name</th><th style={{ padding: "6px 8px" }}>Value</th><th style={{ padding: "6px 8px" }}></th>
                    </tr></thead>
                    <tbody>
                      {recs.map((rec, k) => (
                        <tr key={k} style={{ borderTop: "1px solid #eef1f6" }}>
                          <td style={{ padding: "6px 8px", fontWeight: 700 }}>{rec.type}</td>
                          <td style={{ padding: "6px 8px" }}><code style={mono}>{rec.host}</code></td>
                          <td style={{ padding: "6px 8px" }}><code style={mono}>{rec.value}</code><div style={{ color: "#9aa3b2", fontSize: 11, marginTop: 2 }}>{rec.note}</div></td>
                          <td style={{ padding: "6px 8px" }}><button type="button" onClick={() => copy(rec.value, `${rec.type} copied`)} style={{ border: "1px solid #d4d9e3", background: "#fff", borderRadius: 6, padding: "3px 8px", fontSize: 11, cursor: "pointer" }}>Copy</button></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div style={{ marginTop: 4, marginBottom: 10, color: "#6b7688", fontSize: 12 }}>Re-save the domain above to (re)issue the DNS records.</div>
              )}
              <Btn small tone="lime" disabled={verifying} onClick={verifyNow}>{verifying ? "Checking…" : "Check status"}</Btn>
            </div>
          )}
        </div>
      )}
    </Card>
  );
}

const mono = { background: "#f5f6f9", padding: "1px 6px", borderRadius: 4, fontFamily: "monospace", wordBreak: "break-all" };

function HomepagePresetPanel({ site }) {
  const siteId = site.id;
  const [presets, setPresets] = useState(null);
  const [applying, setApplying] = useState(null);
  const [applied, setApplied] = useState(null);
  const [error, setError] = useState(null);
  const [previewId, setPreviewId] = useState(null); // layout shown in the live preview frame
  const [theme, setTheme] = useState(null);         // the store's saved theme (for the palette toggle)
  const [savingPalette, setSavingPalette] = useState(false);
  const paletteMode = theme?.palette_mode === "default" ? "default" : "brand";

  useEffect(() => {
    // load the presets AND which one this site currently has applied, so the
    // selection survives a page refresh (was resetting to none before).
    Promise.all([api.hostedSitePresets(), api.hostedSiteSettings(siteId)])
      .then(([pr, s]) => { setPresets(pr.presets || []); setApplied(s.settings?.preset || null); setTheme(s.settings?.theme || {}); })
      .catch(setError);
  }, [siteId]);

  async function setPalette(mode) {
    if (mode === paletteMode) return;
    setSavingPalette(true); setError(null);
    const next = { ...(theme || {}), palette_mode: mode };
    try { await api.saveHostedSiteSettings(siteId, { theme: next }); setTheme(next); }
    catch (e) { setError(e); }
    finally { setSavingPalette(false); }
  }

  // storefront URL with a non-persisted ?preset override, for the live preview.
  // Owner previews carry the preview password so the layout preview auto-unlocks
  // (public visitors still hit the preview wall).
  const previewUrl = (id) => {
    const base = storeUrl(site.slug);
    let u = base + (base.includes("?") ? "&" : "?") + "preset=" + encodeURIComponent(id === "original" ? "original" : id);
    if (site.preview_password) u += "&preview_pw=" + encodeURIComponent(site.preview_password);
    return u;
  };

  async function apply(id) {
    setApplying(id); setError(null);
    try {
      // component templates are hand-built pages selected by preset id (no section
      // list); the rest are section-preset layouts built server-side.
      if (COMPONENT_TEMPLATES.some((t) => t.id === id)) await api.saveHostedSiteSettings(siteId, { sections: [], preset: id });
      else await api.applyHostedSitePreset(siteId, id);
      setApplied(id);
    }
    catch (e) { setError(e); }
    finally { setApplying(null); }
  }

  // Hand-built full-page templates (rendered by their own component, not the
  // section builder). "original" is the classic multi-category home; "velocity"
  // is the shoe-first athletic template.
  const COMPONENT_TEMPLATES = [
    { id: "original", name: "Original (multi-category)", description: "Best-sellers rail per category + a mixed All-products rail. Shows every category you sell. Recommended.", section_count: "auto" },
    { id: "atelier", name: "Atelier (editorial / fashion)", description: "Premium black-and-white fashion-magazine look — full-screen campaign hero, category cards, editorial collage, testimonial, marquee. Best for clothing & lifestyle brands.", section_count: "auto" },
    { id: "velocity", name: "Velocity (athletic / shoes)", description: "High-energy neon + crimson, floating shoe shots, men's/women's selector, tech breakdown. Built shoes-first — best for footwear stores.", section_count: "auto" },
    { id: "chrono", name: "Chrono (luxe / watches)", description: "Same bold layout as Velocity in a gold + deep-blue palette, built watches-first — floating watch shots, movement/crystal tech breakdown. Best for watch stores.", section_count: "auto" },
    { id: "redline", name: "Redline (automotive / performance)", description: "Aggressive red-and-black motorsport look — dark hero, flash sale, top categories, most popular grid, red campaign banner. No product repeats. Best for car parts, gadgets & performance gear.", section_count: "auto" },
    { id: "haven", name: "Haven (furniture / home décor)", description: "Warm editorial magazine look — cream + espresso, serif headings, split hero, category strip, asymmetric feature sections, room grid, lifestyle gallery. No product repeats. Best for furniture, décor & lifestyle.", section_count: "auto" },
    { id: "carry", name: "Carry (bags / travel)", description: "Clean white shop, charcoal typography and a single red sale accent — cinematic hero slider, dense 4-up product grid with load-more, category lookbook collage, bestsellers beside a campaign shot. No product repeats. Best for bags, luggage & everyday carry.", section_count: "auto" },
    { id: "amber", name: "Amber (perfume / luxury)", description: "Complete luxury store design, not just the homepage — see-through header over a cinematic hero, engraved serif headings, cream cards the product rises out of, product-video reel, gold brand campaign, bronze footer. Best for perfumes, watches, jewellery & premium gifting.", section_count: "auto" },
    { id: "meridian", name: "Meridian (watches / multi-brand)", description: "Complete store design, not just the homepage — scrolling offer ticker, centred logo, video hero, shop-by-brand grid, category cards, rounded product cards, chip filters, customer-photo wall. Best for watches, accessories & multi-brand stores. Separate ticker messages with | in the announcement.", section_count: "auto" },
    { id: "drip", name: "Drip (sneakers / streetwear)", description: "Premium minimalist monochrome look — black/white/grey UI, bold condensed Anton headlines, floating sneaker hero, shop-by-brand strip, swipeable best-sellers, bordered product grid. No product repeats. Best for sneakers & streetwear.", section_count: "auto" },
  ];

  return (
    <Card>
      <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 4 }}>Homepage layout</div>
      <div style={{ fontSize: 12.5, color: "#6b7688", marginBottom: 10 }}>
        Pick a ready-made layout for your storefront's home page — hero, category grid, product rails, testimonials.
        Applies immediately. Your branding (name, logo, hero image) fills in automatically.
      </div>
      <div style={{ fontSize: 12.5, color: "#2e6b4f", background: "#eef7f1", border: "1px solid #cfe8da", borderRadius: 8, padding: "8px 12px", marginBottom: 14 }}>
        💡 Add your products first — the layouts and previews fill with your real products, so you'll see far better results while choosing one.
      </div>

      {/* colour source: the vendor's brand palette vs the layout's own default palette */}
      <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", marginBottom: 16, padding: "10px 12px", background: "#f7f8fb", borderRadius: 10 }}>
        <span style={{ fontSize: 12.5, fontWeight: 600, color: "#42505f" }}>Colours</span>
        <div style={{ display: "flex", gap: 6 }}>
          {[["brand", "My brand palette"], ["default", "Layout default"]].map(([mode, label]) => (
            <button key={mode} disabled={savingPalette} onClick={() => setPalette(mode)}
              style={{ border: paletteMode === mode ? `1px solid ${C.ink}` : "1px solid #d4d9e3", background: paletteMode === mode ? C.ink : "#fff", color: paletteMode === mode ? "#fff" : "#42505f", padding: "5px 12px", borderRadius: 999, fontSize: 12, cursor: "pointer" }}>
              {label}
            </button>
          ))}
        </div>
        <span style={{ fontSize: 11.5, color: "#9aa3b2" }}>
          {paletteMode === "brand" ? "Uses your brand colours (from Branding)." : "Uses this layout's own colour palette."}
        </span>
      </div>

      <ErrorNote error={error} />
      {!presets ? <Spinner msg="Loading presets…" /> : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 12 }}>
          {[...COMPONENT_TEMPLATES, ...presets].map((p) => {
            // the original layout is "applied" whenever no preset id is stored
            const isOn = p.id === "original" ? (!applied || applied === "original") : applied === p.id;
            const canPreview = COMPONENT_TEMPLATES.some((t) => t.id === p.id);
            return (
              <div key={p.id} style={{ border: (previewId ? previewId === p.id : isOn) ? "2px solid #34C08A" : "1px solid #e6e9f0", borderRadius: 10, padding: 14, background: "#fff" }}>
                <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 4 }}>{p.name}</div>
                <div style={{ fontSize: 12, color: "#6b7688", marginBottom: 10, minHeight: 32 }}>{p.description}</div>
                <div style={{ fontSize: 11, color: "#9aa3b2", marginBottom: 10 }}>{p.section_count === "auto" ? "auto-built" : `${p.section_count} sections`}</div>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  <Btn small tone={isOn ? "lime" : "ghost"} disabled={applying === p.id} onClick={() => apply(p.id)}>
                    {applying === p.id ? "Applying…" : isOn ? "Applied ✓" : "Use this layout"}
                  </Btn>
                  {canPreview && (
                    <Btn small tone="ghost" onClick={() => setPreviewId(previewId === p.id ? null : p.id)}>
                      {previewId === p.id ? "Hide preview" : "Preview"}
                    </Btn>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {previewId && (
        <div style={{ marginTop: 16 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
            <div style={{ fontSize: 12.5, color: "#6b7688" }}>Live preview — <strong>{previewId}</strong> layout (not saved until you click “Use this layout”)</div>
            <a href={previewUrl(previewId)} target="_blank" rel="noreferrer" style={{ fontSize: 12, color: "#3b6fd8", display: "inline-flex", alignItems: "center", gap: 4, textDecoration: "none" }}>
              Open in new tab <ExternalLink size={12} />
            </a>
          </div>
          <div style={{ border: "1px solid #e6e9f0", borderRadius: 10, overflow: "hidden", height: 460, background: "#fff" }}>
            <iframe key={previewId} title="Layout preview" src={previewUrl(previewId)} style={{ width: "100%", height: "100%", border: "none" }} />
          </div>
        </div>
      )}
    </Card>
  );
}

// Paid box add-on for this store: a box the shopper can add on the product page for
// extra money. Saved as product_page.boxes; the backend (portal/productBoxes.js)
// decides which product gets which box and charges for it.
const EMPTY_BOX = { title: "", price: "", image: "", url: "", categories: [], brands: [], subcats: [] };
function BoxOptionsPanel({ siteId, registerSave }) {
  const [form, setForm] = useState(null);     // { enabled, heading, items }
  const [options, setOptions] = useState({ cats: [], brands: {}, subcats: {} }); // brands/subcats: category -> names
  const [canUpload, setCanUpload] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    api.hostedSiteSettings(siteId).then((r) => {
      const b = r.settings?.product_page?.boxes || {};
      setForm({ enabled: !!b.enabled, heading: b.heading || "", items: (b.items || []).map((x) => ({ ...EMPTY_BOX, ...x })) });
    }).catch(setError);
    api.uploadStatus().then((r) => setCanUpload(!!r.configured)).catch(() => {});
    api.hostedSiteSources(siteId).then(async (r) => {
      const cats = (r.categories || []).filter((c) => c !== "wholesale"); // boxes aren't offered on wholesale items
      const load = async (fn, key) => Object.fromEntries(await Promise.all(cats.map(async (c) =>
        [c, await fn(siteId, c).then((x) => (x[key] || []).map((o) => o.name)).catch(() => [])])));
      const [brands, subcats] = await Promise.all([load(api.hostedSiteBrands, "brands"), load(api.hostedSiteSubcategories, "subcategories")]);
      setOptions({ cats, brands, subcats });
    }).catch(() => {});
  }, [siteId]);

  const change = (patch) => { setSaved(false); setDirty(true); setError(null); setForm((f) => ({ ...f, ...patch })); };
  const setBox = (i, patch) => change({ items: form.items.map((b, j) => (j === i ? { ...b, ...patch } : b)) });

  async function save() {
    if (!form || !dirty) return true;
    const bad = form.items.findIndex((b) => !b.title.trim() || b.price === "" || !(Number(b.price) >= 0));
    if (bad >= 0) { setError(new Error(`Box ${bad + 1} needs a title and a price.`)); return false; }
    const badUrl = form.items.findIndex((b) => [b.url, b.image].some((u) => u.trim() && !/^https?:\/\//i.test(u.trim())));
    if (badUrl >= 0) { setError(new Error(`Box ${badUrl + 1}: links must start with https://`)); return false; }
    setBusy(true); setError(null);
    try {
      const boxes = { ...form, heading: form.heading.trim(), items: form.items.map((b) => ({ ...b, title: b.title.trim(), price: Number(b.price), url: b.url.trim(), image: b.image.trim() })) };
      // product_page is shared with "Product page blocks": send the rest back as it is now
      const cur = (await api.hostedSiteSettings(siteId)).settings?.product_page || {};
      await api.saveHostedSiteSettings(siteId, { product_page: { ...cur, boxes } });
      setDirty(false); setSaved(true);
      return true;
    } catch (e) { setError(e); return false; }
    finally { setBusy(false); }
  }
  // let the setup wizard's "Save & continue" save this panel too
  const saveLatest = React.useRef(save);
  saveLatest.current = save;
  useEffect(() => {
    if (!registerSave) return;
    registerSave(() => saveLatest.current());
    return () => registerSave(null);
  }, [registerSave]);

  // Names to pick from: those in the box's ticked categories, or in all of them.
  const namesFor = (kind, box) => [...new Set((box.categories.length ? box.categories : options.cats).flatMap((c) => options[kind][c] || []))].sort((a, b) => a.localeCompare(b));

  const pick = (i, box, field, label, names, anyText) => (
    <div style={{ marginBottom: 12 }}>
      <div style={{ fontSize: 12.5, fontWeight: 600, color: "#55606f", marginBottom: 5 }}>{label}</div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
        {box[field].map((n) => (
          <button key={n} type="button" aria-label={`Remove ${n}`} onClick={() => setBox(i, { [field]: box[field].filter((x) => x !== n) })}
            style={{ border: "none", borderRadius: 999, background: "#1b2230", color: "#fff", fontSize: 12, padding: "5px 11px", cursor: "pointer" }}>{n} ×</button>
        ))}
        <select aria-label={label} value="" style={{ ...inputStyle, width: "auto", maxWidth: 220, padding: "6px 9px" }}
          onChange={(e) => setBox(i, { [field]: [...box[field], e.target.value] })}>
          <option value="" disabled>{box[field].length ? "+ Add more" : anyText}</option>
          {names.filter((n) => !box[field].includes(n)).map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
      </div>
    </div>
  );

  if (!form) return <Card>{error ? <ErrorNote error={error} /> : <Spinner msg="Loading boxes…" />}</Card>;

  return (
    <Card>
      <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 4 }}>Paid box option</div>
      <div style={{ fontSize: 12.5, color: "#6b7688", marginBottom: 12 }}>
        Let shoppers add a box to their product for extra money. It shows on the product page in every layout, and its price is added to the cart and the order. These boxes are for this store only.
      </div>
      <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, marginBottom: 12 }}>
        <input type="checkbox" checked={form.enabled} onChange={(e) => change({ enabled: e.target.checked, ...(e.target.checked && !form.items.length && { items: [{ ...EMPTY_BOX, id: crypto.randomUUID() }] }) })} />
        <b>Offer paid boxes on this store</b>
      </label>

      {form.enabled && (<>
        <Field label="Heading shoppers see"><input style={{ ...inputStyle, maxWidth: 320 }} maxLength={60} value={form.heading} placeholder="Add a box" onChange={(e) => change({ heading: e.target.value })} /></Field>

        {form.items.map((b, i) => (
          <div key={b.id} style={{ border: "1px solid #e6e9f0", borderRadius: 10, padding: 14, marginBottom: 12 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
              <b style={{ fontSize: 13.5 }}>{b.title.trim() || `Box ${i + 1}`}</b>
              <Btn small tone="danger" onClick={() => change({ items: form.items.filter((_, j) => j !== i) })}>Remove</Btn>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))", columnGap: 14 }}>
              <ImageField label="Box image" value={b.image} onChange={(v) => setBox(i, { image: v })} canUpload={canUpload} />
              <div>
                <Field label="Title"><input style={inputStyle} maxLength={80} value={b.title} placeholder="Seiko box" onChange={(e) => setBox(i, { title: e.target.value })} /></Field>
                <Field label="Price (₹)"><input style={inputStyle} inputMode="decimal" value={b.price} placeholder="800" onChange={(e) => setBox(i, { price: e.target.value.replace(/[^\d.]/g, "") })} /></Field>
              </div>
            </div>
            <Field label="Product URL (only you see this, on the order)"><input style={inputStyle} value={b.url} placeholder="https://…" onChange={(e) => setBox(i, { url: e.target.value })} /></Field>

            <div style={{ borderTop: "1px solid #eef1f6", margin: "4px 0 12px", paddingTop: 12, fontSize: 12.5, color: "#6b7688" }}>
              <b style={{ color: "#1b2230" }}>Where to show it.</b> Leave a row empty for "all". If you fill more than one row, a product must match every row.
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", columnGap: 14 }}>
              {pick(i, b, "categories", "Categories", options.cats, "All categories")}
              {pick(i, b, "brands", "Brands", namesFor("brands", b), "All brands")}
              {pick(i, b, "subcats", "Matching sub-categories", namesFor("subcats", b), "All sub-categories")}
            </div>
          </div>
        ))}
        {form.items.length < 30 && <Btn small tone="ghost" onClick={() => change({ items: [...form.items, { ...EMPTY_BOX, id: crypto.randomUUID() }] })}>+ Add a box</Btn>}
      </>)}

      <ErrorNote error={error} />
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 14 }}>
        <Btn disabled={busy || !dirty} onClick={save}>{busy ? "Saving…" : "Save boxes"}</Btn>
        {saved && <span style={{ fontSize: 13, color: "#14663a" }}>✓ Saved</span>}
      </div>
    </Card>
  );
}

// Which top-level settings keys each wizard sub-step owns. Undefined section =
// the full single-page editor ("Edit all settings"). The settings PUT merges,
// so each sub-step safely saves only its own slice.
const SECTION_FIELDS = {
  basics: ["store_name", "logo_url", "favicon_url", "whatsapp", "email", "phone"],
  payments: ["upi_id", "upi_name", "payment_position", "payment_mode", "checkout"],
  theme: ["theme"],
  content: ["announcement", "hero", "about", "reviews"],
  storeinfo: ["address", "social_urls"],
  policies: ["policies"],
  pricing: ["pricing"],
  analytics: ["analytics"],
  productpage: ["product_page"],
  offerpopup: ["offer_popup"],
};

// Higher-plan vendors can collect via their own UPI instead of the platform's
// Pay0 (which takes the 1% fee). Only shown when the plan allows it.
function OwnGatewayRow({ siteId, current }) {
  const [gw, setGw] = React.useState(current);
  const [msg, setMsg] = React.useState("");
  async function pick(next) {
    setGw(next); setMsg("saving…");
    try { await api.setStoreGateway(siteId, next); setMsg(next === "upi" ? "✓ Collecting to your own UPI" : "✓ Using the platform gateway"); setTimeout(() => setMsg(""), 2500); }
    catch (e) { setMsg(e.message); setGw(current); }
  }
  return (
    <div style={{ marginTop: 12, padding: "10px 12px", background: "#f8fafd", border: "1px solid #e6e9f0", borderRadius: 8 }}>
      <div style={{ fontWeight: 700, fontSize: 12.5, marginBottom: 6 }}>Payment gateway (your plan)</div>
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", fontSize: 12.5 }}>
        <select style={{ ...inputStyle, maxWidth: 280 }} value={gw} onChange={(e) => pick(e.target.value)}>
          <option value="pay0">Platform gateway (automatic, 1% fee)</option>
          <option value="upi">My own UPI (paid directly to me)</option>
        </select>
        {msg && <span style={{ color: msg.startsWith("✓") ? "#2e7d32" : "#b23a48" }}>{msg}</span>}
      </div>
      <div style={{ fontSize: 11, color: "#8a93a3", marginTop: 6 }}>Pick “My own UPI” to collect straight to the UPI ID above — fill it in first.</div>
    </div>
  );
}

// Single image field: upload (when R2 storage is configured) with a live preview,
// plus a URL box as fallback / for pasting. Used for logo, favicon and hero image.
function ImageField({ label, hint, value, onChange, canUpload }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  async function pick(e) {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    setBusy(true); setErr("");
    try { const r = await api.uploadStorefrontImages([f]); if (r.urls && r.urls[0]) onChange(r.urls[0]); }
    catch (er) { setErr(er.message || "Upload failed"); }
    finally { setBusy(false); e.target.value = ""; }
  }
  return (
    <Field label={label}>
      <div style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
        {value
          ? <img src={value} alt="" style={{ width: 52, height: 52, borderRadius: 8, objectFit: "cover", border: "1px solid #e6e9f0", flex: "0 0 auto" }} />
          : <div style={{ width: 52, height: 52, borderRadius: 8, background: "#f1f3f8", border: "1px solid #e6e9f0", flex: "0 0 auto" }} />}
        <div style={{ flex: 1, minWidth: 0 }}>
          {canUpload && (
            <label style={{ display: "inline-block", cursor: busy ? "default" : "pointer", background: "#16361b", color: "#34C08A", borderRadius: 8, padding: "8px 14px", fontSize: 13, fontWeight: 600 }}>
              {busy ? "Uploading…" : value ? "Replace image" : "Upload image"}
              <input type="file" accept="image/*" hidden onChange={pick} disabled={busy} />
            </label>
          )}
          <input style={{ ...inputStyle, marginTop: canUpload ? 8 : 0 }} value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={canUpload ? "…or paste an image URL" : "https://…"} />
          {hint && <div style={{ fontSize: 11.5, color: "#9aa3b2", marginTop: 4 }}>{hint}</div>}
          {value && <button type="button" onClick={() => onChange("")}
            style={{ background: "none", border: "none", color: "#b23a48", fontSize: 12, cursor: "pointer", padding: "4px 0", marginTop: 2 }}>Remove</button>}
          {err && <div style={{ color: "#b23a48", fontSize: 12, marginTop: 4 }}>{err}</div>}
        </div>
      </div>
    </Field>
  );
}

function SettingsPanel({ siteId, section, onValid, site, registerSave }) {
  const [form, setForm] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [canUpload, setCanUpload] = useState(false);
  const [uploading, setUploading] = useState(false);
  const show = (sec) => !section || section === sec;
  // Let the setup wizard's "Save & continue" trigger this panel's save. Register a
  // stable wrapper that calls the latest save(); unregister on unmount so a step
  // with no panel doesn't reuse ours.
  const saveLatest = React.useRef(() => {});
  useEffect(() => {
    if (!registerSave) return;
    registerSave(() => saveLatest.current());
    return () => registerSave(null);
  }, [registerSave]);

  useEffect(() => {
    api.hostedSiteSettings(siteId).then((r) => setForm(normalize(r.settings || {}))).catch(setError);
  }, [siteId]);
  useEffect(() => { api.uploadStatus().then((r) => setCanUpload(!!r.configured)).catch(() => setCanUpload(false)); }, []);

  async function onPickReviewFiles(e) {
    const files = e.target.files;
    if (!files || !files.length) return;
    setUploading(true); setError(null);
    try {
      const r = await api.uploadStorefrontImages(files);
      set("reviews", [...(form.reviews || []).filter((u) => String(u).trim()), ...(r.urls || [])]);
    } catch (err) { setError(err); }
    finally { setUploading(false); e.target.value = ""; }
  }

  // Report validity of the "basics" step (store name is the one hard requirement).
  useEffect(() => {
    if (!onValid) return;
    if (section === "basics") onValid(!!(form && form.store_name && form.store_name.trim()));
    else onValid(true);
  }, [form, section, onValid]);

  function normalize(s) {
    // pricing.bands is an array; give the form a stable shape (4 rows) it can bind to
    const bandsFromServer = s.pricing?.bands || [];
    const DEFAULT_BANDS = [
      { min: 0, max: 500, add: 750 },
      { min: 500, max: 4500, add: 1000 },
      { min: 4500, max: 6000, add: 1250 },
      { min: 6000, max: null, add: 1500 },
    ];
    const bands = bandsFromServer.length ? bandsFromServer : DEFAULT_BANDS;
    return {
      store_name: s.store_name || "",
      logo_url: s.logo_url || "",
      favicon_url: s.favicon_url || "",
      whatsapp: s.whatsapp || "",
      upi_id: s.upi_id || "",
      upi_name: s.upi_name || "",
      payment_position: s.payment_position === "before" ? "before" : "after",
      payment_mode: s.payment_mode === "whatsapp" ? "whatsapp" : "online",
      checkout: {
        methods: {
          prepaid: s.checkout?.methods?.prepaid ?? true, // prepaid on by default = today's behaviour
          cod: !!s.checkout?.methods?.cod,
          semicod: !!s.checkout?.methods?.semicod,
        },
        default: s.checkout?.default || "prepaid",
        cod_fee: s.checkout?.cod_fee ?? "",
        prepaid_discount: s.checkout?.prepaid_discount ?? "",
        advance_type: s.checkout?.advance_type === "fixed" ? "fixed" : "percent",
        advance_value: s.checkout?.advance_value ?? "",
      },
      email: s.email || "",
      phone: s.phone || "",
      announcement: s.announcement || "",
      about: s.about || "",
      theme: {
        primary: (s.theme && s.theme.primary) || "#0E7A5F",
        secondary: (s.theme && s.theme.secondary) || "#1a1512",
        complementary: (s.theme && s.theme.complementary) || "#C8A24B",
        background: (s.theme && s.theme.background) || "#ffffff",
      },
      address: { line1: "", city: "", state: "", pincode: "", ...(s.address || {}) },
      social_urls: { instagram: "", facebook: "", youtube: "", community: "", ...(s.social_urls || {}) },
      hero: { title: "", subtitle: "", image_url: "", video_url: "", layout: "", ...(s.hero || {}) },
      policies: { shipping: "", returns: "", privacy: "", terms: "", ...(s.policies || {}) },
      pricing: { bands, using_default: bandsFromServer.length === 0 },
      analytics: { ga4_id: "", meta_pixel_id: "", ...(s.analytics || {}) },
      reviews: Array.isArray(s.reviews) ? s.reviews : [],
      product_page: {
        whatsapp_cta: { enabled: false, ...(s.product_page?.whatsapp_cta || {}) },
        shipping: { enabled: false, days: "", ...(s.product_page?.shipping || {}) },
        prepaid: { enabled: false, amount: "", ...(s.product_page?.prepaid || {}) },
        accordions: { enabled: false, description: "", box_policy: "", return_policy: "", ...(s.product_page?.accordions || {}) },
        how_it_works: { enabled: false, ...(s.product_page?.how_it_works || {}) },
      },
      offer_popup: {
        enabled: false, eyebrow: "Login to unlock your", headline: "Exclusive Offer",
        button_text: "Get my code", fine_print: "We'll send your offer on WhatsApp. Reply STOP any time.",
        delay_seconds: 3,
        ...(s.offer_popup || {}),
        features: Array.isArray(s.offer_popup?.features) && s.offer_popup.features.length
          ? s.offer_popup.features.slice(0, 3)
          : [
              { icon: "🚚", title: "FAST DELIVERY", sub: "Prepaid orders" },
              { icon: "💵", title: "FREE COD", sub: "Cash on delivery" },
              { icon: "✓", title: "100% GENUINE", sub: "Verified pieces" },
            ],
      },
    };
  }

  function set(path, value) {
    setSaved(false);
    setForm((f) => {
      const next = { ...f };
      if (path.includes(".")) {
        const [group, key] = path.split(".");
        next[group] = { ...next[group], [key]: value };
      } else {
        next[path] = value;
      }
      return next;
    });
  }

  async function save() {
    setBusy(true); setError(null); setSaved(false);
    try {
      // shape pricing: `{ using_default: true }` = an empty bands array on the
      // server → fall back to the platform default markup. `false` = save the
      // vendor's edited bands.
      const full = {
        ...form,
        reviews: (form.reviews || []).map((s) => String(s).trim()).filter(Boolean),
        checkout: {
          methods: form.checkout.methods,
          default: form.checkout.default,
          cod_fee: Number(form.checkout.cod_fee) || 0,
          prepaid_discount: Number(form.checkout.prepaid_discount) || 0,
          advance_type: form.checkout.advance_type,
          advance_value: Number(form.checkout.advance_value) || 0,
        },
        pricing: form.pricing.using_default ? {} : { bands: form.pricing.bands.map((b) => ({
          min: Number(b.min) || 0,
          max: b.max === null || b.max === "" || b.max === undefined ? null : Number(b.max),
          add: Number(b.add) || 0,
        })) },
      };
      // Only send this step's fields (the PUT merges); full editor sends everything.
      const payload = section && SECTION_FIELDS[section]
        ? Object.fromEntries(SECTION_FIELDS[section].map((k) => [k, full[k]]))
        : full;
      await api.saveHostedSiteSettings(siteId, payload); setSaved(true);
      return true;
    }
    catch (e) { setError(e); return false; }
    finally { setBusy(false); }
  }
  saveLatest.current = save; // keep the wizard's registered wrapper calling the latest save

  function setBand(i, key, value) {
    setSaved(false);
    setForm((f) => {
      const bands = f.pricing.bands.map((b, j) => j === i ? { ...b, [key]: value } : b);
      return { ...f, pricing: { ...f.pricing, bands, using_default: false } };
    });
  }

  if (error) return <Card><ErrorNote error={error} /></Card>;
  if (!form) return <Card><Spinner msg="Loading branding…" /></Card>;

  return (
    <Card>
      {show("basics") && (<>
      <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 4 }}>Branding</div>
      <div style={{ fontSize: 12.5, color: "#6b7688", marginBottom: 16 }}>
        Shown everywhere on your storefront — the logo, name, contact details and checkout number are yours alone.
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
        <Field label="Store name"><input style={inputStyle} value={form.store_name} onChange={(e) => set("store_name", e.target.value)} /></Field>
        <ImageField label="Logo" value={form.logo_url} onChange={(v) => set("logo_url", v)} canUpload={canUpload} />
        <ImageField label="Favicon (browser-tab icon)" hint="Falls back to your logo if left empty" value={form.favicon_url} onChange={(v) => set("favicon_url", v)} canUpload={canUpload} />
        <Field label="WhatsApp number (checkout)"><input style={inputStyle} value={form.whatsapp} onChange={(e) => set("whatsapp", e.target.value)} placeholder="+91 98765 43210" /></Field>
        <Field label="Contact email"><input style={inputStyle} value={form.email} onChange={(e) => set("email", e.target.value)} /></Field>
        <Field label="Contact phone"><input style={inputStyle} value={form.phone} onChange={(e) => set("phone", e.target.value)} /></Field>
      </div>
      </>)}

      {show("payments") && (site?.payment_locked ? (
        <div style={{ background: "#fff7ed", border: "1px solid #fed7aa", borderRadius: 8, padding: "12px 14px", fontSize: 13, color: "#7c2d12" }}>
          <b>Selling via WhatsApp only</b> — set by your platform admin.
          <div style={{ fontSize: 12, color: "#9a3412", marginTop: 4, lineHeight: 1.5 }}>
            Buyers place orders and finalise payment with you on WhatsApp. Online payment settings are managed by the admin and can't be changed here.
          </div>
        </div>
      ) : (<>
      <div style={{ fontWeight: 700, fontSize: 13, margin: "18px 0 6px" }}>How buyers pay</div>
      <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 12 }}>
        <label style={{ display: "flex", gap: 8, alignItems: "flex-start", fontSize: 13, cursor: "pointer" }}>
          <input type="radio" name="paymode" style={{ marginTop: 2 }} checked={form.payment_mode !== "whatsapp"} onChange={() => set("payment_mode", "online")} />
          <span><b>Online checkout</b> — UPI / gateway / COD options below</span>
        </label>
        <label style={{ display: "flex", gap: 8, alignItems: "flex-start", fontSize: 13, cursor: "pointer" }}>
          <input type="radio" name="paymode" style={{ marginTop: 2 }} checked={form.payment_mode === "whatsapp"} onChange={() => set("payment_mode", "whatsapp")} />
          <span><b>Buy with WhatsApp only</b> — no online payment; buyers confirm the order with you on WhatsApp</span>
        </label>
      </div>
      {form.payment_mode === "whatsapp" && (
        <div style={{ fontSize: 12, color: "#8a6100", background: "#fffbeb", border: "1px solid #fde68a", borderRadius: 6, padding: "8px 10px", marginBottom: 12 }}>
          WhatsApp-only is on — the UPI and checkout options below are ignored. Just make sure your WhatsApp number (in Basics) is set.
        </div>
      )}
      <div style={{ fontWeight: 700, fontSize: 13, margin: "18px 0 6px" }}>UPI payments</div>
      <div style={{ fontSize: 12, color: "#6b7688", marginBottom: 10 }}>
        Your own UPI ID — any app works (PhonePe, Google Pay, Paytm). At checkout, buyers see a QR + “Pay in UPI app” button that pays you directly, then send you the payment screenshot on WhatsApp to confirm. Leave blank to keep WhatsApp-only checkout.
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
        <Field label="UPI ID"><input style={inputStyle} value={form.upi_id} onChange={(e) => set("upi_id", e.target.value.trim())} placeholder="yourname@ptyes / yourname@okhdfcbank" /></Field>
        <Field label="Payee name (shown in the UPI app)"><input style={inputStyle} value={form.upi_name} onChange={(e) => set("upi_name", e.target.value)} placeholder="Defaults to your store name" /></Field>
        <Field label="When to show the payment popup">
          <select style={inputStyle} value={form.payment_position} onChange={(e) => set("payment_position", e.target.value)}>
            <option value="after">After delivery address (default)</option>
            <option value="before">Before delivery address</option>
          </select>
        </Field>
      </div>
      {site?.allow_own_gateway && <OwnGatewayRow siteId={siteId} current={site.store_gateway || "pay0"} />}

      <div style={{ fontWeight: 700, fontSize: 13, margin: "22px 0 6px" }}>Checkout options</div>
      <div style={{ fontSize: 12, color: "#6b7688", marginBottom: 10 }}>
        Which payment methods buyers can pick. <b>Prepaid</b> collects the full amount online; <b>COD</b> collects at delivery; <b>Semi-COD</b> takes an advance online and the rest on delivery. Online collection needs your UPI (above) or a gateway.
      </div>
      {[["prepaid", "Prepaid — pay full amount online"], ["cod", "Cash on delivery (COD)"], ["semicod", "Semi-COD — advance online, rest on delivery"]].map(([k, label]) => (
        <label key={k} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, margin: "5px 0" }}>
          <input type="checkbox" checked={!!form.checkout.methods[k]}
            onChange={(e) => set("checkout", { ...form.checkout, methods: { ...form.checkout.methods, [k]: e.target.checked } })} />
          {label}
        </label>
      ))}
      {form.checkout.methods.semicod && !form.upi_id && !site?.allow_own_gateway && (
        <div style={{ fontSize: 11, color: "#b26a00", marginTop: 6 }}>⚠ Semi-COD needs online payment — add a UPI ID above so buyers can pay the advance.</div>
      )}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14, marginTop: 12 }}>
        {form.checkout.methods.prepaid && (
          <Field label="Prepaid discount (₹ off)"><input style={inputStyle} inputMode="numeric" value={form.checkout.prepaid_discount}
            onChange={(e) => set("checkout", { ...form.checkout, prepaid_discount: e.target.value })} placeholder="0" /></Field>
        )}
        {(form.checkout.methods.cod || form.checkout.methods.semicod) && (
          <Field label="COD extra charge (₹)"><input style={inputStyle} inputMode="numeric" value={form.checkout.cod_fee}
            onChange={(e) => set("checkout", { ...form.checkout, cod_fee: e.target.value })} placeholder="0" /></Field>
        )}
      </div>
      {form.checkout.methods.semicod && (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14, marginTop: 12 }}>
          <Field label="Semi-COD advance type">
            <select style={inputStyle} value={form.checkout.advance_type} onChange={(e) => set("checkout", { ...form.checkout, advance_type: e.target.value })}>
              <option value="percent">Percentage of total</option>
              <option value="fixed">Fixed ₹ amount</option>
            </select>
          </Field>
          <Field label={form.checkout.advance_type === "fixed" ? "Advance amount (₹)" : "Advance (% of total)"}>
            <input style={inputStyle} inputMode="numeric" value={form.checkout.advance_value}
              onChange={(e) => set("checkout", { ...form.checkout, advance_value: e.target.value })} placeholder={form.checkout.advance_type === "fixed" ? "500" : "20"} />
          </Field>
        </div>
      )}
      {Object.values(form.checkout.methods).filter(Boolean).length > 1 && (
        <div style={{ marginTop: 12, maxWidth: 320 }}>
          <Field label="Default method at checkout">
            <select style={inputStyle} value={form.checkout.default} onChange={(e) => set("checkout", { ...form.checkout, default: e.target.value })}>
              {["prepaid", "cod", "semicod"].filter((k) => form.checkout.methods[k]).map((k) => (
                <option key={k} value={k}>{k === "prepaid" ? "Prepaid" : k === "cod" ? "COD" : "Semi-COD"}</option>
              ))}
            </select>
          </Field>
        </div>
      )}
      </>))}

      {show("theme") && (<>
      <div style={{ fontWeight: 700, fontSize: 13, margin: "18px 0 6px" }}>Colour palette</div>
      <div style={{ fontSize: 12, color: "#6b7688", marginBottom: 10 }}>
        Four brand colours. Text on any coloured element is auto-set to black or white for readability.
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr", gap: 12 }}>
        {[["primary", "Primary"], ["secondary", "Secondary"], ["complementary", "Complementary"], ["background", "Background"]].map(([k, label]) => {
          const lowContrast = bestContrast(form.theme[k]) < 4.5; // even black/white text can't hit WCAG AA
          return (
            <Field key={k} label={label}>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <input type="color" style={{ width: 40, height: 38, padding: 2, border: "1px solid #d4d9e3", borderRadius: 6, cursor: "pointer" }} value={form.theme[k]} onChange={(e) => set(`theme.${k}`, e.target.value)} />
                <input style={{ ...inputStyle, flex: 1 }} value={form.theme[k]} onChange={(e) => set(`theme.${k}`, e.target.value)} />
              </div>
              {lowContrast && (
                <div style={{ fontSize: 11, color: "#b26a00", marginTop: 4, lineHeight: 1.3 }}>
                  ⚠ Text may be hard to read on this colour — pick a darker or lighter shade.
                </div>
              )}
            </Field>
          );
        })}
      </div>
      </>)}

      {show("storeinfo") && (<>
      <div style={{ fontWeight: 700, fontSize: 13, margin: "18px 0 10px" }}>Address</div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
        <Field label="Address line"><input style={inputStyle} value={form.address.line1} onChange={(e) => set("address.line1", e.target.value)} /></Field>
        <Field label="City"><input style={inputStyle} value={form.address.city} onChange={(e) => set("address.city", e.target.value)} /></Field>
        <Field label="State"><input style={inputStyle} value={form.address.state} onChange={(e) => set("address.state", e.target.value)} /></Field>
        <Field label="Pincode"><input style={inputStyle} value={form.address.pincode} onChange={(e) => set("address.pincode", e.target.value)} /></Field>
      </div>

      <div style={{ fontWeight: 700, fontSize: 13, margin: "18px 0 4px" }}>Social links</div>
      <div style={{ fontSize: 12, color: "#6b7688", marginBottom: 10 }}>Leave any blank — only the ones you fill show on your storefront.</div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
        <Field label="Instagram URL"><input style={inputStyle} value={form.social_urls.instagram} onChange={(e) => set("social_urls.instagram", e.target.value)} placeholder="https://instagram.com/…" /></Field>
        <Field label="Facebook URL"><input style={inputStyle} value={form.social_urls.facebook} onChange={(e) => set("social_urls.facebook", e.target.value)} placeholder="https://facebook.com/…" /></Field>
        <Field label="YouTube URL"><input style={inputStyle} value={form.social_urls.youtube} onChange={(e) => set("social_urls.youtube", e.target.value)} placeholder="https://youtube.com/…" /></Field>
        <Field label="WhatsApp community / group link"><input style={inputStyle} value={form.social_urls.community} onChange={(e) => set("social_urls.community", e.target.value)} placeholder="https://chat.whatsapp.com/…" /></Field>
      </div>
      </>)}

      {show("content") && (<>
      <div style={{ fontWeight: 700, fontSize: 13, margin: "18px 0 10px" }}>Homepage</div>
      <Field label="Hero style">
        <select style={inputStyle} value={form.hero.layout === "split" ? "split" : "fullbleed"} onChange={(e) => set("hero.layout", e.target.value === "split" ? "split" : "")}>
          <option value="fullbleed">Full-bleed — big edge-to-edge banner with centred text (default)</option>
          <option value="split">Split — title &amp; buttons on the left, media framed on the right</option>
        </select>
      </Field>
      <Field label="Announcement bar (leave blank to hide)">
        <input style={inputStyle} value={form.announcement} onChange={(e) => set("announcement", e.target.value)} placeholder="Free shipping this week!" />
      </Field>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
        <Field label="Hero title"><input style={inputStyle} value={form.hero.title} onChange={(e) => set("hero.title", e.target.value)} /></Field>
        <ImageField label="Hero image" value={form.hero.image_url} onChange={(v) => set("hero.image_url", v)} canUpload={canUpload} />
      </div>
      <Field label="Hero video URL — .mp4/.webm or a YouTube / Vimeo link (autoplays muted, looped; takes priority over the image)">
        <input style={inputStyle} value={form.hero.video_url} onChange={(e) => set("hero.video_url", e.target.value)} placeholder="https://youtube.com/watch?v=… or https://…/banner.mp4" />
      </Field>
      <Field label="Hero subtitle"><input style={inputStyle} value={form.hero.subtitle} onChange={(e) => set("hero.subtitle", e.target.value)} /></Field>
      <Field label="About"><textarea style={{ ...inputStyle, minHeight: 70, resize: "vertical" }} value={form.about} onChange={(e) => set("about", e.target.value)} /></Field>

      <Field label="Customer review images (shown in an auto-sliding strip on your home page)">
        {canUpload && (
          <label style={{ display: "block", border: "1.5px dashed #c4ccd8", borderRadius: 8, padding: "10px 12px", textAlign: "center", fontSize: 12.5, color: "#3b6fd8", cursor: "pointer", marginBottom: 8, background: "#f8fafd" }}>
            {uploading ? "Uploading…" : "⬆ Upload review images"}
            <input type="file" accept="image/*" multiple hidden onChange={onPickReviewFiles} disabled={uploading} />
          </label>
        )}
        {(form.reviews || []).filter((u) => String(u).trim()).length > 0 && (
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 8 }}>
            {(form.reviews || []).filter((u) => String(u).trim()).map((u, i) => (
              <div key={i} style={{ position: "relative" }}>
                <img src={u} alt="" style={{ width: 54, height: 54, objectFit: "cover", borderRadius: 6, border: "1px solid #e6e9f0" }} />
                <button type="button" onClick={() => set("reviews", (form.reviews || []).filter((x) => x !== u))}
                  title="Remove" style={{ position: "absolute", top: -6, right: -6, width: 18, height: 18, borderRadius: 999, border: "none", background: "#1b2230", color: "#fff", fontSize: 11, cursor: "pointer", lineHeight: 1 }}>×</button>
              </div>
            ))}
          </div>
        )}
        <textarea
          style={{ ...inputStyle, minHeight: 60, resize: "vertical" }}
          value={(form.reviews || []).join("\n")}
          onChange={(e) => set("reviews", e.target.value.split("\n"))}
          placeholder={canUpload ? "Or paste image URLs, one per line" : "https://…/review1.jpg\nhttps://…/review2.jpg"}
        />
      </Field>
      </>)}

      {show("productpage") && (<>
      <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 4 }}>Product page blocks</div>
      <div style={{ fontSize: 12.5, color: "#6b7688", marginBottom: 14 }}>Turn on the blocks you want on every product page. Leave a text box empty to hide just that part. The WhatsApp blocks use your store's WhatsApp number (set under Store basics).</div>

      {/* WhatsApp chat & order CTA */}
      <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, margin: "4px 0 4px" }}>
        <input type="checkbox" checked={!!form.product_page.whatsapp_cta.enabled}
          onChange={(e) => set("product_page", { ...form.product_page, whatsapp_cta: { ...form.product_page.whatsapp_cta, enabled: e.target.checked } })} />
        <b>WhatsApp "Chat &amp; order" button</b> <span style={{ color: "#9aa3b2", fontSize: 12 }}>(+ quick-question chips, prefilled with the product)</span>
      </label>

      {/* Shipping + trust badges */}
      <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, margin: "14px 0 4px" }}>
        <input type="checkbox" checked={!!form.product_page.shipping.enabled}
          onChange={(e) => set("product_page", { ...form.product_page, shipping: { ...form.product_page.shipping, enabled: e.target.checked } })} />
        <b>Shipping info + trust badges</b> <span style={{ color: "#9aa3b2", fontSize: 12 }}>(Fast dispatch · 7-day returns · Quality-checked)</span>
      </label>
      {form.product_page.shipping.enabled && (
        <Field label="Shipping days text"><input style={inputStyle} placeholder="4 to 7 days" value={form.product_page.shipping.days}
          onChange={(e) => set("product_page", { ...form.product_page, shipping: { ...form.product_page.shipping, days: e.target.value } })} /></Field>
      )}

      {/* Prepaid-discount banner */}
      <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, margin: "14px 0 4px" }}>
        <input type="checkbox" checked={!!form.product_page.prepaid.enabled}
          onChange={(e) => set("product_page", { ...form.product_page, prepaid: { ...form.product_page.prepaid, enabled: e.target.checked } })} />
        <b>Prepaid-discount banner</b> <span style={{ color: "#9aa3b2", fontSize: 12 }}>("Flat ₹… OFF on prepaid orders")</span>
      </label>
      {form.product_page.prepaid.enabled && (
        <Field label="Prepaid discount amount (₹)"><input style={inputStyle} inputMode="numeric" placeholder="200" value={form.product_page.prepaid.amount}
          onChange={(e) => set("product_page", { ...form.product_page, prepaid: { ...form.product_page.prepaid, amount: e.target.value.replace(/\D/g, "") } })} /></Field>
      )}

      {/* How it works */}
      <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, margin: "14px 0 4px" }}>
        <input type="checkbox" checked={!!form.product_page.how_it_works.enabled}
          onChange={(e) => set("product_page", { ...form.product_page, how_it_works: { ...form.product_page.how_it_works, enabled: e.target.checked } })} />
        <b>"How it works" steps + WhatsApp button</b> <span style={{ color: "#9aa3b2", fontSize: 12 }}>(uses your WhatsApp number)</span>
      </label>

      {/* Info accordions */}
      <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, margin: "14px 0 4px" }}>
        <input type="checkbox" checked={!!form.product_page.accordions.enabled}
          onChange={(e) => set("product_page", { ...form.product_page, accordions: { ...form.product_page.accordions, enabled: e.target.checked } })} />
        <b>Info accordions</b> <span style={{ color: "#9aa3b2", fontSize: 12 }}>(Description · Box policy · Return policy)</span>
      </label>
      {form.product_page.accordions.enabled && (<>
        <Field label="Product description"><textarea style={{ ...inputStyle, minHeight: 70, resize: "vertical" }} value={form.product_page.accordions.description}
          onChange={(e) => set("product_page", { ...form.product_page, accordions: { ...form.product_page.accordions, description: e.target.value } })} /></Field>
        <Field label="Box policy"><textarea style={{ ...inputStyle, minHeight: 70, resize: "vertical" }} value={form.product_page.accordions.box_policy}
          onChange={(e) => set("product_page", { ...form.product_page, accordions: { ...form.product_page.accordions, box_policy: e.target.value } })} /></Field>
        <Field label="Return policy"><textarea style={{ ...inputStyle, minHeight: 70, resize: "vertical" }} value={form.product_page.accordions.return_policy}
          onChange={(e) => set("product_page", { ...form.product_page, accordions: { ...form.product_page.accordions, return_policy: e.target.value } })} /></Field>
      </>)}
      </>)}

      {show("offerpopup") && (<>
      <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 4 }}>Offer popup</div>
      <div style={{ fontSize: 12.5, color: "#6b7688", marginBottom: 14 }}>A lead-capture popup shown once per visitor, a few seconds after they land, on every page. Your store logo is used automatically. On submit it opens your WhatsApp (set under Store basics) with the shopper's number so you can send their code.</div>

      <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, margin: "4px 0 10px" }}>
        <input type="checkbox" checked={!!form.offer_popup.enabled}
          onChange={(e) => set("offer_popup", { ...form.offer_popup, enabled: e.target.checked })} />
        <b>Show the offer popup</b>
      </label>
      {form.offer_popup.enabled && (<>
        <Field label="Eyebrow (small line above the headline)"><input style={inputStyle} value={form.offer_popup.eyebrow}
          onChange={(e) => set("offer_popup", { ...form.offer_popup, eyebrow: e.target.value })} /></Field>
        <Field label="Headline"><input style={inputStyle} value={form.offer_popup.headline}
          onChange={(e) => set("offer_popup", { ...form.offer_popup, headline: e.target.value })} /></Field>
        <div style={{ fontWeight: 600, fontSize: 12.5, margin: "14px 0 6px", color: "#44506a" }}>Three feature columns</div>
        {form.offer_popup.features.map((f, i) => (
          <div key={i} style={{ display: "grid", gridTemplateColumns: "48px 1fr 1fr", gap: 8, marginBottom: 8 }}>
            <input style={inputStyle} value={f.icon} placeholder="🚚" title="Emoji or symbol"
              onChange={(e) => set("offer_popup", { ...form.offer_popup, features: form.offer_popup.features.map((x, j) => j === i ? { ...x, icon: e.target.value } : x) })} />
            <input style={inputStyle} value={f.title} placeholder="FAST DELIVERY"
              onChange={(e) => set("offer_popup", { ...form.offer_popup, features: form.offer_popup.features.map((x, j) => j === i ? { ...x, title: e.target.value } : x) })} />
            <input style={inputStyle} value={f.sub} placeholder="Prepaid orders"
              onChange={(e) => set("offer_popup", { ...form.offer_popup, features: form.offer_popup.features.map((x, j) => j === i ? { ...x, sub: e.target.value } : x) })} />
          </div>
        ))}
        <Field label="Button text"><input style={inputStyle} value={form.offer_popup.button_text}
          onChange={(e) => set("offer_popup", { ...form.offer_popup, button_text: e.target.value })} /></Field>
        <Field label="Fine print"><input style={inputStyle} value={form.offer_popup.fine_print}
          onChange={(e) => set("offer_popup", { ...form.offer_popup, fine_print: e.target.value })} /></Field>
        <Field label="Delay before showing (seconds)"><input style={inputStyle} inputMode="numeric" value={form.offer_popup.delay_seconds}
          onChange={(e) => set("offer_popup", { ...form.offer_popup, delay_seconds: Number(e.target.value.replace(/\D/g, "")) || 0 })} /></Field>
      </>)}
      </>)}

      {show("policies") && (<>
      <div style={{ fontWeight: 700, fontSize: 13, margin: "18px 0 10px" }}>Policies</div>
      <Field label="Shipping policy"><textarea style={{ ...inputStyle, minHeight: 60, resize: "vertical" }} value={form.policies.shipping} onChange={(e) => set("policies.shipping", e.target.value)} /></Field>
      <Field label="Returns policy"><textarea style={{ ...inputStyle, minHeight: 60, resize: "vertical" }} value={form.policies.returns} onChange={(e) => set("policies.returns", e.target.value)} /></Field>
      <Field label="Privacy policy"><textarea style={{ ...inputStyle, minHeight: 60, resize: "vertical" }} value={form.policies.privacy} onChange={(e) => set("policies.privacy", e.target.value)} /></Field>
      <Field label="Terms of service"><textarea style={{ ...inputStyle, minHeight: 60, resize: "vertical" }} value={form.policies.terms} onChange={(e) => set("policies.terms", e.target.value)} /></Field>
      </>)}

      {show("pricing") && (<>
      <div style={{ fontWeight: 700, fontSize: 13, margin: "18px 0 6px" }}>Pricing markup</div>
      <div style={{ fontSize: 12, color: "#6b7688", marginBottom: 10 }}>
        The scraped cost price is marked up by a flat amount per price band. Blank max = no upper limit.
        {form.pricing.using_default && (
          <span style={{ color: "#8a6d2f" }}> Currently using the platform default — edit any row to override.</span>
        )}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8, marginBottom: 4, fontSize: 11, color: "#9aa3b2", textTransform: "uppercase", letterSpacing: 0.4 }}>
        <div>Min (₹)</div><div>Max (₹, blank = ∞)</div><div>Markup (₹)</div>
      </div>
      {form.pricing.bands.map((b, i) => (
        <div key={i} style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8, marginBottom: 6 }}>
          <input style={inputStyle} type="number" value={b.min ?? ""} onChange={(e) => setBand(i, "min", e.target.value)} />
          <input style={inputStyle} type="number" value={b.max ?? ""} onChange={(e) => setBand(i, "max", e.target.value === "" ? null : e.target.value)} placeholder="∞" />
          <input style={inputStyle} type="number" value={b.add ?? ""} onChange={(e) => setBand(i, "add", e.target.value)} />
        </div>
      ))}
      <div style={{ marginTop: 4, marginBottom: 4 }}>
        <button type="button" onClick={() => { setSaved(false); setForm((f) => ({ ...f, pricing: { ...f.pricing, using_default: true } })); }} style={{ background: "none", border: "none", color: "#6b7688", fontSize: 12, textDecoration: "underline", cursor: "pointer", padding: 0 }}>
          Reset to platform default
        </button>
      </div>
      </>)}

      {show("analytics") && (<>
      <div style={{ fontWeight: 700, fontSize: 13, margin: "18px 0 10px" }}>Analytics pixels</div>
      <div style={{ fontSize: 12, color: "#6b7688", marginBottom: 10 }}>
        Injected into every storefront page for logged-out and logged-in visitors. Leave blank to skip.
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
        <Field label="Google Analytics 4 ID"><input style={inputStyle} value={form.analytics.ga4_id} onChange={(e) => set("analytics.ga4_id", e.target.value)} placeholder="G-XXXXXXXXXX" /></Field>
        <Field label="Meta Pixel ID"><input style={inputStyle} value={form.analytics.meta_pixel_id} onChange={(e) => set("analytics.meta_pixel_id", e.target.value)} placeholder="1234567890" /></Field>
      </div>
      </>)}

      <ErrorNote error={error} />
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 6 }}>
        <Btn tone="lime" onClick={save} disabled={busy}>{busy ? "Saving…" : "Save"}</Btn>
        {saved && <span style={{ fontSize: 12.5, color: "#2e7d32" }}>Saved ✓ — live on your storefront now</span>}
      </div>
    </Card>
  );
}

// ---- analytics ---------------------------------------------------------------
// One store's analytics — range picker + CSV/PDF export around the shared view.
function AnalyticsPanel({ site }) {
  const RANGES = [{ k: "7", label: "7 days" }, { k: "30", label: "30 days" }, { k: "90", label: "90 days" }];
  const [days, setDays] = useState("30");
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  const range = useMemo(() => {
    const to = new Date();
    const from = new Date(Date.now() - (Number(days) - 1) * 864e5);
    return { from: from.toISOString().slice(0, 10), to: to.toISOString().slice(0, 10) };
  }, [days]);

  useEffect(() => {
    setData(null); setError(null);
    api.hostedSiteAnalytics(site.id, range).then(setData).catch(setError);
  }, [site.id, range.from, range.to]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Card>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14, flexWrap: "wrap", gap: 8 }}>
        <div style={{ fontWeight: 700, fontSize: 15 }}>Sales &amp; visitors</div>
        <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
          {RANGES.map((r) => (
            <button key={r.k} onClick={() => setDays(r.k)}
              style={{ border: days === r.k ? `1px solid ${C.ink}` : "1px solid #d4d9e3", background: days === r.k ? C.ink : "#fff", color: days === r.k ? "#fff" : "#42505f", padding: "4px 10px", borderRadius: 999, fontSize: 11.5, cursor: "pointer" }}>
              {r.label}
            </button>
          ))}
          <Btn tone="ghost" small onClick={() => data && exportAnalyticsCsv(data, site.slug)} disabled={!data}>Download CSV</Btn>
          <Btn tone="ghost" small onClick={() => window.print()} disabled={!data}>Save PDF</Btn>
        </div>
      </div>
      <ErrorNote error={error} />
      {!data ? <Spinner /> : <AnalyticsView data={data} />}
      <div style={{ borderTop: "1px solid #eef1f6", marginTop: 18, paddingTop: 16 }}>
        <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 4 }}>Visitors, users &amp; map</div>
        <div style={{ fontSize: 12.5, color: "#6b7688", marginBottom: 12 }}>Who visited your store, which logged-in customers were active, and where they are. Click one to replay their sessions.</div>
        <AudiencePanel siteId={site.id} range={range} fetchAudience={api.hostedSiteAudience} fetchSessions={api.hostedSiteSessions} fetchSession={api.hostedSiteSession} />
      </div>
    </Card>
  );
}

// Retailer: default fulfilment route + how buyers pay (plan-gated). A store that
// carries a wholesale source is forced to platform-held payments.
function FulfilmentPanel({ site }) {
  const [ful, setFul] = useState(site.fulfilment_mode || "via_retailer");
  const [pm, setPm] = useState(site.payout_mode || "direct");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState(null);
  async function saveFul(v) { setFul(v); setMsg(""); setErr(null); try { await api.setFulfilmentMode(site.id, v); setMsg("Saved."); } catch (e) { setErr(e); setFul(site.fulfilment_mode || "via_retailer"); } }
  async function savePm(v) { setPm(v); setMsg(""); setErr(null); try { await api.setPayoutMode(site.id, v); setMsg("Saved."); } catch (e) { setErr(e); setPm(site.payout_mode || "direct"); } }
  return (
    <Card>
      <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 3 }}>Fulfilment, shipping &amp; payments</div>
      <div style={{ fontSize: 12.5, color: "#6b7688", marginBottom: 12 }}>How wholesale orders are shipped, where buyer payments go, and which courier account books your parcels.</div>
      {err && <ErrorNote error={err} />}
      {msg && <div style={{ fontSize: 12, color: "#2c6e2c", marginBottom: 8 }}>{msg}</div>}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
        <Field label="Default fulfilment for wholesale orders">
          <select style={inputStyle} value={ful} onChange={(e) => saveFul(e.target.value)}>
            <option value="via_retailer">Wholesaler ships to me, I ship to customer</option>
            <option value="direct_to_customer">Wholesaler ships direct to my customer</option>
          </select>
        </Field>
        <Field label="Payment routing">
          <select style={inputStyle} value={pm} onChange={(e) => savePm(e.target.value)} disabled={site.has_wholesale || !site.allow_payout_routing}>
            <option value="direct">Direct to my UPI</option>
            <option value="platform">Platform-held wallet</option>
          </select>
          {site.has_wholesale
            ? <div style={{ fontSize: 11.5, color: "#8a6100", marginTop: 4 }}>Forced to platform-held — this store sells wholesale products.</div>
            : !site.allow_payout_routing && <div style={{ fontSize: 11.5, color: "#8a93a3", marginTop: 4 }}>Payment routing needs a higher plan. Direct-to-UPI is active.</div>}
        </Field>
      </div>
      <CourierAccounts site={site} />
    </Card>
  );
}

// The carriers a store can connect. Each is the vendor's OWN account, so their
// negotiated rates apply and COD is remitted to them, not to the platform.
// `keeps` is shown verbatim because we are asking for a third-party password, and
// the two carriers genuinely differ: Selloship derives its key from vendor_id +
// email, while JD can only renew an expiring token with the password itself.
const CARRIERS = [
  {
    key: "selloship", label: "Selloship",
    blurb: "Book an order's parcels with your own Selloship account, straight from the order page.",
    keeps: "Your password is used once to fetch your vendor id and is not saved.",
    api: {
      status: (id) => api.selloshipStatus(id),
      connect: (id, body) => api.selloshipConnect(id, body),
      disconnect: (id) => api.selloshipDisconnect(id),
      auto: (id, on) => api.selloshipAutoPush(id, on),
    },
  },
  {
    key: "jd", label: "JD Web & Ship",
    blurb: "JD pushes delivery updates back to us, so your buyers see “out for delivery”, not just a tracking number.",
    keeps: "JD's token expires, so your password is stored encrypted in order to renew it.",
    api: {
      status: (id) => api.jdStatus(id),
      connect: (id, body) => api.jdConnect(id, body),
      disconnect: (id) => api.jdDisconnect(id),
      auto: (id, on) => api.jdAutoPush(id, on),
    },
  },
];

function CourierAccounts({ site, bare = false }) {
  return (
    <div style={bare ? {} : { marginTop: 18, paddingTop: 14, borderTop: "1px solid #eef1f6" }}>
      <div style={{ fontWeight: 700, fontSize: bare ? 15 : 13 }}>Courier accounts</div>
      <div style={{ fontSize: 12, color: "#6b7688", margin: "3px 0 2px" }}>
        Connect the courier you already ship with. Your rates, your COD remittance — nothing routes through us.
      </div>
      {CARRIERS.map((c) => <CarrierCard key={c.key} site={site} carrier={c} />)}
    </div>
  );
}

function CarrierCard({ site, carrier }) {
  const [st, setSt] = useState(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);

  const { label, api: cx } = carrier;

  useEffect(() => { cx.status(site.id).then(setSt).catch(() => setSt({ connected: false })); }, [site.id]); // eslint-disable-line react-hooks/exhaustive-deps

  async function connect() {
    setBusy(true); setErr(null);
    try {
      const r = await cx.connect(site.id, { email: email.trim(), password });
      setPassword("");
      setSt(r);
      // JD can connect but refuse the status webhook — say so instead of looking fine.
      if (r.warning) setErr(new Error(r.warning));
    } catch (e) { setErr(e); } finally { setBusy(false); }
  }
  async function disconnect() {
    if (!confirm(`Disconnect ${label}? Parcels already booked keep tracking normally.`)) return;
    setBusy(true); setErr(null);
    try { setSt(await cx.disconnect(site.id)); } catch (e) { setErr(e); } finally { setBusy(false); }
  }
  async function setAuto(on) {
    if (on === st.auto_push) return;
    if (on && !confirm(`Book parcels automatically as soon as a payment is confirmed? This spends your ${label} balance without asking each time.`)) return;
    setBusy(true); setErr(null);
    try { const r = await cx.auto(site.id, on); setSt((s) => ({ ...s, auto_push: r.auto_push })); }
    catch (e) { setErr(e); } finally { setBusy(false); }
  }

  return (
    <div style={{ marginTop: 12, border: "1px solid #e6e9f0", borderRadius: 10, padding: "12px 13px" }}>
      <div style={{ fontWeight: 700, fontSize: 13 }}>{label}</div>
      <div style={{ fontSize: 12, color: "#6b7688", margin: "3px 0 10px" }}>
        {carrier.blurb} {carrier.keeps}
      </div>
      {err && <ErrorNote error={err} />}
      {!st ? <div style={{ fontSize: 12, color: "#9aa3b2" }}>Checking…</div>
        : st.connected ? (
          <>
            <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", fontSize: 12.5 }}>
              <span style={{ color: "#14663a", fontWeight: 600 }}>✓ Connected{st.store_name ? ` — ${st.store_name}` : ""}</span>
              <span style={{ color: "#6b7688" }}>{st.email}</span>
              <Btn small tone="ghost" onClick={disconnect} disabled={busy}>Disconnect</Btn>
            </div>
            {/* Automatic vs manual. Manual works either way — this only decides
                whether we also book it for them the moment payment is confirmed. */}
            <div style={{ display: "flex", gap: 6, marginTop: 12 }}>
              {[
                { on: false, label: "Manual", hint: `You press “Book with ${label}” on each order.` },
                { on: true, label: "Automatic", hint: "Booked the moment a payment is confirmed." },
              ].map((o) => (
                <button key={o.label} onClick={() => setAuto(o.on)} disabled={busy}
                  style={{
                    flex: 1, textAlign: "left", cursor: busy ? "default" : "pointer", padding: "9px 11px", borderRadius: 9,
                    border: st.auto_push === o.on ? "1.5px solid #2c7a4b" : "1px solid #d4d9e3",
                    background: st.auto_push === o.on ? "#f1f9f4" : "#fff",
                  }}>
                  <div style={{ fontSize: 12.5, fontWeight: 700, color: st.auto_push === o.on ? "#14663a" : "#42505f" }}>
                    {st.auto_push === o.on ? "● " : "○ "}{o.label}
                  </div>
                  <div style={{ fontSize: 11.5, color: "#6b7688", marginTop: 2 }}>{o.hint}</div>
                </button>
              ))}
            </div>
            {st.auto_push && (
              <div style={{ fontSize: 11.5, color: "#8a6100", marginTop: 7 }}>
                Parcels are booked without asking, which spends your {label} balance. We'll notify you if a booking fails.
              </div>
            )}
          </>
        ) : (
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr auto", gap: 10, alignItems: "end" }}>
            <Field label={`${label} email`}><input style={inputStyle} value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" /></Field>
            <Field label={`${label} password`}><input style={inputStyle} type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" /></Field>
            <Btn tone="lime" onClick={connect} disabled={busy || !email.trim() || !password}>{busy ? "Connecting…" : "Connect"}</Btn>
          </div>
        )}
    </div>
  );
}

function OrdersPanel({ siteId }) {
  const [orders, setOrders] = useState(null);
  const [error, setError] = useState(null);
  const [statusFilter, setStatusFilter] = useState("");
  const [openId, setOpenId] = useState(null);
  const [detail, setDetail] = useState({}); // orderId -> { order, items }

  function load() {
    setError(null);
    api.hostedSiteOrders(siteId, statusFilter || undefined)
      .then((r) => setOrders(r.orders || []))
      .catch(setError);
  }
  useEffect(load, [siteId, statusFilter]); // eslint-disable-line react-hooks/exhaustive-deps

  async function toggleOpen(id) {
    if (openId === id) { setOpenId(null); return; }
    setOpenId(id);
    if (!detail[id]) {
      try { const r = await api.hostedSiteOrder(siteId, id); setDetail((d) => ({ ...d, [id]: r })); }
      catch (e) { setError(e); }
    }
  }

  async function changeStatus(id, status) {
    try { await api.updateHostedSiteOrderStatus(siteId, id, status); reloadDetail(id); load(); }
    catch (e) { alert(e.message); }
  }

  const [ship, setShip] = useState(null); // order for the ship-to-customer modal
  async function verifyPayment(o, utr) {
    try { await api.verifyOrderPayment(siteId, o.id, utr || undefined); reloadDetail(o.id); load(); }
    catch (e) { alert(e.message); }
  }
  async function reloadDetail(id) {
    try { const r = await api.hostedSiteOrder(siteId, id); setDetail((d) => ({ ...d, [id]: r })); } catch { /* ignore */ }
  }
  // Book this order's parcels with one of the store's own courier accounts.
  async function carrierPush(id, carrier) {
    try {
      const r = carrier === "jd" ? await api.jdPush(siteId, id) : await api.selloshipPush(siteId, id);
      const fails = (r.failed || []).map((f) => `${f.parcel || f.item}: ${f.error}`).join("\n");
      alert(`Booked ${r.booked?.length || 0} parcel(s).` + (fails ? `\n\nNot booked:\n${fails}` : ""));
      reloadDetail(id);
    } catch (e) { alert(e.message); }
  }
  async function changeFulfilment(o, mode) {
    try { await api.setOrderFulfilment(siteId, o.id, mode); load(); }
    catch (e) { alert(e.message); }
  }

  return (
    <Card>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14 }}>
        <div style={{ fontWeight: 700, fontSize: 15 }}>Orders</div>
        <div style={{ display: "flex", gap: 6 }}>
          {["", ...ORDER_STATUSES].map((s) => (
            <button key={s || "all"} onClick={() => setStatusFilter(s)}
              style={{ border: statusFilter === s ? `1px solid ${C.ink}` : "1px solid #d4d9e3", background: statusFilter === s ? C.ink : "#fff", color: statusFilter === s ? "#fff" : "#42505f", padding: "4px 10px", borderRadius: 999, fontSize: 11.5, cursor: "pointer", textTransform: "capitalize" }}>
              {s || "all"}
            </button>
          ))}
        </div>
      </div>
      <ErrorNote error={error} />

      {!orders ? <Spinner /> : orders.length === 0 ? <Empty msg="No orders yet." /> : (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {orders.map((o) => (
            <div key={o.id} style={{ border: "1px solid #eef1f6", borderRadius: 10, overflow: "hidden" }}>
              <div onClick={() => toggleOpen(o.id)} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "11px 14px", cursor: "pointer" }}>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 13.5 }}>{o.order_no} <span style={{ fontWeight: 500, color: "#9aa3b2" }}>· {o.buyer_name}</span></div>
                  <div style={{ fontSize: 12, color: "#6b7688", marginTop: 2 }}>₹{Number(o.total).toLocaleString("en-IN")} · {fmtDateTime(o.created_at)}</div>
                </div>
                <Badge status={o.status} />
              </div>
              {openId === o.id && (
                <div style={{ padding: "0 14px 14px", borderTop: "1px solid #eef1f6" }}>
                  {!detail[o.id] ? <Spinner msg="Loading…" /> : (
                    <div style={{ paddingTop: 12 }}>
                      <OrderDetailView data={detail[o.id]} role="vendor"
                        onVerify={(utr) => verifyPayment(o, utr)} onStatus={(s) => changeStatus(o.id, s)}
                        onShip={() => setShip({ ...o, existing: null })}
                        onTracking={(s) => setShip({ ...o, existing: s })}
                        onCarrierPush={(c) => carrierPush(o.id, c)} />
                      {o.payment_status !== "verified" && (
                        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginTop: 12, fontSize: 12, color: "#6b7688" }}>
                          <span>Fulfilment:</span>
                          <select style={{ ...inputStyle, maxWidth: 240, padding: "5px 8px" }} value={o.fulfilment_mode || "via_retailer"} onChange={(e) => changeFulfilment(o, e.target.value)}>
                            <option value="via_retailer">Wholesaler → me → customer</option>
                            <option value="direct_to_customer">Wholesaler ships direct to customer</option>
                          </select>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
      {ship && <ShipmentModal orderId={ship.id} orderNo={ship.order_no} leg={ship.existing?.leg || "retailer_to_customer"} existing={ship.existing}
        onClose={() => setShip(null)} onDone={() => { const id = ship.id; setShip(null); reloadDetail(id); load(); }} />}
    </Card>
  );
}

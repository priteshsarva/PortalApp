// Floating "get your own online store" promo bar + a step-by-step store builder.
//   bar -> popup. Logged out: ask to sign in. Logged in: a wizard that collects
//   details (with mobile OTP verification), lets them pick a layout (default
//   "drip", with a small live preview) and wholesalers (a few random ones are
//   pre-picked, editable), then creates a REAL hosted store (with a deliberate
//   "building…" animation) and hands back the preview link + password to share on
//   WhatsApp / SMS, plus a Manage button.
// Self-contained so it drops into CatalogueSearch (portal) and SearchLanding (public).
import React, { useEffect, useState } from "react";
import { X, Store, MessageCircle, Check, ArrowRight, Copy, Smartphone } from "lucide-react";
import { api } from "../api.js";
import { storeUrl } from "../ui.jsx";
import PhoneVerify from "./PhoneVerify.jsx";

const WA = import.meta.env.VITE_WHATSAPP_NUMBER || "919106785898";
const DEMO_STORE = import.meta.env.VITE_DEMO_STORE || "";
const DISMISS_KEY = "spp_demopromo_dismissed";
const waHref = (msg) => `https://wa.me/${WA}?text=${encodeURIComponent(msg)}`;

const LAYOUTS = [
  { id: "drip", name: "Drip", tag: "Sneakers / streetwear" },
  { id: "velocity", name: "Velocity", tag: "Athletic / shoes" },
  { id: "chrono", name: "Chrono", tag: "Luxe / watches" },
  { id: "amber", name: "Amber", tag: "Perfume / luxury" },
  { id: "meridian", name: "Meridian", tag: "Watches / multi-brand" },
  { id: "atelier", name: "Atelier", tag: "Fashion / editorial" },
  { id: "carry", name: "Carry", tag: "Bags / travel" },
  { id: "haven", name: "Haven", tag: "Furniture / décor" },
  { id: "redline", name: "Redline", tag: "Automotive / gadgets" },
  { id: "original", name: "Original", tag: "Multi-category" },
];
const BUILD_STAGES = ["Reserving your store address…", "Applying the layout…", "Adding your wholesalers & products…", "Setting up checkout & payments…", "Finishing touches…"];
const shuffle = (a) => a.map((v) => [Math.random(), v]).sort((x, y) => x[0] - y[0]).map(([, v]) => v);

export default function DemoSitePromo({ loggedIn = false, user, onManageStore, onLogin }) {
  const [dismissed, setDismissed] = useState(() => { try { return localStorage.getItem(DISMISS_KEY) === "1"; } catch { return false; } });
  const [open, setOpen] = useState(false);
  if (dismissed) return null;
  const close = () => { setDismissed(true); try { localStorage.setItem(DISMISS_KEY, "1"); } catch { /* ignore */ } };

  return (
    <>
      <div style={bar}>
        <Store size={18} style={{ flexShrink: 0 }} />
        <span style={{ fontSize: 13.5, fontWeight: 600, lineHeight: 1.3 }}>
          Want your <b>own</b> branded online store? Sell these products directly — live in minutes.
        </span>
        <button onClick={() => setOpen(true)} style={knowBtn}>Know more</button>
        <button onClick={close} aria-label="Close" style={closeBtn}><X size={16} /></button>
      </div>
      {open && <Wizard loggedIn={loggedIn} user={user} onManageStore={onManageStore} onLogin={onLogin} onClose={() => setOpen(false)} />}
    </>
  );
}

function Wizard({ loggedIn, user, onManageStore, onLogin, onClose }) {
  const [step, setStep] = useState("intro");       // intro -> details -> layout -> sources -> building -> done
  const [form, setForm] = useState({ storeName: "", email: user?.email || "", instagram: "", facebook: "" });
  const [phone, setPhone] = useState(user?.mobile || "");
  const [phoneVerified, setPhoneVerified] = useState(!!(user?.mobile_verified && user?.mobile));
  const [layout, setLayout] = useState("drip");
  const [sources, setSources] = useState(null);
  const [picked, setPicked] = useState({});
  const [srcQuery, setSrcQuery] = useState("");
  const [myStores, setMyStores] = useState([]);
  const [buildStage, setBuildStage] = useState(0);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  // the user's existing stores — for the name-uniqueness check + preview fallback
  useEffect(() => { if (loggedIn) api.myHostedSites().then((r) => setMyStores(r.sites || [])).catch(() => {}); }, [loggedIn]);

  // sources: load once, then pre-pick a few random ones (editable)
  useEffect(() => {
    if (step === "sources" && sources === null) {
      api.sources().then((r) => {
        const list = r.sources || [];
        setSources(list);
        const rnd = shuffle(list).slice(0, 5);
        setPicked(Object.fromEntries(rnd.map((s) => [s.id, true])));
      }).catch(() => setSources([]));
    }
  }, [step, sources]);

  const nameTaken = form.storeName.trim() && myStores.some((s) => (s.store_name || "").trim().toLowerCase() === form.storeName.trim().toLowerCase());
  const canNext = form.storeName.trim() && phoneVerified && !nameTaken;

  const demoSlug = DEMO_STORE || myStores[0]?.slug || "";
  const previewPw = !DEMO_STORE && myStores[0]?.preview_password;
  const layoutPreview = (id) => {
    if (!demoSlug) return null;
    let u = storeUrl(demoSlug); u += (u.includes("?") ? "&" : "?") + "preset=" + encodeURIComponent(id) + "&palette=default";
    if (previewPw) u += "&preview_pw=" + encodeURIComponent(previewPw);
    return u;
  };

  async function build() {
    setStep("building"); setBuildStage(0); setError("");
    const started = Date.now();
    const timer = setInterval(() => setBuildStage((s) => Math.min(s + 1, BUILD_STAGES.length - 1)), 900);
    try {
      const { site } = await api.createHostedSite(form.storeName.trim());
      const id = site.id;
      const social_urls = {};
      if (form.instagram.trim()) social_urls.instagram = form.instagram.trim();
      if (form.facebook.trim()) social_urls.facebook = form.facebook.trim();
      await api.saveHostedSiteSettings(id, {
        preset: layout, sections: [], social_urls,
        ...(form.email.trim() && { email: form.email.trim() }),
        ...(phone.trim() && { whatsapp: phone.trim(), phone: phone.trim() }),
      });
      const ids = Object.keys(picked).filter((k) => picked[k]);
      if (ids.length) await api.saveHostedSiteSources(id, ids);
      const mine = ((await api.myHostedSites()).sites || []).find((s) => s.id === id) || site;
      const wait = Math.max(0, 4200 - (Date.now() - started));
      setTimeout(() => { clearInterval(timer); setResult({ url: storeUrl(mine.slug), slug: mine.slug, password: mine.preview_password || "" }); setStep("done"); }, wait);
    } catch (e) {
      clearInterval(timer); setError(e.message || "Could not create the store."); setStep("details");
    }
  }

  const shareMsg = result ? `🛍️ Check out my new online store!\n${result.url}${result.password ? `\nPreview password: ${result.password}` : ""}` : "";
  const smsHref = result ? `sms:${(phone || "").replace(/[^\d+]/g, "")}?&body=${encodeURIComponent(shareMsg)}` : "#";

  return (
    <div onClick={onClose} style={overlay}>
      <div onClick={(e) => e.stopPropagation()} style={card}>
        <button onClick={onClose} aria-label="Close" style={xBtn}><X size={18} /></button>

        {!loggedIn ? (
          <Intro onPrimary={() => { onLogin?.(); onClose(); }} primaryLabel="Sign in to create my store" />
        ) : step === "intro" ? (
          <Intro onPrimary={() => setStep("details")} primaryLabel="Create my free store" />
        ) : step === "details" ? (
          <>
            <Head n={1} total={4} title="Tell us about your store" />
            {error && <div style={errBox}>{error}</div>}
            <Label t="Store name *">
              <input autoFocus style={{ ...input, borderColor: nameTaken ? "#e4b7b1" : "#d8dee8" }} value={form.storeName} onChange={(e) => set("storeName", e.target.value)} placeholder="e.g. Surat Watch House" />
              {nameTaken && <div style={{ color: "#b23a48", fontSize: 11.5, marginTop: 4 }}>You already have a store with this name — pick a different one.</div>}
            </Label>
            <Label t="Email"><input style={input} type="email" value={form.email} onChange={(e) => set("email", e.target.value)} placeholder="you@example.com" /></Label>
            <Label t="Instagram"><input style={input} value={form.instagram} onChange={(e) => set("instagram", e.target.value)} placeholder="@handle or link" /></Label>
            <Label t="Facebook"><input style={input} value={form.facebook} onChange={(e) => set("facebook", e.target.value)} placeholder="page link" /></Label>

            {/* mobile verification */}
            <div style={{ fontSize: 12, fontWeight: 600, color: "#42505f", marginBottom: 6 }}>Mobile number *</div>
            {phoneVerified ? (
              <div style={{ display: "flex", alignItems: "center", gap: 8, background: "#e7f6ec", color: "#14663a", borderRadius: 10, padding: "10px 12px", fontSize: 13.5, fontWeight: 600 }}>
                <Check size={16} /> Verified{phone ? `: ${phone}` : ""}
              </div>
            ) : (
              <div style={{ border: "1px solid #eef1f6", borderRadius: 10, padding: 12 }}>
                <p style={{ margin: "0 0 8px", fontSize: 12.5, color: "#6b7688" }}>Verify your mobile — we'll use it for your store & order alerts.</p>
                <PhoneVerify cta="Verify mobile" onAuthed={(r) => { setPhoneVerified(true); if (r?.user?.mobile) setPhone(r.user.mobile); }} />
                <div id="recaptcha-container" />
              </div>
            )}

            <button onClick={() => setStep("layout")} disabled={!canNext} style={{ ...primaryBtn, opacity: canNext ? 1 : 0.6 }}>Next: pick a layout <ArrowRight size={16} style={{ verticalAlign: "-3px" }} /></button>
          </>
        ) : step === "layout" ? (
          <>
            <Head n={2} total={4} title="Pick a layout" />
            {/* small live preview of the selected layout */}
            <div style={previewBox}>
              {layoutPreview(layout)
                ? <iframe title="Layout preview" src={layoutPreview(layout)} loading="lazy" scrolling="no" tabIndex={-1} style={previewFrame} />
                : <div style={{ color: "#9aa3b2", fontSize: 12, textAlign: "center", padding: "30px 10px" }}>Preview appears once a demo store is available.</div>}
            </div>
            <div style={layoutGrid}>
              {LAYOUTS.map((l) => (
                <button key={l.id} onClick={() => setLayout(l.id)} style={{ ...layoutCard, borderColor: layout === l.id ? "#34C08A" : "#e6e9f0", background: layout === l.id ? "#f1fbf6" : "#fff" }}>
                  <div style={{ fontWeight: 700, fontSize: 13 }}>{l.name}{l.id === "drip" ? " · default" : ""}</div>
                  <div style={{ fontSize: 11, color: "#6b7688" }}>{l.tag}</div>
                  {layout === l.id && <Check size={14} color="#34C08A" style={{ position: "absolute", top: 7, right: 7 }} />}
                </button>
              ))}
            </div>
            <div style={rowBtns}>
              <button onClick={() => setStep("details")} style={ghostBtn}>Back</button>
              <button onClick={() => setStep("sources")} style={{ ...primaryBtn, flex: 1, marginTop: 0 }}>Next: wholesalers <ArrowRight size={16} style={{ verticalAlign: "-3px" }} /></button>
            </div>
          </>
        ) : step === "sources" ? (
          <>
            <Head n={3} total={4} title="Add wholesalers (sources)" />
            <p style={{ fontSize: 12.5, color: "#6b7688", margin: "0 0 10px" }}>We've picked a few popular wholesalers to stock your store — change them anytime, or skip and choose yourself later.</p>
            <input style={input} value={srcQuery} onChange={(e) => setSrcQuery(e.target.value)} placeholder="Search wholesalers…" />
            <div style={srcList}>
              {sources === null ? <div style={{ color: "#9aa3b2", fontSize: 13, padding: 14 }}>Loading…</div>
                : sources.filter((s) => !srcQuery.trim() || s.name.toLowerCase().includes(srcQuery.trim().toLowerCase())).slice(0, 60).map((s) => (
                  <label key={s.id} style={srcRow}>
                    <input type="checkbox" checked={!!picked[s.id]} onChange={() => setPicked((p) => ({ ...p, [s.id]: !p[s.id] }))} style={{ width: 16, height: 16, accentColor: "#17160F" }} />
                    <span style={{ fontSize: 13 }}>{s.name} <span style={{ color: "#9aa3b2", fontSize: 11.5 }}>({s.category})</span></span>
                  </label>
                ))}
            </div>
            <div style={rowBtns}>
              <button onClick={() => setStep("layout")} style={ghostBtn}>Back</button>
              <button onClick={() => { setPicked({}); build(); }} style={ghostBtn}>Skip</button>
              <button onClick={build} style={{ ...primaryBtn, flex: 1, marginTop: 0 }}>Create my store →</button>
            </div>
          </>
        ) : step === "building" ? (
          <div style={{ textAlign: "center", padding: "20px 0" }}>
            <div className="spin" style={spinner} />
            <h2 style={{ fontSize: 19, fontWeight: 800, margin: "18px 0 6px" }}>Building your store…</h2>
            <p style={{ fontSize: 13.5, color: "#42505f", minHeight: 20 }}>{BUILD_STAGES[buildStage]}</p>
            <div style={{ display: "flex", gap: 5, justifyContent: "center", marginTop: 12 }}>
              {BUILD_STAGES.map((_, i) => <span key={i} style={{ width: 7, height: 7, borderRadius: 999, background: i <= buildStage ? "#34C08A" : "#e6e9f0" }} />)}
            </div>
            <style>{`@keyframes spin{to{transform:rotate(360deg)}}.spin{animation:spin .9s linear infinite}`}</style>
          </div>
        ) : (
          <>
            <div style={{ width: 44, height: 44, borderRadius: 12, background: "#e7f6ec", display: "grid", placeItems: "center", marginBottom: 12 }}><Check size={24} color="#14663a" /></div>
            <h2 style={{ fontSize: 20, fontWeight: 800, margin: "0 0 6px" }}>Your store is ready! 🎉</h2>
            <p style={{ fontSize: 13.5, color: "#6b7688", margin: "0 0 14px" }}>Share the preview link + password below. Add more products and publish it for real from the manager.</p>
            <div style={detailBox}>
              <Field label="Store link" value={result.url} />
              {result.password && <Field label="Preview password" value={result.password} />}
            </div>
            <div style={{ display: "flex", gap: 10, marginTop: 14 }}>
              <a href={waHref(shareMsg)} target="_blank" rel="noreferrer" style={{ ...waBtn, flex: 1, marginTop: 0 }}><MessageCircle size={17} /> WhatsApp</a>
              <a href={smsHref} style={{ ...smsBtn, flex: 1 }}><Smartphone size={17} /> SMS</a>
            </div>
            <div style={{ background: "#fff6ed", border: "1px solid #f0d6b8", color: "#8a5a1a", borderRadius: 10, padding: "10px 12px", fontSize: 12.5, marginTop: 12, lineHeight: 1.45 }}>
              💡 Add the rest — logo, more products, payment (UPI/COD), delivery & policies, and your custom domain — anytime from <b>Manage my store</b>.
            </div>
            <button onClick={() => { onManageStore?.(); onClose(); }} style={primaryBtn}>Manage my store →</button>
          </>
        )}

        {step !== "building" && step !== "done" && (
          <a href={waHref("Hi, I want help setting up my Kartify online store.")} target="_blank" rel="noreferrer" style={waBtn}><MessageCircle size={17} /> Chat with us on WhatsApp</a>
        )}
      </div>
    </div>
  );
}

function Intro({ onPrimary, primaryLabel }) {
  return (
    <>
      <div style={{ width: 44, height: 44, borderRadius: 12, background: "#34C08A", display: "grid", placeItems: "center", marginBottom: 12 }}><Store size={22} color="#17160F" /></div>
      <h2 style={{ fontSize: 20, fontWeight: 800, margin: "0 0 6px" }}>Your own online store</h2>
      <p style={{ color: "#6b7688", fontSize: 13.5, margin: "0 0 14px" }}>Turn the catalogue into a store customers can buy from — your brand, your domain, your prices.</p>
      <ul style={{ margin: "0 0 16px", padding: 0, listStyle: "none", fontSize: 13.5, color: "#42505f" }}>
        {["Your branding + custom domain (yourstore.thekartify.com)", "Products auto-synced from the catalogue", "Take orders, payments (UPI/COD) & track shipments", "Manage everything from this portal"].map((t, i) => (
          <li key={i} style={{ display: "flex", gap: 8, padding: "3px 0" }}><Check size={16} color="#34C08A" style={{ flexShrink: 0, marginTop: 1 }} /> {t}</li>
        ))}
      </ul>
      <button onClick={onPrimary} style={primaryBtn}>{primaryLabel}</button>
    </>
  );
}

function Head({ n, total, title }) {
  return (
    <>
      <div style={{ fontSize: 11, fontWeight: 700, color: "#34C08A", letterSpacing: ".08em", textTransform: "uppercase", marginBottom: 4 }}>Step {n} of {total}</div>
      <h2 style={{ fontSize: 19, fontWeight: 800, margin: "0 0 14px" }}>{title}</h2>
    </>
  );
}
const Label = ({ t, children }) => <label style={{ display: "block", fontSize: 12, fontWeight: 600, color: "#42505f", marginBottom: 10 }}>{t}<div style={{ marginTop: 5 }}>{children}</div></label>;

function Field({ label, value }) {
  const [copied, setCopied] = useState(false);
  const copy = () => { try { navigator.clipboard.writeText(value); setCopied(true); setTimeout(() => setCopied(false), 1400); } catch { /* ignore */ } };
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 0" }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 11, color: "#9aa3b2" }}>{label}</div>
        <div style={{ fontSize: 13.5, fontWeight: 600, wordBreak: "break-all" }}>{value}</div>
      </div>
      <button onClick={copy} title="Copy" style={{ background: "none", border: "1px solid #e6e9f0", borderRadius: 8, padding: "6px 8px", cursor: "pointer", color: copied ? "#14663a" : "#6b7688", fontSize: 11, display: "flex", alignItems: "center", gap: 4 }}>
        {copied ? <Check size={13} /> : <Copy size={13} />}{copied ? "Copied" : "Copy"}
      </button>
    </div>
  );
}

const bar = { position: "fixed", left: "50%", transform: "translateX(-50%)", bottom: 14, zIndex: 40, width: "min(760px, calc(100% - 24px))", display: "flex", alignItems: "center", gap: 12, background: "#17160F", color: "#fff", borderRadius: 12, padding: "10px 12px 10px 16px", boxShadow: "0 8px 28px rgba(15,23,38,0.28)" };
const knowBtn = { marginLeft: "auto", flexShrink: 0, background: "#34C08A", color: "#17160F", border: "none", borderRadius: 999, padding: "8px 16px", fontSize: 13, fontWeight: 800, cursor: "pointer" };
const closeBtn = { flexShrink: 0, background: "none", border: "none", color: "#c4ccd8", cursor: "pointer", display: "flex", padding: 4 };
const overlay = { position: "fixed", inset: 0, background: "rgba(14,23,38,0.55)", display: "grid", placeItems: "center", zIndex: 1000, padding: 16 };
const card = { background: "#fff", borderRadius: 16, padding: 24, width: "100%", maxWidth: 440, maxHeight: "90vh", overflowY: "auto", position: "relative" };
const xBtn = { position: "absolute", top: 12, right: 12, background: "none", border: "none", cursor: "pointer", color: "#9aa3b2", zIndex: 1 };
const input = { width: "100%", boxSizing: "border-box", padding: "10px 12px", border: "1px solid #d8dee8", borderRadius: 10, fontSize: 14, outline: "none" };
const primaryBtn = { width: "100%", marginTop: 14, background: "#34C08A", color: "#17160F", border: "none", borderRadius: 10, padding: "12px 14px", fontWeight: 800, fontSize: 14, cursor: "pointer" };
const ghostBtn = { background: "#fff", color: "#42505f", border: "1px solid #d8dee8", borderRadius: 10, padding: "11px 14px", fontWeight: 600, fontSize: 13.5, cursor: "pointer" };
const rowBtns = { display: "flex", gap: 8, marginTop: 14, alignItems: "center" };
const waBtn = { display: "flex", alignItems: "center", justifyContent: "center", gap: 8, width: "100%", boxSizing: "border-box", marginTop: 10, background: "#25D366", color: "#07321c", borderRadius: 10, padding: "11px 14px", fontWeight: 700, fontSize: 13.5, textDecoration: "none" };
const smsBtn = { display: "flex", alignItems: "center", justifyContent: "center", gap: 8, boxSizing: "border-box", background: "#17160F", color: "#fff", borderRadius: 10, padding: "11px 14px", fontWeight: 700, fontSize: 13.5, textDecoration: "none" };
const errBox = { background: "#fdecec", color: "#b23a48", padding: "8px 11px", borderRadius: 8, fontSize: 12.5, marginBottom: 10 };
const layoutGrid = { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 10 };
const layoutCard = { position: "relative", textAlign: "left", border: "1px solid #e6e9f0", borderRadius: 10, padding: "9px 11px", cursor: "pointer" };
const previewBox = { height: 210, borderRadius: 12, border: "1px solid #e6e9f0", overflow: "hidden", background: "#f4f5f8", display: "grid", placeItems: "center" };
const previewFrame = { width: "166%", height: "126%", border: 0, transform: "scale(0.6)", transformOrigin: "top left", pointerEvents: "none" };
const srcList = { marginTop: 8, maxHeight: 220, overflowY: "auto", border: "1px solid #eef1f6", borderRadius: 10 };
const srcRow = { display: "flex", alignItems: "center", gap: 9, padding: "8px 10px", borderBottom: "1px solid #f3f5f9", cursor: "pointer" };
const spinner = { width: 46, height: 46, borderRadius: "50%", border: "4px solid #e6e9f0", borderTopColor: "#34C08A", margin: "0 auto" };
const detailBox = { border: "1px solid #e6e9f0", borderRadius: 12, padding: "4px 14px", background: "#fbfcfe" };

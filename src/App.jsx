import React, { useEffect, useState, useRef } from "react";
import {
  LayoutDashboard, Globe, Tags, PlusCircle, Plug, Inbox, ShieldCheck, Users,
  Megaphone, ScrollText, BarChart3, Search, Store, Receipt, LogOut, KeyRound, Database,
  Mail, CreditCard, LayoutTemplate, ClipboardList, Bell, Menu, LayoutGrid, Smartphone, MessageCircle, Tag, Archive,
} from "lucide-react";
import { api, getToken, setToken } from "./api.js";
import { C, Stub, useIsMobile } from "./ui.jsx";
import Login from "./screens/Login.jsx";
import Dashboard from "./screens/Dashboard.jsx";
import MySites from "./screens/MySites.jsx";
import RequestSite from "./screens/RequestSite.jsx";
import PluginSetup from "./screens/PluginSetup.jsx";
import AdminSources from "./screens/AdminSources.jsx";
import AdminQueue from "./screens/AdminQueue.jsx";
import AdminEnrollments from "./screens/AdminEnrollments.jsx";
import Billing from "./screens/Billing.jsx";
import AdminClients from "./screens/AdminClients.jsx";
import AdminEmailSettings from "./screens/AdminEmailSettings.jsx";
import AdminPaymentSettings from "./screens/AdminPaymentSettings.jsx";
import MyStorefronts from "./screens/MyStorefronts.jsx";
import MyOrders from "./screens/MyOrders.jsx";
import CatalogueSearch from "./screens/CatalogueSearch.jsx";
import SearchLanding from "./screens/SearchLanding.jsx";
import Notifications, { lastSeen } from "./screens/Notifications.jsx";
import BrandMapping from "./screens/BrandMapping.jsx";
import AdminHostedSites from "./screens/AdminHostedSites.jsx";
import AdminOrders from "./screens/AdminOrders.jsx";
import AdminPlans from "./screens/AdminPlans.jsx";
import AdminAnalytics from "./screens/AdminAnalytics.jsx";
import AdminBilling from "./screens/AdminBilling.jsx";
import Wholesale from "./screens/Wholesale.jsx";
import AdminWholesalers from "./screens/AdminWholesalers.jsx";
import Wallet from "./screens/Wallet.jsx";
import AdminShipments from "./screens/AdminShipments.jsx";
import AdminWallet from "./screens/AdminWallet.jsx";
import AdminLogs from "./screens/AdminLogs.jsx";
import AdminArchive from "./screens/AdminArchive.jsx";
import AdminWhatsApp from "./screens/AdminWhatsApp.jsx";
import AskOnWhatsApp from "./components/AskOnWhatsApp.jsx";
import AdminMobiles from "./screens/AdminMobiles.jsx";
import LayoutGallery from "./screens/LayoutGallery.jsx";
import Pricing from "./screens/Pricing.jsx";
import WelcomeTour from "./Tour.jsx";

// Wholesale-seller feature (vendors listing their own products) is parked for now
// — flip to true to bring it back. Platform payments / wallet / shipments stay on.
const WHOLESALE_ENABLED = false;

const clientNav = [
  ["dashboard", "Home", LayoutDashboard],
  ["storefront", "My online store", LayoutTemplate],
  ["layouts", "Store layouts", LayoutGrid],
  ["orders", "Orders", ClipboardList],
  ["request", "Request new source", PlusCircle],
  ["search", "Browse products", Search],
  ["sites", "WordPress plugin", Globe],
  ["plugin", "Set up plugin", Plug],
  ["wholesale", "Sell wholesale", Store],
  ["wallet", "Wallet", CreditCard],
  ["pricing", "Pricing", Tag],
  ["billing", "Billing", Receipt],
  ["notifications", "Notifications", Bell],
  // Hidden until built: "analytics" (per-store analytics live on each store),
  // "promote" (ad marketplace), "wholesale" (wholesale listings).
];
const adminNav = [
  ["queue", "Approvals", Inbox],
  ["analytics", "Analytics", BarChart3],
  ["hostedSites", "Online stores", LayoutTemplate],
  ["hostedOrders", "Store orders", ClipboardList],
  ["plans", "Plans", Receipt],
  ["adminWallet", "Wallet", CreditCard],
  ["billingAdmin", "Billing", CreditCard],
  ...(WHOLESALE_ENABLED ? [["wholesalers", "Wholesale", Store]] : []),
  ["shipments", "Shipments", ClipboardList],
  ["users", "Clients", Users],
  ["mobiles", "Mobile numbers", Smartphone],
  ["sources", "Product sources", Database],
  ["archive", "Archive & cleanup", Archive],
  ["brandMap", "Brand names", Tags],
  ["enrollAdmin", "Plugin sign-ups", ShieldCheck],
  ["email", "Email settings", Mail],
  ["payments", "Payments", CreditCard],
  ["whatsapp", "WhatsApp bot", MessageCircle],
  ["logs", "Logs", ScrollText],
  ["notifications", "Notifications", Bell],
  // Hidden until built: "announce" (announcements), "audit" (audit-log viewer).
];

function ComingSoon({ title, note }) {
  return (
    <div style={{ maxWidth: 520, margin: "60px auto", textAlign: "center", padding: "0 16px" }}>
      <div style={{ width: 60, height: 60, borderRadius: 16, background: "#eef1f6", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 18px" }}>
        <Store size={28} color="#6b7688" />
      </div>
      <h1 style={{ fontSize: 22, fontWeight: 800, marginBottom: 8 }}>{title}</h1>
      <div style={{ display: "inline-block", fontSize: 11.5, fontWeight: 700, letterSpacing: ".08em", textTransform: "uppercase", color: "#8a6100", background: "#fff6e5", border: "1px solid #f0d98a", borderRadius: 999, padding: "4px 12px", marginBottom: 14 }}>Coming soon</div>
      <p style={{ fontSize: 14, color: "#6b7688", lineHeight: 1.6 }}>{note}</p>
    </div>
  );
}

export default function App() {
  const [user, setUser] = useState(null);
  const [booting, setBooting] = useState(true);
  const [nav, setNav] = useState("dashboard");
  const [showLogin, setShowLogin] = useState(false);
  const [unread, setUnread] = useState(0);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [adminView, setAdminView] = useState("admin"); // admins can switch to the client portal
  const mobile = useIsMobile();

  // unread notification count (vs the client-side last-seen timestamp)
  useEffect(() => {
    if (!user) return;
    api.notifications().then((r) => {
      const seen = lastSeen();
      setUnread((r.notifications || []).filter((n) => !seen || new Date(n.created_at) > new Date(seen)).length);
    }).catch(() => {});
  }, [user]);
  useEffect(() => { if (nav === "notifications") setUnread(0); }, [nav]);

  // Meta Pixel: the base snippet in index.html fires the first PageView on load;
  // this re-fires one on each in-app navigation so the SPA journey is tracked.
  const fbqNavReady = useRef(false);
  useEffect(() => {
    if (!fbqNavReady.current) { fbqNavReady.current = true; return; }
    if (typeof window !== "undefined" && window.fbq) window.fbq("track", "PageView");
  }, [nav]);

  // restore session from a stored token
  useEffect(() => {
    if (!getToken()) { setBooting(false); return; }
    api.me()
      .then((r) => { const u = r.user || r; setUser(u); setAdminView("admin"); setNav(u.role === "admin" ? "queue" : "dashboard"); })
      .catch(() => setToken(""))
      .finally(() => setBooting(false));
  }, []);

  if (booting) return <div style={{ minHeight: "100vh", background: C.ink }} />;
  // Logged-out entry point is the public catalogue search; "Sign in" swaps to Login.
  if (!user) {
    const onAuthed = (u) => { setUser(u); setShowLogin(false); setAdminView("admin"); setNav(u.role === "admin" ? "queue" : "dashboard"); };
    return showLogin
      ? <Login onLogin={onAuthed} onBack={() => setShowLogin(false)} />
      : <>
          <SearchLanding onSignedIn={onAuthed} onSignIn={() => setShowLogin(true)} />
          <AskOnWhatsApp context="I want to know about starting my own online store." />
        </>;
  }

  const role = user.role === "admin" ? "admin" : "client";
  const isAdmin = role === "admin";
  const view = isAdmin ? adminView : "client";   // an admin can toggle to the client portal
  const items = view === "admin" ? adminNav : clientNav;

  function signOut() { setToken(""); setUser(null); }
  function toggleView() {
    const next = view === "admin" ? "client" : "admin";
    setAdminView(next);
    setNav(next === "admin" ? "queue" : "dashboard");
    setDrawerOpen(false);
  }

  function render() {
    if (view === "client") {
      switch (nav) {
        case "dashboard": return <Dashboard me={user} />;
        case "sites": return <MySites />;
        case "storefront": return <MyStorefronts />;
        case "layouts": return <LayoutGallery onCreated={() => setNav("storefront")} />;
        case "orders": return <MyOrders />;
        case "request": return <RequestSite />;
        case "plugin": return <PluginSetup />;
        case "search": return <CatalogueSearch user={user} onManageStore={() => setNav("storefront")} />;
        case "billing": return <Billing />;
        case "pricing": return <Pricing />;
        case "wholesale": return WHOLESALE_ENABLED ? <Wholesale /> : <ComingSoon title="Sell wholesale" note="List your own products for other stores to sell. We're putting the finishing touches on this — it'll be here soon." />;
        case "wallet": return <Wallet />;
        case "notifications": return <Notifications />;
        default: return null;
      }
    }
    switch (nav) {
      case "queue": return <AdminQueue />;
      case "analytics": return <AdminAnalytics />;
      case "sources": return <AdminSources />;
      case "archive": return <AdminArchive />;
      case "enrollAdmin": return <AdminEnrollments />;
      case "brandMap": return <BrandMapping />;
      case "hostedSites": return <AdminHostedSites />;
      case "hostedOrders": return <AdminOrders />;
      case "plans": return <AdminPlans />;
      case "adminWallet": return <AdminWallet />;
      case "billingAdmin": return <AdminBilling />;
      case "wholesalers": return WHOLESALE_ENABLED ? <AdminWholesalers /> : <ComingSoon title="Wholesale" note="Supplier onboarding is coming soon." />;
      case "shipments": return <AdminShipments />;
      case "users": return <AdminClients />;
      case "mobiles": return <AdminMobiles />;
      case "email": return <AdminEmailSettings />;
      case "payments": return <AdminPaymentSettings />;
      case "whatsapp": return <AdminWhatsApp />;
      case "logs": return <AdminLogs />;
      case "notifications": return <Notifications />;
      default: return null;
    }
  }

  const goTo = (key) => { setNav(key); setDrawerOpen(false); };

  const sidebar = (
    // desktop: fill the viewport (and grow with content) via minHeight — a plain
    // height:100% collapses because the flex parent only has min-height. mobile:
    // the fixed drawer wrapper is a definite 100vh, so height:100% is right there.
    <aside style={{ width: 244, background: C.ink, color: C.text, padding: "22px 14px", display: "flex", flexDirection: "column", flexShrink: 0, boxSizing: "border-box", ...(mobile ? { height: "100%" } : { minHeight: "100vh" }) }}>
      <div style={{ display: "flex", alignItems: "center", gap: 9, padding: "0 6px" }}>
        <div style={{ width: 30, height: 30, borderRadius: 8, background: C.lime, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <KeyRound size={17} color={C.ink} />
        </div>
        <strong style={{ fontSize: 15.5 }}>Kartify</strong>
      </div>

      <nav className="no-scrollbar" style={{ marginTop: 24, display: "flex", flexDirection: "column", gap: 3, overflowY: "auto", flex: "1 1 auto", minHeight: 0, scrollbarWidth: "none", msOverflowStyle: "none" }}>
        {items.map(([key, label, Icon]) => {
          const on = nav === key;
          return (
            <button key={key} onClick={() => goTo(key)}
              style={{ display: "flex", alignItems: "center", gap: 11, padding: "11px 12px", borderRadius: 10, border: "none", cursor: "pointer", textAlign: "left", fontSize: 14, fontWeight: on ? 600 : 500, background: on ? C.surface2 : "transparent", color: on ? "#fff" : C.dim, borderLeft: on ? `2px solid ${C.lime}` : "2px solid transparent" }}>
              <Icon size={16} color={on ? C.lime : C.dim} /> {label}
              {key === "notifications" && unread > 0 && (
                <span style={{ marginLeft: "auto", background: C.lime, color: C.ink, fontSize: 11, fontWeight: 800, minWidth: 18, height: 18, borderRadius: 999, display: "flex", alignItems: "center", justifyContent: "center", padding: "0 5px" }}>{unread}</span>
              )}
            </button>
          );
        })}
      </nav>

      <div style={{ marginTop: "auto", paddingTop: 14, borderTop: `1px solid ${C.line}` }}>
        {isAdmin && (
          <button onClick={toggleView}
            style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, width: "100%", boxSizing: "border-box", background: view === "admin" ? "transparent" : C.lime, color: view === "admin" ? C.text : C.ink, border: `1px solid ${view === "admin" ? C.line : C.lime}`, borderRadius: 10, padding: "9px 12px", fontSize: 13, fontWeight: 700, cursor: "pointer", marginBottom: 12 }}>
            {view === "admin" ? "View client portal →" : "← Back to admin panel"}
          </button>
        )}
        <div style={{ fontSize: 12, color: C.dim, padding: "0 6px 10px" }}>
          {user.email} · <span style={{ color: role === "admin" ? C.lime : C.sky }}>{role}{isAdmin && view === "client" ? " · client view" : ""}</span>
        </div>
        <button onClick={signOut} style={{ display: "flex", alignItems: "center", gap: 10, background: "none", border: "none", color: C.dim, cursor: "pointer", fontSize: 13, padding: "0 6px" }}>
          <LogOut size={16} /> Sign out
        </button>
      </div>
    </aside>
  );

  return (
    <div style={{ background: C.paper, minHeight: "100vh", color: "#1b2230", fontFamily: "ui-sans-serif, system-ui, sans-serif" }}>
      {mobile ? (
        <>
          {/* sticky mobile top bar with a hamburger */}
          <header style={{ position: "sticky", top: 0, zIndex: 30, display: "flex", alignItems: "center", gap: 10, background: C.ink, color: "#fff", padding: "10px 14px" }}>
            <button onClick={() => setDrawerOpen(true)} aria-label="Menu" style={{ background: "none", border: "none", color: "#fff", cursor: "pointer", display: "flex", padding: 4 }}>
              <Menu size={22} />
            </button>
            <div style={{ width: 24, height: 24, borderRadius: 6, background: C.lime, display: "grid", placeItems: "center" }}><KeyRound size={14} color={C.ink} /></div>
            <strong style={{ fontSize: 15 }}>Kartify</strong>
            {unread > 0 && (
              <button onClick={() => goTo("notifications")} style={{ marginLeft: "auto", position: "relative", background: "none", border: "none", color: "#fff", cursor: "pointer", display: "flex" }}>
                <Bell size={20} />
                <span style={{ position: "absolute", top: -4, right: -4, background: C.lime, color: C.ink, fontSize: 9, fontWeight: 800, minWidth: 15, height: 15, borderRadius: 999, display: "grid", placeItems: "center" }}>{unread}</span>
              </button>
            )}
          </header>

          {/* slide-in drawer + backdrop */}
          {drawerOpen && <div onClick={() => setDrawerOpen(false)} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.45)", zIndex: 40 }} />}
          <div style={{ position: "fixed", top: 0, bottom: 0, left: 0, width: 260, maxWidth: "82vw", zIndex: 50, transform: drawerOpen ? "translateX(0)" : "translateX(-100%)", transition: "transform 0.22s ease" }}>
            {sidebar}
          </div>

          <main style={{ minWidth: 0, padding: "16px 14px 90px" }}>
            {render()}
          </main>
        </>
      ) : (
        <div style={{ display: "flex", height: "100vh", overflow: "hidden" }}>
          {sidebar}
          <main style={{ flex: 1, minWidth: 0, padding: "26px 32px", height: "100vh", overflowY: "auto", boxSizing: "border-box" }}>
            {render()}
          </main>
        </div>
      )}
      {role === "client" && !user.email && <CompleteProfileGate user={user} onDone={setUser} />}
      {role === "client" && user.email && <ProSetupPopup />}
      {role === "client" && <WelcomeTour setNav={setNav} />}
      {role === "client" && <AskOnWhatsApp user={user} context="I need help with my store." align="right" />}
    </div>
  );
}

// Every client must have a name + email on file. Mobile-OTP signups arrive with
// neither, so this is a BLOCKING gate (can't be dismissed) shown until the
// profile is complete — an OTP account isn't usable without details. Password
// stays optional (they can still sign in with OTP).
function CompleteProfileGate({ user, onDone }) {
  const [name, setName] = useState(user?.name || "");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const emailOk = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim());
  const canSave = name.trim() && emailOk && !busy;
  const fld = { width: "100%", boxSizing: "border-box", padding: "10px 12px", borderRadius: 8, border: "1px solid #3A382E", background: "#201F18", color: "#fff", fontSize: 13.5, marginBottom: 10 };
  async function save() {
    if (!canSave) return;
    setBusy(true); setErr("");
    try { const r = await api.completeProfile({ name: name.trim(), email: email.trim(), password: password || undefined }); onDone(r.user); }
    catch (e) { setErr(e.message); setBusy(false); }
  }
  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 2000, background: "rgba(8,12,20,0.72)", display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }}>
      <div style={{ width: "min(380px,100%)", background: "#17160F", color: "#fff", borderRadius: 16, padding: 22, border: `1px solid ${C.lime}`, boxShadow: "0 20px 60px rgba(0,0,0,0.4)" }}>
        <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 6 }}>Finish setting up your account</div>
        <div style={{ fontSize: 12.5, color: "#c3ccd8", marginBottom: 14 }}>Your mobile is verified. Add your name and email to continue — we use them for order updates, invoices and receipts.</div>
        {err && <div style={{ fontSize: 12, color: "#ffb3b3", marginBottom: 10 }}>{err}</div>}
        <input autoComplete="name" placeholder="Your name" value={name} onChange={(e) => setName(e.target.value)} style={fld} />
        <input type="email" autoComplete="email" placeholder="you@email.com" value={email} onChange={(e) => setEmail(e.target.value)} style={fld} />
        <input type="password" autoComplete="new-password" placeholder="Set a password (optional)" value={password} onChange={(e) => setPassword(e.target.value)} style={fld} />
        <button onClick={save} disabled={!canSave} style={{ width: "100%", background: C.lime, color: "#17160F", border: "none", borderRadius: 8, padding: "10px 12px", fontWeight: 700, cursor: canSave ? "pointer" : "default", fontSize: 14, opacity: canSave ? 1 : 0.6 }}>
          {busy ? "Saving…" : "Save & continue"}
        </button>
      </div>
    </div>
  );
}

// Bottom-right upsell: have the platform team set up the store for ₹499. One tap
// pings the team; dismissal is remembered so it doesn't nag.
function ProSetupPopup() {
  const [closed, setClosed] = useState(() => {
    try { return localStorage.getItem("spp_prosetup_dismissed") === "1"; } catch { return false; }
  });
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  if (closed) return null;
  function dismiss() {
    try { localStorage.setItem("spp_prosetup_dismissed", "1"); } catch { /* ignore */ }
    setClosed(true);
  }
  async function send() {
    setBusy(true);
    try { await api.requestProSetup(""); setSent(true); }
    catch { setSent(true); } // best-effort; still thank the user
    finally { setBusy(false); }
  }
  return (
    <div style={{
      position: "fixed", right: 20, bottom: 20, zIndex: 1000, width: 300,
      background: "#17160F", color: "#fff", borderRadius: 14, padding: 16,
      boxShadow: "0 12px 40px rgba(0,0,0,0.28)", border: `1px solid ${C.lime}`,
    }}>
      <button onClick={dismiss} aria-label="Close" style={{ position: "absolute", top: 8, right: 10, background: "none", border: "none", color: "#8a93a3", fontSize: 18, cursor: "pointer", lineHeight: 1 }}>×</button>
      {sent ? (
        <div style={{ fontSize: 13.5, paddingRight: 8 }}>
          🎉 Thanks! Our team will reach out to you shortly to set up your store.
          <div style={{ marginTop: 12 }}>
            <button onClick={dismiss} style={{ background: C.lime, color: "#17160F", border: "none", borderRadius: 8, padding: "7px 12px", fontWeight: 700, cursor: "pointer", fontSize: 13 }}>Got it</button>
          </div>
        </div>
      ) : (
        <>
          <div style={{ fontWeight: 700, fontSize: 14.5, marginBottom: 6, paddingRight: 14 }}>Want us to set up your store?</div>
          <div style={{ fontSize: 12.5, color: "#c3ccd8", marginBottom: 12 }}>
            Our professional team will build your storefront for you — branding, products and go-live. Just <strong style={{ color: "#fff" }}>₹499</strong>.
          </div>
          <button onClick={send} disabled={busy} style={{ width: "100%", background: C.lime, color: "#17160F", border: "none", borderRadius: 8, padding: "9px 12px", fontWeight: 700, cursor: "pointer", fontSize: 13.5, opacity: busy ? 0.6 : 1 }}>
            {busy ? "Sending…" : "Yes, set it up for me"}
          </button>
        </>
      )}
    </div>
  );
}

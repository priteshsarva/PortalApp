// Audience analytics — WHO visited: every visitor (new / returning), every
// logged-in user (with what they bought), and a map of where they are. Click any
// visitor or user to replay all of their sessions click-by-click.
// Fed fetchers so the admin (all stores or one) and the vendor reuse it.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { inr, num, Stat } from "./AnalyticsView.jsx";
import SessionExplorer from "./SessionExplorer.jsx";

const ago = (t) => {
  if (!t) return "—";
  const s = Math.max(0, (Date.now() - new Date(t).getTime()) / 1000);
  if (s < 90) return "just now";
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return new Date(t).toLocaleDateString([], { day: "numeric", month: "short" });
};
const place = (r) => [r.city, r.region, r.country].filter(Boolean).join(", ") || "—";
const DEVICE = { mobile: "📱", tablet: "📱", desktop: "💻" };
const pill = (on) => ({
  border: on ? "1px solid #17160F" : "1px solid #d4d9e3", background: on ? "#17160F" : "#fff", color: on ? "#fff" : "#42505f",
  padding: "5px 12px", borderRadius: 999, fontSize: 12, cursor: "pointer",
});
const rowBtn = { width: "100%", display: "grid", gap: 10, alignItems: "center", textAlign: "left", border: "none", background: "none", padding: "10px 12px", cursor: "pointer" };
const muted = { fontSize: 12, color: "#6b7688", whiteSpace: "nowrap" };
const note = { fontSize: 12.5, color: "#9aa3b2" };

// siteId: one store, or null for every store combined (rows then carry their own
// enrollment_id, used to open that visitor's sessions).
export default function AudiencePanel({ siteId, range, fetchAudience, fetchSessions, fetchSession }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [tab, setTab] = useState("visitors");
  const [open, setOpen] = useState(null); // row key whose sessions are expanded

  useEffect(() => {
    setData(null); setError(null); setOpen(null);
    fetchAudience(siteId, range).then(setData).catch(setError);
  }, [siteId, range.from, range.to]); // eslint-disable-line react-hooks/exhaustive-deps

  if (error) return <div style={{ ...note, color: "#c4505f" }}>Couldn't load audience: {error.message}</div>;
  if (!data) return <div style={note}>Loading audience…</div>;
  if (data.needs_migration) return (
    <div style={{ fontSize: 12.5, color: "#8a6d2f", background: "#fff7e6", border: "1px solid #f0d9a8", borderRadius: 8, padding: "10px 12px" }}>
      Visitor, user and map analytics need one database update: run <code>portal/analytics_visitors.sql</code> in the Supabase SQL editor. Nothing else is affected until then.
    </div>
  );

  const k = data.kpis || {};
  const allStores = !siteId;
  const sessionsFor = (row, filter) => (
    <div style={{ borderTop: "1px solid #eef1f6", padding: "10px 12px 12px", background: "#fafbfd" }}>
      <SessionExplorer siteId={siteId || row.enrollment_id} range={{ ...range, ...filter }} fetchSessions={fetchSessions} fetchSession={fetchSession} />
    </div>
  );

  return (
    <div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))", gap: 8, marginBottom: 14 }}>
        <Stat label="Visitors" value={num(k.visitors)} sub="unique people" />
        <Stat label="New" value={num(k.new_visitors)} sub="first visit in this range" />
        <Stat label="Returning" value={num(k.returning_visitors)} sub="came back" />
        <Stat label="Logged-in users" value={num(k.users)} sub="with an account" />
        <Stat label="Devices" value={(k.devices || []).slice(0, 2).map((d) => `${DEVICE[d.device] || "•"} ${num(d.visitors)}`).join("  ") || "—"} sub="mobile / desktop" />
      </div>

      <div style={{ display: "flex", gap: 6, marginBottom: 12, flexWrap: "wrap" }}>
        <button style={pill(tab === "visitors")} onClick={() => { setTab("visitors"); setOpen(null); }}>Visitors ({num(data.visitors.length)})</button>
        <button style={pill(tab === "users")} onClick={() => { setTab("users"); setOpen(null); }}>Users ({num(data.users.length)})</button>
        <button style={pill(tab === "map")} onClick={() => { setTab("map"); setOpen(null); }}>Map ({num(data.geo.length)} places)</button>
      </div>

      {tab === "visitors" && (data.visitors.length === 0 ? <div style={note}>No visitors in this range.</div> : (
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          {data.visitors.map((v) => {
            const key = `${v.enrollment_id}:${v.vkey}`;
            const who = v.customer_name || v.customer_email || `Visitor ${String(v.vkey).slice(0, 6)}`;
            return (
              <div key={key} style={{ border: "1px solid #eef1f6", borderRadius: 10, background: "#fff", overflow: "hidden" }}>
                <button style={{ ...rowBtn, gridTemplateColumns: "minmax(0,1.4fr) minmax(0,1fr) auto auto auto" }} onClick={() => setOpen(open === key ? null : key)}>
                  <span style={{ fontSize: 12.5, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    <span style={{ fontWeight: 600 }}>{DEVICE[v.device] || ""} {who}</span>
                    {v.customer_id && <span style={{ marginLeft: 6, fontSize: 10.5, background: "#e6f5eb", color: "#14663a", padding: "1px 7px", borderRadius: 999 }}>user</span>}
                    <span style={{ marginLeft: 6, fontSize: 10.5, background: v.returning ? "#eef1f6" : "#fff4e6", color: v.returning ? "#42505f" : "#8a6d2f", padding: "1px 7px", borderRadius: 999 }}>{v.returning ? "returning" : "new"}</span>
                    {allStores && <span style={{ color: "#9aa3b2" }}> · {v.store_name}</span>}
                  </span>
                  <span style={{ ...muted, overflow: "hidden", textOverflow: "ellipsis" }}>{place(v)}</span>
                  <span style={muted}>{num(v.sessions)} visit{v.sessions === 1 ? "" : "s"} · {num(v.pageviews)} pages</span>
                  <span style={{ ...muted, color: v.purchases ? "#14663a" : "#6b7688", fontWeight: v.purchases ? 700 : 400 }}>
                    {v.purchases ? `✓ ${num(v.purchases)} order${v.purchases === 1 ? "" : "s"}` : `${num(v.product_views)} products`}
                  </span>
                  <span style={muted}>{ago(v.last_seen)}</span>
                </button>
                {open === key && sessionsFor(v, { visitor: v.vkey })}
              </div>
            );
          })}
        </div>
      ))}

      {tab === "users" && (data.users.length === 0 ? <div style={note}>No logged-in customers were active in this range.</div> : (
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          {data.users.map((u) => (
            <div key={u.customer_id} style={{ border: "1px solid #eef1f6", borderRadius: 10, background: "#fff", overflow: "hidden" }}>
              <button style={{ ...rowBtn, gridTemplateColumns: "minmax(0,1.4fr) minmax(0,1fr) auto auto auto" }} onClick={() => setOpen(open === u.customer_id ? null : u.customer_id)}>
                <span style={{ fontSize: 12.5, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  <span style={{ fontWeight: 600 }}>{u.name || u.email}</span>
                  <span style={{ color: "#9aa3b2" }}> · {[u.email, u.phone].filter(Boolean).join(" · ")}{allStores ? ` · ${u.store_name}` : ""}</span>
                </span>
                <span style={{ ...muted, overflow: "hidden", textOverflow: "ellipsis" }}>{place(u)}</span>
                <span style={muted}>{num(u.sessions)} visit{u.sessions === 1 ? "" : "s"} · {num(u.product_views)} products · {num(u.carts)} carts</span>
                <span style={{ ...muted, color: Number(u.orders) ? "#14663a" : "#6b7688", fontWeight: Number(u.orders) ? 700 : 400 }}>
                  {Number(u.orders) ? `${num(u.orders)} order${Number(u.orders) === 1 ? "" : "s"} · ${inr(u.revenue)}` : "no orders"}
                </span>
                <span style={muted}>{ago(u.last_seen)}</span>
              </button>
              {open === u.customer_id && sessionsFor(u, { customer: u.customer_id })}
            </div>
          ))}
        </div>
      ))}

      {tab === "map" && <GeoMap geo={data.geo} />}
    </div>
  );
}

// Visitor map: one circle per city (bigger = more visitors) on an interactive
// world map, plus the same data as a ranked list. Leaflet is loaded only when the
// Map tab is opened, so it costs nothing on the rest of the portal.
function GeoMap({ geo }) {
  const el = useRef(null);
  const points = useMemo(() => (geo || []).filter((g) => g.lat != null && g.lon != null), [geo]);

  useEffect(() => {
    if (!el.current) return undefined;
    let map = null, dead = false;
    (async () => {
      const [{ default: L }] = await Promise.all([import("leaflet"), import("leaflet/dist/leaflet.css")]);
      if (dead || !el.current) return;
      map = L.map(el.current, { scrollWheelZoom: false, worldCopyJump: true }).setView([22.5, 79], 4); // India by default
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 12, attribution: "© OpenStreetMap contributors" }).addTo(map);
      const max = Math.max(1, ...points.map((p) => p.visitors));
      for (const p of points) {
        L.circleMarker([p.lat, p.lon], {
          radius: 5 + 17 * Math.sqrt(p.visitors / max), color: "#17160F", weight: 1, fillColor: "#34C08A", fillOpacity: 0.6,
        }).addTo(map).bindTooltip(`${place(p)} — ${num(p.visitors)} visitor${p.visitors === 1 ? "" : "s"}${p.orders ? `, ${num(p.orders)} order${p.orders === 1 ? "" : "s"}` : ""}`);
      }
      if (points.length > 1) map.fitBounds(points.map((p) => [p.lat, p.lon]), { padding: [30, 30], maxZoom: 7 });
      else if (points.length === 1) map.setView([points[0].lat, points[0].lon], 6);
    })();
    return () => { dead = true; if (map) map.remove(); };
  }, [points]);

  if (!geo || !geo.length) return (
    <div style={note}>
      No location data in this range yet. Location is recorded from the moment the storefront is redeployed — earlier visits have none.
    </div>
  );

  const byCountry = Object.values(geo.reduce((m, g) => { (m[g.country] ||= { country: g.country, visitors: 0 }).visitors += g.visitors; return m; }, {}))
    .sort((a, b) => b.visitors - a.visitors);
  const top = Math.max(1, ...geo.map((g) => g.visitors));

  return (
    <div>
      <div ref={el} style={{ height: 420, borderRadius: 10, border: "1px solid #e6e9f0", overflow: "hidden", background: "#eef1f6", zIndex: 0, position: "relative" }} />
      <div style={{ fontSize: 11.5, color: "#8a93a3", margin: "8px 0 12px" }}>
        {byCountry.map((c) => `${c.country} ${num(c.visitors)}`).join("  ·  ")} — a city can be approximate (it comes from the visitor's network, not GPS).
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 90px 70px 60px", gap: 10, fontSize: 11, color: "#8a93a3" }}>
          <span>Place</span><span>Visitors</span><span>Pages</span><span>Orders</span>
        </div>
        {geo.slice(0, 60).map((g, i) => (
          <div key={i} style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 90px 70px 60px", gap: 10, alignItems: "center", fontSize: 12.5 }}>
            <span style={{ position: "relative", padding: "4px 8px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              <span style={{ position: "absolute", inset: 0, width: `${Math.round(100 * g.visitors / top)}%`, background: "#e6f5eb", borderRadius: 6 }} />
              <span style={{ position: "relative" }}>{place(g)}</span>
            </span>
            <span style={{ fontWeight: 700 }}>{num(g.visitors)}</span>
            <span style={{ color: "#6b7688" }}>{num(g.pageviews)}</span>
            <span style={{ color: g.orders ? "#14663a" : "#9aa3b2" }}>{num(g.orders)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

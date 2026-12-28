// Admin: review parcel-photo proof and approve shipment legs. Approving releases
// that leg's held wallet share to the seller. Also a purge-preview to download
// photos before the 60-day auto-delete.
import React, { useEffect, useState } from "react";
import { api } from "../api.js";
import { PageHead, Card, Btn, Badge, Spinner, ErrorNote, Empty, fmtDate, fmtDateTime } from "../ui.jsx";
import OrderDetailView from "./OrderDetailView.jsx";

const LEG = { wholesaler_to_retailer: "Wholesaler → Retailer", retailer_to_customer: "Retailer → Customer", wholesaler_to_customer: "Wholesaler → Customer" };

export default function AdminShipments() {
  const [tab, setTab] = useState("review");
  return (
    <div>
      <PageHead title="Shipments" sub="Approve parcel proof to release held funds. Photos auto-delete after 60 days." />
      <div style={{ display: "flex", gap: 6, marginBottom: 14, flexWrap: "wrap" }}>
        {[["orders", "Orders"], ["review", "Proof to review"], ["all", "All shipments"], ["purge", "Photo backup"]].map(([k, label]) => (
          <button key={k} onClick={() => setTab(k)}
            style={{ border: tab === k ? "1px solid #16361b" : "1px solid #d4d9e3", background: tab === k ? "#16361b" : "#fff", color: tab === k ? "#34C08A" : "#42505f", padding: "5px 14px", borderRadius: 999, fontSize: 12.5, cursor: "pointer" }}>{label}</button>
        ))}
      </div>
      {tab === "purge" ? <PurgeBackup /> : tab === "orders" ? <Orders /> : <List status={tab === "review" ? "submitted" : ""} />}
    </div>
  );
}

function List({ status }) {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(null);
  const [openId, setOpenId] = useState(null);
  const [detail, setDetail] = useState({});
  function load() { setRows(null); api.adminShipments(status || undefined).then((r) => setRows(r.shipments || [])).catch(setError); }
  useEffect(load, [status]); // eslint-disable-line react-hooks/exhaustive-deps
  async function toggleOrder(s) {
    if (openId === s.id) { setOpenId(null); return; }
    setOpenId(s.id);
    if (!detail[s.id]) { try { const r = await api.adminOrder(s.order_id); setDetail((d) => ({ ...d, [s.id]: r })); } catch (e) { alert(e.message); } }
  }
  async function act(s, next) {
    let note;
    if (next === "rejected") { note = window.prompt("Reason for rejection:", "") ?? ""; }
    setBusy(s.id);
    try {
      const r = await api.adminUpdateShipment(s.id, { status: next, note });
      if (next === "approved" && r.released?.length) alert(`Released ₹${r.released.reduce((a, x) => a + Number(x.amount), 0).toLocaleString("en-IN")} to the seller's wallet.`);
      load();
    } catch (e) { alert(e.message); } finally { setBusy(null); }
  }
  if (!rows) return <Card><Spinner /></Card>;
  if (error) return <Card><ErrorNote error={error} /></Card>;
  if (!rows.length) return <Card><Empty msg="Nothing here." /></Card>;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      {rows.map((s) => (
        <Card key={s.id}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
            <div>
              <div style={{ fontWeight: 700, fontSize: 14 }}>{s.order_no} <span style={{ fontWeight: 500, color: "#6b7688" }}>· {LEG[s.leg] || s.leg}</span></div>
              <div style={{ fontSize: 12, color: "#6b7688", marginTop: 2 }}>{s.shipped_by_email || ""}{s.courier ? ` · ${s.courier}` : ""}{s.tracking_no ? ` · ${s.tracking_no}` : ""} · {fmtDate(s.created_at)}</div>
            </div>
            <Badge status={s.status === "approved" ? "active" : s.status === "rejected" ? "rejected" : "pending"} />
          </div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", margin: "10px 0" }}>
            {(s.photos || []).map((p, i) => (
              <a key={i} href={p.url} target="_blank" rel="noreferrer" style={{ width: 70, height: 70, borderRadius: 8, overflow: "hidden", border: "1px solid #e6e9f0" }}>
                <img src={p.url} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} referrerPolicy="no-referrer" />
              </a>
            ))}
            {!(s.photos || []).length && <span style={{ fontSize: 12, color: "#9aa3b2" }}>Photos purged</span>}
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {s.status === "submitted" && (
              <>
                <Btn small tone="lime" disabled={busy === s.id} onClick={() => act(s, "approved")}>Approve &amp; release funds</Btn>
                <Btn small tone="ghost" disabled={busy === s.id} onClick={() => act(s, "rejected")}>Reject</Btn>
              </>
            )}
            <Btn small tone="ghost" onClick={() => toggleOrder(s)}>{openId === s.id ? "Hide order" : "View order"}</Btn>
          </div>
          {s.note && <div style={{ fontSize: 12, color: "#8a6100", marginTop: 6 }}>Note: {s.note}</div>}
          {openId === s.id && (
            <div style={{ marginTop: 12, borderTop: "1px solid #eef1f6", paddingTop: 12 }}>
              {!detail[s.id] ? <Spinner msg="Loading…" /> : <OrderDetailView data={detail[s.id]} role="admin" />}
            </div>
          )}
        </Card>
      ))}
    </div>
  );
}

// All orders with their shipment status + a Mark-shipped control — the parallel
// to payment verification. Filter: to ship / shipped / all.
function Orders() {
  const [rows, setRows] = useState(null);
  const [filter, setFilter] = useState("to_ship");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(null);
  const [openId, setOpenId] = useState(null);
  const [detail, setDetail] = useState({});
  function load() { setRows(null); api.adminOrderShipments(filter).then((r) => setRows(r.orders || [])).catch(setError); }
  useEffect(load, [filter]); // eslint-disable-line react-hooks/exhaustive-deps
  async function toggle(o) {
    if (openId === o.id) { setOpenId(null); return; }
    setOpenId(o.id);
    if (!detail[o.id]) { try { const r = await api.adminOrder(o.id); setDetail((d) => ({ ...d, [o.id]: r })); } catch (e) { alert(e.message); } }
  }
  async function reloadDetail(id) { try { const r = await api.adminOrder(id); setDetail((d) => ({ ...d, [id]: r })); } catch { /* ignore */ } }
  async function markShipped(o) {
    if (!confirm(`Mark ${o.order_no} shipped and release held funds to the seller(s)?`)) return;
    setBusy(o.id);
    try { await api.adminMarkShipped(o.id); reloadDetail(o.id); load(); } catch (e) { alert(e.message); } finally { setBusy(null); }
  }
  const F = [["to_ship", "To ship"], ["shipped", "Shipped"], ["all", "All"]];
  return (
    <div>
      <div style={{ display: "flex", gap: 6, marginBottom: 12, flexWrap: "wrap" }}>
        {F.map(([k, label]) => (
          <button key={k} onClick={() => setFilter(k)}
            style={{ border: filter === k ? "1px solid #16361b" : "1px solid #d4d9e3", background: filter === k ? "#16361b" : "#fff", color: filter === k ? "#34C08A" : "#42505f", padding: "5px 12px", borderRadius: 999, fontSize: 12, cursor: "pointer" }}>{label}</button>
        ))}
      </div>
      <ErrorNote error={error} />
      {!rows ? <Card><Spinner /></Card> : !rows.length ? <Card><Empty msg="No orders in this view." /></Card> : (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {rows.map((o) => {
            const payBadge = o.payment_status === "verified" ? ["#e8f7ee", "#14663a", "Paid"] : o.payment_status === "claimed" ? ["#fff6e5", "#8a6100", "Payment claimed"] : ["#f1f3f7", "#6b7688", "Unpaid"];
            const shipBadge = o.shipped ? ["#e8f7ee", "#14663a", "Shipped"] : ["#fff6e5", "#8a6100", "Not shipped"];
            const chip = ([bg, fg, t]) => <span style={{ fontSize: 11, fontWeight: 700, padding: "3px 9px", borderRadius: 999, background: bg, color: fg }}>{t}</span>;
            return (
              <Card key={o.id} style={{ padding: 0, overflow: "hidden" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap", padding: "12px 15px" }}>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 13.5 }}>{o.order_no} <span style={{ fontWeight: 500, color: "#9aa3b2" }}>· {o.buyer_name}</span></div>
                    <div style={{ fontSize: 12, color: "#6b7688", marginTop: 2 }}>
                      <span style={{ color: "#3b6fd8", fontWeight: 600 }}>{o.store_name}</span> · ₹{Number(o.total).toLocaleString("en-IN")} · {fmtDateTime(o.created_at)}
                      {o.has_submitted && !o.shipped ? " · proof submitted" : ""}
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
                    {chip(payBadge)}{chip(shipBadge)}
                    <Btn small tone="ghost" onClick={() => toggle(o)}>{openId === o.id ? "Hide" : "View"}</Btn>
                    {!o.shipped && o.payment_status === "verified" && <Btn small tone="lime" disabled={busy === o.id} onClick={() => markShipped(o)}>Mark shipped</Btn>}
                  </div>
                </div>
                {openId === o.id && (
                  <div style={{ padding: "0 15px 15px", borderTop: "1px solid #eef1f6" }}>
                    {!detail[o.id] ? <Spinner msg="Loading…" /> : <div style={{ paddingTop: 12 }}><OrderDetailView data={detail[o.id]} role="admin" onMarkShipped={() => markShipped(o)} onVerify={async (utr) => { try { await api.adminVerifyOrderPayment(o.id, utr); reloadDetail(o.id); load(); } catch (e) { alert(e.message); } }} onStatus={async (s) => { try { await api.adminSetOrderStatus(o.id, s); reloadDetail(o.id); load(); } catch (e) { alert(e.message); } }} /></div>}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

function PurgeBackup() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => { api.adminPurgePreview(7).then(setData).catch(setError); }, []);
  if (error) return <Card><ErrorNote error={error} /></Card>;
  if (!data) return <Card><Spinner /></Card>;
  return (
    <Card>
      <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 4 }}>Photos deleting within 7 days</div>
      <div style={{ fontSize: 12.5, color: "#6b7688", marginBottom: 12 }}>
        {data.files.length} photo(s) across {data.shipments} shipment(s). Open each to download for your local backup before they're auto-deleted.
      </div>
      {!data.files.length ? <Empty msg="Nothing scheduled to purge." /> : (
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          {data.files.map((f, i) => (
            <div key={i} style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5, borderBottom: "1px solid #f2f4f8", padding: "5px 0" }}>
              <a href={f.url} target="_blank" rel="noreferrer" style={{ color: "#3b6fd8" }}>{f.order_no} · {LEG[f.leg] || f.leg}</a>
              <span style={{ color: "#9aa3b2" }}>deletes {fmtDate(f.purge_after)}</span>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

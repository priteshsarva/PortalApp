import React, { useEffect, useState } from "react";
import { api } from "../api.js";
import { C, PageHead, Card, Badge, Spinner, ErrorNote, Empty, Field, inputStyle, fmtDateTime } from "../ui.jsx";
import OrderDetailView from "./OrderDetailView.jsx";
import ShipmentModal from "../components/ShipmentModal.jsx";

const ORDER_STATUSES = ["pending", "processing", "on-hold", "completed", "cancelled", "refunded"];
const inr = (n) => "₹" + Number(n || 0).toLocaleString("en-IN");

// All storefront orders for the logged-in vendor, across every shop, filterable
// by shop + status. Expand a row for line items (each links to its product page).
export default function MyOrders() {
  const [sites, setSites] = useState([]);
  const [orders, setOrders] = useState(null);
  const [error, setError] = useState(null);
  const [site, setSite] = useState("");     // enrollment id filter
  const [status, setStatus] = useState("");
  const [openId, setOpenId] = useState(null);
  const [detail, setDetail] = useState({}); // orderId -> { order, items }
  const [ship, setShip] = useState(null);   // order for the shipment-proof modal

  useEffect(() => { api.myHostedSites().then((r) => setSites(r.sites || [])).catch(() => {}); }, []);

  function load() {
    setOrders(null); setError(null);
    api.hostedOrders({ ...(site && { site }), ...(status && { status }) })
      .then((r) => setOrders(r.orders || []))
      .catch(setError);
  }
  useEffect(load, [site, status]); // eslint-disable-line react-hooks/exhaustive-deps

  async function toggle(o) {
    if (openId === o.id) { setOpenId(null); return; }
    setOpenId(o.id);
    if (!detail[o.id]) {
      try { const r = await api.hostedSiteOrder(o.enrollment_id, o.id); setDetail((d) => ({ ...d, [o.id]: r })); }
      catch (e) { setError(e); }
    }
  }
  async function reloadDetail(o) {
    try { const r = await api.hostedSiteOrder(o.enrollment_id, o.id); setDetail((d) => ({ ...d, [o.id]: r })); } catch { /* ignore */ }
  }
  async function changeStatus(o, s) {
    try { await api.updateHostedSiteOrderStatus(o.enrollment_id, o.id, s); reloadDetail(o); load(); }
    catch (e) { alert(e.message); }
  }
  async function verifyPayment(o, utr) {
    try { await api.verifyOrderPayment(o.enrollment_id, o.id, utr || undefined); reloadDetail(o); load(); }
    catch (e) { alert(e.message); }
  }
  // Book this order's parcels with one of the store's own courier accounts.
  async function carrierPush(o, carrier) {
    try {
      const r = carrier === "jd" ? await api.jdPush(o.enrollment_id, o.id) : await api.selloshipPush(o.enrollment_id, o.id);
      const fails = (r.failed || []).map((f) => `${f.parcel || f.item}: ${f.error}`).join("\n");
      alert(`Booked ${r.booked?.length || 0} parcel(s).` + (fails ? `\n\nNot booked:\n${fails}` : ""));
      reloadDetail(o);
    } catch (e) { alert(e.message); }
  }

  const pill = (active) => ({ border: active ? `1px solid ${C.ink}` : "1px solid #d4d9e3", background: active ? C.ink : "#fff", color: active ? "#fff" : "#42505f", padding: "5px 11px", borderRadius: 999, fontSize: 12, cursor: "pointer", textTransform: "capitalize" });

  return (
    <div>
      <PageHead title="Orders" sub="Every storefront order, shop by shop. Click one to see items and update its status." />

      <Card style={{ marginBottom: 14 }}>
        <div style={{ display: "flex", gap: 16, flexWrap: "wrap", alignItems: "flex-end" }}>
          <Field label="Shop">
            <select style={{ ...inputStyle, minWidth: 180 }} value={site} onChange={(e) => setSite(e.target.value)}>
              <option value="">All shops</option>
              {sites.map((s) => <option key={s.id} value={s.id}>{s.store_name || s.slug}</option>)}
            </select>
          </Field>
          <div>
            <div style={{ fontSize: 12, color: "#6b7688", marginBottom: 6 }}>Status</div>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {["", ...ORDER_STATUSES].map((s) => (
                <button key={s || "all"} onClick={() => setStatus(s)} style={pill(status === s)}>{s || "all"}</button>
              ))}
            </div>
          </div>
        </div>
      </Card>

      <ErrorNote error={error} />
      {!orders ? <Spinner /> : orders.length === 0 ? <Card><Empty msg="No orders match this filter yet." /></Card> : (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {orders.map((o) => (
            <Card key={o.id} style={{ padding: 0, overflow: "hidden" }}>
              <div onClick={() => toggle(o)} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px 15px", cursor: "pointer", gap: 12, flexWrap: "wrap" }}>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 13.5 }}>
                    {o.order_no} <span style={{ fontWeight: 500, color: "#9aa3b2" }}>· {o.buyer_name}</span>
                  </div>
                  <div style={{ fontSize: 12, color: "#6b7688", marginTop: 3 }}>
                    <span style={{ color: "#3b6fd8", fontWeight: 600 }}>{o.store_name}</span> · {inr(o.total)} · {fmtDateTime(o.created_at)}
                  </div>
                </div>
                <Badge status={o.status} />
              </div>
              {openId === o.id && (
                <div style={{ padding: "0 15px 14px", borderTop: "1px solid #eef1f6" }}>
                  {!detail[o.id] ? <Spinner msg="Loading…" /> : (
                    <div style={{ paddingTop: 12 }}>
                      <OrderDetailView data={detail[o.id]} role="vendor"
                        onVerify={(utr) => verifyPayment(o, utr)} onStatus={(s) => changeStatus(o, s)}
                        onShip={() => setShip({ ...o, existing: null })}
                        onTracking={(s) => setShip({ ...o, existing: s })}
                        onCarrierPush={(c) => carrierPush(o, c)} />
                    </div>
                  )}
                </div>
              )}
            </Card>
          ))}
        </div>
      )}
      {ship && <ShipmentModal orderId={ship.id} orderNo={ship.order_no} leg={ship.existing?.leg || "retailer_to_customer"} existing={ship.existing}
        onClose={() => setShip(null)} onDone={() => { const o = ship; setShip(null); reloadDetail(o); load(); }} />}
    </div>
  );
}

import { API_BASE } from "../api.js";

const inr = (n) => "₹" + Number(n || 0).toLocaleString("en-IN");

// Base domain for the public /p product page. In production the page is served
// by the portal itself (the Worker proxies /p/* to the backend), so we use the
// portal's own origin → links show app.thekartify.com, not the raw API host.
// In dev the Vite server doesn't proxy /p, so fall back to the backend origin.
// VITE_PRODUCT_BASE overrides either if ever needed.
const PRODUCT_BASE = String(
  import.meta.env.VITE_PRODUCT_BASE || (import.meta.env.PROD ? window.location.origin : API_BASE)
).replace(/\/+$/, "");

// Shareable single-product page: our server-rendered /p page for DB products (it
// carries OG tags so WhatsApp shows the image); the live supplier URL for
// JD-live results that aren't in our DB.
export const productPageUrl = (p) =>
  p.live ? p.product_url : `${PRODUCT_BASE}/p/${encodeURIComponent(p.category)}-${encodeURIComponent(p.productId)}`;

export const selKey = (p) => `${p.category}:${p.productId}`;

// Open WhatsApp with a numbered list of the selected products + their links.
export function shareProductsOnWhatsApp(list) {
  if (!list.length) return;
  const lines = list.map((p, i) => `${i + 1}. ${p.name} — ${inr(p.original_price)}\n${productPageUrl(p)}`);
  const text = `Check out these products:\n\n${lines.join("\n\n")}`;
  window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener");
}

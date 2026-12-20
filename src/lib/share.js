import { API_BASE } from "../api.js";

const inr = (n) => "₹" + Number(n || 0).toLocaleString("en-IN");

// Shareable single-product page: our server-rendered /p page for DB products (it
// carries OG tags so WhatsApp shows the image); the live supplier URL for
// JD-live results that aren't in our DB.
export const productPageUrl = (p) =>
  p.live ? p.product_url : `${API_BASE}/p/${encodeURIComponent(p.category)}/${encodeURIComponent(p.productId)}`;

export const selKey = (p) => `${p.category}:${p.productId}`;

// Open WhatsApp with a numbered list of the selected products + their links.
export function shareProductsOnWhatsApp(list) {
  if (!list.length) return;
  const lines = list.map((p, i) => `${i + 1}. ${p.name} — ${inr(p.original_price)}\n${productPageUrl(p)}`);
  const text = `Check out these products:\n\n${lines.join("\n\n")}`;
  window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener");
}

// Portal Worker. Serves the built SPA from the ASSETS binding, EXCEPT /p/* which
// is reverse-proxied to the backend so the public single-product page is served
// under the portal domain (app.thekartify.com/p/...) — not the raw scraper host —
// while still being SERVER-RENDERED (it carries OG tags for WhatsApp previews,
// which a client-side SPA route cannot do).
//
// BACKEND_ORIGIN is set in wrangler.toml [vars] (the Render backend).
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/p" || url.pathname.startsWith("/p/")) {
      const origin = (env.BACKEND_ORIGIN || "").replace(/\/+$/, "");
      if (origin) {
        const target = origin + url.pathname + url.search;
        // Forward the original host so the backend can build correct og:url/canonical.
        const headers = new Headers(request.headers);
        headers.set("x-forwarded-host", url.host);
        return fetch(target, { method: request.method, headers, body: request.body, redirect: "manual" });
      }
    }
    return env.ASSETS.fetch(request);
  },
};

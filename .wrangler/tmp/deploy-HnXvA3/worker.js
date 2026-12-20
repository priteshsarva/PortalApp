// worker.js
var worker_default = {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/p" || url.pathname.startsWith("/p/")) {
      const origin = (env.BACKEND_ORIGIN || "").replace(/\/+$/, "");
      if (origin) {
        const target = origin + url.pathname + url.search;
        const headers = new Headers(request.headers);
        headers.set("x-forwarded-host", url.host);
        return fetch(target, { method: request.method, headers, body: request.body, redirect: "manual" });
      }
    }
    return env.ASSETS.fetch(request);
  }
};
export {
  worker_default as default
};
//# sourceMappingURL=worker.js.map

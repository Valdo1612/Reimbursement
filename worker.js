// ASNET Reimburse & Budgeting — reverse proxy ke deployment Vercel.
// Domain publik: https://rmbrab.revaldoovaldo.workers.dev
// Semua request diteruskan ke https://reimbursementbudgetingasnet.vercel.app
const UPSTREAM = "https://reimbursementbudgetingasnet.vercel.app";
const UPSTREAM_HOST = "reimbursementbudgetingasnet.vercel.app";

export default {
  async fetch(request) {
    const incoming = new URL(request.url);
    const target = new URL(incoming.pathname + incoming.search, UPSTREAM);

    const headers = new Headers(request.headers);
    headers.set("host", UPSTREAM_HOST);
    headers.set("x-forwarded-host", incoming.host);
    headers.set("x-forwarded-proto", "https");
    const origin = headers.get("origin");
    if (origin && origin !== UPSTREAM) {
      headers.set("origin", UPSTREAM);
    }
    const referer = headers.get("referer");
    if (referer && referer.startsWith(incoming.origin)) {
      headers.set("referer", UPSTREAM + referer.slice(incoming.origin.length));
    }

    const init = {
      method: request.method,
      headers,
      redirect: "manual",
    };
    if (request.method !== "GET" && request.method !== "HEAD") {
      init.body = request.body;
    }

    let res;
    try {
      res = await fetch(target.toString(), init);
    } catch {
      return new Response("ASNET: server sedang tidak dapat dihubungi. Coba lagi sebentar.", {
        status: 502,
        headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" },
      });
    }

    const out = new Headers(res.headers);

    const location = out.get("location");
    if (location) {
      try {
        const abs = new URL(location, UPSTREAM);
        if (abs.origin === UPSTREAM) out.set("location", abs.pathname + abs.search + abs.hash);
      } catch {}
    }

    const cookies = typeof out.getSetCookie === "function" ? out.getSetCookie() : [];
    if (cookies.length > 0) {
      out.delete("set-cookie");
      for (const c of cookies) out.append("set-cookie", c.replace(/;\s*domain=[^;]+/gi, ""));
    }

    return new Response(res.body, {
      status: res.status,
      statusText: res.statusText,
      headers: out,
    });
  },
};

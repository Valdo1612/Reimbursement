// ASNET Reimburse & Budgeting — reverse proxy + filter keamanan di edge Cloudflare.
// Domain publik: https://rmbrab.uasnet.workers.dev
// Semua request valid diteruskan ke https://reimbursementbudgetingasnet.vercel.app
const UPSTREAM = "https://reimbursementbudgetingasnet.vercel.app";
const UPSTREAM_HOST = "reimbursementbudgetingasnet.vercel.app";

const SECURITY_HEADERS = {
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
  "referrer-policy": "strict-origin-when-cross-origin",
  "permissions-policy": "camera=(), microphone=(), geolocation=()",
  "strict-transport-security": "max-age=63072000; includeSubDomains; preload",
  "x-asnet-shield": "active",
};

// Filter serangan umum (SQL injection, XSS, path traversal) pada URL dan query.
const ATTACK_PATTERNS = [
  /(\bor\b|\band\b)\s+['"]?\d+['"]?\s*=\s*['"]?\d+['"]?/,
  /\bunion\b(\s|\+)+(\ball\b|\bselect\b)/,
  /\bselect\b[\s\S]{0,60}\bfrom\b/,
  /\b(insert\s+into|update\s+\w+\s+set|delete\s+from|drop\s+(table|database)|alter\s+table|truncate\s+table)\b/,
  /\b(exec|execute)\s*\(/,
  /\b(xp_cmdshell|information_schema|pg_sleep|benchmark|waitfor\s+delay|load_file)\b/,
  /<script|javascript:|onerror\s*=|onload\s*=|document\.cookie/,
  /(\.\.\/|\.\.\\|etc\/passwd|proc\/self|win\.ini)/,
  /['"]\s*(--|#|;)/,
];

function isSuspicious(raw) {
  let decoded = raw;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    // biarkan nilai asli bila encoding tidak valid
  }
  const text = decoded.replace(/\+/g, " ").toLowerCase();
  return ATTACK_PATTERNS.some((re) => re.test(text));
}

// Rate limit best-effort per isolate Cloudflare.
const WINDOW_MS = 60_000;
const LIMITS = {
  "/api/auth/login": { max: 12, hits: new Map() },
  "/api/register": { max: 6, hits: new Map() },
};

function rateLimited(pathname, ip) {
  const lim = LIMITS[pathname];
  if (!lim) return false;
  const now = Date.now();
  if (lim.hits.size > 5000) lim.hits.clear();
  const cur = lim.hits.get(ip);
  if (!cur || cur.reset <= now) {
    lim.hits.set(ip, { count: 1, reset: now + WINDOW_MS });
    return false;
  }
  cur.count += 1;
  return cur.count > lim.max;
}

function blocked(message, status, extra = {}) {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...SECURITY_HEADERS,
      ...extra,
    },
  });
}

export default {
  async fetch(request) {
    const incoming = new URL(request.url);

    if (!["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"].includes(request.method)) {
      return blocked("Metode tidak diizinkan.", 405);
    }
    if (isSuspicious(incoming.pathname + incoming.search)) {
      return blocked("Permintaan ditolak oleh filter keamanan ASNET.", 400, { "x-asnet-shield": "blocked" });
    }
    const contentLength = Number(request.headers.get("content-length") || "0");
    if (contentLength > 25 * 1024 * 1024) {
      return blocked("Ukuran data terlalu besar (maks. 25 MB).", 413);
    }
    if (request.method === "POST") {
      const ip = (request.headers.get("cf-connecting-ip") || "unknown").trim();
      if (rateLimited(incoming.pathname, ip)) {
        return blocked("Terlalu banyak percobaan. Tunggu 1 menit lalu coba lagi.", 429, {
          "retry-after": "60",
          "x-asnet-shield": "rate-limited",
        });
      }
    }

    const target = new URL(incoming.pathname + incoming.search, UPSTREAM);

    const headers = new Headers(request.headers);
    headers.set("host", UPSTREAM_HOST);
    headers.set("x-forwarded-host", incoming.host);
    headers.set("x-forwarded-proto", "https");
    // Header khusus agar aplikasi (Clerk redirect/handshake) memakai domain publik worker.
    headers.set("x-asnet-host", incoming.host);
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
      return blocked("ASNET: server sedang tidak dapat dihubungi. Coba lagi sebentar.", 502);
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

    out.delete("x-powered-by");
    for (const [k, v] of Object.entries(SECURITY_HEADERS)) {
      if (!out.has(k)) out.set(k, v);
    }

    return new Response(res.body, {
      status: res.status,
      statusText: res.statusText,
      headers: out,
    });
  },
};

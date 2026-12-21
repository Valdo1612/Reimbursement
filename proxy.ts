import { clerkMiddleware } from "@clerk/nextjs/server";
import { NextRequest, NextResponse, type NextFetchEvent } from "next/server";

const clerk = clerkMiddleware();

// Filter serangan umum (SQL injection, XSS, path traversal) pada URL dan query.
// Semua query database juga sudah memakai parameterized query ($1, $2, ...).
const ATTACK_PATTERNS: RegExp[] = [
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

function isSuspicious(raw: string): boolean {
  let decoded = raw;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    // biarkan nilai asli bila encoding tidak valid
  }
  // Next.js menormalkan spasi query menjadi "+"; perlakukan "+" sebagai spasi.
  const text = decoded.replace(/\+/g, " ").toLowerCase();
  return ATTACK_PATTERNS.some((re) => re.test(text));
}

// Rate limit best-effort per instance untuk login dan register.
const WINDOW_MS = 60_000;
const LIMITS: Record<string, { max: number; hits: Map<string, { count: number; reset: number }> }> = {
  "/api/auth/login": { max: 12, hits: new Map() },
  "/api/register": { max: 6, hits: new Map() },
};

function rateLimited(pathname: string, ip: string): boolean {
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

export default function proxy(req: NextRequest, event: NextFetchEvent) {
  const url = req.nextUrl;
  if (isSuspicious(`${url.pathname}${url.search}`)) {
    return NextResponse.json(
      { error: "Permintaan ditolak oleh filter keamanan ASNET." },
      { status: 400, headers: { "x-asnet-shield": "blocked" } },
    );
  }
  if (req.method === "POST") {
    const ip = (req.headers.get("x-forwarded-for") || req.headers.get("x-real-ip") || "unknown")
      .split(",")[0]
      .trim();
    if (rateLimited(url.pathname, ip)) {
      return NextResponse.json(
        { error: "Terlalu banyak percobaan. Tunggu 1 menit lalu coba lagi." },
        { status: 429, headers: { "Retry-After": "60", "x-asnet-shield": "rate-limited" } },
      );
    }
  }
  return clerk(withPublicHost(req), event);
}

/**
 * Worker Cloudflare mengirim domain publik lewat header "x-asnet-host".
 * Clerk memakai origin request untuk redirect handshake/SSO, jadi URL request
 * diganti ke domain publik agar browser tidak terlempar ke domain Vercel.
 * Body request asli tidak disentuh; handler tetap menerima request asli.
 */
function withPublicHost(req: NextRequest): NextRequest {
  const raw = req.headers.get("x-asnet-host");
  if (!raw) return req;
  const publicHost = raw.split(",")[0].trim();
  if (!publicHost) return req;
  try {
    const headers = new Headers(req.headers);
    headers.set("x-forwarded-host", publicHost);
    headers.set("x-forwarded-proto", "https");
    // URL request dibiarkan apa adanya agar routing Vercel tidak loop;
    // Clerk membaca domain publik dari header x-forwarded-host.
    return new NextRequest(req.url, { method: req.method, headers });
  } catch {
    return req;
  }
}

export const config = {
  matcher: [
    // Lewati file statis Next.js dan aset publik
    "/((?!_next/static|_next/image|favicon.ico|sw.js|manifest.webmanifest|.*\\.(?:png|jpg|jpeg|webp|svg|ico|mjs|js|css|txt|json)$).*)",
    "/(api|trpc)(.*)",
  ],
};

/* ASNET service worker — static cache + navigasi network-first (tanpa cache halaman privat) */
const CACHE = "asnet-shell-v3";
const OFFLINE_FALLBACK = "/";
const PRIVATE_PAGES = ["/dashboard", "/sign-in", "/sign-up", "/sso-callback"];
const STATIC_PREFIXES = ["/_next/static/", "/icons/", "/logo", "/icon-"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll([OFFLINE_FALLBACK]).catch(() => undefined))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/_next/server")) return;

  if (request.mode === "navigate") {
    const isPrivate = PRIVATE_PAGES.some((p) => url.pathname === p || url.pathname.startsWith(p + "/"));
    event.respondWith(
      fetch(request, { cache: "no-store" })
        .then((res) => {
          // Halaman publik boleh disimpan sebagai fallback offline; halaman privat tidak pernah di-cache.
          if (!isPrivate && res.ok && !res.redirected) {
            const copy = res.clone();
            caches.open(CACHE).then((cache) => cache.put(request, copy));
          }
          return res;
        })
        .catch(() =>
          isPrivate
            ? Response.error()
            : caches.match(request).then((cached) => cached || caches.match(OFFLINE_FALLBACK) || Response.error())
        )
    );
    return;
  }

  if (STATIC_PREFIXES.some((p) => url.pathname.startsWith(p)) || url.pathname === "/manifest.webmanifest") {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ||
          fetch(request).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(CACHE).then((cache) => cache.put(request, copy));
            }
            return res;
          })
      )
    );
  }
});

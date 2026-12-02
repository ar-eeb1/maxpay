const CACHE_NAME = "maxpay-app-shell-v2";
const PRECACHE_URLS = ["/offline.html", "/manifest.webmanifest", "/maxpay-icon.svg"];
const OFFLINE_COLLECTIONS_KEY = "/__maxpay_offline__/users-collections";
const OFFLINE_SESSION_KEY = "/__maxpay_offline__/session";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith("maxpay-app-shell-") && key !== CACHE_NAME)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;

  if (url.pathname === "/api/auth/session") {
    event.respondWith(
      (async () => {
        let response;
        try {
          response = await fetch(request);
        } catch {
          const cache = await caches.open(CACHE_NAME);
          const cachedSession = await cache.match(OFFLINE_SESSION_KEY);
          if (!cachedSession) {
            return new Response("null", {
              headers: { "Content-Type": "application/json" },
            });
          }

          const session = await cachedSession.clone().json().catch(() => null);
          if (
            session?.expires &&
            Date.parse(session.expires) <= Date.now()
          ) {
            return new Response("null", {
              headers: { "Content-Type": "application/json" },
            });
          }
          return cachedSession;
        }

        if (response.ok) {
          try {
            const cache = await caches.open(CACHE_NAME);
            await cache.put(OFFLINE_SESSION_KEY, response.clone());
          } catch (error) {
            console.error("Unable to cache the authenticated session:", error);
          }
        }
        return response;
      })(),
    );
    return;
  }

  if (url.pathname.startsWith("/api/")) return;

  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ||
          fetch(request).then((response) => {
            if (response.ok) {
              const copy = response.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
            }
            return response;
          }),
      ),
    );
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const responsePath = new URL(response.url).pathname;
          if (
            response.ok &&
            responsePath === url.pathname &&
            (url.pathname === "/users-collections" || url.pathname === "/")
          ) {
            const copy = response.clone();
            caches
              .open(CACHE_NAME)
              .then((cache) => cache.put(request, copy))
              .catch((error) =>
                console.error("Unable to cache the app page:", error),
              );
          }
          return response;
        })
        .catch(async () => {
          const cache = await caches.open(CACHE_NAME);
          const cachedPage = await cache.match(request);
          if (cachedPage) return cachedPage;

          if (url.pathname === "/") {
            const collectionsShell = await cache.match(
              OFFLINE_COLLECTIONS_KEY,
            );
            if (collectionsShell) {
              return Response.redirect(
                new URL("/users-collections", self.location.origin),
                302,
              );
            }
          }
          if (url.pathname === "/users-collections") {
            const collectionsShell = await cache.match(
              OFFLINE_COLLECTIONS_KEY,
            );
            if (collectionsShell) return collectionsShell;
          }

          const cachedPageFallback = await cache.match("/offline.html");
          return (
            cachedPageFallback ||
            new Response("MaxPay is offline.", {
              status: 503,
              headers: { "Content-Type": "text/plain; charset=utf-8" },
            })
          );
        }),
    );
  }
});

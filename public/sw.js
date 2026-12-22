/* Caderno PMBA: lightweight PWA. No account data, summaries, photos or API
   responses are stored by this service worker. Only the offline notice is. */
const OFFLINE_CACHE = "caderno-pmba-offline-v1";
const OFFLINE_PAGE = "/pwa/offline.html";
self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(OFFLINE_CACHE);
    await cache.addAll([OFFLINE_PAGE, "/pwa/icon-192.png"]);
    await self.skipWaiting();
  })());
});
self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter((name) => name.startsWith("caderno-pmba-offline-") && name !== OFFLINE_CACHE).map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});
self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || request.mode !== "navigate" || url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;
  event.respondWith((async () => {
    try { return await fetch(request, { cache: "no-store" }); }
    catch {
      return (await caches.open(OFFLINE_CACHE)).match(OFFLINE_PAGE).then((response) => response || new Response("Conecte-se à internet para acessar seu Caderno PMBA.", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } }));
    }
  })());
});

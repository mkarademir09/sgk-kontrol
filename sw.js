const CACHE_NAME = "sgk-kontrol-pwa-v3";
const SHARE_CACHE = "sgk-shared-pdf-v1";

const PRECACHE_ASSETS = [
  "./",
  "./index.html",
  "./sgk_engine.js",
  "./manifest.webmanifest",
  "./icon-192.png",
  "./icon-512.png",
  "./vendor/pdf.min.js",
  "./vendor/pdf.worker.min.js",
  "./vendor/pdf-lib.min.js"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k !== CACHE_NAME && k !== SHARE_CACHE)
          .map((k) => caches.delete(k))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);

  // Android Web Share Target: receive shared PDF from e-Devlet Mobile / WhatsApp / Files
  if (event.request.method === "POST" && url.pathname.endsWith("/share-target")) {
    event.respondWith(
      (async () => {
        try {
          const formData = await event.request.formData();
          const pdfFile = formData.get("pdf");
          if (pdfFile && typeof pdfFile.arrayBuffer === "function") {
            const buf = await pdfFile.arrayBuffer();
            const fileName = pdfFile.name || "edevlet_sgk.pdf";
            const cache = await caches.open(SHARE_CACHE);
            await cache.put(
              "./__shared_pdf__",
              new Response(buf, {
                headers: {
                  "Content-Type": "application/pdf",
                  "X-Shared-Filename": encodeURIComponent(fileName)
                }
              })
            );
            return Response.redirect("./index.html?shared=1", 303);
          }
        } catch (err) {
          console.error("Share target error:", err);
        }
        return Response.redirect("./index.html?shared=err", 303);
      })()
    );
    return;
  }

  if (event.request.method !== "GET") return;

  // Serve cached shared PDF once to the app
  if (url.pathname.endsWith("/__shared_pdf__")) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(SHARE_CACHE);
        const match = await cache.match("./__shared_pdf__");
        if (match) {
          await cache.delete("./__shared_pdf__");
          return match;
        }
        return new Response("Not Found", { status: 404 });
      })()
    );
    return;
  }

  // Cache-first for offline speed, with network fallback
  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;
      return fetch(event.request).then((resp) => {
        if (resp && resp.status === 200 && url.origin === self.location.origin) {
          const clone = resp.clone();
          caches.open(CACHE_NAME).then((c) => c.put(event.request, clone));
        }
        return resp;
      });
    })
  );
});

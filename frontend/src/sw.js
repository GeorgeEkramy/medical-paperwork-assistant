// Keeps the app, and the model once used, on this device so that it works without a connection.
// FILES is filled in by the build (vite.config.ts). Nothing under /api is ever kept.
const FILES = __FILES__;
const CACHE = "plainchart";
// Addresses that change whenever the content does: built files, and model files asked for by checksum.
const fixed = ({ pathname, search }) => pathname.startsWith("/assets/") || search.startsWith("?v=");

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(FILES))
      .then(() => self.skipWaiting()),
  );
});

// Built files of earlier versions are not asked for again. The engines (.wasm) stay, for use with no connection.
async function tidy() {
  const cache = await caches.open(CACHE);
  for (const request of await cache.keys()) {
    const { pathname } = new URL(request.url);
    if (pathname.startsWith("/assets/") && !pathname.endsWith(".wasm") && !FILES.includes(pathname)) await cache.delete(request);
  }
  await self.clients.claim();
}

self.addEventListener("activate", (event) => {
  event.waitUntil(tidy());
});

async function keep(request, answer) {
  if (answer.ok) await (await caches.open(CACHE)).put(request, answer.clone());
  return answer;
}

async function reply(request) {
  if (fixed(new URL(request.url))) return (await caches.match(request)) ?? keep(request, await fetch(request));
  try {
    return await keep(request, await fetch(request));
  } catch (error) {
    const kept = (await caches.match(request)) ?? (request.mode === "navigate" ? await caches.match("/") : undefined);
    if (kept) return kept;
    throw error;
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  // What the API answers belongs to the signed-in person and is never kept.
  if (request.method === "GET" && url.origin === location.origin && !url.pathname.startsWith("/api/")) event.respondWith(reply(request));
});

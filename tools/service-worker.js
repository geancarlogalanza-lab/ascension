/*
  Keeps one complete copy of the app on the device, so it opens at once and without a connection.
  The build fills in the two values below. No record ever passes through here.
*/
const FILES = __FILES__;
const CACHE = "ascension-__VERSION__";

self.addEventListener("install", (event) => {
  // Names with a fingerprint can come from the browser's own cache. The others are checked again.
  const fresh = FILES.map((file) => new Request(file, { cache: file.startsWith("assets/") ? "default" : "no-cache" }));
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(fresh)));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) if (name.startsWith("ascension-") && name !== CACHE) await caches.delete(name);
      await self.clients.claim();
    })(),
  );
});

// A new version waits until the player agrees, so the app never changes in the middle of a workout.
self.addEventListener("message", (event) => {
  if (event.data === "update") self.skipWaiting();
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET" || new URL(request.url).origin !== location.origin) return;
  const page = request.mode === "navigate";
  event.respondWith(
    caches
      .open(CACHE)
      .then((cache) => cache.match(page ? "./" : request))
      .then((found) => found ?? fetch(request)),
  );
});

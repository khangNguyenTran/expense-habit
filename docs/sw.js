// Offline cache. Bump CACHE whenever any file below changes, so phones pick up the new version.
const CACHE = "kj-0.6.2";
const FILES = [
  "./", "index.html", "app.css", "app.js", "merge.js", "parse.js", "money.js", "habits.js", "mood.js", "defaults.js", "smart.js", "vault.js", "db.js",
  "manifest.webmanifest",
  "apple-touch-icon.png", "icon-192.png", "icon-512.png",
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  e.respondWith(
    caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || fetch(e.request))
  );
});

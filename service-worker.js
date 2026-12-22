const CACHE = "muzixpro-shell-v8";
const SHELL = ["./", "./index.html", "./css/style.css", "./js/first-run.js",
 "./js/navigation.js", "./js/ui.js", "./js/player.js", "./js/media.js",
 "./js/library.js", "./js/playlists.js", "./js/downloads.js", "./js/download-engine.js", "./js/search.js", "./js/storage.js",
 "./js/modals.js", "./js/app.js", "./js/backup.js", "./manifest.webmanifest", "./assets/icons/muzixpro.svg", "./assets/icons/apple-touch-icon.png"];
self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET" || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(caches.match(request).then(cached => cached || fetch(request).then(response => {
    if (response.ok) { const copy = response.clone(); caches.open(CACHE).then(cache => cache.put(request, copy)); }
    return response;
  })));
});

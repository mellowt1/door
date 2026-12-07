// Offline shell: network first for the page (so updates arrive), cache as fallback.
const CACHE = "door-v9";
const SHELL = ["./", "index.html", "manifest.webmanifest", "icon.svg", "icon-180.png", "icon-192.png", "icon-512.png"];
// Never stored: the update check (version.json?t=<now> made a new entry on every open) and anything else with a query string.
const skip = url => url.search !== "" || url.pathname.endsWith("/version.json");

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      // and the entries of that kind already left in this cache by an earlier worker
      .then(() => caches.open(CACHE))
      .then(c => c.keys().then(reqs => Promise.all(reqs.filter(r => skip(new URL(r.url))).map(r => c.delete(r)))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", e => {
  if (e.request.method !== "GET") return;
  // paul-hub and the fonts go straight to the network: an API call made offline must fail, not get the page.
  if (new URL(e.request.url).origin !== location.origin) return;
  // Own files skip the browser's HTTP cache (GitHub Pages allows 10 min), so updates show up at once.
  const own = new URL(e.request.url).origin === location.origin;
  e.respondWith(
    (own ? fetch(e.request.url, { cache: "no-store" }) : fetch(e.request))
      .then(res => {
        if (res.ok && new URL(e.request.url).origin === location.origin && !skip(new URL(e.request.url))) {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(e.request, copy));
        }
        return res;
      })
      .catch(() => caches.match(e.request).then(r => r || caches.match("index.html")))
  );
});

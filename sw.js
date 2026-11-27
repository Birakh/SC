/* Paychecker Austria service worker.
   Network-first for the app files (so an update is picked up on the next open when online),
   with the cached copy as the offline fallback. Cross-origin requests (GitHub sync, Web3Forms)
   and anything but GET are never touched. No user data is read or cached here. */
var CACHE = 'paychecker-sw-1';
var SCOPE = self.registration.scope;               // e.g. https://user.github.io/repo/
var CORE = [SCOPE, SCOPE + 'index.html', SCOPE + 'manifest.webmanifest'];
var NET_TIMEOUT_MS = 4000;                          // weak signal: fall back to the cache after 4 s

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(CACHE)
      .then(function (c) { return Promise.all(CORE.map(function (u) { return c.add(new Request(u, { cache: 'reload' })).catch(function () {}); })); })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys()
      .then(function (keys) {
        return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
      })
      .then(function () { return self.clients.claim(); })
  );
});

function cacheKey(req) {
  // every navigation (any query string, e.g. ?demo=1) shares one cached page
  if (req.mode === 'navigate') return SCOPE;
  return req;
}

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.indexOf(new URL(SCOPE).pathname) !== 0) return;

  e.respondWith(
    caches.open(CACHE).then(function (cache) {
      var key = cacheKey(req);
      var network = fetch(req).then(function (res) {
        if (res && res.ok && res.type === 'basic') { cache.put(key, res.clone()); }
        return res;
      });
      var timeout = new Promise(function (_, reject) { setTimeout(reject, NET_TIMEOUT_MS); });
      return Promise.race([network, timeout]).catch(function () {
        return cache.match(key).then(function (hit) { return hit || network; });
      });
    })
  );
});

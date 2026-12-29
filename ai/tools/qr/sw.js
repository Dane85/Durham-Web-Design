// Keeps ONE page on the phone, the QR code screen at /ai/tools/qr/, so it opens with a bad signal.
// This file sits in /ai/tools/qr/, so the browser never lets it handle the private tools page (/ai/tools/)
// or anything else on the site. Nothing behind the password is ever stored.
var CACHE = 'dwd-qr-v1';
var PAGE = '/ai/tools/qr/';

function refresh() {
  return fetch(PAGE, { cache: 'no-cache', credentials: 'omit' }).then(function (res) {
    if (!res.ok || res.redirected) return res;
    var copy = res.clone();
    return caches.open(CACHE).then(function (c) { return c.put(PAGE, copy); }).then(function () { return res; });
  });
}

self.addEventListener('install', function (e) {
  self.skipWaiting();
  e.waitUntil(refresh().then(function (res) { if (!res.ok) throw new Error('QR page not saved'); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.map(function (k) { return k.indexOf('dwd-qr-') === 0 && k !== CACHE ? caches.delete(k) : null; }));
  }));
});

self.addEventListener('fetch', function (e) {
  var url = new URL(e.request.url);
  if (e.request.method !== 'GET' || e.request.mode !== 'navigate' || url.origin !== self.location.origin || url.pathname !== PAGE) return;
  // Show the saved copy at once, and fetch a fresh one for next time.
  var fresh = refresh();
  e.waitUntil(fresh.catch(function () {}));
  e.respondWith(caches.match(PAGE).then(function (saved) { return saved || fresh; }));
});

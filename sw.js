/* Service worker minimal : sert uniquement a rendre l'admin installable.
   Aucun cache : tout vient toujours du reseau (donnees toujours a jour). */
self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (k) { return Promise.all(k.map(function (n) { return caches.delete(n); })); }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function () { /* reseau par defaut */ });

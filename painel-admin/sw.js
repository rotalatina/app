/* Service Worker do painel admin — Web Push (19/12/2026).
   Sem cache de páginas: o painel sempre busca a versão atual.
   Só recebe push, mostra a notificação e abre a aba certa no clique. */
self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys()
      .then(function (keys) { return Promise.all(keys.map(function (key) { return caches.delete(key); })); })
      .then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('push', function (event) {
  var data = {};
  try { data = event.data ? event.data.json() : {}; } catch (e) {
    data = { title: 'Rota Latina', body: event.data ? event.data.text() : '' };
  }
  var target = data.url || '/';
  event.waitUntil(self.registration.showNotification(data.title || 'Rota Latina — Painel admin', {
    body: data.body || '',
    tag: data.tag || 'rotalatina-admin',
    icon: 'https://rotalatina.com.br/img-videos/logos/3.png',
    badge: 'https://rotalatina.com.br/img-videos/logos/3.png',
    data: { url: target }
  }));
});

self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  var target = (event.notification.data && event.notification.data.url) || '/';
  var absolute = new URL(target.replace(/^\//, ''), self.registration.scope).href;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (clients) {
      for (var i = 0; i < clients.length; i++) {
        var client = clients[i];
        if (client.url.indexOf(self.registration.scope) === 0 && 'focus' in client) {
          client.postMessage({ type: 'admin-push-navigate', url: target });
          return client.focus();
        }
      }
      return self.clients.openWindow(absolute);
    })
  );
});

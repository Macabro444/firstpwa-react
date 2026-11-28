importScripts('/js/config.js');
importScripts('/js/db.js');

self.addEventListener('sync', (event) => {
  if (event.tag !== 'sync-tareas') return;
  event.waitUntil(
    sincronizarCola().then((enviadas) => {
      if (enviadas > 0) {
        self.registration.showNotification('Tareas sincronizadas', {
          body: enviadas + ' cambio(s) enviados a la nube al recuperar la conexión.',
          icon: '/icons/icon-192.png',
          tag: 'firstpwa'
        }).catch(() => {});
      }
      return self.clients.matchAll().then((clientes) =>
        clientes.forEach((c) => c.postMessage({ tipo: 'sync-completo', enviadas }))
      );
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const destino = (event.notification.data && event.notification.data.url) || '/';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientes) => {
      const abierto = clientes.find((c) => 'focus' in c);
      if (abierto) return abierto.focus();
      return self.clients.openWindow(destino);
    })
  );
});

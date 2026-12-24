// Service worker: serve solo alle notifiche, non mette in cache nulla.
self.addEventListener('push', (event) => {
  const { id, title, body } = event.data.json();
  event.waitUntil(
    self.registration.showNotification(title, { body, icon: './icon-192.png', tag: id ?? 'maps', data: { id } }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const { id } = event.notification.data;
  event.waitUntil(
    (async () => {
      const [open] = await self.clients.matchAll({ type: 'window' });
      if (!open) return self.clients.openWindow(id ? `./#/sganga/${id}` : './');
      open.postMessage({ openSganga: id });
      return open.focus();
    })(),
  );
});

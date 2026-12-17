/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Contabilidad Fácil - Service Worker for SENIAT VAT & Monthly Close Background Notifications
 */

const CACHE_NAME = 'contabilidad-facil-sw-v1';

// Install event: immediately activate new service worker
self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

// Activate event: claim existing clients
self.addEventListener('activate', (event) => {
  event.waitUntil(
    Promise.all([
      self.clients.claim(),
      // Clean up old caches if any
      caches.keys().then((keys) =>
        Promise.all(
          keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
        )
      ),
    ])
  );
});

// Web Push Event: receives background push from server or push service
self.addEventListener('push', (event) => {
  let payload = {
    title: 'Contabilidad Fácil • Alerta Fiscal SENIAT',
    body: 'Atención: Verifique sus vencimientos de IVA, retenciones o cierre de mes.',
    icon: '/favicon.svg',
    badge: '/favicon.svg',
    tag: 'seniat-tax-alert',
    data: { url: '/' },
  };

  if (event.data) {
    try {
      const data = event.data.json();
      payload = { ...payload, ...data };
    } catch {
      payload.body = event.data.text() || payload.body;
    }
  }

  const notificationOptions = {
    body: payload.body,
    icon: payload.icon || '/favicon.svg',
    badge: payload.badge || '/favicon.svg',
    tag: payload.tag || 'contabilidad-facil-notification',
    data: payload.data || { url: '/' },
    vibrate: [200, 100, 200, 100, 200],
    requireInteraction: true,
    actions: [
      { action: 'open_app', title: 'Abrir Sistema' },
      { action: 'dismiss', title: 'Entendido' },
    ],
  };

  event.waitUntil(
    self.registration.showNotification(payload.title, notificationOptions)
  );
});

// Notification Click Event: opens or focuses the Contabilidad Fácil window
self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  if (event.action === 'dismiss') {
    return;
  }

  const targetUrl = (event.notification.data && event.notification.data.url) || '/';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      // If a window is already open, focus it and navigate
      for (const client of clientList) {
        if ('focus' in client) {
          client.focus();
          if ('navigate' in client && targetUrl !== '/') {
            client.navigate(targetUrl);
          }
          return;
        }
      }
      // If no window is open, open a new window
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
    })
  );
});

// Client Message Event: allows main thread to trigger notifications or sync state
self.addEventListener('message', (event) => {
  if (!event.data) return;

  if (event.data.type === 'SHOW_NOTIFICATION') {
    const { title, options } = event.data;
    const defaultOptions = {
      icon: '/favicon.svg',
      badge: '/favicon.svg',
      vibrate: [150, 80, 150],
      requireInteraction: false,
      actions: [
        { action: 'open_app', title: 'Ver Alerta' },
        { action: 'dismiss', title: 'Descartar' },
      ],
      data: { url: '/' },
    };

    self.registration.showNotification(title || 'Contabilidad Fácil', {
      ...defaultOptions,
      ...options,
    });
  }

  if (event.data.type === 'PING') {
    event.ports[0]?.postMessage({ status: 'PONG', time: Date.now() });
  }
});

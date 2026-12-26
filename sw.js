/* ============================================================
   Khayal — service worker (Run 40): PWA base + FCM web-push.
   Deliberately MINIMAL:
   - NO cache strategies at all (a pass-through fetch handler) —
     zero impact on existing site behavior and Netlify caching.
   - Push delivery via the vendored Firebase compat SDK
     (same-origin importScripts, so the strict CSP stays intact).
   - Background notifications render the MINIMAL content built by
     the push-worker (order number only — no customer PII).
   - Clicking a notification opens /admin.html, which always
     requires normal admin authentication first.
   ============================================================ */
importScripts('/firebase-config.js');
importScripts('/firebase-app-compat.js');
importScripts('/firebase-messaging-compat.js');

if (self.FIREBASE_CONFIG && self.FIREBASE_CONFIG.apiKey) {
  try {
    firebase.initializeApp(self.FIREBASE_CONFIG);
    const messaging = firebase.messaging();

    /* Background (SW) notifications — the push-worker builds the same
       minimal title/body; render what arrived, never invent content. */
    messaging.onBackgroundMessage(function (payload) {
      const n = payload.notification || {};
      const d = payload.data || {};
      self.registration.showNotification(n.title || 'Khayal', {
        body: n.body || '',
        icon: n.icon || '/icon-192.png',
        badge: '/icon-192.png',
        tag: d.order_number || d.event_type || 'khayal',
        data: d
      });
    });
  } catch (e) {
    /* push unavailable in this browser — everything else keeps working */
  }
}

/* iOS installability requires a fetch handler; pass-through only. */
self.addEventListener('fetch', function () { /* no caching, no rewrite */ });

/* Click -> the admin panel (normal authentication applies there). */
self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || '/admin.html';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
      for (let i = 0; i < list.length; i++) {
        if (list[i].url.indexOf('/admin.html') > -1) return list[i].focus();
      }
      return self.clients.openWindow(url);
    })
  );
});

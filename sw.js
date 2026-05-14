// ============================================================
//  LaLiMPS — Cache / Offline Service Worker  (sw.js)
//
//  ✅ FIXED v2:
//  - Registered with scope '/sw-cache/' in index.html (no conflict
//    with firebase-messaging-sw.js at root scope)
//  - skipWaiting + clients.claim() so cache updates apply instantly
//  - Does NOT handle 'push' or 'notificationclick' events
// ============================================================

const CACHE  = 'lalimps-v3';
const ASSETS = ['/', '/index.html', '/manifest.json', '/icon-192.png', '/icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)));
  self.skipWaiting(); // ✅ activate immediately, don't wait for old tabs to close
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => clients.claim()) // ✅ take control of all open tabs immediately
  );
});

self.addEventListener('fetch', e => {
  if (e.request.mode === 'navigate') {
    // Navigation: network-first so latest index.html is always used
    e.respondWith(fetch(e.request).catch(() => caches.match('/index.html')));
    return;
  }
  // Assets: cache-first (fast loads, offline support)
  e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request)));
});

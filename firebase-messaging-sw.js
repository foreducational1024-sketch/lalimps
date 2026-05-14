/* ============================================================
   LaLiMPS Alarm System — Firebase Messaging Service Worker
   ✅ FIXED v2: Immediate background push for closed browsers/PWA

   FIXES APPLIED:
   1. skipWaiting + clients.claim() so new SW activates immediately
   2. Raw 'push' event fires FIRST (fastest path, <100ms)
   3. wakeOpenClients() tells open tabs to play sound instantly
   4. onBackgroundMessage as backup (FCM compat intercept path)
   5. Vibration pattern is longer/more aggressive
   ============================================================ */

importScripts('https://www.gstatic.com/firebasejs/10.12.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.12.0/firebase-messaging-compat.js');

firebase.initializeApp({
  apiKey:            "AIzaSyC-i1dgXK3AZjUk-3qbgZJRcP7bQe9QAiY",
  authDomain:        "lalimps-alarm-system.firebaseapp.com",
  databaseURL:       "https://lalimps-alarm-system-default-rtdb.firebaseio.com",
  projectId:         "lalimps-alarm-system",
  storageBucket:     "lalimps-alarm-system.firebasestorage.app",
  messagingSenderId: "139616891320",
  appId:             "1:139616891320:web:d0faa030fe5f2a23351f4d"
});

const messaging = firebase.messaging();

// ✅ FIX 1: Take control immediately on install/activate.
// Without skipWaiting, the new SW waits for ALL tabs to close before
// activating — so push events go to the OLD SW (or are dropped).
self.addEventListener('install',  () => self.skipWaiting());
self.addEventListener('activate', e  => e.waitUntil(clients.claim()));

// ── Helper: show notification immediately ────────────────────────────────────
function showAlarmNotification(isStop) {
  const title = isStop ? '✅ Alarm Stopped' : '🚨 INTRUSION ALERT';
  const body  = isStop
    ? 'LaLiMPS alarm has been deactivated.'
    : '⚠ Motion detected at PNP Station! Open app immediately.';

  return self.registration.showNotification(title, {
    body,
    icon:               '/icon-192.png',
    badge:              '/icon-192.png',
    // ✅ FIX 2: Longer, more aggressive vibration so it wakes the user
    vibrate:            isStop
                          ? [300]
                          : [500,100,500,100,500,100,800,200,500,100,500,100,800],
    requireInteraction: !isStop,
    tag:                'lalimps-alarm',
    renotify:           true,
    silent:             false,
    actions: isStop ? [] : [
      { action: 'open',    title: '🔓 Open App' },
      { action: 'dismiss', title: 'Dismiss'     }
    ],
    data: { isStop }
  });
}

// ── Helper: tell open app tabs to play alarm immediately ─────────────────────
// When the PWA is open but the screen is off / app is backgrounded,
// the RTDB onValue listener may be throttled. postMessage bypasses that.
async function wakeOpenClients(type) {
  const all = await clients.matchAll({ type: 'window', includeUncontrolled: true });
  for (const c of all) c.postMessage({ type });
}

// ✅ FIX 3: Raw 'push' event — fastest path (<100ms latency).
// This fires BEFORE firebase-messaging-compat processes the payload,
// giving us the absolute fastest possible notification display.
self.addEventListener('push', function(event) {
  if (!event.data) return;
  let payload;
  try { payload = event.data.json(); } catch(e) { return; }

  const msgType = payload?.data?.type;
  const isAlarm = msgType === 'ALARM_TRIGGERED';
  const isStop  = msgType === 'ALARM_STOPPED';
  if (!isAlarm && !isStop) return; // not our message — let FCM compat handle it

  event.waitUntil(
    Promise.all([
      showAlarmNotification(isStop),
      wakeOpenClients(msgType)
    ])
  );
});

// ── FCM onBackgroundMessage — backup/fallback path ───────────────────────────
// Fires when FCM compat intercepts the push first. Showing with the same
// tag replaces the raw-push notification — no duplicates.
messaging.onBackgroundMessage(function(payload) {
  console.log('[SW] onBackgroundMessage:', payload);
  const msgType = payload.data?.type;
  const isStop  = msgType === 'ALARM_STOPPED';
  return Promise.all([
    showAlarmNotification(isStop),
    wakeOpenClients(msgType)
  ]);
});

// ── Notification click ───────────────────────────────────────────────────────
self.addEventListener('notificationclick', function(event) {
  event.notification.close();
  if (event.action === 'dismiss') return;

  const appOrigin = self.location.origin;
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
      for (const c of list) {
        if (c.url.startsWith(appOrigin) && 'focus' in c) return c.focus();
      }
      return clients.openWindow(appOrigin + '/');
    })
  );
});

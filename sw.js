// Bei jeder Änderung der App hier VERSION und in index.html APP_VERSION hochzählen
const VERSION = '1.23.12';
const C = 'stundentracker-' + VERSION;
const HOSTS = ['www.gstatic.com', 'cdnjs.cloudflare.com', 'fonts.googleapis.com', 'fonts.gstatic.com'];
const SHELL = ['./', './index.html', './manifest.webmanifest?v=1.3.6', './icon.svg?v=5', './icon-192.png?v=5', './icon-512.png?v=5', './maskable-192.png?v=5', './maskable-512.png?v=5', './apple-touch-icon.png?v=5', './favicon-32.png?v=5', './badge-96.png?v=1'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(C).then(c => Promise.all(SHELL.map(u => c.add(u).catch(() => {})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== C && x !== 'wex-diag').map(x => caches.delete(x)))).then(() => self.clients.claim()));
});
// Sonst: Netzwerk zuerst, bei fehlender Verbindung aus dem Zwischenspeicher.
// Datenbank- und Anmelde-Aufrufe (googleapis.com) gehen nie durch den Zwischenspeicher.
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || (u.origin !== location.origin && !HOSTS.includes(u.hostname))) return;
  // Dateien mit Versionsnummer im Pfad oder ?v= ändern sich nie: direkt aus dem Zwischenspeicher (spart Netz beim Start)
  const fixed = /[?&]v=/.test(u.search) || u.hostname === 'www.gstatic.com' || u.hostname === 'cdnjs.cloudflare.com' || u.hostname === 'fonts.gstatic.com';
  if (fixed) {
    e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request).then(r => {
      if (r && (r.ok || r.type === 'opaque')) { const k = r.clone(); caches.open(C).then(c => c.put(e.request, k)); }
      return r;
    })));
    return;
  }
  e.respondWith(
    fetch(e.request).then(r => {
      if (r && (r.ok || r.type === 'opaque')) { const k = r.clone(); caches.open(C).then(c => c.put(e.request, k)); }
      return r;
    }).catch(() => caches.match(e.request).then(r => r || caches.match('./index.html')))
  );
});

// Push von Firebase Cloud Messaging (Server-Teil: functions/stundentracker.js im Strichliste-Repo) – immer als Benachrichtigung zeigen (iOS verlangt das)
self.addEventListener('push', event => {
  let p = {};
  try { p = event.data ? event.data.json() : {}; } catch (e) { try { p = { body: event.data.text() }; } catch (e2) {} }
  const n = p.data || p.notification || p, title = n.title || 'WexStunden';
  event.waitUntil(self.registration.showNotification(title, { body: n.body || '', tag: n.tag || 'std', data: { go: n.go || '' }, icon: 'icon-192.png?v=5', badge: 'badge-96.png?v=1', renotify: true }));
});
// Benachrichtigung antippen: App nach vorne holen und an die passende Stelle springen
self.addEventListener('notificationclick', event => {
  event.notification.close();
  const go = (event.notification.data && event.notification.data.go) || '';
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    const c = list.find(x => x.url.startsWith(self.registration.scope));
    if (c) { if (go) c.postMessage({ go }); return c.focus(); }
    return self.clients.openWindow('./' + (go ? '?go=' + encodeURIComponent(go) : ''));
  }));
});

// Fehlersuche: Ersetzt das System das Push-Abo (z. B. nach einem Neustart), merkt sich das der Service Worker; die App meldet es beim nächsten Öffnen
self.addEventListener('pushsubscriptionchange', event => {
  event.waitUntil((async () => { try {
    const c = await caches.open('wex-diag'), k = self.registration.scope + '__diag', r = await c.match(k), a = r ? await r.json() : [];
    a.push({ t: Date.now(), n: event.newSubscription ? 1 : 0 }); await c.put(k, new Response(JSON.stringify(a.slice(-5))));
  } catch (e) {} })());
});

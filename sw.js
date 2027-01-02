// Bei jeder Änderung der App hier VERSION und in index.html APP_VERSION hochzählen
const VERSION = '1.89.0';
const C = 'stundentracker-' + VERSION;
const HOSTS = ['www.gstatic.com', 'cdnjs.cloudflare.com', 'fonts.googleapis.com', 'fonts.gstatic.com'];
const SHELL = ['./', './index.html', './manifest.webmanifest?v=1.89.0', './icon.svg?v=5', './icon-192.png?v=5', './icon-512.png?v=5', './maskable-192.png?v=5', './maskable-512.png?v=5', './apple-touch-icon.png?v=5', './favicon-32.png?v=5', './badge-96.png?v=1'];

const WEXCORE = ['wex-core.css', 'wex-base.js', 'wex-core.js'].map(f => '/wexhainis-stundentracker/core/' + f);   // gemeinsame Bausteine, schon beim ersten Öffnen sichern
self.addEventListener('install', e => {
  e.waitUntil(caches.open(C).then(c => Promise.all(SHELL.map(u => c.add(u).catch(() => {})))).then(() => caches.open(C)).then(c => Promise.all(WEXCORE.map(u => c.add(new Request(u, { cache: 'reload' })).catch(() => {})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  // nur eigene alte Stände löschen – die anderen Wexhainer Apps liegen im selben Speicher
  e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('stundentracker-') && x !== C).map(x => caches.delete(x)))).then(() => self.clients.claim()));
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
  const core = u.origin === location.origin && u.pathname.startsWith('/wexhainis-stundentracker/core/');   // gemeinsame Bausteine immer frisch (sonst bis zu 10 Min. alter Stand)
  e.respondWith(
    fetch(e.request, core ? { cache: 'no-cache' } : undefined).then(r => {
      if (r && (r.ok || r.type === 'opaque')) { const k = r.clone(); caches.open(C).then(c => c.put(e.request, k)); }
      return r;
    }).catch(() => caches.open(C).then(c => c.match(e.request)).then(r => r || caches.match(e.request)).then(r => r || caches.match('./index.html')))
  );
});

// Push von Firebase Cloud Messaging (Server-Teil: functions/stundentracker.js im Strichliste-Repo) – immer als Benachrichtigung zeigen (iOS verlangt das)
self.addEventListener('push', event => {
  let p = {};
  try { p = event.data ? event.data.json() : {}; } catch (e) { try { p = { body: event.data.text() }; } catch (e2) {} }
  const n = p.data || p.notification || p, title = n.title || 'Stundentracker';
  event.waitUntil(wexRcpt(n, 'r').then(() => self.registration.showNotification(title, { body: n.body || '', tag: n.tag || 'std', data: { go: n.go || '' }, icon: new URL('icon-192.png?v=5', self.registration.scope).href, badge: new URL('badge-96.png?v=1', self.registration.scope).href, renotify: true }).then(() => wexRcpt(n)).catch(() => {})).then(wexRcptFlush));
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

// Push-Kennung im Hintergrund erneuern (Periodic Background Sync): Löscht der Browser das Push-Abo (z. B. Chrome auf dem Pixel beim Neustart),
// meldet der Service Worker das Handy selbst neu an – ohne dass die App geöffnet wird. Zugangsdaten legt die App beim Öffnen in den Cache 'wex-diag'.
async function wexRenew() {
  const c = await caches.open('wex-diag'), reg = self.registration, sc = reg.scope;
  const log = async r => { try { const k = sc + '__bg', x = await c.match(k), a = x ? await x.json() : []; a.push({ t: Date.now(), r }); await c.put(k, new Response(JSON.stringify(a.slice(-5)))); } catch (e) {} return r; };
  try {
    const rr = await c.match(sc + '__renew'); if (!rr) return log('keine Daten');
    const g = await rr.json();
    const b64 = s => { s = s.replace(/-/g, '+').replace(/_/g, '/'); return Uint8Array.from(atob(s + '='.repeat((4 - s.length % 4) % 4)), ch => ch.charCodeAt(0)); };
    const send = async t => {
      const r = await fetch('https://europe-west3-' + g.p + '.cloudfunctions.net/pushRenew', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ app: g.app, u: g.u, d: g.d, s: g.s, t }) });
      if (!r.ok) throw new Error('Server ' + r.status);
      await c.delete(sc + '__pend');
    };
    let sub = await reg.pushManager.getSubscription();
    if (sub) { const pe = await c.match(sc + '__pend'); if (pe) { await send((await pe.json()).t); return log('Kennung nachgemeldet'); } return log('Abo ok'); }
    const key = b64(g.v);
    if ((await reg.pushManager.permissionState({ userVisibleOnly: true, applicationServerKey: key })) !== 'granted') return log('keine Erlaubnis');
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
    const j = sub.toJSON(), hd = { 'Content-Type': 'application/json', Accept: 'application/json', 'x-goog-api-key': g.k };
    const fb = crypto.getRandomValues(new Uint8Array(17)); fb[0] = 0x70 | (fb[0] & 0x0f);
    const fid = btoa(String.fromCharCode.apply(null, fb)).replace(/\+/g, '-').replace(/\//g, '_').slice(0, 22);
    const ir = await fetch('https://firebaseinstallations.googleapis.com/v1/projects/' + g.p + '/installations', { method: 'POST', headers: hd, body: JSON.stringify({ fid, authVersion: 'FIS_v2', appId: g.a, sdkVersion: 'w:0.6.18' }) });
    if (!ir.ok) throw new Error('Installation ' + ir.status);
    const at = (await ir.json()).authToken.token;
    const fr = await fetch('https://fcmregistrations.googleapis.com/v1/projects/' + g.p + '/registrations', { method: 'POST', headers: Object.assign({ 'x-goog-firebase-installations-auth': 'FIS ' + at }, hd), body: JSON.stringify({ web: { endpoint: sub.endpoint, auth: j.keys.auth, p256dh: j.keys.p256dh, applicationPubKey: g.v } }) });
    if (!fr.ok) throw new Error('FCM ' + fr.status);
    const tok = (await fr.json()).token; if (!tok) throw new Error('ohne Kennung');
    await c.put(sc + '__pend', new Response(JSON.stringify({ t: tok })));
    await send(tok);
    return log('neu angemeldet');
  } catch (e) { return log('Fehler: ' + String(e && (e.message || e)).slice(0, 60)); }
}
self.addEventListener('periodicsync', event => { if (event.tag === 'wex-renew') event.waitUntil(wexRenew().then(wexRcptFlush)); });
// Empfangsquittung für Test-Pushes (Push mit rid): Der Service Worker merkt sich, wann die Meldung angezeigt wurde, und meldet das dem Server
// (pushReceipt). Ist das Handy gerade offline, bleibt die Quittung in der Warteschlange (Cache 'wex-diag') und geht beim nächsten Start/Push nach.
async function wexRq(c, sc) { try { const r = await c.match(sc + '__rq'); return r ? await r.json() : []; } catch (e) { return []; } }
async function wexRcptFlush() {
  try {
    // Jede Quittung ist ein eigener Cache-Eintrag (__rq/<rid>): so überschreiben sich gleichzeitig eintreffende Pushes nicht gegenseitig
    const c = await caches.open('wex-diag'), sc = self.registration.scope, pre = sc + '__rq/', ks = (await c.keys()).filter(k => k.url.startsWith(pre));
    for (const k of ks) {
      let x; try { x = await (await c.match(k)).json(); } catch (e) { await c.delete(k); continue; }
      try {
        const r = await fetch('https://europe-west3-' + x.p + '.cloudfunctions.net/pushReceipt', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(x) });
        if (!((r.status >= 500 || r.status === 403) && Date.now() - x.g < 2 * 864e5)) await c.delete(k);
      } catch (e) { if (Date.now() - x.g > 2 * 864e5) await c.delete(k); }
    }
  } catch (e) {}
}
async function wexRcpt(n, st) {
  try {
    if (!n || !n.rid) return;
    const c = await caches.open('wex-diag'), sc = self.registration.scope, rr = await c.match(sc + '__renew'); if (!rr) return;
    const g = await rr.json(); if (!g || !g.u || !g.d || !g.s || !g.p || !g.app) return;
    await c.put(sc + '__rq/' + String(n.rid) + (st ? '.r' : ''), new Response(JSON.stringify({ st: st || '', app: g.app, u: g.u, d: g.d, s: g.s, p: g.p, rid: String(n.rid), ts: +n.ts || 0, g: Date.now() })));
  } catch (e) {}
  return st ? undefined : wexRcptFlush();
}
// Signal „App geöffnet“ (höchstens alle 3 Min.): Der Server beendet damit das Nachsenden offener Meldungen an dieses Mitglied in dieser App
async function wexOpenSignal() {
  try {
    const c = await caches.open('wex-diag'), sc = self.registration.scope, rr = await c.match(sc + '__renew'); if (!rr) return;
    const g = await rr.json(); if (!g || !g.u || !g.d || !g.s || !g.p || !g.app) return;
    const lr = await c.match(sc + '__open'), last = lr ? (+(await lr.text()) || 0) : 0; if (Date.now() - last < 3 * 60000) return;
    await c.put(sc + '__open', new Response(String(Date.now())));
    await fetch('https://europe-west3-' + g.p + '.cloudfunctions.net/pushReceipt', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ app: g.app, u: g.u, d: g.d, s: g.s, rid: 'open', g: Date.now() }) });
  } catch (e) {}
}
self.addEventListener('message', e => { if (e.data === 'wex-flush') e.waitUntil(wexRcptFlush().then(wexOpenSignal)); });


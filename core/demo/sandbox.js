/* Übungsmodus aller Wex-Apps (außer Strichliste, die hat ihre eigene Technik unter demo/): wird im <head> nur geladen, wenn in diesem Tab
   eine Übung läuft (sessionStorage „wexdemo_<Kürzel>“). Schirmt die App vollständig ab, bevor ihr Code startet:
   eigener Speicher nur für diesen Tab, keine Verbindung zu fremden Servern, kein Push, kein Service-Worker-Zugriff.
   Der Schlüssel ist je App verschieden: In WexApps teilen sich alle eingebetteten Apps den sessionStorage. */
(function () {
  var k = window.__DEMOK, s = window.sessionStorage, P = 'demo_' + k + ':', real = window.localStorage;
  var on = function () { return s.getItem('wexdemo_' + k) !== null; };   // nach „Beenden“ nichts mehr ablegen
  var ks = function () { return Object.keys(s).filter(function (x) { return x.indexOf(P) === 0; }); };
  var sh = { getItem: function (x) { return s.getItem(P + x); }, setItem: function (x, v) { if (on()) s.setItem(P + x, String(v)); }, removeItem: function (x) { s.removeItem(P + x); },
    clear: function () { ks().forEach(function (x) { s.removeItem(x); }); }, key: function (i) { var a = ks(); return a[i] ? a[i].slice(P.length) : null; } };
  Object.defineProperty(sh, 'length', { get: function () { return ks().length; } });
  // Hell/Dunkel und große Schrift wie eingestellt; Hinweise, die sonst nur einmal kommen, in der Übung weglassen
  ['wex_theme', 'strichliste_a11y'].forEach(function (x) { try { var v = real.getItem(x); if (v && sh.getItem(x) === null) sh.setItem(x, v); } catch (e) {} });
  [['wex_nd_std', '1'], ['wex_fab_hint', '1'], ['wexstunden_notifask', '1'], ['wex_inst_done', '1'], ['apps_fab', '{"s":"r","y":0.4}']].forEach(function (x) { if (sh.getItem(x[0]) === null) sh.setItem(x[0], x[1]); });
  Object.defineProperty(window, 'localStorage', { configurable: true, get: function () { return sh; } });
  // Nur Dateien dieser Seite laden, nichts nach außen senden
  var same = function (u) { try { var x = new URL(u && u.url ? u.url : u, location.href); return x.origin === location.origin || x.protocol === 'data:' || x.protocol === 'blob:'; } catch (e) { return false; } };
  var f0 = window.fetch;
  window.fetch = function (u, o) { return same(u) ? f0.call(window, u, o) : Promise.reject(new TypeError('Übung: keine Verbindung nach außen')); };
  try { navigator.sendBeacon = function () { return false; }; } catch (e) {}
  var o0 = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (m, u) { if (!same(u)) throw new Error('Übung: keine Verbindung nach außen'); return o0.apply(this, arguments); };
  // Kein Push, keine echte Push-Anmeldung anfassen
  try { var N = function () {}; N.permission = 'denied'; N.requestPermission = function () { return Promise.resolve('denied'); }; Object.defineProperty(window, 'Notification', { configurable: true, value: N }); } catch (e) {}
  try {
    var no = function () {}, sw = { controller: null, ready: new Promise(no), register: function () { return new Promise(no); }, getRegistration: function () { return Promise.resolve(undefined); }, getRegistrations: function () { return Promise.resolve([]); },
      addEventListener: no, removeEventListener: no, dispatchEvent: function () { return true; }, startMessages: no };
    Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: sw });
  } catch (e) {}
  try { navigator.setAppBadge = navigator.clearAppBadge = function () { return Promise.resolve(); }; } catch (e) {}
  // Fester Standort (z. B. „Standort teilen“)
  try { var pos = function () { return { coords: { latitude: 48.4773, longitude: 8.9355, accuracy: 12 }, timestamp: Date.now() }; };
    Object.defineProperty(navigator, 'geolocation', { configurable: true, value: { getCurrentPosition: function (ok) { setTimeout(function () { ok(pos()); }, 300); }, watchPosition: function (ok) { setTimeout(function () { ok(pos()); }, 300); return 1; }, clearWatch: no } }); } catch (e) {}
  window.__demoBox = true;
  addEventListener('demo-exit', function () { if (window.wexDemo) wexDemo.exit(); });
  addEventListener('DOMContentLoaded', function () { import('/wexhainis-stundentracker/core/demo/coach.js').then(function (m) { return m.start(); }).catch(function (e) { console.error('Übung', e); if (window.wexDemo) wexDemo.exit(); }); });
})();

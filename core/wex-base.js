/* WexBase – gemeinsame Hilfsfunktionen aller Wexhainer-Apps (Strichliste, Stundentracker, WexSuperAdmin, WexUmzug)
   Liegt NUR hier: /wexhainis-stundentracker/core/wex-base.js. Wird VOR dem App-Code geladen (normales Skript, globale Namen).
   Stellt bereit: fxMode/fxApply/fxSet/FXL/RM, hap, checkPop, binDrop, collapseRow, lastRow, byeAnim, rlOverlay/softReload,
   ZW/ZW_RE/zwRun/wakeZw (schlafende Wespe), confetti, pageFade, planeFly, handMode, window.wexEgg (Wespen & Easter Eggs),
   Wischgesten auf Zeilen, Knopf-Rückmeldung, Haken-Animation, Ranglisten-Gleiten.
   Braucht von der App (falls vorhanden, über window): toast, dndOn, viewSig, themeFlip, titleBreak.
   Nur abwärtskompatibel ändern: alte App-Stände laden immer die neueste Datei. */
'use strict';
window.WEX_BASE_VERSION = '1.53.1';
/* ---------- In WexApps eingebettet (iframe der Start-App) ----------
   WexApps meldet per postMessage { wexVis: true/false }, ob diese App gerade vorne liegt. Liegt sie im Hintergrund,
   gilt die Seite als verborgen (document.hidden / visibilityState): kein „online“, Updates laden nur dann neu, Animationen ruhen. */
(function () {
  let emb = false; try { emb = window.top !== window && window.parent.location.origin === location.origin; } catch (e) { emb = false; }
  window.WEX_EMBED = emb; if (!emb) return;
  document.documentElement.classList.add('wex-emb');
  let vis = true;
  const P = Document.prototype, dH = Object.getOwnPropertyDescriptor(P, 'hidden'), dV = Object.getOwnPropertyDescriptor(P, 'visibilityState');
  try {
    if (dH && dH.get) Object.defineProperty(document, 'hidden', { configurable: true, get: () => !vis || dH.get.call(document) });
    if (dV && dV.get) Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => vis ? dV.get.call(document) : 'hidden' });
  } catch (e) {}
  addEventListener('message', e => {
    if (e.origin !== location.origin || !e.data || typeof e.data.wexVis !== 'boolean' || e.data.wexVis === vis) return;
    vis = e.data.wexVis; document.dispatchEvent(new Event('visibilitychange'));
  });
})();
/* ---------- Seite fertig aufgebaut? ----------
   const done = wexSettle(document, 400); regelmäßig aufrufen (etwa alle 80 ms): true, sobald keine Platzhalter („Lade …“, .skel) mehr zu sehen
   sind, Schrift, sichtbare Bilder und alle laufenden Datenabfragen (wexLoadN, zählt wexHook) da sind und sich Höhe und Text seit `still` ms nicht geändert haben. Bleibt eine Seite unruhig (Uhr, laufende
   Zahlen), gilt sie `max` ms nach dem letzten Platzhalter trotzdem als fertig. Genutzt vom Ladebildschirm in WexApps und vom Intro. */
window.wexSettle = (doc, still = 400, max = 2000) => {
  let sig = '', t = 0, t1 = 0;
  const vis = x => x.getClientRects().length > 0;
  return () => {
    const now = performance.now(), b = doc.body; if (!b || doc.readyState === 'loading') return false;
    const txt = b.innerText;
    if (txt.trim().length < 41 || [...doc.querySelectorAll('.skel')].some(vis) || [...doc.querySelectorAll('.empty')].some(x => /^(Lade|Prüfe) /.test(x.textContent) && vis(x)) || [...doc.querySelectorAll('.kwait')].some(x => !x.closest('.kwbox') && vis(x))) { t1 = 0; sig = ''; return false; }
    if (!t1) t1 = now;
    const H = (doc.defaultView || window).innerHeight, s = doc.documentElement.scrollHeight + ':' + txt.length;
    if (s !== sig) { sig = s; t = now; }
    const rest = [...doc.images].some(i => { if (i.complete || !i.getAttribute('src')) return false; const r = i.getBoundingClientRect(); return r.width > 0 && r.top < H && r.bottom > 0; }) || !!(doc.fonts && doc.fonts.status === 'loading') || (doc.defaultView && doc.defaultView.wexLoadN > 0);
    return (!rest && now - t >= still) || now - t1 >= max;
  };
};
/* ---------- „gedrückt halten“ absichern (button.hold, alle Apps) ----------
   Android wertet langes Drücken als eigene Geste und kann die Berührung dabei abbrechen; dann bricht auch der Halte-Knopf ab.
   Deshalb bekommt der Knopf die Berührung allein. Klappt das Halten der App trotzdem nicht, bestätigt der Kern nach 1,1 s selbst
   (Eingabetaste am Knopf, das kann jede App). Nach zwei Fehlversuchen (oder einem Abbruch durch das Handy) reicht danach ein Tippen. */
(function () {
  let t = null; const seen = new WeakMap();
  const live = x => !x.done && x.b.isConnected && x.b.classList.contains('hold') && !x.b.disabled && x.b.offsetParent !== null && x.b.textContent === x.txt;
  const fire = x => { x.done = true; x.b.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); };
  document.addEventListener('touchstart', e => {
    const b = e.target && e.target.closest && e.target.closest('button.hold'); if (t) { clearTimeout(t.tm); t = null; }
    if (!b || b.disabled || e.touches.length !== 1) return;
    if (e.cancelable) e.preventDefault();
    const x = t = { b, txt: b.textContent, tap: b.dataset.holdtap === b.textContent, done: false, tm: 0 };
    x.tm = setTimeout(() => { if (t === x && live(x)) fire(x); }, 1100);
  }, { passive: false, capture: true });
  const end = (e, cancel) => {
    const x = t; if (!x) return; t = null; clearTimeout(x.tm);
    setTimeout(() => {
      if (!live(x)) return;
      const p = e.changedTouches && e.changedTouches[0], r = x.b.getBoundingClientRect(), on = !!p && p.clientX >= r.left && p.clientX <= r.right && p.clientY >= r.top && p.clientY <= r.bottom;
      if (x.tap) { if (on && !cancel) fire(x); return; }
      if (!on && !cancel) return;   // Finger bewusst weggezogen
      const s = seen.get(x.b), n = (s && s.txt === x.txt ? s.n : 0) + (cancel ? 2 : 1); seen.set(x.b, { txt: x.txt, n });
      if (n >= 2 && /gedrückt halten/.test(x.txt)) { x.b.textContent = x.txt.replace('gedrückt halten', 'jetzt tippen'); x.b.dataset.holdtap = x.b.textContent; }
    }, 0);
  };
  document.addEventListener('touchend', e => end(e, false), true); document.addEventListener('touchcancel', e => end(e, true), true);
  document.addEventListener('click', e => { if (t && e.target === t.b) t.done = true; }, true);
})();
/* ---------- Kein versehentliches Zoomen als App (eingebettet oder auf dem Home-Bildschirm) ----------
   Schon 1–2 % Zoom schieben die feste Leiste aus dem Bild, und Wischen verschiebt dann den Ausschnitt statt zu scrollen.
   Im Browser-Tab bleibt der Zoom. Größere Schrift gibt es in den Einstellungen des Handys und der Apps. */
(function () {
  let app = !!window.WEX_EMBED; try { app = app || navigator.standalone === true || matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches; } catch (e) {}
  if (!app) return;
  document.documentElement.style.touchAction = 'pan-x pan-y';
  const m = document.querySelector('meta[name=viewport]'); if (m && !/user-scalable/.test(m.content)) m.content += ', maximum-scale=1, user-scalable=no';
})();
/* ---------- Sichtbarer Bereich + Bildschirmtastatur (auch in WexApps) ----------
   iOS verkleinert ein iframe nicht, wenn die Tastatur aufgeht; das sieht nur die äußere Seite (WexApps).
   wexVV() gibt den sichtbaren Teil dieser Seite in eigenen Koordinaten: { t, h } (Pixel ab oben, Höhe).
   <html> bekommt die Klasse wexkb, solange die Tastatur offen ist (dann unten kein Abstand für den Home-Balken),
   und --wexvvt/--wexvvh. Bei jeder Änderung: Ereignis „wexvv“ auf window.
   Eingebettet: Hat das iframe selbst einen Home-Balken-Abstand (env), bekommt WexApps die Klasse frsab (kein doppelter Abstand). */
(function () {
  const R = document.documentElement, emb = !!window.WEX_EMBED;
  let W = window; try { if (emb && window.parent.visualViewport && window.frameElement) W = window.parent; } catch (e) { W = window; }
  const vv = W.visualViewport;
  /* Höhe ohne Tastatur: iOS verkleinert je nach Lage auch innerHeight, deshalb die größte je Breite gemessene Höhe merken */
  let bw = 0, bh = 0;
  const base = () => { const w = W.innerWidth, h = Math.max(W.innerHeight, W.document.documentElement.clientHeight); if (w !== bw) { bw = w; bh = 0; } return bh = Math.max(bh, h); };
  /* wexUnpan(): iOS schiebt beim Antippen eines Felds die ganze (äußere) Seite nach oben, ohne dass getBoundingClientRect das zeigt.
     Nur aufrufen, wenn die App das Feld selbst über der Tastatur hält (Chat) – sonst läge es dahinter. */
  /* wexUnpan(pos): statt an den Seitenanfang zurück an die mit wexScr() gemerkte Stelle (Fenster über einer gescrollten Seite) */
  window.wexScr = () => { try { return [W.scrollY, window.scrollY]; } catch (e) { return [0, window.scrollY]; } };
  window.wexUnpan = pos => { try { [W, window].forEach((x, i) => { const v = x.visualViewport, y = pos ? pos[i] : 0; if (Math.abs(x.scrollY - y) > 1 || (v && (v.offsetTop > 0 || v.pageTop > y + 1))) x.scrollTo(0, y); }); } catch (e) {} };
  // Messwerte für die Fehlersuche (Tastatur auf fremden Geräten)
  window.wexVVdbg = () => { try { const r = W !== window ? window.frameElement.getBoundingClientRect() : { top: 0, height: innerHeight }, v = wexVV(), n = Math.round; return [n(base()), n(W.innerHeight), n(vv.height), n(vv.offsetTop), n(vv.pageTop), n(W.scrollY), n(r.top), n(r.height), v.t, v.h, v.kb ? 1 : 0].join('/'); } catch (e) { return ''; } };
  window.wexVV = () => {
    if (!vv) return { t: 0, h: innerHeight, kb: false };
    let t = vv.offsetTop, h = vv.height, full = Math.max(innerHeight, 0); const field = /^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || '');
    if (W !== window) { const r = window.frameElement.getBoundingClientRect(); if (!r.height) return { t: 0, h: 0, kb: false }; full = r.height; const top = Math.max(0, t - r.top), bot = Math.min(r.height, t + h - r.top); t = top; h = Math.max(0, bot - top); }
    // Kein Feld aktiv, also keine Tastatur: Ein viel zu kleiner Wert ist veraltet (z. B. nach Kamera oder Bildauswahl) → ganze Höhe
    if (!field && h < full * .75) { t = 0; h = full; }
    const kb = (base() - vv.height * (vv.scale || 1)) > 120 && field;
    return { t: Math.round(t), h: Math.round(h), kb };
  };
  let raf = 0, last = '';
  const fit = () => { raf = 0; const v = wexVV(); if (!v.h) return; last = v.t + '/' + v.h + '/' + v.kb; R.style.setProperty('--wexvvt', v.t + 'px'); R.style.setProperty('--wexvvh', v.h + 'px'); R.classList.toggle('wexkb', v.kb); if (W !== window) try { W.document.documentElement.classList.toggle('frkb', v.kb); } catch (e) {} dispatchEvent(new CustomEvent('wexvv', { detail: v })); };
  const q = () => { if (!raf) raf = requestAnimationFrame(fit); };
  if (vv) { vv.addEventListener('resize', q); vv.addEventListener('scroll', q); }
  // Nicht jede Änderung wird gemeldet (Rückkehr aus Kamera, Bildauswahl, anderer App): nachmessen und nur bei Abweichung neu anpassen
  const chkVV = () => { if (document.hidden) return; const v = wexVV(); if (v.h && last !== v.t + '/' + v.h + '/' + v.kb) fit(); };
  setInterval(chkVV, 1000); document.addEventListener('visibilitychange', () => [50, 400].forEach(t => setTimeout(chkVV, t)));
  addEventListener('resize', q); document.addEventListener('focusin', () => [0, 120, 350, 700].forEach(t => setTimeout(q, t))); document.addEventListener('focusout', () => setTimeout(q, 120));
  q();
  if (emb) {
    const chk = () => { try { if (!document.body) return; const d = document.createElement('div'); d.style.cssText = 'position:fixed;bottom:0;height:env(safe-area-inset-bottom,0px);width:1px;visibility:hidden;pointer-events:none'; document.body.appendChild(d); const v = d.getBoundingClientRect().height; d.remove(); window.parent.document.documentElement.classList.toggle('frsab', v > 0); } catch (e) {} };
    if (document.body) chk(); else addEventListener('DOMContentLoaded', chk);
  }
})();
/* ---------- Fehler erkennen und melden (alle Wex-Apps) ----------
   Fängt Programmfehler (error, unhandledrejection) und Fehler-Hinweise der App (#toast, „Fehler: …“) ab und bietet oben „Melden“ an.
   Das Formular kommt aus wexContact (Apps mit eigenem Formular: wexContact({ …, silent: true })). Pro Fehler höchstens einmal am Tag,
   höchstens 3 Hinweise je Start; nie ohne Anmeldung, nie im Übungsmodus, nicht bei Netzproblemen. Vor der Anmeldung: bleibt vorgemerkt.
   Technische Details ohne E-Mails, Kennungen und Link-Parameter, weil sie über „An Claude geben“ öffentlich werden können. */
(function () {
  const K = 'wex_errs', E = window.wexErr = { ui: null, busy: false }, ring = [];
  let q = null, n = 0, bar = null, tm = 0;
  const scrub = t => String(t == null ? '' : t).replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '[E-Mail]').replace(/\?[^\s:)'"]+/g, '?…').split(location.origin).join('').replace(/\b(?=\w*\d)(?=\w*[A-Za-z])\w{18,}\b/g, '[ID]');
  const txt = x => x && (x.code || x.message) ? [x.code, x.message].filter(Boolean).join(': ') : String(x);
  ['warn', 'error'].forEach(k => { const o = console[k]; console[k] = function (...a) { try { ring.push(scrub(a.map(x => x && typeof x === 'object' ? x.message || x.code ? txt(x) : '{…}' : String(x)).join(' ')).slice(0, 160)); if (ring.length > 4) ring.shift(); } catch (e) {} return o.apply(this, a); }; });
  const NOISE = /ResizeObserver|^Script error|AbortError|aborted|NotAllowedError|user denied|Failed to fetch|Load failed|NetworkError|network-request-failed|unavailable|client is offline|offline|Verbindung|Internet|timed? ?out|chrome-extension|webkit-masked|moz-extension|Failed to update a ServiceWorker|newestWorker|IndexedDB|Indexed Database|wrong-password|invalid-credential|invalid-email|user-not-found|popup-closed/i;
  function add(kind, msg, stack) {
    try {
      msg = scrub(msg).trim().slice(0, 300); if (!msg || NOISE.test(msg) || NOISE.test(String(stack || '').slice(0, 200)) || window.__DEMO || E.busy || bar || navigator.onLine === false || n >= 3) return;
      const sig = msg.replace(/\d+/g, '#').slice(0, 120), now = Date.now(); let L = {}; try { L = JSON.parse(localStorage.getItem(K) || '{}'); } catch (e) {}
      Object.keys(L).forEach(k => { if (now - L[k] > 864e5) delete L[k]; }); if (L[sig] || (q && q.sig === sig)) return;
      const d = [kind + ': ' + msg, scrub(stack || '').split('\n').map(l => l.trim()).filter(l => l && !msg.includes(l) && !l.endsWith(msg)).slice(0, 8).join('\n'), 'Seite: ' + location.pathname + (window.WEX_EMBED ? ' (in WexApps)' : '') + ' · Kern ' + WEX_BASE_VERSION, ring.length ? 'Davor: ' + ring.join(' | ') : ''].filter(Boolean).join('\n').slice(0, 1800);
      q = { sig, msg, det: d, L, t: now }; offer();
    } catch (e) {}
  }
  function offer() {
    if (!q || bar || !E.ui || !E.ui.ok() || !document.body) return; if (Date.now() - q.t > 60e3) { q = null; return; }   // zu alt: Bildschirm passt nicht mehr dazu
    const x = q; q = null; n++; x.L[x.sig] = Date.now(); try { localStorage.setItem(K, JSON.stringify(x.L)); } catch (e) {}
    bar = document.createElement('div'); bar.id = 'wexErrB'; bar.setAttribute('role', 'alert');
    bar.innerHTML = '<span><b>Da ist etwas schiefgelaufen.</b><small>Mit Screenshot an den Admin melden?</small></span><button type="button" class="go">Melden</button><button type="button" class="x" aria-label="Schließen">✕</button>';
    const off = () => { clearTimeout(tm); if (bar) bar.remove(); bar = null; };
    bar.querySelector('.go').onclick = () => { off(); E.ui.open({ msg: x.msg, det: x.det }); }; bar.querySelector('.x').onclick = off;
    document.body.append(bar); tm = setTimeout(off, 20000);
  }
  E.ready = offer; E.add = add;
  addEventListener('error', e => { if (e.message || e.error) add('Programmfehler', e.message || txt(e.error), (e.error && e.error.stack) || (e.filename ? e.filename + ':' + e.lineno + ':' + e.colno : '')); });
  addEventListener('unhandledrejection', e => { const r = e.reason; add('Programmfehler', r && r.name === 'AbortError' ? 'AbortError' : txt(r), r && r.stack); });
  const watch = () => { const t = document.getElementById('toast'); if (!t || !window.MutationObserver) return; let last = '', lt = 0;
    new MutationObserver(() => { const m = [...(t.children.length ? t.children : [t])].map(c => c.textContent.trim()).find(s => /^\W*(Fehler\b|Nicht gesendet|Nicht gespeichert)|fehlgeschlagen|hat nicht geklappt/i.test(s)); if (!m || (m === last && Date.now() - lt < 5000)) return; last = m; lt = Date.now(); add('Hinweis in der App', m, ''); }).observe(t, { childList: true, characterData: true, subtree: true }); };
  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', watch); else watch();
  /* wexShot(): Bild des sichtbaren Bereichs als JPEG (Data-URL). Browser dürfen den Bildschirm nicht selbst aufnehmen, darum zeichnet
     html2canvas-pro (MIT, core/html2canvas-pro.min.js, lädt erst bei Bedarf) die Seite nach. Rahmen anderer Apps bleiben leer.
     We(x) Chat: alle Texte und Bilder unkenntlich – private Chats darf auch der Super-Admin nicht lesen. Das nie lockern. */
  const PRIV = location.pathname.split('/')[1] === 'wexhainis-chat';
  const lim = (p, ms) => Promise.race([p, new Promise((a, b) => setTimeout(() => b(new Error('Zeit abgelaufen')), ms))]);
  let lib = null;
  const load = () => lib || (lib = new Promise((ok, no) => { const s = document.createElement('script'); s.src = '/wexhainis-stundentracker/core/html2canvas-pro.min.js'; s.onload = () => ok(window.html2canvas); s.onerror = () => { lib = null; no(new Error('Screenshot-Baustein fehlt')); }; document.head.append(s); }));
  function mask(doc) {
    const keep = 'header.top,#nav,#foot,.wexfbW,script,style', w = doc.createTreeWalker(doc.body, 4), T = []; while (w.nextNode()) T.push(w.currentNode);
    T.forEach(t => { if (!t.parentElement || !t.parentElement.closest(keep)) t.data = t.data.replace(/[^\s]/g, '•'); });
    doc.body.querySelectorAll('img,video,canvas,picture').forEach(i => { if (!i.closest(keep)) { i.removeAttribute('src'); i.removeAttribute('srcset'); i.style.visibility = 'hidden'; } });
    doc.body.querySelectorAll('input,textarea').forEach(i => { i.removeAttribute('placeholder'); i.value = i.value ? '•••' : ''; i.setAttribute('value', i.value); if (i.tagName === 'TEXTAREA') i.textContent = i.value; });
    doc.body.querySelectorAll('[style*="url("]').forEach(i => { i.style.backgroundImage = 'none'; });
  }
  window.wexShot = async () => {
    const h2c = await lim(load(), 10000), bg = [document.body, document.documentElement].map(x => getComputedStyle(x).backgroundColor).find(c => c && !/^(transparent|rgba\(0, 0, 0, 0\))$/.test(c)) || '#fff';
    const cv = await lim(h2c(document.body, { x: scrollX, y: scrollY, width: innerWidth, height: innerHeight, windowWidth: innerWidth, windowHeight: innerHeight, scale: Math.min(2, devicePixelRatio || 1, 1400 / innerWidth), logging: false, useCORS: true, imageTimeout: 3000, backgroundColor: bg,
      ignoreElements: el => el.tagName === 'IFRAME' || el.id === 'wexErrB' || (el.classList && el.classList.contains('wexfbM')), onclone: d => { const s = d.createElement('style'); s.textContent = '*,*::before,*::after{animation-duration:0s!important;animation-delay:0s!important;animation-iteration-count:1!important;transition:none!important}body{min-height:100vh!important}'; d.head.append(s);   // Animationen am Ende zeigen; kurze Seiten: sonst fehlt die Leiste unten
        if (PRIV) mask(d); } }), 15000);
    let c = cv, d = '', k = .8; const enc = () => { d = c.toDataURL('image/jpeg', k); }; enc();
    while (d.length > 450000 && k > .45) { k -= .12; enc(); }
    if (d.length > 700000) { const s = document.createElement('canvas'); s.width = cv.width / 2; s.height = cv.height / 2; s.getContext('2d').drawImage(cv, 0, 0, s.width, s.height); c = s; k = .6; enc(); }
    if (!d.startsWith('data:image/jpeg') || d.length > 700000) throw new Error('Screenshot zu groß'); return d;
  };
})();
/* ---------- PC-Ansicht ----------
   Ab 1100 px Breite bekommt <html> die Klasse wexpc (CSS in wex-core.css: Seitenleiste statt Menü unten, breiterer Inhalt).
   --wexTop = Unterkante der Kopfzeile (header.top), damit die Seitenleiste darunter beginnt. Ohne sichtbares [data-wexnav] → Klasse wexpc-nonav.
   Wechsel melden: Ereignis „wexpc“ auf window (detail = true/false). Abfrage: window.wexPC(). */
(function () {
  const mq = window.matchMedia ? matchMedia('(min-width: 1100px)') : null, R = document.documentElement;
  const on = () => !!(mq && mq.matches);
  window.wexPC = on;
  const top = () => { const h = document.querySelector('header.top'); R.style.setProperty('--wexTop', h ? Math.max(0, Math.round(h.getBoundingClientRect().bottom)) + 'px' : '0px'); };
  const nav = () => { const n = document.querySelector('[data-wexnav]'); R.classList.toggle('wexpc-nonav', !n || n.hidden); };
  const apply = () => { R.classList.toggle('wexpc', on()); if (on()) { top(); nav(); } };
  apply();
  if (mq) (mq.addEventListener ? mq.addEventListener('change', () => { apply(); dispatchEvent(new CustomEvent('wexpc', { detail: on() })); }) : mq.addListener(apply));
  const start = () => {
    apply();
    const h = document.querySelector('header.top');
    if (h && window.ResizeObserver) new ResizeObserver(() => on() && top()).observe(h);
    if (window.MutationObserver) new MutationObserver(() => on() && nav()).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['hidden'], childList: true });
    addEventListener('resize', () => on() && top());
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
/* ---------- Bewegung ---------- */
const RM = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches || fxMode() === 'aus'; } catch (e) { return false; } };
// Zeile, auf deren Knopf zuletzt getippt wurde (für das Zusammenklappen nach „Löschen“)
let lastRow = null;
// Gelöschtes fällt in einen Mülleimer: Kopie der Zeile schrumpft, kippt und fällt hinein, der Deckel klappt auf
// Haken-Animation bei „Erledigt“, „Genehmigen“, „Freischalten“ & Co.
function checkPop(b) {
  hap(18);
  try {
    if (RM() || !b || (b.nodeType && b.disabled)) return;
    const r = b.nodeType ? b.getBoundingClientRect() : b; if (!r.width) return;   /* Knopf oder vorher gemerkte Position */
    const d = document.createElement('div'); d.setAttribute('aria-hidden', 'true');
    d.style.cssText = 'position:fixed;z-index:99999;pointer-events:none;width:60px;height:60px;border-radius:50%;background:#34c759;box-shadow:0 6px 20px rgba(52,199,89,.5);left:' + (r.left + r.width / 2 - 30) + 'px;top:' + (r.top + r.height / 2 - 30) + 'px';
    d.innerHTML = '<svg viewBox="0 0 24 24" width="60" height="60" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M6.5 12.5l3.8 3.8 7.2-8" pathLength="1" style="stroke-dasharray:1;stroke-dashoffset:1"/></svg>';
    document.body.appendChild(d);
    d.querySelector('path').animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: 320, delay: 140, easing: 'ease-out', fill: 'both' });
    d.animate([{ transform: 'scale(.3)', opacity: 0 }, { transform: 'scale(1.15)', opacity: 1, offset: .3 }, { transform: 'scale(1)', opacity: 1, offset: .4 }, { transform: 'scale(1)', opacity: 1, offset: .78 }, { transform: 'translateY(-14px) scale(.85)', opacity: 0 }], { duration: 1000, easing: 'ease-out' }).onfinish = () => d.remove();
  } catch (e) {}
}
// Knöpfe, die nur etwas zeigen („Erledigte anzeigen“, „Gelesene ausblenden“), sind keine erledigte Aktion: kein Haken, keine Meldung
const WEX_VIEW = /(anzeigen|ansehen|zeigen|einblenden|ausblenden|filtern|laden|suchen)( [·(].*)?$/i;
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('button'); if (!b || b.disabled) return;
  if (b.closest('.tabs, nav, #nav, #navb, #sbar, [role=tablist], summary') || b.hasAttribute('aria-expanded') || b.dataset.t) return; /* Reiter und Menüs sind keine Aktionen */
  const t = (b.textContent || '').trim();
  if (/^(✓\s*)?(Erledigt|Genehmigen|Annehmen|Freischalten|Freigeben|Gelesen|Bestätigen)(?![a-zäöüß])/.test(t) && !WEX_VIEW.test(t) || t === '✓' || /^Stundentracker freigeben/.test(t)) checkPop(b);
}, true);
// Neu laden mit Animation (Update, Herunterziehen): Bildschirm blendet ein, dreht einen Kreis und lädt neu; danach blendet er wieder aus
function rlOverlay(show) {
  if (document.getElementById('rlov')) return document.getElementById('rlov');
  const o = document.createElement('div'); o.id = 'rlov'; o.setAttribute('aria-hidden', 'true');
  o.style.cssText = 'position:fixed;inset:0;z-index:100000;background:var(--bg,#111);display:flex;align-items:center;justify-content:center;transition:opacity .3s;opacity:' + (show ? 1 : 0);
  o.innerHTML = '<style>@keyframes wflap{to{transform:scaleY(.25)}}@keyframes worb{to{transform:rotate(360deg)}}</style><div style="position:relative;width:104px;height:104px"><div style="position:absolute;inset:0;margin:auto;width:46px;height:46px;border:4px solid var(--line,#444);border-top-color:var(--wy,#f5c400);border-radius:50%;animation:spinr .8s linear infinite"></div><div style="position:absolute;inset:0;animation:worb 1.5s linear infinite"><svg viewBox="0 0 40 28" width="34" height="24" style="position:absolute;left:50%;top:0;margin-left:-17px"><g style="animation:wflap .07s linear infinite alternate;transform-box:fill-box;transform-origin:50% 100%"><ellipse cx="17" cy="8" rx="9" ry="5" fill="#fff" fill-opacity=".7" transform="rotate(-25 17 8)"/></g><g style="animation:wflap .07s .03s linear infinite alternate;transform-box:fill-box;transform-origin:50% 100%"><ellipse cx="23" cy="7" rx="8" ry="4.5" fill="#fff" fill-opacity=".6" transform="rotate(-10 23 7)"/></g><path d="M3.5 17L-1 18.5" stroke="#111" stroke-width="1.6" stroke-linecap="round"/><ellipse cx="14" cy="17" rx="11" ry="6.5" fill="#f5c400"/><path d="M10 11.5v11M16 11v12M21 12.2v9.6" stroke="#111" stroke-width="3"/><circle cx="27" cy="16" r="5" fill="#111"/><circle cx="33" cy="16" r="4" fill="#f5c400"/><circle cx="34.6" cy="15" r="1.3" fill="#111"/><path d="M35 12.5q3-4 5-3" stroke="#111" stroke-width="1.1" fill="none" stroke-linecap="round"/></svg></div></div>';
  if (fxMode() !== 'normal') { const w = o.querySelector('[style*="worb"]'); if (w) w.remove(); }
  document.body.appendChild(o); if (!show) requestAnimationFrame(() => { o.style.opacity = '1'; });
  return o;
}
function softReload() {
  try { sessionStorage.setItem('wex_rl', '1'); } catch (e) {}
  if (RM()) { location.reload(); return; }
  rlOverlay(false); setTimeout(() => location.reload(), 360);
}
(function () {
  let f = false; try { f = sessionStorage.getItem('wex_rl') === '1'; sessionStorage.removeItem('wex_rl'); } catch (e) {}
  if (!f) return;
  // nach jedem Neuladen (Update, Herunterziehen, „Update erzwingen“) in allen Apps: „Neu geladen“ mit grünem Haken
  const say = () => setTimeout(() => { try { if (typeof window.toast === 'function') window.toast('Neu geladen'); } catch (e) {} }, 650);
  if (document.readyState === 'complete') say(); else addEventListener('load', say);
  if (RM() || !document.body) return;
  const o = rlOverlay(true), done = () => setTimeout(() => { o.style.opacity = '0'; setTimeout(() => o.remove(), 350); }, 250);
  if (document.readyState === 'complete') done(); else addEventListener('load', done);
  setTimeout(() => { if (o.isConnected) { o.style.opacity = '0'; setTimeout(() => o.remove(), 350); } }, 5000);
})();
// Ziehbare Elemente (touch-action:none, z. B. App-Knopf, Hand-Knopf, Halte-Knöpfe) bekommen die Geste selbst: kein Herunterziehen, kein Neuladen
window.wexDrag = n => { try { for (; n && n.nodeType === 1 && n !== document.body; n = n.parentElement) if (getComputedStyle(n).touchAction === 'none') return true; } catch (e) {} return false; };
// Herunterziehen zum Aktualisieren (nur in der installierten App; im Browser macht das der Browser selbst).
// Nur noch Ersatz: Läuft die Geste aus wex-core.js (window.wexPull), tut dieser Teil nichts.
(function () {
  let st = false; try { st = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true; } catch (e) {}
  if (!st) return;
  let sx = 0, sy = 0, act = false, pull = 0, ind = null;
  const mk = () => {
    if (ind) return ind;
    ind = document.createElement('div'); ind.setAttribute('aria-hidden', 'true');
    ind.style.cssText = 'position:fixed;left:50%;top:calc(env(safe-area-inset-top,0px) + 6px);width:42px;height:42px;margin-left:-21px;border-radius:50%;background:var(--dlg,#222);color:var(--ink,#fff);border:1px solid var(--line,#555);box-shadow:0 6px 18px rgba(0,0,0,.4);z-index:99990;display:flex;align-items:center;justify-content:center;pointer-events:none;opacity:0;transform:translateY(-70px)';
    ind.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 12a8 8 0 11-2.6-5.9"/><path d="M20 4v5h-5"/></svg>';
    document.body.appendChild(ind); return ind;
  };
  const set = (p, anim) => { const i = mk(); i.style.transition = anim ? 'transform .25s,opacity .25s' : 'none'; i.style.opacity = Math.min(1, p / 40); i.style.transform = 'translateY(' + (p - 70) + 'px) rotate(' + (p * 4) + 'deg)'; i.style.color = p >= 64 ? 'var(--wy,#f5c400)' : 'var(--ink,#fff)'; };
  addEventListener('touchstart', e => {
    act = false; pull = 0;
    if (window.wexPull || e.touches.length !== 1 || window.scrollY > 2) return;
    let n = e.target; if (n.closest && n.closest('input,textarea,select,dialog,.modal,#dlg,#modal,.fbov,[role=dialog],video,canvas,#map,#rlov,#ohFab,#ohTrash,#wfab,.fab')) return;
    if (wexDrag(n)) return;
    while (n && n !== document.body) { if (n.scrollTop > 0) return; n = n.parentElement; }
    sx = e.touches[0].clientX; sy = e.touches[0].clientY; act = true;
  }, { passive: true });
  addEventListener('touchmove', e => {
    if (!act) return;
    const d = e.touches[0].clientY - sy;
    if (Math.abs(e.touches[0].clientX - sx) > Math.max(12, d * .5)) { if (pull) set(0, true); pull = 0; act = false; return; }   // zur Seite gewischt: nicht neu laden
    if (d <= 0 || window.scrollY > 2) { if (pull) set(0, true); pull = 0; if (d <= 0) return; act = window.scrollY <= 2; return; }
    pull = Math.min(90, d * .5); set(pull, false);
  }, { passive: true });
  addEventListener('touchend', () => {
    if (!act) return; act = false;
    if (pull >= 64 && !RM()) { const i = mk(); i.style.transition = 'transform .2s'; i.style.transform = 'translateY(10px)'; i.firstChild.animate([{ transform: 'rotate(0)' }, { transform: 'rotate(360deg)' }], { duration: 700, iterations: Infinity }); softReload(); }
    else if (pull) set(0, true);
    pull = 0;
  }, { passive: true });
})();
// Abmelden: „Bis bald“ mit winkender Hand, währenddessen wird abgemeldet
function byeAnim(name, work) {
  const run = Promise.resolve().then(work).catch(e => console.warn('abmelden', e));
  if (RM() || FXL() || !document.body) return run;
  const o = document.createElement('div'); o.setAttribute('aria-hidden', 'true');
  o.style.cssText = 'position:fixed;inset:0;z-index:100000;background:var(--bg,#111);color:var(--ink,#fff);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;opacity:0;transition:opacity .3s;font:700 1.7rem Oswald,system-ui,sans-serif;text-align:center;padding:20px';
  const h = document.createElement('div'); h.textContent = '👋'; h.style.cssText = 'font-size:4.5rem;transform-origin:70% 85%;line-height:1';
  const t = document.createElement('div'); t.textContent = 'Bis bald' + (name ? ', ' + String(name).split(' ')[0] : '') + '!';
  o.append(h, t); document.body.appendChild(o);
  requestAnimationFrame(() => { o.style.opacity = '1'; });
  h.animate([{ transform: 'rotate(0)' }, { transform: 'rotate(24deg)' }, { transform: 'rotate(-14deg)' }, { transform: 'rotate(22deg)' }, { transform: 'rotate(-10deg)' }, { transform: 'rotate(0)' }], { duration: 1000, delay: 250, easing: 'ease-in-out' });
  return Promise.all([run, new Promise(r => setTimeout(r, 1400))]).then(() => { o.style.opacity = '0'; setTimeout(() => o.remove(), 350); });
}
// Effekte: Normal / Dezent (nur Haken, Zahlen, Überblenden) / Aus – gilt für alle drei Apps auf diesem Handy
function fxMode() { try { const m = localStorage.getItem('wex_fx'); return m === 'dezent' || m === 'aus' ? m : 'normal'; } catch (e) { return 'normal'; } }
function fxApply() { const R = document.documentElement, m = fxMode(); R.classList.toggle('fx-off', m === 'aus'); R.classList.toggle('fx-low', m === 'dezent'); document.querySelectorAll('#fxSeg button').forEach(b => b.classList.toggle('on', b.dataset.m === m)); document.querySelectorAll('[data-fx]').forEach(b => b.classList.toggle('on', b.dataset.fx === m)); }
function fxSet(m) { try { if (m === 'normal') localStorage.removeItem('wex_fx'); else localStorage.setItem('wex_fx', m); } catch (e) {} fxApply(); }
const FXL = () => fxMode() !== 'normal';
fxApply();
// Haptik (kurzes Vibrieren; aus bei Effekte „Aus“)
function hap(p) { try { if (fxMode() !== 'aus' && navigator.vibrate && !(typeof dndOn === 'function' && dndOn())) navigator.vibrate(p); } catch (e) {} }
/* ---------- Lade-Wespe (wexWait, wexWaitBox) ----------
   wexWait(art, text, klein) → HTML: Wespe bei der Arbeit, nur dort, wo man wirklich wartet (kurze Listen behalten graue Platzhalter).
   wexXls(fn, text) → Lade-Wespe für jeden Excel-/CSV-Export: await wexXls(async bereit => { …Datei bauen…; await bereit(); …speichern… }). Neue Exporte immer so.
   Arten: excel (füllt eine Tabelle), kasse (zählt Münzen), film (Kamera), type (Schreibmaschine), box (Kisten ins Regal), album, cup (Pokal), tally (Striche), clock (Stechuhr).
   Text später ändern: Element [data-kwt] beschreiben, nicht neu zeichnen, sonst beginnt die Bewegung von vorn.
   wexWaitBox(art, text) → { text(t), done() }: Karte über der Seite für längere Vorgänge ohne eigenen Platz. Kommt sofort, bleibt mindestens HOLD, sperrt nichts.
   await wexHold(t0): wartet, bis seit t0 (Date.now() beim Start) mindestens HOLD vergangen ist, damit die Wespe immer zu sehen ist. Nur beim ersten Laden,
   nie wenn schon Daten da sind. Bei „weniger Bewegung“ und in der Übung ohne Wartezeit.
   Bei Effekte „Aus“ oder „Bewegung reduzieren“ steht das Bild still. Aussehen: .kwait in wex-core.css (bewegt nur transform und opacity). */
(function () {
  const G = '#f5c400', K = '#111', L = 'stroke="currentColor" fill="none" stroke-linecap="round"';
  const hat = {
    visor: '<path d="M80 38Q82 24 97 24Q112 24 114 38Q97 32 80 38Z" fill="#2f8f5b"/><path d="M80 38Q98 31 119 40Q117 43 113 42Q97 36 81 41Z" fill="#1f6b42"/>',
    cap: '<path d="M81 37Q82 25 97 25Q112 25 113 37Q97 32 81 37Z" fill="#c8402f"/><path d="M96 33Q110 32 121 38Q112 41 98 38Z" fill="#93291c"/>',
    beret: '<path d="M80 35Q78 22 97 23Q118 22 115 33Q98 29 80 35Z" fill="#5a4a8c"/><path d="M96 23v-4" stroke="#5a4a8c" stroke-width="2.4" stroke-linecap="round"/>',
    phones: '<path d="M80.500 43Q79 24.500 97 24.500Q115 24.500 113.500 43" stroke="#d94b4b" stroke-width="3.6" fill="none"/><rect x="77" y="38" width="7" height="13" rx="3.500" fill="#a52c2c"/><rect x="110.500" y="38" width="6" height="13" rx="3" fill="#a52c2c"/>',
    helm: '<path d="M81 37Q81 22 97 22Q113 22 113 37Z" fill="#f07800"/><path d="M93 23Q97 20 101 23V35H93Z" fill="#ffa03c"/><path d="M77 38Q97 31 118 38" stroke="#b85a00" stroke-width="3.400" stroke-linecap="round" fill="none"/>',
    none: ''
  };
  const wasp = (h, arm, specs) => '<g class="kb"><g class="kf" fill="#fff" stroke="#a9a493" stroke-width="1"><ellipse cx="78" cy="58" rx="9" ry="17" transform="rotate(-48 78 58)" fill-opacity=".8"/><ellipse cx="80" cy="70" rx="6" ry="12" transform="rotate(-72 80 70)" fill-opacity=".65"/></g>' +
    `<ellipse cx="96" cy="78" rx="16" ry="22" fill="${G}"/><path d="M81.500 70Q96 75 110.500 70M80 80Q96 85 112 80M83 90Q96 95 109 90" stroke="${K}" stroke-width="5" fill="none"/>` +
    `<path d="M91 27Q88 15 80 14M102 27Q105 15 113 15" stroke-width="2.200" ${L}/><circle cx="80" cy="14" r="2.400" fill="currentColor"/><circle cx="113" cy="15" r="2.400" fill="currentColor"/><circle cx="97" cy="42" r="16" fill="${G}"/>` + hat[h] +
    `<g fill="#fff" stroke="${K}" stroke-width="${specs ? 1.6 : .8}"><circle cx="93" cy="45" r="5"/><circle cx="106" cy="45" r="5"/></g>${specs ? `<path d="M98 45h3" stroke="${K}" stroke-width="1.600"/>` : ''}<g class="ke" fill="${K}"><circle cx="93.500" cy="45" r="2"/><circle cx="106.500" cy="45" r="2"/></g><path d="M96 53.500q4 2.500 7.500 0" stroke="${K}" stroke-width="1.700" fill="none" stroke-linecap="round"/>` +
    `<path d="M84 72Q76 82 84 88" stroke-width="3" ${L}/>${arm || `<path class="ka" d="M109 70Q120 70 128 58" stroke-width="3" ${L}/>`}</g>`;
  // Teil i (0–4) erscheint an der Hand und wandert an seinen Platz; h = Höhe der Hand gegenüber dem Platz, x = Abstand zur Hand
  const drop = (i, h, x, s) => `<g class="kc" style="--h:${h}px;--x:${x}px;animation-name:kwC${i}">${s}</g>`;
  const R = [0, 1, 2, 3, 4], ok = (x, y) => `<g class="kp"><path d="M${x - 5} ${y}l3.500 4 7-8" stroke="#1f8a4c" stroke-width="2.800" fill="none" stroke-linecap="round" stroke-linejoin="round"/></g>`;
  const ART = {
    kasse: () => '<g stroke="#8d8877" stroke-width="1.5"><path d="M18 60L24 42H54L62 60Z" fill="#4a483f"/><rect x="26" y="29" width="26" height="14" rx="3" fill="#1d3326"/><rect x="11" y="60" width="56" height="40" rx="4" fill="#38362f"/><rect x="16" y="80" width="46" height="15" rx="2.5" fill="#4a483f"/></g>' +
      `<path d="M34 87.500h10" stroke="${G}" stroke-width="2.6" stroke-linecap="round"/><g fill="#d9d4c4"><circle cx="28" cy="50" r="2"/><circle cx="35.500" cy="50" r="2"/><circle cx="43" cy="50" r="2"/><circle cx="50.500" cy="50" r="2"/><circle cx="25" cy="70" r="2.200"/><circle cx="35" cy="70" r="2.200"/><circle cx="45" cy="70" r="2.200"/><circle cx="55" cy="70" r="2.200" fill="${G}"/></g><text x="39" y="40" text-anchor="middle" font-size="11" font-weight="700" fill="#6fe08f">€</text>` +
      wasp('visor', '', true) + R.map(i => drop(i, i * 6 - 40, -24, `<ellipse cx="152" cy="${95 - i * 6}" rx="14" ry="4.6" fill="${G}" stroke="#7d5f00" stroke-width="1.6"/>`)).join('') + ok(152, 54),
    film: () => { const reel = (x, y) => `<g class="kr" style="transform-origin:${x}px ${y}px"><circle cx="${x}" cy="${y}" r="11" fill="#4a483f" stroke="#8d8877" stroke-width="1.5"/><g fill="#d9d4c4"><circle cx="${x}" cy="${y - 6}" r="2.600"/><circle cx="${x + 5.2}" cy="${y + 3}" r="2.600"/><circle cx="${x - 5.2}" cy="${y + 3}" r="2.600"/></g></g>`;
      return `<path d="M148 72L134 100M148 72V100M148 72L162 100" stroke="#8d8877" stroke-width="3" stroke-linecap="round"/>${reel(139, 35)}${reel(160, 38)}<rect x="130" y="48" width="36" height="25" rx="3" fill="#38362f" stroke="#8d8877" stroke-width="1.5"/><path d="M166 55l11-5v21l-11-5z" fill="#4a483f" stroke="#8d8877" stroke-width="1.5"/><circle class="kd" cx="137" cy="55" r="2.600" fill="#e0402f"/>` +
        wasp('beret', `<path class="kq" d="M109 70Q119 73 130 66" stroke-width="3" ${L}/>`, false) + `<g class="kr" style="transform-origin:130px 66px"><path d="M130 66v-7" stroke="#d9d4c4" stroke-width="2.600" stroke-linecap="round"/><circle cx="130" cy="59" r="2.400" fill="${G}"/></g>`; },
    type: () => `<path d="M118 88H180M124 88V100M174 88V100" stroke="#8d8877" stroke-width="3" stroke-linecap="round"/><g class="kv"><rect x="134" y="38" width="32" height="34" rx="1.500" fill="#fffdf3" stroke="#b8b3a4" stroke-width="1"/>${R.map(i => `<path class="kl" style="animation-name:kwL${i}" d="M139 ${44 + i * 5.500}h${[20, 22, 14, 21, 11][i]}" stroke="#55524a" stroke-width="1.800" stroke-linecap="round"/>`).join('')}<path d="M128 70H172" stroke="#8d8877" stroke-width="5" stroke-linecap="round"/></g><path d="M130 72H170L175 87H125Z" fill="#2f6f8f" stroke="#1c4a61" stroke-width="1.500"/><g fill="#e9e4d4"><circle cx="136" cy="78" r="1.900"/><circle cx="143" cy="78" r="1.900"/><circle cx="150" cy="78" r="1.900"/><circle cx="157" cy="78" r="1.900"/><circle cx="164" cy="78" r="1.900"/><circle cx="139" cy="83" r="1.900"/><circle cx="146" cy="83" r="1.900"/><circle cx="153" cy="83" r="1.900"/><circle cx="160" cy="83" r="1.900"/></g>` +
      wasp('phones', `<path class="kt" d="M109 70Q122 66 134 77" stroke-width="3" ${L}/><path class="kt k2" d="M106 77Q118 74 130 82" stroke-width="3" ${L}/>`, true),
    box: () => { const P = [[128, 82], [152, 82], [128, 57], [152, 57], [140, 32]], C = ['#c98f4e', '#b67c3c', '#d6a263', '#c98f4e', '#b67c3c'];
      return '<path d="M124 101V42M178 101V42M124 75H178M124 50H178M124 100H178" stroke="#8d8877" stroke-width="2.600" stroke-linecap="round"/>' + wasp('cap') + P.map(([x, y], i) => drop(i, 50 - y, 112 - x, `<rect x="${x}" y="${y}" width="22" height="17" rx="1.500" fill="${C[i]}" stroke="#7a4f1f" stroke-width="1.300"/><path d="M${x + 11} ${y}v6" stroke="#f1d9b0" stroke-width="4"/><path d="M${x + 4} ${y + 12}h6" stroke="#7a4f1f" stroke-width="1.300"/>`)).join(''); },
    album: () => { const pg = (x, c1, c2) => `<rect x="${x}" y="58" width="26" height="34" rx="1.500" fill="#fffdf3" stroke="#b8b3a4" stroke-width="1"/><rect x="${x + 4}" y="62" width="18" height="12" rx="1" fill="${c1}"/><rect x="${x + 4}" y="78" width="11" height="9" rx="1" fill="${c2}"/>`;
      return `<path d="M120 54H179V95H120Z" fill="#8c2f39" stroke="#5e1c25" stroke-width="1.500" stroke-linejoin="round"/><path d="M130 95L126 101M169 95L173 101" stroke="#8d8877" stroke-width="3" stroke-linecap="round"/>${pg(123.5, '#7fb8d8', G)}${pg(149.5, '#e58a4a', '#7dbb74')}<g class="kg">${pg(149.5, '#d678a0', '#7fb8d8')}</g>` + wasp('none', '', true); },
    cup: () => `<path d="M134 101H166V94H134Z" fill="#4a483f" stroke="#8d8877" stroke-width="1.500"/><path d="M146 94Q149 82 149 78H151Q151 82 154 94Z" fill="#d9a400" stroke="#7d5f00" stroke-width="1.300"/><path d="M135 50Q122 50 126 61Q129 69 139 69M165 50Q178 50 174 61Q171 69 161 69" fill="none" stroke="#d9a400" stroke-width="3.400"/><path d="M134 44H166Q167 78 150 79Q133 78 134 44Z" fill="${G}" stroke="#7d5f00" stroke-width="1.500"/><path d="M141 50Q141 65 146 71" stroke="#fff6c4" stroke-width="3" fill="none" stroke-linecap="round"/><text x="152" y="66" text-anchor="middle" font-size="13" font-weight="700" fill="#7d5f00">1</text>` +
      wasp('none', `<g class="kw"><path d="M109 70Q120 72 133 62" stroke-width="3" ${L}/><path d="M129 56Q137 53 142 59Q143 66 137 69Q129 69 129 56Z" fill="#fffdf3" stroke="#a9a493" stroke-width="1.200"/></g>`) + [[172, 38, 0], [130, 36, .8], [160, 32, 1.6]].map(([x, y, d]) => `<path class="kx" style="animation-delay:${d}s;transform-origin:${x}px ${y}px" d="M${x} ${y - 6}L${x + 1.600} ${y - 1.600}L${x + 6} ${y}L${x + 1.600} ${y + 1.600}L${x} ${y + 6}L${x - 1.600} ${y + 1.600}L${x - 6} ${y}L${x - 1.600} ${y - 1.600}Z" fill="${G}" stroke="#b98d00" stroke-width=".6"/>`).join(''),
    tally: () => `<path d="M153 88L146 101M153 88L160 101" stroke="#8d8877" stroke-width="3" stroke-linecap="round"/><circle cx="153" cy="64" r="26" fill="#f3e7cb" stroke="#b99c62" stroke-width="2"/><circle cx="153" cy="64" r="21.500" fill="none" stroke="#c23b2c" stroke-width="1.200"/>${R.map(i => i < 4 ? `<path class="kl" style="animation-name:kwL${i}" d="M${143 + i * 6.500} 54v20" stroke="#2b2a26" stroke-width="2.800" stroke-linecap="round"/>` : `<path class="kl" style="animation-name:kwL4" d="M139 70L167 58" stroke="#c23b2c" stroke-width="2.800" stroke-linecap="round"/>`).join('')}` +
      wasp('none', `<g class="ka"><path d="M109 70Q119 73 127 65" stroke-width="3" ${L}/><path d="M122 72L135 58" stroke="#e08a2c" stroke-width="3.600"/><path d="M135 58l3.200-3.500" stroke="#2b2a26" stroke-width="2.600" stroke-linecap="round"/></g>`),
    // Excel: füllt eine Tabelle, Zelle für Zelle
    excel: () => `<path d="M154 92V100M140 101H168" stroke="#8d8877" stroke-width="3" stroke-linecap="round"/><rect x="128" y="32" width="52" height="60" rx="4" fill="#fffdf3" stroke="#8d8877" stroke-width="1.600"/><path d="M128 44V36Q128 32 132 32H176Q180 32 180 36V44Z" fill="#1f8a4c"/><path d="M151 35.500l6 6M157 35.500l-6 6" stroke="#fff" stroke-width="2.200" stroke-linecap="round"/><path d="M128 54H180M128 64H180M128 74H180M145 44V92M163 44V92M128 84H180" stroke="#c9c4b4" stroke-width="1"/>${R.map(i => { const y = 49 + i * 10 - (i === 4 ? 1 : 0); return `<g class="kl" style="animation-name:kwL${i}"><path d="M131.500 ${y}h${[10, 8, 10, 7, 10][i]}" stroke="#55524a" stroke-width="2.200" stroke-linecap="round"/><path d="M148.500 ${y}h${[9, 11, 7, 10, 11][i]}" stroke="#1f8a4c" stroke-width="3.600" stroke-linecap="round"/><path d="M166.500 ${y}h${[8, 6, 9, 9, 7][i]}" stroke="${G}" stroke-width="3.600" stroke-linecap="round"/></g>`; }).join('')}` +
      wasp('visor', '', true),
    // Umleitung: Bauhelm und Kelle, daneben das gelbe Schild mit laufendem Pfeil
    umleitung: () => `<path d="M154 100V56M142 101H166" stroke="#8d8877" stroke-width="3" stroke-linecap="round"/><rect x="128" y="24" width="52" height="34" rx="3" fill="${G}" stroke="${K}" stroke-width="1.800"/><text x="154" y="36" text-anchor="middle" font-size="9.500" font-weight="700" fill="${K}">Umleitung</text><g class="kv"><path d="M139 47.500h22" stroke="${K}" stroke-width="4"/><path d="M160 41l10 6.500-10 6.500z" fill="${K}"/></g>` +
      `<rect x="130" y="72" width="48" height="10" rx="2" fill="#fff" stroke="#8d8877" stroke-width="1"/><path d="M134 82l6-10h7l-6 10zM148 82l6-10h7l-6 10zM162 82l6-10h7l-6 10z" fill="#d93a2b"/><circle class="kd" cx="133" cy="68" r="3" fill="#ff9a1f"/><circle class="kd" cx="175" cy="68" r="3" fill="#ff9a1f" style="animation-delay:.5s"/>` +
      wasp('helm', `<g class="kq"><path d="M109 70Q117 72 121 62" stroke-width="3" ${L}/><path d="M121 64V50" stroke="#8d8877" stroke-width="2.400" stroke-linecap="round"/><circle cx="121" cy="45" r="6.500" fill="#fff" stroke="#d93a2b" stroke-width="2.600"/><circle cx="121" cy="45" r="2.400" fill="#d93a2b"/></g>`),
    clock: () => `<rect x="134" y="28" width="40" height="72" rx="4" fill="#38362f" stroke="#8d8877" stroke-width="1.500"/><circle cx="154" cy="47" r="13" fill="#fffdf3" stroke="#8d8877" stroke-width="1.500"/><path d="M154 37v2.500M154 54.500V57M144 47h2.500M161.500 47H164" stroke="${K}" stroke-width="1.500"/><path class="kr ks" style="transform-origin:154px 47px" d="M154 47v-8" stroke="${K}" stroke-width="2" stroke-linecap="round"/><path class="kr k3" style="transform-origin:154px 47px" d="M154 47v-5.500" stroke="#c23b2c" stroke-width="2.400" stroke-linecap="round"/><rect x="140" y="68" width="28" height="5" rx="2" fill="${K}"/><circle class="kd" cx="167" cy="91" r="2.200" fill="#6fe08f"/><path d="M142 91h14" stroke="${G}" stroke-width="2.600" stroke-linecap="round"/>` +
      wasp('cap', `<g class="kz"><path d="M109 72Q122 78 136 70" stroke-width="3" ${L}/><path d="M136 60H156V84H136Z" fill="#fffdf3" stroke="#b8b3a4" stroke-width="1.200"/><path d="M139.500 65.500h13M139.500 70h13M139.500 74.500h8" stroke="#a9a493" stroke-width="1.500"/></g>`) + `<path d="M134.700 73H173.300V96H134.700Z" fill="#38362f"/><path d="M142 91h14" stroke="${G}" stroke-width="2.600" stroke-linecap="round"/><circle class="kd" cx="167" cy="91" r="2.200" fill="#6fe08f"/>`
  };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  window.wexWait = (art, text, sm) => `<div class="kwait${sm ? ' sm' : ''}${RM() ? ' still' : ''}" role="status"><svg viewBox="0 0 184 112" aria-hidden="true"><path d="M4 101H180" stroke="currentColor" stroke-width="2" stroke-linecap="round" opacity=".25"/>${(ART[art] || ART.kasse)()}</svg><span data-kwt>${esc(text)}</span></div>`;
  const HOLD = 1600, left = t0 => RM() || window.__DEMO ? 0 : Math.max(0, HOLD - (Date.now() - t0));
  window.wexHold = t0 => new Promise(ok => setTimeout(ok, left(t0))); window.wexHold.left = left;
  window.wexWaitBox = (art, text) => {
    let el = null, t = text, end = false, t0 = 0;
    const show = () => { el = document.createElement('div'); el.className = 'kwbox'; el.innerHTML = window.wexWait(art, t); document.body.append(el); t0 = Date.now(); }; show();
    return { text: x => { t = x; const s = el && el.querySelector('[data-kwt]'); if (s) s.textContent = x; },
      done: () => { if (end) return; end = true; setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 260); }, Math.max(RM() ? 700 - (Date.now() - t0) : 0, left(t0))); } };
  };
  let xOn = false;
  window.wexXls = async (fn, text) => { if (xOn) return; xOn = true; const t0 = Date.now(), w = window.wexWaitBox('excel', text || 'Excel wird erstellt …');
    try { await new Promise(ok => setTimeout(ok, 60)); return await fn(() => window.wexHold(t0)); } finally { xOn = false; w.done(); } };   // erst zeichnen, dann rechnen
})();
// Schlafende Wespe bei leeren Listen
/* Mütze der schlafenden Wespe (WEX_HAT): 'x' = Weihnachtsmütze 1.–26. Dezember, 'f' = Fasnetsmütze (orange, gelbe Streifen und Bommel)
   vom 27. Dezember bis Fasnetsdienstag, '' = ohne Mütze ab Aschermittwoch bis Ende November. Aschermittwoch = Ostersonntag − 46 Tage. */
const WEX_HAT = (() => {
  const d = new Date(), m = d.getMonth(), t = d.getDate(), y = d.getFullYear();
  if (m === 11) return t <= 26 ? 'x' : 'f';
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, e = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30,
    l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - e - (c % 4)) % 7, k = Math.floor((a + 11 * e + 22 * l) / 451), mo = Math.floor((e + l - 7 * k + 114) / 31), da = ((e + l - 7 * k + 114) % 31) + 1;
  const ash = new Date(y, mo - 1, da - 46); // Aschermittwoch
  return new Date(y, m, t) < ash ? 'f' : '';
})();
const WEX_XMAS = WEX_HAT === 'x';
const ZW_HAT_X = '<path d="M52.5 33Q54 20 68 17Q71 17 72 20Q76 20 78 27L72 33Q62 37 52.5 33Z" fill="#d94b4b" stroke="#a52c2c" stroke-width=".8" stroke-linejoin="round"/><path d="M52.5 33Q62 37 72 33" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round"/><circle cx="78.5" cy="28.5" r="3.2" fill="#fff" stroke="#ccc" stroke-width=".6"/>';
const ZW_HAT_F = '<path d="M52.5 33Q54 20 68 17Q71 17 72 20Q76 20 78 27L72 33Q62 37 52.5 33Z" fill="#f07800" stroke="#b85a00" stroke-width=".8" stroke-linejoin="round"/><path d="M56.5 27Q63 29.5 70.5 24.5" stroke="#f5c400" stroke-width="2.4" fill="none" stroke-linecap="round"/><path d="M66 19.8Q70 21.5 73.5 21.2" stroke="#f5c400" stroke-width="1.8" fill="none" stroke-linecap="round"/><path d="M52.5 33Q62 37 72 33" stroke="#f5c400" stroke-width="3" fill="none" stroke-linecap="round"/><circle cx="78.5" cy="28.5" r="3.2" fill="#f5c400" stroke="#c99a00" stroke-width=".6"/>';
const ZW = ('<svg class="zw" viewBox="0 0 84 56" width="84" height="56" aria-hidden="true"><path d="M6 51H78" stroke="currentColor" stroke-width="2" stroke-linecap="round" opacity=".25"/><g class="sg"><rect x="49" y="42" width="29" height="9.5" rx="4.5" fill="#ece8dc" stroke="#b8b3a4" stroke-width=".9"/><path d="M55 46.5h17" stroke="#b8b3a4" stroke-width=".8" stroke-dasharray="2 2"/></g><g class="bd"><path d="M19 39L12 41" stroke="#111" stroke-width="2.4" stroke-linecap="round"/><ellipse cx="38" cy="38" rx="20" ry="11" fill="#f5c400"/><path d="M30 28.5v19M38 27.5v21M46 28.5v19" stroke="#111" stroke-width="4"/><ellipse cx="35" cy="28" rx="14" ry="5.5" fill="#fff" fill-opacity=".55" transform="rotate(-10 35 28)"/><g class="bg"><path d="M14 38Q9 46 11 52L17 49L22 52L28 49L33 52L39 49L45 52L51 49L55 37Q42 31 28 32Q19 33 14 38Z" fill="#1c1c26" stroke="#555" stroke-width=".9" stroke-linejoin="round"/><ellipse cx="36" cy="43" rx="7" ry="3.6" fill="#f5c400"/><path d="M29.5 43.2q2.2-3.2 4-1.6l2.5-1 2.5 1q1.8-1.6 4 1.6q-2.4-.6-4 .9l-2.5-1.3-2.5 1.3q-1.6-1.5-4-.9z" fill="#111"/></g><circle cx="62" cy="38" r="9" fill="#111"/><path class="ey" d="M57 37q2.5 3 5 0M64 37q2.5 3 5 0" stroke="#f5c400" stroke-width="1.6" fill="none" stroke-linecap="round"/><g class="eo" style="display:none"><circle cx="59.5" cy="37" r="2.2" fill="#f5c400"/><circle cx="66.5" cy="37" r="2.2" fill="#f5c400"/></g><path d="M66 30q4-6 8-7M62 29q1-7 4-10" stroke="#111" stroke-width="1.5" fill="none" stroke-linecap="round"/><g class="sg"><path d="M52.5 33Q54 20 68 17Q71 17 72 20Q76 20 78 27L72 33Q62 37 52.5 33Z" fill="#d94b4b" stroke="#a52c2c" stroke-width=".8" stroke-linejoin="round"/><path d="M52.5 33Q62 37 72 33" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round"/><circle cx="78.5" cy="28.5" r="3.2" fill="#fff" stroke="#ccc" stroke-width=".6"/></g><g class="bg"><path d="M52.5 35L53.5 19L59 26Q62 24.5 65 26L70.5 19L71.5 35Q62 39 52.5 35Z" fill="#0b0b10" stroke="#555" stroke-width=".8" stroke-linejoin="round"/><path d="M55.5 36l5.5 1.6-5.5 1.8zM68.5 36l-5.5 1.6 5.5 1.8z" fill="#fff"/></g></g><g class="db"><path d="M40 -14V0" stroke="currentColor" stroke-width="1" opacity=".5"/><g class="dbb"><circle cx="40" cy="6" r="6.5" fill="#c9d1dc" stroke="#7d8796" stroke-width=".8"/><path d="M34 3.5h12M33.6 6h12.8M34 8.5h12M40 -.5v13M36.6 .5q-1.6 5.5 0 11M43.4 .5q1.6 5.5 0 11" stroke="#8b95a5" stroke-width=".55" fill="none"/><rect x="36.5" y="1.8" width="2.4" height="2" fill="#fff"/><rect x="42" y="6.5" width="2" height="1.8" fill="#bfe6ff"/><rect x="38" y="8.6" width="1.8" height="1.6" fill="#ffd6f0"/></g><g class="ls"><circle cx="12" cy="48" r="1.7" fill="#ff3fa4"/><circle cx="26" cy="20" r="1.4" fill="#3fb8ff" style="animation-delay:.3s"/><circle cx="70" cy="12" r="1.5" fill="#ffd84a" style="animation-delay:.6s"/><circle cx="76" cy="47" r="1.6" fill="#7bd85a" style="animation-delay:.9s"/><circle cx="54" cy="19" r="1.2" fill="#b06cff" style="animation-delay:1.2s"/></g><path class="nt" d="M76 22v-7l4-1v6" stroke="currentColor" stroke-width="1.2" fill="none"/></g><text class="z" x="74" y="12" font-size="11">z</text><text class="z" x="80" y="6" font-size="14" style="animation-delay:1s">z</text><text class="z" x="85" y="-1" font-size="17" style="animation-delay:2s">Z</text></svg>').replace(ZW_HAT_X, WEX_HAT === 'x' ? ZW_HAT_X : WEX_HAT === 'f' ? ZW_HAT_F : '');
function wakeZw(z, dur) {
  try {
    dur = dur || 2000;
    if (z.dataset.wk && Date.now() - +z.dataset.wk < dur + 2500) return;
    z.dataset.wk = Date.now(); hap(10);
    const ey = z.querySelector('.ey'), eo = z.querySelector('.eo'), NS = 'http://www.w3.org/2000/svg', ex = document.createElementNS(NS, 'text');
    ex.setAttribute('x', '30'); ex.setAttribute('y', '20'); ex.setAttribute('font-size', '20'); ex.setAttribute('font-weight', '700'); ex.setAttribute('fill', '#e0402f'); ex.style.fontFamily = 'Oswald,system-ui,sans-serif'; ex.textContent = '!';
    z.appendChild(ex);
    if (ey) ey.style.display = 'none'; if (eo) eo.style.display = '';
    z.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(-12px) rotate(-4deg)', offset: .25 }, { transform: 'translateY(0)', offset: .5 }, { transform: 'translateY(-5px) rotate(3deg)', offset: .7 }, { transform: 'translateY(0)' }], { duration: 700, easing: 'ease-out' });
    ex.animate([{ opacity: 0, transform: 'scale(.3)' }, { opacity: 1, transform: 'scale(1.15)', offset: .2 }, { opacity: 1, transform: 'scale(1)', offset: .8 }, { opacity: 0 }], { duration: dur - 200 });
    setTimeout(() => { ex.remove(); if (ey) ey.style.display = ''; if (eo) eo.style.display = 'none'; }, dur);
  } catch (e) {}
}
// Dreimal antippen weckt die schlafende Wespe für kurze Zeit
document.addEventListener('click', e => {
  const z = e.target.closest && e.target.closest('svg.zw'); if (!z) return;
  const now = Date.now(); z._tp = (z._tp || []).filter(t => now - t < 1500); z._tp.push(now); hap(8);
  try { z.animate([{ transform: 'rotate(0)' }, { transform: 'rotate(-3deg)' }, { transform: 'rotate(2deg)' }, { transform: 'rotate(0)' }], { duration: 220 }); } catch (x) {}
  if (z._tp.length >= 3) { z._tp = []; wakeZw(z, 4000); }
});
const ZW_RE = /^(Noch (keine|nichts|niemand)|Keine |Kein |Nichts|Niemand|Alles erledigt|Gerade kein Tag|Hier ist noch|Heute noch kein)/i;
let zwT = 0;
function zwRun() {
  document.querySelectorAll('.empty, p.mut, .note').forEach(e => {
    if (e.dataset.zw || e.closest('table,.dlg,#modal,#dlg')) return;
    const t = (e.textContent || '').trim();
    if (!t || t.length > 170 || !ZW_RE.test(t)) return;
    e.dataset.zw = '1'; e.insertAdjacentHTML('afterbegin', ZW); e.style.textAlign = 'center';
  });
}
new MutationObserver(ms => {
  // Kommt ein leerer Bereich neu dazu: Wespe noch vor dem nächsten Bild einsetzen, sonst springt die Seite
  const Q = '.empty, p.mut, .note';
  if (ms.some(r => [...r.addedNodes].some(n => n.nodeType === 1 && (n.matches(Q) || n.querySelector(Q))))) { try { zwRun(); } catch (e) {} return; }
  if (zwT) return; zwT = setTimeout(() => { zwT = 0; try { zwRun(); } catch (e) {} }, 80);
}).observe(document.body, { childList: true, subtree: true });
// Wischgesten: nach links = Löschen/Entfernen, nach rechts = Erledigt/Gelesen/Genehmigen (löst den Knopf der Zeile aus, Rückfragen bleiben)
// Die Zeile klebt am Finger, federt am Rand nach, ein schneller kurzer Wisch reicht, Zurückfedern übernimmt den Schwung.
(function () {
  const DEL = /^(🗑️?\s*)?(Löschen|Entfernen)$/, OKB = /^(✓\s*)?(Erledigt|Gelesen|Genehmigen|Annehmen)$/, ROW = 'details.pc, .rq, .msgi, .msg, .item, li';
  /* Eigene Zeilen/Knöpfe je App möglich: WEX_CORE.rows = { row, del, ok, skip, txt } (Selektoren statt Knopftexte;
     txt(knopf) = Beschriftung der Farbfläche, die beim Wischen neben der Zeile erscheint). Beim ausgelösten Klick ist window.wexSwiped true. */
  const RC = () => (window.WEX_CORE || {}).rows || null, ROWS = () => (RC() && RC().row) || ROW;
  const find = (row, re) => { const c = RC(); if (c) return [...row.querySelectorAll(re === DEL ? c.del : c.ok)].find(b => !b.disabled && b.closest(c.row) === row); return [...row.querySelectorAll('button')].find(b => re.test(b.textContent.trim()) && !b.disabled); };
  const AF = () => window.wexAF;
  let t = null;
  const paint = (row, x) => { const c = x < 0 ? '224,64,47' : '43,182,115', a = Math.min(1, Math.abs(x) / 90); row.style.transform = x ? 'translateX(' + x + 'px)' : ''; row.style.boxShadow = x ? (x < 0 ? 'inset -8px' : 'inset 8px') + ' 0 0 rgba(' + c + ',' + a + ')' : ''; };
  let lab = null;
  const label = (t, x) => {   // Farbfläche mit Text in der Lücke, die die Zeile freigibt
    const c = RC(), b = x < 0 ? t.del : t.ok, s = c && c.txt && b && x ? c.txt(b) : '';
    if (!s) { if (lab) { lab.remove(); lab = null; } return; }
    if (!lab) { lab = document.createElement('div'); lab.id = 'wexswl'; lab.setAttribute('aria-hidden', 'true'); lab.append(document.createElement('span')); document.body.append(lab); }
    const r = t.row.getBoundingClientRect(), top = Math.max(r.top, 0), w = Math.max(0, Math.abs(x) - 8);
    lab.className = (x < 0 ? 'l' : 'r') + (Math.abs(t.raw) >= 96 ? ' go' : ''); lab.firstChild.textContent = s;
    lab.style.cssText = 'top:' + top + 'px;height:' + Math.max(0, Math.min(r.bottom, innerHeight) - top) + 'px;width:' + w + 'px;left:' + (x < 0 ? r.right + 8 : r.left - x) + 'px';
  };
  addEventListener('touchstart', e => {
    if (lab) { lab.remove(); lab = null; }
    t = null; window.__wexRow = false; if (e.touches.length !== 1 || e.target.closest('input,select,textarea,[contenteditable],.dlg,#modal,#dlg,.hseg,.mode' + (RC() && RC().skip ? ',' + RC().skip : ''))) return;
    let row = e.target.closest(ROWS());
    while (row && !find(row, DEL) && !find(row, OKB)) row = row.parentElement && row.parentElement.closest(ROWS());
    if (!row) return;
    window.__wexRow = true;
    let base = 0; if (AF()) { base = AF().curX(row); AF().stop(row); }
    t = { row, x: e.touches[0].clientX, y: e.touches[0].clientY, base, raw: base, dx: base, mode: base ? 'h' : '', del: find(row, DEL), ok: find(row, OKB), tr: AF() ? AF().tracker() : null };
    if (base) { row.style.transition = 'none'; paint(row, base); }
    if (t.tr) t.tr.add(t.x, e.timeStamp);
  }, { passive: true });
  addEventListener('touchmove', e => {
    if (!t || t.mode === 'v') return;
    const x = e.touches[0].clientX, dx = x - t.x, dy = e.touches[0].clientY - t.y;
    if (!t.mode) { if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return; t.mode = Math.abs(dx) > Math.abs(dy) * 1.6 ? 'h' : 'v'; if (t.mode === 'v') return; }
    if (e.cancelable) e.preventDefault();
    if (t.tr) t.tr.add(x, e.timeStamp);
    t.raw = t.base + dx;
    const b = t.raw < 0 ? t.del : t.ok;
    t.dx = !b ? (AF() ? AF().rubber(t.raw, 0, 40) : 0) : (AF() ? AF().rubber(t.raw, 120, 90) : Math.max(-150, Math.min(150, t.raw)));
    t.row.style.transition = 'none'; paint(t.row, t.dx); label(t, t.dx);
  }, { passive: false });
  const end = () => {
    if (!t || t.mode !== 'h') { t = null; return; }
    const { row, dx, raw } = t, v = t.tr ? t.tr.v() : 0, b = raw < 0 ? t.del : t.ok;
    const go = !!b && (Math.abs(raw) >= 96 || (Math.abs(v) > .45 && Math.abs(raw) > 30 && Math.sign(v) === Math.sign(raw))); t = null;
    row.style.transition = ''; paint(row, 0); if (lab) { lab.remove(); lab = null; }
    if (AF() && AF().mode() !== 'off' && dx) {
      AF().spring(row, { transform: 'translateX(' + dx + 'px)' }, { transform: 'none' }, { v: go ? 0 : -v, dist: Math.abs(dx), response: .36 });
    }
    if (go) { hap(20); window.wexSwiped = true; try { b.click(); } finally { window.wexSwiped = false; } }
  };
  addEventListener('touchend', end, { passive: true }); addEventListener('touchcancel', end, { passive: true });
})();
// Konfetti (selten: nur bei Meilensteinen)
function confetti() {
  try {
    if (RM() || FXL() || !document.body) return;
    const C = ['#f5c400', '#111', '#fff', '#e0402f', '#2bb673'], w = innerWidth, h = innerHeight;
    for (let i = 0; i < 46; i++) {
      const p = document.createElement('i'); p.setAttribute('aria-hidden', 'true'); const s = 6 + Math.random() * 6;
      p.style.cssText = 'position:fixed;z-index:99999;pointer-events:none;left:' + (w * (.15 + Math.random() * .7)) + 'px;top:' + (h * .35) + 'px;width:' + s + 'px;height:' + (s * .5) + 'px;background:' + C[i % 5] + ';border-radius:1px';
      document.body.appendChild(p);
      const dx = (Math.random() - .5) * w * .7, up = -(80 + Math.random() * h * .25), dn = h * .7 + Math.random() * h * .25, rot = (Math.random() - .5) * 900;
      p.animate([{ transform: 'translate(0,0) rotate(0)', opacity: 1 }, { transform: 'translate(' + dx * .5 + 'px,' + up + 'px) rotate(' + rot * .4 + 'deg)', opacity: 1, offset: .3 }, { transform: 'translate(' + dx + 'px,' + dn + 'px) rotate(' + rot + 'deg)', opacity: 0 }], { duration: 1500 + Math.random() * 900, easing: 'cubic-bezier(.3,.6,.5,1)', delay: Math.random() * 150 }).onfinish = () => p.remove();
    }
    hap([20, 40, 20]);
  } catch (e) {}
}
// Rangliste: Zeilen gleiten an ihre neue Stelle, wenn sich Plätze tauschen
const rkPos = new Map(); let rkSig = null;
new MutationObserver(() => {
  try {
    if (!document.querySelector('.rank')) { if (rkPos.size) rkPos.clear(); return; }
    if (RM() || FXL()) { rkPos.clear(); return; }
    const sg = typeof viewSig === 'function' ? viewSig() : ''; if (sg !== rkSig) { rkSig = sg; rkPos.clear(); }
    const groups = new Map(), next = new Map();
    document.querySelectorAll('.rank').forEach(r => { const p = r.parentElement; if (!groups.has(p)) groups.set(p, []); groups.get(p).push(r); });
    let gi = 0;
    groups.forEach(rows => {
      const top0 = rows[0].getBoundingClientRect().top;
      rows.forEach(r => {
        const nm = r.querySelector('b'), key = gi + '|' + (nm ? nm.textContent : ''), y = r.getBoundingClientRect().top - top0, old = rkPos.get(key);
        next.set(key, y);
        if (old != null && Math.abs(old - y) > 4 && r.animate) r.animate([{ transform: 'translateY(' + (old - y) + 'px)' }, { transform: 'none' }], { duration: 480, easing: 'cubic-bezier(.2,.8,.2,1)' });
      });
      gi++;
    });
    rkPos.clear(); next.forEach((v, k) => rkPos.set(k, v));
  } catch (e) {}
}).observe(document.body, { childList: true, subtree: true });
// Rückmeldung bei Knöpfen: kurzer Impuls am Knopf; Text unten nur, wenn sich danach wirklich etwas geändert hat (Knopf verschwunden/umbenannt)
(function () {
  const SKIP = 'nav,.tabs,#sbar,#navpill,.hseg,.mode,summary,.dlg,.dlg-in,#modal,.modal-x,.hold,[data-nofx],.bcat,.chk,.swi,label';
  const MAP = [[/^wieder öffnen/i, 'Wieder geöffnet'], [/^(als )?gelesen(?![a-zäöüß])/i, 'Als gelesen markiert'], [/^erledigt(?![a-zäöüß])/i, 'Erledigt'], [/^genehmigen/i, 'Genehmigt'], [/^annehmen/i, 'Angenommen'], [/^ablehnen/i, 'Abgelehnt'], [/^freischalten/i, 'Freigeschaltet'], [/^freigeben/i, 'Freigegeben'], [/^sperren/i, 'Gesperrt'], [/^entsperren/i, 'Entsperrt'], [/^aktivieren/i, 'Aktiviert'], [/^deaktivieren/i, 'Deaktiviert'], [/^(archivieren|ablegen)/i, 'Archiviert'], [/^wiederherstellen/i, 'Wiederhergestellt'], [/^abschlie(ß|ss)en/i, 'Abgeschlossen'], [/^übernehmen/i, 'Übernommen'], [/^hinzufügen/i, 'Hinzugefügt'], [/^speichern/i, 'Gespeichert'], [/^kopieren/i, 'Kopiert']];
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('button'); if (!b || b.disabled || b.closest(SKIP)) return;
    try { if (!RM() && b.animate) b.animate([{ transform: 'scale(.94)', boxShadow: '0 0 0 0 rgba(245,196,0,.6)' }, { transform: 'scale(1)', boxShadow: '0 0 0 12px rgba(245,196,0,0)' }], { duration: 420, easing: 'ease-out' }); } catch (x) {}
    const t0 = b.textContent, label = (t0 || '').trim().replace(/^[^A-Za-zÄÖÜäöü]+/, ''), hit = !WEX_VIEW.test(label) && MAP.find(m => m[0].test(label)); if (!hit) return;
    const T = () => document.querySelectorAll('#toastStack .ti, #toast .ti').length, n0 = T();
    setTimeout(() => {
      try {
        if (T() > n0 || document.querySelector('#dlg:not([hidden]), #modal:not([hidden])')) return;
        if (!b.isConnected || b.textContent !== t0 || b.disabled) { if (typeof toast === 'function') toast(hit[1]); hap(12); }
      } catch (x) {}
    }, 900);
  }, true);
})();
/* ---------- Kleine Überraschungen: Logo-Tipp, Rand-Wespe, Schnee, Schütteln, Mitternacht, Cursor-Wespe, Krone ---------- */
(function () {
  let force = false;
  const OK = () => { if (force) return !!document.body; try { return !RM() && !FXL() && !!document.body && document.visibilityState === 'visible'; } catch (e) { return false; } };
  const R = (a, b) => a + Math.random() * (b - a), cl = (v, a, b) => Math.max(a, Math.min(b, v));
  // Offenes Fenster (Easter-Egg-Popup, Dialog, Intro): zufällige Wespen warten
  const busy = () => { try { return [...document.querySelectorAll('#egg, #modal, #ovl, .modal, #wexIntro, #introEd')].some(e => !e.hidden && e.getClientRects().length && getComputedStyle(e).display !== 'none'); } catch (e) { return false; } };
  let edgeRetry = 0;
  const typing = () => { const a = document.activeElement; return !!(a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)); };
  const HAT = !WEX_HAT ? '' : WEX_XMAS ? '<path d="M10.5 22Q13 7 27 10.5Q22.5 14 24 22Z" fill="#d94b4b" stroke="#a52c2c" stroke-width=".7" stroke-linejoin="round"/><path d="M9.5 22.5h16" stroke="#fff" stroke-width="3.2" stroke-linecap="round"/><circle cx="27.5" cy="10.5" r="2.8" fill="#fff"/>'
    : '<path d="M10.5 22Q13 7 27 10.5Q22.5 14 24 22Z" fill="#f07800" stroke="#b85a00" stroke-width=".7" stroke-linejoin="round"/><path d="M12.3 17Q17 18.5 22.6 16" stroke="#f5c400" stroke-width="2.2" fill="none" stroke-linecap="round"/><path d="M16 11.6Q19.5 13 24 11.6" stroke="#f5c400" stroke-width="1.7" fill="none" stroke-linecap="round"/><path d="M9.5 22.5h16" stroke="#f5c400" stroke-width="3.2" stroke-linecap="round"/><circle cx="27.5" cy="10.5" r="2.8" fill="#f5c400" stroke="#c99a00" stroke-width=".5"/>';
  // Wespe von der Seite (schaut nach links). mode: fly | coffee | clean | sleep | beer | wave | tally | Party: dance | horn | spark
  const PHAT = '<g class="ph"><path d="M10 22.5L19.5 3.5L26 21.5Q18 24.5 10 22.5Z" fill="#b06cff" stroke="#6a35b8" stroke-width=".7" stroke-linejoin="round"/><circle cx="15" cy="18" r="1.4" fill="#ffd84a"/><circle cx="20" cy="12" r="1.3" fill="#3fb8ff"/><circle cx="21.5" cy="18.5" r="1.4" fill="#ff3fa4"/><circle cx="19.5" cy="3.5" r="2.6" fill="#ffd84a" stroke="#d6a400" stroke-width=".5"/></g>';
  const party = () => document.documentElement.classList.contains('party');
  function wsp(mode, xmas, w, bat) {
    const sl = mode === 'sleep', o = 'transform-box:fill-box;'; bat = !!bat && !sl; const pt = !sl && !bat && party();
    let s = '<svg viewBox="-14 0 86 58" width="' + (w || 86) + '" height="' + Math.round((w || 86) * 58 / 86) + '" aria-hidden="true" style="overflow:visible">';
    s += '<g class="wg" style="' + o + 'transform-origin:50% 100%"><ellipse cx="46" cy="21" rx="15" ry="6.5" fill="#fff" fill-opacity=".8" stroke="#bbb" stroke-width=".6" transform="rotate(' + (sl ? -4 : -14) + ' 46 21)"/></g>';
    s += '<path d="M66 35l7 2.5-7 2z" fill="#111"/><ellipse cx="46" cy="35" rx="20" ry="11.5" fill="#f5c400" stroke="#111" stroke-width="2"/><path d="M40 25v20M48 24.5v21M56 26v18" stroke="#111" stroke-width="4"/>';
    s += '<path d="M38 46l-2 7M46 46.5v7M54 45l2 7" stroke="#111" stroke-width="1.8" stroke-linecap="round"/>';
    if (bat) s += '<path d="M27 33Q22 44 25 54L30 50L35 55L40 50L45 55L50 50L62 40Q46 30 27 33Z" fill="#1c1c26" stroke="#555" stroke-width=".8" stroke-linejoin="round"/><ellipse cx="42" cy="42" rx="6" ry="3.2" fill="#f5c400"/><path d="M36.5 42q2-3 3.5-1.4l2-.8 2 .8q1.5-1.6 3.5 1.4q-2-.5-3.5.8l-2-1.1-2 1.1q-1.5-1.3-3.5-.8z" fill="#111"/>';
    else s += '<g class="an" style="' + o + 'transform-origin:50% 100%"><path d="M14 22q-3-8-8-10M20 21q1-8 5-11" stroke="#111" stroke-width="1.6" fill="none" stroke-linecap="round"/></g>';
    s += '<circle cx="18" cy="31" r="10" fill="#111"/>';
    s += pt && mode === 'dance' ? '<path d="M7 26.6h16" stroke="#ff3fa4" stroke-width="1.4" stroke-linecap="round"/><path d="M9 26.6h10.5l-.8 3.6q-4.5 2-8.9 0z" fill="#ff3fa4" stroke="#fff" stroke-width=".6"/><path d="M11.2 27.6l2.6 2.2M14.6 27.6l1.6 1.4" stroke="#fff" stroke-width=".9" stroke-linecap="round" opacity=".85"/>' : sl ? '<path d="M11.5 30q3 3 6 0" stroke="#f5c400" stroke-width="1.6" fill="none" stroke-linecap="round"/>' : bat ? '<path d="M9.5 29.5l7 1.6-7 2z" fill="#fff"/><path d="M9 25L10.5 10 16.5 19Q18.5 18.3 20.5 19L26 10 27 25Z" fill="#0b0b10" stroke="#555" stroke-width=".7" stroke-linejoin="round"/>' : '<circle cx="14.5" cy="29.5" r="3.3" fill="#f5c400"/><circle cx="13.4" cy="29.5" r="1.3" fill="#111"/>';
    if (mode === 'coffee') s += '<path d="M30 40Q18 45 5 41" stroke="#111" stroke-width="2.2" fill="none" stroke-linecap="round"/><path d="M-12 34h12v7q0 5-6 5q-6 0-6-5z" fill="#f4efe4" stroke="#8a8372" stroke-width="1"/><path d="M0 36q4.5 0 4.5 3.5T0 43" stroke="#8a8372" stroke-width="1.4" fill="none"/><ellipse cx="-6" cy="34" rx="6" ry="1.6" fill="#6b4226"/><g class="st"><path d="M-9 30q-3-4 0-7t0-6" stroke="#fff" stroke-opacity=".75" stroke-width="1.5" fill="none" stroke-linecap="round"/><path d="M-3 30q-3-4 0-7t0-6" stroke="#fff" stroke-opacity=".75" stroke-width="1.5" fill="none" stroke-linecap="round"/></g>';
    if (mode === 'clean') s += '<g class="lg" style="' + o + 'transform-origin:100% 100%"><path d="M27 39Q23 31 17 21" stroke="#111" stroke-width="2" fill="none" stroke-linecap="round"/></g>';
    if (mode === 'beer') s += '<path d="M30 40Q18 45 4 41" stroke="#111" stroke-width="2.2" fill="none" stroke-linecap="round"/><g class="mg" style="transform-box:fill-box;transform-origin:100% 50%"><path d="M-13 31h13v13q0 2.5-2.5 2.5h-8q-2.5 0-2.5-2.5z" fill="#f2b01e" stroke="#8a6a1c" stroke-width="1"/><path d="M0 34q5 0 5 4.5T0 43" stroke="#8a6a1c" stroke-width="1.6" fill="none"/><path d="M-14 31.5q0-3.5 3.5-3.2q1.5-2.6 4.5-1.6q2.6-1.8 5 .4q3 .2 2.5 4.4z" fill="#fff" stroke="#d8d2c4" stroke-width=".7"/><circle class="bb" cx="-9" cy="42" r="1" fill="#fff" fill-opacity=".7"/><circle class="bb" cx="-4" cy="39" r=".8" fill="#fff" fill-opacity=".7"/></g>';
    if (mode === 'wave') s += '<path d="M30 42Q16 47 5 42" stroke="#111" stroke-width="2.2" fill="none" stroke-linecap="round"/><g class="wv" style="transform-box:fill-box;transform-origin:50% 100%"><path d="M5 42Q-1 35 1 25" stroke="#111" stroke-width="2.2" fill="none" stroke-linecap="round"/><circle cx="1.2" cy="23.6" r="2.4" fill="#111"/></g><g class="bub" style="transform-box:fill-box;transform-origin:100% 100%;opacity:0"><rect x="-44" y="-8" width="50" height="13" rx="6.5" fill="#fff" stroke="#111" stroke-width="1.2"/><path d="M1 4.6l5 5.4-1.2-5.4" fill="#fff" stroke="#111" stroke-width="1.2" stroke-linejoin="round"/><text class="tx" x="-19" y="1.6" text-anchor="middle" font-size="7.6" font-weight="800" fill="#111" font-family="system-ui,sans-serif">Dreh durch!</text></g>';
    if (mode === 'dance') s += '<path d="M30 42Q16 47 5 42" stroke="#111" stroke-width="2.2" fill="none" stroke-linecap="round"/><g class="wv" style="transform-box:fill-box;transform-origin:50% 100%"><path d="M5 42Q-1 35 1 25" stroke="#111" stroke-width="2.2" fill="none" stroke-linecap="round"/><circle cx="1.2" cy="23.6" r="2.4" fill="#111"/></g><text class="nt" x="-12" y="20" font-size="12" fill="#ff3fa4" font-family="system-ui,sans-serif">♪</text><text class="nt" x="-4" y="10" font-size="11" fill="#7b5cff" font-family="system-ui,sans-serif">♫</text>';
    if (mode === 'horn') s += '<path d="M30 41Q18 45 6 37" stroke="#111" stroke-width="2.2" fill="none" stroke-linecap="round"/><path d="M9 33.5L-3 30v7.5z" fill="#ff3fa4" stroke="#111" stroke-width=".8" stroke-linejoin="round"/><path d="M5 32.3v3M1 31.2v5.4" stroke="#ffd84a" stroke-width="1.3"/><g class="tg" style="transform-box:fill-box;transform-origin:100% 50%"><path d="M-2 33.7H-20" stroke="#3fb8ff" stroke-width="4.2" stroke-linecap="round"/><path d="M-6 33.7h-3M-13 33.7h-3" stroke="#fff" stroke-width="4.2"/></g><rect class="cf" x="-20" y="30" width="2.6" height="1.6" rx=".4" fill="#ff3fa4"/><rect class="cf" x="-20" y="30" width="2.6" height="1.6" rx=".4" fill="#3fb8ff"/><rect class="cf" x="-20" y="30" width="2.6" height="1.6" rx=".4" fill="#ffd84a"/><rect class="cf" x="-20" y="30" width="2.6" height="1.6" rx=".4" fill="#7bd85a"/><rect class="cf" x="-20" y="30" width="2.6" height="1.6" rx=".4" fill="#b06cff"/><rect class="cf" x="-20" y="30" width="2.6" height="1.6" rx=".4" fill="#ff8a3f"/>';
    if (mode === 'spark') s += '<path d="M30 42Q16 47 5 42" stroke="#111" stroke-width="2.2" fill="none" stroke-linecap="round"/><g class="wv" style="transform-box:fill-box;transform-origin:50% 100%"><path d="M5 42Q-1 35 1 25" stroke="#111" stroke-width="2.2" fill="none" stroke-linecap="round"/><path d="M1.2 24L-7 5" stroke="#8a8a8a" stroke-width="1.3" stroke-linecap="round"/><circle cx="1.2" cy="23.6" r="2.4" fill="#111"/><g class="sp" style="transform-box:fill-box;transform-origin:center"><path d="M-7 -3v16M-15 5h16M-12.6 -.6l11.2 11.2M-1.4 -.6l-11.2 11.2" stroke="#ffd84a" stroke-width="1.1" stroke-linecap="round"/><circle cx="-7" cy="5" r="2.2" fill="#fff6c0"/></g></g>';
    if (mode === 'tally') s += '<path d="M30 41Q20 46 9 42" stroke="#111" stroke-width="2.2" fill="none" stroke-linecap="round"/><g transform="rotate(-6 -7 40)"><rect x="-15" y="30" width="16" height="20" rx="1.5" fill="#fffdf6" stroke="#8a8372" stroke-width="1"/><g stroke="#333" stroke-width="1.3" stroke-linecap="round"><path class="tm" d="M-12 34.5v10"/><path class="tm" d="M-9.5 34.5v10"/><path class="tm" d="M-7 34.5v10"/><path class="tm" d="M-4.5 34.5v10"/><path class="tm" d="M-13.5 43.5L-3 35.5"/></g></g><g class="pc" style="transform-box:fill-box"><path d="M10 42.5L1.5 38" stroke="#e0a100" stroke-width="2.4" stroke-linecap="round"/><path d="M1.5 38l-1.8-.9" stroke="#333" stroke-width="2.2" stroke-linecap="round"/></g>';
    if (sl) s += '<text class="zz" x="-8" y="14" font-size="10" font-weight="700" fill="#cfc9b8">z</text><text class="zz" x="-14" y="5" font-size="13" font-weight="700" fill="#cfc9b8">Z</text>';
    if (sl) s += HAT; /* Mütze nur zum Schlafen */
    else if (pt) s += PHAT; /* Partymodus: Partyhut */
    return s + '</svg>';
  }
  const batOn = () => { const c = document.documentElement; return c.classList.contains('batw2') || (c.classList.contains('batw') && c.dataset.theme === 'dark'); };
  const dk = () => { try { const t = document.documentElement.dataset.theme; return t ? t === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches; } catch (e) { return false; } };
  const FLT = () => dk() ? 'drop-shadow(0 0 1.3px #fff) drop-shadow(0 0 1px #f1ede2)' : 'drop-shadow(0 2px 3px rgba(0,0,0,.35))';
  const flap = (g, ms) => { try { return g.animate([{ transform: 'scaleY(1)' }, { transform: 'scaleY(.2)' }], { duration: ms, iterations: Infinity, direction: 'alternate' }); } catch (e) {} };
  // ---- Batman: Lichtkegel mit Fledermaus-Wespen-Logo, Verwandlung per Stichwort
  let bmN = 0;
  function beam() {
    if (!OK()) return;
    const W = innerWidth, H = innerHeight, ew = Math.min(W * .8, 330), eh = ew * .56, cx = W / 2, cy = Math.max(eh / 2 + 30, H * .3), sc = ew * .5 / 100, id = 'bm' + (++bmN);
    const BAT = 'M50 14L45 3L42 14Q36 11 28 13Q12 17 2 34Q14 29 22 35Q27 39 33 37Q39 49 50 57Q61 49 67 37Q73 39 78 35Q86 29 98 34Q88 17 72 13Q64 11 58 14L55 3Z';
    const o = document.createElement('div'); o.setAttribute('aria-hidden', 'true'); o.style.cssText = 'position:fixed;left:0;top:0;width:100%;height:100%;z-index:99996;pointer-events:none;overflow:hidden';
    o.innerHTML = '<div style="position:absolute;inset:0;background:rgba(0,0,0,.45)"></div><svg width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" style="position:absolute;left:0;top:0;transform-origin:50% 100%"><defs><linearGradient id="' + id + 'g" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#fff6c0" stop-opacity=".05"/><stop offset="1" stop-color="#fff6c0" stop-opacity=".75"/></linearGradient><radialGradient id="' + id + 'e"><stop offset="0" stop-color="#fffbe0"/><stop offset=".72" stop-color="#ffe98a"/><stop offset="1" stop-color="#ffd84a" stop-opacity="0"/></radialGradient><clipPath id="' + id + 'c"><path d="' + BAT + '"/></clipPath></defs>' +
      '<polygon points="' + (cx - W * .05) + ',' + H + ' ' + (cx + W * .05) + ',' + H + ' ' + (cx + ew * .45) + ',' + cy + ' ' + (cx - ew * .45) + ',' + cy + '" fill="url(#' + id + 'g)" style="filter:blur(2px)"/>' +
      '<ellipse cx="' + cx + '" cy="' + cy + '" rx="' + ew / 2 + '" ry="' + eh / 2 + '" fill="url(#' + id + 'e)"/>' +
      '<g transform="translate(' + (cx - 50 * sc) + ',' + (cy - 30 * sc) + ') scale(' + sc + ')"><path d="' + BAT + '" fill="#0b0b10"/><g clip-path="url(#' + id + 'c)" fill="#f5c400"><rect x="0" y="27" width="100" height="4.5"/><rect x="0" y="36" width="100" height="4.5"/><rect x="0" y="45" width="100" height="4.5"/></g></g></svg>';
    document.body.appendChild(o); hap([40, 60, 40]);
    try { o.animate([{ opacity: 0 }, { opacity: 1, offset: .12 }, { opacity: .8, offset: .3 }, { opacity: 1, offset: .38 }, { opacity: .9, offset: .55 }, { opacity: 1, offset: .62 }, { opacity: 1, offset: .8 }, { opacity: 0 }], { duration: 2600 }).onfinish = () => o.remove(); o.querySelector('svg').animate([{ transform: 'scaleY(.25)' }, { transform: 'none' }], { duration: 450, easing: 'ease-out' }); } catch (e) { o.remove(); }
  }
  function batman() {
    const c = document.documentElement, on = !c.classList.contains('batw2');
    const zs = [...document.querySelectorAll('svg.zw')].filter(z => { const q = z.getBoundingClientRect(); return q.width && q.bottom > 0 && q.top < innerHeight; });
    if (!on) { c.classList.remove('batw2'); zs.forEach(z => { try { wakeZw(z, 1500); } catch (e) {} }); return; }
    zs.forEach(z => { try { wakeZw(z, 3600); } catch (e) {} });
    beam();
    setTimeout(() => { c.classList.add('batw2'); zs.forEach(z => { try { z.animate([{ transform: 'scale(.6)' }, { transform: 'scale(1.18) rotate(-4deg)', offset: .5 }, { transform: 'none' }], { duration: 600, easing: 'ease-out' }); } catch (e) {} }); if (!zs.length) cross(true); }, 800);
  }
  // ---- Rand-Wespe: sitzt kurz am Bildschirmrand (nachts schlafend, sonst zufällig: Kaffee bis 10 Uhr, Fühler putzen, Bier ab 10 Uhr, winken mit „Dreh durch!“, Strichliste führen)
  let edge = null;
  function edgeWasp(f) {
    if (!f && !edge && busy() && OK()) { if (edgeRetry++ < 6) setTimeout(() => edgeWasp(), 20000); return; }
    if (edge || (!f && (!OK() || typing()))) return;
    edgeRetry = 0;
    const d = new Date(), h = d.getHours(), xm = d.getMonth() === 11;
    const pick = a => a[Math.floor(Math.random() * a.length)];
    const mode = (f && f.mode) || (party() ? pick(['dance', 'dance', 'horn', 'spark']) : null) || ((h >= 22 || h < 5) ? 'sleep' : pick(h < 10 ? ['coffee', 'coffee', 'clean', 'wave', 'tally'] : ['clean', 'beer', 'wave', 'tally'])), side = (f && f.side) || (Math.random() < .5 ? 1 : -1);
    const el = edge = document.createElement('div'); el.setAttribute('aria-hidden', 'true');
    el.style.cssText = 'position:fixed;z-index:99990;width:86px;height:58px;top:' + Math.round(R(.22, .6) * innerHeight) + 'px;' + (side > 0 ? 'right' : 'left') + ':-6px;cursor:pointer;touch-action:manipulation;filter:' + FLT();
    el.innerHTML = '<div style="transform:scaleX(' + side + ')">' + wsp(mode, xm || (f && f.xm), 86, batOn()) + '</div>';
    if (side < 0) el.querySelectorAll('.tx').forEach(t => { t.style.cssText = 'transform-box:fill-box;transform-origin:center;transform:scaleX(-1)'; });
    document.body.appendChild(el);
    const wg = el.querySelector('.wg'), fl = flap(wg, 55); let gone = false;
    const on = (sel, kf, o) => { const n = el.querySelector(sel); if (n) try { n.animate(kf, o); } catch (e) {} };
    const leave = () => { if (gone) return; gone = true; const ff = flap(wg, 50); try { el.animate([{ transform: 'none', opacity: 1 }, { transform: 'translate(' + side * 150 + 'px,-60px)', opacity: 1, offset: .85 }, { transform: 'translate(' + side * 160 + 'px,-70px)', opacity: 0 }], { duration: 750, easing: 'ease-in', fill: 'forwards' }).onfinish = () => { el.remove(); edge = null; }; } catch (e) { el.remove(); edge = null; } };
    el.__lv = leave;
    if (!f) { const bw = setInterval(() => { if (gone || !el.isConnected) return clearInterval(bw); if (busy()) { clearInterval(bw); leave(); } }, 400); }
    try { el.animate([{ transform: 'translate(' + side * 150 + 'px,-40px)' }, { transform: 'none' }], { duration: 700, easing: 'cubic-bezier(.2,.8,.3,1)' }).onfinish = () => {
      if (fl) fl.cancel();
      if (mode === 'sleep') { el.querySelectorAll('.zz').forEach((z, i) => z.animate([{ transform: 'translateY(0)', opacity: 0 }, { opacity: 1, offset: .4 }, { transform: 'translateY(-8px)', opacity: 0 }], { duration: 2200, iterations: Infinity, delay: i * 700 })); }
      else flap(wg, 420);
      if (mode === 'coffee') { on('.st', [{ transform: 'translateY(0)', opacity: .9 }, { transform: 'translateY(-5px)', opacity: .1 }], { duration: 1400, iterations: Infinity }); on('.an', [{ transform: 'rotate(0)' }, { transform: 'rotate(5deg)' }, { transform: 'rotate(0)' }], { duration: 2200, iterations: Infinity }); }
      if (mode === 'clean') { on('.lg', [{ transform: 'rotate(-6deg)' }, { transform: 'rotate(10deg)' }], { duration: 230, iterations: Infinity, direction: 'alternate' }); on('.an', [{ transform: 'rotate(-9deg)' }, { transform: 'rotate(7deg)' }], { duration: 230, iterations: Infinity, direction: 'alternate' }); }
      if (mode === 'beer') { on('.mg', [{ transform: 'none' }, { transform: 'translate(5px,-4px) rotate(28deg)', offset: .35 }, { transform: 'translate(5px,-4px) rotate(28deg)', offset: .6 }, { transform: 'none', offset: .85 }, { transform: 'none' }], { duration: 2800, iterations: Infinity, easing: 'ease-in-out' }); el.querySelectorAll('.bb').forEach((b, i) => { try { b.animate([{ transform: 'translateY(0)', opacity: 0 }, { opacity: 1, offset: .3 }, { transform: 'translateY(-7px)', opacity: 0 }], { duration: 1300, iterations: Infinity, delay: i * 500 }); } catch (e) {} }); }
      if (mode === 'wave') { on('.wv', [{ transform: 'rotate(-22deg)' }, { transform: 'rotate(18deg)' }], { duration: 260, iterations: Infinity, direction: 'alternate', easing: 'ease-in-out' }); on('.bub', [{ opacity: 0, transform: 'scale(0)' }, { opacity: 1, transform: 'scale(1.12)', offset: .6 }, { opacity: 1, transform: 'scale(1)' }], { duration: 380, delay: 120, fill: 'forwards', easing: 'ease-out' }); }
      if (mode === 'dance') { on('svg', [{ transform: 'translateY(0) rotate(-7deg)' }, { transform: 'translateY(-7px) rotate(7deg)' }], { duration: 300, iterations: Infinity, direction: 'alternate', easing: 'ease-in-out' }); on('.wv', [{ transform: 'rotate(-28deg)' }, { transform: 'rotate(22deg)' }], { duration: 300, iterations: Infinity, direction: 'alternate', easing: 'ease-in-out' }); el.querySelectorAll('.nt').forEach((m, i) => { try { m.animate([{ transform: 'translate(0,4px)', opacity: 0 }, { opacity: 1, offset: .3 }, { transform: 'translate(' + (i ? 4 : -4) + 'px,-12px)', opacity: 0 }], { duration: 1500, iterations: Infinity, delay: i * 700 }); } catch (e) {} }); }
      if (mode === 'horn') { on('.tg', [{ transform: 'scaleX(.12)' }, { transform: 'scaleX(.12)', offset: .55 }, { transform: 'scaleX(1.05)', offset: .68 }, { transform: 'scaleX(1)', offset: .85 }, { transform: 'scaleX(.12)' }], { duration: 1600, iterations: Infinity, easing: 'ease-out' }); el.querySelectorAll('.cf').forEach((c, i) => { const a = (-150 + i * 60) * Math.PI / 180 - .4, r = R(12, 20); try { c.animate([{ transform: 'translate(0,0) rotate(0)', opacity: 0 }, { opacity: 0, offset: .6 }, { opacity: 1, offset: .66 }, { transform: 'translate(' + (Math.cos(a) * r - 4) + 'px,' + (Math.sin(a) * r + 6) + 'px) rotate(' + (200 + i * 90) + 'deg)', opacity: 0 }], { duration: 1600, iterations: Infinity, easing: 'ease-out' }); } catch (e) {} }); }
      if (mode === 'spark') { on('.wv', [{ transform: 'rotate(-14deg)' }, { transform: 'rotate(12deg)' }], { duration: 520, iterations: Infinity, direction: 'alternate', easing: 'ease-in-out' }); on('.sp', [{ transform: 'rotate(0) scale(.8)', opacity: 1 }, { transform: 'rotate(25deg) scale(1.15)', opacity: .55 }, { transform: 'rotate(50deg) scale(.9)', opacity: 1 }], { duration: 260, iterations: Infinity }); }
      if (mode === 'tally') { on('.pc', [{ transform: 'translate(0,0)' }, { transform: 'translate(-1.5px,1.5px)' }], { duration: 170, iterations: Infinity, direction: 'alternate' }); el.querySelectorAll('.tm').forEach((m, i) => { try { m.animate([{ opacity: 0 }, { opacity: 0, offset: .08 + i * .15 }, { opacity: 1, offset: .1 + i * .15 }, { opacity: 1, offset: .92 }, { opacity: 0 }], { duration: 4600, iterations: Infinity }); } catch (e) {} }); }
      setTimeout(leave, mode === 'sleep' ? R(8000, 11000) : R(5500, 8000));
    }; } catch (e) {}
    el.addEventListener('click', () => { hap(12); if (mode === 'sleep') { try { el.animate([{ transform: 'none' }, { transform: 'translateY(-12px)' }, { transform: 'none' }], { duration: 260 }); } catch (e) {} setTimeout(leave, 280); } else leave(); });
  }
  const sched = first => setTimeout(() => { edgeWasp(); sched(false); }, first ? R(45000, 90000) : R(120000, 300000));
  sched(true);
  // Zählt App-Öffnungen (alle drei Apps zusammen): alle 3–6 Öffnungen sitzt die Wespe kurz nach dem Start am Rand
  const opened = () => {
    try {
      let n = (+localStorage.getItem('wex_eg_n') || 0) + 1, t = +localStorage.getItem('wex_eg_t') || 0;
      if (!t) t = 3 + Math.floor(Math.random() * 4);
      if (n >= t) { n = 0; t = 3 + Math.floor(Math.random() * 4); setTimeout(() => edgeWasp(), R(6000, 14000)); }
      localStorage.setItem('wex_eg_n', n); localStorage.setItem('wex_eg_t', t);
    } catch (e) {}
  };
  opened();
  let hid = 0;
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') hid = Date.now(); else if (hid && Date.now() - hid > 600000) { hid = 0; opened(); } });
  // ---- fliegende Wespe (Logo-Tipp, Schütteln, Cursor)
  function mini(w, bat) { const el = document.createElement('div'); el.setAttribute('aria-hidden', 'true'); el.style.cssText = 'position:fixed;left:0;top:0;z-index:99991;pointer-events:none;will-change:transform;filter:' + FLT(); el.innerHTML = wsp('fly', false, w || 70, bat === undefined ? batOn() : bat); document.body.appendChild(el); flap(el.querySelector('.wg'), 55); return el; }
  function cross(bat) {
    if (!OK()) return;
    const W = innerWidth, H = innerHeight, dir = Math.random() < .5 ? 1 : -1, y0 = R(.2, .7) * H, amp = R(30, 80), n = R(1.5, 3), el = mini(70, bat), fr = [], N = 48, X = u => dir > 0 ? -90 + (W + 180) * u : W + 20 - (W + 180) * u, Y = u => y0 + Math.sin(u * Math.PI * 2 * n) * amp;
    for (let k = 0; k <= N; k++) { const u = k / N, u2 = Math.min(1, u + .02), dx = Math.abs(X(u2) - X(u)) || 1, dy = Y(u2) - Y(u); fr.push({ transform: 'translate(' + X(u) + 'px,' + Y(u) + 'px) rotate(' + cl(Math.atan2(dy, dx) * 180 / Math.PI, -35, 35) * dir + 'deg) scaleX(' + -dir + ')', offset: u }); }
    hap([15, 30, 15, 30, 15]);
    try { el.animate(fr, { duration: 3300, easing: 'linear' }).onfinish = () => el.remove(); } catch (e) { el.remove(); }
  }
  let tp = [], lastX = 0;
  document.addEventListener('click', e => {
    try {
      if (!e.target.closest || !e.target.closest('#title, header h1, header img')) return;
      const t = Date.now(); tp = tp.filter(x => t - x < 1400); tp.push(t);
      if (tp.length >= 3 && t - lastX > 6000) { tp = []; lastX = t; cross(); }
    } catch (x) {}
  }, true);
  // ---- Dezember: ein paar Schneeflocken
  function snow() {
    if (!OK() || (!force && busy())) return;
    const W = innerWidth, H = innerHeight;
    for (let i = 0; i < 30; i++) {
      const s = R(3, 7), d = document.createElement('i'); d.setAttribute('aria-hidden', 'true');
      d.style.cssText = 'position:fixed;z-index:99989;pointer-events:none;left:' + R(0, W) + 'px;top:-12px;width:' + s + 'px;height:' + s + 'px;border-radius:50%;background:#fff;box-shadow:0 0 0 1px rgba(120,150,190,.5);opacity:0';
      document.body.appendChild(d);
      const sw = R(-40, 40);
      try { d.animate([{ transform: 'translate(0,0)', opacity: 0 }, { opacity: .9, offset: .1 }, { transform: 'translate(' + sw + 'px,' + (H * .5) + 'px)', opacity: .9, offset: .6 }, { transform: 'translate(' + (-sw * .6) + 'px,' + (H + 20) + 'px)', opacity: 0 }], { duration: R(5500, 9000), delay: R(0, 2500), easing: 'linear' }).onfinish = () => d.remove(); } catch (e) { d.remove(); }
    }
  }
  // ---- Schütteln: Wespen fliegen auseinander und sammeln sich wieder
  function shakeEgg() {
    if (!OK() || (!force && busy())) return;
    const cx = innerWidth / 2 - 35, cy = innerHeight / 2 - 24;
    hap([20, 30, 20, 30, 20]);
    for (let i = 0; i < 7; i++) {
      const el = mini(60), a = R(0, Math.PI * 2), r = R(110, Math.min(innerWidth, innerHeight) * .45), x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r * .9, sp = R(-200, 200);
      try { el.animate([{ transform: 'translate(' + cx + 'px,' + cy + 'px) scale(.4)', opacity: 0 }, { transform: 'translate(' + x + 'px,' + y + 'px) rotate(' + sp + 'deg) scale(1)', opacity: 1, offset: .32 }, { transform: 'translate(' + (x + R(-24, 24)) + 'px,' + (y + R(-24, 24)) + 'px) rotate(' + sp * 1.4 + 'deg) scale(1)', opacity: 1, offset: .55 }, { transform: 'translate(' + cx + 'px,' + cy + 'px) rotate(' + sp * 2 + 'deg) scale(.5)', opacity: 0 }], { duration: 3400, easing: 'ease-in-out', delay: i * 60 }).onfinish = () => el.remove(); } catch (e) { el.remove(); }
    }
  }
  try {
    if (typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission !== 'function') {
      let hits = [], last = 0, on = false;
      const mv = e => { const a = e.accelerationIncludingGravity; if (!a) return; const m = Math.sqrt((a.x || 0) ** 2 + (a.y || 0) ** 2 + (a.z || 0) ** 2), t = Date.now(); if (Math.abs(m - 9.81) < 14) return; if (t - (hits[hits.length - 1] || 0) > 150) hits.push(t); hits = hits.filter(x => t - x < 1300); if (hits.length >= 4 && t - last > 25000) { last = t; hits = []; shakeEgg(); } };
      const sync = () => { const v = document.visibilityState === 'visible'; if (v && !on) { addEventListener('devicemotion', mv, { passive: true }); on = true; } else if (!v && on) { removeEventListener('devicemotion', mv); on = false; } };
      document.addEventListener('visibilitychange', sync); sync();
    }
  } catch (e) {}
  // ---- Mitternacht bei geöffneter App
  function midnight() {
    if (!OK() || (!force && busy())) return;
    const b = document.createElement('div'); b.setAttribute('aria-hidden', 'true');
    b.style.cssText = 'position:fixed;left:50%;top:calc(env(safe-area-inset-top,0px) + 14px);z-index:99992;pointer-events:none;display:flex;align-items:center;gap:8px;padding:6px 18px 6px 10px;border-radius:99px;background:#141414;color:#f5c400;border:2px solid #f5c400;font:700 1.05rem Oswald,"Arial Narrow",system-ui,sans-serif;letter-spacing:.02em;box-shadow:0 6px 18px rgba(0,0,0,.4);white-space:nowrap';
    b.innerHTML = '<span style="display:block;transform:scaleX(-1);margin-right:2px">' + wsp('fly', false, 40, batOn()) + '</span>Neuer Tag · ' + new Date().toLocaleDateString('de-DE', { weekday: 'long' });
    document.body.appendChild(b); flap(b.querySelector('.wg'), 55); hap([20, 40, 20]);
    try { b.animate([{ transform: 'translate(-50%,-90px)', opacity: 0 }, { transform: 'translate(-50%,6px)', opacity: 1, offset: .2 }, { transform: 'translate(-50%,0)', opacity: 1, offset: .28 }, { transform: 'translate(-50%,0)', opacity: 1, offset: .86 }, { transform: 'translate(-50%,-90px)', opacity: 0 }], { duration: 3000 }).onfinish = () => b.remove(); } catch (e) { b.remove(); }
  }
  let day = new Date().getDate();
  setInterval(() => { const d = new Date().getDate(); if (d !== day) { day = d; midnight(); } }, 15000);
  // ---- Cursor-Wespe (nur mit Maus)
  function follow(mx0, my0, pos) {
    const el = mini(52); let x = mx0 + 60, y = my0 - 40, vx = 0, t0 = performance.now(), end = t0 + 7000, out = false;
    const tick = t => {
      const bob = Math.sin(t / 170) * 5; let tx = pos.x + 26, ty = pos.y - 22 + bob;
      if (t > end) { out = true; tx = x + 700; ty = -120; }
      const nx = x + (tx - x) * (out ? .05 : .09), ny = y + (ty - y) * (out ? .05 : .09); vx = nx - x; x = nx; y = ny;
      el.style.transform = 'translate(' + x + 'px,' + y + 'px) rotate(' + cl(vx * 2, -25, 25) + 'deg) scaleX(' + (vx >= 0 && (pos.x - x) < 0 ? 1 : (pos.x + 26 - x) < 0 ? 1 : -1) + ')';
      if (out && (y < -80 || x > innerWidth + 80)) { el.remove(); return; }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
  try {
    if (matchMedia('(hover:hover) and (pointer:fine)').matches) {
      const pos = { x: 0, y: 0 }; let px = null, py = 0, dist = 0, w0 = Date.now(), cool = Date.now() + 30000;
      addEventListener('mousemove', e => {
        pos.x = e.clientX; pos.y = e.clientY; const t = Date.now();
        if (px !== null) dist += Math.hypot(pos.x - px, pos.y - py); px = pos.x; py = pos.y;
        if (t - w0 > 8000) { w0 = t; dist = 0; }
        if (dist > 3000 && t > cool) { dist = 0; if (OK() && !busy() && Math.random() < .6) { cool = t + 180000; follow(pos.x, pos.y, pos); } else cool = t + 60000; }
      }, { passive: true });
    }
  } catch (e) {}
  // Handy: wildes Hin-und-her-Wischen (viele Richtungswechsel, langer Weg – normales Scrollen zählt nicht) ruft die Folge-Wespe, sie folgt dann dem Finger
  try {
    if (matchMedia('(pointer:coarse)').matches) {
      const pos = { x: 0, y: 0 }; let px = null, py = 0, dx0 = 0, dy0 = 0, dist = 0, rev = 0, w0 = Date.now(), cool = Date.now() + 30000;
      addEventListener('touchmove', e => {
        const tc = e.touches && e.touches[0]; if (!tc) return; const t = Date.now();
        pos.x = tc.clientX; pos.y = tc.clientY;
        if (t - w0 > 6000) { w0 = t; dist = 0; rev = 0; }
        if (px !== null) {
          const dx = pos.x - px, dy = pos.y - py;
          if (Math.hypot(dx, dy) > 8) {
            dist += Math.hypot(dx, dy);
            if ((dx0 && dx && Math.sign(dx) !== Math.sign(dx0) && Math.abs(dx) > 8) || (dy0 && dy && Math.sign(dy) !== Math.sign(dy0) && Math.abs(dy) > 8)) rev++;
            if (Math.abs(dx) > 8) dx0 = dx; if (Math.abs(dy) > 8) dy0 = dy; px = pos.x; py = pos.y;
          }
        } else { px = pos.x; py = pos.y; }
        if (dist > 2400 && rev >= 10 && t > cool) { dist = 0; rev = 0; if (OK() && !busy() && Math.random() < .6) { cool = t + 180000; follow(pos.x, pos.y, pos); } else cool = t + 60000; }
      }, { passive: true });
      addEventListener('touchend', () => { px = null; dx0 = dy0 = 0; }, { passive: true });
    }
  } catch (e) {}
  // ---- Krone für Platz 1 in Ranglisten
  try {
    let ct = 0;
    const crown = () => document.querySelectorAll('.rank').forEach(r => { const n = r.querySelector('.no'); r.classList.toggle('r1', !!n && n.textContent.trim() === '1'); });
    new MutationObserver(() => { clearTimeout(ct); ct = setTimeout(crown, 80); }).observe(document.body, { childList: true, subtree: true });
  } catch (e) {}
  // ---- Wespen-Test (Super-Admin): jede Wespe und jeden Flug einzeln auslösen, auch bei Effekte „Dezent“/„Aus“
  let tSide = 1;
  const run = fn => { force = true; try { fn(); } catch (e) {} force = false; };
  function edgeT(mode) { const go = () => { tSide = -tSide; edgeWasp({ mode, side: tSide }); }; if (edge) { try { edge.__lv(); } catch (e) {} setTimeout(go, 800); } else go(); }
  function followT() {
    const pos = { x: innerWidth / 2, y: innerHeight * .35 }, mv = e => { pos.x = e.clientX; pos.y = e.clientY; };
    addEventListener('pointermove', mv, { passive: true }); addEventListener('pointerdown', mv, { passive: true });
    setTimeout(() => { removeEventListener('pointermove', mv); removeEventListener('pointerdown', mv); }, 8500);
    follow(pos.x, pos.y, pos);
  }
  function test() {
    const old = document.getElementById('wspTest'); if (old) { old.remove(); return; }
    const d = dk(), bg = d ? '#1d1d22' : '#fffdf6', fg = d ? '#f1ede2' : '#1b1b1b', bd = d ? '#3a3a44' : '#e2dccb', mu = d ? '#a9a69c' : '#77725f';
    const p = document.createElement('div'); p.id = 'wspTest'; p.setAttribute('role', 'dialog'); p.setAttribute('aria-label', 'Wespen testen');
    p.style.cssText = 'position:fixed;left:50%;bottom:calc(env(safe-area-inset-bottom,0px) + 10px);transform:translateX(-50%);z-index:99985;width:min(440px,calc(100% - 20px));max-height:48vh;overflow:auto;box-sizing:border-box;background:' + bg + ';color:' + fg + ';border:1.5px solid ' + bd + ';border-radius:18px;box-shadow:0 10px 30px rgba(0,0,0,.35);padding:12px 14px 14px;font:14px/1.3 system-ui,-apple-system,sans-serif';
    const B = (k, l) => '<button type="button" data-w="' + k + '" style="border:1.5px solid ' + bd + ';background:transparent;color:' + fg + ';border-radius:99px;padding:7px 12px;font:600 13px system-ui,sans-serif;cursor:pointer;touch-action:manipulation">' + l + '</button>';
    const G = (t, a) => '<div style="font-size:11.5px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:' + mu + ';margin:10px 0 6px">' + t + '</div><div style="display:flex;flex-wrap:wrap;gap:6px">' + a.map(x => B(x[0], x[1])).join('') + '</div>';
    const pf = typeof planeFly === 'function';
    p.innerHTML = '<div style="display:flex;align-items:center;gap:8px"><b style="flex:1;font-size:15px">Wespen testen</b>' + B('x', 'Fertig') + '</div>' +
      G('Am Rand (abwechselnd links/rechts)', [['e:coffee', 'Kaffee'], ['e:clean', 'Fühler putzen'], ['e:beer', 'Bier'], ['e:wave', '„Dreh durch!“'], ['e:tally', 'Strichliste'], ['e:sleep', 'Schlafen']]) +
      G('Fliegend', [['cross', 'Vorbeiflug'], ['bat', 'Batman-Vorbeiflug']].concat(pf ? [['plane', 'Papierflieger']] : []).concat([['shake', 'Schwarm (Schütteln)'], ['follow', 'Folge-Wespe'], ['mid', 'Mitternacht']])) +
      G('Extras', [['beam', 'Batman-Licht'], ['batman', 'Batman an/aus'], ['snow', 'Schnee']]) +
      ((typeof FXL === 'function' && FXL()) && pf ? '<small style="display:block;margin-top:10px;color:' + mu + '">Effekte stehen nicht auf „Normal“: Der Papierflieger erscheint dann nicht.</small>' : '');
    p.addEventListener('click', e => {
      const b = e.target.closest('[data-w]'); if (!b) return; const k = b.dataset.w;
      try { b.animate([{ transform: 'scale(.92)' }, { transform: 'none' }], { duration: 180 }); } catch (x) {}
      if (k === 'x') { p.remove(); return; }
      if (k.indexOf('e:') === 0) return edgeT(k.slice(2));
      if (k === 'cross') return run(() => cross(false));
      if (k === 'bat') return run(() => cross(true));
      if (k === 'plane') return planeFly(b);
      if (k === 'shake') return run(shakeEgg);
      if (k === 'follow') return followT();
      if (k === 'mid') return run(midnight);
      if (k === 'beam') return run(beam);
      if (k === 'batman') return run(batman);
      if (k === 'snow') return run(snow);
    });
    const esc = e => { if (e.key === 'Escape' && p.isConnected) { p.remove(); document.removeEventListener('keydown', esc); } };
    document.addEventListener('keydown', esc);
    document.body.appendChild(p);
    try { p.animate([{ transform: 'translate(-50%,30px)', opacity: 0 }, { transform: 'translateX(-50%)', opacity: 1 }], { duration: 260, easing: 'cubic-bezier(.2,.8,.3,1)' }); } catch (e) {}
  }
  window.wexEgg = { beam, batman, batOn, edge: edgeWasp, cross, snow, shake: shakeEgg, midnight, follow, wsp, test };
})();
function binDrop(el) {
  wexBinAt = Date.now();
  hap(28);
  if (FXL()) return;
  try {
    const r = el.getBoundingClientRect(); if (!r.width || !r.height) return;
    const cs = getComputedStyle(el), bin = document.createElement('div'), g = document.createElement('div');
    const bx = innerWidth / 2, by = innerHeight - 120;
    bin.setAttribute('aria-hidden', 'true');
    bin.style.cssText = 'position:fixed;z-index:99998;pointer-events:none;width:64px;height:64px;border-radius:50%;display:flex;align-items:center;justify-content:center;left:' + (bx - 32) + 'px;top:' + (by - 32) + 'px;color:#fff;background:#e5484d;box-shadow:0 0 0 4px rgba(255,255,255,.2),0 8px 26px rgba(229,72,77,.65)';
    bin.innerHTML = '<svg viewBox="0 0 24 27" width="34" height="38" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><g class="bl" style="transform-origin:5px 6px"><path d="M3 6h18M9 6V3.5h6V6"/></g><path d="M5 9l1.2 14a2 2 0 002 1.8h7.6a2 2 0 002-1.8L19 9M10 12.5v8M14 12.5v8"/></svg>';
    let bg = cs.backgroundColor; if (!bg || /rgba\(0, 0, 0, 0\)|transparent/.test(bg)) bg = getComputedStyle(document.body).backgroundColor || '#222';
    const w = Math.min(r.width, innerWidth - 20);
    g.setAttribute('aria-hidden', 'true');
    g.style.cssText = 'position:fixed;z-index:99999;pointer-events:none;box-sizing:border-box;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;border:1.5px solid rgba(128,128,128,.5);border-radius:14px;padding:10px 14px;left:' + r.left + 'px;top:' + r.top + 'px;width:' + w + 'px;height:' + Math.min(r.height, 90) + 'px;background:' + bg + ';color:' + cs.color + ';font:' + cs.font + ';box-shadow:0 6px 18px rgba(0,0,0,.4)';
    g.textContent = (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 70);
    document.body.append(bin, g);
    el.style.visibility = 'hidden';
    const dx = bx - (r.left + w / 2), dy = by - 10 - (r.top + Math.min(r.height, 90) / 2);
    bin.animate([{ opacity: 0, transform: 'translateY(16px) scale(.6)' }, { opacity: 1, transform: 'none', offset: .2 }, { opacity: 1, transform: 'none', offset: .85 }, { opacity: 0, transform: 'translateY(8px) scale(.9)' }], { duration: 1100, easing: 'ease-out' }).onfinish = () => bin.remove();
    const lid = bin.querySelector('.bl');
    lid.animate([{ transform: 'rotate(0)' }, { transform: 'rotate(-38deg) translateY(-1px)', offset: .25 }, { transform: 'rotate(-38deg) translateY(-1px)', offset: .7 }, { transform: 'rotate(0)' }], { duration: 1000, easing: 'ease-in-out', fill: 'both' });
    g.animate([
      { transform: 'translate(0,0) scale(1) rotate(0)', opacity: 1 },
      { transform: 'translate(' + dx * .55 + 'px,' + (dy * .45 - 20) + 'px) scale(.55) rotate(-8deg)', opacity: 1, offset: .45 },
      { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(.12) rotate(14deg)', opacity: .2 }
    ], { duration: 650, delay: 120, easing: 'cubic-bezier(.45,0,.85,.55)', fill: 'both' }).onfinish = () => g.remove();
  } catch (e) { el.style.visibility = ''; }
}
/* Mülleimer IMMER beim Löschen (Regel für alle Wex-Apps):
   Apps rufen beim Löschen/Entfernen collapseRow(zeile) bzw. binDrop/binFly auf. Als Sicherheitsnetz merkt sich WexBase die zuletzt
   angetippten Lösch-Knöpfe (Text/Beschriftung „Löschen“, „Entfernen“, „Leeren“, ✕ …). Löscht die App danach (deleteDoc oder
   writeBatch().delete, über wexHook) und kam in den letzten 2,5 s kein Mülleimer, fliegt die Zeile dieses Knopfs in den Mülleimer. */
var wexBinAt = 0;
const wexBinSrc = [];
const WEX_BIN_TXT = /l(ö|oe)sch|entfern|papierkorb|m(ü|ue)lleimer|leeren|verwerf/i;
document.addEventListener('click', e => {
  const b = e.target && e.target.closest ? e.target.closest('button,[role=button]') : null; if (!b) return;
  const t = ((b.getAttribute('aria-label') || '') + ' ' + (b.title || '') + ' ' + (b.textContent || '')).trim();
  if (WEX_BIN_TXT.test(t) || /^[✕×🗑]$/.test((b.textContent || '').trim())) { wexBinSrc.unshift({ b, t: Date.now() }); wexBinSrc.length = Math.min(wexBinSrc.length, 4); }
}, true);
// Mülleimer, ohne die Zeile zuzuklappen: bleibt das Element stehen (neu gezeichnet, „gelöscht“-Hinweis), wird es danach wieder sichtbar
function binFly(el) {
  if (!el || !el.isConnected) { hap(28); return; }
  binDrop(el);
  setTimeout(() => { if (el.isConnected) el.style.visibility = ''; }, 900);
}
function wexBinAuto() {
  try {
    const now = Date.now(); if (now - wexBinAt < 2500 || RM()) return;
    const x = wexBinSrc.find(s => now - s.t < 12000 && s.b.isConnected && s.b.getClientRects().length); if (!x) return;
    wexBinSrc.length = 0;
    binFly(x.b.closest('.chip,tr,li,.it,.prow,.rep,.msg,.rw,.todo,article,.card,details') || x.b);
  } catch (e) {}
}
function collapseRow(el) {
  if (!el || !el.isConnected || RM()) return;
  binDrop(el);
  if (el.tagName !== 'TR') { el.style.maxHeight = el.offsetHeight + 'px'; void el.offsetHeight; }
  el.classList.add('rm');
}
function pageFade(el) { try { if (!el || RM() || !el.animate) return; el.animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 280, easing: 'cubic-bezier(.2,.8,.2,1)' }); } catch (e) {} }
function planeFly(b) {
  try {
    if (RM() || FXL() || !b) return;
    const r = b.getBoundingClientRect(), W = innerWidth, dir = r.left + r.width / 2 > W / 2 ? -1 : 1, D = r.top + r.height / 2 + 120;
    const p = document.createElement('div'); p.setAttribute('aria-hidden', 'true');
    p.style.cssText = 'position:fixed;z-index:99999;pointer-events:none;width:76px;height:52px;left:' + (r.left + r.width / 2 - 38) + 'px;top:' + (r.top + r.height / 2 - 26) + 'px;filter:drop-shadow(0 3px 4px rgba(0,0,0,.4))';
    p.innerHTML = '<svg viewBox="0 0 76 52" width="76" height="52"><path d="M3 34L72 20L32 46Z" fill="#e4e4de"/><path d="M3 34L72 20L29 36Z" fill="#fff" stroke="#b9b9b2" stroke-width=".8" stroke-linejoin="round"/><path d="M29 36L32 46L72 20" fill="#cfcfc8" stroke="#b9b9b2" stroke-width=".8" stroke-linejoin="round"/><g transform="translate(25 3.5) scale(.82)"><g class="wg" style="transform-box:fill-box;transform-origin:50% 100%"><ellipse cx="17" cy="8" rx="9" ry="5" fill="#fff" fill-opacity=".75" stroke="#999" stroke-width=".5" transform="rotate(-25 17 8)"/></g><g class="wg" style="transform-box:fill-box;transform-origin:50% 100%"><ellipse cx="23" cy="7" rx="8" ry="4.5" fill="#fff" fill-opacity=".65" stroke="#999" stroke-width=".5" transform="rotate(-10 23 7)"/></g><path d="M3.5 17L-1 18.5" stroke="#111" stroke-width="1.6" stroke-linecap="round"/><ellipse cx="14" cy="17" rx="11" ry="6.5" fill="#f5c400"/><path d="M10 11.5v11M16 11v12M21 12.2v9.6" stroke="#111" stroke-width="3"/><circle cx="27" cy="16" r="5" fill="#111"/><circle cx="33" cy="16" r="4" fill="#f5c400"/><circle cx="34.6" cy="15" r="1.3" fill="#111"/><path d="M35 12.5q3-4 5-3" stroke="#111" stroke-width="1.1" fill="none" stroke-linecap="round"/></g></svg>';
    document.body.appendChild(p);
    p.querySelectorAll('.wg').forEach((g, i) => g.animate([{ transform: 'scaleY(1)' }, { transform: 'scaleY(.25)' }], { duration: 70, iterations: Infinity, direction: 'alternate', delay: i * 20 }));
    const H = innerHeight, R = 52 + Math.random() * 36, sx = r.left + r.width / 2, sy = r.top + r.height / 2, cl = (v, a, b) => Math.max(a, Math.min(b, v));
    const cx = cl(sx, R + 12, W - R - 12), cy = cl(sy - R * 1.2, R + 12, H - R - 12);
    const thB = document.getElementById('themeBtn'), thR = thB && thB.offsetWidth ? thB.getBoundingClientRect() : null, themeMode = !!(thR && thR.width && document.documentElement.dataset.forced !== '1' && Math.random() < .35);   // Sichtbarkeit prüft live() während des Flugs
    // Ziel live verfolgen: Am Handy verschiebt die Tastatur die Seite beim Absenden, der Schriftzug kommt erst während des Flugs wieder ins Bild
    const t1 = document.querySelector('#title .t1'), want = !themeMode && !!t1 && t1.getBoundingClientRect().width > 20;
    const live = () => { const e = themeMode ? thB : (document.querySelector('#title .t1') || t1); if (!e) return null; const q = e.getBoundingClientRect(); return q.width && q.bottom > 0 && q.top < innerHeight * .6 ? [q.left + q.width / 2, q.top + q.height / 2] : null; };
    let tgt = (themeMode || want) && live() || null, ok = !!tgt && want;
    const turns = [1, 1.5, 2, 2.5][Math.random() * 4 | 0], cw = Math.random() < .5 ? 1 : -1, sw0 = (Math.random() - .5) * 90, sw2 = (Math.random() - .5) * 110, lp = Math.random() < .4 ? 1 : 0, xo = (Math.random() - .5) * 160;
    const P0 = 700, L = 1500 + 1100 * turns, C = 1900, E = 900, TOT = P0 + L + C + E, ez = u => u * u * (3 - 2 * u);
    const ea = (90 + cw * turns * 360) * Math.PI / 180, ex = cx + R * Math.cos(ea), ey = cy + R * Math.sin(ea);
    const T = () => tgt || [cx, -90];
    const pos = t => {
      if (t < P0) { const u = ez(t / P0); return [sx + (cx - sx) * u + Math.sin(u * Math.PI) * sw0, sy + (cy + R - sy) * u]; }
      if (t < P0 + L) { const u = (t - P0) / L, a = (90 + cw * turns * 360 * (u * .75 + ez(u) * .25)) * Math.PI / 180; return [cx + R * Math.cos(a), cy + R * Math.sin(a)]; }
      const [tx, ty] = T();
      if (t < P0 + L + C) { const u = (t - P0 - L) / C, e = ez(u), w = Math.sin(u * Math.PI); return [ex + (tx - ex) * e + w * sw2 + (lp ? Math.sin(u * Math.PI * 4) * 34 * w : 0), ey + (ty - ey) * e + (lp ? (Math.cos(u * Math.PI * 4) - 1) * 14 * w : 0)]; }
      const u = (t - P0 - L - C) / E; return [tx + xo * u * u, ty + (-110 - ty) * u * u];
    };
    const tb = P0 + L + C - 120, t2e = document.querySelector('#title .t2'); let tdone = false, d = 1, scrolled = false; const s0 = performance.now();
    const nearT2 = t => { if (!t2e || t < P0 + L) return false; const q = p.getBoundingClientRect(), qx = q.left + q.width / 2, qy = q.top + q.height / 2, rr = t2e.getBoundingClientRect(); return Math.hypot(Math.max(rr.left - qx, 0, qx - rr.right), Math.max(rr.top - qy, 0, qy - rr.bottom)) < 34; };
    const step = () => {
      if (!p.isConnected) return;
      const t = Math.min(TOT, performance.now() - s0);
      try {
        if (t < P0 + L + C - 300 && (want || themeMode)) { const v = live(); if (v) { tgt = v; if (want) ok = true; } else if (!scrolled && t > P0 && scrollY > 0) { scrolled = true; try { scrollTo({ top: 0, behavior: 'smooth' }); } catch (e) { scrollTo(0, 0); } } }
        const a = pos(Math.max(0, t - 50)), b2 = pos(Math.min(TOT, t + 50)), q = pos(t), dx = b2[0] - a[0], dy = b2[1] - a[1];
        if (Math.abs(dx) >= .5) d = dx < 0 ? -1 : 1;
        const rot = cl(Math.atan2(dy, Math.max(Math.abs(dx), 1)) * 180 / Math.PI * d, -38, 38);
        p.style.transform = 'translate(' + (q[0] - sx) + 'px,' + (q[1] - sy) + 'px) rotate(' + rot + 'deg) scaleX(' + d + ')';
        p.style.opacity = t > TOT - 250 ? (TOT - t) / 250 : 1;
        if (ok && !tdone && (t >= tb - 150 || nearT2(t))) { tdone = true; if (typeof titleBreak === 'function') titleBreak(document.querySelector('#title .t1') || t1); }
        if (themeMode && !tdone && t >= tb) { tdone = true; if (tgt && typeof themeFlip === 'function') themeFlip(thB); }
        if (typeof wakeZw === 'function') { const r2 = p.getBoundingClientRect(), qx = r2.left + r2.width / 2, qy = r2.top + r2.height / 2; document.querySelectorAll('svg.zw').forEach(z => { const zr = z.getBoundingClientRect(); if (zr.width && Math.hypot(qx - (zr.left + zr.width / 2), qy - (zr.top + zr.height / 2)) < 85) wakeZw(z); }); }
      } catch (e) {}
      if (t >= TOT) { p.remove(); return; }
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  } catch (e) {}
}
const handMode = () => { try { return localStorage.getItem('wex_hand') || ''; } catch (e) { return ''; } };

/* ---------- Button-Muster (Prompt-Sammlung, Prompt 6) ----------
   1 Ladekreis, dann Haken: Speichern/Senden & Co. zeigen einen Ladekreis, bis Firestore die Änderung bestätigt hat
     Nur wenn der Tipp wirklich etwas schreibt: Die App ruft nach dem Start wexHook(F, db) auf; das zählt Schreibvorgänge
     (setDoc, updateDoc, addDoc, deleteDoc, Batch, Transaktion) und wartet mit waitForPendingWrites. Doppeltes Tippen ist
     gesperrt, danach kurz ein Haken. Öffnet der Knopf erst eine Rückfrage oder zeichnet die App ihn neu, passiert nichts.
     Abschalten je Knopf: data-nobusy.
   4 Wackeln bei Fehler: Kommt kurz nach einem Tipp eine Fehlermeldung, wackelt der Knopf, betroffene Felder werden rot,
     Fehler-Vibration, in Formularen steht die Meldung zusätzlich unter dem Knopf. Direkt aufrufbar: wexFail(el, msg).
   7 „Kopiert“: Nach dem Kopieren in die Zwischenablage zeigt der Knopf kurz „✓ Kopiert“.
   8 Grauer Knopf sagt, warum: Antippen eines gesperrten Knopfs zeigt den Grund (data-why, sonst title, sonst
     leere Pflichtfelder darüber, sonst „läuft gerade“).
   10 Federnder Schalter: input.wsw (und .swi der Getränke-App) federn nach und vibrieren kurz. */
(function () {
  const R = document.documentElement;
  const SAVE = /^(?:[✓💾📨📤➕+]\s*)?(Speichern|Sichern|Senden|Absenden|Abschicken|Eintragen|Anlegen|Erstellen|Hinzufügen|Übernehmen|Ändern|Aktualisieren|Registrieren|Einreichen|Beantragen|Bestellen|Mit dem Bus|Ich fahre selber|Fahre selber|Doch selber fahren|Doch mit dem Bus|Busplatz in der Tauschbörse freigeben|Freigabe zurückziehen)\b/i;
  const NOBUSY = 'nav,.tabs,#nav,#navb,#sbar,[role=tablist],summary,.hold,[data-nobusy],.seg,.hseg,#ohFab';
  const OVL = '#modal, #dlg, #sheet, #ovl, #fbOv, .modal, .fbov, [role=dialog], #egg';
  const ERR = /fehler|fehlgeschlagen|nicht möglich|abgelehnt|keine berechtigung|falsch|stimmt nicht|ungültig|zu viele versuche|nicht gespeichert|nicht gesendet/i;
  const vis = e => !!e && !e.hidden && e.getClientRects().length > 0 && getComputedStyle(e).display !== 'none' && getComputedStyle(e).visibility !== 'hidden';
  const overlayOpen = b => [...document.querySelectorAll(OVL)].some(o => vis(o) && !o.contains(b));
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const NS = 'http://www.w3.org/2000/svg';
  const CK = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path class="wb-ckp" d="M5 12.5l4.5 4.5L19 7.5" pathLength="1"/></svg>';
  let last = { b: null, t: 0 };   // zuletzt angetippter Knopf (für Fehler und „Kopiert“)

  /* Hilfsschicht im Knopf: Text wird unsichtbar (Breite bleibt), darüber Ladekreis, Haken oder Text */
  function cover(b, cls, html) {
    let i = b.querySelector(':scope > .wb-i');
    if (!i) {
      if (getComputedStyle(b).position === 'static') { b.style.position = 'relative'; b.dataset.wbPos = '1'; }
      i = document.createElement('span'); i.setAttribute('aria-hidden', 'true'); b.appendChild(i);
      i.style.color = getComputedStyle(b).color;
    }
    i.className = 'wb-i ' + cls; i.innerHTML = html || '';
    b.classList.add('wb-on'); return i;
  }
  function uncover(b) {
    const i = b.querySelector(':scope > .wb-i'); if (i) i.remove();
    b.classList.remove('wb-on', 'wb-busy'); b.removeAttribute('aria-busy');
    if (b.dataset.wbPos) { b.style.position = ''; delete b.dataset.wbPos; }
  }

  /* 4 · Wackeln bei Fehler */
  function wexFail(el, msg, o) {
    try {
      if (!el || !el.isConnected) return;
      hap([30, 60, 30]);
      const box = el.closest('form, .card, .modal-in, .dlg-in, .dlg, .sheet-in, section, .box') || el.parentElement;
      if (!RM()) el.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-7px)' }, { transform: 'translateX(6px)' }, { transform: 'translateX(-4px)' }, { transform: 'translateX(3px)' }, { transform: 'translateX(0)' }], { duration: 420, easing: 'ease-out' });
      el.classList.add('wb-err'); setTimeout(() => el.classList.remove('wb-err'), 1400);
      /* betroffene Felder rot: bei Passwort-/E-Mail-Fehlern diese Felder, sonst leere Pflichtfelder */
      if (box) {
        let f = [];
        if (/passwort/i.test(msg || '')) f = [...box.querySelectorAll('input[type=password]')];
        if (/e-mail|mail/i.test(msg || '')) f = f.concat([...box.querySelectorAll('input[type=email]')]);
        if (!f.length) f = [...box.querySelectorAll('input[required], select[required], textarea[required]')].filter(x => !x.value);
        f.filter(vis).forEach(x => { x.classList.add('wb-bad'); x.setAttribute('aria-invalid', 'true'); x.addEventListener('input', () => { x.classList.remove('wb-bad'); x.removeAttribute('aria-invalid'); }, { once: true }); });
        /* Meldung unter dem Knopf, aber nur in Formularen mit Eingabefeldern (nicht in der Eingabezeile des Chats: dort würde sie das Feld zusammendrücken) */
        if (msg && !(o && o.noMsg) && !el.closest('.cin, [data-nomsg]') && box.querySelector('input:not([type=checkbox]):not([type=radio]):not([type=hidden]), textarea')) {
          box.querySelectorAll('.wb-msg').forEach(x => x.remove());
          const m = document.createElement('div'); m.className = 'wb-msg'; m.setAttribute('role', 'alert'); m.textContent = String(msg).replace(/^[⚠️✗×\s]+/, '');
          (el.closest('.btns, .row, .bar, .brow, .actions, .sh-btns') || el).insertAdjacentElement('afterend', m);
          const bye = () => { m.remove(); box.removeEventListener('input', bye); };
          box.addEventListener('input', bye); setTimeout(bye, 7000);
        }
      }
    } catch (e) {}
  }
  window.wexFail = wexFail;

  /* Hinweis statt Erfolg: Meldungen wie „E-Mail und Passwort eingeben“ bekommen ein „!“ statt eines Hakens.
     Die App ruft wexHint(text) im toast() auf: liefert das Symbol (SVG) für Hinweise, sonst ''. */
  const HINT = /eingeben|eintragen|bitte|wähle|auswählen|zuerst|mindestens|höchstens|fehlt|zu (lang|kurz|groß)|ungültig|darf nicht|kann nicht|geht nicht|nicht erlaubt|noch nicht|nicht mehr|braucht internet|internet benötigt|konnte nicht|hat nicht geklappt|nicht überein|stimmt schon|nicht verfügbar|nicht gefunden|unbekannt|liegt (vor|nach|in der vergangenheit)|müssen|muss |schon |überschneidet|zurzeit ausgeschaltet|gerade ausgeschaltet|gerade ausgeblendet|unterstützt das nicht|sieht nicht wie|kein gültiges|denselben|erst ab|gehört schon|z\. ?b\.|\d ?bis \d|^(kein|keine|nichts|niemand|nur|erst|schon|noch keine|nicht(?! stören))\b/i;
  const FIX = /eingeben|eintragen|bitte|wähle|auswählen|zuerst|mindestens|höchstens|ungültig|zu (lang|kurz)|darf nicht|nicht überein/i;
  /* Haken nur, wenn wirklich etwas geklappt hat: Verneinungen („stimmt nicht“, „nichts gelöscht“) bekommen „!“, Laufendes („Wird gesendet …“) drei Punkte. */
  const NO = /\bnicht\b(?! stören)|\bnichts\b|\bkeine?[mnrs]?\b|\bfalsch\b|\bleer\b|lädt noch|nochmal versuchen|gibt es schon|(hast du|haben .*) schon\b|brauch(st|en|t) .*internet|\b(geht|gehen|kann) nur\b|ein anderer admin/i, RUN = /…\s*(\d+\s*%?)?$/;
  window.wexHint = m => RUN.test(String(m || '').trim()) ? '<svg class="ck hi" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" pathLength="1"/><path d="M7.5 12h.2M12 12h.2M16.5 12h.2" pathLength="1"/></svg>' : HINT.test(String(m || '')) || NO.test(String(m || '')) ? '<svg class="ck hi" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" pathLength="1"/><path d="M12 7v6.5M12 17v.2" pathLength="1"/></svg>' : '';

  /* Fehlermeldungen (Toasts) beobachten: role=alert oder typischer Fehlertext */
  let errT = 0, errMsg = '';
  const onErr = (t) => {
    errT = Date.now(); errMsg = t;
    const b = last.b;
    if (b && Date.now() - last.t < 4500 && !b.classList.contains('wb-busy')) wexFail(b, t);
  };
  new MutationObserver(ms => {
    for (const m of ms) for (const n of m.addedNodes) {
      if (n.nodeType !== 1 || !n.classList || !n.classList.contains('ti')) continue;
      const t = (n.textContent || '').trim();
      if (n.getAttribute('role') === 'alert' || ERR.test(t) || (n.classList.contains('hint') && FIX.test(t))) onErr(t);
    }
  }).observe(document.body, { childList: true, subtree: true });

  /* 1 · Ladekreis, dann Haken */
  let W = 0, pendingFn = null;
  /* Wartende Einträge (ohne Netz geschrieben, noch nicht beim Server): pro App in localStorage gemerkt, damit die Zahl einen Neustart übersteht.
     Nicht mitgezählt: Hintergrund wie „gelesen“, „zuletzt da“, Push-Kennungen, Protokoll. Gesendet wird von Firestore selbst; hier wird nur gezählt.
     Anzeige: $('net').textContent = wexNetT(online) – neu zeichnen bei Ereignis 'wexpend'. WexApps zählt alle Apps zusammen. */
  const PK = 'wexpend:', pMe = PK + (location.pathname.split('/')[1] || 'app'), pHub = /wexhainis-apps$/.test(pMe), pLive = new Map();
  const pGet = k => { try { return Math.max(0, +localStorage.getItem(k) || 0); } catch (e) { return 0; } };
  const pSet = (k, n) => { try { if (n) localStorage.setItem(k, n); else localStorage.removeItem(k); } catch (e) {} };
  const pOthers = () => { try { return Object.keys(localStorage).filter(k => k.startsWith(PK) && k !== pMe); } catch (e) { return []; } };
  let pOld = window.__DEMO ? 0 : pGet(pMe), pSettle = null;
  const pendOk = (path, d) => !!path && !/^(\w*seen|\w*[pP]ushTokens|chatPres|chatState|chatDir|chatStoryViews|prefs|stdbcread|stdlog|pushLog)\//.test(path)
    && !(d && typeof d === 'object' && Object.keys(d).length && Object.keys(d).every(k => /^(rd|dl|ty)\./.test(k)));
  const pendEv = () => { if (!window.__DEMO) pSet(pMe, pOld + pLive.size); dispatchEvent(new Event('wexpend')); };
  function pendAdd(path, d, p) {
    if (!p || typeof p.then !== 'function' || !pendOk(path, d)) return;
    const o = pLive.get(path) || { n: 0, t: Date.now() }; o.n++; pLive.set(path, o); pendEv();
    setTimeout(() => dispatchEvent(new Event('wexpend')), 2100);
    const done = () => { if (--o.n <= 0 && pLive.get(path) === o) pLive.delete(path); pendEv(); };
    p.then(done, done);
  }
  // Rest vom letzten Mal: verschwindet, sobald Firestore alles Alte bestätigt hat
  function pendInit(F, db) {
    if (window.__DEMO || typeof F.waitForPendingWrites !== 'function' || typeof F.onAuthStateChanged !== 'function') return;
    let u = null;
    const settle = async () => {
      if (pSettle || !u || !(pOld || (pHub && pOthers().length))) return; pSettle = true;
      const ot = pHub ? pOthers().map(k => [k, pGet(k)]) : [], me = u;
      try { await sleep(1200); await F.waitForPendingWrites(db); if (me === u) { pOld = 0; ot.forEach(([k, n]) => { if (pGet(k) === n) pSet(k, 0); }); pendEv(); } } catch (e) {}
      pSettle = null;
    };
    try { F.onAuthStateChanged(F.getAuth(), x => { u = x && x.uid; settle(); }); } catch (e) {}
    addEventListener('online', () => setTimeout(settle, 1500));
  }
  if (pHub) addEventListener('storage', e => { if (e.key && e.key.startsWith(PK)) dispatchEvent(new Event('wexpend')); });
  // on = online: ganz frische Einträge (unter 2 s) nicht zeigen, sonst blitzt die Anzeige bei jedem Speichern auf
  window.wexPendN = on => { const t = Date.now() - 2000; let n = pOld; pLive.forEach(o => { if (!on || o.t <= t) n++; }); if (pHub) pOthers().forEach(k => { n += pGet(k); }); return n; };
  window.wexNetT = on => { const n = window.wexPendN(on); return on ? (n ? n + (n === 1 ? ' wird gesendet' : ' werden gesendet') : 'online') : (n ? 'offline · ' + n + (n === 1 ? ' wartet' : ' warten') : 'offline'); };
  if (!pHub) window.wexOutWarn = () => { const n = window.wexPendN(false); return n ? n + (n === 1 ? ' Eintrag ist' : ' Einträge sind') + ' noch nicht gesendet und können beim Abmelden verloren gehen.' : ''; };   // die Strichliste hat eine eigene Fassung
  /* Auf einen Schreibvorgang warten, ohne dass die Oberfläche ohne Netz hängt: gibt 'q' zurück, wenn er auf dem Handy liegt und später gesendet wird.
     Ein späterer Fehler (z. B. Anmeldung inzwischen geschlossen) kommt über late(e). */
  window.wexSend = (fn, late) => new Promise((res, rej) => {
    const had = new Set(pLive.values()), t0 = Date.now(); let end = false, q = false, iv = 0;
    const mine = () => [...pLive.values()].some(o => !had.has(o));
    Promise.resolve().then(fn).then(v => { end = true; clearInterval(iv); res(v); }, e => { end = true; clearInterval(iv); if (q) { if (late) late(e); } else rej(e); });
    if (!window.__DEMO) iv = setInterval(() => { if (end) return clearInterval(iv); if (mine() && Date.now() - t0 > (navigator.onLine === false ? 500 : 8000)) { q = true; clearInterval(iv); res('q'); } }, 200);
  });
  window.wexHook = (F, db) => {
    try {
      if (!F || F.__wex) return; F.__wex = true;
      // Offene Datenabfragen zählen (für wexSettle): Live-Abfragen bis zur ersten Antwort, einmalige bis zum Ende
      const ld = d => { window.wexLoadN = Math.max(0, (window.wexLoadN || 0) + d); }, oneL = () => { let on = true; ld(1); return () => { if (on) { on = false; setTimeout(() => ld(-1), 0); } }; };
      ['getDoc', 'getDocs'].forEach(k => { const f = F[k]; if (typeof f === 'function') F[k] = function () { const p = f.apply(this, arguments); if (p && typeof p.then === 'function') { const e = oneL(); p.then(e, e); } return p; }; });
      { const f = F.onSnapshot; if (typeof f === 'function') F.onSnapshot = function (...a) { const e = oneL(), w = g => function () { e(); return g.apply(this, arguments); };
        a = a.map((x, i) => typeof x === 'function' ? w(x) : i && x && typeof x === 'object' && typeof x.next === 'function' ? Object.assign({}, x, { next: w(x.next.bind(x)), error: x.error ? w(x.error.bind(x)) : e }) : x);
        let u; try { u = f.apply(this, a); } catch (er) { e(); throw er; } return typeof u === 'function' ? function () { e(); return u.apply(this, arguments); } : u; }; }
      ['setDoc', 'updateDoc', 'addDoc', 'deleteDoc', 'runTransaction'].forEach(k => { const f = F[k]; if (typeof f === 'function') F[k] = function (r, d) {
        W++; if (k === 'deleteDoc') wexBinAuto();
        if (k === 'runTransaction') return navigator.onLine === false && !window.__DEMO ? Promise.reject(Object.assign(new Error('Dafür brauchst du Internet.'), { code: 'unavailable', userMsg: 'Dafür brauchst du Internet.' })) : f.apply(this, arguments);
        const p = f.apply(this, arguments); pendAdd(k === 'addDoc' ? r && r.path + '/' + W : r && r.path, d, p); return p;
      }; });
      const wb = F.writeBatch; if (typeof wb === 'function') F.writeBatch = function () { const x = wb.apply(this, arguments), c = x.commit; let hasDel = false, pk = ''; ['set', 'update', 'delete'].forEach(m => { const o = x[m]; if (typeof o === 'function') x[m] = function (r, d) { if (!pk && r && pendOk(r.path, d)) pk = r.path; return o.apply(x, arguments); }; }); const dl = x.delete; if (typeof dl === 'function') x.delete = function () { hasDel = true; return dl.apply(x, arguments); }; x.commit = function () { W++; if (hasDel) wexBinAuto(); const p = c.apply(x, arguments); if (pk) pendAdd(pk, null, p); return p; }; return x; };
      pendInit(F, db);
      if (typeof F.waitForPendingWrites === 'function') pendingFn = () => F.waitForPendingWrites(db);
    } catch (e) {}
  };
  async function busy(b, t0, w0) {
    for (const d of [60, 160, 300]) { await sleep(d); if (W > w0) break; }
    if (W <= w0) return;                      // nichts geschrieben (z. B. nur ein Formular geöffnet)
    if (!b.isConnected || b.disabled || b.dataset.busy || b.classList.contains('spin') || b.getAttribute('aria-busy') || b.classList.contains('wb-on')) return;
    if (overlayOpen(b)) return;               // Rückfrage offen: deren OK-Knopf übernimmt
    const w = pendingFn; if (typeof w !== 'function') return;
    const wasDis = b.disabled;
    b.classList.add('wb-busy'); b.setAttribute('aria-busy', 'true'); b.disabled = true;
    cover(b, 'spin', '');
    let ok = true;
    try { await Promise.all([Promise.race([Promise.resolve().then(w), sleep(2500)]), sleep(450)]); } catch (e) { ok = false; }
    if (errT > t0) ok = false;
    if (!b.isConnected) return;              // App hat neu gezeichnet: sie zeigt selbst, was passiert ist
    b.disabled = wasDis;
    if (!ok) { uncover(b); wexFail(b, errMsg); return; }
    if (RM()) { uncover(b); return; }
    cover(b, 'ok', CK); hap(15);
    setTimeout(() => { if (b.isConnected) uncover(b); }, 950);
  }
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('button'); if (!b) return;
    last = { b, t: Date.now() }; b._wbT = last.t;
    if (b.disabled || b.closest(NOBUSY)) return;
    const t = (b.textContent || '').trim();
    if (t.length > 44 || !SAVE.test(t)) return;
    busy(b, Date.now(), W);
  }, true);

  /* 7 · „Kopiert“ */
  try {
    const cb = navigator.clipboard;
    if (cb && cb.writeText && !cb.__wex) {
      const orig = cb.writeText.bind(cb);
      cb.writeText = function (txt) {
        const b = last.b, t = last.t;
        return orig(txt).then(r => {
          if (b && b.isConnected && Date.now() - t < 2500 && !b.classList.contains('wb-on') && !/kopiert/i.test(b.textContent || '')) {
            const narrow = b.offsetWidth < 92;
            cover(b, 'cp', narrow ? CK : CK + '<span>Kopiert</span>'); hap(12);
            setTimeout(() => { if (b.isConnected) uncover(b); }, 1500);
          }
          return r;
        });
      };
      cb.__wex = true;
    }
  } catch (e) {}

  /* 8 · Grauer Knopf sagt, warum */
  function why(b) {
    if (b.dataset.why) return b.dataset.why;
    if (b.classList.contains('wb-busy') || b.dataset.busy || (b._wbT && Date.now() - b._wbT < 60000)) return 'Moment – das läuft gerade noch.';
    const tl = b.getAttribute('title'); if (tl && tl.trim() && tl.trim() !== (b.textContent || '').trim()) return tl.trim();
    const box = b.closest('form, .card, .modal-in, .dlg-in, .dlg, section');
    if (box) {
      const f = [...box.querySelectorAll('input[required], select[required], textarea[required]')].filter(x => vis(x) && !x.value);
      if (f.length) {
        const lab = x => { const l = x.labels && x.labels[0]; return ((l && l.textContent) || x.getAttribute('aria-label') || x.placeholder || '').trim().replace(/\s*\*$/, ''); };
        f.forEach(x => { x.classList.add('wb-bad'); x.addEventListener('input', () => x.classList.remove('wb-bad'), { once: true }); });
        const n = f.map(lab).filter(Boolean);
        return n.length ? 'Bitte zuerst ausfüllen: ' + n.slice(0, 3).join(', ') : 'Bitte zuerst die Felder darüber ausfüllen.';
      }
    }
    return /…|\.\.\.$/.test((b.textContent || '').trim()) ? 'Moment – das läuft gerade noch.' : 'Gerade nicht möglich.';
  }
  let tip = null, tipT = 0, pd = null;
  function showTip(b) {
    const txt = why(b); if (!txt) return;
    if (tip) tip.remove(); clearTimeout(tipT);
    tip = document.createElement('div'); tip.className = 'wb-tip'; tip.setAttribute('role', 'status'); tip.textContent = txt;
    document.body.appendChild(tip);
    const r = b.getBoundingClientRect(), w = Math.min(280, innerWidth - 20); tip.style.maxWidth = w + 'px';
    const tw = tip.offsetWidth, th = tip.offsetHeight;
    let x = Math.max(10, Math.min(innerWidth - tw - 10, r.left + r.width / 2 - tw / 2)), y = r.top - th - 10;
    if (y < 8) { y = r.bottom + 10; tip.classList.add('dn'); }
    tip.style.left = x + 'px'; tip.style.top = y + 'px';
    tip.style.setProperty('--ax', Math.max(12, Math.min(tw - 12, r.left + r.width / 2 - x)) + 'px');
    hap(8);
    if (!RM()) { b.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-3px)' }, { transform: 'translateX(3px)' }, { transform: 'translateX(0)' }], { duration: 260 }); }
    const t = tip; tipT = setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 250); }, 2600);
  }
  const disBtn = e => { const b = e.target && e.target.closest && e.target.closest('button'); return b && b.disabled && !b.closest('[aria-hidden=true]') ? b : null; };
  document.addEventListener('pointerdown', e => { const b = disBtn(e); pd = b ? { b, x: e.clientX, y: e.clientY, t: Date.now() } : null; }, true);
  document.addEventListener('pointerup', e => {
    if (!pd) return; const b = disBtn(e), p = pd; pd = null;
    if (b !== p.b || Math.abs(e.clientX - p.x) > 12 || Math.abs(e.clientY - p.y) > 12 || Date.now() - p.t > 800) return;
    showTip(b);
  }, true);
  addEventListener('scroll', () => { if (tip) { tip.remove(); tip = null; } }, { passive: true, capture: true });

  /* 10 · Federnder Schalter: kurze Vibration beim Umschalten */
  document.addEventListener('change', e => { const x = e.target; if (x && x.matches && x.matches('input.wsw, input.swi')) hap(10); }, true);
})();

/* ---------- Neue Version: für alle Wex-Apps gleich (wie WexUmzug) ----------
   wexUpdate({ busy }) einmal in der App aufrufen. Der Service Worker der App muss skipWaiting + clients.claim nutzen.
   Ablauf: alle 5 Minuten und beim Zurückkehren in die App nach einer neuen Version schauen → Meldung „Neue Version wird geladen …“
   → neu laden, sobald gerade niemand etwas eingibt und kein Dialog offen ist (busy() der App sagt zusätzlich „warten“).
   Rückgabe: { want() – jetzt neu laden wollen (z. B. „Update erzwingen“), check() – nach neuer Version schauen }. */
window.wexUpdate = function (o) {
  o = o || {};
  if (window.__wexUpd) return window.__wexUpd;
  let reg = null, pending = false, going = false;
  const typing = () => { const ae = document.activeElement; return !!ae && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName) && !/^(checkbox|radio|button|file|range)$/.test(ae.type || ''); };
  const safe = () => { if (document.hidden || typing()) return false; try { if (o.busy && o.busy()) return false; } catch (e) {} return true; };
  const tick = () => { if (!pending || going) return; if (safe()) { going = true; setTimeout(softReload, 900); } else setTimeout(tick, 3000); };
  // Anzeige: in allen Apps dieselbe Leiste unten (Ladekreis + Text), bis neu geladen wird
  const show = () => {
    if (document.getElementById('wexUpd')) return;
    const d = document.createElement('div'); d.id = 'wexUpd'; d.setAttribute('role', 'status');
    d.innerHTML = '<i class="wu-s" aria-hidden="true"></i><span>Neue Version wird geladen …</span>';
    document.body.appendChild(d); try { hap(10); } catch (e) {}
  };
  const want = () => { if (pending) return; pending = true; show(); tick(); };
  const check = () => (reg ? reg.update().catch(() => {}) : Promise.resolve());
  if ('serviceWorker' in navigator) {
    const had = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) want(); });   // nicht beim allerersten Start
    navigator.serviceWorker.ready.then(r => { reg = r; }).catch(() => {});
    setInterval(() => { if (!document.hidden) check(); }, 5 * 60000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) { check(); tick(); } });
  }
  return (window.__wexUpd = { want, check, pending: () => pending });
};

/* ---------- Versionsverlauf: Ansicht wie in der Strichliste (für alle Wex-Apps gleich) ----------
   wexChangelogHTML(liste, APP_VERSION) → HTML für den Dialog der App. liste: [{ v, d?: 'JJJJ-MM-TT', i: ['Text', …] }], neueste zuerst. */
window.wexChangelogHTML = function (list, cur) {
  const e = x => String(x == null ? '' : x).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const dt = d => { if (!d) return ''; const [y, m, t] = String(d).split('-'); const x = new Date(+y, m - 1, +t); return isNaN(x) ? '' : x.toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' }); };
  return '<div class="wcl-n">Nur für dich als Super-Admin sichtbar.</div>' + (list || []).map(x => '<div class="clv"><div class="clh"><b>v' + e(x.v) + '</b><small>' + [dt(x.d), x.v === cur ? 'aktuell' : ''].filter(Boolean).join(' · ') + '</small></div><ul>' +
    (x.i || []).map(t => '<li>' + e(t) + '</li>').join('') + '</ul></div>').join('');
};

/* ---------- Reiter der unteren Leiste merken (1.52.0) ----------
   Rollen und Freigaben kommen erst nach dem Start vom Server. Damit die Leiste nicht erst unvollständig erscheint und dann wächst,
   zeigt sie bis dahin die Reiter vom letzten Mal (je App und Person, nur auf diesem Gerät).
   wexTabMem(app, uid, { reiter: true|false, … }, fertig) → gleiches Objekt; fertig = Rollen und Einstellungen sind da (dann wird gemerkt).
   Nur Anzeige: Die App zeigt im Reiter selbst bis dahin den Ladezustand, und Daten schützen die Regeln. */
window.wexTabMem = function (app, uid, now, done) {
  if (window.__DEMO || !uid) return now;
  const K = 'wextabs_' + app; let m = null; try { m = JSON.parse(localStorage.getItem(K) || 'null'); } catch (e) {}
  if (!m || m.u !== uid || !m.t) m = null;
  if (done) { const t = {}; Object.keys(now).forEach(k => { t[k] = now[k] ? 1 : 0; }); const s = JSON.stringify({ u: uid, t }); if (!m || JSON.stringify(m) !== s) try { localStorage.setItem(K, s); } catch (e) {} return now; }
  const o = {}; Object.keys(now).forEach(k => { o[k] = !!(now[k] || m && m.t[k]); }); return o;
};

/* ---------- Stelle behalten beim Neuzeichnen (1.6.0) ----------
   Nach einer Aktion (Zahlung buchen, Aufforderung senden …) zeichnen die Apps neu. Dabei sollen aufgeklappte Bereiche
   offen bleiben und man an derselben Stelle der Seite bleiben.
   wexKeepUI(root, fn, sig): merkt sich vor fn() Auf/Zu aller <details> in root und die Scrollposition, stellt beides danach wieder her.
     sig = Ansicht (z. B. Reiter). Wechselt sie, wird nichts wiederhergestellt (neue Seite beginnt normal).
     Schlüssel eines <details>: data-k, sonst id, sonst Text der Überschrift ohne Zahlen (Zähler ändern sich).
   wexPatch(el, html|node): gleicht den Inhalt ab statt ihn zu ersetzen – Unverändertes bleibt stehen (kein Flackern, Animationen laufen weiter).
     Nur für Inhalt mit delegierten Klicks (kein el.onclick an einzelnen Knöpfen), sonst behalten alte Knöpfe alte Daten. */
(function () {
  const dkey = d => { if (d.dataset && d.dataset.k) return 'k:' + d.dataset.k; if (d.id) return '#' + d.id; const s = d.querySelector(':scope > summary'); return s ? 't:' + s.textContent.replace(/[\d.,€%()]+/g, '').replace(/\s+/g, ' ').trim().slice(0, 80) : null; };
  window.wexKeepUI = function (root, fn, sig) {
    if (!root || depth) return fn(); // verschachtelt: der äußere Aufruf stellt wieder her
    const same = sig === undefined || root.__wkSig === sig; root.__wkSig = sig;
    // Ziel-Position: läuft schon eine Wiederherstellung (mehrere Zeichenschritte hintereinander), deren Ziel weiterverwenden
    const st = {}, y0 = want ? want.y : window.scrollY;
    if (same) root.querySelectorAll('details').forEach(d => { const k = dkey(d); if (k && !(k in st)) st[k] = d.open; });
    let r; depth++; try { r = fn(); } finally { depth--; }
    if (same) {
      const seen = {};
      root.querySelectorAll('details').forEach(d => { const k = dkey(d); if (!k || seen[k] || !(k in st)) return; seen[k] = 1; if (d.open !== st[k]) d.open = st[k]; });
      if (Math.abs(window.scrollY - y0) > 1) {
        go(y0);
        // Seite war beim Zeichnen kurz zu kurz (Bereich erst im nächsten Schritt wieder da): vor dem nächsten Bild nochmal versuchen
        if (Math.abs(window.scrollY - y0) > 1 && !want) { want = { y: y0 }; requestAnimationFrame(() => { const w = want; want = null; if (w && Math.abs(window.scrollY - w.y) > 1) go(w.y); }); }
      }
    }
    return r;
  };
  let want = null, depth = 0;
  /* wexPos: aus einem Eintrag zurück an dieselbe Stelle der Liste. Vor dem Öffnen keep(k, selektor), nach dem Zeichnen der Liste back(k).
     back setzt den Eintrag wieder auf dieselbe Höhe (auch wenn darüber etwas dazukam), ohne Eintrag gilt die alte Scrollposition. false = nichts gemerkt. */
  const posM = {}, posY = el => { let y = 0; for (let n = el; n; n = n.offsetParent) y += n.offsetTop; return y; };   // offsetTop: Einblend-Animationen zählen nicht mit
  window.wexPos = {
    keep(k, sel) { const el = sel && document.querySelector(sel); posM[k] = { y: window.scrollY, sel, d: el ? posY(el) - window.scrollY : null }; },
    back(k) {
      const m = posM[k]; if (!m) return false; delete posM[k]; want = null; const el = m.sel && document.querySelector(m.sel);
      if (el) for (let d = el.closest('details:not([open])'); d; d = d.parentElement && d.parentElement.closest('details:not([open])')) d.open = true;
      go(Math.max(0, el && m.d != null ? posY(el) - m.d : m.y)); this.at = (this.at || 0) + 1; return true;
    },
    drop(k) { delete posM[k]; }
  };
  const go = y => { try { window.scrollTo({ top: y, behavior: 'instant' }); } catch (e) { window.scrollTo(0, y); } };
  // Nutzer scrollt selbst: kein Zurückholen mehr
  ['touchstart', 'wheel', 'keydown'].forEach(ev => addEventListener(ev, () => { want = null; }, { passive: true, capture: true }));
  function patch(a, b, depth) {
    const A = [...a.childNodes], B = [...b.childNodes];
    if (A.length !== B.length || depth > 10) { a.replaceChildren(...B); return; }
    for (let i = 0; i < A.length; i++) {
      const x = A[i], y = B[i];
      if (x.nodeType !== y.nodeType || x.nodeName !== y.nodeName || (x.nodeType !== 1 && x.nodeType !== 3)) { a.replaceChild(y, x); continue; }
      if (x.nodeType === 3) { if (x.nodeValue !== y.nodeValue) x.nodeValue = y.nodeValue; continue; }
      const src = y.outerHTML;
      if (x._src === src || (x._src === undefined && x.outerHTML === src)) { x._src = src; continue; }
      if (x.namespaceURI !== y.namespaceURI || x.nodeName === 'svg' || x.nodeName === 'CANVAS' || (x.nodeName === 'IMG' && x.getAttribute('src') !== y.getAttribute('src'))) { a.replaceChild(y, x); continue; }
      [...x.attributes].forEach(t => { if (!y.hasAttribute(t.name) && !(t.name === 'open' && x.nodeName === 'DETAILS')) x.removeAttribute(t.name); });
      [...y.attributes].forEach(t => { if (x.getAttribute(t.name) !== t.value) x.setAttribute(t.name, t.value); });
      x._src = src;
      if (x.nodeName === 'INPUT' || x.nodeName === 'TEXTAREA') {
        if (x.type === 'checkbox' || x.type === 'radio') x.checked = y.checked;
        else if (x !== document.activeElement && x.value !== y.value) x.value = y.value;
        if (x.nodeName === 'INPUT') continue;
      }
      patch(x, y, depth + 1);
      if (x.nodeName === 'SELECT' && x !== document.activeElement) x.value = y.value;
    }
  }
  /* wexDraw(root, html): zeichnet nur neu, was sich geändert hat. html = genau ein Element (z. B. <div class="view">…</div>).
     Gleiche Blöcke am Anfang und Ende bleiben unberührt stehen, dazwischen wird ersetzt; ist alles gleich, passiert nichts → false.
     root._wd = null erzwingt einen vollen Neuaufbau (z. B. wenn eine Zeile schon ausgeblendet wurde und die Aktion dann fehlschlug). */
  window.wexDraw = function (root, html) {
    const w = root._wd, ok = w && w.el.parentNode === root && root.childNodes.length === 1;
    if (ok && w.html === html) return false;
    const t = document.createElement('div'); t.innerHTML = html;
    const el = t.firstElementChild, src = n => n.nodeType === 1 ? n.outerHTML : n.nodeType + ':' + n.nodeValue, B = [...el.childNodes], N = B.map(src), head = el.cloneNode(false).outerHTML;
    const A = ok ? [...w.el.childNodes] : [];
    if (!ok || w.head !== head || A.length !== w.nodes.length || A.some((n, i) => n !== w.nodes[i])) { root.replaceChildren(el); root._wd = { el, html, head, nodes: B, src: N }; return true; }
    let i = 0, k = 0; const m = Math.min(A.length, B.length);
    while (i < m && w.src[i] === N[i]) i++;
    while (k < m - i && w.src[A.length - 1 - k] === N[N.length - 1 - k]) k++;
    const ref = A[A.length - k] || null, mid = B.slice(i, B.length - k);
    A.slice(i, A.length - k).forEach(n => n.remove()); mid.forEach(n => w.el.insertBefore(n, ref));
    root._wd = { el: w.el, html, head, nodes: [...w.el.childNodes], src: N }; return true;
  };
  window.wexPatch = function (el, html) {
    let b = html; if (typeof html === 'string') { b = document.createElement('div'); b.innerHTML = html; }
    if (!el.firstChild) { el.replaceChildren(...b.childNodes); return; }
    patch(el, b, 0);
  };
})();

/* ---------- Kontakt & Feedback (Pflicht in jeder Wex-App) ----------
   wexContact({ app, ver, F, db, user, name }) hängt den Knopf „Kontakt & Feedback“ über die Fußzeile (#foot) und liefert
   { sync, open }. sync() bei jeder Änderung der Anmeldung aufrufen (am besten in footRender). Nachrichten landen in msgs/ und
   damit im Posteingang der Admin-App; die Antwort kommt in der App an. info beginnt immer mit „{app} v{Version}“.
   silent: true = ohne Knopf und Nachrichtenliste, nur das Fehlerformular mit Screenshot (Apps mit eigenem Formular); report(text) öffnet es von Hand.
   about() = [[Kürzel, Name, Kennung], …]: Auswahl „Worum geht es?“ (WexApps); steht dann in info hinter der App („· zu WexUmzug“).
   user() = angemeldeter Nutzer (Firebase) oder null, name() = Name genau wie im Profil (users/{uid}.name, prüfen die Regeln). */
window.wexContact = function (o) {
  const KIND = [['msg', 'Nachricht'], ['bug', 'Fehler melden'], ['idea', 'Idee']], LAB = { msg: '💬 Nachricht', bug: '🐞 Fehler', idea: '💡 Idee' };
  const HINT = { msg: 'Deine Nachricht', bug: 'Was ist passiert? Was hast du davor gemacht?', idea: 'Was können wir besser machen?' };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const say = t => { try { if (window.toast) window.toast(t); } catch (e) {} };
  const when = t => new Date(t).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  let uid = '', off = null, L = [], contact = null, ov = null, kind = 'msg', draft = '', about = '', back = null, pos = null, vvk = '', ec = null, shot = {}, shotOn = true;
  /* Tastatur offen: iOS schiebt die (äußere) Seite hoch, dann säße das Fenster zu weit oben. Seite an die Stelle vom Öffnen zurückholen
     und das Textfeld innerhalb der Karte in den sichtbaren Teil rollen (nur wenn sich der Platz geändert hat, sonst rollt der Nutzer selbst). */
  function hold(e) {
    const v = e && e.detail, t = ov && document.activeElement; if (!v || !t || !ov.contains(t) || t.tagName !== 'TEXTAREA') return;
    if (!v.kb) { vvk = ''; return; }
    if (pos && !(window.visualViewport && visualViewport.scale > 1.05)) wexUnpan(pos);
    const k = v.t + '/' + v.h; if (k === vvk) return; vvk = k;
    const C = ov.firstChild, c = C.getBoundingClientRect(), r = t.getBoundingClientRect(), d = Math.min(r.bottom - c.bottom + 12, r.top - c.top - 28);
    if (d > 0) C.scrollTop += d; else if (r.top < c.top) C.scrollTop -= c.top - r.top + 28;
  }
  // „gelesen“ gilt für alle Wex-Apps: überall sind dieselben Nachrichten zu sehen
  const keys = () => ['wexfb_seen_' + uid, 'wexstunden_msgseen_' + uid, 'strichliste_msgseen'];
  const seen = () => { try { return Math.max(...keys().map(k => +localStorage.getItem(k) || 0)); } catch (e) { return 0; } };
  const unread = () => L.filter(m => m.replyAt && m.replyAt > seen()).length;
  const W = document.createElement('div'); W.className = 'wexfbW'; W.hidden = true;
  W.innerHTML = '<button type="button" class="wexfbB"></button>';
  const foot = document.getElementById('foot'); if (o.silent) W.hidden = true; else if (foot) foot.before(W); else document.body.append(W);
  const me = () => { const u = o.user(); return (u && !u.isAnonymous && u.uid) || ''; };
  W.firstChild.onclick = () => open(unread() ? 'mine' : 'new');
  function paint() {
    const n = unread(); W.hidden = !uid || window.wexOneAcct();   // in WexApps: ein Kontakt für alle Apps auf der Startseite
    W.firstChild.innerHTML = '<span>💬 Kontakt &amp; Feedback' + (n ? ' <b>' + n + ' neu</b>' : '') + '</span><small>Frage, Fehler oder Idee? Schreib uns.</small>';
  }
  function sync() {
    const id = me(); if (o.silent) { uid = id; if (id) wexErr.ready(); return; }
    if (id === uid) return; if (id) setTimeout(wexErr.ready, 500); uid = id; L = []; draft = ''; if (off) { try { off(); } catch (e) {} off = null; } if (ov) close(); paint(); if (!id) return;
    let first = true;
    off = o.F.onSnapshot(o.F.query(o.F.collection(o.db, 'msgs'), o.F.where('uid', '==', id)), s => {
      const n0 = unread(); L = s.docs.map(d => Object.assign({ id: d.id }, d.data())).sort((a, b) => b.t - a.t);
      if (!first && unread() > n0 && !ov) say('Neue Antwort – unten bei „Kontakt & Feedback“'); first = false; paint(); if (ov && ov.dataset.v === 'mine') view('mine');
    }, e => console.warn('Kontakt', e));
  }
  function close() { if (!ov) return; ec = null; shot = {}; wexErr.busy = false; const x = ov; ov = null; document.removeEventListener('keydown', key, true); removeEventListener('wexvv', hold); x.remove(); document.documentElement.classList.remove('wexfbO'); if (back && back.isConnected) try { back.focus({ preventScroll: true }); } catch (e) {} }
  function key(e) { if (e.key === 'Escape' && ov) { e.stopPropagation(); close(); } }
  // Screenshot der Seite hinter dem Formular; läuft im Hintergrund, das Formular ist sofort da
  function snap() {
    if (shot.p) return shotPaint(); const s = shot = { st: 'run' };
    s.p = wexShot().then(d => { s.st = 'ok'; s.d = d; }, e => { s.st = 'fail'; console.warn('Screenshot', e); }).then(() => { if (shot === s) shotPaint(); }); shotPaint();
  }
  function shotPaint() {
    const el = ov && ov.querySelector('.wexfbS'); if (!el) return; el.hidden = kind !== 'bug'; if (el.hidden) return;
    el.querySelector('span').textContent = shot.st === 'ok' ? 'Screenshot mitsenden' : shot.st === 'fail' ? 'Screenshot nicht möglich' : 'Screenshot wird erstellt …';
    const c = el.querySelector('input'), i = el.querySelector('img'); c.disabled = shot.st === 'fail'; c.checked = shot.st !== 'fail' && shotOn; i.hidden = shot.st !== 'ok'; if (shot.d && i.src !== shot.d) i.src = shot.d;
  }
  function open(v, k, x) {
    if (o.silent) uid = me();
    if (!uid) return say('Bitte zuerst anmelden.');
    if (k) kind = k; else if (!ov && kind === 'bug') kind = 'msg'; ec = x || null; wexErr.busy = true;
    if (!ov) {
      back = document.activeElement; ov = document.createElement('div'); ov.className = 'wexfbM'; ov.innerHTML = '<div class="wexfbC" role="dialog" aria-modal="true" aria-label="Kontakt &amp; Feedback"></div>';
      pos = wexScr(); vvk = ''; addEventListener('wexvv', hold);
      ov.addEventListener('click', click); document.addEventListener('keydown', key, true); document.body.append(ov); document.documentElement.classList.add('wexfbO');
      if (!contact) o.F.getDoc(o.F.doc(o.db, 'config', 'contact')).then(s => { contact = s.exists() ? s.data() : {}; if (ov && ov.dataset.v === 'new') tel(); }).catch(() => {});
    }
    view(v || 'new');
  }
  function tel() {
    const el = ov.querySelector('.wexfbT'), c = contact || {}, t = String(c.tel || '').trim(); if (!el) return;
    el.innerHTML = (c.name ? 'Geht an <b>' + esc(c.name) + '</b>. ' : 'Geht an den technischen Admin. ') + 'Die Antwort kommt hier in der App.' + (t ? '<br><a href="tel:' + esc(t.replace(/[^\d+]/g, '')) + '">📞 Anrufen: ' + esc(t) + '</a>' : '');
  }
  function view(v) {
    const C = ov.firstChild; ov.dataset.v = v;
    const head = t => '<div class="wexfbH"><h3>' + t + '</h3><button type="button" data-fb="x" aria-label="Schließen">✕</button></div>';
    if (v === 'mine') {
      const s0 = seen();
      C.innerHTML = head('Meine Nachrichten') + (L.slice(0, 30).map(m => '<div class="wexfbI' + (m.replyAt > s0 ? ' neu' : '') + '"><small>' + (LAB[m.kind] || LAB.msg) + ' · ' + when(m.t) + (m.status === 'done' ? ' · erledigt' : m.reply ? '' : m.read ? ' · gelesen' : '') + '</small><p>' + esc(m.text) + '</p>' +
        (m.reply ? '<div class="wexfbR"><b>' + esc(m.replyBy || 'Antwort') + '</b> <small>' + (m.replyAt ? when(m.replyAt) : '') + '</small><p>' + esc(m.reply) + '</p></div>' : '') + '</div>').join('') || '<p class="wexfbT">Noch keine Nachrichten.</p>') +
        '<div class="wexfbF"><button type="button" data-fb="new" class="pri">Neue Nachricht</button></div>';
      try { keys().forEach(k => localStorage.setItem(k, String(Date.now()))); } catch (e) {} paint(); return;
    }
    const solo = !!(o.silent || ec);
    C.innerHTML = head(solo ? 'Fehler melden' : 'Kontakt &amp; Feedback') + '<p class="wexfbT"></p><div class="wexfbK" role="group" aria-label="Art"' + (solo ? ' hidden' : '') + '>' + KIND.map(([k, t]) => '<button type="button" data-fbk="' + k + '" aria-pressed="' + (k === kind) + '">' + t + '</button>').join('') + '</div>' +
      (o.about && !solo ? '<label class="wexfbA"><span>Worum geht es?</span><select>' + [['', 'Allgemein']].concat(o.about()).map(x => '<option value="' + x[0] + '"' + (x[0] === about ? ' selected' : '') + '>' + esc(x[1]) + '</option>').join('') + '</select></label>' : '') +
      '<label class="wexfbL"><span>' + (ec ? 'Was hast du gerade gemacht? (freiwillig)' : HINT[kind]) + '</span><textarea rows="5" maxlength="1000"></textarea></label><label class="wexfbD"' + (kind === 'bug' ? '' : ' hidden') + '><input type="checkbox" checked> <span>Geräte-Infos mitsenden (Handy, Browser)</span></label>' +
      '<label class="wexfbD wexfbS" hidden><input type="checkbox" checked> <span></span><img alt="Vorschau des Screenshots" hidden></label>' +
      '<div class="wexfbF">' + (L.length ? '<button type="button" data-fb="mine">Meine Nachrichten (' + L.length + ')</button>' : '') + '<button type="button" data-fb="send" class="pri">Senden</button></div>';
    tel(); const t = C.querySelector('textarea'); { const s = C.querySelector('.wexfbA select'); if (s) s.onchange = () => { about = s.value; }; } t.value = draft; t.oninput = () => { draft = t.value; }; C.querySelector('.wexfbS input').onchange = e => { shotOn = e.target.checked; };
    if (kind === 'bug') snap(); if (!ec) setTimeout(() => { if (t.isConnected) t.focus({ preventScroll: true }); }, 60);
  }
  function click(e) {
    if (e.target === ov) return close();
    const k = e.target.closest('[data-fbk]');
    if (k) { kind = k.dataset.fbk; ov.querySelectorAll('[data-fbk]').forEach(b => b.setAttribute('aria-pressed', String(b === k))); ov.querySelector('.wexfbL span').textContent = HINT[kind]; ov.querySelector('.wexfbD').hidden = kind !== 'bug'; if (kind === 'bug') snap(); else shotPaint(); return; }
    const b = e.target.closest('[data-fb]'); if (!b) return; const a = b.dataset.fb;
    if (a === 'x') close(); else if (a === 'send') send(b); else view(a);
  }
  async function send(b) {
    const x = ec, text = draft.trim().slice(0, 1000) || (x ? 'Automatisch erkannter Fehler: ' + x.msg : ''), dev = kind === 'bug' && ov.querySelector('.wexfbD input').checked, k = kind, u = o.user();
    if (text.toLowerCase().replace(/[^a-zäöüß]/g, '') === 'batman') { draft = ''; close(); try { wexEgg.batman(); } catch (e) {} return; }
    if (text.length < 3) return say('Bitte etwas schreiben.');
    b.disabled = true;
    try {
      const s = shot; if (k === 'bug' && shotOn && s.p && s.st === 'run') { b.textContent = 'Screenshot …'; await s.p; b.textContent = 'Senden'; if (!ov) return; }
      const m = { uid: u.uid, name: o.name(), email: String(u.email || '').toLowerCase(), kind: k, text, info: (o.app + ' v' + o.ver + (o.about && !x && about ? ' · zu ' + ((o.about().find(y => y[0] === about) || [])[1] || about) : '') + (dev ? ' · ' + navigator.userAgent + ' · ' + screen.width + '×' + screen.height : '')).slice(0, 600), t: Date.now(), read: false, status: 'open' };
      const F = o.F, ref = F.doc(F.collection(o.db, 'msgs')), img = k === 'bug' && shotOn && s.st === 'ok' ? s.d : '';
      const put = full => { const w = F.writeBatch(o.db); w.set(ref, Object.assign({}, m, full && x ? { err: x.det } : {}, full && img ? { shot: true } : {})); if (full && img) w.set(F.doc(o.db, 'msgShots', ref.id), { uid: u.uid, img, t: m.t }); return w.commit(); };
      const p = put(true).catch(e => { if (e && e.code === 'permission-denied' && (x || img)) { console.warn('Kontakt ohne Anhang', e); return put(false); } throw e; });   // Anhang abgelehnt: wenigstens die Meldung senden
      if (navigator.onLine === false) p.catch(e => console.warn('Kontakt', e)); else await p;
      draft = ''; try { planeFly(b); } catch (e) {} close();
      say(navigator.onLine === false ? 'Wird gesendet, sobald du wieder online bist.' : k === 'bug' ? 'Danke für die Meldung!' : k === 'idea' ? 'Danke für dein Feedback!' : 'Nachricht gesendet.');
    } catch (e) { console.warn('Kontakt', e); b.disabled = false; say(e && e.code === 'permission-denied' ? 'Nicht gesendet: Dafür fehlt die Berechtigung.' : 'Nicht gesendet. Bitte noch einmal versuchen.'); }
  }
  if (!o.silent) paint();
  wexErr.ui = { ok: () => !!me() && !ov, open: x => open('new', 'bug', x) };
  return { sync, open: (v, k, x) => { if (typeof v === 'string' && v.startsWith('fb:')) { about = v.slice(3); v = 'new'; } else if (!ov) about = ''; open(v, k, x); }, report: t => { draft = String(t || ''); open('new', 'bug'); } };
};

/* ---------- Push-Kennung ohne Messaging-SDK ----------
   Das SDK merkt sich je Adresse und appId nur EINE Kennung. Alle Wex-Apps liegen auf derselben Adresse, mehrere teilen sich die appId:
   getToken() der einen App löscht dann die Kennung der anderen. Deshalb hier direkt: Push-Abo des eigenen Service Workers,
   eigene Installation, Registrierung bei Google. last = { tok, ep, t } der letzten Anmeldung (nur übergeben, wenn der Server sie noch kennt);
   sie wird 7 Tage weiterverwendet, solange das Abo gleich bleibt. Ergebnis: { tok, ep, t, fresh }. */
window.wexPushTok = async (reg, cfg, vapid, last) => {
  const s = vapid.replace(/-/g, '+').replace(/_/g, '/'), key = Uint8Array.from(atob(s + '='.repeat((4 - s.length % 4) % 4)), c => c.charCodeAt(0));
  const sub = await reg.pushManager.getSubscription() || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  if (last && last.tok && last.ep === sub.endpoint && Date.now() - last.t < 7 * 864e5) return { tok: last.tok, ep: last.ep, t: last.t, fresh: true };
  const j = sub.toJSON(), hd = { 'Content-Type': 'application/json', Accept: 'application/json', 'x-goog-api-key': cfg.apiKey }, P = cfg.projectId;
  const fb = crypto.getRandomValues(new Uint8Array(17)); fb[0] = 0x70 | (fb[0] & 0x0f);
  const fid = btoa(String.fromCharCode.apply(null, fb)).replace(/\+/g, '-').replace(/\//g, '_').slice(0, 22);
  const ir = await fetch('https://firebaseinstallations.googleapis.com/v1/projects/' + P + '/installations', { method: 'POST', headers: hd, body: JSON.stringify({ fid, authVersion: 'FIS_v2', appId: cfg.appId, sdkVersion: 'w:0.6.18' }) });
  if (!ir.ok) throw new Error('Installation ' + ir.status);
  const at = (await ir.json()).authToken.token;
  const fr = await fetch('https://fcmregistrations.googleapis.com/v1/projects/' + P + '/registrations', { method: 'POST', headers: Object.assign({ 'x-goog-firebase-installations-auth': 'FIS ' + at }, hd), body: JSON.stringify({ web: { endpoint: sub.endpoint, auth: j.keys.auth, p256dh: j.keys.p256dh, applicationPubKey: vapid } }) });
  if (!fr.ok) throw new Error('Registrierung ' + fr.status);
  const tok = (await fr.json()).token; if (!tok) throw new Error('keine Kennung erhalten');
  return { tok, ep: sub.endpoint, t: Date.now(), fresh: false };
};

/* ---------- Eine Kontoverwaltung in WexApps ----------
   Ist die App in WexApps eingebettet, gibt es Profilbild, Mitgliedsnummer, Passwort, Benachrichtigungen (bei Weiterleitung), Darstellung,
   Konto löschen und Abmelden nur dort auf der Startseite. Die App zeigt statt „Konto“ den Reiter „Mehr“ mit dem, was nur sie betrifft.
   wexOneAcct() = gilt das gerade? (nicht im Übungsmodus, nicht bei älterem WexApps) · wexAcctGo(bereich) öffnet das Konto in WexApps
   wexAcctCard() = Knopf „Mein Konto“ als HTML · wexHubRoute(users-Dokument) = wird weitergeleitet, Push läuft über WexApps
   Familie: einladen, Kinder, Limit … liegt nur in WexApps (Startseite). Eingebettete Apps zeigen keine eigene Verwaltung und springen mit wexAcctGo('fam') dorthin.
   WexApps meldet ein neues Profilbild mit dem Ereignis „wexav“ ({ uid, v: { img, t } | null }) auf window.
   Vor dem Abmelden ruft WexApps in jeder offenen App window.wexOutWarn() (Text oder '') und window.wexOut() (Push dieses Geräts abmelden). */
(function () {
  window.wexOneAcct = () => { try { return !!(window.WEX_EMBED && !window.__DEMO && typeof window.parent.wexAcctOpen === 'function'); } catch (e) { return false; } };
  window.wexAcctGo = sub => { if (!window.wexOneAcct()) return false; window.parent.wexAcctOpen(sub || ''); return true; };
  window.wexAcctCard = () => { const k = ({ 'wexhainis-strichliste': 'sl', 'wexhainis-stundentracker': 'st', 'wexhainis-umzug': 'um', 'wexhainis-chat': 'ch', 'wexhainis-shop': 'sh' })[location.pathname.split('/')[1]] || '';
    return '<button type="button" class="wexacct" data-wexacct><span><b>Mein Konto</b><small>Profilbild, Passwort, Benachrichtigungen, Darstellung und Abmelden: gilt für alle Apps, auf der Startseite von WexApps.</small></span></button>' +
      '<div class="wexacct2"><button type="button" data-wexacct="ds">Datenschutz</button>' + (k === 'st' ? '' : '<button type="button" data-wexacct="fb:' + k + '">Kontakt &amp; Feedback</button>') + '</div>'; };
  window.wexHubRoute = u => !!(u && u.apps === true && u.appsGo === true);
  document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-wexacct]'); if (b) window.wexAcctGo(b.dataset.wexacct); });
})();
/* ---------- Übungen ----------
   Jede App mit Übungen setzt window.WEX_DEMO = { k: Kürzel, tracks: [[id, Titel, Beschreibung], …] } und liefert demo/guide.js (Schritte, Beispieldaten).
   wexDemo.html() = Kasten für das Hilfe-Fenster, .start(id), .exit(). Technik: core/demo/. Der Merker „wexdemo_<k>“ gilt nur in diesem Tab. */
(function () {
  const cfg = () => window.WEX_DEMO || (window.__DEMOK ? { k: window.__DEMOK, tracks: [] } : null);
  const clear = k => { try { Object.keys(sessionStorage).filter(x => x === 'wexdemo_' + k || x.startsWith('demo_' + k + ':')).forEach(x => sessionStorage.removeItem(x)); } catch (e) {} };
  const reload = () => { if (location.hash || location.search) location.replace(location.pathname); else location.reload(); };
  const D = window.wexDemo = {
    html: () => { const c = cfg(); if (!c || !c.tracks.length) return ''; const s = 'display:block;width:100%;text-align:left;margin:6px 0 0;padding:10px 12px;border:1.5px solid var(--line,#ccc);border-radius:12px;background:var(--wy,#f5c000);color:#141414;font:inherit;cursor:pointer';
      return '<div class="wexdemo" style="margin:0 0 14px"><b>🎓 Übungen</b><br><small>Mit Beispieldaten in der echten App ausprobieren. Es geht nichts an den Verein.</small>' +
        (window.__DEMO ? '<button type="button" data-wexdemo="" style="' + s + '"><b>Übung beenden</b></button>' : c.tracks.map(t => '<button type="button" data-wexdemo="' + t[0] + '" style="' + s + '"><b>' + t[1] + '</b><br><small>' + t[2] + '</small></button>').join('')) + '</div>'; },
    start: t => { const c = cfg(); if (!c) return; clear(c.k); try { sessionStorage.setItem('wexdemo_' + c.k, t); } catch (e) { if (window.toast) toast('Die Übung geht in diesem Browser nicht.'); return; } reload(); },
    exit: () => { const c = cfg(); if (c) clear(c.k); reload(); }
  };
  document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-wexdemo]'); if (b) { if (b.dataset.wexdemo) D.start(b.dataset.wexdemo); else D.exit(); } });
  if (window.__DEMO && window.__DEMOK && !window.__demoBox) D.exit();   // Schutzhülle nicht geladen: Übung nicht starten
})();
/* ---------- „Nur Vorname“ ----------
   Der Super-Admin stellt je Mitglied ein (Admin-App → Mitglied), dass andere Mitglieder nur den Vornamen sehen. Der Server schreibt
   pubnames/main = { m: { uid: angezeigter Name } } (functions/names.js). Jede App startet wexNmStart, sobald die Person freigeschaltet
   angemeldet ist, und zeigt Namen anderer mit wexNm(uid, Name). Verwaltungsbereiche zeigen den vollen Namen (dort wexNm nicht benutzen).
   Nur für die Anzeige: gespeichert wird immer der volle Name (die Regeln prüfen ihn). Den eigenen Namen sieht man immer ganz. */
(function () {
  const K = 'wex_pubnm', K2 = 'wex_pubnk'; let map = {}, nk = null, me = '', un = null, cb = null;   // nk = null: Spitznamen sind aus
  try { map = JSON.parse(localStorage.getItem(K)) || {}; nk = JSON.parse(localStorage.getItem(K2)) || null; } catch (e) {}
  const has = (o, k) => !!o && Object.prototype.hasOwnProperty.call(o, k), esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const mine = () => document.querySelectorAll('[data-wexnkv]').forEach(e => { e.textContent = window.wexNk(me) || 'noch keiner'; });
  /* Spitznamen: jedes Mitglied vergibt seinen selbst (users/{uid}.nick), der Super-Admin schaltet die Funktion in WexSuperAdmin → Einstellungen
     ein (config/names.nick). Der Server schreibt sie nach pubnames/main.k. Der echte Name bzw. die Kurzform steht immer dabei:
     wexNkH(uid, Name) = HTML, Spitzname groß und Name klein darunter · wexNkT(uid, Name) = „Spitzname (Name)“ für eine Zeile.
     Name = das, was die Person sonst sehen würde (also nach wexNm). Push-Texte, Verwaltung und Kasse nehmen nur den echten Namen. */
  window.wexNkOn = () => !!nk;
  window.wexNk = uid => (uid && has(nk, uid) && nk[uid]) || '';
  window.wexNkH = (uid, name) => { const k = window.wexNk(uid); return k ? '<span class="wexnk"><span>' + esc(k) + '</span><small>' + esc(name) + '</small></span>' : esc(name); };
  window.wexNkT = (uid, name) => { const k = window.wexNk(uid); return k ? k + ' (' + name + ')' : name; };
  window.wexNkRow = () => nk ? '<button type="button" class="wexacct" data-wexnick><span><b>Spitzname</b><small data-wexnkv>' + (esc(window.wexNk(me)) || 'noch keiner') + '</small></span></button>' : '';
  window.wexNkLocal = v => { if (!nk) return; nk = Object.assign({}, nk); if (v) nk[me] = v; else delete nk[me]; mine(); if (cb) cb(); };   // gleich nach dem Speichern zeigen
  window.wexNm = (uid, name) => (name && uid && uid !== me && Object.prototype.hasOwnProperty.call(map, uid) && map[uid]) || name;
  window.wexNmUids = () => Object.keys(map);
  window.wexNmOf = uid => (Object.prototype.hasOwnProperty.call(map, uid) && map[uid]) || '';   // so sehen andere die Person (auch einen selbst)
  window.wexNmStop = () => { if (un) { try { un(); } catch (e) {} } un = null; if (window.wexPeopleInit) wexPeopleInit(null); };
  window.wexNmStart = ({ F, db, uid, on }) => {
    window.wexNmStop(); me = uid; cb = on; if (window.wexPeopleInit) wexPeopleInit({ F, db, uid });
    un = F.onSnapshot(F.doc(db, 'pubnames', 'main'), s => {
      const d = (s.exists() && s.data()) || {}, m = d.m || {}, k = d.k || null; if (JSON.stringify([m, k]) === JSON.stringify([map, nk])) return;
      map = m; nk = k; try { localStorage.setItem(K, JSON.stringify(m)); if (k) localStorage.setItem(K2, JSON.stringify(k)); else localStorage.removeItem(K2); } catch (e) {} mine(); if (on) on();
    }, e => console.warn('pubnames', e));
  };
})();
/* ---------- Mitgliederliste (alle Wex-Apps) ----------
   Knopf oben vor „?“ in jeder App (erscheint mit wexNmStart, also erst nach der Freischaltung) und data-wexpeople auf beliebigen Knöpfen.
   Daten: pubnames/people = { p: { uid: { n: Name (bei „Nur Vorname“ nur die Kurzform), g: Gruppe, c: 1 = hat den Chat } } }, schreibt nur der
   Server (functions/names.js). Dort fehlen Gesperrte, Entfernte, Wartende und alle mit users/{uid}.nl (nicht in der Liste zeigen).
   nl setzt nur der Super-Admin (WexSuperAdmin); Mitglieder können sich nicht selbst ausblenden.
   Bilder kommen aus avatars/{uid} und werden erst geladen, wenn die Zeile zu sehen ist.
   Namen in den Apps: data-wexp="uid" data-wexpn="Name" macht einen Namen antippbar (öffnet die Person). Keine E-Mail, Nummer, Stunden, Beträge. */
(function () {
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const ini = n => { const p = String(n || '?').trim().split(/\s+/); return ((p[0] || '?')[0] + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase(); };
  const norm = t => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const say = t => { try { if (window.toast) window.toast(t); } catch (e) {} };
  const SVG = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2M9 11a4 4 0 100-8 4 4 0 000 8zM23 21v-2a4 4 0 00-3-3.9M16 3.1a4 4 0 010 7.8"/></svg>';
  let C = null, P = null, G = {}, me = null, at = 0, ov = null, back = null, io = null, q = '', grp = '', busy = null, pick = null;   // pick: Auswahl-Modus (wexPeoplePick)
  const AV = {};
  const av = u => AV[u] || (AV[u] = window.__DEMO ? Promise.resolve('') : C.F.getDoc(C.F.doc(C.db, 'avatars', u)).then(s => (s.exists() && s.data().img) || '').catch(() => { delete AV[u]; return ''; }));
  const pic = (u, n, s) => '<span class="wexpA" style="--s:' + s + 'px" data-av="' + esc(u) + '">' + esc(ini(n)) + '</span>';
  const DEMO = { u_max: { n: 'Max Beispiel', g: 'g1', c: 1 }, u_tom: { n: 'Tom Muster', g: 'g1', c: 1 }, u_sophie: { n: 'Sophie Probe', g: 'g2', c: 1 }, u_karl: { n: 'Karl', g: 'g2' }, DEMO_ME: { n: 'Lena Müller', g: 'g1', c: 1 } };
  function btn(on) {
    let b = document.getElementById('wexpBtn'); const h = document.getElementById('helpBtn');
    if (!on) { if (b) b.hidden = true; return; }
    if (!b && h) { b = document.createElement('button'); b.type = 'button'; b.id = 'wexpBtn'; b.className = h.className; b.title = 'Mitglieder'; b.setAttribute('aria-label', 'Mitglieder suchen'); b.dataset.wexpeople = ''; b.innerHTML = SVG; h.before(b); }
    if (b) b.hidden = false;
  }
  window.wexPeopleInit = c => { if (C && c && C.uid === c.uid) { C = c; return btn(true); } close(); C = c; P = null; me = null; at = 0; q = grp = ''; Object.keys(AV).forEach(k => delete AV[k]); btn(!!c); };
  function load() {
    if (window.__DEMO) { P = DEMO; G = { g1: 'Aktive', g2: 'Passive' }; me = me || { chat: true }; C.uid = 'DEMO_ME'; return Promise.resolve(); }
    if (P && Date.now() - at < 120000) return Promise.resolve();
    const one = (c, i) => C.F.getDoc(C.F.doc(C.db, c, i)).then(s => s.exists() ? s.data() : null);
    return busy = busy || Promise.all([one('pubnames', 'people'), one('config', 'groups').catch(() => null), one('users', C.uid).catch(() => null)]).then(([p, g, u]) => {
      P = (p && p.p) || null; G = {}; ((g && g.list) || []).forEach(x => { G[x.id] = x.name; }); me = u || {}; at = P ? Date.now() : 0;
    }).finally(() => { busy = null; });
  }
  const list = () => Object.entries(P || {}).map(([u, x]) => ({ u, n: x.n || '?', g: G[x.g] ? x.g : '', c: x.c === 1 })).sort((a, b) => wexNkT(a.u, a.n).localeCompare(wexNkT(b.u, b.n), 'de'));
  function close() { if (!ov) return; const x = ov, pk = pick; ov = null; pick = null; if (pk) { q = grp = ''; pk.done(null); } if (io) io.disconnect(); io = null; x.remove(); document.removeEventListener('keydown', key, true); document.documentElement.classList.remove('wexfbO'); if (back && back.isConnected) try { back.focus({ preventScroll: true }); } catch (e) {} }
  function key(e) { if (e.key === 'Escape' && ov) { e.stopPropagation(); close(); } }
  function shell(title, zur) {
    if (!ov) {
      back = document.activeElement; ov = document.createElement('div'); ov.className = 'wexfbM wexpM'; ov.innerHTML = '<div class="wexfbC wexpC" role="dialog" aria-modal="true"></div>';
      ov.addEventListener('click', click); document.addEventListener('keydown', key, true); document.body.append(ov); document.documentElement.classList.add('wexfbO');
    }
    if (io) io.disconnect(); io = null;
    const c = ov.firstChild; c.setAttribute('aria-label', title); c.scrollTop = 0;
    c.innerHTML = '<div class="wexfbH">' + (zur ? '<button type="button" data-wp="back" aria-label="Zurück zur Liste">‹</button>' : '') + '<h3>' + esc(title) + '</h3><button type="button" data-wp="x" aria-label="Schließen">✕</button></div><div class="wexpB"></div>';
    return c.lastChild;
  }
  function pics(root) {
    const put = e => av(e.dataset.av).then(i => { if (i && e.isConnected) e.innerHTML = '<img src="' + esc(i) + '" alt="">'; });
    const L = root.querySelectorAll('[data-av]'); if (io) io.disconnect(); if (!window.IntersectionObserver) return L.forEach(put);
    io = new IntersectionObserver(es => es.forEach(x => { if (x.isIntersecting && io) { io.unobserve(x.target); put(x.target); } }), { rootMargin: '120px' }); L.forEach(e => io.observe(e));
  }
  function rows() {
    const b = ov && ov.querySelector('.wexpL'); if (!b) return;
    const n = norm(q).trim().split(/\s+/).filter(Boolean), L = list().filter(x => !(pick && pick.skip.includes(x.u))).filter(x => (!grp || x.g === grp) && n.every(w => norm(wexNk(x.u) + ' ' + x.n + ' ' + (G[x.g] || '')).split(/[\s-]+/).some(p => p.startsWith(w))));
    b.innerHTML = L.length ? L.map(x => '<button type="button" class="wexpR" data-wp="p" data-u="' + esc(x.u) + '">' + pic(x.u, x.n, 42) + '<span><b>' + wexNkH(x.u, x.n + (x.u === C.uid ? ' (du)' : '')) + '</b>' + (x.g ? '<small>' + esc(G[x.g]) + '</small>' : '') + '</span></button>').join('') : '<p class="wexfbT">Niemand gefunden.</p>';
    ov.querySelector('.wexpN').textContent = L.length + (L.length === 1 ? ' Mitglied' : ' Mitglieder'); pics(b);
  }
  function view() {
    const b = shell(pick ? pick.title : 'Mitglieder');
    if (!P) { b.innerHTML = '<p class="wexfbT">' + (navigator.onLine === false ? 'Du bist offline. Die Liste braucht Internet.' : 'Die Liste ist gerade nicht verfügbar. Bitte versuche es in ein paar Minuten noch einmal.') + '</p>'; return; }
    const gs = [...new Set(list().map(x => x.g).filter(Boolean))].sort((a, c) => G[a].localeCompare(G[c], 'de')); if (grp && !gs.includes(grp)) grp = '';
    b.innerHTML = '<div class="wexpF"><input type="search" placeholder="Name suchen" aria-label="Name suchen" autocomplete="off" enterkeyhint="search" value="' + esc(q) + '">' + (gs.length > 1 ? '<select aria-label="Gruppe"><option value="">Alle Gruppen</option>' + gs.map(g => '<option value="' + esc(g) + '"' + (g === grp ? ' selected' : '') + '>' + esc(G[g]) + '</option>').join('') + '</select>' : '') + '</div><small class="wexpN" aria-live="polite"></small><div class="wexpL"></div>' +
      (pick ? (pick.note ? '<p class="wexfbT">' + esc(pick.note) + '</p>' : '') : wexNkOn() ? '<button type="button" class="wexpK" data-wp="nick"><b>Dein Spitzname</b><span data-wexnkv>' + (esc(wexNk(C.uid)) || 'noch keiner') + '</span></button>' : '');
    const i = b.querySelector('input[type=search]'), s = b.querySelector('select');
    i.oninput = () => { q = i.value; rows(); }; if (s) s.onchange = () => { grp = s.value; rows(); };
    rows();
  }
  function person(u, name, zur) {
    const x = (P || {})[u], n = name || (x && x.n) || '?', k = wexNk(u), b = shell(k || n, zur), g = x && G[x.g], mine = u === C.uid;
    b.innerHTML = '<div class="wexpP">' + (x || mine ? pic(u, n, 200) : '<span class="wexpA" style="--s:200px">' + esc(ini(n)) + '</span>') + (k ? '<p><b>' + esc(n) + '</b></p>' : '') + (g ? '<p>' + esc(g) + '</p>' : '') + (!x && !mine ? '<p class="wexfbT">Steht nicht in der Mitgliederliste.</p>' : '') + '</div>' +
      (x && x.c === 1 && !mine && ((P[C.uid] || {}).c === 1 || (me && me.chat === true)) ? '<div class="wexfbF"><button type="button" class="pri" data-wp="dm" data-u="' + esc(u) + '">Nachricht schreiben</button></div>' : '');
    pics(b); const c = ov.querySelector('[data-wp=back],[data-wp=x]'); try { c.focus({ preventScroll: true }); } catch (e) {}
  }
  // Eigener Spitzname (nur wenn der Super-Admin die Funktion eingeschaltet hat)
  function nick(zur) {
    const b = shell('Dein Spitzname', zur), old = wexNk(C.uid), nm = (me && me.name) || '', kn = (window.wexNmOf && wexNmOf(C.uid)) || nm;
    b.innerHTML = '<form><p class="wexfbT">Alle Mitglieder sehen ihn groß, dein ' + (kn && kn !== nm ? 'Vorname' : 'Name') + ' steht klein darunter.</p><label class="wexfbL"><span>Spitzname (2 bis 20 Zeichen)</span><input type="text" maxlength="20" autocomplete="off" enterkeyhint="done" value="' + esc(old) + '"></label><div class="wexpV" aria-hidden="true"></div>' +
      '<div class="wexfbF">' + (old ? '<button type="button" data-k="del">Entfernen</button>' : '') + '<button type="submit" class="pri">Speichern</button></div></form>';
    const f = b.firstChild, i = f.querySelector('input'), v = f.querySelector('.wexpV'), val = () => i.value.replace(/[\u0000-\u001f\u200b-\u200f\u202a-\u202e\u2060-\u2069<>]/g, '').replace(/\s+/g, ' ').trim();
    const show = () => { v.innerHTML = '<b>' + (esc(val()) || '…') + '</b><small>' + esc(kn) + '</small>'; }; show(); i.oninput = show;
    const save = x => {
      if (window.__DEMO) return say('In der Übung wird nichts geändert.');
      const B = f.querySelectorAll('button'); B.forEach(y => { y.disabled = true; });
      C.F.updateDoc(C.F.doc(C.db, 'users', C.uid), { nick: x || C.F.deleteField() }).then(() => { wexNkLocal(x); say(x ? 'Spitzname gespeichert.' : 'Spitzname entfernt.'); if (ov) { if (zur) view(); else close(); } }, e => { B.forEach(y => { y.disabled = false; }); say('Nicht gespeichert: ' + (e.code || e.message)); });
    };
    f.onsubmit = e => { e.preventDefault(); const x = val(); if ([...x].length < 2) return say('Bitte mindestens 2 Zeichen.'); save(x); }; const d = f.querySelector('[data-k=del]'); if (d) d.onclick = () => save('');
    if (!zur) try { i.focus({ preventScroll: true }); } catch (e) {}
  }
  window.wexNick = () => { if (!C || !wexNkOn()) return; shell('Dein Spitzname').innerHTML = '<p class="wexfbT">Lädt …</p>'; load().catch(e => console.warn('Mitgliederliste', e)).then(() => { if (ov) nick(false); }); };
  function chat(u) {
    close();
    if (window.__DEMO) return say('In der Übung geht das nur im Chat selbst.');
    if (/^\/wexhainis-chat\//.test(location.pathname)) return void dispatchEvent(new CustomEvent('wexdm', { detail: u }));
    let f = window.wexChatTo; try { if (!f && window.WEX_EMBED) f = window.parent.wexChatTo; } catch (e) {}
    if (f) f(u); else location.href = '/wexhainis-chat/?go=' + encodeURIComponent('@dm:' + u);
  }
  function click(e) {
    if (e.target === ov) return close();
    const b = e.target.closest('[data-wp]'); if (!b) return; const k = b.dataset.wp;
    if (k === 'x') close(); else if (k === 'back') view(); else if (k === 'nick') nick(true); else if (k === 'p' && pick) { const pk = pick, u = b.dataset.u; pick = null; q = grp = ''; close(); pk.done({ uid: u, n: ((P || {})[u] || {}).n || '' }); } else if (k === 'p') person(b.dataset.u, '', true); else if (k === 'dm') chat(b.dataset.u);
  }
  const fail = e => { console.warn('Mitgliederliste', e); if (ov) view(); };
  window.wexPeople = () => { if (!C) return; if (!P) shell('Mitglieder').innerHTML = '<p class="wexfbT">Lädt …</p>'; const had = !!P; if (had) view(); const t = at; load().then(() => { if (ov && (!had || at !== t) && !ov.querySelector('.wexpP')) view(); }, fail); };
  // Eine Person aus der Mitgliederliste auswählen: await wexPeoplePick({ title, note, skip: [uid …] }) → { uid, n } oder null (abgebrochen)
  window.wexPeoplePick = o => new Promise(done => { if (!C) return done(null); close(); q = grp = ''; pick = { title: o.title || 'Person auswählen', note: o.note || '', skip: (o.skip || []).concat(C.uid), done }; shell(pick.title).innerHTML = '<p class="wexfbT">Lädt …</p>'; load().then(() => { if (ov && pick) view(); }, fail); });
  window.wexPerson = (u, name) => { if (!C || !u) return; shell(name || '…').innerHTML = '<p class="wexfbT">Lädt …</p>'; load().catch(e => console.warn('Mitgliederliste', e)).then(() => { if (ov) person(u, name, false); }); };
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-wexpeople],[data-wexp],[data-wexnick]'); if (!b || !C) return;
    if (b.dataset.wexnick !== undefined) return window.wexNick();
    if (b.dataset.wexp) { e.preventDefault(); window.wexPerson(b.dataset.wexp, b.dataset.wexpn || b.textContent.trim()); } else window.wexPeople();
  });
})();
/* ---------- Weiterleitung zu WexApps ----------
   Der Super-Admin legt je Mitglied fest (Admin-App → Zugriffe): users/{uid}.apps = Zugang zu WexApps, .appsGo = wird aus den
   anderen Apps dorthin weitergeleitet. Jede App ruft wexHubGo(users-Dokument) auf, sobald sie es kennt; WexApps ruft
   wexHubFlag(…) auf. Der Merker wex_hubgo spart beim nächsten Start das Warten auf das Profil (WexApps hält ihn aktuell).
   Nicht weitergeleitet wird: eingebettet in WexApps, offline, Admin-App, bei besonderen Links (QR-Codes, Gast, ?direkt=1). */
(function () {
  const K = 'wex_hubgo', APP = { 'wexhainis-strichliste': 'sl', 'wexhainis-stundentracker': 'st', 'wexhainis-umzug': 'um', 'wexhainis-chat': 'ch', 'wexhainis-shop': 'sh' };
  const k = APP[location.pathname.split('/')[1]], q = new URLSearchParams(location.search);
  const free = !!k && !window.WEX_EMBED && window.top === window && !location.hash && [...q.keys()].every(x => ['go', 'e', 'scan'].includes(x));
  const on = u => !!(u && u.apps === true && u.appsGo === true && !u.blocked && !u.deleted && !u.pending);
  let t0 = 0, gone = false;
  function go() {
    if (gone || !free || navigator.onLine === false) return false;
    // Aus einer installierten App: WexApps liegt dann außerhalb und kann sich dort nicht selbst installieren (Hinweis in WexApps)
    try { if (matchMedia('(display-mode: standalone)').matches || navigator.standalone === true) sessionStorage.setItem('wex_frompwa', '1'); } catch (e) {}
    // WexApps zeigt damit die Umleitungs-Seite (Wespe, Anleitung zum Installieren): woher, mit welchem Ziel
    try { sessionStorage.setItem('wex_via', JSON.stringify({ k, q: q.has('go') || q.has('e') || q.has('scan'), t: Date.now() })); } catch (e) {}
    gone = true; location.replace('/wexhainis-apps/#' + k + (q.toString() ? '?' + q.toString() : '')); return true;
  }
  window.wexHubFlag = u => { try { if (on(u)) localStorage.setItem(K, '1'); else localStorage.removeItem(K); } catch (e) {} };
  // Nur beim Öffnen weiterleiten (erste Sekunden), nicht mitten in der Benutzung, wenn die Einstellung gerade geändert wird
  window.wexHubGo = u => { if (!u || !k) return false; if (!t0) t0 = Date.now(); window.wexHubFlag(u); return on(u) && Date.now() - t0 < 8000 ? go() : false; };
  // Kommen die Push-Nachrichten auf diesem Gerät über WexApps? (weitergeleitet und dort angemeldet; Merker wexapps_push schreibt WexApps)
  window.wexHubPush = uid => { try { const r = JSON.parse(localStorage.getItem('wexapps_push') || 'null'); return !!(uid && r && r.u === uid && localStorage.getItem(K) === '1' && Notification.permission === 'granted'); } catch (e) { return false; } };
  let f = false; try { f = localStorage.getItem(K) === '1'; } catch (e) {}
  if (f) go();
})();
/* ---------- Datenschutz für alle Wex-Apps ----------
   Ein Text für alle Apps: allgemeiner Teil + je App ein Abschnitt. Gezeigt werden nur die Apps, für die die Person freigeschaltet ist.
   Verwaltet wird alles in WexSuperAdmin → „Datenschutz“ (config/privacy, vor der Anmeldung lesbar):
     { org, keep, extra, tx: { sl, st, um, ch, sh }, ver, av: { sl, … }, t }   ver = neue Fassung für alle, av.{app} = neue Fassung nur dieser App (ms)
   Bestätigung: users/{uid}.dsapps.{app} (ms), dazu dsgvo = letzte Bestätigung. Bei der Registrierung gilt dsgvo für die Getränke-App;
   jede weitere App wird nach der Freigabe einmal bestätigt. dsremind = Erinnerung aus WexSuperAdmin (Fenster kommt sofort wieder).
   Neue App: Abschnitt in wexPriv.APPS ergänzen (on = Freigabe wie in WexApps) und wexPrivacy({ … }) in der App aufrufen.
   Texte müssen zu dem passen, was die Apps wirklich speichern: Bei neuen Daten hier im selben Zug ergänzen.
   wexPrivacy({ app, F, db, user, me, isSuper, busy?, log? }) → { sync, open }. sync() bei jeder Änderung des Profils aufrufen.
   Knöpfe mit data-wexpriv öffnen das Fenster (eingebettet: das Fenster von WexApps). */
window.wexPriv = (() => {
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const DEF = { org: '1. Wexhainer Narrenzunft', keep: 'Buchungen bewahren wir auf, bis die Getränke der jeweiligen Saison abgerechnet und von der Kassenprüfung geprüft sind. Danach werden sie gelöscht. Dein Konto bleibt bestehen, bis du die Löschung beantragst oder nicht mehr Mitglied bist.', extra: '', tx: {}, av: {} };
  const APPS = {
    sl: { n: 'Getränke', on: u => u.slBlock !== true,
      what: ['<b>Buchungen:</b> welches Getränk, wann und an welchem Tag; Korrekturen und Rückfragen dazu.', '<b>Abrechnung:</b> Zahlungen und Anträge mit Kommentar, Buskosten, Zahlungsaufforderungen, Rechnungen und Belege. Dazu interne Kommentare der Kasse zu Zahlungen; sie sehen nur Kassenwart, Vorstand und Super-Admin, Auskunft darüber gibt es auf Anfrage.',
        '<b>Kassenzettel (nur Getränke-Admins und Kasse):</b> Foto, Geschäft, Datum, Betrag, Artikel und Anmerkung zu dem, was du für den Verein auslegst, und ob es erstattet wurde. Der Text wird nur auf deinem Gerät gelesen. Dazu deine Bezahldaten, wenn du sie einträgst: Kontoinhaber, IBAN, BIC, PayPal, Telefon, E-Mail.',
        '<b>Familie (freiwillig):</b> wer deine Getränke mitbezahlt oder für wen du bezahlst, seit wann, ein Limit je Monat und ob du deine einzelnen Getränke freigibst. Der Super-Admin sieht die Familien und kann jemanden zuordnen, dann bekommt ihr beide eine Nachricht. Für Kinder ohne Handy der Name, den du einträgst, und was du für sie buchst.',
        '<b>Jugendschutz:</b> ob du unter 18 bist – nur wenn ein Admin das einträgt, damit für dich kein Alkohol gebucht werden kann.',
        '<b>Bus-Check-in:</b> dass und wann du im Bus eingecheckt hast. Bei „Ich bin im Bus“ wird einmal dein Standort ermittelt und mit dem des Bus-Leiters verglichen (der teilt seinen, solange der Check-in läuft). Standorte sehen nur Admins; sie werden gelöscht, wenn der Check-in beendet wird. Getränke-Admins können dafür auch Kinder ohne Konto und Namen aus Umzugslisten eintragen und Getränke für sie nachtragen.',
        '<b>Spiele und Extras:</b> Spielergebnisse, Easter Eggs und „Ich fahre heute“ (freiwillig, nur für den Tag).'],
      who: ['<b>Getränke-Admins, Vorstand, Kassenwart, Super-Admin:</b> deine Buchungen und die Abrechnung.', '<b>Kassenzettel:</b> du selbst, Kassenwart, Vorstand und Super-Admin. Deine Bezahldaten sehen nur du, der Kassenwart und der Super-Admin.', '<b>Wer in der Familie für dich bezahlt:</b> deine Summen (Anzahl, Kosten, bezahlt, offen, bei einem Limit der laufende Monat) und nach jedem Ausflug den Betrag der ganzen Familie. Einzelne Getränke nur, wenn du sie freigibst.', '<b>Andere Mitglieder:</b> nichts von deinen Buchungen. Je nach Einstellung des Vereins Name, Profilbild und Gruppe bei gemeinsamen Hinweisen, in einer Bestenliste und bei Spielen.'] },
    st: { n: 'Stundentracker', on: u => u.std === true && u.stdBlock !== true,
      what: ['<b>Arbeitsstunden:</b> Datum, Tätigkeit, Stunden, Notiz und ob sie genehmigt wurden (von wem, wann).', '<b>Einsätze:</b> deine Meldungen (Wunsch- und Ausweichschichten, Höchstzahl, Kommentar), Absagen, Einteilung und abgegebene Schichten.',
        '<b>Pflichtstunden:</b> Soll, Erinnerungen und ggf. Rechnungen über fehlende Stunden.', '<b>Lesebestätigungen</b> für Nachrichten an Mitglieder.'],
      who: ['<b>Vorstand, Stunden-Admins, Super-Admin:</b> die Stunden aller Mitglieder und die Meldungen zu Einsätzen.', '<b>Andere Mitglieder:</b> keine Stunden. Je nach Einsatz höchstens Name und Profilbild bei der Schichteinteilung.'] },
    um: { n: 'WexUmzug', on: u => u.umz === true,
      what: ['<b>Anmeldungen:</b> zu welchem Umzug du mitkommst, ob mit dem Bus (und wo du einsteigst) oder selbst, und ob dein Platz in der Tauschbörse steht.', '<b>Warteliste:</b> dass und seit wann du bei einem vollen Bus auf einen Platz wartest, bis du nachrückst oder dich austrägst.', '<b>Absagen:</b> dass du bei einem Umzug nicht kannst.', '<b>Teilnehmerlisten:</b> Umzug-Admins können Anmeldungen aus einer Liste des Vereins übernehmen, auch für Personen ohne App-Konto (nur Name, Umzug und Anreise). Erwachsene Mitglieder finden diese Namen bei „Kind ohne Konto“ über eine Suche und können sie als ihr Kind übernehmen; der Super-Admin bekommt dann eine Nachricht. Was dabei auf ein Konto oder Kind übergeht, merkt sich der Server 30 Tage, damit der Super-Admin es zurücknehmen kann. Screenshots werden nur auf dem Gerät gelesen und nicht gespeichert.', '<b>Familie:</b> Vornamen von Kindern ohne Konto, die du einträgst, und ihre Anmeldungen. Bei „Wer ist dabei?“ steht der Vorname des Kindes mit deinem Namen. Wer für dich mitbezahlt, kann dich auch anmelden.', '<b>Kalender-Abo (freiwillig):</b> ein geheimer Schlüssel für deine persönliche Kalender-Adresse. Wer die Adresse kennt, sieht die Termine und deinen Anmeldestand.'],
      who: ['<b>Für WexUmzug Freigeschaltete:</b> wer angemeldet ist, wie er fährt, wo er in den Bus einsteigt und wer auf der Warteliste steht.', '<b>Absagen:</b> nur Umzug-Admins, der Super-Admin und du selbst.'] },
    sh: { n: 'WexShop', on: u => u.shop === true,
      what: ['<b>Bestellungen:</b> was du bestellst, Größe, Menge, Preis, Abholort, Zahlungsart, deine Anmerkung und der Verlauf (bestellt, bestätigt, abholbereit, abgeholt, storniert).', '<b>Shop-Kasse:</b> deine Zahlungen und Rückzahlungen mit Datum und Kommentar, ob du eine Überweisung gemeldet hast, und Rechnungen mit deinem Namen. Dazu interne Kommentare der Shop-Admins zu Bestellungen; Auskunft darüber gibt es auf Anfrage.', '<b>Vormerkungen:</b> bei welchem ausverkauften Artikel wir dir Bescheid geben sollen. Shop-Admins sehen, wie viele warten. Nach der Nachricht wird die Vormerkung gelöscht.', '<b>Warenkorb:</b> liegt nur auf deinem Gerät, bis du bestellst. Eine Adresse fragt der Shop nicht ab, Bestelltes wird abgeholt.'],
      who: ['<b>Shop-Admins und Super-Admin:</b> alle Bestellungen, Zahlungen und Rechnungen.', '<b>Andere Mitglieder, Getränke-Admins und der Kassenwart der Getränke:</b> nichts davon.'],
      keep: 'Bestellungen, Zahlungen und Rechnungen bleiben gespeichert, solange der Verein sie für seine Kasse und wegen gesetzlicher Aufbewahrungsfristen braucht.' },
    ch: { n: 'We(x) Chat', on: u => u.chat === true,
      what: ['<b>Nachrichten:</b> Texte, Fotos, GIFs, Sticker, kurze Videos, Sprachnachrichten, Umfragen, Veranstaltungen, Standorte (nur wenn du sie sendest), Reaktionen, dazu wer wann geschrieben und gelesen hat.', '<b>Online-Status:</b> ob du gerade online bist, wann du zuletzt im Chat warst und dass du gerade schreibst. Sichtbar im Einzelchat und in den Infos gemeinsamer Gruppen, abschaltbar in den Einstellungen des Chats.', '<b>Snaps und Storys (wenn eingeschaltet):</b> das Foto oder Video, wann ein Snap geöffnet wurde und wer deine Story angesehen hat.', '<b>Flammen (wenn eingeschaltet):</b> an wie vielen Tagen in Folge ihr euch im Einzelchat geschrieben habt.', '<b>Gesichtsfilter (wenn eingeschaltet):</b> Dein Gesicht wird nur auf deinem Gerät erkannt. Gesichtsdaten werden weder gespeichert noch verschickt, nur das fertige Bild, wenn du es sendest.', '<b>Ort, Temperatur und Höhe als Foto-Sticker (nur wenn du sie einfügst):</b> Dein Standort geht auf etwa 100 m gerundet an OpenStreetMap (Ortsname) und Open-Meteo (Wetter). Die App speichert ihn nicht. Blendest du Koordinaten ein, stehen sie auf etwa 10 m genau auf dem Bild und jeder, der es sieht, kann sie lesen.', '<b>Sprachnachricht als Text:</b> Die Umwandlung läuft nur auf deinem Gerät, weder Aufnahme noch Text werden dafür verschickt oder gespeichert.', '<b>Galerie:</b> Deine gespeicherten Snaps und Storys liegen nur auf deinem Gerät, sonst sieht sie niemand.', '<b>Zu- und Absagen:</b> deine Antwort auf eine Veranstaltung sehen alle im Chat.', '<b>Deine Einstellungen:</b> stummgeschaltete, angeheftete und als ungelesen markierte Chats, gemerkte Nachrichten (nur welche, nicht der Inhalt), Sperren, geplante Nachrichten.', '<b>Nur auf deinem Gerät:</b> Entwürfe, eigene Sticker und eigene GIFs, bis du sie sendest.', '<b>Online-Status:</b> wann du zuletzt im Chat warst (abschaltbar).',
        '<b>Link-Vorschau:</b> Enthält eine Nachricht einen Link, ruft unser Server die Seite ab, nicht dein Handy.', '<b>Meldungen:</b> Wird eine Nachricht gemeldet, bekommen die Moderatoren diese eine Nachricht.', '<b>Verschlüsselung:</b> bei der Übertragung und bei Google auf dem Server, aber nicht Ende-zu-Ende.'],
      who: ['<b>Einzel- und Gruppenchats:</b> nur die Mitglieder des Chats. Wer über einen Einladungslink in eine Gruppe kommt, sieht auch die bisherigen Nachrichten. In den Apps kann sie auch der Super-Admin nicht lesen; wer die Datenbank bei Google verwaltet, hätte technisch Zugriff. In Backups stehen sie nicht.', '<b>Snaps:</b> nur die Empfänger, einmal. Direkt danach können sie den Snap einmal wiederholen, das wird dem Absender angezeigt. <b>Storys:</b> wen du beim Posten auswählst; wer sie angesehen hat, siehst nur du. Eine Story für ausgewählte Personen sieht in den Apps auch der Super-Admin nicht.', '<b>Kanäle und Ankündigungen:</b> alle, die für den Kanal freigeschaltet sind.', '<b>Name und Gruppe:</b> alle Chat-Mitglieder.', '<b>Wen du sperrst:</b> sieht nur du und die gesperrte Person.'],
      keep: 'Snaps löscht der Server nach dem Öffnen, ungeöffnet nach 7 Tagen, Storys nach 24 Stunden. Andere Nachrichten bleiben, bis sie gelöscht werden oder die eingestellte Speicherzeit des Chats abläuft. Für private Chats kann der Super-Admin die Speicherzeit zentral festlegen, sonst vereinbart ihr sie selbst.' }
  };
  const cfg = c => { const x = Object.assign({}, DEF, c || {}); x.org = x.org || DEF.org; x.keep = x.keep || DEF.keep; x.tx = x.tx || {}; x.av = x.av || {}; return x; };
  const live = u => !!u && u.pending !== true && u.blocked !== true && u.deleted !== true;
  const apps = (u, sup) => Object.keys(APPS).filter(k => sup || (live(u) && APPS[k].on(u)));
  const need = (c, k) => { c = cfg(c); return Math.max(+c.ver || 0, +c.av[k] || 0, 1); };
  const at = (u, k) => Math.max(+((u && u.dsapps) || {})[k] || 0, k === 'sl' ? +(u && u.dsgvo) || 0 : 0);
  const open = (u, c, sup) => apps(u, sup).filter(k => at(u, k) < need(c, k));
  const li = a => '<ul>' + a.map(x => '<li>' + x + '</li>').join('') + '</ul>', nl = t => esc(t).replace(/\n/g, '<br>');
  // o: { apps: [k], cfg, contact, open: [k] = noch zu bestätigen, show: [k] = aufgeklappt }
  function html(o) {
    const c = cfg(o.cfg), ct = o.contact || {}, op = o.open || [], L = o.apps || [];
    return '<div class="wexpv"><p>Was die Wex-Apps über dich speichern und wer es sieht.' + (L.length ? ' Unten stehen ' + (o.mine ? 'die Apps, für die du freigeschaltet bist.' : 'die einzelnen Apps.') : '') + '</p>' +
      '<h4>Wer ist verantwortlich?</h4><p>' + esc(c.org) + (ct.name ? '. Ansprechpartner: <b>' + esc(ct.name) + '</b>' : '') + (ct.tel ? ', Tel. <a href="tel:' + esc(String(ct.tel).replace(/[^\d+]/g, '')) + '">' + esc(ct.tel) + '</a>' : '') + '.</p>' +
      '<h4>In allen Apps</h4>' + li([
        '<b>Konto:</b> Name, E-Mail-Adresse, Mitgliedsnummer, Gruppe, Zeitpunkt der Registrierung, freigeschaltete Apps und deine Bestätigung dieses Hinweises. Dein Passwort sehen wir nicht, es liegt verschlüsselt bei Google Firebase.',
        '<b>Profilbild</b> (freiwillig): sichtbar für freigeschaltete Mitglieder.',
        '<b>Mitgliederliste:</b> Name, Gruppe, Profilbild und ob du den Chat hast, sehen alle freigeschalteten Mitglieder. Ein Spitzname (freiwillig) steht für sie über deinem Namen. Auf Wunsch zeigt der Verein nur deinen Vornamen.',
        '<b>Nutzung:</b> wann du eine App zuletzt geöffnet hast und mit welcher Version (sehen nur Admins).',
        '<b>Benachrichtigungen</b> (freiwillig): eine Kennung deines Handys. Zugestellt wird über Google und den Hersteller deines Handys oder Browsers. Ein Verlauf der Meldungen aus Getränke-App und Stundentracker bleibt 14 Tage für den Super-Admin sichtbar.',
        '<b>Kontakt &amp; Feedback:</b> deine Nachricht mit Name und E-Mail, bei Fehlern auf Wunsch Geräte-Infos und ein Screenshot. Zur Behebung kann der Super-Admin den Text und die Geräte-Infos einer Fehlermeldung an GitHub (dort öffentlich lesbar) und an den KI-Dienst Claude von Anthropic geben, ohne Name, E-Mail und Screenshot.',
        '<b>Protokoll und Backups:</b> Änderungen (wer, was, wann) zur Nachvollziehbarkeit und regelmäßige Sicherungen. Gelöschtes kann in älteren Backups noch eine Zeit lang enthalten sein. Beides sieht nur der Super-Admin.',
        '<b>Wetter:</b> Wählst du auf der Startseite von WexApps einen Ort, holt dein Gerät das Wetter direkt bei Open-Meteo; dorthin gehen der Ort auf etwa 1 km gerundet und deine IP-Adresse. Nimmst du deinen Standort, fragt es auch OpenStreetMap nach dem Ortsnamen. Der Ort bleibt nur auf deinem Gerät. In WexUmzug holt es genauso das Wetter für die Orte der Umzüge.',
        '<b>Karte:</b> Öffnest du in WexUmzug eine Karte, lädt dein Gerät sie direkt bei OpenFreeMap (Ungarn, Server in Deutschland und Finnland, Auslieferung über Cloudflare); dorthin gehen der Kartenausschnitt und die IP-Adresse, ohne Cookies. Klappt das nicht, kommt die Karte von OpenStreetMap. Wählt ein Umzug-Admin einen Ort, geht seine Suche an OpenStreetMap. Die Fahrtzeit mit dem Bus rechnet das Gerät eines Umzug-Admins einmal je Termin beim Routendienst von OpenStreetMap (FOSSGIS e. V.) aus; dorthin gehen Abfahrtsort, Ziel und die IP-Adresse des Admins. Startest du auf der Karte eine Tour oder ein Video, fragt dein Gerät dort die Straßenkilometer zwischen den gewählten Orten ab; dabei wird deine IP-Adresse übertragen. Tippst du bei einem Termin auf den Ort, öffnet sich die Karten-App deines Geräts (Google Maps oder Apple Karten).',
        '<b>Musik:</b> Deine Musikwünsche (in WexApps oder in der Getränke-App) und deine Stimmen sehen alle Mitglieder, die eine der beiden Apps nutzen, bis du oder die Musik-Verantwortlichen sie löschen. Nur wer als Musik-Verantwortlicher freigegeben ist und sich mit Spotify verbindet, tauscht Daten mit Spotify aus (IP-Adresse, Konto-Zugang, Wiedergabe, Suchbegriffe, beim Stöbern die eigenen Playlists, Lieblingssongs, Alben, gefolgten Künstler, Top-Listen und zuletzt gehörten Lieder; angezeigt nur dieser Person, nicht in unserer Datenbank gespeichert). Playlists (auch deren Name und Bild), Lieblingssongs, gemerkte Alben und gefolgte Künstler ändert die App nur, wenn die Person es antippt oder das Sammeln der Musikwünsche einschaltet. Der Zugang bleibt nur auf dem eigenen Gerät und wird mit „Trennen“ gelöscht. Deine Spotify-E-Mail und ob die Verbindung klappt, sieht nur der Super-Admin. Er trägt Name und E-Mail zum Freischalten bei Spotify ein. Beides wird gelöscht, wenn er dich dort herausnimmt.',
        '<b>Auf deinem Handy:</b> Anmeldung, Einstellungen und Zwischenspeicher, damit die Apps offline funktionieren. Keine Werbe- oder Analyse-Cookies.']) +
      L.map(k => { const a = APPS[k], isO = op.includes(k); return '<details data-pvk="' + k + '"' + (isO || (o.show || []).includes(k) ? ' open' : '') + '><summary>' + a.n + (isO ? '<em>neu</em>' : '') + '</summary><h5>Was wird gespeichert?</h5>' + li(a.what) + '<h5>Wer sieht was?</h5>' + li(a.who) + (a.keep ? '<h5>Wie lange?</h5><p>' + a.keep + '</p>' : '') + (c.tx[k] ? '<p>' + nl(c.tx[k]) + '</p>' : '') + '</details>'; }).join('') +
      '<h4>Wofür?</h4><p>Für die Organisation des Vereins: Abrechnung, Arbeitsstunden, Ausfahrten und den Austausch untereinander. Rechtsgrundlage ist deine Mitgliedschaft im Verein; für freiwillige Angaben deine Einwilligung, die du jederzeit zurücknehmen kannst.</p>' +
      '<h4>Wo liegen die Daten?</h4>' + li(['<b>Google Firebase:</b> Datenbank, Anmeldung, Dateien und Push.', '<b>GitHub Pages</b> stellt die Apps bereit; dabei wird wie bei jeder Webseite deine IP-Adresse verarbeitet.', '<b>Google Fonts</b> liefert die Schriftarten; dabei wird deine IP-Adresse an Google übertragen.', 'Die Anbieter sitzen teils in den USA, daher können Daten dorthin übertragen werden.']) +
      '<h4>Wie lange?</h4><p>' + nl(c.keep) + '</p>' +
      '<h4>Deine Rechte</h4><p>Du kannst Auskunft, Berichtigung und Löschung deiner Daten verlangen und freiwilligen Angaben widersprechen. Wende dich dazu an ' + (ct.name ? esc(ct.name) : 'den Vorstand') + '. Du kannst dich außerdem bei einer Datenschutz-Aufsichtsbehörde beschweren.</p>' +
      (c.extra ? '<p>' + nl(c.extra) + '</p>' : '') + '</div>';
  }
  return { APPS, DEF, cfg, apps, at, need, open, html };
})();
document.addEventListener('click', e => { if (!window.wexPriv.live && e.target.closest && e.target.closest('[data-wexpriv]')) window.wexPriv.want = Date.now(); });
window.wexPrivacy = function (o) {
  const P = window.wexPriv, esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const say = t => { try { if (window.toast) window.toast(t); } catch (e) {} };
  const D = (c, i) => o.F.doc(o.db, c, i);
  let cfg = null, contact = null, loaded = 0, ov = null, back = null, timer = 0, key = '', sure = false, msg = '';
  const uid = () => { const u = o.user(); return (u && !u.isAnonymous && u.uid) || ''; };
  const sup = () => !!(o.isSuper && o.isSuper());
  const mine = () => uid() ? P.apps(o.me(), sup()) : [];
  const todo = () => uid() && !window.__DEMO && o.me() && cfg !== null ? P.open(o.me(), cfg, sup()) : [];
  async function load(force) {
    if (!force && Date.now() - loaded < 10 * 60e3) return true;
    try { const [a, b] = await Promise.all([o.F.getDoc(D('config', 'privacy')), o.F.getDoc(D('config', 'contact'))]); cfg = a.exists() ? a.data() : {}; contact = b.exists() ? b.data() : {}; loaded = Date.now(); return true; }
    catch (e) { console.warn('Datenschutz', e); return false; }
  }
  const lsK = () => 'wexpriv_' + uid(), asked = () => { try { return +localStorage.getItem(lsK()) || 0; } catch (e) { return 0; } }, setAsked = () => { try { localStorage.setItem(lsK(), String(Date.now())); } catch (e) {} };
  // Ist gerade etwas anderes offen oder tippt die Person? Dann später fragen
  const busy = () => { const a = document.activeElement; return !!(ov || document.hidden || (o.busy && o.busy()) || document.getElementById('wexIntro') || document.documentElement.classList.contains('wexfbO') || (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) || [...document.querySelectorAll('.modal,#modal,.wexfbM,#wsheet')].some(m => !m.hidden && m.getClientRects().length)); };
  function sync() {
    const m = o.me(), k = uid() && m ? uid() + JSON.stringify([m.dsapps, m.dsgvo, m.dsremind, m.std, m.stdBlock, m.umz, m.chat, m.slBlock, m.pending, m.blocked, m.deleted, sup()]) : '';
    if (k === key) return; key = k; clearTimeout(timer); if (ov && k) paint(); if (!k || window.__DEMO || window.wexOneAcct() || m.pending || m.blocked || m.deleted) return;
    const at = m.dsremind && m.dsremind > (m.dsgvo || 0) ? +m.dsremind : 0;
    load().then(() => { const k0 = key; (function wait() {
      if (key !== k0 || !todo().length) return; const a = asked();
      if (Date.now() - a < 20 * 3600e3 && !(at > a)) return;
      if (busy()) { timer = setTimeout(wait, 2500); return; }
      setAsked(); open(true);
    })(); if (o.changed) o.changed(); });
  }
  async function open(ask) {
    if (!ov) {
      back = document.activeElement; sure = false; msg = ''; ov = document.createElement('div'); ov.className = 'wexfbM wexpvM'; ov.innerHTML = '<div class="wexfbC" role="dialog" aria-modal="true" aria-label="Datenschutz"></div>';
      ov.addEventListener('click', click); document.addEventListener('keydown', esKey, true); document.body.append(ov); document.documentElement.classList.add('wexfbO');
    }
    ov.dataset.ask = ask === true ? '1' : ''; paint(); const ok = await load(ask !== true); if (!ok && cfg === null) { cfg = null; msg = 'Aktuelle Angaben des Vereins konnten nicht geladen werden.'; } if (ov) paint();
  }
  function close() { if (!ov) return; const x = ov; ov = null; document.removeEventListener('keydown', esKey, true); x.remove(); document.documentElement.classList.remove('wexfbO'); if (back && back.isConnected) try { back.focus({ preventScroll: true }); } catch (e) {} }
  function esKey(e) { if (e.key === 'Escape' && ov) { e.stopPropagation(); close(); } }
  function paint() {
    const C = ov.firstChild, top = C.scrollTop, m = o.me() || {}, u = uid(), T = todo(), L = u && m.pending !== true ? mine() : o.app === 'ap' ? Object.keys(P.APPS) : [o.app], st = [...C.querySelectorAll('details[data-pvk]')];
    const nm = T.map(k => P.APPS[k].n).join(', '), show = st.length ? st.filter(d => d.open).map(d => d.dataset.pvk) : L.length === 1 ? L : L.includes(o.app) ? [o.app] : [];
    const old = m.dsgvo || Object.keys(m.dsapps || {}).length, rem = +m.dsremind > (+m.dsgvo || 0);
    C.innerHTML = '<div class="wexfbH"><h3>Datenschutz</h3><button type="button" data-pv="x" aria-label="Schließen">✕</button></div>' + (msg ? '<p class="wexfbT">' + esc(msg) + '</p>' : '') +
      (T.length ? '<div class="wexpvN">' + (rem ? '<b>Erinnerung' + (contact && contact.name ? ' von ' + esc(contact.name) : '') + ':</b> ' : '') + (T.some(k => P.at(m, k)) ? 'Der Hinweis wurde aktualisiert. Bitte lies ihn und bestätige erneut: ' : old ? 'Bitte lies, was in diesen Apps gespeichert wird, und bestätige es: ' : 'Bitte lies kurz, was gespeichert wird, und bestätige es: ') + '<b>' + esc(nm) + '</b></div>' : '') +
      P.html({ apps: L, mine: !!u, cfg, contact, open: T, show }) +
      (u && !window.__DEMO ? '<div class="wexpv"><h4>Meine Daten</h4><p>Alles, was die Apps zu dir gespeichert haben, als Datei. Fotos, Videos und Sprachnachrichten aus dem Chat sind nicht dabei.</p><button type="button" class="wexpvB" data-pv="dl">Meine Daten herunterladen</button>' +
        '<h4>Konto löschen</h4>' + (m.delreq ? '<p>Du hast am ' + new Date(m.delreq).toLocaleDateString('de-DE') + ' die Löschung beantragt. Der Verein kümmert sich darum.</p>' : '<p>Damit beantragst du die Löschung deines Kontos und deiner Daten in allen Wex-Apps. Offene Beträge müssen vorher abgerechnet sein.</p><button type="button" class="wexpvB dng" data-pv="del">' + (sure ? 'Wirklich beantragen?' : 'Löschung beantragen') + '</button>') +
        (!T.length && old ? '<p><small>Zuletzt bestätigt am ' + new Date(Math.max(+m.dsgvo || 0, ...Object.values(m.dsapps || {}).map(Number))).toLocaleDateString('de-DE') + '.</small></p>' : '') + '</div>' : '') +
      (T.length ? '<div class="wexfbF wexpvF"><button type="button" data-pv="x">Später</button><button type="button" class="pri" data-pv="ok">Gelesen und einverstanden</button></div>' : '');
    C.scrollTop = top;
  }
  async function click(e) {
    if (e.target === ov) return close();
    const b = e.target.closest('[data-pv]'); if (!b) return; const a = b.dataset.pv;
    if (a === 'x') return close();
    if (a === 'ok') {
      const T = todo(), t = Date.now(), up = { dsgvo: t }; if (!T.length) return close(); T.forEach(k => { up['dsapps.' + k] = t; }); b.disabled = true;
      const p = o.F.updateDoc(D('users', uid()), up);
      if (navigator.onLine !== false) { try { await p; } catch (x) { console.warn('Datenschutz', x); b.disabled = false; return say('Nicht gespeichert. Bitte später noch einmal versuchen.'); } } else p.catch(x => console.warn('Datenschutz', x));
      if (o.log) o.log('bestätigt den Datenschutzhinweis (' + T.map(k => P.APPS[k].n).join(', ') + ')'); close(); say('Danke! Bestätigung gespeichert'); return;
    }
    if (a === 'del') {
      if (!sure) { sure = true; b.textContent = 'Wirklich beantragen?'; return; }
      b.disabled = true; try { await o.F.updateDoc(D('users', uid()), { delreq: Date.now() }); if (o.log) o.log('beantragt die Löschung des eigenen Kontos'); say('Löschung beantragt'); } catch (x) { b.disabled = false; say('Fehler: nicht gespeichert. Bitte später noch einmal versuchen.'); } sure = false; return;
    }
    if (a === 'dl') { b.disabled = true; b.textContent = 'Wird zusammengestellt …'; try { await dl(); } catch (x) { console.warn('Auskunft', x); say('Fehler: Die Datei konnte nicht erstellt werden.'); } if (b.isConnected) { b.disabled = false; b.textContent = 'Meine Daten herunterladen'; } }
  }
  // Auskunft: nur, was die Person laut Regeln selbst lesen darf
  async function dl() {
    const F = o.F, id = uid(), L = mine(), out = { exportiert: new Date().toISOString(), hinweis: 'Eigene Daten aus den Wexhainer Apps' }, miss = [];
    const conv = v => v && typeof v === 'object' ? (typeof v.toMillis === 'function' ? new Date(v.toMillis()).toISOString() : Array.isArray(v) ? v.map(conv) : Object.fromEntries(Object.entries(v).map(([k, x]) => [k, conv(x)]))) : v;
    const one = async (g, n, c) => { try { const d = await F.getDoc(D(c, id)); if (d.exists()) (out[g] = out[g] || {})[n] = conv(d.data()); } catch (e) { miss.push(n); console.warn('Auskunft', c, e.code || e); } };
    const many = async (g, n, c, f = 'uid', op = '==') => { try { const s = await F.getDocs(F.query(F.collection(o.db, c), F.where(f, op, id))); if (s.docs.length) (out[g] = out[g] || {})[n] = s.docs.map(d => conv(d.data())); } catch (e) { miss.push(n); console.warn('Auskunft', c, e.code || e); } };
    const J = [one('konto', 'profil', 'users'), many('konto', 'nachrichtenAnDenVerein', 'msgs'), many('konto', 'musikwuensche', 'musicWish'), one('konto', 'spotifyFreischaltung', 'musPriv')];
    if (L.includes('sl') || L.includes('st')) J.push(one('konto', 'profilbild', 'avatars'));
    if (L.includes('sl')) J.push(many('strichliste', 'buchungen', 'scans'), many('strichliste', 'zahlungen', 'pays'), many('strichliste', 'antraegeAufBegleichung', 'payreq'), many('strichliste', 'buskosten', 'buscosts'), one('strichliste', 'zaehler', 'ustats'), one('strichliste', 'familie', 'fam'), many('strichliste', 'familieFuerDieIchZahle', 'fam', 'payer'), one('strichliste', 'kinderOhneHandy', 'famkids'), many('strichliste', 'kassenzettel', 'kzettel'), one('strichliste', 'bezahldaten', 'paydata'));
    if (L.includes('st')) J.push(many('stundentracker', 'stunden', 'stunden'), many('stundentracker', 'einsatzMeldungen', 'einsatzMeld'), many('stundentracker', 'soll', 'stdsoll'), many('stundentracker', 'erinnerungen', 'stdrem'), many('stundentracker', 'nachrichtenAnMich', 'stdbcu', 'uids', 'array-contains').then(() => { ((out.stundentracker || {}).nachrichtenAnMich || []).forEach(x => { delete x.uids; }); }), many('stundentracker', 'rechnungen', 'stdinv'), many('stundentracker', 'nachrichtenAnStundenAdmins', 'stdmsgs'));
    if (L.includes('um')) J.push(many('umzug', 'busplaetze', 'umzSeat'), many('umzug', 'selbstfahrer', 'umzSelf'), many('umzug', 'absagen', 'umzNo'), many('umzug', 'busplaetzeKinder', 'umzSeat', 'par'), many('umzug', 'selbstfahrerKinder', 'umzSelf', 'par'), many('umzug', 'warteliste', 'umzWait', 'u', 'array-contains').then(() => { const w = (out.umzug || {}).warteliste; if (w) out.umzug.warteliste = w.map(x => ({ eid: x.eid, eintraege: (x.l || []).map((y, i) => Object.assign({ nr: i + 1 }, y)).filter(y => y.uid === id || y.par === id || y.by === id) })); }));
    if (L.includes('sh')) J.push(many('shop', 'bestellungen', 'shopOrders'), many('shop', 'zahlungen', 'shopPays'), many('shop', 'rechnungen', 'shopInv'), many('shop', 'vormerkungen', 'shopWant'));
    if (L.includes('ch')) J.push(one('chat', 'einstellungen', 'chatState'), many('chat', 'geplanteNachrichten', 'chatSched', 'by'), many('chat', 'storys', 'chatStory', 'by'), many('chat', 'angeseheneStorys', 'chatStoryViews', 'uid'), (async () => {
      try {
        const G = [F.query(F.collection(o.db, 'chats'), F.where('members', 'array-contains', id))], cs = (await F.getDocs(G[0])).docs.map(d => [d.id, d.data().name || (d.data().type === 'dm' ? 'Einzelchat' : 'Gruppe')]);
        cs.push(['all', 'Alle Mitglieder']); const g = (o.me() || {}).grp; if (g) cs.push(['g_' + g, 'Gruppenkanal']);
        const R = await Promise.all(cs.map(async ([cid, n]) => { try { const s = await F.getDocs(F.query(F.collection(o.db, 'chats', cid, 'msgs'), F.where('by', '==', id))); return s.docs.map(d => { const x = d.data(); return { chat: n, zeit: conv(x.t), art: x.kind, text: x.text || '' }; }); } catch (e) { if (cid !== 'all' && !cid.startsWith('g_')) miss.push('Chat ' + n); return []; } }));
        (out.chat = out.chat || {}).eigeneNachrichten = [].concat(...R);
      } catch (e) { miss.push('Chat'); console.warn('Auskunft Chat', e); }
    })());
    await Promise.all(J); if (miss.length) out.nichtGeladen = miss;
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' })); a.download = 'Wex-Apps_Meine-Daten_' + new Date().toLocaleDateString('sv-SE') + '.json';
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    say(miss.length ? 'Fehler: Nicht alles konnte geladen werden (' + miss.join(', ') + ')' : 'Datei erstellt');
  }
  document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-wexpriv]'); if (!b) return; e.preventDefault(); if (!window.wexAcctGo('ds')) open(); });
  if (Date.now() - (window.wexPriv.want || 0) < 15000) setTimeout(open, 0);   // schon vor dem Laden getippt
  window.wexPriv.want = 0; window.wexPriv.live = true;
  return { sync, open, close, todo };
};
/* WexSuperAdmin an einer Stelle öffnen (z. B. wexAdm('priv')): in WexApps dort, sonst als eigene Seite */
window.wexAdm = to => { try { if (window.WEX_EMBED && typeof window.parent.wexHubOpen === 'function') return window.parent.wexHubOpen('adm', to); } catch (e) {} location.href = '/wexhainis-admin/' + (to ? '?go=' + encodeURIComponent(to) : ''); };
document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-wexadm]'); if (b) window.wexAdm(b.dataset.wexadm); });
/* ---------- Online = grüner Punkt am Profilbild ----------
   Läuft alles normal, zeigt die Kopfzeile kein Schild „online“, sondern nur einen grünen Punkt am eigenen Profilbild (html.wexon, CSS in wex-core.css).
   Das Schild (#net, Admin #hNet) erscheint nur, wenn etwas ist: offline, wartet, wird gesendet, Fehler. In WexApps eingebettet gibt es kein
   Profilbild in der Kopfzeile: dort schrumpft das Schild auf den Punkt (html.wexondot). Nicht angemeldet bleibt es ganz sichtbar. */
(function () {
  try {
    const $ = i => document.getElementById(i), n = $('net') || $('hNet'), w = $('who') && $('who').closest('header,.acct-row') ? $('who') : $('whoami') || $('acctBtn'); if (!n || !w) return;
    const upd = () => { const ok = n.textContent.trim() === 'online' && !/\b(off|err)\b/.test(n.className), on = ok && !w.hidden && !!w.querySelector('.av'), C = document.documentElement.classList; C.toggle('wexon', on); C.toggle('wexondot', ok && !on && !!window.WEX_EMBED); if (on) w.setAttribute('aria-description', 'online'); else w.removeAttribute('aria-description'); };
    new MutationObserver(upd).observe(n, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ['class'] });
    new MutationObserver(upd).observe(w, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
    upd();
  } catch (e) {}
})();
/* ---------- Schwebende Knöpfe (Hand, App-Wechsel) ----------
   Standard: aus. Einschalten im Konto („Schwebende Knöpfe“), gilt für alle Wex-Apps auf diesem Gerät (localStorage wex_fab, html.wexfab, CSS in wex-core.css).
   Schalter in den Apps: <input type="checkbox" class="wsw" data-wexfab> bzw. wexFabSw(); Stand und Speichern macht der Kern. */
(function () {
  const on = () => { try { return localStorage.getItem('wex_fab') === '1'; } catch (e) { return false; } }, R = document.documentElement;
  const upd = () => { R.classList.toggle('wexfab', on()); document.querySelectorAll('[data-wexfab]').forEach(x => { x.checked = on(); }); };
  window.wexFabSw = () => '<input type="checkbox" class="wsw" data-wexfab' + (on() ? ' checked' : '') + '>';
  window.WEX_FAB_T = 'Runde Knöpfe am Rand: Einhandmodus und App-Wechsel. Hand: tippen = Einhandmodus an/aus, halten = Bildschirm absenken. In die Tonne ziehen = bis zum nächsten Öffnen ausblenden. Gilt für alle Wex-Apps auf diesem Gerät.';
  document.addEventListener('change', e => { const x = e.target; if (!x.matches || !x.matches('[data-wexfab]')) return; try { if (x.checked) localStorage.setItem('wex_fab', '1'); else localStorage.removeItem('wex_fab'); } catch (er) {} upd(); dispatchEvent(new Event('resize')); });
  addEventListener('storage', e => { if (e.key === 'wex_fab' || e.key === null) upd(); });
  R.classList.toggle('wexemb', !!window.WEX_EMBED);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', upd); upd();
})();

/* Kind ohne Konto eintragen (WexApps, WexUmzug, Getränke): Fenster mit Vorname und Suche über Namen ohne Konto aus eingelesenen Umzugslisten.
   wexKidPick({ text, kids, guests: () => Promise<[{ uid, name, eid }]>, ask, um, dlg }) → null oder { n, add, g }: add = Name neu in famkids schreiben,
   g = Kennung g_…; danach den Server die Anmeldungen übernehmen lassen: umzListe { op: 'assign', g, par: ich, kid: n }.
   um = false: ohne WexUmzug-Zugang (Namen über umzListe op guests); dlg = { show(html), hide(), ok, sec } für Apps ohne #mT/#mX/#mB (ok/sec = Knopf-Klassen). */
(() => {
  const $ = i => document.getElementById(i), clean = v => String(v || '').replace(/[<>"]/g, '').replace(/\s+/g, ' ').trim().slice(0, 20).trim(), low = v => String(v || '').toLowerCase().replace(/ß/g, 'ss').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  window.wexKidPick = async o => {
    let G = [];
    const r = await new Promise(res => {
      const D = o.dlg || { show: h => { $('mT').textContent = 'Kind ohne Konto'; $('mX').textContent = o.text; $('mB').innerHTML = h; $('modal').hidden = false; }, hide: () => { $('modal').hidden = true; }, ok: 'btn', sec: 'btn sec' };
      D.show('<form id="inF" style="flex:1 1 100%"><label for="inV">Vorname</label><input id="inV" maxlength="60" autocomplete="off"><div id="wexKL" aria-live="polite" style="max-height:232px;overflow:auto"></div><p id="wexKH" hidden style="margin:8px 0 0;font-size:.85rem;color:var(--mu)">Steht das Kind schon auf einer Umzugsliste? Tippe den Namen ein und wähle ihn aus.</p><div class="btns" style="display:flex;gap:8px;margin-top:12px"><button type="button" class="' + D.sec + '" style="flex:1" id="inX">Abbrechen</button><button type="submit" class="' + D.ok + '" style="flex:1">Hinzufügen</button></div></form>');
      const done = v => { D.hide(); res(v); }, box = $('wexKL'), inp = $('inV'), hint = $('wexKH');
      const draw = () => {
        const q = low(inp.value), L = q.length < 2 ? [] : G.filter(g => (' ' + low(g.name)).includes(' ' + q)).slice(0, 8); box.textContent = ''; hint.hidden = !G.length || !!L.length;
        L.forEach(g => { const b = document.createElement('button'), s = document.createElement('span'), n = document.createElement('b'), k = document.createElement('small'); b.type = 'button'; b.className = 'wexpR'; b.dataset.g = g.id; n.textContent = g.name; k.textContent = 'ohne Konto · ' + g.ev.size + (g.ev.size === 1 ? ' Termin' : ' Termine'); s.append(n, k); b.append(s); b.onclick = () => done({ g }); box.append(b); });
      };
      inp.oninput = draw; $('inX').onclick = () => done(null); $('inF').onsubmit = ev => { ev.preventDefault(); done({ v: inp.value }); };
      setTimeout(() => { if (inp.isConnected) inp.focus(); }, 30);
      Promise.resolve().then(o.guests).then(L => { const M = {}; (L || []).forEach(x => { if (/^g_/.test(x.uid)) (M[x.uid] = M[x.uid] || { id: x.uid, name: String(x.name || ''), ev: new Set() }).ev.add(x.eid); }); G = Object.values(M).sort((a, b) => a.name.localeCompare(b.name, 'de')); if (box.isConnected) draw(); }).catch(e => console.warn('Namen ohne Konto', e));
    });
    if (!r) return null; const same = n => o.kids.find(k => low(k) === low(n));
    if (!r.g) { const n = clean(r.v); return !/\p{L}/u.test(n) ? { err: 'Bitte einen Vornamen eingeben.' } : same(n) ? { err: n + ' gibt es schon.' } : { n, add: true }; }
    const w = r.g.name.split(' '), first = clean(w.length > 1 ? w.slice(0, -1).join(' ') : r.g.name), old = same(first), tx = 'Die Umzug-Anmeldungen aus der Liste gehen auf das Kind über. ';
    if (old) return await o.ask('Ist das dasselbe Kind?', 'In deiner Familie steht schon „' + old + '“. ' + tx + 'Bestätige nur, wenn ' + r.g.name + ' dieses Kind ist.', 'Ja, zuordnen') ? { n: old, add: false, g: r.g.id } : null;
    return await o.ask('Ist das dein Kind?', r.g.name + ' kommt als „' + first + '“ in deine Familie. ' + tx + (o.um === false ? 'Sobald du WexUmzug nutzt, änderst du sie dort selbst.' : 'Du änderst sie danach selbst.'), 'Ja, eintragen') ? { n: first, add: true, g: r.g.id } : null;
  };
})();

/* Musikwünsche: gemeinsamer Teil für WexApps (Startseite) und Getränke-App (nur wer WexApps nicht hat).
   musicWish/{uid}_{0..2} = { uid, n, s: Lied, a: Interpret, t, v: [uids], st: 'open'|'done' }; an, solange config/appsmusik.wish === true.
   Kontext x = { F, db, uid, name, W: [Wünsche], on, ask(Titel, Text, Knopf, rot), toast, err(e), nm(uid, Name), show(Titel, html), hide(), b: { ok, sec, sm, dng } = Knopf-Klassen }.
   wexWish.open(W) = offene, meiste Stimmen zuerst · row(w, x, Zusatzknöpfe) · act('wish'|'vote'|'wdel', id, x). Knöpfe: data-mu + data-id, die App ruft act auf. */
(() => {
  const $ = i => document.getElementById(i), E = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';'), N = 3, cl = t => t.replace(/\s+/g, ' ').trim(), key = (s, a) => (s + '|' + (a || '')).toLowerCase();
  const open = W => W.filter(w => w.st === 'open').sort((a, b) => (b.v || []).length - (a.v || []).length || a.t - b.t);
  const row = (w, x, extra) => {
    const n = (w.v || []).length, mine = w.uid === x.uid, v = (w.v || []).includes(x.uid), id = ' data-id="' + E(w.id) + '"';
    const vo = w.st !== 'open' ? '' : '<button type="button" class="muVo' + (v ? ' on' : '') + '" data-mu="vote"' + id + ' aria-pressed="' + v + '" aria-label="' + E(w.s) + ': ' + n + (n === 1 ? ' Stimme' : ' Stimmen') + '"' + (mine || !x.on ? ' disabled data-why="' + (mine ? 'Deine Stimme zählt schon mit.' : 'Gerade keine Abstimmung.') + '"' : '') +
      '><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 11v9H4v-9zM7 11l4-8a2 2 0 012 2v4h5.500a2 2 0 012 2.300l-1.200 7A2 2 0 0117.300 20H7"/></svg><span>' + n + '</span></button>';
    const bt = (extra || '') + (mine ? '<button type="button" class="' + x.b.dng + '" data-mu="wdel"' + id + ' aria-label="' + E(w.s) + ' löschen">Löschen</button>' : '');
    return '<div class="muW" data-w="' + E(w.id) + '"><div class="muWt"><span><b>' + E(w.s) + '</b><small>' + (w.a ? E(w.a) + ' · ' : '') + (mine ? 'von dir' : 'von ' + E(x.nm(w.uid, w.n))) + '</small></span>' + vo + '</div>' + (bt ? '<div class="btns">' + bt + '</div>' : '') + '</div>';
  };
  const send = async (x, fn) => { const bad = e => { console.error('Musik', e); x.toast('Fehler: ' + (e.code === 'permission-denied' ? 'Nicht möglich. Vielleicht sind die Wünsche gerade aus.' : x.err(e))); }; try { await window.wexSend(fn, bad); return true; } catch (e) { bad(e); return false; } };
  const wish = x => {
    const { F, db, uid } = x, mine = x.W.filter(w => w.uid === uid), free = [0, 1, 2].map(i => uid + '_' + i).find(id => !mine.some(w => w.id === id)) || (mine.filter(w => w.st === 'done').sort((a, b) => a.t - b.t)[0] || {}).id;
    if (!free) return x.toast('Du hast schon ' + N + ' Wünsche offen. Lösche zuerst einen.');
    x.show('Lied wünschen', '<form id="inF" class="muD"><label for="inV">Lied</label><input id="inV" maxlength="80" autocomplete="off" required><label for="inA">Interpret (optional)</label><input id="inA" maxlength="60" autocomplete="off"><div class="btns"><button type="button" class="' + x.b.sec + '" id="inX">Abbrechen</button><button type="submit" class="' + x.b.ok + '">Wünschen</button></div></form>');
    $('inX').onclick = x.hide; setTimeout(() => $('inV') && $('inV').focus(), 30);
    $('inF').onsubmit = async ev => {
      ev.preventDefault(); const s = cl($('inV').value), a = cl($('inA').value); if (!s) return x.toast('Bitte ein Lied eingeben.');
      const old = open(x.W).find(w => key(w.s, w.a) === key(s, a)); x.hide();
      if (old) { if (old.v.includes(uid)) return x.toast('Das Lied steht schon auf der Liste.'); if (await send(x, () => F.updateDoc(F.doc(db, 'musicWish', old.id), { v: F.arrayUnion(uid) }))) x.toast('Gibt es schon. Deine Stimme zählt jetzt dafür.'); return; }
      if (await send(x, () => F.setDoc(F.doc(db, 'musicWish', free), { uid, n: x.name, s, a, t: Date.now(), v: [uid], st: 'open' }))) x.toast('Gewünscht');
    };
  };
  const act = async (a, id, x) => {
    if (a === 'wish') return wish(x); const w = x.W.find(y => y.id === id); if (!w) return; const { F, uid } = x, D = F.doc(x.db, 'musicWish', id);
    if (a === 'vote') return void await send(x, () => F.updateDoc(D, { v: w.v.includes(uid) ? F.arrayRemove(uid) : F.arrayUnion(uid) }));
    if (a === 'wdel') { if (!await x.ask('Wunsch löschen?', w.s, 'Löschen', true)) return; const r = [...document.querySelectorAll('.muW[data-w="' + CSS.escape(id) + '"]')].find(y => y.getClientRects().length); if (r && window.binFly) binFly(r.querySelector('.muWt')); if (await send(x, () => F.deleteDoc(D))) x.toast('Gelöscht'); }
  };
  window.wexWish = { N, open, row, act };
})();

/* Termin aus WexUmzug übernehmen (Getränke: Neuer Tag, Stundentracker: Neuer Einsatz). Eigenes Fenster, braucht nichts von der App.
   wexTermin({ F, db, used: Date → Text oder '' }) → null oder { id, title, place, date, time, dep, kind }. Zeigt kommende Termine und die der letzten 7 Tage, mit Suche. */
(() => {
  const E = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';'), nf = t => String(t || '').toLowerCase().replace(/ß/g, 'ss').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const iso = n => { const d = new Date(Date.now() + n * 864e5); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }, fd = d => new Date(d + 'T12:00').toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'numeric', year: 'numeric' });
  window.wexTermin = o => new Promise(res => {
    const w = document.createElement('div'), was = document.activeElement; let L = null, err = ''; w.className = 'wextm'; w.setAttribute('role', 'dialog'); w.setAttribute('aria-modal', 'true'); w.setAttribute('aria-label', 'Termin aus WexUmzug');
    w.innerHTML = '<div><header><b>Termin aus WexUmzug</b><button type="button" data-x aria-label="Schließen">✕</button></header><input type="search" placeholder="Titel oder Ort suchen" aria-label="Titel oder Ort suchen" autocomplete="off"><div class="wextmL" aria-live="polite"></div></div>';
    const q = w.querySelector('input'), box = w.querySelector('.wextmL'), end = v => { document.removeEventListener('keydown', key, true); w.remove(); if (was && was.isConnected) was.focus({ preventScroll: true }); res(v); };
    const key = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); end(null); } };
    const draw = () => {
      const t = nf(q.value).split(/\s+/).filter(Boolean), M = (L || []).filter(x => t.every(y => nf(x.title + ' ' + x.place).includes(y))); q.hidden = !L || L.length < 6;
      box.innerHTML = err ? '<p>' + E(err) + '</p>' : !L ? '<p>Lädt …</p>' : M.length ? M.map(x => { const u = o.used ? o.used(x.date) : ''; return '<button type="button" data-id="' + E(x.id) + '"><b>' + E(x.title) + '</b><small>' + E([fd(x.date), x.time, x.place].filter(Boolean).join(' · ')) + '</small>' + (u ? '<em>' + E(u) + '</em>' : '') + '</button>'; }).join('') : '<p>' + (L.length ? 'Nichts gefunden.' : 'In WexUmzug stehen gerade keine kommenden Termine.') + '</p>';
    };
    w.onclick = e => { const b = e.target.closest('[data-id]'); if (b) return end(L.find(x => x.id === b.dataset.id) || null); if (e.target === w || e.target.closest('[data-x]')) end(null); };
    q.oninput = draw; document.addEventListener('keydown', key, true); document.body.append(w); draw(); w.querySelector('[data-x]').focus({ preventScroll: true });
    o.F.getDocs(o.F.query(o.F.collection(o.db, 'umzuege'), o.F.where('date', '>=', iso(-7)))).then(s => { L = s.docs.map(d => { const x = d.data(); return { id: d.id, title: x.title || 'Termin', place: x.place || '', date: x.date, time: x.time || '', dep: x.dep || '', kind: x.kind || '' }; }).filter(x => /^\d{4}-\d\d-\d\d$/.test(x.date || '')).sort((a, b) => { const t = iso(0), p = a.date < t, r = b.date < t; return p !== r ? (p ? 1 : -1) : p ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date); }); if (!L.length && s.metadata && s.metadata.fromCache && navigator.onLine === false) err = 'Ohne Internet sind die Termine gerade nicht abrufbar.'; })
      .catch(e => { console.warn('Termine', e.code || e); err = e.code === 'permission-denied' ? 'Du hast keinen Zugriff auf die Termine.' : 'Die Termine sind gerade nicht abrufbar.'; }).finally(() => { if (w.isConnected) draw(); });
  });
})();

/* ---------- Empfänger auswählen ----------
   Jede Aktion an mehrere Personen (Aufforderung, Mail, Erinnerung, Rechnung …) fragt hiermit vorher, wer dabei ist; alle sind angehakt und einzeln abwählbar.
   wexPickList({ title, text, items: [{ k, n, s, v, off }], ok: n => 'Senden (' + n + ')', info: L => '…', sets: [['Alle', x => true], …] }) → [k, …] oder null bei Abbrechen
   n = Name, s = zweite Zeile, v = Wert rechts, off = nicht vorausgewählt; info = Zeile über den Knöpfen zur aktuellen Auswahl (z. B. Summe) */
(() => {
  const E = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';'), nf = t => String(t || '').toLowerCase().replace(/ß/g, 'ss').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  window.wexPickList = o => new Promise(res => {
    const I = o.items, on = new Set(I.filter(x => !x.off).map(x => x.k)), sets = o.sets || [['Alle', () => true], ['Niemand', () => false]], w = document.createElement('div'), was = document.activeElement;
    w.className = 'wextm wexpl'; w.setAttribute('role', 'dialog'); w.setAttribute('aria-modal', 'true'); w.setAttribute('aria-label', o.title);
    w.innerHTML = '<div><div class="wexplH"><b>' + E(o.title) + '</b><button type="button" data-x aria-label="Schließen">✕</button></div>' + (o.text ? '<p>' + E(o.text) + '</p>' : '') +
      '<div class="wexplS">' + sets.map((s, i) => '<button type="button" data-set="' + i + '">' + E(s[0]) + '</button>').join('') + '</div>' +
      (I.length > 8 ? '<input type="search" placeholder="Name suchen" aria-label="Name suchen" autocomplete="off">' : '') +
      '<div class="wextmL">' + I.map((x, i) => '<label><input type="checkbox" data-i="' + i + '"><span><b>' + E(x.n) + '</b>' + (x.s ? '<small>' + E(x.s) + '</small>' : '') + '</span>' + (x.v ? '<em>' + E(x.v) + '</em>' : '') + '</label>').join('') + '<p hidden>Niemand gefunden.</p></div>' +
      '<div class="wexplI" aria-live="polite"></div><div class="wexplB"><button type="button" data-x>Abbrechen</button><button type="button" class="p" data-ok></button></div></div>';
    const q = w.querySelector('[type=search]'), box = [...w.querySelectorAll('[data-i]')], go = w.querySelector('[data-ok]'), inf = w.querySelector('.wexplI'), none = w.querySelector('.wextmL>p');
    const end = v => { document.removeEventListener('keydown', key, true); w.remove(); if (was && was.isConnected) was.focus({ preventScroll: true }); res(v); };
    const key = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); end(null); } };
    const draw = () => {
      box.forEach((b, i) => { b.checked = on.has(I[i].k); }); const L = I.filter(x => on.has(x.k));
      go.disabled = !L.length; go.textContent = L.length ? o.ok(L.length) : 'Niemand gewählt'; inf.textContent = L.length + ' von ' + I.length + ' ausgewählt' + (L.length && o.info ? ' · ' + o.info(L) : '');
      w.querySelectorAll('[data-set]').forEach((b, i) => b.setAttribute('aria-pressed', I.every(x => on.has(x.k) === !!sets[i][1](x))));
    };
    w.addEventListener('change', e => { const i = e.target.dataset.i; if (i == null) return; if (e.target.checked) on.add(I[i].k); else on.delete(I[i].k); draw(); });
    if (q) q.oninput = () => { const t = nf(q.value).split(/\s+/).filter(Boolean); let n = 0; box.forEach((b, i) => { const hit = t.every(y => nf(I[i].n + ' ' + (I[i].s || '')).includes(y)); b.parentElement.hidden = !hit; if (hit) n++; }); none.hidden = !!n; };
    w.addEventListener('click', e => {
      if (e.target === w || e.target.closest('[data-x]')) return end(null);
      const s = e.target.closest('[data-set]'); if (s) { I.forEach(x => { if (sets[s.dataset.set][1](x)) on.add(x.k); else on.delete(x.k); }); return draw(); }
      if (e.target.closest('[data-ok]')) end(I.filter(x => on.has(x.k)).map(x => x.k));
    });
    document.addEventListener('keydown', key, true); document.body.append(w); draw(); go.focus({ preventScroll: true });
  });
})();

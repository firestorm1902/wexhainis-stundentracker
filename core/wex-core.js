/* WexCore – gemeinsame Oberflächen-Bausteine für alle Wexhainer-Apps
   (Strichliste, Stundentracker, WexSuperAdmin, WexUmzug).
   Liegt NUR hier: https://firestorm1902.github.io/wexhainis-stundentracker/core/wex-core.js
   Jede App setzt vorher window.WEX_CORE = { motion, af, menu, intro, gest } (siehe README.md hier im Ordner).
   Änderungen wirken sofort in allen Apps – vorher in allen vier testen.
   Jeder Baustein läuft für sich: Fehler in einem legt die anderen nicht lahm. */
window.WEX_CORE_VERSION = '1.2.4';
try { (function (C) {
/* ---------- Bewegung 2: Hover/Druck, Spotlight, Scroll Reveal, Glas-Kopfleiste, Nach oben ----------
   Einzeln ausschalten: Wert in WFX auf 0 setzen. Richtet sich nach der Effekt-Einstellung der App
   (Normal / Dezent / Aus) und nach „Bewegung reduzieren“ des Geräts. */
(function () {
  const WFX = { hover: 1, spot: 1, reveal: 1, glass: 1, top: 1 };
  const CFG = C.motion || {};

  const R = document.documentElement;
  let mqRM = null; try { mqRM = matchMedia('(prefers-reduced-motion: reduce)'); } catch (e) {}
  const lvl = () => R.classList.contains('fx-off') ? 'aus' : R.classList.contains('fx-low') ? 'dezent' : 'normal';
  const full = () => lvl() === 'normal' && !(mqRM && mqRM.matches);
  function sync() {
    R.classList.toggle('wfx-h', !!(WFX.hover && CFG.hover) && full());
    R.classList.toggle('wfx-s', !!(WFX.spot && CFG.spot) && full());
    R.classList.toggle('wfx-r', !!(WFX.reveal && CFG.reveal) && full() && !window.WEX_EMBED);   // in WexApps eingebettet: kein Scroll-Reveal (blieb dort teils unsichtbar)
    R.classList.toggle('wfx-g', !!(WFX.glass && CFG.glass) && lvl() !== 'aus');
  }
  sync();
  new MutationObserver(sync).observe(R, { attributes: true, attributeFilter: ['class'] });
  try { mqRM && mqRM.addEventListener('change', sync); } catch (e) {}
  const hasIO = 'IntersectionObserver' in window;
  const mark = top => { const s = document.createElement('div'); s.setAttribute('aria-hidden', 'true'); s.style.cssText = 'position:absolute;left:0;top:' + top + ';width:1px;height:1px;pointer-events:none;visibility:hidden'; document.body.prepend(s); return s; };

  /* Glas-Kopfleiste: ab 24px Scrolltiefe (IntersectionObserver auf einem unsichtbaren Punkt oben) */
  if (WFX.glass && CFG.glass && hasIO) new IntersectionObserver(([e]) => R.classList.toggle('wfx-sc', !e.isIntersecting)).observe(mark('24px'));

  /* Cursor Spotlight: ein pointermove-Listener, Updates per requestAnimationFrame */
  if (WFX.spot && CFG.spot) {
    let raf = 0, ev = null;
    const frame = () => {
      raf = 0; if (!ev) return;
      document.querySelectorAll(CFG.spot).forEach(k => {
        const r = k.getBoundingClientRect(), p = 120;
        const near = r.width > 0 && ev.clientX > r.left - p && ev.clientX < r.right + p && ev.clientY > r.top - p && ev.clientY < r.bottom + p;
        k.classList.toggle('wfx-lit', near);
        if (near) { k.style.setProperty('--x', (ev.clientX - r.left) + 'px'); k.style.setProperty('--y', (ev.clientY - r.top) + 'px'); }
      });
    };
    document.addEventListener('pointermove', e => { if (e.pointerType !== 'mouse' || !R.classList.contains('wfx-s')) return; ev = e; if (!raf) raf = requestAnimationFrame(frame); }, { passive: true });
    document.addEventListener('mouseleave', () => { ev = null; document.querySelectorAll('.wfx-lit').forEach(k => k.classList.remove('wfx-lit')); });
  }

  /* Scroll Reveal: neue Abschnitte unterhalb des Bildschirms blenden beim ersten Hineinscrollen ein.
     Was beim Rendern schon sichtbar ist, wird nie versteckt. Ohne JavaScript bleibt alles sichtbar. */
  if (WFX.reveal && CFG.reveal && hasIO) {
    const seen = new WeakSet(), watched = new Set();
    const done = el => { el.classList.remove('rv', 'in'); el.style.removeProperty('--rvi'); };
    const io = new IntersectionObserver(es => {
      let i = 0;
      es.forEach(e => {
        if (!e.isIntersecting) return;
        const el = e.target; io.unobserve(el); watched.delete(el);
        el.style.setProperty('--rvi', Math.min(i++, 5)); el.classList.add('in');
        el.addEventListener('transitionend', t => { if (t.target === el && t.propertyName === 'opacity') done(el); });
        setTimeout(() => done(el), 1600);
      });
    }, { threshold: 0, rootMargin: '0px 0px -10% 0px' });
    let q = 0;
    const scan = () => {
      q = 0;
      watched.forEach(el => { if (!el.isConnected) { io.unobserve(el); watched.delete(el); } });
      if (!R.classList.contains('wfx-r')) { watched.forEach(el => { io.unobserve(el); done(el); }); watched.clear(); return; }
      const vh = innerHeight;
      document.querySelectorAll(CFG.reveal).forEach(el => {
        if (seen.has(el)) return; seen.add(el);
        if (CFG.skip && el.closest(CFG.skip)) return;
        const r = el.getBoundingClientRect();
        if (!r.height || r.top < vh) return;
        el.classList.add('rv'); watched.add(el); io.observe(el);
      });
    };
    const queue = () => { if (!q) q = requestAnimationFrame(scan); };
    // Absicherung: was im Bild ist, aber noch versteckt (Beobachter hat nicht ausgelöst, z. B. nach Hintergrund), sofort zeigen
    const rescue = () => { const vh = innerHeight; watched.forEach(el => { const r = el.getBoundingClientRect(); if (r.height && r.top < vh && r.bottom > 0) { io.unobserve(el); watched.delete(el); done(el); } }); };
    addEventListener('scroll', () => setTimeout(rescue, 900), { passive: true });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(rescue, 300); });
    setInterval(rescue, 2500);
    new MutationObserver(queue).observe(document.body, { childList: true, subtree: true });
    queue();
  }

  /* Nach-oben-Knopf: erscheint nach einer Bildschirmhöhe, weiches Scrollen nur hier */
  if (WFX.top && CFG.top) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'wfx-top'; b.setAttribute('aria-label', 'Nach oben'); b.title = 'Nach oben';
    b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7"/></svg>';
    document.body.append(b);
    let on = false;
    const place = () => { if (!on) return; let p = { bottom: 24, left: false }; try { p = CFG.top(); } catch (e) {} b.style.bottom = Math.round(p.bottom) + 'px'; b.classList.toggle('left', !!p.left); };
    const show = v => { on = v; place(); b.classList.toggle('show', v); };
    if (hasIO) new IntersectionObserver(([e]) => show(!e.isIntersecting && e.boundingClientRect.top < 0)).observe(mark('100vh'));
    setInterval(place, 1000); addEventListener('resize', place);
    b.addEventListener('click', () => {
      try { scrollTo({ top: 0, behavior: full() ? 'smooth' : 'auto' }); } catch (e) { scrollTo(0, 0); }
      const t = document.querySelector(CFG.focus || 'main');
      if (t) { if (!t.hasAttribute('tabindex')) { t.setAttribute('tabindex', '-1'); t.classList.add('wfx-ft'); } try { t.focus({ preventScroll: true }); } catch (e) {} }
    });
  }
})();
})(window.WEX_CORE || {}); } catch (e) { try { console.warn('WexCore', e); } catch (_) {} }
try { (function (C) {
/* ---------- App-Gefühl ----------
   Federn statt fester Dauer (unterbrechbar, Schwung wird übernommen), Dialoge und Leisten gehen den Weg zurück,
   auf dem sie kamen, der Inhalt dahinter tritt leicht zurück. Effekte „Aus“: keine Animation,
   „Dezent“ oder „Bewegung reduzieren“: nur Überblenden. Gesten folgen dem Finger immer. */
(function () {
  const CFG = Object.assign({ main: 'main', ov: [] }, C.af || {});

  const R = document.documentElement; if (CFG.afOn) R.classList.add('af-on');
  let mq = null; try { mq = matchMedia('(prefers-reduced-motion: reduce)'); } catch (e) {}
  const mode = () => R.classList.contains('fx-off') ? 'off' : (R.classList.contains('fx-low') || (mq && mq.matches)) ? 'fade' : 'full';
  let LIN = false; try { LIN = CSS.supports('transition-timing-function', 'linear(0, 1)'); } catch (e) {}
  document.addEventListener('touchstart', () => {}, { passive: true }); /* :active sofort auch auf iOS */

  /* Feder als CSS-Easing: response = Dauer einer Schwingung (s), damping 1 = kein Nachwippen, v0 = Anfangsschwung (Strecken pro Sekunde) */
  const cache = new Map();
  function ease(response, damping, v0) {
    const key = response + '|' + damping + '|' + Math.round(v0 * 4) / 4; if (cache.has(key)) return cache.get(key);
    const w = 2 * Math.PI / response, z = damping, wd = w * Math.sqrt(Math.max(0, 1 - z * z));
    const X = t => z < 1 ? Math.exp(-z * w * t) * (Math.cos(wd * t) + ((z * w - v0) / wd) * Math.sin(wd * t)) : Math.exp(-w * t) * (1 + (w - v0) * t);
    const dt = 1 / 60, pts = []; let t = 0, prev = 1;
    for (; t < 2; t += dt) { const x = X(t); pts.push(1 - x); if (t > .08 && Math.abs(x) < .002 && Math.abs(x - prev) / dt < .05) break; prev = x; }
    pts.push(1);
    const r = { e: 'linear(' + pts.map(p => +p.toFixed(4)).join(', ') + ')', d: Math.round(t * 1000) };
    cache.set(key, r); return r;
  }
  /* Element per Feder animieren. o.v = Fingertempo in px/ms, o.dist = Strecke in px (für den Schwung) */
  function spring(el, from, to, o) {
    o = o || {};
    let v0 = o.dist ? (o.v || 0) * 1000 / o.dist : 0; v0 = Math.max(-40, Math.min(40, v0));
    const damp = o.damping != null ? o.damping : (Math.abs(v0) > 4 ? .74 : 1);
    const s = LIN ? ease(o.response || .38, damp, v0) : { e: 'cubic-bezier(.22,1,.36,1)', d: Math.round((o.response || .38) * 900) };
    stop(el);
    const a = el.animate([from, to], { duration: s.d, easing: s.e, fill: o.fill || 'none' }); a.id = 'wsp';
    return a;
  }
  function stop(el) { try { el.getAnimations().forEach(a => { if (a.id === 'wsp') a.cancel(); }); } catch (e) {} }
  /* aktuelle Verschiebung (px) eines laufenden translateX */
  const curX = el => { try { return new DOMMatrixReadOnly(getComputedStyle(el).transform).m41; } catch (e) { return 0; } };
  /* Gummiband am Rand */
  const rubber = (x, lim, d) => { const a = Math.abs(x); if (a <= lim) return x; const o = a - lim; return Math.sign(x) * (lim + (1 - 1 / (o * .55 / d + 1)) * d); };
  /* Fingertempo aus den letzten ~80 ms */
  function tracker() {
    const h = [];
    return {
      add(x, t) { h.push([x, t]); while (h.length > 2 && t - h[0][1] > 100) h.shift(); },
      v() { if (h.length < 2) return 0; const a = h[0], b = h[h.length - 1], dt = b[1] - a[1]; return dt > 0 ? (b[0] - a[0]) / dt : 0; }
    };
  }
  window.wexAF = { spring, stop, curX, rubber, tracker, mode };

  /* ---- Dialoge, Sheets, Seitenleisten: rein und auf demselben Weg wieder raus ---- */
  const FROM = {
    pop: { transform: 'translateY(12px) scale(.92)', opacity: 0 },
    sheet: { transform: 'translateY(100%)', opacity: 1 },
    side: { transform: 'translateX(100%)', opacity: 1 },
    fade: { opacity: 0 }
  };
  const ON = { transform: 'none', opacity: 1 };
  const st = new Map();
  const isOpen = el => !el.hidden;
  const kindOf = (o, p) => {
    if (o.k !== 'auto') return o.k;
    const r = p.getBoundingClientRect();
    return r.bottom >= innerHeight - 24 && (r.top > innerHeight * .25 || r.height >= innerHeight - 4) ? 'sheet' : 'pop';
  };
  /* Inhalt tritt zurück (nur Effekte „Normal“, nur wenn darin nichts fixiert ist, das sonst verrutscht) */
  let backEl = null;
  function fixedInside(m) {
    const all = m.getElementsByTagName('*'); if (all.length > 6000) return true;
    for (let i = 0; i < all.length; i++) { const e = all[i]; if (e.offsetParent === null && e.getClientRects().length === 0) continue; const p = getComputedStyle(e).position; if (p === 'fixed') return true; }
    return false;
  }
  function back() {
    const open = CFG.ov.some(o => o.back !== false && o.els.some(isOpen));
    if (open && mode() === 'full') {
      if (backEl) return;
      const m = [...document.querySelectorAll(CFG.main)].find(e => e.offsetParent !== null || e.getClientRects().length);
      if (!m || fixedInside(m)) return;
      const r = m.getBoundingClientRect();
      m.style.transformOrigin = '50% ' + Math.round(innerHeight / 2 - r.top) + 'px';
      m.classList.add('af-bt'); void m.offsetWidth; m.classList.add('af-bk'); backEl = m;
    } else if (!open && backEl) {
      const m = backEl; backEl = null; m.classList.remove('af-bk');
      const done = () => { if (!m.classList.contains('af-bk')) { m.classList.remove('af-bt'); m.style.transformOrigin = ''; } };
      if (mode() === 'off') done(); else setTimeout(done, 460);
    }
  }
  function show(el, o) {
    const s = st.get(el) || {}; st.set(el, s);
    s.disp = getComputedStyle(el).display;
    const p = o.p ? el.querySelector(o.p) : null, tgt = p || el;
    let fromT = null, fromB = null;
    if (s.ghost) { /* während des Rausgehens wieder geöffnet: von der aktuellen Stelle zurück */
      const gt = s.gp || s.ghost; const cs = getComputedStyle(gt); fromT = { transform: cs.transform, opacity: cs.opacity };
      fromB = getComputedStyle(s.ghost).opacity; s.ghost.remove(); s.ghost = null; s.gp = null;
    }
    back();
    const m = mode(); if (m === 'off' || s.skipIn) { s.skipIn = false; return; }
    if (m === 'fade') { el.animate([{ opacity: fromB != null ? fromB : 0 }, { opacity: 1 }], { duration: 160, easing: 'ease-out' }); return; }
    const k = kindOf(o, tgt); s.k = k;
    if (p) el.animate([{ opacity: fromB != null ? fromB : 0 }, { opacity: 1 }], { duration: 220, easing: 'ease-out' });
    spring(tgt, fromT || FROM[k], ON, { response: k === 'pop' ? .34 : .42 });
  }
  function hide(el, o) {
    const s = st.get(el) || {}; st.set(el, s);
    back();
    if (s.skipOut) { s.skipOut = false; return; }
    const m = mode(); if (m === 'off' || !s.disp || s.disp === 'none') return;
    const g = el.cloneNode(true);
    const si = el.querySelectorAll('input,textarea,select'), gi = g.querySelectorAll('input,textarea,select');
    si.forEach((x, i) => { if (gi[i]) { try { gi[i].value = x.value; gi[i].checked = x.checked; } catch (e) {} } });
    g.setAttribute('aria-hidden', 'true'); g.inert = true; g.style.setProperty('display', s.disp, 'important'); g.style.pointerEvents = 'none';
    el.after(g); s.ghost = g;
    const gp = o.p ? g.querySelector(o.p) : null; s.gp = gp;
    if (s.st != null) (gp || g).scrollTop = s.st;
    let a;
    if (m === 'fade') a = g.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 150, easing: 'ease-in', fill: 'forwards' });
    else {
      const k = s.k || 'pop';
      if (gp) g.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 240, delay: 40, easing: 'ease-in', fill: 'forwards' });
      const from = s.from || ON; s.from = null;
      a = spring(gp || g, from, FROM[k], { response: k === 'pop' ? .3 : .36, v: s.v || 0, dist: s.dist || 0, fill: 'forwards' }); s.v = 0; s.dist = 0;
    }
    a.onfinish = () => { if (s.ghost === g) { s.ghost = null; s.gp = null; } g.remove(); };
  }
  CFG.ov.forEach(o => {
    o.els = [...document.querySelectorAll(o.s)];
    o.els.forEach(el => {
      el.addEventListener('scroll', e => { const s = st.get(el); if (s) s.st = e.target.scrollTop; }, { capture: true, passive: true });
      new MutationObserver(rs => rs.forEach(r => {
        const was = r.oldValue === null, now = !el.hidden;
        if (!was && now) show(el, o); else if (was && !now) hide(el, o);
      })).observe(el, { attributes: true, attributeFilter: ['hidden'], attributeOldValue: true });
    });
  });
  window.wexAF.ovState = el => { const s = st.get(el) || {}; st.set(el, s); return s; };

  /* ---- Seitenleiste mit dem Finger nach rechts wegwischen ---- */
  if (CFG.drawer) {
    const d = document.querySelector(CFG.drawer.s), sh = CFG.drawer.shade ? document.querySelector(CFG.drawer.shade) : null;
    let t = null;
    const scrollsX = el => { for (; el && el !== d; el = el.parentElement) { if (el.scrollWidth > el.clientWidth + 2 && /(auto|scroll)/.test(getComputedStyle(el).overflowX)) return true; } return false; };
    d && d.addEventListener('touchstart', e => {
      t = null; if (e.touches.length !== 1 || e.target.closest('input,textarea,select,[contenteditable]') || scrollsX(e.target)) return;
      const x = e.touches[0].clientX; const base = curX(d); stop(d);
      if (base) d.style.transform = 'translateX(' + base + 'px)';
      t = { x, y: e.touches[0].clientY, base, mode: '', w: d.offsetWidth, tr: tracker(), dx: base }; t.tr.add(x, e.timeStamp);
    }, { passive: true });
    d && d.addEventListener('touchmove', e => {
      if (!t || t.mode === 'v') return;
      const x = e.touches[0].clientX, dx = x - t.x, dy = e.touches[0].clientY - t.y;
      if (!t.mode) { if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return; t.mode = (dx > 0 || t.base) && Math.abs(dx) > Math.abs(dy) * 1.3 ? 'h' : 'v'; if (t.mode === 'v') { if (t.base) settle(0); return; } }
      if (e.cancelable) e.preventDefault();
      t.tr.add(x, e.timeStamp);
      const raw = t.base + dx; t.dx = raw < 0 ? rubber(raw, 0, 60) : raw;
      d.style.transform = 'translateX(' + t.dx + 'px)';
      if (sh) sh.style.opacity = String(Math.max(0, 1 - t.dx / t.w));
    }, { passive: false });
    const settle = v => {
      const from = { transform: 'translateX(' + t.dx + 'px)' };
      d.style.transform = ''; if (sh) sh.style.opacity = '';
      if (mode() !== 'off') { spring(d, from, { transform: 'none' }, { v: -v, dist: Math.abs(t.dx) || 1, response: .4 }); if (sh) sh.animate([{ opacity: Math.max(0, 1 - t.dx / t.w) }, { opacity: 1 }], { duration: 200 }); }
      t = null;
    };
    const end = () => {
      if (!t || t.mode !== 'h') { t = null; return; }
      const v = t.tr.v(), go = t.dx > t.w * .4 || (v > .35 && t.dx > 20);
      if (!go) return settle(v);
      const s = window.wexAF.ovState(d); s.from = { transform: 'translateX(' + t.dx + 'px)', opacity: 1 }; s.v = v; s.dist = Math.max(1, t.w - t.dx); s.k = 'side';
      d.style.transform = ''; if (sh) sh.style.opacity = '';
      t = null; CFG.drawer.close();
    };
    d && d.addEventListener('touchend', end, { passive: true }); d && d.addEventListener('touchcancel', end, { passive: true });
  }
})();
})(window.WEX_CORE || {}); } catch (e) { try { console.warn('WexCore', e); } catch (_) {} }
try { (function (C) {
/* ---------- Strich-Icons statt Emojis ----------
   Ein Emoji am Anfang eines Knopfs, einer Überschrift oder eines Hinweises wird durch ein Strich-Icon
   im Stil der unteren Leiste ersetzt. Nur Emojis aus der Liste unten; lustige Inhalte (Party, Spiele, Avatare) bleiben.
   Ausschalten für einen Bereich: data-noi an ein Eltern-Element; data-noi="🧹🔔" lässt nur diese Emojis stehen. */
(function () {
  const P = {"shop": "<path d=\"M6 2L3 6v14a2 2 0 002 2h14a2 2 0 002-2V6l-3-4z\"/><path d=\"M3 6h18M16 10a4 4 0 01-8 0\"/>", "home": "<path d=\"M3 10.5L12 3l9 7.5V20a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1z\"/>", "forward": "<path d=\"M15 14l5-5-5-5\"/><path d=\"M20 9H9a5 5 0 00-5 5v6\"/>", "car": "<path d=\"M19 17h2v-4l-2-5H5L3 13v4h2\"/><circle cx=\"7.5\" cy=\"17\" r=\"2\"/><circle cx=\"16.5\" cy=\"17\" r=\"2\"/><path d=\"M9.5 17h5M3 13h18\"/>", "bus": "<path d=\"M8 6v6M15 6v6M2 12h19.6M18 18h3s.5-1.7.8-2.8c.1-.4.2-.8.2-1.2 0-.4-.1-.8-.2-1.2l-1.4-5C20.1 6.8 19.1 6 18 6H4a2 2 0 00-2 2v10h3\"/><circle cx=\"7\" cy=\"18\" r=\"2\"/><path d=\"M9 18h5\"/><circle cx=\"16\" cy=\"18\" r=\"2\"/>", "beer": "<path d=\"M17 11h1a3 3 0 010 6h-1\"/><path d=\"M9 12v6M13 12v6\"/><path d=\"M14 7.5c-1 0-1.44.5-3 .5s-2-.5-3-.5-1.72.5-2.5.5a2.5 2.5 0 010-5c.78 0 1.57.5 2.5.5S9.44 2 11 2s2 1.5 3 1.5 1.72-.5 2.5-.5a2.5 2.5 0 010 5c-.78 0-1.5-.5-2.5-.5z\"/><path d=\"M5 8v12a2 2 0 002 2h8a2 2 0 002-2V8\"/>", "sparkles": "<path d=\"M9.94 14.06L12 20l2.06-5.94L20 12l-5.94-2.06L12 4l-2.06 5.94L4 12z\"/><path d=\"M19 3v4M17 5h4\"/>", "trophy": "<path d=\"M6 9H4.5a2.5 2.5 0 010-5H6M18 9h1.5a2.5 2.5 0 000-5H18M4 22h16M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22M18 2H6v7a6 6 0 0012 0V2z\"/>", "megaphone": "<path d=\"M3 11l18-5v12L3 14v-3z\"/><path d=\"M11.6 16.8a3 3 0 11-5.8-1.6\"/>", "message": "<path d=\"M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z\"/>", "file": "<path d=\"M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z\"/><path d=\"M14 2v6h6M8 13h8M8 17h5\"/>", "alert": "<path d=\"M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0zM12 9v4M12 17h.01\"/>", "bell": "<path d=\"M6 8a6 6 0 0112 0c0 7 3 9 3 9H3s3-2 3-9\"/><path d=\"M10.3 21a1.94 1.94 0 003.4 0\"/>", "bellOff": "<path d=\"M8.7 3A6 6 0 0118 8a21.3 21.3 0 00.6 5M17 17H3s3-2 3-9a4.7 4.7 0 01.3-1.7M10.3 21a1.94 1.94 0 003.4 0M2 2l20 20\"/>", "money": "<rect x=\"2\" y=\"6\" width=\"20\" height=\"12\" rx=\"2\"/><circle cx=\"12\" cy=\"12\" r=\"2\"/><path d=\"M6 12h.01M18 12h.01\"/>", "mail": "<rect x=\"2\" y=\"4\" width=\"20\" height=\"16\" rx=\"2\"/><path d=\"M22 7l-10 6L2 7\"/>", "gift": "<rect x=\"3\" y=\"8\" width=\"18\" height=\"4\" rx=\"1\"/><path d=\"M12 8v13M19 12v7a2 2 0 01-2 2H7a2 2 0 01-2-2v-7M7.5 8a2.5 2.5 0 010-5C11 3 12 8 12 8s1-5 4.5-5a2.5 2.5 0 010 5\"/>", "up": "<path d=\"M12 19V5M5 12l7-7 7 7\"/>", "down": "<path d=\"M12 5v14M19 12l-7 7-7-7\"/>", "eye": "<path d=\"M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z\"/><circle cx=\"12\" cy=\"12\" r=\"3\"/>", "eyeOff": "<path d=\"M9.88 9.88a3 3 0 104.24 4.24M10.73 5.08A10.4 10.4 0 0112 5c7 0 10 7 10 7a13.2 13.2 0 01-1.67 2.68M6.61 6.61A13.5 13.5 0 002 12s3 7 10 7a9.7 9.7 0 005.39-1.61M2 2l20 20\"/>", "pin": "<path d=\"M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 0116 0z\"/><circle cx=\"12\" cy=\"10\" r=\"3\"/>", "unlock": "<rect x=\"3\" y=\"11\" width=\"18\" height=\"11\" rx=\"2\"/><path d=\"M7 11V7a5 5 0 019.9-1\"/>", "lock": "<rect x=\"3\" y=\"11\" width=\"18\" height=\"11\" rx=\"2\"/><path d=\"M7 11V7a5 5 0 0110 0v4\"/>", "ban": "<circle cx=\"12\" cy=\"12\" r=\"10\"/><path d=\"M4.9 4.9l14.2 14.2\"/>", "eraser": "<path d=\"M7 21l-4.3-4.3a1 1 0 010-1.4l10-10a1 1 0 011.4 0l5.6 5.6a1 1 0 010 1.4L11 21M22 21H7M5 11l9 9\"/>", "cap": "<path d=\"M22 10L12 5 2 10l10 5 10-5z\"/><path d=\"M6 12v5c3 3 9 3 12 0v-5\"/>", "user": "<circle cx=\"12\" cy=\"8\" r=\"4\"/><path d=\"M4 21a8 8 0 0116 0\"/>", "users": "<path d=\"M16 21v-2a4 4 0 00-4-4H6a4 4 0 00-4 4v2\"/><circle cx=\"9\" cy=\"7\" r=\"4\"/><path d=\"M22 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75\"/>", "camera": "<path d=\"M14.5 4h-5L7 7H4a2 2 0 00-2 2v9a2 2 0 002 2h16a2 2 0 002-2V9a2 2 0 00-2-2h-3z\"/><circle cx=\"12\" cy=\"13\" r=\"3\"/>", "pencil": "<path d=\"M17 3a2.85 2.85 0 014 4L7.5 20.5 2 22l1.5-5.5z\"/>", "clipboard": "<rect x=\"8\" y=\"2\" width=\"8\" height=\"4\" rx=\"1\"/><path d=\"M16 4h2a2 2 0 012 2v14a2 2 0 01-2 2H6a2 2 0 01-2-2V6a2 2 0 012-2h2\"/>", "receipt": "<path d=\"M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1z\"/><path d=\"M8 8h8M8 12h8M8 16h5\"/>", "search": "<circle cx=\"11\" cy=\"11\" r=\"8\"/><path d=\"M21 21l-4.3-4.3\"/>", "flag": "<path d=\"M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1zM4 22v-7\"/>", "dice": "<rect x=\"3\" y=\"3\" width=\"18\" height=\"18\" rx=\"2\"/><path d=\"M16 8h.01M8 8h.01M8 16h.01M16 16h.01M12 12h.01\"/>", "help": "<circle cx=\"12\" cy=\"12\" r=\"10\"/><path d=\"M9.1 9a3 3 0 015.8 1c0 2-3 3-3 3M12 17h.01\"/>", "trash": "<path d=\"M3 6h18M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6M8 6V4a2 2 0 012-2h4a2 2 0 012 2v2M10 11v6M14 11v6\"/>", "moon": "<path d=\"M12 3a6 6 0 009 9 9 9 0 11-9-9z\"/>", "sun": "<circle cx=\"12\" cy=\"12\" r=\"4\"/><path d=\"M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M6.3 17.7l-1.4 1.4M19.1 4.9l-1.4 1.4\"/>", "half": "<circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M12 3a9 9 0 000 18z\" fill=\"currentColor\"/>", "cal": "<rect x=\"3\" y=\"4\" width=\"18\" height=\"18\" rx=\"2\"/><path d=\"M16 2v4M8 2v4M3 10h18\"/>", "refresh": "<path d=\"M21 12a9 9 0 01-15.5 6.2L3 16M3 12a9 9 0 0115.5-6.2L21 8M21 3v5h-5M3 21v-5h5\"/>", "hourglass": "<path d=\"M5 22h14M5 2h14M17 22v-4.2a2 2 0 00-.6-1.4L12 12l-4.4 4.4a2 2 0 00-.6 1.4V22M7 2v4.2a2 2 0 00.6 1.4L12 12l4.4-4.4a2 2 0 00.6-1.4V2\"/>", "inbox": "<path d=\"M22 12h-6l-2 3h-4l-2-3H2\"/><path d=\"M5.45 5.11L2 12v6a2 2 0 002 2h16a2 2 0 002-2v-6l-3.45-6.89A2 2 0 0016.76 4H7.24a2 2 0 00-1.79 1.11z\"/>", "shield": "<path d=\"M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z\"/>", "torch": "<path d=\"M18 6c0 2-2 2-2 4v10a2 2 0 01-2 2h-4a2 2 0 01-2-2V10c0-2-2-2-2-4V2h12zM6 6h12M12 12v2\"/>", "sliders": "<path d=\"M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6\"/>", "package": "<path d=\"M21 8a2 2 0 00-1-1.73l-7-4a2 2 0 00-2 0l-7 4A2 2 0 003 8v8a2 2 0 001 1.73l7 4a2 2 0 002 0l7-4A2 2 0 0021 16z\"/><path d=\"M3.3 7L12 12l8.7-5M12 22V12\"/>", "compass": "<circle cx=\"12\" cy=\"12\" r=\"10\"/><path d=\"M16.2 7.8l-2 6.4-6.4 2 2-6.4z\"/>", "cart": "<circle cx=\"8\" cy=\"21\" r=\"1\"/><circle cx=\"19\" cy=\"21\" r=\"1\"/><path d=\"M2 2h3l2.7 12.4a2 2 0 002 1.6h9.7a2 2 0 002-1.6L23 6H6\"/>", "puzzle": "<path d=\"M15 4h-2.5a2 2 0 10-3 0H5v4.5a2 2 0 110 3V16h4.5a2 2 0 103 0H15v-4.5a2 2 0 100-3z\"/>", "folder": "<path d=\"M4 20h16a2 2 0 002-2V8a2 2 0 00-2-2h-7.9a2 2 0 01-1.7-.9l-.8-1.2A2 2 0 007.9 3H4a2 2 0 00-2 2v13a2 2 0 002 2z\"/>", "menu": "<path d=\"M4 6h16M4 12h16M4 18h16\"/>", "undo": "<path d=\"M9 14L4 9l5-5\"/><path d=\"M4 9h10.5a5.5 5.5 0 010 11H11\"/>", "glasses": "<circle cx=\"6\" cy=\"15\" r=\"4\"/><circle cx=\"18\" cy=\"15\" r=\"4\"/><path d=\"M14 15a2 2 0 00-4 0M2.5 13L5 7c.7-1.3 1.4-2 3-2M21.5 13L19 7c-.7-1.3-1.5-2-3-2\"/>", "access": "<circle cx=\"16\" cy=\"4\" r=\"1\"/><path d=\"M18 19l1-7-6 1M5 8l3-3 5.5 3-2.4 3.5M4.2 14.5a5 5 0 006.9 5.3M13.8 17.5a5 5 0 00-6.3-5.6\"/>", "volume": "<path d=\"M11 5L6 9H2v6h4l5 4zM15.5 8.5a5 5 0 010 7M19 5a10 10 0 010 14\"/>", "clock": "<circle cx=\"12\" cy=\"12\" r=\"10\"/><path d=\"M12 6v6l4 2\"/>", "chart": "<path d=\"M3 3v18h18\"/><path d=\"M18 17V9M13 17V5M8 17v-3\"/>", "gear": "<path d=\"M12.22 2h-.44a2 2 0 00-2 2v.18a2 2 0 01-1 1.73l-.43.25a2 2 0 01-2 0l-.15-.08a2 2 0 00-2.73.73l-.22.38a2 2 0 00.73 2.73l.15.1a2 2 0 011 1.72v.51a2 2 0 01-1 1.74l-.15.09a2 2 0 00-.73 2.73l.22.38a2 2 0 002.73.73l.15-.08a2 2 0 012 0l.43.25a2 2 0 011 1.73V20a2 2 0 002 2h.44a2 2 0 002-2v-.18a2 2 0 011-1.73l.43-.25a2 2 0 012 0l.15.08a2 2 0 002.73-.73l.22-.39a2 2 0 00-.73-2.73l-.15-.08a2 2 0 01-1-1.74v-.5a2 2 0 011-1.74l.15-.09a2 2 0 00.73-2.73l-.22-.38a2 2 0 00-2.73-.73l-.15.08a2 2 0 01-2 0l-.43-.25a2 2 0 01-1-1.73V4a2 2 0 00-2-2z\"/><circle cx=\"12\" cy=\"12\" r=\"3\"/>", "save": "<path d=\"M19 21H5a2 2 0 01-2-2V5a2 2 0 012-2h11l5 5v11a2 2 0 01-2 2z\"/><path d=\"M17 21v-8H7v8M7 3v5h8\"/>", "phone": "<rect x=\"5\" y=\"2\" width=\"14\" height=\"20\" rx=\"2\"/><path d=\"M12 18h.01\"/>", "wrench": "<path d=\"M14.7 6.3a1 1 0 000 1.4l1.6 1.6a1 1 0 001.4 0l3.77-3.77a6 6 0 01-7.94 7.94l-6.91 6.91a2.12 2.12 0 01-3-3l6.91-6.91a6 6 0 017.94-7.94z\"/>", "x": "<path d=\"M18 6L6 18M6 6l12 12\"/>", "check": "<path d=\"M20 6L9 17l-5-5\"/>", "call": "<path d=\"M22 16.9v3a2 2 0 01-2.2 2 19.8 19.8 0 01-8.6-3.1 19.5 19.5 0 01-6-6A19.8 19.8 0 012.1 4.2 2 2 0 014.1 2h3a2 2 0 012 1.7c.1 1 .4 1.9.7 2.8a2 2 0 01-.5 2.1L8 9.9a16 16 0 006 6l1.3-1.3a2 2 0 012.1-.4c.9.3 1.8.6 2.8.7a2 2 0 011.7 2z\"/>", "bug": "<path d=\"M9 7.1V6a3 3 0 016 0v1.1M12 20c-3.3 0-6-2.7-6-6v-3a4 4 0 014-4h4a4 4 0 014 4v3c0 3.3-2.7 6-6 6zM12 20v-9M6 13H2M22 13h-4M6.5 9C4.6 8.8 3 7.1 3 5M21 5c0 2.1-1.6 3.8-3.5 4M3 21c0-2.1 1.7-3.9 3.8-4M17.2 17c2.1.1 3.8 1.9 3.8 4\"/>", "bulb": "<path d=\"M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 006 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5M9 18h6M10 22h4\"/>", "ext": "<path d=\"M15 3h6v6M10 14L21 3M18 13v6a2 2 0 01-2 2H5a2 2 0 01-2-2V8a2 2 0 012-2h6\"/>", "image": "<rect x=\"3\" y=\"3\" width=\"18\" height=\"18\" rx=\"2\"/><circle cx=\"9\" cy=\"9\" r=\"2\"/><path d=\"M21 15l-3.1-3.1a2 2 0 00-2.8 0L6 21\"/>", "pause": "<rect x=\"6\" y=\"4\" width=\"4\" height=\"16\" rx=\"1\"/><rect x=\"14\" y=\"4\" width=\"4\" height=\"16\" rx=\"1\"/>", "stop": "<rect x=\"5\" y=\"5\" width=\"14\" height=\"14\" rx=\"2\"/>", "hand": "<path d=\"M18 11V6a2 2 0 00-4 0M14 10V4a2 2 0 00-4 0v2M10 10.5V6a2 2 0 00-4 0v8\"/><path d=\"M18 8a2 2 0 014 0v6a8 8 0 01-8 8h-2c-2.8 0-4.5-.9-5.9-2.4l-3.6-3.6a2 2 0 012.8-2.8L7 15\"/>", "star": "<path d=\"M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z\"/>", "point": "<path d=\"M14 10V9a2 2 0 00-4 0v1M10 9.5V4a2 2 0 00-4 0v10M18 11v-1a2 2 0 00-4 0\"/><path d=\"M18 11a2 2 0 014 0v3a8 8 0 01-8 8h-2c-2.8 0-4.5-.9-5.9-2.4l-3.6-3.6a2 2 0 012.8-2.8L7 15\"/>", "right": "<path d=\"M5 12h14M12 5l7 7-7 7\"/>"};
  const M = {"🛍️": ["shop", "Shop"], "🛍": ["shop", "Shop"], "🏠": ["home", "Start"], "↪️": ["forward", "Weiterleitung"], "↪": ["forward", "Weiterleitung"], "🚗": ["car", "Auto"], "🚌": ["bus", "Bus"], "🍻": ["beer", "TooDruck"], "🍺": ["beer", "Getränke"], "🪩": ["sparkles", "Party"], "🏆": ["trophy", "Bestenliste"], "📢": ["megaphone", "Nachricht an alle"], "📣": ["megaphone", "Nachricht an alle"], "💬": ["message", "Nachricht"], "📄": ["file", "Dokument"], "⚠️": ["alert", "Achtung"], "⚠": ["alert", "Achtung"], "🔔": ["bell", "Benachrichtigungen"], "🔕": ["bellOff", "Stumm"], "💶": ["money", "Kasse"], "📨": ["mail", "Senden"], "✉️": ["mail", "E-Mail"], "📬": ["mail", "Post"], "🎁": ["gift", "Geschenk"], "⬆️": ["up", "Nach oben"], "⬇️": ["down", "Nach unten"], "⬇": ["down", "Nach unten"], "👁️": ["eye", "Anzeigen"], "👁": ["eye", "Anzeigen"], "🙈": ["eyeOff", "Verbergen"], "📍": ["pin", "Ort"], "🔓": ["unlock", "Entsperren"], "🔒": ["lock", "Gesperrt"], "🚫": ["ban", "Gesperrt"], "🧹": ["eraser", "Aufräumen"], "🎓": ["cap", "Übungsmodus"], "👤": ["user", "Person"], "👥": ["users", "Personen"], "👪": ["users", "Familie"], "📷": ["camera", "Kamera"], "✏️": ["pencil", "Bearbeiten"], "✎": ["pencil", "Bearbeiten"], "📝": ["pencil", "Notiz"], "📋": ["clipboard", "Liste"], "🧾": ["receipt", "Rechnung"], "🔎": ["search", "Suchen"], "🔍": ["search", "Suchen"], "🔬": ["search", "Prüfen"], "🏁": ["flag", "Abschluss"], "🎲": ["dice", "Würfeln"], "❓": ["help", "Hilfe"], "🗑️": ["trash", "Löschen"], "🗑": ["trash", "Löschen"], "🌙": ["moon", "Nacht"], "☾": ["moon", "Dunkel"], "☀️": ["sun", "Hell"], "☀": ["sun", "Hell"], "🌓": ["half", "Darstellung"], "📅": ["cal", "Datum"], "🗓️": ["cal", "Datum"], "↻": ["refresh", "Aktualisieren"], "🔄": ["refresh", "Aktualisieren"], "🔁": ["refresh", "Wiederholen"], "⏳": ["hourglass", "Wartet"], "📥": ["inbox", "Eingang"], "🛡️": ["shield", "Schutz"], "🔦": ["torch", "Taschenlampe"], "🎛": ["sliders", "Einstellungen"], "🎛️": ["sliders", "Einstellungen"], "📦": ["package", "Lager"], "🧭": ["compass", "Tagesmodus"], "🛒": ["cart", "Einkauf"], "🧩": ["puzzle", "Funktionen"], "📂": ["folder", "Ordner"], "🗂️": ["folder", "Ordner"], "🗂": ["folder", "Ordner"], "☰": ["menu", "Menü"], "↩️": ["undo", "Rückgängig"], "↩": ["undo", "Rückgängig"], "👓": ["glasses", "Ansicht"], "♿": ["access", "Barrierefrei"], "🔊": ["volume", "Ton"], "⏰": ["clock", "Erinnerung"], "⏱": ["clock", "Zeit"], "🕒": ["clock", "Zeit"], "🕘": ["clock", "Verlauf"], "📊": ["chart", "Auswertung"], "⚙️": ["gear", "Einstellungen"], "⚙": ["gear", "Einstellungen"], "💾": ["save", "Backup"], "📱": ["phone", "Handy"], "📲": ["phone", "Handy"], "🛠️": ["wrench", "Werkzeug"], "🛠": ["wrench", "Werkzeug"], "🔧": ["wrench", "Werkzeug"], "❌": ["x", "Nein"], "✖": ["x", "Schließen"], "✅": ["check", "Erledigt"], "✔": ["check", "Erledigt"], "✔️": ["check", "Erledigt"], "📞": ["call", "Anrufen"], "🐞": ["bug", "Fehler"], "💡": ["bulb", "Idee"], "↗": ["ext", "Öffnen"], "↗️": ["ext", "Öffnen"], "🖼": ["image", "Bild"], "🖼️": ["image", "Bild"], "👀": ["eye", "Zeigen"], "🙋": ["hand", "Helfer"], "⭐": ["star", "Wunsch"], "✨": ["sparkles", "Vorschlag"], "👆": ["point", "Antippen"], "👉": ["right", "Hinweis"], "👇": ["down", "Hinweis"], "⏸": ["pause", "Pause"], "⏸️": ["pause", "Pause"], "⏹": ["stop", "Stopp"], "⏹️": ["stop", "Stopp"]};
  const keys = Object.keys(M).sort((a, b) => b.length - a.length);
  const SEL = 'button, a.b, a.btn, [role=button], [role=tab], h1, h2, h3, h4, summary, legend, label, .note, .tag, .chip, .hint, .warn, .msg-h, .tdh span, .fi, .co-badge, .badge, .cnthelp, .tabhint, .finrow';
  const NS = 'http://www.w3.org/2000/svg';
  function svg(k, solo) {
    const s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
    s.setAttribute('class', 'wi' + (solo ? ' solo' : '')); s.innerHTML = P[k]; return s;
  }
  function first(el) {
    const w = document.createTreeWalker(el, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    let n = w.nextNode();
    for (; n; n = w.nextNode()) {
      if (n.nodeType === 1) { const t = n.tagName; if (t === 'svg' || t === 'IMG' || t === 'CANVAS' || t === 'INPUT' || t === 'SELECT' || t === 'TEXTAREA') return null; continue; }
      if (n.nodeValue.trim()) return n;
    }
    return null;
  }
  function fix(el) {
    if (el.closest('[data-noi=""], svg')) return;
    const tn = first(el); if (!tn) return;
    const v = tn.nodeValue, lead = v.length - v.trimStart().length, rest = v.slice(lead);
    const k = keys.find(e => rest.startsWith(e)); if (!k) return;
    const no = el.closest('[data-noi]'); if (no && no.dataset.noi.includes(k.replace(/\uFE0F/g, ''))) return;
    let after = rest.slice(k.length); if (after.charCodeAt(0) === 0xFE0F) after = after.slice(1);
    if (after && !/^\s/.test(after)) return; /* Emoji mitten im Wort: lassen */
    const solo = !after.trim() && el.textContent.trim().replace(/\uFE0F/g, '') === k.replace(/\uFE0F/g, '');
    if (solo && (el.tagName === 'BUTTON' || el.getAttribute('role') === 'button') && !el.getAttribute('aria-label') && !el.title) el.setAttribute('aria-label', M[k][1]);
    tn.nodeValue = v.slice(0, lead) + after.replace(/^\s+/, '');
    tn.parentNode.insertBefore(svg(M[k][0], solo), tn);
  }
  function scan(root) {
    if (root.nodeType !== 1) return;
    if (root.matches(SEL)) fix(root);
    root.querySelectorAll(SEL).forEach(fix);
  }
  const pend = new Set();
  const run = () => { pend.forEach(n => { if (n.isConnected) { scan(n); const c = n.closest && n.closest(SEL); if (c && c !== n) fix(c); } }); pend.clear(); };
  new MutationObserver(rs => {
    rs.forEach(r => {
      if (r.type === 'characterData') { const p = r.target.parentElement; if (p) pend.add(p); }
      else { r.addedNodes.forEach(n => { if (n.nodeType === 1) pend.add(n); else if (n.nodeType === 3 && n.parentElement) pend.add(n.parentElement); }); }
    });
    if (pend.size) run();   // sofort, nicht erst im nächsten Bild: sonst blitzt bei jedem Neuzeichnen kurz das bunte Emoji auf
  }).observe(document.body, { childList: true, subtree: true, characterData: true });
  scan(document.body);
})();
})(window.WEX_CORE || {}); } catch (e) { try { console.warn('WexCore', e); } catch (_) {} }
try { (function (C) {
/* ---------- Weicher Menüwechsel ----------
   Tippen auf einen Menüpunkt: Inhalt blendet kurz aus (oben läuft eine dünne Ladeleiste),
   umschalten passiert unsichtbar (auch der Sprung nach oben), dann baut sich die neue Seite gestaffelt auf (Karte für Karte).
   Effekte „Aus“: sofort wie bisher. „Dezent“ oder „Bewegung reduzieren“: nur Überblenden. */
(function () {
  const M = C.menu || {}, BTN = M.btn || '#nav button[data-v]', MAIN = M.main || 'main', HOLD = 130;
  const R = document.documentElement;
  let mq = null; try { mq = matchMedia('(prefers-reduced-motion: reduce)'); } catch (e) {}
  const mode = () => R.classList.contains('fx-off') ? 'off' : (R.classList.contains('fx-low') || (mq && mq.matches)) ? 'fade' : 'full';
  const bar = document.createElement('div'); bar.id = 'vtBar'; bar.setAttribute('aria-hidden', 'true'); document.body.append(bar);
  let pass = false, timer = 0;
  const mains = () => [...document.querySelectorAll(MAIN)].filter(m => !m.hidden && m.getClientRects().length);
  function enter() {
    const m = mode();
    R.classList.remove('vt-out');
    bar.classList.remove('go'); bar.classList.add('done'); setTimeout(() => bar.classList.remove('done'), 420);
    mains().forEach(el => { if (m === 'full') cascade(el); else fadeIn(el); });
  }
  /* Neue Seite baut sich gestaffelt auf: sichtbare Karten gleiten nacheinander weich herein */
  const vis = el => !el.hidden && el.getClientRects().length && getComputedStyle(el).display !== 'none';
  function blocks(root, skip) {
    let list = [...root.children].filter(c => vis(c) && c !== skip && !/^(SCRIPT|STYLE|TEMPLATE)$/.test(c.tagName));
    for (let d = 0; d < 4 && list.length === 1 && list[0].children.length > 1 && list[0].getBoundingClientRect().height > innerHeight * .5; d++)
      list = [...list[0].children].filter(c => vis(c) && c !== skip);
    return list;
  }
  function stop(el) { try { el.getAnimations().forEach(a => { if (a.id === 'vt') a.cancel(); }); } catch (e) {} }
  function fadeIn(el) { stop(el); const a = el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: 'ease-out' }); a.id = 'vt'; }
  function cascade(root, skip) {
    const H = innerHeight; let i = 0;
    blocks(root, skip).forEach(b => {
      stop(b);
      const r = b.getBoundingClientRect(); if (r.bottom < 0 || r.top > H + 40) return;
      const a = b.animate([{ opacity: 0, transform: 'translateY(18px) scale(.985)' }, { opacity: 1, transform: 'none' }],
        { duration: 460, delay: Math.min(i++, 7) * 55, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'backwards' });
      a.id = 'vt';
    });
  }
  /* Unter-Reiter (ohne Ausblenden): Inhalt unter den Reitern baut sich neu auf */
  const SUB = M.sub || '';
  if (SUB) document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest(SUB); if (!b || b.disabled || mode() === 'off') return;
    const bar = b.parentElement, root = bar && bar.parentElement; if (!root) return;
    requestAnimationFrame(() => { if (mode() === 'full') cascade(root, bar); else { blocks(root, bar).forEach(fadeIn); } });
  });
  document.addEventListener('click', e => {
    if (pass) return;
    const b = e.target.closest && e.target.closest(BTN); if (!b || b.disabled) return;
    const again = b.classList.contains('on') || b.getAttribute('aria-current') === 'page';
    /* Aktiven Reiter nochmal antippen: erst weich nach oben scrollen; ist man schon oben, macht der Reiter wie bisher weiter (z. B. zurück zur Startseite des Bereichs) */
    if (again) { if (window.scrollY > 4) { e.stopImmediatePropagation(); e.preventDefault(); try { window.scrollTo({ top: 0, behavior: mode() === 'full' ? 'smooth' : 'auto' }); } catch (x) { window.scrollTo(0, 0); } } return; }
    if (mode() === 'off') return;
    e.stopImmediatePropagation(); e.preventDefault();
    clearTimeout(timer);
    /* Markierung sofort umsetzen, damit der Finger sofort eine Antwort sieht */
    b.parentElement && b.parentElement.querySelectorAll(':scope > button.on').forEach(x => x.classList.remove('on')); b.classList.add('on');
    R.classList.add('vt-out'); bar.classList.remove('done'); void bar.offsetWidth; bar.classList.add('go');
    timer = setTimeout(() => {
      const at = window.wexPos && wexPos.at; pass = true; try { /* Menü kann inzwischen neu gezeichnet sein: gleichen Knopf neu suchen */ (b.isConnected ? b : [...document.querySelectorAll(BTN)].find(x => b.dataset.v && x.dataset.v === b.dataset.v) || b).click(); } finally { pass = false; }
      if (!window.wexPos || wexPos.at === at) window.scrollTo(0, 0);   // außer die App hat gerade an die gemerkte Stelle zurückgesetzt
      requestAnimationFrame(() => requestAnimationFrame(enter));
    }, HOLD);
  }, true);
})();
})(window.WEX_CORE || {}); } catch (e) { try { console.warn('WexCore', e); } catch (_) {} }
try { (function (C) {
/* ---------- Login-Intro (Maske, Ta-dum) ----------
   Nach dem Anmelden: App-Icon schlägt zweimal (Trommelschlag), Lichtringe, Überschrift + Begrüßung,
   dann fliegt die Maske auf einen zu und die App erscheint. Antippen überspringt.
   Texte und An/Aus stellt der Super-Admin in der Admin-App ein (Firestore config/intro), hier zwischengespeichert. */
(function () {
  const ICON = (C.intro && C.intro.icon) || 'icon-512.png', KEY = 'wex_intro', F_ = ['on', 'title', 'greet', 'sub', 'drum'];
  const DEF = { on: true, title: 'Wexhainer', greet: 'Servus, {name}!', sub: 'Schön, dass du da bist.', drum: true };
  let ac = null, img = null;
  const cfg = () => { let c = {}; try { c = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) {} return Object.assign({}, DEF, c); };
  function store(d) { try { const o = {}; F_.forEach(k => { if (d && d[k] !== undefined && d[k] !== null) o[k] = d[k]; }); localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) {} }
  const calm = () => { const R = document.documentElement; let rm = false; try { rm = matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {} return rm || R.classList.contains('fx-off') || R.classList.contains('fx-low'); };
  const pre = () => { try { if (!img) { img = new Image(); img.src = ICON; } } catch (e) {} };
  // Im Tipp auf „Anmelden“ aufrufen: Ton freischalten (iPhone) und Icon vorladen
  function prime() {
    pre();
    try { const C = window.AudioContext || window.webkitAudioContext; if (!C) return; if (!ac) ac = new C(); if (ac.state === 'suspended') ac.resume(); const s = ac.createBufferSource(); s.buffer = ac.createBuffer(1, 1, 22050); s.connect(ac.destination); s.start(0); } catch (e) {}
  }
  // Trommelschlag: Kessel (Sinus mit fallender Tonhöhe) + Fell (kurzes Rauschen)
  function drum(at) {
    try {
      if (!ac) prime(); if (!ac) return;
      if (ac.state === 'suspended') ac.resume();
      const m = ac.createDynamicsCompressor(), v = ac.createGain(); v.gain.value = .9; m.connect(v).connect(ac.destination);
      const T0 = ac.currentTime + .02;
      const hit = (t, f0, f1, dur, vol, nz) => {
        [[1, 'sine'], [.5, 'triangle']].forEach(([mul, ty], k) => {
          const o = ac.createOscillator(), g = ac.createGain(); o.type = ty;
          o.frequency.setValueAtTime(f0 * mul, t); o.frequency.exponentialRampToValueAtTime(f1 * mul, t + dur * .7);
          g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol * (k ? .45 : 1), t + .006); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
          o.connect(g).connect(m); o.start(t); o.stop(t + dur + .05);
        });
        const len = Math.floor(ac.sampleRate * .07), b = ac.createBuffer(1, len, ac.sampleRate), d = b.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
        const n = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); n.buffer = b; f.type = 'bandpass'; f.frequency.value = nz; f.Q.value = .8; g.gain.value = vol * .5;
        n.connect(f).connect(g).connect(m); n.start(t);
      };
      hit(T0 + at[0], 190, 75, .38, .75, 2200);   // „Ta“
      hit(T0 + at[1], 150, 42, 1.1, 1, 1400);     // „Dum“
    } catch (e) {}
  }
  const first = n => String(n || '').trim().split(/\s+/)[0] || '';
  const greetTxt = (g, n) => n ? String(g).split('{name}').join(n) : String(g).replace(/,?\s*\{name\}/g, '').replace(/\s+([!?.])/g, '$1');
  /* o: { name(), ready(), load() → Promise<Daten|null>, quiet(), preview, cfg } – gibt false zurück, wenn nichts gezeigt wird */
  function play(o) {
    o = o || {};
    let c = o.cfg ? Object.assign({}, DEF, o.cfg) : cfg();
    if (!o.preview && (calm() || c.on === false || !document.body)) return false;
    if (document.getElementById('wexIntro')) return true;
    const ts = performance.now(), Y = 'top:42%'; let t0 = 0;   // ts = geöffnet, t0 = Animation läuft (erst wenn das Logo fertig geladen ist)
    const el = document.createElement('div'); el.id = 'wexIntro'; el.setAttribute('role', 'status'); el.setAttribute('aria-label', 'Willkommen');
    el.style.cssText = 'position:fixed;inset:0;z-index:100000;overflow:hidden;cursor:pointer;-webkit-tap-highlight-color:transparent;background:radial-gradient(circle at 50% 42%,#2a2410,#0d0d0d 62%)';
    const ring = d => '<div class="ir" style="position:absolute;inset:0;border-radius:40px;border:3px solid #f5c400;opacity:0"></div>';
    el.innerHTML = '<div class="ib" style="position:absolute;left:50%;' + Y + ';width:156px;height:156px;margin:-78px 0 0 -78px">' + ring() + ring() +
      '<div class="i0" style="position:absolute;inset:0"><div class="i1" style="position:absolute;inset:0;opacity:0"><div class="i2" style="position:absolute;inset:0">' +
      '<img src="' + ICON + '" alt="" style="width:156px;height:156px;border-radius:36px;display:block;box-shadow:0 0 60px rgba(245,196,0,.45)"></div></div></div></div>' +
      '<div class="it" style="position:absolute;left:0;right:0;top:calc(42% + 100px);text-align:center;padding:0 20px;font:700 40px/1.05 Oswald,\'Arial Narrow\',system-ui,sans-serif;letter-spacing:.02em;color:#f5c400;text-shadow:0 0 22px rgba(245,196,0,.45);opacity:0"></div>' +
      '<div class="ig" style="position:absolute;left:0;right:0;top:calc(42% + 152px);text-align:center;padding:0 20px;opacity:0"><div class="ig1" style="font:600 22px/1.2 system-ui,-apple-system,sans-serif;color:#fff"></div><div class="ig2" style="font:400 15px/1.3 system-ui,-apple-system,sans-serif;color:#d8d2bf;margin-top:4px"></div></div>' +
      '<div class="if" style="position:absolute;inset:0;background:#fff6c8;opacity:0;pointer-events:none"></div>';
    document.body.appendChild(el);
    const q = s => el.querySelector(s), A = (s, kf, op) => { const n = typeof s === 'string' ? q(s) : s; try { return n.animate(kf, op); } catch (e) { return null; } };
    const nm = () => { try { return first(o.name && o.name()); } catch (e) { return ''; } };
    const fill = () => { q('.it').textContent = c.title || ''; q('.ig1').textContent = greetTxt(c.greet || '', nm()); q('.ig2').textContent = c.sub || ''; };
    fill();
    if (!o.preview && o.load) { try { Promise.resolve(o.load()).then(d => { if (d) { store(d); if (!t0 || performance.now() - t0 < 1250) { c = Object.assign({}, DEF, d); fill(); } } }).catch(() => {}); } catch (e) {} }
    let quiet = false; try { quiet = !!(o.quiet && o.quiet()); } catch (e) {}
    let done = false, pulse = null, wt = 0;
    const run = () => {
    if (t0 || done) return; t0 = performance.now();
    if (c.drum !== false && !quiet) drum([.95, 1.29]);
    A('.i1', [{ opacity: 0, transform: 'scale(.3)' }, { opacity: 1, transform: 'none' }], { duration: 550, delay: 200, easing: 'cubic-bezier(.2,1.4,.4,1)', fill: 'forwards' });
    const beat = [{ transform: 'none' }, { transform: 'scale(1.15)', offset: .3 }, { transform: 'scale(.97)', offset: .6 }, { transform: 'none' }];
    A('.i2', beat, { duration: 340, delay: 950 }); A('.i2', beat, { duration: 380, delay: 1290 });
    el.querySelectorAll('.ir').forEach((r, i) => A(r, [{ opacity: .9, transform: 'scale(.7)' }, { opacity: 0, transform: 'scale(2.15)' }], { duration: 900, delay: i ? 1290 : 950, easing: 'ease-out' }));
    try { if (navigator.vibrate && !quiet) setTimeout(() => navigator.vibrate([18, 300, 30]), 950); } catch (e) {}
    A('.it', [{ opacity: 0, transform: 'scale(.7)', filter: 'blur(4px)' }, { opacity: 1, transform: 'none', filter: 'none' }], { duration: 500, delay: 1290, easing: 'cubic-bezier(.2,1.3,.4,1)', fill: 'forwards' });
    A('.ig', [{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 500, delay: 1600, fill: 'forwards' });
    // Weiter, sobald die App bereit ist (frühestens nach 2,3 s, spätestens nach 9 s); solange pulsiert die Maske leicht
    wt = setInterval(() => {
      const t = performance.now() - t0; let ok = true; try { ok = o.preview || !o.ready || !!o.ready(); } catch (e) {}
      if ((ok && t >= 2300) || t > 9000) finish(false);
      else if (t >= 2300 && !pulse) pulse = A('.i2', [{ transform: 'none' }, { transform: 'scale(1.05)' }], { duration: 700, iterations: Infinity, direction: 'alternate', easing: 'ease-in-out' });
    }, 100);
    };
    const nt = setInterval(fill, 300);
    const finish = fast => {
      if (done) return; done = true; clearInterval(nt); clearInterval(wt); if (pulse) pulse.cancel(); fill();
      const d = fast ? 380 : 750;
      A('.i0', [{ transform: 'none', opacity: 1, filter: 'none' }, { transform: 'scale(12)', opacity: 0, filter: 'blur(4px)' }], { duration: d, easing: 'cubic-bezier(.6,0,.9,.4)', fill: 'forwards' });
      A('.it', [{ opacity: 1 }, { opacity: 0, transform: 'translateY(-14px)' }], { duration: d * .6, fill: 'forwards' }); A('.ig', [{ opacity: 1 }, { opacity: 0, transform: 'translateY(-10px)' }], { duration: d * .6, fill: 'forwards' });
      A('.if', [{ opacity: 0 }, { opacity: .9, offset: .3 }, { opacity: 0 }], { duration: 600, delay: d * .45 });
      const out = A(el, [{ opacity: 1 }, { opacity: 0 }], { duration: 420, delay: d * .55, fill: 'forwards' });
      setTimeout(() => el.remove(), d * .55 + 460); if (out) out.onfinish = () => el.remove();
    };
    // Erst starten, wenn das Logo vollständig geladen und entschlüsselt ist; bei schlechtem Netz nach 1,5 s trotzdem
    setTimeout(run, 1500);
    try { q('.i2 img').decode().then(run, () => {}); } catch (e) { run(); }
    el.addEventListener('click', () => { if (performance.now() - ts > 400) finish(true); });
    return true;
  }
  /* Beim Öffnen der App (schon angemeldet): Intro einmal pro Sitzung. Nicht in WexApps eingebettet (dort spielt es WexApps selbst),
     nicht nach Neuladen wegen Update (sessionStorage überlebt das Neuladen, aber nicht das Schließen der App). */
  function auto(o) {
    try { if (window.WEX_EMBED || sessionStorage.getItem('wex_intro_s')) return false; sessionStorage.setItem('wex_intro_s', '1'); } catch (e) { return false; }
    // Das Intro bleibt stehen, bis die Seite darunter fertig aufgebaut ist (wexSettle), sonst springt sie danach noch
    const rd = o.ready, st = window.wexSettle ? wexSettle(document) : null; let t1 = 0;
    return play(st ? Object.assign({}, o, { ready: () => { if (rd && !rd()) return false; t1 = t1 || Date.now(); return st() || Date.now() - t1 > 3500; } }) : o);
  }
  // Logo schon beim Laden der App holen, wenn das Intro gleich kommen kann
  try { if (!window.WEX_EMBED && !sessionStorage.getItem('wex_intro_s') && !calm() && cfg().on !== false) pre(); } catch (e) {}
  window.wexIntro = { prime, play, auto, store, cfg, DEF };
})();
})(window.WEX_CORE || {}); } catch (e) { try { console.warn('WexCore', e); } catch (_) {} }
try { (function (C) {
/* ---------- Gesten: Rand-Wischen zurück, Runterziehen lädt neu ----------
   Zurück: Auf Unterseiten (sichtbarer Zurück-Knopf .kback) vom linken Rand nach rechts wischen. Die Seite klebt am Finger,
   ab gut einem Drittel oder mit Schwung geht es zurück, sonst federt sie zurück.
   Neu laden: Ganz oben nach unten ziehen, eine Wespe erscheint und dreht sich; loslassen über der Schwelle lädt die App neu
   (prüft dabei auf eine neue Version). Damit das nicht aus Versehen passiert: nur gerade nach unten (wer zur Seite abweicht, bricht ab),
   nur wenn die Seite schon kurz ruhig oben stand, und unten kurz halten (ein schneller Wisch lädt nicht neu). Nicht in Fenstern, Eingabefeldern, Karten oder Spielen. */
(function () {
  const G = C.gest || {}, MAIN = G.main || 'main', BACK = G.back !== undefined ? G.back : '.kback', EDGE = 26, PULL = 72, WAY = 140, HOLD = 220, REST = 400;   // WAY: Weg des Fingers, HOLD: so lange über der Schwelle, REST: Ruhe oben (ms)
  const AF = () => window.wexAF, R = document.documentElement;
  const md = () => AF() ? AF().mode() : 'full';
  const vis = el => !!el && !el.hidden && el.offsetParent !== null;
  const main = () => [...document.querySelectorAll(MAIN)].find(vis);
  const open = () => { try { return [...document.querySelectorAll('#egg, #modal, #ovl, .modal, #wexIntro, #introEd, #wspTest, #drawer.open, .fbov, .toppan > .card')].some(e => !e.hidden && e.getClientRects().length && getComputedStyle(e).display !== 'none' && getComputedStyle(e).visibility !== 'hidden'); } catch (e) { return false; } };
  const noGest = el => !!(el.closest && el.closest('input, textarea, select, [contenteditable], canvas, video, iframe, .leaflet-container, .maplibregl-map, [data-nogest]'));
  const scrolledUp = el => { for (; el && el !== document.body && el !== R; el = el.parentElement) { if (el.scrollTop > 0 && /(auto|scroll)/.test(getComputedStyle(el).overflowY)) return true; } return false; };
  try { R.style.overscrollBehaviorY = 'contain'; } catch (e) {}   // eingebautes Runterziehen von Chrome aus, damit nur unseres greift
  let t = null, ind = null, moved = 0;
  window.wexPull = true;   // wex-base.js lässt seine einfache Fassung dann aus
  addEventListener('scroll', () => { moved = Date.now(); }, { passive: true });
  function indicator() {
    if (ind) return ind;
    ind = document.createElement('div'); ind.setAttribute('aria-hidden', 'true');
    ind.style.cssText = 'position:fixed;left:50%;top:0;z-index:80;width:44px;height:44px;margin-left:-22px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:var(--card,var(--white,#fff));box-shadow:0 4px 14px rgba(0,0,0,.25);opacity:0;pointer-events:none';
    try { ind.innerHTML = window.wexEgg ? wexEgg.wsp('fly', false, 34) : ''; } catch (e) {}
    document.body.appendChild(ind); return ind;
  }
  addEventListener('touchstart', e => {
    t = null; if (e.touches.length !== 1 || open() || noGest(e.target) || (window.wexDrag && wexDrag(e.target))) return;
    const x = e.touches[0].clientX, y = e.touches[0].clientY;
    if (x <= EDGE && BACK) {   // Zurück vom Rand
      const b = [...document.querySelectorAll(BACK)].find(vis), m = main();
      if (b && m) { e.stopPropagation(); t = { k: 'back', b, m, x, y, mode: '', dx: 0, tr: AF() ? AF().tracker() : null }; if (t.tr) t.tr.add(x, e.timeStamp); return; }
    }
    if (window.scrollY <= 0 && Date.now() - moved > REST && !scrolledUp(e.target)) { const m = main(); if (m) t = { k: 'pull', m, x, y, mode: '', dy: 0 }; }
  }, { capture: true, passive: true });
  addEventListener('touchmove', e => {
    if (!t || t.mode === 'v') return;
    const x = e.touches[0].clientX, y = e.touches[0].clientY, dx = x - t.x, dy = y - t.y;
    if (!t.mode) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      if (t.k === 'back') t.mode = dx > 0 && Math.abs(dx) > Math.abs(dy) * 1.2 ? 'h' : 'v';
      else t.mode = dy > 0 && Math.abs(dy) > Math.abs(dx) * 2.2 && window.scrollY <= 0 ? 'p' : 'v';
      if (t.mode === 'v') { t = null; return; }
      t.m.style.willChange = 'transform';
      if (t.k === 'back') { R.style.overflowX = 'clip'; t.m.style.boxShadow = '-10px 0 24px rgba(0,0,0,.16)'; }
    }
    if (t.k === 'pull' && Math.abs(dx) > Math.max(24, dy * .5)) { const c = t; t = null; drop(c); return; }   // doch zur Seite: abbrechen
    if (e.cancelable) e.preventDefault(); e.stopPropagation();
    if (t.k === 'back') {
      if (t.tr) t.tr.add(x, e.timeStamp);
      t.dx = dx > 0 ? dx : (AF() ? AF().rubber(dx, 0, 30) : 0);
      t.m.style.transform = 'translateX(' + t.dx + 'px)';
    } else {
      t.dy = dy > 0 ? (AF() ? AF().rubber(dy * .8, 40, 110) : Math.min(140, dy * .5)) : 0;   // federt, zieht sich wie Gummi
      if (!t.B) t.B = below(t.m);
      [t.m, ...t.B].forEach(n => { n.style.transform = 'translateY(' + t.dy + 'px)'; });
      const i = indicator(), top = Math.max(0, t.m.getBoundingClientRect().top - t.dy), p = Math.min(1, Math.max(0, dy) / WAY);
      i.style.top = (top + t.dy / 2 - 22) + 'px'; i.style.opacity = p; i.style.transform = 'rotate(' + (t.dy * 3) + 'deg) scale(' + (.6 + .4 * p) + ')';
      if (p >= 1 && !t.armed) { t.armed = Date.now(); try { if (navigator.vibrate) navigator.vibrate(10); } catch (er) {} }
      if (p < 1) t.armed = 0;
    }
  }, { capture: true, passive: false });
  // Was unter dem Inhalt steht (Kontakt & Feedback, Versionszeile), geht beim Runterziehen mit, sonst überlappt es
  const below = m => {
    const L = []; for (let p = m; p && p !== document.body; p = p.parentElement) for (let n = p.nextElementSibling; n; n = n.nextElementSibling) {
      if (!n.offsetHeight) continue; const s = getComputedStyle(n).position; if (s === 'static' || s === 'relative') L.push(n);
    } return L;
  };
  const clean = m => { m.style.transform = ''; m.style.boxShadow = ''; m.style.willChange = ''; R.style.overflowX = ''; };
  const drop = c => {   // Ziehen ohne Neuladen beenden: Seite federt zurück
    [c.m, ...(c.B || [])].forEach(n => { if (md() !== 'off' && c.dy) AF().spring(n, { transform: 'translateY(' + c.dy + 'px)' }, { transform: 'none' }, { response: .32 }); clean(n); }); indicator().style.opacity = 0;
  };
  function end(e) {
    if (!t || !t.mode || t.mode === 'v') { t = null; return; }
    const c = t; t = null;
    if (c.k === 'back') {
      const w = innerWidth, v = c.tr ? c.tr.v() : 0, ok = c.dx > w * .35 || (v > .35 && c.dx > 40);
      if (!ok || md() === 'off') {
        if (!ok && md() !== 'off' && c.dx) { const a = AF().spring(c.m, { transform: 'translateX(' + c.dx + 'px)' }, { transform: 'none' }, { v: -v, dist: Math.abs(c.dx), response: .34 }); clean(c.m); if (a) a.onfinish = () => clean(c.m); }
        else clean(c.m);
        if (ok) c.b.click(); return;
      }
      clean(c.m);
      const out = AF().spring(c.m, { transform: 'translateX(' + c.dx + 'px)' }, { transform: 'translateX(' + w + 'px)', opacity: .5 }, { v, dist: Math.max(1, w - c.dx), damping: 1, response: .26, fill: 'forwards' });
      const fin = () => { try { out.cancel(); } catch (e) {} c.b.click(); try { AF().spring(c.m, { transform: 'translateX(' + (-w * .25) + 'px)', opacity: .5 }, { transform: 'none', opacity: 1 }, { response: .36 }); } catch (e) {} };
      if (out) out.onfinish = fin; else fin();
      return;
    }
    // Runterziehen
    const i = indicator();
    if (!c.armed || Date.now() - c.armed < HOLD || (e && e.type === 'touchcancel')) { drop(c); return; }
    [c.m, ...(c.B || [])].forEach(n => { n.style.transition = 'transform .25s cubic-bezier(.22,1,.36,1)'; n.style.transform = 'translateY(' + (PULL * .75) + 'px)'; });
    try { i.animate([{ transform: 'rotate(0deg)' }, { transform: 'rotate(360deg)' }], { duration: 700, iterations: Infinity }); } catch (e) {}
    try { if (navigator.vibrate) navigator.vibrate(18); } catch (e) {}
    let done = false; const reload = () => { if (done) return; done = true; location.reload(); };
    try { if (navigator.serviceWorker && navigator.serviceWorker.getRegistration) navigator.serviceWorker.getRegistration().then(r => r && r.update && r.update()).catch(() => {}).finally(() => setTimeout(reload, 450)); else setTimeout(reload, 450); } catch (e) { setTimeout(reload, 450); }
    setTimeout(reload, 2500);
  }
  addEventListener('touchend', end, { capture: true, passive: true }); addEventListener('touchcancel', end, { capture: true, passive: true });
})();
})(window.WEX_CORE || {}); } catch (e) { try { console.warn('WexCore', e); } catch (_) {} }

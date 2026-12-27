/* Übungsmodus: Hinweiskarte über der echten App (gleiches Aussehen wie in der Strichliste).
   Ein Schritt: { t Titel, say Text (HTML), ok() erfüllt?, hl [Selektor oder Funktion → Element] nächster Knopf, act() → { label, fn } Simulation, once() beim ersten Anzeigen, tick() laufend } */
import * as store from './store.js';
const $ = s => document.querySelector(s);
const shown = e => !!e && (e.checkVisibility ? e.checkVisibility({ visibilityProperty: true }) : e.offsetHeight > 0) && !e.closest('#coach');
const first = s => [...document.querySelectorAll(s)].find(shown) || null;
const vis = s => !!first(s);
const OV = '#modal,#ps,#ovl,#fbOv,#dlg,.fbov';
const overlay = () => vis(OV);
export async function start() {
  const g = await store.guide; await store.ready;
  const api = Object.assign({ $, first, vis, shown, overlay }, store), T = g.tracks(api), tr = T[window.__DEMO];
  if (!tr) return wexDemo.exit();
  const KEY = 'demo_' + window.__DEMOK + ':__i';
  let i = Math.min(+sessionStorage.getItem(KEY) || 0, tr.steps.length - 1), mini = false, hlEl = null, lastHl = null, hint = '', since = Date.now(), auto = false, actHl = false, seen = -1, sig = '';
  const css = document.createElement('style');
  css.textContent = '#coach{position:fixed;left:12px;right:12px;bottom:calc(var(--conb,0px) + 8px + env(safe-area-inset-bottom,0px));max-width:616px;margin:0 auto;z-index:1200;background:var(--white,var(--card,#fff));color:var(--ink,#111);border:1.5px solid var(--line,#ccc);border-top:4px solid var(--wy,#f5c000);border-radius:16px;box-shadow:0 10px 30px rgba(0,0,0,.4);padding:10px 14px 12px;font-size:.93rem;line-height:1.4;text-align:left}' +
    '#coach.up{bottom:auto;top:calc(var(--vvt,0px) + 6px + env(safe-area-inset-top,0px))}html.wexpc #coach{left:auto;right:18px;width:400px;margin:0}' +
    '#coach .co-top{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:4px}#coach .co-badge{font-size:.72rem;font-weight:800;background:var(--wy,#f5c000);color:#141414;border-radius:999px;padding:3px 9px;white-space:nowrap}#coach .co-n{font-size:.76rem;color:var(--mu,#666);white-space:nowrap}' +
    '#coach h4{font-size:1rem;margin:2px 0;color:inherit}#coach .co-say{max-height:26vh;overflow:auto}#coach .co-nav{display:flex;gap:8px;justify-content:space-between;margin-top:8px;flex-wrap:wrap}#coach .co-act{margin-top:8px}' +
    '#coach button{font:700 .92rem/1.2 inherit;font-family:inherit;min-height:44px;padding:10px 14px;border-radius:12px;border:1.5px solid var(--line,#ccc);background:transparent;color:inherit;cursor:pointer;margin:0;width:auto}#coach button.sm{min-height:36px;padding:6px 11px;font-size:.82rem}#coach button:disabled{opacity:.45;cursor:default}#coach button.pri{background:var(--wy,#f5c000);border-color:var(--wy,#f5c000);color:#141414}' +
    '.co-hl{outline:3px solid #f5c000 !important;outline-offset:2px;animation:coPulse 1.4s ease-in-out infinite}@keyframes coPulse{50%{outline-color:#e07a00}}@media (prefers-reduced-motion:reduce){.co-hl{animation:none}}' +
    '#coachSpot{position:fixed;z-index:1190;pointer-events:none;border-radius:14px;box-shadow:0 0 0 100vmax rgba(0,0,0,.62);outline:4px solid #f5c000}#coachSpot b{position:absolute;left:50%;transform:translateX(-50%);white-space:nowrap;background:#f5c000;color:#141414;border-radius:999px;padding:5px 12px;font-size:.85rem}' +
    'html.co-ov .modal{padding-top:calc(var(--coh,0px) + 6px)!important;padding-bottom:10px!important}html.co-ov .ps{padding-top:calc(var(--coh,0px) + 6px)!important}html.co-ov .ps>div{max-height:100%!important}html.co-ov .modal .card{max-height:calc(100dvh - var(--coh,0px) - 20px)!important;overflow:auto}html.wexpc:has(#cFoot) #coach{bottom:96px}#ohFab,.wfx-top{display:none!important}html:not(.wexpc):not(.inchat):not(.co-ov) #toast{bottom:calc(var(--conb,0px) + var(--coh,0px) + 14px + env(safe-area-inset-bottom,0px))!important}#toast{z-index:1250!important}html.inchat #coach{left:8px;right:8px}html.inchat .chat{box-sizing:border-box;padding-top:var(--coh,0px)}';
  document.head.append(css);
  const box = document.createElement('section'); box.id = 'coach'; box.setAttribute('aria-label', 'Übung'); box.dataset.noswipe = '1'; document.body.append(box);
  const R = document.documentElement;
  const find = st => { let el = null; (st.hl || []).some(h => { const e = typeof h === 'function' ? h() : first(h); if (shown(e)) el = e; return !!el; }); return el; };
  const typing = () => { const a = document.activeElement; return !!a && /^(INPUT|TEXTAREA)$/.test(a.tagName) && !/^(checkbox|radio|button|file)$/.test(a.type) && matchMedia('(pointer:coarse)').matches; };
  // Karte oben und nur mit Titel, wenn ein Fenster offen ist oder die Bildschirmtastatur Platz braucht
  const low = () => overlay() || typing();
  function render() {
    const st = tr.steps[i], ok = !!st.ok(), a = st.act && !ok ? st.act() : null, lo = low(), end = i === tr.steps.length - 1;
    box.classList.toggle('up', lo || R.classList.contains('inchat'));
    box.innerHTML = '<div class="co-top"><span class="co-badge">🎓 ÜBUNG</span><span class="co-n">Schritt ' + (i + 1) + '/' + tr.steps.length + '</span><span style="display:flex;gap:6px"><button type="button" class="sm" data-co="min" aria-label="' + (mini ? 'Hinweis aufklappen' : 'Hinweis zuklappen') + '">' + (mini ? '▲' : '▼') + '</button><button type="button" class="sm" data-co="exit">Beenden</button></span></div>' +
      '<h4>' + st.t + (ok ? ' ✓' : '') + '</h4>' + (lo && !ok ? (st.low ? '<div class="co-say">' + st.low + '</div>' : '') : mini || lo ? '' : '<div class="co-say">' + st.say + '</div>' + (a ? '<div class="co-act"><button type="button" class="' + (actHl ? 'co-hl' : '') + '" data-co="act">' + a.label + '</button></div>' : '') +
        (ok ? '' : '<div class="co-act"><button type="button" data-co="help">👀 Zeig mir, wo ich tippen soll</button></div>' + (hint ? '<div style="margin-top:6px">' + hint + '</div>' : ''))) +
      (lo && !ok ? '' : '<div class="co-nav"><button type="button" data-co="prev"' + (i ? '' : ' disabled') + '>◀ Zurück</button><button type="button" class="' + (ok ? 'pri' : '') + '" data-co="' + (end ? 'exit' : 'next') + '"' + (ok ? '' : ' disabled') + '>' + (end ? 'Übung beenden' : 'Weiter ▶') + '</button></div>');
  }
  const free = () => { const r = box.getBoundingClientRect(), up = box.classList.contains('up'); let top = 0; const h = $('header.top, #wbar:not([hidden])'); if (h && /sticky|fixed/.test(getComputedStyle(h).position)) top = Math.max(0, h.getBoundingClientRect().bottom); return up ? [r.bottom + 8, innerHeight - 8] : R.classList.contains('wexpc') ? [top + 8, innerHeight - 8] : [top + 8, r.top - 8]; };
  function toView(el) { if (overlay()) return el.scrollIntoView({ block: 'nearest' }); const [a, b] = free(), r = el.getBoundingClientRect(); if (b - a < 40 || (r.top >= a && r.bottom <= b)) return; scrollBy({ top: r.height >= b - a ? r.top - a : r.top + r.height / 2 - (a + b) / 2, behavior: 'smooth' }); }
  let spot = null, spotT = 0, spotH = 0;
  const hideSpot = () => { if (spot) spot.remove(); spot = null; clearInterval(spotT); clearTimeout(spotH); };
  function showSpot() {
    hideSpot(); const st = tr.steps[i], el = find(st); sig = '';
    if (!el) { if (st.act) { actHl = true; hint = '👆 Tippe hier in der Karte auf <b>' + st.act().label + '</b>.'; } else hint = 'Der Knopf ist gerade nicht zu sehen. Scrolle ein Stück oder schließe ein offenes Fenster.'; return tick(); }
    hint = ''; toView(el); spot = document.createElement('div'); spot.id = 'coachSpot'; spot.innerHTML = '<b>👆 Hier tippen</b>'; document.body.append(spot);
    const place = () => { const e = find(tr.steps[i]); if (!spot || !e) return hideSpot(); const r = e.getBoundingClientRect(); spot.style.cssText = 'left:' + (r.left - 6) + 'px;top:' + (r.top - 6) + 'px;width:' + (r.width + 12) + 'px;height:' + (r.height + 12) + 'px'; spot.firstChild.style.top = r.top - free()[0] > 44 ? '-40px' : 'calc(100% + 8px)'; };
    place(); spotT = setInterval(place, 150); spotH = setTimeout(hideSpot, 9000);
  }
  document.addEventListener('click', e => { if (spot && !(e.target.closest && e.target.closest('#coach'))) hideSpot(); }, true);
  function tick() {
    const st = tr.steps[i]; if (seen !== i) { seen = i; if (st.once) st.once(); } if (st.tick) st.tick();
    const ok = !!st.ok(), s = [i, ok, st.act && !ok ? st.act().label : '', mini, low(), R.classList.contains('inchat')].join('|');
    if (s !== sig) { sig = s; render(); }
    const el = ok ? null : find(st);
    if (el !== hlEl) { if (hlEl) hlEl.classList.remove('co-hl'); hlEl = el; if (el && el !== lastHl) { lastHl = el; toView(el); } }
    if (el && !el.classList.contains('co-hl')) el.classList.add('co-hl');
    R.classList.toggle('co-ov', overlay());
    const nv = $('#nav'), nr = nv && shown(nv) && getComputedStyle(nv).position === 'fixed' ? nv.getBoundingClientRect() : null;
    R.style.setProperty('--conb', (nr && nr.width > nr.height && nr.bottom > innerHeight - 40 ? Math.round(innerHeight - nr.top) : 0) + 'px');
    const h = box.offsetHeight + 16; R.style.setProperty('--coh', h + 'px'); const pb = box.classList.contains('up') || R.classList.contains('wexpc') ? '' : (h + (nr ? nr.height : 0)) + 'px'; if (document.body.style.paddingBottom !== pb) document.body.style.paddingBottom = pb;
    if (!ok && !auto && Date.now() - since > 25000 && !low()) { auto = true; showSpot(); }
  }
  const goto = n => { i = n; lastHl = null; since = Date.now(); auto = false; hint = ''; actHl = false; hideSpot(); };
  box.addEventListener('click', e => {
    e.stopPropagation(); const b = e.target.closest('[data-co]'); if (!b || b.disabled) return; const k = b.dataset.co, st = tr.steps[i];
    if (k === 'exit') return wexDemo.exit(); if (k === 'help') return showSpot();
    if (k === 'min') mini = !mini; else if (k === 'prev' && i) goto(i - 1); else if (k === 'next' && st.ok() && i < tr.steps.length - 1) goto(i + 1); else if (k === 'act' && st.act) { actHl = false; hint = ''; st.act().fn(); }
    sessionStorage.setItem(KEY, i); sig = ''; tick();
  });
  setInterval(tick, 300); tick();
}

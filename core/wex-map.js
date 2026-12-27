/* WexKarte – Ort auf einer Karte wählen. Wird erst beim Öffnen geladen: <script src="/wexhainis-stundentracker/core/wex-map.js">, dann
   wexMap.pick({ title, q, near, cur, done })   q = Vorschlag fürs Suchfeld, near/cur = { la, lo } (Startpunkt / schon gewählter Punkt),
                                                done({ la, lo, n, town, r }) mit n = Adresse als Text ('' = keine gefunden)
   Karte: Leaflet (core/leaflet, BSD-2), Kacheln und Adressen direkt von OpenStreetMap, kostenlos. Regeln dort unbedingt einhalten:
   https://operations.osmfoundation.org/policies/tiles/ und …/nominatim/ : Quelle sichtbar auf der Karte, Referer nicht unterdrücken,
   nichts vorab oder für offline laden, höchstens 1 Anfrage pro Sekunde, KEINE Suche schon beim Tippen (nur auf Knopfdruck). */
window.wexMap = window.wexMap || (function () {
  const TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', GEO = 'https://nominatim.openstreetmap.org/', BASE = '/wexhainis-stundentracker/core/leaflet/';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]), r5 = x => Math.round(x * 1e5) / 1e5;
  let lib = null; const mem = new Map(); let last = 0, chain = Promise.resolve();
  const load = () => lib || (lib = Promise.all([
    new Promise((ok, no) => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = BASE + 'leaflet.css'; l.onload = ok; l.onerror = no; document.head.append(l); }),
    new Promise((ok, no) => { const s = document.createElement('script'); s.src = BASE + 'leaflet.js'; s.onload = ok; s.onerror = no; document.head.append(s); })]).catch(e => { lib = null; throw e; }));
  // Anfragen nacheinander, mindestens 1,1 s Abstand; gleiche Anfrage nur einmal
  function ask(path, alive) {
    if (mem.has(path)) return Promise.resolve(mem.get(path));
    const p = chain.then(async () => {
      if (alive && !alive()) return null; const w = last + 1100 - Date.now(); if (w > 0) await new Promise(r => setTimeout(r, w)); if (alive && !alive()) return null; last = Date.now();
      const c = new AbortController(), t = setTimeout(() => c.abort(), 12000);
      try { const r = await fetch(GEO + path, { signal: c.signal, credentials: 'omit' }); if (!r.ok) throw new Error('HTTP ' + r.status); const j = await r.json(); mem.set(path, j); return j; } finally { clearTimeout(t); }
    }); chain = p.catch(() => {}); return p;
  }
  // Antwort → { la, lo, n: „Festhalle, Musterstraße 5, 12345 Musterstadt“, town, r: Landkreis }
  function mk(x) {
    const a = x.address || {}, town = a.city || a.town || a.village || a.municipality || a.hamlet || '', road = [a.road || a.pedestrian || a.square || '', a.house_number || ''].filter(Boolean).join(' '), name = x.name && x.name !== a.road && x.name !== town ? x.name : '';
    const L = [name, road, [a.postcode && (road || name) ? a.postcode : '', town].filter(Boolean).join(' ')].filter(Boolean); let n = L.join(', '); if (n.length > 80 && name && road) n = [name, L[2]].filter(Boolean).join(', ');
    return { la: r5(+x.lat), lo: r5(+x.lon), n: n.slice(0, 80), town: town.slice(0, 60), r: String(a.county || a.state || '').replace(/^Landkreis /, '').slice(0, 80) };
  }
  async function pick(o) {
    if (window.__DEMO) return o.done({ la: 1, lo: 1, n: 'Festhalle, Musterstadt', town: 'Musterstadt', r: '' });
    const back = document.activeElement, m = document.createElement('div'); m.className = 'wmp'; let map = null, mark = null, sel = null, seq = 0, on = true, H = [];
    m.innerHTML = '<div class="wmb" role="dialog" aria-modal="true" aria-label="' + esc(o.title || 'Ort auf der Karte wählen') + '"><h3>' + esc(o.title || 'Ort auf der Karte wählen') + '</h3><form><input type="search" placeholder="Ort, Halle oder Straße" aria-label="Ort, Halle oder Straße suchen" maxlength="120" autocomplete="off" enterkeyhint="search"><button class="btn sec sm">Suchen</button></form>' +
      '<div class="wml" aria-live="polite"></div><div class="wmm" role="application" aria-label="Karte. Tippen setzt den Punkt."></div><p class="wms" aria-live="polite">Suche den Ort oder tippe auf die Karte.</p><div class="wma"><button type="button" class="btn sec" data-x="x">Abbrechen</button><button type="button" class="btn" data-x="ok" disabled>Übernehmen</button></div></div>';
    const q = s => m.querySelector(s), inp = q('input'), box = q('.wml'), st = q('.wms'), ok = q('[data-x=ok]'); inp.value = o.q || '';
    const say = t => { box.innerHTML = t ? '<p class="wmn">' + esc(t) + '</p>' : ''; }, off = () => navigator.onLine === false;
    const close = () => { on = false; seq++; removeEventListener('keydown', key, true); if (map) map.remove(); m.remove(); try { back && back.focus({ preventScroll: true }); } catch (e) {} };
    const key = e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
    const set = (p, go) => { sel = p; ok.disabled = false; st.innerHTML = p.n ? '<b>' + esc(p.n) + '</b>' : 'Punkt gesetzt.'; if (!mark) mark = L.marker([p.la, p.lo], { keyboard: false, interactive: false, icon: L.divIcon({ className: 'wmk', html: '<svg viewBox="0 0 24 32" width="36" height="48" aria-hidden="true"><path d="M12 1C5.900 1 1 5.900 1 12c0 8 11 19 11 19s11-11 11-19C23 5.900 18.100 1 12 1z" fill="#f5c000" stroke="#141414" stroke-width="2"/><circle cx="12" cy="12" r="4" fill="#141414"/></svg>', iconSize: [36, 48], iconAnchor: [18, 47] }) }).addTo(map); else mark.setLatLng([p.la, p.lo]); if (go) map.setView([p.la, p.lo], Math.max(map.getZoom(), 16)); };
    addEventListener('keydown', key, true); document.body.append(m); m.addEventListener('touchstart', e => e.stopPropagation(), { passive: true });
    m.addEventListener('click', e => {
      if (e.target === m) return close(); const b = e.target.closest('button'); if (!b) return; if (b.dataset.i) { const p = H[+b.dataset.i]; say(''); if (map && p) set(p, true); return; }
      if (b.dataset.x === 'x') close(); if (b.dataset.x === 'ok' && sel) { const p = sel; close(); o.done(p); }
    });
    q('form').addEventListener('submit', async e => {
      e.preventDefault(); const v = inp.value.trim().replace(/\s+/g, ' '); if (!map) return; if (v.length < 2) return say('Bitte einen Ort eingeben.'); inp.blur(); if (off()) return say('Du bist offline. Die Karte braucht Internet.'); const s = ++seq; say('Suche …');
      try {
        const c = map.getCenter(), R = await ask('search?format=jsonv2&addressdetails=1&limit=8&accept-language=de&countrycodes=de,at,ch,fr,li,lu&viewbox=' + [c.lng - .5, c.lat + .4, c.lng + .5, c.lat - .4].map(x => x.toFixed(1)).join(',') + '&q=' + encodeURIComponent(v), () => on && s === seq); if (!on || s !== seq) return;
        const seen = new Set(); H = (R || []).map(mk).filter(p => p.n && !seen.has(p.n) && seen.add(p.n)); if (!H.length) return say('Nichts gefunden. Versuch es nur mit dem Ort und tippe dann auf die Karte.');
        if (H.length === 1) { say(''); return set(H[0], true); } box.innerHTML = H.map((p, i) => '<button type="button" data-i="' + i + '">' + esc(p.n) + (p.r ? '<small>' + esc(p.r) + '</small>' : '') + '</button>').join('');
      } catch (er) { if (on && s === seq) say(off() ? 'Du bist offline. Die Karte braucht Internet.' : 'Die Suche klappt gerade nicht. Tippe den Ort einfach auf der Karte an.'); }
    });
    try { await load(); } catch (e) { if (on) st.textContent = off() ? 'Du bist offline. Die Karte braucht Internet.' : 'Die Karte lädt gerade nicht. Bitte versuch es später nochmal.'; return; } if (!on) return;
    const c0 = o.cur || o.near; map = L.map(q('.wmm'), { zoomControl: true, attributionControl: true }).setView(c0 ? [c0.la, c0.lo] : [48.6, 9.4], o.cur ? 16 : c0 ? 13 : 8); map.attributionControl.setPrefix(false);
    L.tileLayer(TILES, { maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>-Mitwirkende', referrerPolicy: 'strict-origin-when-cross-origin' }).addTo(map);
    if (o.cur) { set({ la: o.cur.la, lo: o.cur.lo, n: '' }, false); st.textContent = 'Bisheriger Punkt. Tippe woanders hin, um ihn zu ändern.'; }
    map.on('click', async e => {
      const la = r5(e.latlng.lat), lo = r5(e.latlng.wrap().lng), s = ++seq; say(''); set({ la, lo, n: '', town: '', r: '' }, false); st.textContent = 'Adresse wird gesucht …'; let p = null;
      try { const x = await ask('reverse?format=jsonv2&zoom=18&accept-language=de&lat=' + la + '&lon=' + lo, () => on && s === seq); if (x && !x.error) p = Object.assign(mk(x), { la, lo }); } catch (er) {} if (!on || s !== seq) return;
      if (p && p.n) set(p, false); else st.textContent = 'Keine Adresse gefunden. Der Punkt gilt trotzdem.';
    });
  }
  const s = document.createElement('style');
  s.textContent = '.wmp{position:fixed;inset:0;z-index:300;background:rgb(0 0 0/.5);display:flex;align-items:center;justify-content:center;padding:calc(env(safe-area-inset-top,0px) + 10px) 10px calc(env(safe-area-inset-bottom,0px) + 10px);overscroll-behavior:contain}.wmb{background:var(--card);color:var(--ink);border-radius:18px;padding:16px;width:100%;max-width:640px;height:100%;max-height:760px;display:flex;flex-direction:column;gap:10px;position:relative;box-sizing:border-box}.wmb h3{margin:0}.wmb form{display:flex;gap:8px;margin:0}.wmb form input{flex:1;min-width:0;font-size:16px;margin:0}.wmb form .btn{flex:none;width:auto;margin:0}' +
    '.wml{max-height:38%;overflow:auto;overscroll-behavior:contain;flex:none}.wml:empty{display:none}.wml button{display:block;width:100%;min-height:48px;padding:9px 4px;border:0;border-bottom:1px solid var(--line);background:none;color:inherit;font:inherit;text-align:left;cursor:pointer}.wml small{display:block;color:var(--mu)}.wmn{margin:4px}.wmm{flex:1;min-height:140px;border-radius:12px;border:1px solid var(--line);isolation:isolate;overflow:hidden;font:inherit}.wmm .leaflet-control-zoom a{width:44px!important;height:44px!important;line-height:44px!important;font-size:22px}.wmk{background:none;border:0}.wms{margin:0;min-height:2.7em;overflow-wrap:anywhere;font-size:.95rem}.wma{display:flex;gap:10px}.wma .btn{flex:1;margin:0;width:auto}';
  document.head.append(s);
  return { pick, mk };
})();

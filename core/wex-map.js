/* WexKarte – Ort auf einer Karte wählen. Wird erst beim Öffnen geladen: <script src="/wexhainis-stundentracker/core/wex-map.js">, dann
   wexMap.pick({ title, q, near, cur, done })   q = Vorschlag fürs Suchfeld, near/cur = { la, lo } (Startpunkt / schon gewählter Punkt),
                                                done({ la, lo, n, town, r }) mit n = Adresse als Text ('' = keine gefunden)
   wexMap.show({ title, items, none, open })     Übersicht mehrerer Orte: items = [{ id, la, lo, t = Titel, s = Zeile darunter, st = 'ok' | 'open' | 'no' (Farbe),
                                                ap = true: nur ungefähr, url = Karten-App }], none = Hinweis unter der Liste, open(id) = Knopf „Zum Termin“
   wexMap.mini(el, { la, lo, ap, st, t, tap })   kleine feste Karte in el (Ziehen aus, damit Blättern und Wischen gehen), tap() beim Antippen → Leaflet-Karte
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
  const tiles = map => { map.attributionControl.setPrefix(false); if (!window.__DEMO) L.tileLayer(TILES, { maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>-Mitwirkende', referrerPolicy: 'strict-origin-when-cross-origin' }).addTo(map); };
  const PIN = (f, n) => '<svg viewBox="0 0 24 32" width="36" height="48" aria-hidden="true"><path d="M12 1C5.900 1 1 5.900 1 12c0 8 11 19 11 19s11-11 11-19C23 5.900 18.100 1 12 1z" fill="' + f + '" stroke="#141414" stroke-width="2"/>' + (n ? '<circle cx="12" cy="12" r="7.500" fill="#fff"/><text x="12" y="15.600" text-anchor="middle" font-size="10" font-weight="700" font-family="system-ui,sans-serif" fill="#141414">' + n + '</text>' : '<circle cx="12" cy="12" r="4" fill="#141414"/>') + '</svg>';
  const COL = { ok: '#3fae5a', open: '#f5c000', no: '#b5b5b5' }, LEG = { ok: 'angemeldet', open: 'offen', no: 'nicht dabei' };
  async function mini(el, o) {
    el.classList.add('wmi'); const err = () => { el.innerHTML = '<p class="wmn">' + (navigator.onLine === false ? 'Du bist offline. Die Karte braucht Internet.' : 'Die Karte lädt gerade nicht.') + '</p>'; };
    if (navigator.onLine === false) { err(); return null; } try { await load(); } catch (e) { err(); return null; }
    const map = L.map(el, { zoomControl: true, dragging: false, touchZoom: false, scrollWheelZoom: false, doubleClickZoom: false, boxZoom: false, keyboard: false }).setView([o.la, o.lo], o.ap ? 12 : 15); tiles(map);
    L.marker([o.la, o.lo], { keyboard: false, interactive: false, icon: L.divIcon({ className: 'wmk' + (o.ap ? ' ap' : ''), html: PIN(COL[o.st] || COL.open), iconSize: [36, 48], iconAnchor: [18, 47] }) }).addTo(map);
    if (o.tap) map.on('click', o.tap); return map;
  }
  async function show(o) {
    const back = document.activeElement, m = document.createElement('div'), I = o.items; m.className = 'wmp'; let map = null, on = true, sel = null, P = [];
    m.innerHTML = '<div class="wmb" role="dialog" aria-modal="true" aria-label="' + esc(o.title) + '"><div class="wmh"><h3>' + esc(o.title) + '</h3><button type="button" data-x="x" aria-label="Schließen">✕</button></div><div class="wmm" role="region" aria-label="Karte. Alle Termine stehen auch in der Liste darunter."></div><div class="wmg">' +
      Object.keys(COL).filter(k => I.some(x => x.st === k)).map(k => '<span><i style="background:' + COL[k] + '"></i>' + LEG[k] + '</span>').join('') + '</div><div class="wml wmv" aria-live="polite"></div></div>';
    const q = s => m.querySelector(s), box = q('.wmv');
    const close = () => { on = false; removeEventListener('keydown', key, true); if (map) map.remove(); m.remove(); try { back && back.isConnected && back.focus({ preventScroll: true }); } catch (e) {} };
    const key = e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
    // Liste: alle Termine oder nur die am angetippten Punkt
    const list = () => {
      const A = sel || I, one = A.length === 1;
      box.innerHTML = (navigator.onLine === false ? '<p class="wmn">Du bist offline. Die Karte selbst braucht Internet.</p>' : '') + (sel ? '<button type="button" class="wmt" data-x="all">‹ Alle ' + I.length + ' anzeigen</button>' : '') + A.map(x => '<div class="wmr"><button type="button" data-g="' + I.indexOf(x) + '"><b>' + esc(x.t) + '</b><small>' + esc(x.s) + (x.ap ? ' · Lage ungefähr' : '') + '</small></button></div>' +
        (one ? '<div class="wma">' + (o.open ? '<button type="button" class="btn" data-o="' + I.indexOf(x) + '">Zum Termin</button>' : '') + (x.url ? '<a class="btn sec" href="' + esc(x.url) + '" target="_blank" rel="noopener">In Karten-App</a>' : '') + '</div>' : '')).join('') + (!sel && o.none ? '<p class="wmn">' + esc(o.none) + '</p>' : ''); box.scrollTop = 0;
    };
    // Punkte, die sich beim aktuellen Zoom überdecken, werden zu einem mit Zahl
    const draw = () => {
      P.forEach(x => x.remove()); P = []; const G = [];
      I.forEach(x => { const p = map.latLngToLayerPoint([x.la, x.lo]), g = G.find(g => Math.abs(g.p.x - p.x) < 34 && Math.abs(g.p.y - p.y) < 40); g ? g.L.push(x) : G.push({ p, L: [x] }); });
      P = G.map(g => { const n = g.L.length, st = ['open', 'ok', 'no'].find(k => g.L.some(x => x.st === k)), c = g.L[0];
        return L.marker([c.la, c.lo], { alt: '', title: n > 1 ? n + ' Termine' : c.t, zIndexOffset: sel && g.L.some(x => sel.includes(x)) ? 1000 : 0, icon: L.divIcon({ className: 'wmk' + (g.L.every(x => x.ap) ? ' ap' : '') + (sel && !g.L.some(x => sel.includes(x)) ? ' dim' : ''), html: PIN(COL[st] || COL.open, n > 1 ? n : 0), iconSize: [36, 48], iconAnchor: [18, 47] }) }).addTo(map).on('click', () => go(g.L)); });
      P.forEach((k, i) => { const e = k.getElement(); if (e) { e.setAttribute('aria-label', G[i].L.map(x => x.t).join(', ')); } });
    };
    const fit = A => map.invalidateSize({ pan: false }).fitBounds(L.latLngBounds(A.map(x => [x.la, x.lo])), { paddingTopLeft: [34, 56], paddingBottomRight: [34, 24], maxZoom: 13 });
    const go = A => { sel = A; list(); const z = map.getZoom(); fit(A); if (map.getZoom() === z) draw(); };
    addEventListener('keydown', key, true); document.body.append(m); m.addEventListener('touchstart', e => e.stopPropagation(), { passive: true }); list(); q('[data-x=x]').focus({ preventScroll: true });
    m.addEventListener('click', e => {
      if (e.target === m) return close(); const b = e.target.closest('button'); if (!b) return; if (b.dataset.x === 'x') return close();
      if (b.dataset.o) { const x = I[+b.dataset.o]; close(); return o.open(x.id); } if (b.dataset.x === 'all') { sel = null; list(); if (map) { fit(I); draw(); } return; }
      if (b.dataset.g && map) go([I[+b.dataset.g]]); else if (b.dataset.g) { sel = [I[+b.dataset.g]]; list(); }
    });
    try { await load(); } catch (e) { if (on) q('.wmm').innerHTML = '<p class="wmn">Die Karte lädt gerade nicht. Die Liste geht trotzdem.</p>'; return; } if (!on) return;
    map = L.map(q('.wmm'), { zoomControl: true }); fit(sel || I); tiles(map); draw(); map.on('zoomend', draw);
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
    const set = (p, go) => { sel = p; ok.disabled = false; st.innerHTML = p.n ? '<b>' + esc(p.n) + '</b>' : 'Punkt gesetzt.'; if (!mark) mark = L.marker([p.la, p.lo], { keyboard: false, interactive: false, icon: L.divIcon({ className: 'wmk', html: PIN('#f5c000'), iconSize: [36, 48], iconAnchor: [18, 47] }) }).addTo(map); else mark.setLatLng([p.la, p.lo]); if (go) map.setView([p.la, p.lo], Math.max(map.getZoom(), 16)); };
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
    const c0 = o.cur || o.near; map = L.map(q('.wmm'), { zoomControl: true, attributionControl: true }).setView(c0 ? [c0.la, c0.lo] : [48.6, 9.4], o.cur ? 16 : c0 ? 13 : 8); tiles(map);
    if (o.cur) { set({ la: o.cur.la, lo: o.cur.lo, n: '' }, false); st.textContent = 'Bisheriger Punkt. Tippe woanders hin, um ihn zu ändern.'; }
    map.on('click', async e => {
      const la = r5(e.latlng.lat), lo = r5(e.latlng.wrap().lng), s = ++seq; say(''); set({ la, lo, n: '', town: '', r: '' }, false); st.textContent = 'Adresse wird gesucht …'; let p = null;
      try { const x = await ask('reverse?format=jsonv2&zoom=18&accept-language=de&lat=' + la + '&lon=' + lo, () => on && s === seq); if (x && !x.error) p = Object.assign(mk(x), { la, lo }); } catch (er) {} if (!on || s !== seq) return;
      if (p && p.n) set(p, false); else st.textContent = 'Keine Adresse gefunden. Der Punkt gilt trotzdem.';
    });
  }
  const s = document.createElement('style');
  s.textContent = '.wmp{position:fixed;inset:0;z-index:300;background:rgb(0 0 0/.5);display:flex;align-items:center;justify-content:center;padding:calc(env(safe-area-inset-top,0px) + 10px) 10px calc(env(safe-area-inset-bottom,0px) + 10px);overscroll-behavior:contain}.wmb{background:var(--card);color:var(--ink);border-radius:18px;padding:16px;width:100%;max-width:640px;height:100%;max-height:760px;display:flex;flex-direction:column;gap:10px;position:relative;box-sizing:border-box}.wmb h3{margin:0}.wmb form{display:flex;gap:8px;margin:0}.wmb form input{flex:1;min-width:0;font-size:16px;margin:0}.wmb form .btn{flex:none;width:auto;margin:0}' +
    '.wml{max-height:38%;overflow:auto;overscroll-behavior:contain;flex:none}.wml:empty{display:none}.wml button:not(.btn){display:block;width:100%;min-height:48px;padding:9px 4px;border:0;border-bottom:1px solid var(--line);background:none;color:inherit;font:inherit;text-align:left;cursor:pointer}.wml small{display:block;color:var(--mu)}.wmn{margin:4px}.wmm{flex:1;min-height:140px;border-radius:12px;border:1px solid var(--line);isolation:isolate;overflow:hidden;font:inherit}.wmm .leaflet-control-zoom a,.wmi .leaflet-control-zoom a{width:44px!important;height:44px!important;line-height:44px!important;font-size:22px}.wmk{background:none;border:0}.wms{margin:0;min-height:2.7em;overflow-wrap:anywhere;font-size:.95rem}.wma{display:flex;gap:10px}.wma .btn{flex:1;margin:0;width:auto}' +
    '.wmi{height:190px;border-radius:12px;border:1px solid var(--line);isolation:isolate;overflow:hidden;font:inherit;cursor:pointer}.wmi>.wmn{margin:12px}.wmh{display:flex;align-items:center;gap:10px}.wmh h3{flex:1;min-width:0}.wmh button{flex:none;width:44px;height:44px;margin:-8px -8px -8px 0;border:0;background:none;color:inherit;font-size:20px;cursor:pointer}.wmg{display:flex;flex-wrap:wrap;gap:4px 14px;font-size:.85rem;color:var(--mu)}.wmg span{display:inline-flex;align-items:center;gap:6px}.wmg i{width:12px;height:12px;border-radius:50%;border:1px solid #141414}.wmv{max-height:42%}.wmv .wma{padding:10px 0 2px}.wmv a.btn{display:flex;align-items:center;justify-content:center;text-align:center;text-decoration:none}.wmv .wmt{color:var(--mu)}.wmk{cursor:pointer}.wmk.ap svg{opacity:.8}.wmk.ap path{stroke-dasharray:3 2}.wmk.dim{opacity:.45}';
  document.head.append(s);
  return { pick, show, mini, mk };
})();

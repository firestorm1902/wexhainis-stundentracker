/* WexKarte – Ort auf einer Karte wählen. Wird erst beim Öffnen geladen: <script src="/wexhainis-stundentracker/core/wex-map.js">, dann
   wexMap.pick({ title, q, near, cur, done })   q = Vorschlag fürs Suchfeld, near/cur = { la, lo } (Startpunkt / schon gewählter Punkt),
                                                done({ la, lo, n, town, r }) mit n = Adresse als Text ('' = keine gefunden)
   wexMap.show({ title, items, none, open })     Übersicht mehrerer Orte: items = [{ id, la, lo, t = Titel, s = Zeile darunter, st = 'ok' | 'open' | 'no' (Farbe), d = '2027-01-05' (steht in der Wabe),
                                                ap = true: nur ungefähr, url = Karten-App, o = { n: Ort, r: Landkreis } fürs Ortsschild im Video }], none = Hinweis unter der Liste, open(id) = Knopf „Zum Termin“
   wexMap.mini(el, { la, lo, ap, st, d, t, tap })   kleine feste Karte in el (Ziehen aus, damit Blättern und Wischen gehen), tap() beim Antippen → Leaflet-Karte
   Karte: MapLibre im eigenen Design mit Daten von OpenFreeMap (siehe unten), Ersatz: Leaflet (core/leaflet, BSD-2) mit OpenStreetMap-Kacheln.
   Adressen direkt von OpenStreetMap. Alles kostenlos. Regeln dort unbedingt einhalten:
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
  /* ---- Karte im Wespen-Design: MapLibre (core/maplibre, BSD-3) mit eigenem Stil, Kartendaten von OpenFreeMap (kostenlos, ohne Schlüssel, ohne Cookies).
     Geht das auf einem Gerät nicht (kein WebGL, Dienst weg), kommt automatisch die einfache OpenStreetMap-Karte. ---- */
  const VEC = 'https://tiles.openfreemap.org/', GLB = '/wexhainis-stundentracker/core/maplibre/';
  const CRED = '<a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener">© OpenMapTiles</a> <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap</a>';
  const js = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => { s.remove(); no(new Error(src)); }; document.head.append(s); });
  let vecP = null, plug = null;
  const vec = () => vecP || (vecP = (async () => {
    const cv = document.createElement('canvas'); if (window.__DEMO || !(cv.getContext('webgl2') || cv.getContext('webgl'))) return null;
    const c = new AbortController(), t = setTimeout(() => c.abort(), 6000);
    try {
      const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = GLB + 'maplibre-gl.css'; document.head.append(css);
      const [r] = await Promise.all([fetch(VEC + 'planet', { signal: c.signal, credentials: 'omit' }).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }), window.maplibregl || js(GLB + 'maplibre-gl.js')]); return { tiles: r.tiles, maxzoom: r.maxzoom || 14 };
    } catch (e) { vecP = null; return null; } finally { clearTimeout(t); }
  })());
  // Dienst antwortet, liefert aber keine Kartendaten: nach 3 Fehlern oder 9 Sekunden ohne ein einziges Stück auf OpenStreetMap wechseln (gilt dann 5 Minuten für alle Karten)
  function watch(map, fail) {
    let ok = false, n = 0, end = false; const go = () => { if (ok || end || navigator.onLine === false) return; end = true; clearTimeout(t); console.warn('Karte: OpenFreeMap liefert nichts, nehme OpenStreetMap'); vecP = Promise.resolve(null); setTimeout(() => { vecP = null; }, 3e5); fail(); }, t = setTimeout(go, 9000);
    map.on('sourcedata', e => { if (!ok && e.sourceId === 'v' && e.tile && e.tile.state === 'loaded') { ok = true; clearTimeout(t); } }); map.on('error', e => { if (e.sourceId === 'v' && ++n >= 3) setTimeout(go, 0); }); map.on('remove', () => { end = true; clearTimeout(t); });
  }
  const osm = () => L.tileLayer(TILES, { maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>-Mitwirkende', referrerPolicy: 'strict-origin-when-cross-origin' });
  const night = () => { const m = /(\d+)\D+(\d+)\D+(\d+)/.exec((() => { const d = document.createElement('i'); d.style.cssText = 'display:none;color:var(--card)'; document.body.append(d); const c = getComputedStyle(d).color, x = document.createElement('canvas').getContext('2d'); d.remove(); x.fillStyle = c; x.fillRect(0, 0, 1, 1); return [...x.getImageData(0, 0, 1, 1).data].slice(0, 3).join(' '); })()); return !m || (+m[1] + +m[2] + +m[3]) < 380; };
  function glStyle(v, dk) {
    const c = dk ? { bg: '#15140e', res: '#1f1d14', wood: '#1a2115', park: '#1d2617', water: '#0d2430', bld: '#4a4226', minor: '#38342a', sec: '#5c4f20', pri: '#94770f', mot: '#f5c000', rail: '#4a4638', bor: '#8a7634', txt: '#f3ead0', mut: '#a99f82', halo: '#12110c', wt: '#5f93a8' }
      : { bg: '#f8f3e3', res: '#f0e8cf', wood: '#d7e2bd', park: '#dfeac6', water: '#a7d2e4', bld: '#e8d596', minor: '#ffffff', sec: '#ffe79a', pri: '#ffd548', mot: '#f2b600', rail: '#c9c0a6', bor: '#b19a4c', txt: '#2a2614', mut: '#6f6748', halo: '#fdfaf0', wt: '#3d7f9b' };
    const z = (...a) => ['interpolate', ['exponential', 1.5], ['zoom'], ...a], cls = (...a) => ['match', ['get', 'class'], a, true, false], S = { source: 'v' };
    const line = (id, sl, f, col, w, o) => Object.assign({ id, type: 'line', 'source-layer': sl, filter: f, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': col, 'line-width': w } }, S, o);
    const nm = ['coalesce', ['get', 'name:de'], ['get', 'name']], txt = (id, sl, f, sz, o, col, bold) => Object.assign({ id, type: 'symbol', 'source-layer': sl, filter: f, layout: Object.assign({ 'text-field': nm, 'text-font': [bold ? 'Noto Sans Bold' : 'Noto Sans Regular'], 'text-size': sz, 'text-max-width': 8, 'text-padding': 4 }, (o || {}).l), paint: { 'text-color': col || c.txt, 'text-halo-color': c.halo, 'text-halo-width': 1.6 } }, S, o && o.minzoom ? { minzoom: o.minzoom } : {}, o && o.maxzoom ? { maxzoom: o.maxzoom } : {});
    const st = { version: 8, glyphs: VEC + 'fonts/{fontstack}/{range}.pbf', light: { anchor: 'viewport', color: dk ? '#ffe28a' : '#ffffff', intensity: dk ? .35 : .3 }, sources: { v: { type: 'vector', tiles: v.tiles, maxzoom: v.maxzoom, attribution: CRED } }, layers: [
      { id: 'bg', type: 'background', paint: { 'background-color': c.bg } },
      Object.assign({ id: 'res', type: 'fill', 'source-layer': 'landuse', filter: cls('residential', 'suburb', 'neighbourhood', 'commercial', 'industrial'), paint: { 'fill-color': c.res } }, S),
      Object.assign({ id: 'wood', type: 'fill', 'source-layer': 'landcover', filter: cls('wood'), paint: { 'fill-color': c.wood } }, S),
      Object.assign({ id: 'gras', type: 'fill', 'source-layer': 'landcover', minzoom: 10, filter: cls('grass', 'farmland'), paint: { 'fill-color': c.park, 'fill-opacity': .5 } }, S),
      Object.assign({ id: 'water', type: 'fill', 'source-layer': 'water', paint: { 'fill-color': c.water } }, S),
      line('river', 'waterway', ['==', ['geometry-type'], 'LineString'], c.water, z(8, .6, 14, 3)),
      line('bor4', 'boundary', ['all', ['==', ['get', 'admin_level'], 4], ['!=', ['get', 'maritime'], 1]], c.bor, 1.2, { paint: { 'line-color': c.bor, 'line-width': 1.2, 'line-dasharray': [3, 3], 'line-opacity': .6 } }),
      line('bor2', 'boundary', ['all', ['==', ['get', 'admin_level'], 2], ['!=', ['get', 'maritime'], 1]], c.bor, z(4, 1, 10, 3)),
      line('rail', 'transportation', cls('rail'), c.rail, z(10, .5, 16, 2.500), { minzoom: 10 }),
      line('path', 'transportation', cls('path', 'track'), c.minor, z(14, .6, 18, 3), { minzoom: 14, paint: { 'line-color': c.minor, 'line-width': z(14, .6, 18, 3), 'line-dasharray': [2, 2] } }),
      line('minor', 'transportation', cls('minor', 'service'), c.minor, z(12, .5, 15, 3, 18, 14), { minzoom: 12 }),
      line('sec', 'transportation', cls('secondary', 'tertiary'), c.sec, z(9, .5, 13, 2.500, 18, 20), { minzoom: 9 }),
      line('pri', 'transportation', cls('primary', 'trunk'), c.pri, z(6, .5, 12, 3, 18, 24)),
      line('motg', 'transportation', cls('motorway'), c.mot, 8, { paint: { 'line-color': c.mot, 'line-width': z(5, 3, 12, 14, 18, 44), 'line-blur': z(5, 3, 12, 12, 18, 24), 'line-opacity': dk ? .35 : .2 } }),
      line('mot', 'transportation', cls('motorway'), c.mot, z(5, .7, 12, 3.500, 18, 26)),
      Object.assign({ id: 'bld', type: 'fill-extrusion', 'source-layer': 'building', minzoom: 13.5, filter: ['!=', ['get', 'hide_3d'], true], paint: { 'fill-extrusion-color': c.bld, 'fill-extrusion-height': ['interpolate', ['linear'], ['zoom'], 13.5, 0, 14.5, ['coalesce', ['get', 'render_height'], 6]], 'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0], 'fill-extrusion-opacity': .88 } }, S),
      txt('wname', 'water_name', ['==', ['geometry-type'], 'Point'], 12, null, c.wt),
      txt('road', 'transportation_name', cls('primary', 'secondary', 'tertiary', 'minor', 'trunk'), 11.5, { minzoom: 14, l: { 'symbol-placement': 'line', 'text-max-width': 20 } }, c.mut),
      txt('vil', 'place', cls('village', 'suburb'), z(10, 11, 15, 16), { minzoom: 10 }, c.mut), txt('town', 'place', cls('town'), z(7, 11, 14, 20), { minzoom: 7.500 }), txt('city', 'place', ['all', cls('city'), ['any', ['<=', ['get', 'rank'], 9], ['>=', ['zoom'], 7]]], z(5, 11, 12, 24), { minzoom: 5 }, dk ? '#ffd84a' : c.txt, true), txt('land', 'place', cls('country'), 13, { maxzoom: 6.500, l: { 'text-transform': 'uppercase', 'text-letter-spacing': .15 } }, c.mut, true)
    ] };
    st.layers.filter(l => l.type === 'symbol' && l.id !== 'road' && l.id !== 'wname').forEach(l => { l.layout['symbol-sort-key'] = ['coalesce', ['get', 'rank'], 20]; }); return st;
  }
  // Leaflet-Karte (Auswahl durch den Admin, Ersatz ohne WebGL): gleiche Kartendaten, wenn es geht
  async function skin(map) {
    map.attributionControl.setPrefix(false); if (window.__DEMO) return; const v = await vec(); let ok = false;
    if (v) try { await (plug || (plug = js(GLB + 'leaflet-maplibre-gl.js'))); if (!map._container || !map._container.isConnected) return; const G = L.maplibreGL({ style: glStyle(v, night()), interactive: false }).addTo(map); map.attributionControl.addAttribution(CRED); ok = true; watch(G.getMaplibreMap(), () => { if (!map._container || !map._container.isConnected) return; map.attributionControl.removeAttribution(CRED); map.removeLayer(G); osm().addTo(map); }); } catch (e) { console.warn('Karte', e); }
    if (!ok && map._container && map._container.isConnected) osm().addTo(map);
  }
  /* ---- Punkte: Wabe mit Datum, darunter eine Spitze. n > 1 = mehrere Termine ---- */
  const COL = { ok: '#3fae5a', open: '#f5c000', no: '#b5b5b5' }, LEG = { ok: 'angemeldet', open: 'offen', no: 'nicht dabei' }, MO = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];
  const PIN = (f, a, b) => '<svg viewBox="0 0 48 58" width="44" height="53" aria-hidden="true"><path d="M24 56l-7-10h14z" class="hs"/><path class="hx" d="M24 2.500l19.500 11v22.500L24 47 4.500 36V13.500z" fill="' + f + '" stroke-width="2.600" stroke-linejoin="round"/>' + (a ? '<text x="24" y="' + (b ? 26 : 31) + '" text-anchor="middle" font-size="18" font-weight="800" font-family="Oswald,system-ui,sans-serif" fill="#141414">' + a + '</text>' + (b ? '<text x="24" y="37" text-anchor="middle" font-size="10.500" font-weight="700" font-family="system-ui,sans-serif" fill="#141414">' + b + '</text>' : '') : '<circle cx="24" cy="25" r="6" fill="#141414"/>') + '</svg>';
  const pinH = A => { const st = ['open', 'ok', 'no'].find(k => A.some(x => x.st === k)) || 'open', d = String(A[0].d || ''); return A.length > 1 ? PIN(COL[st], A.length + '×') : d ? PIN(COL[st], +d.slice(8, 10), MO[+d.slice(5, 7) - 1]) : PIN(COL[st]); };
  // Punkte, die sich beim aktuellen Zoom überdecken, werden einer
  const groups = (I, px) => { const G = []; I.forEach(x => { const p = px(x), g = G.find(g => Math.abs(g.p.x - p.x) < 38 && Math.abs(g.p.y - p.y) < 44); g ? g.L.push(x) : G.push({ p, L: [x] }); }); return G.map(g => g.L); };
  const pcls = (A, sel) => (A.every(x => x.ap) ? ' ap' : '') + (sel ? A.some(x => sel.includes(x)) ? ' sel' : ' dim' : '');
  const calm = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches || (typeof fxMode === 'function' && fxMode() === 'aus'); } catch (e) { return false; } };
  // Beide Karten können dasselbe: draw(sel), fit(Termine), remove(); nur die neue: fly(a, b) mit Wespe
  function engGL(el, v, I, click) {
    const g = window.maplibregl, bb = A => A.reduce((b, x) => b.extend([x.lo, x.la]), new g.LngLatBounds()), P = new Map(); let sel = null, first = true, raf = 0, wsp = null, trail = [];
    const pad = { top: 66, bottom: 26, left: 34, right: 34 }, map = new g.Map({ container: el, style: glStyle(v, night()), bounds: bb(I), fitBoundsOptions: { padding: pad, maxZoom: 12 }, attributionControl: false, maxPitch: 65, locale: { 'NavigationControl.ZoomIn': 'Näher', 'NavigationControl.ZoomOut': 'Weiter weg', 'NavigationControl.ResetBearing': 'Nach Norden ausrichten' } });
    map.addControl(new g.NavigationControl({ visualizePitch: true }), 'top-left'); map.addControl(new g.AttributionControl({ compact: false }), 'bottom-right');
    const draw = s => {
      if (s !== undefined) sel = s; const seen = new Set();
      groups(I, x => map.project([x.lo, x.la])).forEach(A => {
        const k = A.map(x => I.indexOf(x)).join(); seen.add(k); let m = P.get(k);
        if (!m) { const b = document.createElement('button'); b.type = 'button'; b.innerHTML = '<span' + (first && !calm() ? ' style="animation:wmdrop .5s cubic-bezier(.3,1.500,.5,1) ' + Math.min(P.size * 40, 900) + 'ms both"' : '') + '>' + pinH(A) + '</span>'; b.setAttribute('aria-label', A.map(x => x.t).join(', ')); b.title = A.length > 1 ? A.length + ' Termine' : A[0].t; b.onclick = e => { e.stopPropagation(); click(A); }; m = new g.Marker({ element: b, anchor: 'bottom' }).setLngLat([A[0].lo, A[0].la]).addTo(map); P.set(k, m); }
        const e = m.getElement(); ['ap', 'sel', 'dim'].forEach(c => e.classList.toggle(c, pcls(A, sel).split(' ').includes(c))); e.classList.add('wmk'); e.setAttribute('aria-label', A.map(x => x.t).join(', ')); e.style.zIndex = pcls(A, sel).includes('sel') ? 5 : '';
      }); P.forEach((m, k) => { if (!seen.has(k)) { m.remove(); P.delete(k); } }); first = false;
    };
    const line = c => ({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: c.length > 1 ? c : [[0, 0], [0, 0]] } }), setTrail = c => { const s = map.getSource('t'); if (s) s.setData(line(c)); };
    const addTrail = () => { if (map.getSource('t') || !map.isStyleLoaded() && !map.loaded()) return; try { map.addSource('t', { type: 'geojson', data: line(trail) }); map.addLayer({ id: 'tg', type: 'line', source: 't', paint: { 'line-color': '#f5c000', 'line-width': 9, 'line-blur': 8, 'line-opacity': .5 } }); map.addLayer({ id: 't', type: 'line', source: 't', layout: { 'line-cap': 'round' }, paint: { 'line-color': night() ? '#ffe680' : '#141414', 'line-width': 3, 'line-dasharray': [.1, 2] } }); } catch (e) {} };
    const stop = () => { cancelAnimationFrame(raf); raf = 0; if (wsp) { wsp.remove(); wsp = null; } };
    map.on('load', addTrail); map.on('zoomend', () => { if (!raf) draw(); }); map.on('pitchend', () => { if (!raf) draw(); }); map.on('resize', () => { if (!raf) draw(); }); draw(null);
    const near = x => x.ap ? 11.5 : 15;
    return { map, draw, gl: true, wasp: () => wsp && { at: wsp.getLngLat(), dy: wsp.getOffset().y, right: wsp._r }, ready: () => map.areTilesLoaded(), remove() { stop(); map.remove(); },
      fit(A) { stop(); map.resize(); const o = { duration: calm() ? 0 : 1100 }, one = A.length === 1; if (one) map.flyTo(Object.assign({ center: [A[0].lo, A[0].la], zoom: near(A[0]), pitch: A[0].ap ? 30 : 55, bearing: A[0].ap ? 0 : -18, padding: { top: 60, bottom: 0, left: 0, right: 0 } }, o)); else map.fitBounds(bb(A), Object.assign({ padding: pad, maxZoom: 12, pitch: 0, bearing: 0 }, o)); },
      view(A) { map.fitBounds(bb(A), { padding: pad, maxZoom: 12, pitch: 0, bearing: 0, duration: 1500 }); }, begin(x) { stop(); addTrail(); trail = [[x.lo, x.la]]; setTrail(trail); }, stop, clear() { stop(); trail = []; setTrail([]); },
      // Wespe fliegt im Bogen von a nach b, die Kamera fliegt mit
      fly(a, b, done, video) {
        stop(); addTrail(); const A = [a.lo, a.la], B = [b.lo, b.la], far = Math.hypot(A[0] - B[0], A[1] - B[1]); if (far < 1e-4 || (calm() && !video)) { trail.push(B); setTrail(trail); map.jumpTo({ center: B, zoom: near(b), pitch: calm() ? 0 : 45 }); return done(); }
        const z0 = map.getZoom(), z1 = near(b) - (b.ap ? 0 : 1), cam = map.cameraForBounds(bb([a, b]), { padding: pad }), zm = Math.min(z0, z1, (cam ? cam.zoom : 9) + .7), C = [(A[0] + B[0]) / 2 - (B[1] - A[1]) * .28, (A[1] + B[1]) / 2 + (B[0] - A[0]) * .18], p0 = map.getPitch(), b0 = map.getBearing(), keep = trail.slice(), dur = Math.max(1700, Math.min(3600, 1500 + far * 1700)) * (video ? .7 : 1), c0 = map.getCenter(), pt = t => [0, 1].map(i => (1 - t) * (1 - t) * A[i] + 2 * t * (1 - t) * C[i] + t * t * B[i]);
        const el = document.createElement('div'); el.className = 'wmw'; el.innerHTML = '<div>' + (window.wexEgg && wexEgg.wsp ? wexEgg.wsp('fly', false, 58, false) : '🐝') + '</div>'; wsp = new g.Marker({ element: el, anchor: 'center' }).setLngLat(A).addTo(map); wsp._r = B[0] >= A[0]; const W = el.querySelector('.wg'); if (W) try { W.animate([{ transform: 'scaleY(1)' }, { transform: 'scaleY(.2)' }], { duration: 55, iterations: Infinity, direction: 'alternate' }); } catch (e) {}
        const inr = el.firstChild, t0 = performance.now(), ez = t => t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; inr.style.transform = 'scaleX(' + (B[0] >= A[0] ? -1 : 1) + ')';
        const step = now => {
          const u = Math.min(1, (now - t0) / dur), t = ez(u), p = pt(t), s = Math.min(1, u * 4), zz = u < .5 ? z0 + (zm - z0) * ez(u * 2) : zm + (z1 - zm) * ez(u * 2 - 1);
          map.jumpTo({ center: [c0.lng + (p[0] - c0.lng) * s, c0.lat + (p[1] - c0.lat) * s], zoom: zz, pitch: p0 + (48 - p0) * t, bearing: b0 + (((B[0] >= A[0] ? 14 : -14) - b0) * t) });
          wsp.setLngLat(p).setOffset([0, Math.sin(now / 130) * 5 - 26 * Math.sin(Math.PI * u) - 20 - 52 * u * u]); const n = Math.max(1, Math.round(t * 40)), c = keep.slice(); for (let i = 1; i <= n; i++) c.push(pt(t * i / n)); trail = c; setTrail(c);
          if (u < 1) raf = requestAnimationFrame(step); else { raf = 0; draw(); done(); }
        }; raf = requestAnimationFrame(step);
      } };
  }
  function engLF(el, I, click) {
    let P = [], sel = null; const map = L.map(el, { zoomControl: true }), fit = A => map.invalidateSize({ pan: false }).fitBounds(L.latLngBounds(A.map(x => [x.la, x.lo])), { paddingTopLeft: [34, 66], paddingBottomRight: [34, 24], maxZoom: 13 });
    const draw = s => { if (s !== undefined) sel = s; P.forEach(x => x.remove()); P = groups(I, x => map.latLngToLayerPoint([x.la, x.lo])).map(A => { const k = L.marker([A[0].la, A[0].lo], { title: A.length > 1 ? A.length + ' Termine' : A[0].t, zIndexOffset: pcls(A, sel).includes('sel') ? 1000 : 0, icon: L.divIcon({ className: 'wmk' + pcls(A, sel), html: '<span>' + pinH(A) + '</span>', iconSize: [44, 53], iconAnchor: [22, 52] }) }).addTo(map).on('click', () => click(A)), e = k.getElement(); if (e) e.setAttribute('aria-label', A.map(x => x.t).join(', ')); return k; }); };
    fit(I); if (!window.__DEMO) osm().addTo(map); map.attributionControl.setPrefix(false); draw(null); map.on('zoomend', () => draw());
    return { map, draw, fit, begin() {}, stop() {}, clear() {}, remove() { map.remove(); }, fly(a, b, done) { fit([b]); draw([b]); done(); } };
  }
  async function engine(el, I, click, swap) { const v = await vec(); if (v) try { const E = engGL(el, v, I, click); watch(E.map, async () => { try { await load(); if (el.isConnected) { E.remove(); el.className = 'wmc'; el.innerHTML = ''; swap(engLF(el, I, click)); } } catch (e) { console.warn('Karte', e); } }); return E; } catch (e) { console.warn('Karte', e); el.innerHTML = ''; } await load(); return engLF(el, I, click); }
  async function mini(el, o) {
    el.classList.add('wmi'); const err = () => { el.innerHTML = '<p class="wmn">' + (navigator.onLine === false ? 'Du bist offline. Die Karte braucht Internet.' : 'Die Karte lädt gerade nicht.') + '</p>'; };
    if (navigator.onLine === false) { err(); return null; } el.innerHTML = '<p class="wmn">Karte lädt …</p>'; const v = await vec(); if (!el.isConnected) return null; const pin = () => '<span>' + pinH([o]) + '</span>';
    const flat = () => { const map = L.map(el, { zoomControl: true, dragging: false, touchZoom: false, scrollWheelZoom: false, doubleClickZoom: false, boxZoom: false, keyboard: false }).setView([o.la, o.lo], o.ap ? 12 : 15); map.attributionControl.setPrefix(false); osm().addTo(map);
      L.marker([o.la, o.lo], { keyboard: false, interactive: false, icon: L.divIcon({ className: 'wmk' + (o.ap ? ' ap' : ''), html: pin(), iconSize: [44, 53], iconAnchor: [22, 52] }) }).addTo(map); return map; };
    if (o.tap && !el._tap) { el._tap = 1; el.addEventListener('click', e => { if (!e.target.closest('button,a,.leaflet-control')) o.tap(); }); }
    if (v) try {
      el.innerHTML = ''; const g = window.maplibregl, map = new g.Map({ container: el, style: glStyle(v, night()), center: [o.lo, o.la], zoom: o.ap ? 11 : 15.200, pitch: o.ap ? 20 : 52, bearing: o.ap ? 0 : -18, interactive: false, attributionControl: false, locale: { 'NavigationControl.ZoomIn': 'Näher', 'NavigationControl.ZoomOut': 'Weiter weg' } });
      map.addControl(new g.NavigationControl({ showCompass: false }), 'top-left'); map.addControl(new g.AttributionControl({ compact: false }), 'bottom-right'); const k = document.createElement('div'); k.className = 'wmk' + (o.ap ? ' ap' : ''); k.innerHTML = pin(); new g.Marker({ element: k, anchor: 'bottom' }).setLngLat([o.lo, o.la]).addTo(map);
      const H = { remove() { map.remove(); } }; watch(map, async () => { try { await load(); } catch (e) { return; } if (!el.isConnected) return; map.remove(); el.className = 'wmi'; el.innerHTML = ''; const F = flat(); H.remove = () => F.remove(); }); return H;
    } catch (e) { console.warn('Karte', e); }
    try { await load(); } catch (e) { err(); return null; } if (!el.isConnected) return null; el.innerHTML = ''; return flat();
  }
  /* ---- Tour als Video: Karte, Waben, Wespe und Ortsschild werden Bild für Bild auf eine Fläche 720 × 1280 gemalt und auf dem Gerät aufgenommen (MediaRecorder), nichts wird hochgeladen.
     Alle Waben sind gelb: Wer angemeldet ist, gehört nicht in ein Video zum Weitergeben. Die Quellenangabe muss im Bild bleiben. ---- */
  const MIME = ['video/mp4;codecs=avc1.640028', 'video/mp4;codecs=avc1.42E028', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'];
  const canRec = () => { try { return !!window.MediaRecorder && !!HTMLCanvasElement.prototype.captureStream && MIME.some(t => MediaRecorder.isTypeSupported(t)); } catch (e) { return false; } };
  const svgImg = h => { const i = new Image(); i.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(h.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ')); return i; }, IMG = {};
  const pinImg = A => { const k = A.length > 1 ? A.length + '×' : A[0].d; return IMG[k] || (IMG[k] = svgImg(pinH(A.map(x => ({ d: x.d, st: 'open' }))).replace('width="44" height="53"', 'width="176" height="212"').replace('class="hx"', 'stroke="#fff3c4"').replace('class="hs"', 'fill="#fff3c4"').replace('fill="#141414"/>', 'fill="#fff3c4"/>'))); };
  // Ortsschild auf die Fläche malen, gibt die Höhe zurück
  function signC(c, t, sub, cx, y, maxW) {
    let fs = 54; const f = () => { c.font = '700 ' + fs + 'px Oswald,system-ui,sans-serif'; }; f(); while (fs > 26 && c.measureText(t).width > maxW - 60) { fs -= 2; f(); } while (t.length > 4 && c.measureText(t).width > maxW - 60) t = t.slice(0, -2) + '…';
    const w1 = c.measureText(t).width; c.font = '600 24px system-ui,sans-serif'; const w = Math.min(maxW, Math.max(w1, sub ? c.measureText(sub).width : 0) + 60), h = fs + (sub ? 62 : 34), x = cx - w / 2, rr = (a, b, d, e, r) => { c.beginPath(); c.moveTo(a + r, b); c.arcTo(a + d, b, a + d, b + e, r); c.arcTo(a + d, b + e, a, b + e, r); c.arcTo(a, b + e, a, b, r); c.arcTo(a, b, a + d, b, r); c.closePath(); };
    c.fillStyle = '#f5c000'; rr(x, y, w, h, 14); c.fill(); c.strokeStyle = '#141414'; c.lineWidth = 4; rr(x + 7, y + 7, w - 14, h - 14, 9); c.stroke(); c.fillStyle = '#141414'; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.font = '700 ' + fs + 'px Oswald,system-ui,sans-serif'; c.fillText(t, cx, y + fs + 5); if (sub) { c.font = '600 24px system-ui,sans-serif'; c.fillText(sub, cx, y + fs + 40, maxW - 50); } return h;
  }
  function recorder(E, I, info) {
    const W = 720, H = 1280, top = 104, bot = 236, mh = H - top - bot, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d', { alpha: false }), map = E.map, dk = night(), bg = '#141414', type = MIME.find(t => MediaRecorder.isTypeSupported(t)), parts = [];
    const w0 = window.wexEgg && wexEgg.wsp ? wexEgg.wsp('fly', false, 172, false).replace(/style="overflow:visible"/, '') : '', wa = w0 && svgImg(w0), wb = w0 && svgImg(w0.replace(/<g class="wg".*?<\/g>/, '')); let raf = 0, fr = 0, wake = null;
    const paint = () => {
      const g = map.getCanvas(), cw = g.clientWidth, ch = g.clientHeight, s = Math.max(W / cw, mh / ch), ox = (W - cw * s) / 2, oy = top + (mh - ch * s) / 2, inf = info(); fr++;
      c.fillStyle = bg; c.fillRect(0, 0, W, H); c.save(); c.beginPath(); c.rect(0, top, W, mh); c.clip(); c.fillStyle = dk ? '#15140e' : '#f8f3e3'; c.fillRect(0, top, W, mh); c.drawImage(g, ox, oy, cw * s, ch * s);
      const at = q => { const p = map.project(q); return [ox + p.x * s, oy + p.y * s]; };
      groups(I, x => map.project([x.lo, x.la])).forEach(A => { const i = pinImg(A), cur = A.includes(inf.x), z = cur ? 1.25 : 1, p = at([A[0].lo, A[0].la]); if (!i.complete || !i.naturalWidth) return; c.globalAlpha = cur || inf.end ? 1 : .55; c.drawImage(i, p[0] - 50 * z, p[1] - 120 * z, 100 * z, 120 * z); c.globalAlpha = 1; });
      const w = E.wasp(); if (w && wa && wa.complete && wa.naturalWidth) { const p = at(w.at), y = p[1] + w.dy * s; c.save(); c.translate(p[0], y); c.scale(w.right ? -1 : 1, 1); c.drawImage(fr % 4 < 2 && wb.complete ? wb : wa, -78, -52, 156, 105); c.restore(); }
      c.textAlign = 'right'; c.textBaseline = 'alphabetic'; c.font = '16px system-ui,sans-serif'; const a = 'OpenFreeMap © OpenMapTiles © OpenStreetMap', aw = c.measureText(a).width; c.fillStyle = dk ? 'rgb(20 20 14/.75)' : 'rgb(255 255 255/.8)'; c.fillRect(W - aw - 16, top + mh - 26, aw + 16, 26); c.fillStyle = dk ? '#d9cfae' : '#333'; c.fillText(a, W - 8, top + mh - 8); c.restore();
      c.fillStyle = '#f5c000'; for (let x = -20; x < W; x += 44) { c.beginPath(); c.moveTo(x + 14, top - 12); c.lineTo(x + 38, top - 12); c.lineTo(x + 24, top); c.lineTo(x, top); c.fill(); }
      c.textAlign = 'left'; c.fillStyle = '#f5c000'; c.font = '700 44px Oswald,system-ui,sans-serif'; c.fillText(inf.title, 28, 62, 430); c.textAlign = 'right'; c.fillStyle = '#e9e2cb'; c.font = '600 28px system-ui,sans-serif'; c.fillText(inf.km + ' km', W - 28, 58);
      const y = top + mh + 18, h = signC(c, inf.town, inf.sub, W / 2, y, W - 60); c.textAlign = 'center'; c.fillStyle = '#fffbe9'; c.font = '700 32px system-ui,sans-serif'; c.fillText(inf.l1, W / 2, y + h + 44, W - 50); c.fillStyle = '#b9b09a'; c.font = '26px system-ui,sans-serif'; c.fillText(inf.l2, W / 2, y + h + 80, W - 50);
    };
    paint(); const st = cv.captureStream(30), R = new MediaRecorder(st, { mimeType: type, videoBitsPerSecond: 3e6 }); R.ondataavailable = e => { if (e.data && e.data.size) parts.push(e.data); };
    const onR = () => paint(); map.on('render', onR); const loop = () => { map.triggerRepaint(); raf = requestAnimationFrame(loop); }; loop();
    const vis = () => { try { if (document.hidden && R.state === 'recording') R.pause(); else if (!document.hidden && R.state === 'paused') R.resume(); } catch (e) {} }; document.addEventListener('visibilitychange', vis);
    try { navigator.wakeLock && navigator.wakeLock.request('screen').then(w => { wake = w; if (!raf) w.release(); }).catch(() => {}); } catch (e) {} R.start(1000);
    const end = () => { cancelAnimationFrame(raf); raf = 0; try { map.off('render', onR); } catch (e) {} document.removeEventListener('visibilitychange', vis); if (wake) wake.release().catch(() => {}); st.getTracks().forEach(t => t.stop()); };
    return { cancel() { try { if (R.state !== 'inactive') R.stop(); } catch (e) {} end(); }, stop: () => new Promise((ok, no) => { const t = setTimeout(() => { end(); no(new Error('Zeit')); }, 8000); R.onstop = () => { clearTimeout(t); end(); const ty = type.split(';')[0], b = new Blob(parts, { type: ty }); b.size > 1000 ? ok(new File([b], 'wex-tour.' + (ty === 'video/mp4' ? 'mp4' : 'webm'), { type: ty })) : no(new Error('leer')); }; R.requestData && R.state === 'recording' && R.requestData(); R.stop(); }) };
  }
  const km = (a, b) => { const r = Math.PI / 180, h = Math.sin((b.la - a.la) * r / 2) ** 2 + Math.cos(a.la * r) * Math.cos(b.la * r) * Math.sin((b.lo - a.lo) * r / 2) ** 2; return 12742 * Math.asin(Math.sqrt(h)); };
  async function show(o) {
    const back = document.activeElement, m = document.createElement('div'), I = o.items; m.className = 'wmp'; let E = null, on = true, sel = null, T = null, V = null, vu = ''; const canSend = f => { try { return !!(navigator.canShare && navigator.canShare({ files: [f] })); } catch (e) { return false; } }, unV = () => { V = null; if (vu) URL.revokeObjectURL(vu); vu = ''; const v = m.querySelector('.wmvd'); if (v) v.remove(); };   // T = Tour { i, run, km, tm }
    m.innerHTML = '<div class="wmb" role="dialog" aria-modal="true" aria-label="' + esc(o.title) + '"><div class="wmh"><h3>' + esc(o.title) + '</h3><button type="button" data-x="x" aria-label="Schließen">✕</button></div><div class="wmm" role="region" aria-label="Karte. Alle Termine stehen auch in der Liste darunter."><p class="wmn">Karte lädt …</p></div><div class="wmg">' +
      Object.keys(COL).filter(k => I.some(x => x.st === k)).map(k => '<span><i style="background:' + COL[k] + '"></i>' + LEG[k] + '</span>').join('') + '</div><div class="wml wmv" aria-live="polite"></div></div>';
    const q = s => m.querySelector(s), box = q('.wmv'), off = () => navigator.onLine === false;
    const close = () => { on = false; if (T) { clearTimeout(T.tm); if (T.rec) T.rec.cancel(); } unV(); removeEventListener('keydown', key, true); if (E) E.remove(); m.remove(); try { back && back.isConnected && back.focus({ preventScroll: true }); } catch (e) {} };
    const key = e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
    const acts = x => '<div class="wma">' + (o.open ? '<button type="button" class="btn' + (T ? ' sec' : '') + '" data-o="' + I.indexOf(x) + '">Zum Termin</button>' : '') + (x.url ? '<a class="btn sec" href="' + esc(x.url) + '" target="_blank" rel="noopener">In Karten-App</a>' : '') + '</div>', row = x => '<div class="wmr"><button type="button" data-g="' + I.indexOf(x) + '"><b>' + esc(x.t) + '</b><small>' + esc(x.s) + (x.ap ? ' · Lage ungefähr' : '') + '</small></button></div>';
    // Liste: alle Termine, nur die am angetippten Punkt oder die Tour
    const list = () => {
      if (V) { box.innerHTML = '<div class="wmto"><b>Dein Video ist fertig</b><span>' + (V.size / 1048576).toFixed(1).replace('.', ',') + ' MB</span></div><div class="wma"><button type="button" class="btn" data-x="vsend">' + (canSend(V) ? 'Teilen' : 'Speichern') + '</button>' + (canSend(V) ? '<button type="button" class="btn sec" data-x="vsave">Speichern</button>' : '') + '<button type="button" class="btn sec" data-x="all">Schließen</button></div>'; box.scrollTop = 0; return; }
      if (T && T.vid) { box.innerHTML = '<div class="wmto"><b>Video wird aufgenommen</b><span>' + (T.i + 1) + ' von ' + I.length + '</span></div><div class="wmpb"><i style="width:' + Math.round((T.i + 1) / I.length * 100) + '%"></i></div><p class="wmn">Bitte lass die App so lange offen.</p><div class="wma"><button type="button" class="btn sec" data-x="all">Abbrechen</button></div>'; box.scrollTop = 0; return; }
      if (T) { const x = I[T.i], end = T.i === I.length - 1 && !T.run; box.innerHTML = '<div class="wmto"><b>' + (end && T.end ? 'Tour geschafft!' : 'Termin ' + (T.i + 1) + ' von ' + I.length) + '</b><span>' + Math.round(T.km) + ' km Luftlinie</span></div>' + row(x) + '<div class="wma">' + (end ? '<button type="button" class="btn" data-x="tour">Nochmal</button>' + (E && E.gl && canRec() ? '<button type="button" class="btn sec" data-x="vid">Als Video</button>' : '') : '<button type="button" class="btn" data-x="pause">' + (T.run ? 'Pause' : 'Weiterfliegen') + '</button><button type="button" class="btn sec" data-x="next">Nächster</button>') + '<button type="button" class="btn sec" data-x="all">Beenden</button></div>'; box.scrollTop = 0; return; }
      const A = sel || I;
      box.innerHTML = (off() ? '<p class="wmn">Du bist offline. Die Karte selbst braucht Internet.</p>' : '') + (sel ? '<button type="button" class="wmt" data-x="all">‹ Alle ' + I.length + ' anzeigen</button>' : '') + A.map(x => row(x) + (A.length === 1 ? acts(x) : '')).join('') + (!sel && o.none ? '<p class="wmn">' + esc(o.none) + '</p>' : ''); box.scrollTop = 0;
    };
    const go = A => { if (V || (T && T.vid)) return; if (T) { clearTimeout(T.tm); T = null; E && E.clear(); } sel = A; list(); if (E) { E.fit(A); E.draw(A); } };
    const all = () => { if (T) { clearTimeout(T.tm); if (T.rec) T.rec.cancel(); } unV(); T = null; sel = null; list(); if (E) { E.clear(); E.fit(I); E.draw(null); } tb(); }, tb = () => { const b = q('.wmtb'); if (b) b.hidden = !!T || !!V; };
    // Video: an jedem Ort kurz warten, bis die Karte scharf ist; am Ende die Datei anbieten
    const vwait = () => { const t = T, t0 = Date.now(), look = () => { if (!on || T !== t) return; if (!E.ready() && Date.now() - t0 < 1800) { t.tm = setTimeout(look, 120); return; } t.tm = setTimeout(() => { if (T !== t) return; if (t.i < I.length - 1) hop(); else vend(); }, I.length > 15 ? 700 : 1100); }; look(); };
    const vend = () => { const t = T; t.end = true; E.stop(); E.view(I); t.tm = setTimeout(async () => { if (T !== t) return; try { const f = await t.rec.stop(); if (!on || T !== t) return; T = null; V = f; const v = document.createElement('video'); v.className = 'wmvd'; v.controls = v.playsInline = v.muted = v.loop = v.autoplay = true; v.src = vu = URL.createObjectURL(f); q('.wmm').append(v); list(); tb(); } catch (e) { console.warn('Video', e); if (!on || T !== t) return; all(); box.insertAdjacentHTML('afterbegin', '<p class="wmn">Das Video hat gerade nicht geklappt. Bitte versuch es nochmal.</p>'); } }, 3600); };
    const vid = () => {
      unV(); sel = null; E.clear(); T = { i: 0, run: true, km: 0, tm: 0, vid: true }; const t = T; list(); tb(); E.fit([I[0]]); E.draw([I[0]]); E.begin(I[0]);
      const info = () => { const x = I[t.i], g = x.o || {}; return t.end ? { x: null, end: true, title: o.title, km: Math.round(t.km), town: I.length + ' Termine', sub: Math.round(t.km) + ' km Luftlinie', l1: 'Tour geschafft!', l2: 'Wexhainer Narrenzunft' } : { x, title: o.title, km: Math.round(t.km), town: g.n || x.t, sub: g.r || '', l1: x.t, l2: x.s.split(' · ')[0] }; };
      Promise.resolve(document.fonts && document.fonts.load ? document.fonts.load('700 40px Oswald').catch(() => {}) : 0).then(async () => { const t0 = Date.now(); await new Promise(r => setTimeout(r, 1250)); while (on && T === t && !E.ready() && Date.now() - t0 < 6000) await new Promise(r => setTimeout(r, 120)); if (!on || T !== t) return; try { t.rec = recorder(E, I, info); t.tm = setTimeout(vwait, 1300); } catch (e) { console.warn('Video', e); all(); box.insertAdjacentHTML('afterbegin', '<p class="wmn">Dein Gerät kann hier leider kein Video aufnehmen.</p>'); } });
    };
    const vsave = () => { const a = document.createElement('a'); a.href = vu; a.download = V.name; document.body.append(a); a.click(); a.remove(); };
    const wait = () => { if (T.vid) return vwait(); clearTimeout(T.tm); if (T.run && T.i < I.length - 1) T.tm = setTimeout(hop, 2200); else { if (T.i === I.length - 1) T.end = true; T.run = false; list(); } };
    const hop = () => { if (!on || !T || T.i >= I.length - 1) return; clearTimeout(T.tm); const t = T, a = I[t.i], b = I[t.i + 1]; t.i++; t.km += km(a, b); list(); E.draw([b]); E.fly(a, b, () => { if (on && T === t) wait(); }, t.vid); };
    const tour = () => { T = { i: 0, run: !calm(), km: 0, tm: 0 }; sel = null; list(); tb(); E.fit([I[0]]); E.draw([I[0]]); E.begin(I[0]); wait(); };
    addEventListener('keydown', key, true); document.body.append(m); m.addEventListener('touchstart', e => e.stopPropagation(), { passive: true }); list(); q('[data-x=x]').focus({ preventScroll: true });
    m.addEventListener('click', e => {
      if (e.target === m) return close(); const b = e.target.closest('button'); if (!b) return; const x = b.dataset.x; if (x === 'x') return close(); if (b.dataset.o) { const y = I[+b.dataset.o]; close(); return o.open(y.id); }
      if (x === 'vid') return E && E.gl && vid(); if (x === 'vsave') return vsave(); if (x === 'vsend') { if (!canSend(V)) return vsave(); navigator.share({ files: [V] }).catch(e => { if (e && e.name !== 'AbortError') vsave(); }); return; }
      if (x === 'all') return all(); if (x === 'tour') return E && (E.clear(), tour()); if (x === 'next') { T.run = T.run && !calm(); return hop(); } if (x === 'pause') { T.run = !T.run; list(); return T.run ? hop() : clearTimeout(T.tm); }
      if (b.dataset.g) { go([I[+b.dataset.g]]); tb(); }
    });
    const el = q('.wmm'), pre = document.createElement('div'); pre.className = 'wmc';
    try { await Promise.resolve(); el.append(pre); const e = await engine(pre, I, A => { go(A); tb(); }, N => { E = N; const r = q('[data-x=vid]'); if (r) r.remove(); if (T) { clearTimeout(T.tm); if (T.rec) T.rec.cancel(); T = null; list(); tb(); } if (sel) { E.fit(sel); E.draw(sel); } }); if (!on) return e.remove(); E = e; el.querySelector('.wmn').remove(); } catch (e) { if (on) { el.innerHTML = '<p class="wmn">Die Karte lädt gerade nicht. Die Liste geht trotzdem.</p>'; } return; }
    if (I.length > 1) { const b = document.createElement('div'); b.className = 'wmtb'; b.innerHTML = '<button type="button" class="btn sm" data-x="tour">▶ Tour abfliegen</button>' + (E.gl && canRec() ? '<button type="button" class="btn sm" data-x="vid">🎬 Als Video</button>' : ''); el.append(b); } if (sel || I.length === 1) { E.fit(sel || I); E.draw(sel); }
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
    const set = (p, go) => { sel = p; ok.disabled = false; st.innerHTML = p.n ? '<b>' + esc(p.n) + '</b>' : 'Punkt gesetzt.'; if (!mark) mark = L.marker([p.la, p.lo], { keyboard: false, interactive: false, icon: L.divIcon({ className: 'wmk', html: PIN(COL.open), iconSize: [44, 53], iconAnchor: [22, 52] }) }).addTo(map); else mark.setLatLng([p.la, p.lo]); if (go) map.setView([p.la, p.lo], Math.max(map.getZoom(), 16)); };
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
    const c0 = o.cur || o.near; map = L.map(q('.wmm'), { zoomControl: true, attributionControl: true }).setView(c0 ? [c0.la, c0.lo] : [48.6, 9.4], o.cur ? 16 : c0 ? 13 : 8); skin(map);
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
    '.wmi{height:190px;border-radius:12px;border:1px solid var(--line);isolation:isolate;overflow:hidden;font:inherit;cursor:pointer}.wmi>.wmn{margin:12px}.wmh{display:flex;align-items:center;gap:10px}.wmh h3{flex:1;min-width:0}.wmh button{flex:none;width:44px;height:44px;margin:-8px -8px -8px 0;border:0;background:none;color:inherit;font-size:20px;cursor:pointer}.wmg{display:flex;flex-wrap:wrap;gap:4px 14px;font-size:.85rem;color:var(--mu)}.wmg span{display:inline-flex;align-items:center;gap:6px}.wmg i{width:12px;height:12px;border-radius:50%;border:1px solid #141414}.wmv{max-height:42%}.wmv .wma{padding:10px 0 2px}.wmv a.btn{display:flex;align-items:center;justify-content:center;text-align:center;text-decoration:none}.wmv .wmt{color:var(--mu)}.wmm{position:relative}.wmm>.wmc{position:absolute;inset:0}.wmm>.wmn{margin:12px}.wmk{cursor:pointer;padding:0;background:none;border:0}.wmk span{display:block;transform-origin:50% 100%;transition:transform .2s}.wmk svg{display:block;filter:drop-shadow(0 2px 3px rgb(0 0 0/.45))}.wmk.ap .hx{stroke-dasharray:4 2.500}.wmk.dim{opacity:.4!important}.wmk.sel span{transform:scale(1.18)}.wmk.sel::after{content:"";position:absolute;left:50%;bottom:-7px;width:30px;height:14px;margin-left:-15px;border:2px solid #f5c000;border-radius:50%;animation:wmring 1.600s ease-out infinite;z-index:-1}@keyframes wmring{from{transform:scale(.4);opacity:1}to{transform:scale(1.800);opacity:0}}@keyframes wmdrop{from{transform:translateY(-60px);opacity:0}to{transform:none;opacity:1}}@media(prefers-reduced-motion:reduce){.wmk.sel::after{animation:none}}' +
    '.wmw{pointer-events:none;z-index:6;filter:drop-shadow(0 10px 6px rgb(0 0 0/.4))}.wmtb{position:absolute;right:10px;top:10px;z-index:7;display:flex;flex-direction:column;align-items:flex-end;gap:8px}.wmtb .btn{width:auto;margin:0;box-shadow:0 2px 8px rgb(0 0 0/.35)}.wmvd{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;background:#141414;z-index:8}.wmpb{height:8px;border-radius:4px;background:var(--line);margin:8px 4px;overflow:hidden}.wmpb i{display:block;height:100%;background:#f5c000;transition:width .4s}.wmtb[hidden]{display:none}.wmto{display:flex;justify-content:space-between;gap:10px;padding:2px 4px;font-size:.9rem}.wmto span{color:var(--mu)}.wmv .wma{flex-wrap:wrap}.wmv .wma .btn{min-width:88px;padding-left:8px;padding-right:8px}.wmk .hx{stroke:#141414}.wmk .hs{fill:#141414}[data-theme=dark] .wmk .hx{stroke:#fff3c4}[data-theme=dark] .wmk .hs{fill:#fff3c4}.maplibregl-ctrl-top-left .maplibregl-ctrl-group button{width:44px;height:44px}.maplibregl-ctrl-bottom-right .maplibregl-ctrl.maplibregl-ctrl-attrib{font-size:10px;line-height:1.5;padding:1px 5px;background:rgb(255 255 255/.75)}[data-theme=dark] .maplibregl-ctrl-bottom-right .maplibregl-ctrl.maplibregl-ctrl-attrib{background:rgb(20 20 14/.75)}[data-theme=dark] .maplibregl-ctrl-attrib a{color:#d9cfae}[data-theme=dark] .maplibregl-ctrl-group{background:#f5c000}';
  document.head.append(s);
  return { pick, show, mini, mk };
})();

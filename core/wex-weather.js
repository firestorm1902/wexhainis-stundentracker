/* WexWetter – Wetter für einen Ort (WexApps Startseite, WexUmzug Termine). Alles hängt an window.wexWeather:
   search(text) → Promise<[{ n, r, la, lo }]>   Orte suchen (n = Name, r = Region)
   guess(text)  → Promise<Ort|null>             Ort aus freiem Text raten („Nachtumzug Haslach“), Ergebnis bleibt auf dem Gerät
   load(ort)    → Promise<Wetter|null>          Vorhersage für 16 Tage; 1 Stunde gültig, ohne Netz der letzte Stand
   peek(ort), peekGuess(text)                   dasselbe sofort aus dem Speicher (undefined = noch nie geladen)
   day(w, '2027-01-16', '14:00') → { t, ic, max, min, rain, gust, at, far } | null   ein Tag, at = Werte zur Uhrzeit
   stand(w) = „Stand 14:05 Uhr“ · icon(code, nacht, größe), text(code) · cardH(ort, w) = Karte · pick({ title, text, cur, geo, off, done }) = Ort wählen
   renew(ort, knopf) → Promise<Text>            Knopf „Aktualisieren“: lädt sofort neu (höchstens einmal pro Minute), Text = Meldung für den Toast
   newB(attr) = runder Knopf dafür
   CREDIT = Pflichtangabe zur Quelle (Open-Meteo, CC BY 4.0), muss überall stehen, wo Wetter gezeigt wird.
   Daten gehen direkt vom Gerät an Open-Meteo (kostenlos, nicht kommerziell). Koordinaten auf etwa 1 km gerundet. In der Übung nur Beispielwerte. */
window.wexWeather = (function () {
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const mem = {}, ls = {   // geparst merken, weil beim Zeichnen oft nachgesehen wird
    get(k) { try { const s = localStorage.getItem(k) || 'null'; if (!mem[k] || mem[k].s !== s) mem[k] = { s, v: JSON.parse(s) }; return mem[k].v; } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} } };
  const demo = () => !!window.__DEMO, H1 = 36e5, r2 = x => Math.round(x * 100) / 100;
  const CREDIT = '<a class="wxcr" href="https://open-meteo.com/" target="_blank" rel="noopener">Wetterdaten: Open-Meteo.com</a>';
  const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  async function get(url) {
    const c = new AbortController(), t = setTimeout(() => c.abort(), 10000);
    try { const r = await fetch(url, { signal: c.signal, referrerPolicy: 'no-referrer', credentials: 'omit' }); if (!r.ok) throw new Error('HTTP ' + r.status); return await r.json(); } finally { clearTimeout(t); }
  }

  /* ---- Wetterlage: WMO-Code → Text und Strich-Symbol ---- */
  const KIND = c => c === 0 ? 'sun' : c <= 2 ? 'part' : c === 3 ? 'cloud' : c <= 48 ? 'fog' : c <= 57 ? 'driz' : c <= 67 ? 'rain' : c <= 77 ? 'snow' : c <= 82 ? 'rain' : c <= 86 ? 'snow' : 'storm';
  const TXT = { 0: 'Klar', 1: 'Meist klar', 2: 'Teils bewölkt', 3: 'Bedeckt', 45: 'Nebel', 48: 'Nebel mit Reif', 51: 'Leichter Niesel', 53: 'Niesel', 55: 'Starker Niesel', 56: 'Gefrierender Niesel', 57: 'Gefrierender Niesel', 61: 'Leichter Regen', 63: 'Regen', 65: 'Starker Regen', 66: 'Gefrierender Regen', 67: 'Gefrierender Regen', 71: 'Leichter Schneefall', 73: 'Schneefall', 75: 'Starker Schneefall', 77: 'Schneegriesel', 80: 'Leichte Schauer', 81: 'Schauer', 82: 'Starke Schauer', 85: 'Schneeschauer', 86: 'Starke Schneeschauer', 95: 'Gewitter', 96: 'Gewitter mit Hagel', 99: 'Gewitter mit Hagel' };
  const text = c => TXT[c] || 'Wechselhaft', CL = 'M7 17a4 4 0 01-.5-7.970A5.500 5.500 0 0117 8.600 4.200 4.200 0 0117 17z', CU = 'M7 14a4 4 0 01-.5-7.970A5.500 5.500 0 0117 5.600 4.200 4.200 0 0117 14z';
  const SV = {
    sun: '<circle cx="12" cy="12" r="4.200"/><path d="M12 2.500v2M12 19.500v2M2.500 12h2M19.500 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M18.700 5.300l-1.400 1.400M6.700 17.300l-1.400 1.400"/>',
    moon: '<path d="M20 14.500A8.500 8.500 0 119.500 4a7 7 0 0010.500 10.500z"/>',
    part: '<path d="M8 6.200A3.600 3.600 0 0114.600 8M9 2v1.200M4.200 4.200l.9.9M2.500 9h1.200M13.800 4.200l-.9.9"/><path d="M8 20a3.700 3.700 0 01-.4-7.400A5 5 0 0117 12.200 3.900 3.900 0 0117 20z"/>',
    cloud: '<path d="' + CL + '"/>', fog: '<path d="' + CU + 'M4 18h12M8 21h12"/>', driz: '<path d="' + CU + 'M9 18v.5M13 18v.5M11 21v.5M15 21v.5"/>',
    rain: '<path d="' + CU + 'M8.500 17l-1 4M12.500 17l-1 4M16.500 17l-1 4"/>', snow: '<path d="' + CU + 'M8 18h.01M12 18h.01M16 18h.01M10 21h.01M14 21h.01"/>', storm: '<path d="' + CU + 'M12.500 13l-2.500 4h4l-2.500 4.500"/>' };
  const icon = (c, night, sz) => { const k = KIND(c); return '<svg class="wxi wx-' + k + '" viewBox="0 0 24 24" width="' + (sz || 20) + '" height="' + (sz || 20) + '" aria-hidden="true">' + SV[night && k === 'sun' ? 'moon' : k] + '</svg>'; };

  /* ---- Orte ---- */
  const CC = ['DE', 'CH', 'AT', 'FR', 'LI', 'LU'], reg = x => [x.admin3 || x.admin2 || x.admin1 || '', x.country_code !== 'DE' ? x.country || '' : ''].filter(Boolean).join(', ');
  const geo = async (q, n) => ((await get('https://geocoding-api.open-meteo.com/v1/search?name=' + encodeURIComponent(q) + '&count=' + n + '&language=de&format=json')).results || []).filter(x => CC.includes(x.country_code) && /^PPL/.test(x.feature_code || ''));
  const mk = x => ({ n: String(x.name).slice(0, 60), r: reg(x).slice(0, 80), la: r2(x.latitude), lo: r2(x.longitude) });
  async function search(q) {
    q = String(q || '').trim().slice(0, 60); if (q.length < 2) return [];
    if (demo()) return [{ n: 'Musterstadt', r: 'Übungsland', la: 1, lo: 1 }];
    const L = (await geo(q, 50)).sort((a, b) => (b.country_code === 'DE') - (a.country_code === 'DE')).map(mk), seen = new Set(); return L.filter(p => { const k = p.n + '|' + p.r; if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 8);
  }
  const norm = s => String(s).toLowerCase().replace(/ß/g, 'ss').replace(/[^\p{L}\d]+/gu, ' ').trim().replace(/^sankt /, 'st ');
  // Wörter, die in Terminen vorkommen und keine Orte meinen
  const NO = new Set(('umzug nachtumzug umzüge narrensprung sprung narrentreffen treffen fasnet fasnacht fasching fasent fastnacht jubiläum jubiläumsumzug großer grosser kleiner kinderumzug fackelumzug hexennacht nacht brauchtumsabend abend ball zunft narrenzunft narren hexen wespen guggen verein vereinsheim treffpunkt aufstellung rathaus marktplatz festplatz parkplatz bahnhof halle festhalle stadthalle turnhalle schule kirche gasthaus ortsmitte zelt festzelt aufbau abbau intern interne veranstaltung party fest dorffest sommerfest weihnachtsfeier versammlung probe uhr bus abfahrt samstag sonntag montag dienstag mittwoch donnerstag freitag schmutziger schmotziger rosenmontag aschermittwoch januar februar märz november dezember jahre jahr der die das den dem des und mit von vom zum zur bei beim für aus auf').split(' '));
  const GK = 'wexwx_guess', key = s => norm(s).slice(0, 160);
  function cands(s) {
    const W = String(s || '').replace(/[()„“"',;:|/·–]/g, ' , ').split(/\s+/), up = w => /^\p{Lu}[\p{L}.-]{2,}$/u.test(w) && !NO.has(norm(w)) && !/(umzug|treffen|sprung|halle|platz|straße|strasse|feier)$/i.test(w), out = [], add = (i, first) => {
      if (!up(W[i]) || /^(gasthaus|gasthof|hotel|restaurant|wirtshaus)$/i.test(W[i - 1] || '')) return; const L = [];
      if (/^(Bad|St\.?|Sankt|Markt|Neu|Alt|Ober|Unter)$/.test(W[i]) && W[i + 1]) L.push(W[i] + ' ' + W[i + 1]);
      if (/^(am|im|an|ob|bei|in)$/.test(W[i + 1] || '') && /^\p{Lu}/u.test(W[i + 2] || '')) L.push(W[i] + ' ' + W[i + 1] + ' ' + W[i + 2]);
      L.push(W[i]); first ? out.unshift(...L) : out.push(...L); };
    W.forEach((w, i) => add(i, false)); W.forEach((w, i) => { if (/^(in|nach|\d{5})$/i.test(w)) add(i + 1, true); }); return [...new Set(out)].slice(0, 5);
  }
  const peekGuess = s => { if (demo()) return { n: cands(s)[0] || 'Musterstadt', r: '', la: 1, lo: 1 }; const g = (ls.get(GK) || {})[key(s)]; return g && (g.p || Date.now() - g.t < 7 * 24 * H1) ? g.p : undefined; };
  const run = {}, once = (k, f) => run[k] || (run[k] = f().finally(() => { delete run[k]; }));
  function guess(s) {
    const old = peekGuess(s); if (old !== undefined) return Promise.resolve(old);
    return once('g' + key(s), async () => {
      let p = null;
      for (const c of cands(s)) { // „St. Georgen“ passt auch zu „St. Georgen im Schwarzwald“; bei mehreren gleichen Namen zählt der größte Ort. Ist keiner bekannt größer: lieber kein Wetter als das vom falschen Weiler
        const q = norm(c), L = (await geo(c.replace(/^St\.? /, 'Sankt '), 20)).filter(x => norm(x.name) === q || (norm(x.name).startsWith(q + ' ') && /^(im|am|an|in|ob|bei) /.test(norm(x.name).slice(q.length + 1)))); if (!L.length || (L.length > 1 && !q.includes(' ') && !L.some(x => x.population > 0))) continue; const de = L.filter(x => x.country_code === 'DE'); p = mk((de.length ? de : L).sort((a, b) => (b.population || 0) - (a.population || 0))[0]); if (L.length > 1) p.am = 1; break; }
      const m = ls.get(GK) || {}, ks = Object.keys(m); if (ks.length > 150) ks.sort((a, b) => m[a].t - m[b].t).slice(0, 50).forEach(k => delete m[k]); m[key(s)] = { p, t: Date.now() }; ls.set(GK, m); return p;
    });
  }

  /* ---- Vorhersage ---- */
  const WK = 'wexwx_data', id = p => r2(p.la) + ',' + r2(p.lo);
  function demoW() {
    const d = [...Array(16)].map((x, i) => { const t = new Date(); t.setDate(t.getDate() + i); return iso(t); }), c = [2, 0, 3, 61, 71, 2, 1];
    return { t: Date.now(), cur: { c: 2, x: 6, f: 4, d: 1 }, d, dc: d.map((x, i) => c[i % 7]), hi: d.map((x, i) => 7 - i % 5), lo: d.map((x, i) => -(i % 4)), rn: d.map((x, i) => [10, 0, 20, 80, 70, 15, 5][i % 7]), g: d.map(() => 25), hx: d.flatMap(() => [...Array(24)].map((x, h) => Math.round(6 - Math.abs(14 - h) / 2))), hr: d.flatMap(() => Array(24).fill(10)), hc: d.flatMap(() => Array(24).fill(2)) };
  }
  const peek = p => demo() ? demoW() : ((ls.get(WK) || {})[id(p)] || {}).w;
  const fresh = p => demo() || (w => !!w && Date.now() - w.t < H1)(peek(p));
  function load(p, force) {
    if (demo()) return Promise.resolve(demoW()); const old = peek(p); if (!force && fresh(p)) return Promise.resolve(old); if (navigator.onLine === false) return Promise.resolve(old || null);
    return once('w' + id(p), async () => {
      try {
        const j = await get('https://api.open-meteo.com/v1/forecast?latitude=' + r2(p.la) + '&longitude=' + r2(p.lo) + '&current=temperature_2m,apparent_temperature,weather_code,is_day&hourly=temperature_2m,precipitation_probability,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_gusts_10m_max&timezone=Europe%2FBerlin&forecast_days=16');
        const R = a => (a || []).map(x => x == null ? null : Math.round(x)), D = j.daily, C = j.current, H = j.hourly;
        const w = { t: Date.now(), cur: { c: C.weather_code, x: Math.round(C.temperature_2m), f: Math.round(C.apparent_temperature), d: C.is_day }, d: D.time, dc: D.weather_code, hi: R(D.temperature_2m_max), lo: R(D.temperature_2m_min), rn: R(D.precipitation_probability_max), g: R(D.wind_gusts_10m_max), hx: R(H.temperature_2m), hr: R(H.precipitation_probability), hc: H.weather_code };
        const m = ls.get(WK) || {}; m[id(p)] = { w }; const ks = Object.keys(m); if (ks.length > 12) ks.sort((a, b) => m[a].w.t - m[b].w.t).slice(0, ks.length - 12).forEach(k => delete m[k]); ls.set(WK, m); return w;
      } catch (e) { console.warn('Wetter', e); fail[id(p)] = Date.now(); return old || null; }
    });
  }
  // Knopf „Aktualisieren“: dreht sich, solange geladen wird
  async function renew(p, b) {
    if (navigator.onLine === false) return 'Du bist offline. Es bleibt beim letzten Stand.';
    const old = peek(p); if (!demo() && old && Date.now() - old.t < 6e4) return 'Das Wetter ist schon aktuell.';
    if (b) { b.classList.add('wxld'); b.disabled = true; }
    try { const [w] = await Promise.all([load(p, true), new Promise(r => setTimeout(r, 600))]); return w && (demo() || !old || w.t !== old.t) ? 'Wetter aktualisiert.' : 'Fehler: Das Wetter lädt gerade nicht. Versuch es später nochmal.'; }
    finally { if (b) { b.classList.remove('wxld'); b.disabled = false; } }
  }
  const NEW = '<svg class="wxi" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M21 4v6h-6M3 20v-6h6M20.300 10A8.500 8.500 0 006 6.300L3 9M3.700 14A8.500 8.500 0 0018 17.700l3-2.700"/></svg>';
  const newB = attr => '<button type="button" class="wxnb" ' + attr + ' data-nobusy aria-label="Wetter aktualisieren" title="Wetter aktualisieren">' + NEW + '</button>';
  const fail = {}, failed = p => Date.now() - (fail[id(p)] || 0) < 5 * 6e4;   // nach einem Fehler 5 Minuten Ruhe
  function day(w, date, time) {
    const i = w ? w.d.indexOf(date) : -1; if (i < 0 || w.hi[i] == null || w.dc[i] == null) return null;
    const m = /(\d{1,2})(?:[:.]\d{2}|\s*uhr)/i.exec(String(time || '')), h = m && +m[1] < 24 ? +m[1] : -1, k = i * 24 + h, away = Math.round((new Date(date + 'T12:00') - new Date(iso(new Date()) + 'T12:00')) / 864e5);
    return { c: w.dc[i], t: text(w.dc[i]), max: w.hi[i], min: w.lo[i], rain: w.rn[i], gust: w.g[i], at: h >= 0 && w.hx[k] != null ? { h, x: w.hx[k], r: w.hr[k], c: w.hc[k] } : null, far: away > 7 };
  }

  /* ---- Karte: jetzt, aufgeklappt die nächsten Stunden und 7 Tage ---- */
  // „Stand 14:05 Uhr“, an anderen Tagen mit Datum: wann die Vorhersage zuletzt geholt wurde
  const stand = w => { const d = new Date(w.t); return 'Stand ' + (iso(d) === iso(new Date()) ? '' : d.toLocaleDateString('de-DE', { day: 'numeric', month: 'numeric' }) + ', ') + d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) + ' Uhr'; };
  const wet = n => n == null ? '' : '<span class="wxr">' + n + ' %</span>', WD = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
  function cardH(p, w) {
    const today = iso(new Date()), i = Math.max(0, w.d.indexOf(today)), old = Date.now() - w.t > 2 * H1, h0 = i * 24 + new Date().getHours(), c = old ? { c: w.hc[h0], x: w.hx[h0], f: null, d: 1 } : w.cur;
    if (w.d.indexOf(today) < 0 || c.x == null) return '<div class="card wxc"><div class="wxh"><span class="wxm"><b>' + esc(p.n) + '</b><small>Das Wetter ist gerade nicht verfügbar.</small></span><button type="button" class="btn sec sm" data-wxpick>Ort ändern</button></div></div>';
    const hrs = [...Array(12)].map((x, k) => h0 + k).filter(k => w.hx[k] != null), days = w.d.map((d, k) => k).slice(i, i + 7);
    return '<details class="card wxc" data-k="wx"><summary aria-label="Wetter in ' + esc(p.n) + ': ' + text(c.c) + ', ' + c.x + ' Grad. Tippen für die Vorhersage."><span class="wxh">' + icon(c.c, !c.d, 44) + '<b class="wxt">' + c.x + '°</b><span class="wxm"><b>' + esc(p.n) + '</b><small>' + text(c.c) + (c.f != null && Math.abs(c.f - c.x) > 2 ? ', gefühlt ' + c.f + '°' : '') + '</small><small>' + w.hi[i] + '° / ' + w.lo[i] + '°' + (w.rn[i] != null ? ' · ' + (KIND(w.dc[i]) === 'snow' ? 'Schnee' : 'Regen') + '\u00a0' + w.rn[i] + '\u00a0%' : '') + '</small><small>' + stand(w) + '</small></span></span></summary>' +
      '<div class="wxhs" tabindex="0" role="group" aria-label="Nächste Stunden">' + hrs.map((k, n) => '<span><small>' + (n ? k % 24 + ' Uhr' : 'Jetzt') + '</small>' + icon(w.hc[k], k % 24 < 7 || k % 24 > 20, 24) + '<b>' + w.hx[k] + '°</b>' + wet(w.hr[k]) + '</span>').join('') + '</div>' +
      '<div class="wxds">' + days.map((k, n) => '<div><b>' + (n ? WD[new Date(w.d[k] + 'T12:00').getDay()] : 'Heute') + '</b>' + icon(w.dc[k], false, 24) + '<span>' + text(w.dc[k]) + '</span>' + wet(w.rn[k]) + '<span class="wxhl"><b>' + w.hi[k] + '°</b> ' + w.lo[k] + '°</span></div>').join('') + '</div>' +
      '<div class="wxf"><span class="wxfb"><button type="button" class="btn sec sm" data-wxnew data-nobusy>' + NEW + ' Aktualisieren</button><button type="button" class="btn sec sm" data-wxpick>Ort ändern</button></span><small>' + 'Aktualisiert sich stündlich.<br>' + CREDIT + '</small></div></details>';
  }

  /* ---- Ort wählen ---- */
  async function here() {
    if (!navigator.geolocation) throw new Error('Dieses Gerät kann keinen Standort bestimmen.');
    const c = await new Promise((res, rej) => navigator.geolocation.getCurrentPosition(p => res(p.coords), e => rej(new Error(e.code === 1 ? 'Kein Zugriff auf den Standort. Such den Ort einfach über den Namen.' : 'Standort nicht gefunden. Such den Ort einfach über den Namen.')), { timeout: 15000, maximumAge: 6e5 }));
    const la = r2(c.latitude), lo = r2(c.longitude); let n = 'Dein Standort';
    try { const a = (await get('https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=' + la + '&lon=' + lo + '&zoom=12&accept-language=de')).address || {}; n = a.town || a.city || a.village || a.municipality || n; } catch (e) {}
    return { n: String(n).slice(0, 60), r: '', la, lo };
  }
  // o: title, text, cur (Ort), geo = Knopf „Meinen Standort“, off = Text des Knopfs „ohne Ort“, done(ort | null)
  function pick(o) {
    const back = document.activeElement, m = document.createElement('div'); m.className = 'wxp'; let L = [], seq = 0, tm = 0;
    m.innerHTML = '<div class="wxb" role="dialog" aria-modal="true" aria-label="' + esc(o.title || 'Ort wählen') + '"><h3>' + esc(o.title || 'Ort wählen') + '</h3>' + (o.text ? '<p>' + esc(o.text) + '</p>' : '') + '<input type="search" placeholder="Ort suchen" aria-label="Ort suchen" maxlength="60" autocomplete="off" enterkeyhint="search"><div class="wxl" aria-live="polite"></div><div class="wxa">' + (o.geo ? '<button type="button" class="btn sec sm" data-x="geo">Meinen Standort nehmen</button>' : '') + (o.off ? '<button type="button" class="btn sec sm" data-x="off">' + esc(o.off) + '</button>' : '') + '<button type="button" class="btn sec sm" data-x="x">Abbrechen</button></div>' + (o.geo ? '<small>Dein Standort geht auf etwa 1 km gerundet an Open-Meteo (Wetter) und OpenStreetMap (Ortsname). Gespeichert wird der Ort nur auf diesem Gerät.</small>' : '') + '</div>';
    const inp = m.querySelector('input'), box = m.querySelector('.wxl'), say = t => { box.innerHTML = '<p class="wxn">' + esc(t) + '</p>'; };
    const close = () => { clearTimeout(tm); seq++; removeEventListener('keydown', esck, true); m.remove(); try { back && back.focus({ preventScroll: true }); } catch (e) {} }, done = p => { close(); o.done(p); };
    const esck = e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
    const find = async () => {
      const q = inp.value.trim(), s = ++seq; if (q.length < 2) { box.innerHTML = ''; return; }
      try { L = await search(q); } catch (e) { if (s === seq) say(navigator.onLine === false ? 'Du bist offline. Die Suche braucht Internet.' : 'Die Suche klappt gerade nicht. Bitte versuch es später nochmal.'); return; }
      if (s !== seq) return; if (!L.length) return say('Kein Ort gefunden. Prüfe die Schreibweise.');
      box.innerHTML = L.map((p, i) => '<button type="button" data-i="' + i + '"><b>' + esc(p.n) + '</b><small>' + esc(p.r) + '</small></button>').join('');
    };
    inp.addEventListener('input', () => { clearTimeout(tm); tm = setTimeout(find, 350); }); inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); clearTimeout(tm); find(); } });
    m.addEventListener('click', async e => {
      if (e.target === m) return close(); const b = e.target.closest('button'); if (!b) return; if (b.dataset.i) return done(L[+b.dataset.i]); const x = b.dataset.x;
      if (x === 'x') return close(); if (x === 'off') return done(null);
      if (x === 'geo') { b.disabled = true; say('Standort wird gesucht …'); const s = ++seq; try { const p = await here(); if (s === seq) done(p); } catch (er) { if (s === seq) { say(er.message); b.disabled = false; } } }
    });
    addEventListener('keydown', esck, true); document.body.append(m); setTimeout(() => inp.focus(), 40);
  }

  const st = document.createElement('style');
  st.textContent = '.wxi{fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;flex:none;vertical-align:-.28em}.wxcr{color:inherit;font-size:.78rem}' +
    '.wxc{padding:0;overflow:hidden}.wxc summary{list-style:none;color:var(--ink);cursor:pointer;padding:12px 14px;position:relative}.wxc summary::-webkit-details-marker{display:none}.wxc summary::marker{content:""}.wxc summary::before{display:none}.wxc summary::after{content:"";position:absolute;right:18px;top:50%;width:9px;height:9px;border:solid var(--mu);border-width:0 2px 2px 0;transform:translateY(-70%) rotate(45deg)}.wxc[open] summary::after{transform:translateY(-30%) rotate(-135deg)}.wxc summary:focus-visible{outline:3px solid var(--wy);outline-offset:-3px}' +
    '.wxh{display:flex;align-items:center;gap:12px;padding-right:26px}div.wxh{padding:12px 14px}.wxt{font-size:2rem;line-height:1}.wxm{flex:1;min-width:0}.wxm b,.wxm small{display:block;overflow-wrap:anywhere}.wxm small{color:var(--mu);font-size:.86rem}' +
    '.wxhs{display:flex;gap:4px;overflow-x:auto;padding:10px 10px;border-top:1px solid var(--line);scrollbar-width:none}.wxhs::-webkit-scrollbar{display:none}.wxhs>span{flex:0 0 58px;display:flex;flex-direction:column;align-items:center;gap:4px}.wxhs small{color:var(--mu);font-size:.78rem;white-space:nowrap}.wxr{color:var(--mu);font-size:.78rem}' +
    '.wxds{border-top:1px solid var(--line);padding:6px 14px}.wxds>div{display:flex;align-items:center;gap:10px;min-height:38px;font-size:.92rem}.wxds>div>b{width:3.2em}.wxds>div>span:nth-of-type(1){flex:1;min-width:0}.wxhl{white-space:nowrap;color:var(--mu);min-width:4.6em;text-align:right}.wxhl b{color:var(--ink)}' +
    '.wxf{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;border-top:1px solid var(--line);padding:10px 14px;color:var(--mu)}.wxf .btn{flex:none}.wxfb{display:flex;gap:8px;flex-wrap:wrap}.wxnb{flex:none;width:44px;height:44px;margin:-4px -6px -4px auto;border:0;border-radius:50%;background:none;color:var(--mu);display:flex;align-items:center;justify-content:center;padding:0;cursor:pointer}.wxnb:focus-visible{outline:3px solid var(--wy)}.wxld .wxi{animation:wxsp .8s linear infinite}@keyframes wxsp{to{transform:rotate(360deg)}}@media(prefers-reduced-motion:reduce){.wxld .wxi{animation:none;opacity:.4}}' +
    '.wxp{position:fixed;inset:0;z-index:300;background:rgb(0 0 0/.5);display:flex;align-items:flex-start;justify-content:center;padding:calc(env(safe-area-inset-top,0px) + 8vh) 14px 14px;overflow:auto}.wxb{background:var(--card);color:var(--ink);border-radius:18px;padding:18px;width:100%;max-width:420px}.wxb h3{margin:0 0 6px}.wxb p{margin:0 0 10px;color:var(--mu);font-size:.92rem}.wxb input{width:100%;font-size:16px}.wxb>small{display:block;color:var(--mu);margin-top:10px;font-size:.8rem}.wxl{margin:8px 0}.wxl button{display:block;width:100%;text-align:left;background:none;border:0;border-bottom:1px solid var(--line);padding:9px 4px;min-height:48px;color:inherit;font:inherit;cursor:pointer}.wxl small{display:block;color:var(--mu)}.wxl p.wxn{margin:10px 4px}.wxa{display:flex;flex-wrap:wrap;gap:8px}.wxa .btn{flex:1 1 auto}';
  (document.head || document.documentElement).append(st);
  return { search, guess, load, peek, peekGuess, fresh, failed, day, stand, icon, text, cardH, pick, renew, newB, cands, CREDIT };
})();

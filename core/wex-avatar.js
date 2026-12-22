/* Profilbild-Editor (Ausschnitt, Sticker, Text, Rahmen, Filter) für die Kontoverwaltung in WexApps; wird erst beim Öffnen geladen.
   wexAvatar.edit(datei, { blob, st }?) → { img, src, st } oder null; wexAvatar.src('get'|'put'|'del', uid, satz) = Original auf diesem Gerät
   (gleicher Speicher wie Strichliste und Stundentracker, die denselben Editor noch selbst enthalten). */
(function () {
'use strict';
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const cs = document.createElement('style'); cs.textContent = `
#avEd{--white:var(--card);position:fixed;inset:0;z-index:300;background:var(--bg);display:flex;flex-direction:column;align-items:center;gap:10px;padding:calc(10px + env(safe-area-inset-top)) 14px calc(12px + env(safe-area-inset-bottom));overflow:auto}
#avEd h3{margin:4px 0 0;font:700 1.15rem/1.2 Oswald,system-ui,sans-serif;letter-spacing:.03em}
#avEd .avcv{width:min(86vw,46vh,340px);aspect-ratio:1;border-radius:50%;border:4px solid var(--wy);touch-action:none;background:#fff;display:block;flex:none}
#avEd .avtabs,#avEd .avpan,#avEd .avsel,#avEd .avact{width:min(100%,420px);display:flex;gap:6px;flex-wrap:wrap;justify-content:center;align-items:center}
#avEd .b{font:600 .95rem/1.2 inherit;font-family:inherit;border:1.5px solid var(--ink);background:var(--card);color:var(--ink);border-radius:10px;padding:11px 14px;cursor:pointer}
#avEd .b.sm{padding:7px 10px;font-size:.84rem}#avEd .b.pri{background:var(--wy);border-color:var(--ink);color:#141414}#avEd .b.dng{border-color:var(--pen);color:var(--pen)}
#avEd .avtabs .b.on{background:var(--wy);border-color:var(--ink);color:#141414}
#avEd .avem{font-size:1.6rem;line-height:1;padding:6px 8px;background:var(--card);border:1.5px solid var(--line);border-radius:10px;cursor:pointer}
#avEd .avsw{width:30px;height:30px;border-radius:50%;border:2px solid var(--ink);cursor:pointer;padding:0}#avEd .avsw.on{outline:3px solid var(--wy);outline-offset:1px}
#avEd input[type=range]{flex:1;min-width:120px;width:auto;margin:0}#avEd input:not([type]){width:auto;margin:0}
#avEd .avhint{font-size:.78rem;color:var(--mu);text-align:center;width:min(100%,420px)}
#avEd .avact .b,#avEd .avtabs .b{width:auto}
#avEd input:not([type]){padding:9px 10px;border:1.5px solid var(--ink);border-radius:10px;background:var(--card);color:var(--ink);font:inherit}
`; document.head.append(cs);
const AVE_EMOJI = ['🍺', '🍻', '🥳', '🎉', '😎', '🤡', '🎭', '🎩', '👑', '🎅', '🐝', '🔥', '⭐', '❤️', '🍀', '🦄', '🥨', '🎸', '⚽', '🏆', '🥅', '🏟️', '📣', '🚩'];
const AVE_FRAMES = [['', 'Kein'], ['#f5c400', 'Gelb'], ['y2', 'Schwarz-Gelb'], ['#d62828', 'Rot'], ['#2a9d4a', 'Grün'], ['bunt', 'Bunt'], ['wr', 'Weiß-Rot gestreift'], ['wr2', 'Rot mit Weiß']];
const AVE_FILTERS = [['', 'Original'], ['sw', 'Schwarzweiß'], ['sepia', 'Sepia'], ['warm', 'Warm'], ['kon', 'Kontrast']];
const AVE_COLORS = ['#ffffff', '#f5c400', '#111111', '#d62828', '#2a9d4a', '#2b6cd4'];
function aveFilter(cx, kind) {
  if (!kind) return;
  const im = cx.getImageData(0, 0, 320, 320), d = im.data, cl = v => v < 0 ? 0 : v > 255 ? 255 : v;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i], g = d[i + 1], b = d[i + 2];
    if (kind === 'sw') { const y = .299 * r + .587 * g + .114 * b; d[i] = d[i + 1] = d[i + 2] = y; }
    else if (kind === 'sepia') { d[i] = cl(.393 * r + .769 * g + .189 * b); d[i + 1] = cl(.349 * r + .686 * g + .168 * b); d[i + 2] = cl(.272 * r + .534 * g + .131 * b); }
    else if (kind === 'warm') { d[i] = cl(r * 1.08 + 10); d[i + 2] = cl(b * .88); }
    else if (kind === 'kon') { d[i] = cl((r - 128) * 1.25 + 128); d[i + 1] = cl((g - 128) * 1.25 + 128); d[i + 2] = cl((b - 128) * 1.25 + 128); }
  }
  cx.putImageData(im, 0, 0);
}
function aveDraw(cv, E, sel) {
  const cx = cv.getContext('2d'), img = E.img, w = img.naturalWidth, h = img.naturalHeight, sw = E.rot % 2 ? h : w, sh = E.rot % 2 ? w : h;
  cx.setTransform(1, 0, 0, 1, 0, 0); cx.fillStyle = '#fff'; cx.fillRect(0, 0, 320, 320);
  const k = 320 / Math.min(sw, sh) * E.zoom;
  cx.save(); cx.translate(160 + E.ox, 160 + E.oy); cx.rotate(E.rot * Math.PI / 2); cx.scale(k, k); cx.drawImage(img, -w / 2, -h / 2); cx.restore();
  aveFilter(cx, E.filter);
  const fr = E.frame;
  if (fr) {
    const ring = (r, wd, col) => { cx.beginPath(); cx.arc(160, 160, r, 0, Math.PI * 2); cx.lineWidth = wd; cx.strokeStyle = col; cx.stroke(); };
    if (fr === 'y2') { ring(152, 16, '#111'); ring(138, 12, '#f5c400'); }
    else if (fr === 'bunt') { const c = ['#d62828', '#f5c400', '#2a9d4a', '#2b6cd4']; for (let i = 0; i < 24; i++) { cx.beginPath(); cx.arc(160, 160, 150, i * Math.PI / 12, (i + 1) * Math.PI / 12 + .01); cx.lineWidth = 20; cx.strokeStyle = c[i % 4]; cx.stroke(); } }
    else if (fr === 'wr') { for (let i = 0; i < 32; i++) { cx.beginPath(); cx.arc(160, 160, 150, i * Math.PI / 16, (i + 1) * Math.PI / 16 + .01); cx.lineWidth = 20; cx.strokeStyle = i % 2 ? '#ffffff' : '#e32219'; cx.stroke(); } ring(160, 2, '#e32219'); }
    else if (fr === 'wr2') { ring(152, 16, '#e32219'); ring(138, 12, '#ffffff'); }
    else ring(151, 18, fr);
  }
  E.items.forEach((it, i) => {
    cx.save(); cx.translate(it.x, it.y); cx.textAlign = 'center'; cx.textBaseline = 'middle';
    if (it.kind === 'e') { cx.font = it.s + 'px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'; cx.fillText(it.v, 0, 0); }
    else { cx.font = '800 ' + it.s + 'px "Oswald","Arial Narrow",Arial,sans-serif'; cx.lineJoin = 'round'; cx.lineWidth = Math.max(3, it.s / 7); cx.strokeStyle = it.c === '#111111' ? '#fff' : '#111'; cx.strokeText(it.v, 0, 0); cx.fillStyle = it.c; cx.fillText(it.v, 0, 0); }
    if (sel && i === E.sel) { const r = aveSize(cx, it); cx.setLineDash([6, 5]); cx.lineWidth = 2; cx.strokeStyle = '#2b6cd4'; cx.strokeRect(-r.w / 2, -r.h / 2, r.w, r.h); }
    cx.restore();
  });
}
function aveSize(cx, it) {
  if (it.kind === 'e') return { w: it.s * 1.15, h: it.s * 1.15 };
  cx.font = '800 ' + it.s + 'px "Oswald","Arial Narrow",Arial,sans-serif';
  return { w: cx.measureText(it.v).width + 8, h: it.s * 1.2 };
}
function aveClamp(E) {
  const w = E.img.naturalWidth, h = E.img.naturalHeight, sw = E.rot % 2 ? h : w, sh = E.rot % 2 ? w : h, k = 320 / Math.min(sw, sh) * E.zoom;
  const mx = Math.max(0, (sw * k - 320) / 2), my = Math.max(0, (sh * k - 320) / 2);
  E.ox = Math.max(-mx, Math.min(mx, E.ox)); E.oy = Math.max(-my, Math.min(my, E.oy));
}
function aveEncode(cv) {
  const enc = (type, q) => { const d = cv.toDataURL(type, q); return d.startsWith('data:' + type) ? d : null; };
  let q = .8, data = enc('image/webp', q) || cv.toDataURL('image/jpeg', .82);
  const type = data.startsWith('data:image/webp') ? 'image/webp' : 'image/jpeg';
  while (data.length > 55000 && q > .4) { q -= .12; data = cv.toDataURL(type, q); }
  return data;
}
// Öffnet den Editor mit der gewählten Datei; liefert das fertige Bild (Data-URL) oder null bei „Abbrechen“
function avEditor(file, restore) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(restore ? restore.blob : file), img = new Image();
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Bild konnte nicht gelesen werden')); };
    img.onload = () => {
      const E = Object.assign({ img, zoom: 1, ox: 0, oy: 0, rot: 0, filter: '', frame: '', items: [], sel: -1 }, restore ? JSON.parse(JSON.stringify(restore.st)) : {}, { img, sel: -1 });
      let tab = 'cut', color = AVE_COLORS[0], txt = '';
      const box = document.createElement('div'); box.id = 'avEd'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Profilbild bearbeiten');
      document.body.appendChild(box); document.body.style.overflow = 'hidden';
      const done = v => { box.remove(); document.body.style.overflow = ''; URL.revokeObjectURL(url); resolve(v); };
      box.innerHTML = '<h3>Profilbild bearbeiten</h3><canvas class="avcv" width="320" height="320"></canvas><div class="avsel" id="aveSel" hidden></div><div class="avtabs" id="aveTabs"></div><div class="avpan" id="avePan"></div><div class="avhint">Bild und Sticker mit dem Finger verschieben, mit zwei Fingern zoomen.</div><div class="avact"><button class="b" id="aveNo">Abbrechen</button><button class="b pri" id="aveOk">Übernehmen</button></div>';
      const cv = box.querySelector('canvas'), $e = id => box.querySelector('#' + id), redraw = () => aveDraw(cv, E, true);
      const tabs = [['cut', 'Ausschnitt'], ['st', 'Sticker'], ['tx', 'Text'], ['fx', 'Rahmen & Filter']];
      const renderSel = () => {
        const el = $e('aveSel'), it = E.items[E.sel]; el.hidden = !it;
        if (it) { el.innerHTML = '<span style="font-size:.85rem">Größe</span><input type="range" id="aveSize" min="20" max="220" value="' + Math.round(it.s) + '"><button class="b sm dng" id="aveDelIt">Entfernen</button>'; $e('aveSize').oninput = ev => { it.s = +ev.target.value; redraw(); }; $e('aveDelIt').onclick = () => { E.items.splice(E.sel, 1); E.sel = -1; renderSel(); redraw(); }; }
      };
      const renderPan = () => {
        $e('aveTabs').innerHTML = tabs.map(t => '<button class="b sm' + (t[0] === tab ? ' on' : '') + '" data-t="' + t[0] + '">' + t[1] + '</button>').join('');
        const pan = $e('avePan');
        if (tab === 'cut') pan.innerHTML = '<span style="font-size:.85rem">Zoom</span><input type="range" id="aveZoom" min="1" max="4" step="0.01" value="' + E.zoom + '"><button class="b sm" id="aveRot">↻ Drehen</button><button class="b sm" id="aveRes">Zurücksetzen</button>';
        else if (tab === 'st') pan.innerHTML = AVE_EMOJI.map(e => '<button class="avem" data-e="' + e + '" aria-label="Sticker ' + e + '">' + e + '</button>').join('');
        else if (tab === 'tx') pan.innerHTML = '<input id="aveTxt" maxlength="16" placeholder="Text (max. 16 Zeichen)" value="' + esc(txt) + '" style="flex:1;min-width:150px">' + AVE_COLORS.map(c => '<button class="avsw' + (c === color ? ' on' : '') + '" data-c="' + c + '" style="background:' + c + '" aria-label="Farbe"></button>').join('') + '<button class="b sm pri" id="aveAddT">Text hinzufügen</button>';
        else pan.innerHTML = '<div style="width:100%;font-size:.8rem;color:var(--mu)">Rahmen</div>' + AVE_FRAMES.map(f => '<button class="b sm' + (E.frame === f[0] ? ' on' : '') + '" data-f="' + f[0] + '">' + f[1] + '</button>').join('') + '<div style="width:100%;font-size:.8rem;color:var(--mu);margin-top:4px">Filter</div>' + AVE_FILTERS.map(f => '<button class="b sm' + (E.filter === f[0] ? ' on' : '') + '" data-x="' + f[0] + '">' + f[1] + '</button>').join('');
        pan.querySelectorAll('.b.on').forEach(b => { b.style.background = 'var(--wy)'; b.style.color = 'var(--ink)'; });
        if (tab === 'cut') { $e('aveZoom').oninput = ev => { E.zoom = +ev.target.value; aveClamp(E); redraw(); }; $e('aveRot').onclick = () => { E.rot = (E.rot + 1) % 4; aveClamp(E); redraw(); }; $e('aveRes').onclick = () => { E.zoom = 1; E.ox = E.oy = 0; E.rot = 0; renderPan(); redraw(); }; }
        if (tab === 'tx') { $e('aveTxt').oninput = ev => { txt = ev.target.value; }; $e('aveAddT').onclick = () => { const v = ($e('aveTxt').value || '').trim().slice(0, 16); if (!v) return; txt = ''; E.items.push({ kind: 't', v, c: color, s: 54, x: 160, y: 160 }); E.sel = E.items.length - 1; renderPan(); renderSel(); redraw(); }; }
      };
      $e('aveTabs').onclick = ev => { const b = ev.target.closest('[data-t]'); if (b) { tab = b.dataset.t; renderPan(); } };
      $e('avePan').onclick = ev => {
        const e = ev.target.closest('[data-e]'), c = ev.target.closest('[data-c]'), f = ev.target.closest('[data-f]'), x = ev.target.closest('[data-x]');
        if (e) { E.items.push({ kind: 'e', v: e.dataset.e, s: 80, x: 160, y: 160 }); E.sel = E.items.length - 1; renderSel(); redraw(); }
        else if (c) { color = c.dataset.c; const it = E.items[E.sel]; if (it && it.kind === 't') { it.c = color; redraw(); } renderPan(); }
        else if (f) { E.frame = f.dataset.f; renderPan(); redraw(); }
        else if (x) { E.filter = x.dataset.x; renderPan(); redraw(); }
      };
      // Verschieben (ein Finger: Sticker/Text, sonst Bild), Zoomen (zwei Finger)
      const ptrs = new Map(); let drag = null, pinch0 = 0, zoom0 = 1;
      const pos = ev => { const r = cv.getBoundingClientRect(); return { x: (ev.clientX - r.left) * 320 / r.width, y: (ev.clientY - r.top) * 320 / r.height }; };
      const hit = p => { const cx = cv.getContext('2d'); for (let i = E.items.length - 1; i >= 0; i--) { const it = E.items[i], r = aveSize(cx, it); if (Math.abs(p.x - it.x) <= r.w / 2 + 6 && Math.abs(p.y - it.y) <= r.h / 2 + 6) return i; } return -1; };
      cv.addEventListener('pointerdown', ev => {
        cv.setPointerCapture(ev.pointerId); const p = pos(ev); ptrs.set(ev.pointerId, p);
        if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch0 = Math.hypot(a.x - b.x, a.y - b.y); zoom0 = E.zoom; drag = null; return; }
        const i = hit(p); E.sel = i; renderSel();
        drag = i >= 0 ? { it: E.items[i], dx: E.items[i].x - p.x, dy: E.items[i].y - p.y } : { img: true, lx: p.x, ly: p.y };
        redraw();
      });
      cv.addEventListener('pointermove', ev => {
        if (!ptrs.has(ev.pointerId)) return; const p = pos(ev); ptrs.set(ev.pointerId, p);
        if (ptrs.size === 2 && pinch0) { const [a, b] = [...ptrs.values()]; E.zoom = Math.max(1, Math.min(4, zoom0 * Math.hypot(a.x - b.x, a.y - b.y) / pinch0)); aveClamp(E); const z = box.querySelector('#aveZoom'); if (z) z.value = E.zoom; redraw(); return; }
        if (!drag) return;
        if (drag.it) { drag.it.x = Math.max(0, Math.min(320, p.x + drag.dx)); drag.it.y = Math.max(0, Math.min(320, p.y + drag.dy)); }
        else { E.ox += p.x - drag.lx; E.oy += p.y - drag.ly; drag.lx = p.x; drag.ly = p.y; aveClamp(E); }
        redraw();
      });
      const up = ev => { ptrs.delete(ev.pointerId); if (ptrs.size < 2) pinch0 = 0; if (!ptrs.size) drag = null; };
      cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
      $e('aveNo').onclick = () => done(null);
      $e('aveOk').onclick = async () => {
        E.sel = -1; aveDraw(cv, E, false); const out = aveEncode(cv);
        // Original (höchstens 900 px) und Einstellungen merkt sich das Gerät, damit Sticker, Rahmen usw. später wieder änderbar sind
        let src = restore ? restore.blob : null;
        if (!src) { try { const k = Math.min(1, 900 / Math.max(img.naturalWidth, img.naturalHeight)), c2 = document.createElement('canvas'); c2.width = Math.round(img.naturalWidth * k); c2.height = Math.round(img.naturalHeight * k); c2.getContext('2d').drawImage(img, 0, 0, c2.width, c2.height); src = await new Promise(r => c2.toBlob(r, 'image/jpeg', .85)); } catch (err) { src = null; } }
        const st = { zoom: E.zoom, ox: E.ox, oy: E.oy, rot: E.rot, filter: E.filter, frame: E.frame, items: E.items };
        done({ img: out, src, st });
      };
      renderPan(); renderSel(); redraw();
    };
    img.src = url;
  });
}
const avSrcDb = () => new Promise((res, rej) => { const q = indexedDB.open('strichliste_avsrc', 1); q.onupgradeneeded = () => q.result.createObjectStore('a'); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
async function avSrc(op, uid, rec) {
  try {
    const db = await avSrcDb();
    return await new Promise((res, rej) => { const tx = db.transaction('a', op === 'get' ? 'readonly' : 'readwrite'), st = tx.objectStore('a'), r = op === 'get' ? st.get(uid) : op === 'put' ? st.put(rec, uid) : st.delete(uid); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  } catch (err) { return null; }
}
window.wexAvatar = { edit: avEditor, src: avSrc };
})();

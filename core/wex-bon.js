/* WexBon – Kassenzettel auf dem Gerät lesen (zuerst für die Getränke-App). Erst bei Bedarf laden, alles hängt an window.wexBon:
   shrink(file) → Promise<{ img, th, src }>: img = JPEG als Data-URL (höchstens 900.000 Zeichen, passt in ein Firestore-Dokument), th = kleine Vorschau, src = Zeichenfläche für read
   load(file) → src · pack(src) → { img, th } · rot(src) = 90° nach rechts · find(src) → Vorschlag für den Ausschnitt (Ecken q als Anteile) · crop(src, q) → { img, th, src, w }, danach read(src, on, true)
   read(src, on?, cropped?) → Promise<Text>; on(0…1) = Fortschritt. Die Texterkennung (Tesseract, WexUmzug: ocr/) läuft nur auf dem Gerät, das Bild geht an keinen Dienst.
   findPart(src) → Ecken q für das Foto eines Teilstücks
   join([Text, …]) → ein Text aus mehreren Fotos desselben Zettels; beim Lesen der Teile read(src, on, true, true)
   parse(text) → { shop, date: 'JJJJ-MM-TT' | '', amt: Zahl | 0, items: [{ n, p }], sure, known }; Mengen stehen vorn im Namen („2 × Milch“). known = Geschäft steht in SHOPS. sure = die Artikel ergeben genau die Summe
   small = true: Der Zettel war beim letzten read im Foto sehr klein (Schrift kaum lesbar), dann um ein Foto aus der Nähe bitten.
   Die Erkennung kann sich irren: Betrag, Geschäft, Datum und Artikel immer vom Menschen prüfen lassen. */
(function () {
  const OCR = new URL('/wexhainis-umzug/ocr/', location.origin).href;
  const js = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => { s.remove(); no(new Error('Texterkennung nicht geladen')); }; document.head.append(s); });
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
  function draw(im, w, h, W) { const z = Math.min(1, W / Math.max(1, w)), c = canvas(w * z, h * z), x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height); return c; }

  async function load(file) {
    const url = URL.createObjectURL(file); let im;
    try { im = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('Bild konnte nicht gelesen werden')); i.src = url; });
      const w = im.naturalWidth, h = im.naturalHeight; if (!w || !h) throw new Error('Bild konnte nicht gelesen werden');
      const src = draw(im, w, h, w * Math.min(1, Math.sqrt(12e6 / (w * h))));   // Grenze der Zeichenfläche auf dem iPhone rund 16 Mio. Bildpunkte
      return src;
    } finally { URL.revokeObjectURL(url); }
  }
  function pack(src) {
    let W = Math.min(src.width, 1300, src.width * Math.min(1, 4200 / src.height)), q = .72, img = '';
    for (let i = 0; i < 9; i++) { img = draw(src, src.width, src.height, W).toDataURL('image/jpeg', q); if (img.length <= 480000 || (i > 4 && img.length <= 900000)) break; if (q > .5) q -= .1; else W *= .82; }
    if (img.length > 900000) throw new Error('Bild ist zu groß');
    const t = canvas(84, 112), x = t.getContext('2d'), z = Math.max(84 / src.width, 112 / src.height); x.drawImage(src, (84 - src.width * z) / 2, 0, src.width * z, src.height * z);
    return { img, th: t.toDataURL('image/jpeg', .6) };
  }
  const shrink = async file => { const src = await load(file); return Object.assign(pack(src), { src }); };
  const rot = src => { const c = canvas(src.height, src.width), x = c.getContext('2d'); x.translate(c.width, 0); x.rotate(Math.PI / 2); x.drawImage(src, 0, 0); return c; };
  // vom Menschen gewähltes Viereck ausschneiden und gerade ziehen; w = Breite des Zettels im Foto in Bildpunkten
  function crop(src, q) {
    const P = q.map(a => [a[0] * src.width, a[1] * src.height]), D = (a, b) => Math.hypot(P[a][0] - P[b][0], P[a][1] - P[b][1]), w = (D(0, 1) + D(3, 2)) / 2, h = (D(0, 3) + D(1, 2)) / 2, f = flat(src, { q, w, h });
    return Object.assign(pack(f), { src: f, w });
  }

  // Schatten und dunkles Papier ausgleichen: jeden Punkt mit der hellsten Umgebung vergleichen
  function clean(src, only) {   // only: src ist schon der ausgeschnittene Zettel, Zahl = Schwarzpunkt (größer = mehr Kontrast)
    const W = src.width, H = src.height, x0 = src.getContext('2d'), D = x0.getImageData(0, 0, W, H), d = D.data, B = 32, bw = Math.ceil(W / B), bh = Math.ceil(H / B), g = new Uint8Array(W * H);
    for (let i = 0, j = 0; j < g.length; i += 4, j++) g[j] = (d[i] * 30 + d[i + 1] * 59 + d[i + 2] * 11) / 100;
    // Rauschen dämpfen (3 × 3)
    { const q = g.slice(); for (let y = 1; y < H - 1; y++) for (let x = 1, i = y * W + 1; x < W - 1; x++, i++) g[i] = (q[i] * 4 + (q[i - 1] + q[i + 1] + q[i - W] + q[i + W]) * 2 + q[i - W - 1] + q[i - W + 1] + q[i + W - 1] + q[i + W + 1]) >> 4; }
    const bg = new Float32Array(bw * bh);
    for (let by = 0; by < bh; by++) for (let bx = 0; bx < bw; bx++) { const h = new Uint16Array(256); let n = 0; for (let y = by * B; y < Math.min(H, by * B + B); y += 2) for (let x = bx * B; x < Math.min(W, bx * B + B); x += 2) { h[g[y * W + x]]++; n++; } let v = 255, c = 0; while (v > 0 && (c += h[v]) < n * .2) v--; bg[by * bw + bx] = v; }
    // Papier vom Untergrund trennen (Otsu über die Felder, größte helle Fläche); ohne klaren Unterschied bleibt das ganze Bild.
    // Gemessen wird der dunkelste Farbkanal: Papier ist grau bis weiß, farbige Decken und Holztische fallen dabei deutlich ab.
    let paper = null; if (only) { const rx = W * .008, ry = H * .004; for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) if (x < rx || x > W - rx || y < ry || y > H - ry) g[i] = 255; } else { const bgG = bg.slice(), mc = new Float32Array(bg.length);
      for (let by = 0; by < bh; by++) for (let bx = 0; bx < bw; bx++) { const h = new Uint16Array(256); let n = 0; for (let y = by * B; y < Math.min(H, by * B + B); y += 2) for (let x = bx * B; x < Math.min(W, bx * B + B); x += 2) { const i = (y * W + x) * 4; h[Math.min(d[i], d[i + 1], d[i + 2])]++; n++; } let v = 255, c = 0; while (v > 0 && (c += h[v]) < n * .4) v--; mc[by * bw + bx] = v; }
      const med = mc.slice(); for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) { const q = []; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (y + b >= 0 && y + b < bh && x + a >= 0 && x + a < bw) q.push(mc[(y + b) * bw + x + a]); q.sort((a, b) => a - b); bg[y * bw + x] = med[y * bw + x] = q[q.length >> 1]; }
      const h = new Array(256).fill(0), N = bg.length; bg.forEach(v => h[v | 0]++); let sT = 0, wB = 0, sB = 0, best = -1, th = 0, mb = 0, mw = 0; h.forEach((c, v) => sT += c * v);
      for (let v = 0; v < 256; v++) { wB += h[v]; if (!wB || wB === N) continue; sB += v * h[v]; const a = sB / wB, b = (sT - sB) / (N - wB), k = wB * (N - wB) * (a - b) ** 2; if (k > best) { best = k; th = v; mb = a; mw = b; } }
      if (mw - mb > 32) { const M = new Int32Array(N); let id = 0, big = 0, bigN = 0; for (let s = 0; s < N; s++) { if (M[s] || bg[s] <= th) continue; id++; let n = 0; const Q = [s]; M[s] = id; while (Q.length) { const c = Q.pop(), cx = c % bw; n++; [c - bw, c + bw, cx ? c - 1 : -1, cx < bw - 1 ? c + 1 : -1].forEach(e => { if (e >= 0 && e < N && !M[e] && bg[e] > th) { M[e] = id; Q.push(e); } }); } if (n > bigN) { bigN = n; big = id; } }
        if (bigN > N * .1 && bigN < N * .97) { paper = new Uint8Array(N); for (let y = 0; y < bh; y++) { let a = -1, b = -1; for (let x = 0; x < bw; x++) if (M[y * bw + x] === big) { if (a < 0) a = x; b = x; } for (let x = a; a >= 0 && x <= b; x++) paper[y * bw + x] = 1; }
        } }
      let s = 0, k = 0; for (let i = 0; i < N; i++) { bg[i] = bgG[i]; if (paper && paper[i]) { s += bg[i]; k++; } } if (paper) for (let i = 0; i < N; i++) if (!paper[i]) bg[i] = s / k;
    }
    const sm = new Float32Array(bw * bh); for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) { let s = 0, n = 0; for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { const yy = y + b, xx = x + a; if (yy >= 0 && xx >= 0 && yy < bh && xx < bw) { s += bg[yy * bw + xx]; n++; } } sm[y * bw + x] = s / n; }
    for (let y = 0; y < H; y++) { const fy = Math.max(0, Math.min(bh - 1.001, y / B - .5)), y1 = fy | 0, ty = fy - y1, y2 = Math.min(bh - 1, y1 + 1); for (let x = 0; x < W; x++) {
      const fx = Math.max(0, Math.min(bw - 1.001, x / B - .5)), x1 = fx | 0, tx = fx - x1, x2 = Math.min(bw - 1, x1 + 1);
      const b = (sm[y1 * bw + x1] * (1 - tx) + sm[y1 * bw + x2] * tx) * (1 - ty) + (sm[y2 * bw + x1] * (1 - tx) + sm[y2 * bw + x2] * tx) * ty;
      const v = Math.max(0, Math.min(255, (g[y * W + x] / Math.max(40, b) - (only || .45)) / (only ? .92 - only : .45) * 255)), i = (y * W + x) * 4; d[i] = d[i + 1] = d[i + 2] = paper && !paper[(y / B | 0) * bw + (x / B | 0)] ? 255 : v; d[i + 3] = 255; } }
    const c = canvas(W, H); c.getContext('2d').putImageData(D, 0, 0); return c;
  }

  /* Kassenzettel im Foto suchen: helle, ungefähr rechteckige Flächen. Probiert mehrere Helligkeitsmaße und Schwellen und nimmt die Flächen, die ihr Viereck am besten füllen.
     → [{ q: [lo, ro, ru, lu] als Anteile 0…1, w, h (Bildpunkte in src), s }], bester zuerst; mehrere = mehrere Zettel auf einem Foto */
  function find(src) {
    const z = 520 / Math.max(src.width, src.height), s = draw(src, src.width, src.height, src.width * z), W = s.width, H = s.height, N = W * H, d = s.getContext('2d').getImageData(0, 0, W, H).data, out = [], K = new Uint8Array(N); for (let i = 0; i < N; i++) K[i] = Math.min(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]);
    const F = [(r, g, b) => Math.min(r, g, b), (r, g, b) => Math.max(0, Math.min(r, g, b) - .8 * (Math.max(r, g, b) - Math.min(r, g, b))), (r, g, b) => (r * 30 + g * 59 + b * 11) / 100];
    F.forEach(f => {
      let v = new Float32Array(N); for (let i = 0; i < N; i++) v[i] = f(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]);
      // Schrift schließen (hellster Nachbar), danach wieder schrumpfen, damit der Rand stimmt
      const mm = (a, R, hi) => { const t = new Float32Array(N), o = new Float32Array(N), p = hi ? Math.max : Math.min; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let m = a[y * W + x]; for (let k = -R; k <= R; k++) { const e = x + k; if (e >= 0 && e < W) m = p(m, a[y * W + e]); } t[y * W + x] = m; } for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let m = t[y * W + x]; for (let k = -R; k <= R; k++) { const e = y + k; if (e >= 0 && e < H) m = p(m, t[e * W + x]); } o[y * W + x] = m; } return o; };
      v = mm(mm(v, 3, true), 4, false); v = mm(v, 1, true);
      const otsu = lo => { const h = new Array(256).fill(0); let n = 0, sT = 0; v.forEach(a => { a |= 0; if (a >= lo) { h[a]++; n++; sT += a; } }); let wB = 0, sB = 0, best = -1, th = lo; for (let i = lo; i < 256; i++) { wB += h[i]; if (!wB || wB === n) continue; sB += i * h[i]; const k = wB * (n - wB) * (sB / wB - (sT - sB) / (n - wB)) ** 2; if (k > best) { best = k; th = i; } } return th; };
      const t1 = otsu(0), t2 = otsu(t1 + 1), t3 = otsu(t2 + 1); [t1, (t1 + t2) >> 1, t2, (t2 + t3) >> 1, t3].forEach(th => {
        const M = new Uint8Array(N); for (let a = 0; a < N; a++) { if (M[a] || v[a] <= th) continue; const Q = [a], P = []; M[a] = 1; while (Q.length) { const c = Q.pop(), x = c % W; P.push(c); if (x && !M[c - 1] && v[c - 1] > th) { M[c - 1] = 1; Q.push(c - 1); } if (x < W - 1 && !M[c + 1] && v[c + 1] > th) { M[c + 1] = 1; Q.push(c + 1); } if (c >= W && !M[c - W] && v[c - W] > th) { M[c - W] = 1; Q.push(c - W); } if (c < N - W && !M[c + W] && v[c + W] > th) { M[c + W] = 1; Q.push(c + W); } }
          if (P.length < N * .025 || P.length > N * .985) continue;
          // Neigung: kleinstes umschließendes Rechteck; Ecken = äußerste Punkte in den Diagonalen
          let bA = 1e12, ang = 0; for (let g = -40; g <= 40; g += 2) { const c = Math.cos(g * Math.PI / 180), n = Math.sin(g * Math.PI / 180); let a1 = 1e9, a2 = -1e9, b1 = 1e9, b2 = -1e9; for (let i = 0; i < P.length; i += 3) { const x = P[i] % W, y = P[i] / W | 0, u = x * c + y * n, w = y * c - x * n; if (u < a1) a1 = u; if (u > a2) a2 = u; if (w < b1) b1 = w; if (w > b2) b2 = w; } const A = (a2 - a1) * (b2 - b1) * (1 + Math.abs(g) / 400); if (A < bA) { bA = A; ang = g; } }
          const c = Math.cos(ang * Math.PI / 180), n = Math.sin(ang * Math.PI / 180), E = [[-1, -1], [1, -1], [1, 1], [-1, 1]], B = [-1e9, -1e9, -1e9, -1e9], q = []; P.forEach(i => { const x = i % W, y = i / W | 0, u = x * c + y * n, w = y * c - x * n; E.forEach((e, k) => { const s = u * e[0] + w * e[1]; if (s > B[k]) { B[k] = s; q[k] = [x + (k === 1 || k === 2 ? 1 : 0), y + (k > 1 ? 1 : 0)]; } }); });
          const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), w = (dist(q[0], q[1]) + dist(q[3], q[2])) / 2, h = (dist(q[0], q[3]) + dist(q[1], q[2])) / 2; if (w < 26 || h < w * .8 || h > w * 14) continue;
          let area = 0; q.forEach((a, k) => { const b = q[(k + 1) % 4]; area += a[0] * b[1] - b[0] * a[1]; }); area = Math.abs(area) / 2; const fill = Math.min(P.length / area, area / P.length); if (fill < .8) continue;
          // Kontrast: innen gegen einen Streifen außen herum; liegt eine Seite am Bildrand, zählt sie als Rand ohne Kontrast
          let si = 0, so = 0, no = 0, nb = 0; P.forEach(i => { si += K[i]; const x = i % W, y = i / W | 0; [[-9, 0], [9, 0], [0, -9], [0, 9]].forEach(([a, b]) => { const X = x + a, Y = y + b; if (X < 0 || Y < 0 || X >= W || Y >= H) nb++; else if (v[Y * W + X] <= th) { so += K[Y * W + X]; no++; } }); });
          const con = no ? Math.max(.1, Math.min(1, (si / P.length - so / no) / 70)) * (no / (no + nb)) : .1;
          out.push({ q: q.map(a => [a[0] / W, a[1] / H]), w: w / z, h: h / z, s: (fill - .6) * Math.pow(P.length / N, .4) * Math.min(1.6, h / w) * con * (q.filter(a => (a[0] < W * .02 || a[0] > W * .98) && (a[1] < H * .02 || a[1] > H * .98)).length > 1 ? .4 : 1), f: fill, con, cx: (q[0][0] + q[2][0]) / 2 / W, cy: (q[0][1] + q[2][1]) / 2 / H });
        } }); });
    const R = []; out.sort((a, b) => b.s - a.s).forEach(o => { if (!R.some(r => o.cx > Math.min(r.q[0][0], r.q[3][0]) - .02 && o.cx < Math.max(r.q[1][0], r.q[2][0]) + .02 && o.cy > Math.min(r.q[0][1], r.q[1][1]) - .02 && o.cy < Math.max(r.q[2][1], r.q[3][1]) + .02) && (!R.length || o.s > R[0].s * .35)) R.push(o); });
    // dunkler Werbeblock im Zettel: gibt es dieselbe Fläche in gleicher Breite, aber länger, dann die längere nehmen
    if (R[0]) { const a = R[0], L = out.filter(o => o.h > a.h && o.f > .87 && o.con > .8 && Math.abs(o.w - a.w) < a.w * .15 && Math.abs(o.cx - a.cx) < a.w / src.width * .4).sort((x, y) => y.h - x.h)[0]; if (L) R[0] = L; }
    return R;
  }
  // Viereck gerade ziehen (Perspektive) und auf eine gut lesbare Breite bringen
  function flat(src, o) {
    const X = o.q.map(a => a[0] * src.width), Y = o.q.map(a => a[1] * src.height), x0 = Math.max(0, Math.floor(Math.min(...X))), y0 = Math.max(0, Math.floor(Math.min(...Y))), x1 = Math.min(src.width, Math.ceil(Math.max(...X))), y1 = Math.min(src.height, Math.ceil(Math.max(...Y))), bw = x1 - x0, bh = y1 - y0;
    const W = Math.round(Math.max(700, Math.min(1150, Math.max(o.w * 1, 1000)))), H = Math.round(Math.min(W * o.h / o.w, 7000)), S = src.getContext('2d').getImageData(x0, y0, bw, bh).data, c = canvas(W, H), cx = c.getContext('2d'), D = cx.createImageData(W, H), d = D.data;
    // Abbildung Einheitsquadrat → Viereck
    const [a0, a1, a2, a3] = X.map(v => v - x0), [b0, b1, b2, b3] = Y.map(v => v - y0), dx1 = a1 - a2, dx2 = a3 - a2, sx = a0 - a1 + a2 - a3, dy1 = b1 - b2, dy2 = b3 - b2, sy = b0 - b1 + b2 - b3, den = dx1 * dy2 - dx2 * dy1, g = (sx * dy2 - dx2 * sy) / den, h = (dx1 * sy - sx * dy1) / den, A = a1 - a0 + g * a1, Bb = a3 - a0 + h * a3, C = b1 - b0 + g * b1, E = b3 - b0 + h * b3;
    for (let y = 0, i = 0; y < H; y++) { const v = (y + .5) / H; for (let x = 0; x < W; x++, i += 4) { const u = (x + .5) / W, t = g * u + h * v + 1, px = Math.max(0, Math.min(bw - 1.001, (A * u + Bb * v + a0) / t - .5)), py = Math.max(0, Math.min(bh - 1.001, (C * u + E * v + b0) / t - .5)), ix = px | 0, iy = py | 0, fx = px - ix, fy = py - iy, k = (iy * bw + ix) * 4, r = ix < bw - 1 ? 4 : 0, n = iy < bh - 1 ? bw * 4 : 0;
      for (let j = 0; j < 3; j++) d[i + j] = (S[k + j] * (1 - fx) + S[k + r + j] * fx) * (1 - fy) + (S[k + n + j] * (1 - fx) + S[k + n + r + j] * fx) * fy; d[i + 3] = 255; } }
    cx.putImageData(D, 0, 0); return c;
  }

  // Schief fotografiert: Winkel suchen, bei dem die Zeilen am klarsten getrennt sind (höchstens 8 Grad), und das Bild gerade drehen
  function straight(c) {
    const z = Math.min(1, 700 / c.width), s = draw(c, c.width, c.height, c.width * z), w = s.width, h = s.height, d = s.getContext('2d').getImageData(0, 0, w, h).data, P = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4] < 110) P.push(x - w / 2, y);
    if (P.length < 400) return c; let best = -1, deg = 0;
    const score = a => { const t = Math.tan(a * Math.PI / 180), H = new Float32Array(h + 220); for (let i = 0; i < P.length; i += 2) H[Math.max(0, Math.min(H.length - 1, Math.round(P[i + 1] - P[i] * t + 110)))]++; let v = 0; for (let i = 1; i < H.length; i++) v += (H[i] - H[i - 1]) ** 2; return v; };
    for (let a = -8; a <= 8; a += .5) { const v = score(a); if (v > best) { best = v; deg = a; } } const m = deg; for (let a = m - .4; a <= m + .41; a += .1) { const v = score(a); if (v > best) { best = v; deg = a; } }
    if (Math.abs(deg) < .25) return c; const o = canvas(c.width, c.height), x = o.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, o.width, o.height); x.translate(o.width / 2, o.height / 2); x.rotate(-deg * Math.PI / 180); x.drawImage(c, -c.width / 2, -c.height / 2); return o;
  }

  async function read(src, on, cropped, piece) {   // cropped: src kommt aus crop(); piece: nur ein Teil eines langen Zettels (ohne Summe und Datum), dann genügen zwei Versuche
    let done = -1;   // Fortschritt über mehrere Leseversuche: läuft nie rückwärts
    const say = p => { try { on && on(p); } catch (e) {} };
    if (!window.Tesseract) await js(OCR + 'tesseract.min.js');
    const wk = await Tesseract.createWorker('deu', 1, { workerPath: OCR + 'worker.min.js', corePath: OCR.slice(0, -1), langPath: OCR.slice(0, -1), workerBlobURL: false, logger: m => { if (m.status === 'recognizing text') say(1 - Math.pow(.5, Math.max(0, done)) * (1 - .5 * m.progress)); } });
    try {
      const ocr = async (im, m) => { done++; await wk.setParameters({ tessedit_pageseg_mode: m, preserve_interword_spaces: '1' }); return (await wk.recognize(im)).data.text || ''; };
      // Zettel ausschneiden, vergrößern und zuerst nur den oberen Teil lesen (unten stehen bloß Karten- und TSE-Angaben, das spart die Hälfte der Zeit)
      let cut = null; if (cropped) cut = { src }; else try { cut = find(src)[0]; wexBon.small = !!cut && cut.w < 380; } catch (e) { console.warn('Kassenzettel suchen', e); }
      if (cut) {
        const f = cropped ? src : flat(src, cut), H = f.height, h1 = !piece && H > f.width * 2.4 ? Math.round(H * .6) : H, part = (y, h) => { const c = canvas(f.width, h); c.getContext('2d').drawImage(f, 0, -y); return c; };
        // blasser Druck braucht viel Kontrast, durchscheinende Rückseiten wenig: nacheinander versuchen, bis die Artikel die Summe ergeben
        let t = '', T = null; const top = part(0, h1); for (const [k, m] of piece ? [[.65, '6'], [.5, '6']] : [[.65, '6'], [.5, '6'], [.72, '6'], [.65, '4']]) { const u = await ocr(straight(clean(top, k)), m), U = parse(u); if (!T || score(U) > score(T)) { t = u; T = U; } if (T.sure && T.date && T.items.length > 1) break; /* ein einzelner „Artikel“ in Höhe der Summe ist oft die Summenzeile selbst */ }
        // großes Logo oben (REWE, Lidl …): in Schriftgröße verkleinert noch einmal lesen
        if (!T.known) { const h = Math.min(H, Math.round(f.width * .5)), c = canvas(f.width * .35, h * .35); c.getContext('2d').drawImage(clean(part(0, h), .5), 0, 0, c.width, c.height); const N = parse(await ocr(c, '6')); if (N.known) { t = N.shop + '\n' + t; T = parse(t); } }
        if (h1 < H && !(T.amt && T.date)) { t += '\n' + await ocr(straight(clean(part(h1 - 40, H - h1 + 40), .65)), '6'); T = parse(t); } if (piece || T.amt && (T.sure || T.items.length)) return t;
      }
      const im = straight(clean(src)), go = m => ocr(im, m);
      const a = await go('6'), A = parse(a); if (A.sure && A.shop) return a;
      const b = await go('4'); return score(parse(b)) > score(A) ? b : a;
    } finally { wk.terminate(); }
  }

  const score = o => (o.sure ? (o.items.length > 1 ? 5 : .4) : 0) + (o.amt ? 3 : 0) + (o.date ? 1 : 0) + Math.min(8, o.items.length) / 2;
  const SHOPS = [['Getränke Göbel', 'Göbel Getränkemarkt'], ['tegut'], ['REWE'], ['EDEKA', 'E center', 'Edeka'], ['Marktkauf'], ['ALDI', 'ALDI SÜD', 'ALDI Nord'], ['Lidl'], ['Kaufland'], ['PENNY'], ['Netto', 'Netto Marken'], ['NORMA'], ['real'], ['METRO'], ['SELGROS'], ['Transgourmet'], ['Handelshof'], ['dm', 'dm-drogerie', 'dm drogerie'], ['ROSSMANN'], ['Müller', 'Müller Handels'], ['OBI'], ['BAUHAUS'], ['HORNBACH'], ['toom'], ['hagebau', 'hagebaumarkt'], ['IKEA'], ['ACTION'], ['TEDi'], ['Woolworth'], ['Fristo'], ['trinkgut'], ['Getränke Hoffmann'], ['Dursty'], ['dodenhof'], ['ARAL'], ['Shell'], ['ESSO'], ['JET'], ['AGIP'], ['Total'], ['Deutsche Post'], ['MediaMarkt', 'Media Markt'], ['Saturn'], ['BAUMARKT']];
  const num = s => { const m = String(s).replace(/\s/g, '').match(/^(-?)(\d{1,3}(?:[.']\d{3})*|\d+)[.,](\d{2})(-?)$/); return m ? (m[1] || m[4] ? -1 : 1) * (+m[2].replace(/[.']/g, '') + +m[3] / 100) : NaN; };
  const MON = /(-\s?)?(\d{1,3}(?:[.']\d{3})+|\d{1,5})\s?[.,]\s?(\d{2})(\s?-)?(?![\d.,]*\d)/g;
  const money = l => [...l.matchAll(MON)].map(m => ({ v: num((m[1] ? '-' : '') + m[2] + ',' + m[3] + (m[4] ? '-' : '')), i: m.index, e: m.index + m[0].length })).filter(x => !isNaN(x.v));
  const r2 = n => Math.round(n * 100) / 100, iso = (y, m, d) => y + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0');
  const TOT = [/zu\s*(zahlen|bezahlen)|zahlbetrag|endbetrag|gesamt\s*-?\s*(betrag|summe|preis)|rechnungsbetrag|\baldi\s*preis\b/i, /\b[s5]umme\b|^\W*\p{L}?[uü]m[mn]e\b|\btotal\b|\bgesamt\b|^\s*sume\b/iu, /\bbetrag\b/i];
  const NOT = /zwischen|mwst|m\.w|ust\b|steuer|netto\s*(betrag|summe|umsatz)?\s*\d|brutto|r(ü|u)ckgeld|gegeben|gesparte?|ersparnis|punkte|payback|rabattf|artikel\s*:|anzahl/i;
  const NOT0 = /zwischen|gegeben|r(ü|u)ckgeld|gespart|ersparnis|^\s*(mwst|netto|steuer)/i;
  const PAY = /\b(bar|visa|mastercard|maestro|girocard|ec[- ]?(karte|cash)?|kreditkarte|karte|kartenzahlung|paypal|gegeben|r(ü|u)ckgeld|wechselgeld)\b/i;
  const SKIP = /mwst|\bust\b|steuer|\btel\b|\bfax\b|\buid\b|\bst\.?-?nr|bon-?nr|\bbeleg|\bkasse\b|bediener|filiale|markt:|datum|uhrzeit|\buhr\b|terminal|trace|\biban\b|\bde\s?\d{2}[\d /]|\bbetrag\b|\bas-zeit|gesan[mt]t|kartennr|\b\p{L}?um[mn]e\b|zwischensumme|gesamt|\btotal\b|^\s*(eur|euro|preis)\b|payback|punkte|coupon|€\/|eur\s?\/|\/\s?(kg|l|stk|st)\b/iu;

  const clear = s => s.replace(/[^\p{L}\d%&.,'’+/ x-]/gu, ' ').replace(/\s+/g, ' ').replace(/^[ .,'’/-]+|[ .,-]+$/g, '').trim();
  function parse(text) {
    const L = String(text || '').split(/\r?\n/).map(l => l.replace(/(\d)\s*\*\s*(?=\d)/g, '$1 x ').replace(/[|_~»«“”„"*=]+/g, ' ').replace(/(\d)\s*[.,]\s*[oO0]{2}(?=\D|$)/g, '$1,00').replace(/\s+$/, '')).filter(l => l.trim()), o = { shop: '', date: '', amt: 0, items: [], sure: false };
    // Geschäft: bekannter Name (oben zuerst), sonst die erste Zeile, die wie ein Name aussieht
    const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); let bi = 1e9;
    SHOPS.forEach(([n, ...a]) => [n, ...a].forEach(k => { const re = new RegExp('(^|[^\\p{L}])' + esc(k) + '($|[^\\p{L}])', k.length < 4 || /^(total|real|jet|action|netto|müller)$/i.test(k) ? 'u' : 'iu'), i = L.findIndex((l, j) => (k.length > 5 || j < 8) && re.test(l)); if (i >= 0 && i < bi) { bi = i; o.shop = n; o.known = true; } }));
    // lange Namen auch mit einzelnen Lesefehlern („GÜBEL GE TRANKEMARK I“)
    if (!o.shop) { const nz = s => s.normalize('NFD').replace(/[^A-Za-z]/g, '').toUpperCase(), lev = (a, b) => { let r = [...Array(b.length + 1).keys()]; for (let i = 1; i <= a.length; i++) { const q = [i]; for (let j = 1; j <= b.length; j++) q[j] = Math.min(r[j] + 1, q[j - 1] + 1, r[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); r = q; } return r[b.length]; };
      L.slice(0, 14).map(nz).some(l => SHOPS.some(([n, ...a]) => [n, ...a].some(k => { k = nz(k); return k.length >= 10 && Math.abs(l.length - k.length) < 6 && lev(l, k) <= k.length / 4 && (o.shop = n) && (o.known = true); }))); }
    if (!o.shop) { const z = L.slice(0, 14).findIndex(x => /(?<!\d)\d{5}\s+\p{L}{3}/u.test(x) && !/\d[.,]\d{2}\b/.test(x)), top = [...(z > 0 ? L.slice(Math.max(0, z - 3), z) : []), ...L.slice(0, 6)];   // der Name steht direkt über der Adresse (PLZ Ort), darüber oft nur Störungen
      const l = top.find(x => (x.match(/\p{L}/gu) || []).length >= 4 && !/\d{3}|str\.|stra(ß|ss)e|tel|www|willkommen|kassenbon|rechnung|quittung|kundenbeleg/i.test(x)); if (l) o.shop = l.replace(/[^\p{L}\d&.'’ -]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 40); }
    // Datum: höchstens gut zwei Jahre alt, nicht in der Zukunft
    const now = Date.now(), D = []; L.forEach(l => { let m; const a = /(?<!\d)(\d{1,2})\s?[./-]\s?(\d{1,2})\s?[./-]\s?(20\d{2}|\d{2})(?!\d)/g, b = /(20\d{2})-(\d{2})-(\d{2})/g; while ((m = a.exec(l))) D.push([+(m[3].length === 2 ? '20' + m[3] : m[3]), +m[2], +m[1], /datum|uhr|\d{1,2}:\d{2}/i.test(l)]); while ((m = b.exec(l))) D.push([+m[1], +m[2], +m[3], true]); });
    const ok = D.filter(([y, m, d]) => { const t = new Date(y, m - 1, d); return m >= 1 && m <= 12 && t.getDate() === d && +t <= now + 864e5 && +t > now - 800 * 864e5; }), hit = ok.map(x => [x, ok.filter(y => y.slice(0, 3).join() === x.slice(0, 3).join()).length * 2 + (x[3] ? 1 : 0)]).sort((a, b) => b[1] - a[1]).map(x => x[0])[0]; if (hit) o.date = iso(hit[0], hit[1], hit[2]);
    // Summe: beste Bezeichnung zuerst; steht der Betrag in der nächsten Zeile, dort nehmen
    let at = -1;
    for (const re of TOT) { for (let i = 0; i < L.length && at < 0; i++) { if (!re.test(L[i]) || (re === TOT[0] ? NOT0 : NOT).test(L[i])) continue; let m = money(L[i]).filter(x => x.v > 0), j = i; if (!m.length && L[i + 1] && !/\p{L}{4}/u.test(L[i + 1])) { m = money(L[i + 1]).filter(x => x.v > 0); j = i + 1; } if (m.length) { o.amt = r2(m[m.length - 1].v); at = i; } } if (at >= 0) break; }
    const firstTot = L.findIndex((l, i) => i <= (at < 0 ? 1e9 : at) && (TOT[0].test(l) || TOT[1].test(l)) && money(l).length), end = firstTot >= 0 ? firstTot : L.findIndex(l => PAY.test(l) && money(l).length);
    // Artikel: Zeilen mit Text und Betrag am Ende vor der Summe. „2 Stk x 1,29“ und Kilopreise sind nur Zusatz
    const Q = [];   // „2 x 1,19“ in eigener Zeile: gehört zum Artikel davor oder danach, dessen Preis genau passt (ALDI druckt es davor, REWE danach)
    L.slice(0, end < 0 ? L.length : end).forEach(l => {
      { const u = money(l), k = u.length === 1 && u[0].v > 0 && l.slice(0, u[0].i).match(/^\W*(?:(\d{1,3})\s*(?:stk|st)?\.?\s*[x×*à])?\W*$/i); if (k && !/\p{L}{3}/u.test(l.slice(u[0].e).replace(/\beur(o)?\b/i, ''))) { Q.push({ at: o.items.length, k: +k[1] || 0, v: u[0].v }); return; } }
      const m = money(l), p = m[m.length - 1]; if (!p || SKIP.test(l) || PAY.test(l) || !/^\s*(€|eur)?\s*[*#]?\s*\p{L}{0,2}\d?\s*[*#]?\s*$/iu.test(l.slice(p.e))) return;
      // „Bier 0,5  4 Ka 19,49  77,96“: Menge und Einzelpreis stehen in derselben Zeile
      { const a = m.length > 1 && m[m.length - 2], k = a && a.v > 0 && l.slice(a.e, p.i).replace(/\s/g, '').length < 4 && l.slice(0, a.i).match(/^(.*\p{L}.*?)\s+(\d{1,3})\s*(?:ka|ha|ki|kasten|kiste|f[li1]|do|pa|pk|krt|st|stk|stück|x)?\.?\s*$/iu);
        if (k && +k[2] > 0) { let n = clear(k[1]); if (/^(p?[fhr]h?an+d|pr?h?ran+d|fran)$/i.test(n)) n = 'Pfand'; const c = r2(k[2] * a.v); if ((n.match(/\p{L}/gu) || []).length >= 3) { o.items.push({ n: ((+k[2] > 1 ? +k[2] + ' × ' : '') + n).slice(0, 60), p: r2(p.v), c }); return; } } }
      const a = m.length > 1 && m[m.length - 2], one = a && Math.abs(a.v - p.v) < .005;   // Einzelpreis = Preis: nur einmal
      let n = (one ? l.slice(0, a.i).replace(/(\s+[1il]?\s*(ka|ha|l?f[li1]|st|stk))?\s*$/i, '').replace(/\s1\s*$/, '') : l.slice(0, p.i)).replace(/(€|\beur\b)/gi, ' '); if (/^\s*\d+([.,]\d+)?\s*(stk|st|x|\*|kg)?\s*(x|\*|à|a)?\s*[\d.,\s]*$/i.test(n)) return;
      { const k = n.match(/(?<!\d)(\d{1,2})\s*[x×]\s*\d{5,}\s/i); if (k && +k[1] > 1) Q.push({ at: o.items.length + 1, k: +k[1], v: 0 }); }   // ALDI, Zeilen verrutscht: „2 x“ vor der Artikelnummer gehört zum nächsten Artikel
      n = n.replace(/^(?:(?!\p{L}{3}).){0,50}?(?<!\d)\d{5,}[.,]?\s+(?=\S*\p{L})/u, '').replace(/^\s*\d{1,2}\s*[x×]\s+(\d{1,4}\s+)?(?=\p{L})/iu, '').replace(/(?<=\p{Ll})1(?=\p{L})/gu, 'l').replace(/(?<![\d,.])([01][.,](?:25|33|75))1(?!\d)/g, '$1l').replace(/\s\d+\s*(x|\*)\s*[\d.,]+\s*$/i, '').replace(/\s[\d.,]+\s*(x|\*)\s*\d+\s*$/i, '').replace(/[^\p{L}\d%&.,'’+/ x-]/gu, ' ').replace(/\s+/g, ' ').replace(/[ .,-]+$/, '').trim();
      if ((n.match(/\p{L}/gu) || []).length < 3 || Math.abs(p.v) > 9999) return; if (/^(p?[fhr]h?an+d|pr?h?ran+d|fran)$/i.test(n)) n = 'Pfand'; o.items.push({ n: n.slice(0, 60), p: r2(p.v) });
    });
    Q.forEach(q => { const hit = [q.at, q.at - 1].map(i => o.items[i]).find(x => { if (!x || x.q) return false; if (!q.v) return x.p > 0 && Math.round(x.p * 100) % q.k === 0; const k = Math.round(x.p / q.v); return k > 1 && k < 100 && (!q.k || q.k === k) && Math.abs(k * q.v - x.p) < .005; }); if (hit) { hit.q = q.v ? Math.round(hit.p / q.v) : q.k; hit.n = (hit.q + ' × ' + hit.n).slice(0, 60); } }); o.items.forEach(x => delete x.q);
    if (!o.amt) { const M = [].concat(...L.filter(l => PAY.test(l) && !/gegeben|r(ü|u)ckgeld|wechsel|\bbar\b/i.test(l)).map(money)).map(x => x.v).filter(v => v > 0); if (M.length) o.amt = r2(Math.max(...M)); }
    { const i = o.items.findIndex((x, k) => k > 0 && o.amt > 0 && x.p === o.amt); if (i > 0) o.items.length = i; }   // Summenzeile, deren Bezeichnung nicht lesbar war
    // verlesene Zeilenpreise: Menge × Einzelpreis nehmen, wenn damit die Summe aufgeht
    let odd = false; { const add = f => r2(o.items.reduce((a, x) => a + f(x), 0)); if (o.amt && Math.abs(add(x => x.p) - o.amt) >= .005 && Math.abs(add(x => x.c || x.p) - o.amt) < .005) { odd = true; o.items.forEach(x => { if (x.c) x.p = x.c; }); } odd = odd || o.items.some(x => x.c && Math.abs(x.c - x.p) >= .005); o.items.forEach(x => delete x.c); }   // odd: Summe geht vielleicht nur zufällig auf, also nicht sicher
    const sum = r2(o.items.reduce((a, x) => a + x.p, 0));
    if (o.amt && sum > 0 && Math.abs(sum - o.amt) >= .005 && L.some(l => PAY.test(l) && !NOT0.test(l) && money(l).some(x => Math.abs(x.v - sum) < .005))) o.amt = sum;   // Summenzeile verlesen, aber Artikel und Kartenzahlung stimmen überein
    o.tot = o.amt > 0; if (!o.amt) o.amt = Math.max(0, sum);   // ohne gelesene Summe ist nichts geprüft, also nie „sicher“
    o.items = o.items.slice(0, 60); o.sure = o.tot && !odd && o.items.length > 0 && Math.abs(sum - o.amt) < .005; return o;
  }
  /* Mehrere Fotos eines Zettels zusammensetzen: Zeilen, die auf zwei Fotos stehen, nur einmal nehmen. Probiert auch andere Reihenfolgen und ohne Abgleich,
     und nimmt, womit Artikel und Summe am besten zusammenpassen; sonst die gegebene Reihenfolge mit Abgleich. */
  function join(T) {
    T = T.filter(t => t && t.trim()); if (T.length < 2) return T[0] || '';
    const nz = s => s.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '').replace(/[il|]/g, '1').replace(/o/g, '0');
    const sim = (a, b) => { if (a.length < 4 || b.length < 4) return 0; let r = [...Array(b.length + 1).keys()]; for (let i = 1; i <= a.length; i++) { const q = [i]; for (let j = 1; j <= b.length; j++) q[j] = Math.min(r[j] + 1, q[j - 1] + 1, r[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); r = q; } return 1 - r[b.length] / Math.max(a.length, b.length); };
    const two = (A, B) => {   // Ende von A auf den Anfang von B legen (Zeilen dürfen fehlen)
      const a = A.split('\n').filter(l => nz(l).length > 2), b = B.split('\n').filter(l => nz(l).length > 2), x = a.map(nz), y = b.map(nz), S = x.map(() => []), get = (i, j) => i < 0 || j < 0 ? { s: j < 0 ? 0 : -.3 * (j + 1), n: 0 } : S[i][j]; let best = { s: 0, n: 0 };
      for (let i = 0; i < x.length; i++) for (let j = 0; j < y.length; j++) { const v = sim(x[i], y[j]), d = get(i - 1, j - 1), u = get(i - 1, j), l = get(i, j - 1); let m = { s: Math.max(u.s, l.s) - .3, n: u.s > l.s ? u.n : l.n, p: u.s > l.s ? u.p : l.p }; if (v > .62 && d.s + v > m.s) m = { s: d.s + v, n: d.n + 1, hit: true, p: [i, j, d.p] }; S[i][j] = m; const e = m.s - .3 * (x.length - 1 - i); if (m.hit && e > best.s) best = { s: e, n: m.n, i, j, p: m.p }; }
      for (let p = best.p; p; p = p[2]) if (!money(a[p[0]]).length && money(b[p[1]]).length) a[p[0]] = b[p[1]];   // am Bildrand abgeschnittene Zeile: Fassung vom anderen Foto
      return best.n > 1 || best.s > .8 ? a.slice(0, best.i + 1).concat(b.slice(best.j + 1)).join('\n') : A + '\n' + B; };
    const perm = L => L.length < 2 ? [L] : L.flatMap((x, i) => perm(L.filter((_, k) => k !== i)).map(p => [x, ...p])); let top = null, val = -1;
    perm(T).forEach((p, k) => [p.reduce(two), p.join('\n')].forEach((t, z) => { const o = parse(t), v = (o.sure && o.items.length > 1 ? 10 : 0) + (o.tot ? 2 : 0) + (o.date ? .2 : 0) - z * .2 - (k ? .5 : 0); if (v > val) { val = v; top = t; } }));
    return top;
  }
  // Teilfoto eines langen Zettels: läuft oben und unten aus dem Bild. Vorschlag nur, wenn er fast die ganze Höhe hat und ordentlich rechteckig ist, sonst das ganze Bild
  function findPart(src) {
    const f = find(src).find(o => { const q = o.q, a = q[1][0] - q[0][0], b = q[2][0] - q[3][0]; return a > .4 && b > .4 && Math.min(a, b) / Math.max(a, b) > .85 && Math.min(q[3][1] - q[0][1], q[2][1] - q[1][1]) > .75; });
    return f ? f.q : [[0, 0], [1, 0], [1, 1], [0, 1]];
  }
  window.wexBon = { join, findPart, load, pack, shrink, rot, find, crop, read, parse };
})();

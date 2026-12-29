/* WexBon – Kassenzettel auf dem Gerät lesen (zuerst für die Getränke-App). Erst bei Bedarf laden, alles hängt an window.wexBon:
   shrink(file) → Promise<{ img, th, src }>: img = JPEG als Data-URL (höchstens 900.000 Zeichen, passt in ein Firestore-Dokument), th = kleine Vorschau, src = Zeichenfläche für read
   read(src, on?) → Promise<Text>; on(0…1) = Fortschritt. Die Texterkennung (Tesseract, WexUmzug: ocr/) läuft nur auf dem Gerät, das Bild geht an keinen Dienst.
   parse(text) → { shop, date: 'JJJJ-MM-TT' | '', amt: Zahl | 0, items: [{ n, p }], sure }; Mengen stehen vorn im Namen („2 × Milch“). sure = die Artikel ergeben genau die Summe
   Die Erkennung kann sich irren: Betrag, Geschäft, Datum und Artikel immer vom Menschen prüfen lassen. */
(function () {
  const OCR = new URL('/wexhainis-umzug/ocr/', location.origin).href;
  const js = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => { s.remove(); no(new Error('Texterkennung nicht geladen')); }; document.head.append(s); });
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
  function draw(im, w, h, W) { const z = Math.min(1, W / Math.max(1, w)), c = canvas(w * z, h * z), x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height); return c; }

  async function shrink(file) {
    const url = URL.createObjectURL(file); let im;
    try { im = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('Bild konnte nicht gelesen werden')); i.src = url; });
      const w = im.naturalWidth, h = im.naturalHeight; if (!w || !h) throw new Error('Bild konnte nicht gelesen werden');
      const src = draw(im, w, h, Math.min(1800, w * Math.min(1, Math.sqrt(9e6 / (w * h)))));   // Grenze der Zeichenfläche auf dem iPhone rund 16 Mio. Bildpunkte
      let W = Math.min(src.width, 1300, src.width * Math.min(1, 2600 / src.height)), q = .72, img = '';
      for (let i = 0; i < 9; i++) { img = draw(src, src.width, src.height, W).toDataURL('image/jpeg', q); if (img.length <= 480000 || (i > 4 && img.length <= 900000)) break; if (q > .5) q -= .1; else W *= .82; }
      if (img.length > 900000) throw new Error('Bild ist zu groß');
      const t = canvas(84, 112), x = t.getContext('2d'), z = Math.max(84 / src.width, 112 / src.height); x.drawImage(src, (84 - src.width * z) / 2, 0, src.width * z, src.height * z);
      return { img, th: t.toDataURL('image/jpeg', .6), src };
    } finally { URL.revokeObjectURL(url); }
  }

  // Schatten und dunkles Papier ausgleichen: jeden Punkt mit der hellsten Umgebung vergleichen
  function clean(src) {
    const W = src.width, H = src.height, x0 = src.getContext('2d'), D = x0.getImageData(0, 0, W, H), d = D.data, B = 32, bw = Math.ceil(W / B), bh = Math.ceil(H / B), g = new Uint8Array(W * H);
    for (let i = 0, j = 0; j < g.length; i += 4, j++) g[j] = (d[i] * 30 + d[i + 1] * 59 + d[i + 2] * 11) / 100;
    // Rauschen dämpfen (3 × 3)
    { const q = g.slice(); for (let y = 1; y < H - 1; y++) for (let x = 1, i = y * W + 1; x < W - 1; x++, i++) g[i] = (q[i] * 4 + (q[i - 1] + q[i + 1] + q[i - W] + q[i + W]) * 2 + q[i - W - 1] + q[i - W + 1] + q[i + W - 1] + q[i + W + 1]) >> 4; }
    const bg = new Float32Array(bw * bh);
    for (let by = 0; by < bh; by++) for (let bx = 0; bx < bw; bx++) { const h = new Uint16Array(256); let n = 0; for (let y = by * B; y < Math.min(H, by * B + B); y += 2) for (let x = bx * B; x < Math.min(W, bx * B + B); x += 2) { h[g[y * W + x]]++; n++; } let v = 255, c = 0; while (v > 0 && (c += h[v]) < n * .2) v--; bg[by * bw + bx] = v; }
    // Papier vom Untergrund trennen (Otsu über die Felder, größte helle Fläche); ohne klaren Unterschied bleibt das ganze Bild.
    // Gemessen wird der dunkelste Farbkanal: Papier ist grau bis weiß, farbige Decken und Holztische fallen dabei deutlich ab.
    let paper = null; { const bgG = bg.slice(), mc = new Float32Array(bg.length);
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
      const v = Math.max(0, Math.min(255, (g[y * W + x] / Math.max(40, b) - .45) / .45 * 255)), i = (y * W + x) * 4; d[i] = d[i + 1] = d[i + 2] = paper && !paper[(y / B | 0) * bw + (x / B | 0)] ? 255 : v; d[i + 3] = 255; } }
    const c = canvas(W, H); c.getContext('2d').putImageData(D, 0, 0); return c;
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

  async function read(src, on) {
    const say = p => { try { on && on(p); } catch (e) {} };
    if (!window.Tesseract) await js(OCR + 'tesseract.min.js');
    const wk = await Tesseract.createWorker('deu', 1, { workerPath: OCR + 'worker.min.js', corePath: OCR.slice(0, -1), langPath: OCR.slice(0, -1), workerBlobURL: false, logger: m => { if (m.status === 'recognizing text') say(.15 + .85 * m.progress); } });
    try {
      const im = straight(clean(src)), go = async m => { say(.15); await wk.setParameters({ tessedit_pageseg_mode: m, preserve_interword_spaces: '1' }); return (await wk.recognize(im)).data.text || ''; };
      const a = await go('6'), A = parse(a); if (A.sure && A.shop) return a;
      const b = await go('4'), P = parse(b), pt = o => (o.sure ? 5 : 0) + (o.amt ? 3 : 0) + (o.date ? 1 : 0) + Math.min(4, o.items.length) / 2; return pt(P) > pt(A) ? b : a;
    } finally { wk.terminate(); }
  }

  const SHOPS = [['REWE'], ['EDEKA', 'E center', 'Edeka'], ['Marktkauf'], ['ALDI', 'ALDI SÜD', 'ALDI Nord'], ['Lidl'], ['Kaufland'], ['PENNY'], ['Netto', 'Netto Marken'], ['NORMA'], ['real'], ['METRO'], ['SELGROS'], ['Transgourmet'], ['Handelshof'], ['dm', 'dm-drogerie', 'dm drogerie'], ['ROSSMANN'], ['Müller', 'Müller Handels'], ['OBI'], ['BAUHAUS'], ['HORNBACH'], ['toom'], ['hagebau', 'hagebaumarkt'], ['IKEA'], ['ACTION'], ['TEDi'], ['Woolworth'], ['Fristo'], ['trinkgut'], ['Getränke Hoffmann'], ['Dursty'], ['dodenhof'], ['ARAL'], ['Shell'], ['ESSO'], ['JET'], ['AGIP'], ['Total'], ['Deutsche Post'], ['MediaMarkt', 'Media Markt'], ['Saturn'], ['BAUMARKT']];
  const num = s => { const m = String(s).replace(/\s/g, '').match(/^(-?)(\d{1,3}(?:[.']\d{3})*|\d+)[.,](\d{2})(-?)$/); return m ? (m[1] || m[4] ? -1 : 1) * (+m[2].replace(/[.']/g, '') + +m[3] / 100) : NaN; };
  const MON = /(-\s?)?(\d{1,3}(?:[.']\d{3})+|\d{1,5})\s?[.,]\s?(\d{2})(\s?-)?(?![\d.,]*\d)/g;
  const money = l => [...l.matchAll(MON)].map(m => ({ v: num((m[1] ? '-' : '') + m[2] + ',' + m[3] + (m[4] ? '-' : '')), i: m.index, e: m.index + m[0].length })).filter(x => !isNaN(x.v));
  const r2 = n => Math.round(n * 100) / 100, iso = (y, m, d) => y + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0');
  const TOT = [/zu\s*(zahlen|bezahlen)|zahlbetrag|endbetrag|gesamt\s*-?\s*(betrag|summe|preis)|rechnungsbetrag|\baldi\s*preis\b/i, /\b[s5]umme\b|\btotal\b|\bgesamt\b|^\s*sume\b/i, /\bbetrag\b/i];
  const NOT = /zwischen|mwst|m\.w|ust\b|steuer|netto\s*(betrag|summe|umsatz)?\s*\d|brutto|r(ü|u)ckgeld|gegeben|gesparte?|ersparnis|punkte|payback|rabattf|artikel\s*:|anzahl/i;
  const NOT0 = /zwischen|gegeben|r(ü|u)ckgeld|gespart|ersparnis|^\s*(mwst|netto|steuer)/i;
  const PAY = /\b(bar|visa|mastercard|maestro|girocard|ec[- ]?(karte|cash)?|kreditkarte|karte|kartenzahlung|paypal|gegeben|r(ü|u)ckgeld|wechselgeld)\b/i;
  const SKIP = /mwst|\bust\b|steuer|\btel\b|\bfax\b|\buid\b|\bst\.?-?nr|bon-?nr|\bbeleg|\bkasse\b|bediener|filiale|markt:|datum|uhrzeit|\buhr\b|terminal|trace|\biban\b|kartennr|summe|gesamt|\btotal\b|^\s*(eur|euro|preis)\b|payback|punkte|coupon|€\/|eur\s?\/|\/\s?(kg|l|stk|st)\b/i;

  function parse(text) {
    const L = String(text || '').split(/\r?\n/).map(l => l.replace(/(\d)\s*\*\s*(?=\d)/g, '$1 x ').replace(/[|_~»«“”„"*=]+/g, ' ').replace(/(\d)\s*[.,]\s*[oO0]{2}(?=\D|$)/g, '$1,00').replace(/\s+$/, '')).filter(l => l.trim()), o = { shop: '', date: '', amt: 0, items: [], sure: false };
    // Geschäft: bekannter Name (oben zuerst), sonst die erste Zeile, die wie ein Name aussieht
    const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); let bi = 1e9;
    SHOPS.forEach(([n, ...a]) => [n, ...a].forEach(k => { const re = new RegExp('(^|[^\\p{L}])' + esc(k) + '($|[^\\p{L}])', k.length < 4 || /^(total|real|jet|action|netto|müller)$/i.test(k) ? 'u' : 'iu'), i = L.findIndex((l, j) => (k.length > 5 || j < 8) && re.test(l)); if (i >= 0 && i < bi) { bi = i; o.shop = n; } }));
    if (!o.shop) { const z = L.slice(0, 14).findIndex(x => /(?<!\d)\d{5}\s+\p{L}{3}/u.test(x) && !/\d[.,]\d{2}\b/.test(x)), top = [...(z > 0 ? L.slice(Math.max(0, z - 3), z) : []), ...L.slice(0, 6)];   // der Name steht direkt über der Adresse (PLZ Ort), darüber oft nur Störungen
      const l = top.find(x => (x.match(/\p{L}/gu) || []).length >= 4 && !/\d{3}|str\.|stra(ß|ss)e|tel|www|willkommen|kassenbon|rechnung|quittung|kundenbeleg/i.test(x)); if (l) o.shop = l.replace(/[^\p{L}\d&.'’ -]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 40); }
    // Datum: höchstens gut zwei Jahre alt, nicht in der Zukunft
    const now = Date.now(), D = []; L.forEach(l => { let m; const a = /(?<!\d)(\d{1,2})\s?[./-]\s?(\d{1,2})\s?[./-]\s?(20\d{2}|\d{2})(?!\d)/g, b = /(20\d{2})-(\d{2})-(\d{2})/g; while ((m = a.exec(l))) D.push([+(m[3].length === 2 ? '20' + m[3] : m[3]), +m[2], +m[1], /datum|uhr|\d{1,2}:\d{2}/i.test(l)]); while ((m = b.exec(l))) D.push([+m[1], +m[2], +m[3], true]); });
    const ok = D.filter(([y, m, d]) => { const t = new Date(y, m - 1, d); return m >= 1 && m <= 12 && t.getDate() === d && +t <= now + 864e5 && +t > now - 800 * 864e5; }), hit = ok.find(x => x[3]) || ok[0]; if (hit) o.date = iso(hit[0], hit[1], hit[2]);
    // Summe: beste Bezeichnung zuerst; steht der Betrag in der nächsten Zeile, dort nehmen
    let at = -1;
    for (const re of TOT) { for (let i = 0; i < L.length && at < 0; i++) { if (!re.test(L[i]) || (re === TOT[0] ? NOT0 : NOT).test(L[i])) continue; let m = money(L[i]).filter(x => x.v > 0), j = i; if (!m.length && L[i + 1] && !/\p{L}{4}/u.test(L[i + 1])) { m = money(L[i + 1]).filter(x => x.v > 0); j = i + 1; } if (m.length) { o.amt = r2(m[m.length - 1].v); at = i; } } if (at >= 0) break; }
    const firstTot = L.findIndex((l, i) => i <= (at < 0 ? 1e9 : at) && (TOT[0].test(l) || TOT[1].test(l)) && money(l).length), end = firstTot >= 0 ? firstTot : L.findIndex(l => PAY.test(l) && money(l).length);
    // Artikel: Zeilen mit Text und Betrag am Ende vor der Summe. „2 Stk x 1,29“ und Kilopreise sind nur Zusatz
    const Q = [];   // „2 x 1,19“ in eigener Zeile: gehört zum Artikel davor oder danach, dessen Preis genau passt (ALDI druckt es davor, REWE danach)
    L.slice(0, end < 0 ? L.length : end).forEach(l => {
      { const u = money(l), k = u.length === 1 && u[0].v > 0 && l.slice(0, u[0].i).match(/^\W*(?:(\d{1,3})\s*(?:stk|st)?\.?\s*[x×*à])?\W*$/i); if (k && !/\p{L}{3}/u.test(l.slice(u[0].e))) { Q.push({ at: o.items.length, k: +k[1] || 0, v: u[0].v }); return; } }
      const m = money(l), p = m[m.length - 1]; if (!p || SKIP.test(l) || PAY.test(l) || !/^\s*(€|eur)?\s*[*#]?\s*\p{L}{0,2}\d?\s*[*#]?\s*$/iu.test(l.slice(p.e))) return;
      let n = l.slice(0, p.i).replace(/(€|\beur\b)/gi, ' '); if (/^\s*\d+([.,]\d+)?\s*(stk|st|x|\*|kg)?\s*(x|\*|à|a)?\s*[\d.,\s]*$/i.test(n)) return;
      n = n.replace(/^(?:(?!\p{L}{3}).){0,50}?(?<!\d)\d{5,}\s+(?=\S*\p{L})/u, '').replace(/(?<=\p{Ll})1(?=\p{L})/gu, 'l').replace(/(?<![\d,.])([01][.,](?:25|33|75))1(?!\d)/g, '$1l').replace(/\s\d+\s*(x|\*)\s*[\d.,]+\s*$/i, '').replace(/\s[\d.,]+\s*(x|\*)\s*\d+\s*$/i, '').replace(/[^\p{L}\d%&.,'’+/ x-]/gu, ' ').replace(/\s+/g, ' ').replace(/[ .,-]+$/, '').trim();
      if ((n.match(/\p{L}/gu) || []).length < 3 || Math.abs(p.v) > 9999) return; o.items.push({ n: n.slice(0, 60), p: r2(p.v) });
    });
    Q.forEach(q => { const hit = [q.at, q.at - 1].map(i => o.items[i]).find(x => { if (!x || x.q) return false; const k = Math.round(x.p / q.v); return k > 1 && k < 100 && (!q.k || q.k === k) && Math.abs(k * q.v - x.p) < .005; }); if (hit) { hit.q = Math.round(hit.p / q.v); hit.n = (hit.q + ' × ' + hit.n).slice(0, 60); } }); o.items.forEach(x => delete x.q);
    const sum = r2(o.items.reduce((a, x) => a + x.p, 0));
    if (o.amt && sum > 0 && Math.abs(sum - o.amt) >= .005 && L.some(l => PAY.test(l) && !NOT0.test(l) && money(l).some(x => Math.abs(x.v - sum) < .005))) o.amt = sum;   // Summenzeile verlesen, aber Artikel und Kartenzahlung stimmen überein
    if (!o.amt) { const M = [].concat(...L.filter(l => PAY.test(l) && !/gegeben|r(ü|u)ckgeld|wechsel|\bbar\b/i.test(l)).map(money)).map(x => x.v).filter(v => v > 0); o.amt = M.length ? r2(Math.max(...M)) : Math.max(0, sum); }
    o.items = o.items.slice(0, 60); o.sure = o.items.length > 0 && Math.abs(sum - o.amt) < .005; return o;
  }
  window.wexBon = { shrink, read, parse };
})();

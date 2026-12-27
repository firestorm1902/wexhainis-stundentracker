/* WexPay – Bausteine rund ums Bezahlen (zuerst für WexShop): IBAN prüfen, GiroCode, PDF ohne Bibliothek.
   Erst bei Bedarf laden: <script src="/wexhainis-stundentracker/core/wex-pay.js"> oder import(…). Alles hängt an window.wexPay:
   ibanOk(s), ibanFmt(s) · epc({ name, iban, bic, amt, ref }) = Text des GiroCodes (EPC 069-12, Fassung 002)
   qr({ …, title }) → Promise<canvas> · pdf() = einfaches Dokument (Helvetica): .text(x, s, größe, { bold, right, center, gray }), .line(x1, x2, breite), .need(höhe), .qr(x, größe, muster aus mat()), .y, .build() → Blob
   qr nutzt ZXing aus dem Strichliste-Repo (index_min.js), damit es die Datei nur einmal gibt.
   Die Getränke-App hat noch eine eigene, ältere Fassung davon. Änderungen am GiroCode oder PDF an beiden Stellen prüfen. */
(function () {
  const ibanFmt = s => String(s || '').replace(/\s+/g, '').toUpperCase().replace(/(.{4})/g, '$1 ').trim();
  function ibanOk(s) {
    s = String(s || '').replace(/\s+/g, '').toUpperCase(); if (!/^[A-Z]{2}[0-9]{2}[A-Z0-9]{11,30}$/.test(s)) return false;
    const t = (s.slice(4) + s.slice(0, 4)).replace(/[A-Z]/g, c => c.charCodeAt(0) - 55); let m = 0;
    for (let i = 0; i < t.length; i++) m = (m * 10 + +t[i]) % 97; return m === 1;
  }
  // Umlaute umschreiben: Dann ist der Text in jedem Zeichensatz gleich und jede Banking-App liest ihn richtig
  const plain = (s, n) => String(s || '').replace(/[äöüÄÖÜß]/g, x => ({ ä: 'ae', ö: 'oe', ü: 'ue', Ä: 'Ae', Ö: 'Oe', Ü: 'Ue', ß: 'ss' })[x]).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[–—]/g, '-').replace(/[^\x20-\x7e]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
  function epc(o) {
    const bic = String(o.bic || '').replace(/\s/g, '').toUpperCase();
    return ['BCD', '002', '1', 'SCT', /^[A-Z0-9]{8}([A-Z0-9]{3})?$/.test(bic) ? bic : '', plain(o.name, 70), String(o.iban).replace(/\s/g, '').toUpperCase(), 'EUR' + (+o.amt).toFixed(2), '', '', plain(o.ref, 140)].join('\n');
  }
  let zx = null;
  const zxLoad = () => zx = zx || new Promise((res, rej) => { if (window.ZXing) return res(); const s = document.createElement('script'); s.src = '/wexhainis-strichliste/index_min.js'; s.onload = () => window.ZXing ? res() : rej(new Error('zxing')); s.onerror = () => { zx = null; s.remove(); rej(new Error('zxing')); }; document.head.append(s); });
  async function mat(o) {   // QR-Muster: getWidth(), get(spalte, zeile); auch für pdf().qr
    await zxLoad(); const Z = window.ZXing, h = new Map([[Z.EncodeHintType.ERROR_CORRECTION, Z.QRCodeDecoderErrorCorrectionLevel.M], [Z.EncodeHintType.MARGIN, 0]]); return new Z.QRCodeWriter().encode(epc(o), Z.BarcodeFormat.QR_CODE, 0, 0, h);
  }
  async function qr(o) {
    const m = await mat(o), n = m.getWidth(), W = 720, z = Math.floor((W - 80) / n), q = Math.floor((W - z * n) / 2), cv = document.createElement('canvas'), x = cv.getContext('2d'); cv.width = W; cv.height = W + 96;
    x.fillStyle = '#fff'; x.fillRect(0, 0, W, cv.height); x.fillStyle = '#000';
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (m.get(i, j)) x.fillRect(q + i * z, q + j * z, z, z);
    x.textAlign = 'center'; x.font = '700 38px sans-serif'; x.fillText((+o.amt).toLocaleString('de-DE', { style: 'currency', currency: 'EUR' }), W / 2, W + 16, W - 40); x.font = '28px sans-serif'; x.fillText(o.ref || '', W / 2, W + 62, W - 40);
    return cv;
  }
  // kleines PDF ohne Bibliothek (Helvetica, WinAnsi)
  const HW = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584];
  function pdfDoc() {
    const W = 595, H = 842, M = 48, pages = []; let cur = null;
    const tw = (s, sz) => { let w = 0; for (const ch of String(s)) { const c = ch.codePointAt(0); if (c > 255 && WIN[ch] == null) continue; w += (c >= 32 && c <= 126 ? HW[c - 32] : 556); } return w * sz / 1000; };
    const WIN = { 'ä': 0xE4, 'ö': 0xF6, 'ü': 0xFC, 'Ä': 0xC4, 'Ö': 0xD6, 'Ü': 0xDC, 'ß': 0xDF, '€': 0x80, '·': 0xB7, '×': 0xD7, '−': 0x2D, '–': 0x2D, '—': 0x2D, '’': 0x27, '„': 0x22, '“': 0x22, ' ': 0x20, '✓': 0x2B };
    const enc = s => { let o = ''; for (const ch of String(s)) { let c = WIN[ch] != null ? WIN[ch] : ch.codePointAt(0); if (c > 255 || c < 32) continue; const x = String.fromCharCode(c); o += (x === '(' || x === ')' || x === '\\') ? '\\' + x : x; } return o; };
    const api = {
      W, H, M, y: 0, tw,
      page() { cur = []; pages.push(cur); api.y = H - M; },
      need(h) { if (api.y - h < M + 30) api.page(); },
      text(x, s, sz, o) { o = o || {}; const w = tw(s, sz); const xx = o.right ? x - w : o.center ? x - w / 2 : x; cur.push((o.gray != null ? o.gray + ' g ' : '0 g ') + 'BT /F' + (o.bold ? 2 : 1) + ' ' + sz + ' Tf ' + xx.toFixed(1) + ' ' + api.y.toFixed(1) + ' Td (' + enc(s) + ') Tj ET'); },
      line(x1, x2, w) { cur.push((w || 0.6) + ' w 0.6 G ' + x1 + ' ' + api.y.toFixed(1) + ' m ' + x2 + ' ' + api.y.toFixed(1) + ' l S'); },
      qr(x, size, m) { const n = m.getWidth(), z = size / n; let s = '0 g'; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (m.get(i, j)) { let k = i; while (k + 1 < n && m.get(k + 1, j)) k++; s += ' ' + (x + i * z).toFixed(2) + ' ' + (api.y - (j + 1) * z).toFixed(2) + ' ' + ((k - i + 1) * z).toFixed(2) + ' ' + z.toFixed(2) + ' re'; i = k; } cur.push(s + ' f'); },   // Oberkante = .y
      build() {
        const objs = []; const add = s => { objs.push(s); return objs.length; };
        add('<< /Type /Catalog /Pages 2 0 R >>'); add(''); // 2 = Pages (später)
        const f1 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
        const f2 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
        const kids = [];
        pages.forEach(p => {
          const body = p.join('\n'); const cid = add('<< /Length ' + body.length + ' >>\nstream\n' + body + '\nendstream');
          kids.push(add('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + W + ' ' + H + '] /Resources << /Font << /F1 ' + f1 + ' 0 R /F2 ' + f2 + ' 0 R >> >> /Contents ' + cid + ' 0 R >>'));
        });
        objs[1] = '<< /Type /Pages /Count ' + kids.length + ' /Kids [' + kids.map(k => k + ' 0 R').join(' ') + '] >>';
        let out = '%PDF-1.4\n', offs = [];
        objs.forEach((o, i) => { offs.push(out.length); out += (i + 1) + ' 0 obj\n' + o + '\nendobj\n'; });
        const xr = out.length; out += 'xref\n0 ' + (objs.length + 1) + '\n0000000000 65535 f \n' + offs.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('') + 'trailer\n<< /Size ' + (objs.length + 1) + ' /Root 1 0 R >>\nstartxref\n' + xr + '\n%%EOF';
        const u = new Uint8Array(out.length); for (let i = 0; i < out.length; i++) u[i] = out.charCodeAt(i) & 255; return new Blob([u], { type: 'application/pdf' });
      }
    };
    api.page(); return api;
  }
  window.wexPay = { ibanOk, ibanFmt, epc, qr, mat, pdf: pdfDoc };
})();

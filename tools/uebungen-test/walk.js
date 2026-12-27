// Spielt eine Übung durch, indem es immer nur dem gelben Rahmen folgt (so wie ein Mitglied). Aufruf: node walk.js umzug|shop|chat|apps|stundentracker [track] [hub|pc]
// Vorher im Ordner mit allen Repos: python3 -m http.server 8793. Ergebnis muss „ENDE“ und „Seitenfehler: []“ sein.
const { chromium } = require('playwright');
const [app, track = 'member', mode = ''] = process.argv.slice(2), ORG = process.env.ORG || 'http://127.0.0.1:8793', SHOT = process.env.SHOT;
const K = { umzug: 'um', shop: 'sh', chat: 'ch', apps: 'wa', stundentracker: 'st' }[app];
(async () => {
  const b = await chromium.launch(), pc = mode === 'pc';
  const c = await b.newContext(pc ? { viewport: { width: 1360, height: 850 }, serviceWorkers: 'block' } : { viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
  const p = await c.newPage(), errs = [], out = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errs.push('console: ' + m.text().slice(0, 200)));
  const arm = f => f.evaluate(([k, t]) => sessionStorage.setItem('wexdemo_' + k, t), [K, track]);
  let P = p;
  if (mode === 'hub') { // eingebettet in WexApps (gleicher Rahmen wie dort)
    await p.goto(ORG + '/wexhainis-apps/demo/app.html'); await p.evaluate(([a, k, t]) => { sessionStorage.setItem('wexdemo_' + k, t); document.body.innerHTML = '<iframe id="f" src="/wexhainis-' + a + '/" style="position:fixed;inset:0;width:100%;height:100%;border:0"></iframe>'; }, [app, K, track]);
    P = await (await p.waitForSelector('#f')).contentFrame();
  } else { await p.goto(ORG + '/wexhainis-' + app + '/demo/guide.js'); await arm(p); await p.goto(ORG + '/wexhainis-' + app + '/'); }
  p.on('request', r => { const u = r.url(); if (!u.startsWith(ORG) && !/^(data|blob):/.test(u)) out.push(u.slice(0, 120)); });
  await P.waitForSelector('#coach', { timeout: 15000 }); await p.waitForTimeout(1200);
  const st = () => P.evaluate(() => { const e = document.querySelector('#coach'); return { n: e.querySelector('.co-n').textContent, t: e.querySelector('h4').textContent, next: !!e.querySelector('[data-co=next]:not(:disabled)'), end: !!e.querySelector('.pri[data-co=exit]'), act: !!e.querySelector('[data-co=act]') }; });
  let step = '', tries = 0, path = [];
  for (let n = 0; n < 140; n++) {
    const s = await st(); if (s.n !== step) { if (step) console.log('  ' + path.join(' › ')); step = s.n; tries = 0; path = []; console.log(s.n + ' ' + s.t); if (SHOT) await p.screenshot({ path: SHOT + '_' + app + '_' + track + mode + '_' + s.n.replace(/\D+/g, '-') + '.png' }); }
    if (s.end) { console.log('ENDE'); break; }
    if (s.next) { await P.click('#coach [data-co=next]'); await p.waitForTimeout(500); continue; }
    if (++tries > 14) { console.log('  ' + path.join(' › ')); console.log('HÄNGT'); await p.screenshot({ path: (SHOT || '/tmp/uebung') + '_haengt.png' }); break; }
    const h = await P.$('.co-hl:not(#coach *)');
    if (!h) { if (s.act) { path.push('Karte'); await P.click('#coach [data-co=act]'); } else path.push('–'); await p.waitForTimeout(600); continue; }
    const d = await h.evaluate(e => ({ tag: e.tagName, id: e.id, msg: e.matches('.msg'), txt: (e.getAttribute('aria-label') || e.textContent || '').trim().slice(0, 28), hidden: (() => { const r = e.getBoundingClientRect(), x = document.elementFromPoint(r.left + r.width / 2, Math.min(innerHeight - 2, Math.max(1, r.top + r.height / 2))); return !(x && (e.contains(x) || x.contains(e))); })() }));
    path.push((d.txt || '#' + d.id) + (d.hidden ? ' [VERDECKT]' : ''));
    try {
      if (/INPUT|TEXTAREA/.test(d.tag)) { await h.fill(d.id === 'std' ? (/Vertippt|Abgelehnt/.test(s.t) ? '3' : '2,5') : d.id === 'tat' ? 'Platzpflege' : 'Ja, bin dabei!'); await h.evaluate(e => e.blur()); }
      else if (d.msg) await h.click({ button: 'right', timeout: 3000 });
      else await h.click({ timeout: 3000, delay: /gedrückt halten/.test(d.txt) ? 1200 : 0 });   // Löschen/Stornieren: halten
    } catch (e) { path.push('FEHLER ' + e.message.split('\n')[0]); }
    await p.waitForTimeout(700);
  }
  await P.click('#coach [data-co=exit]'); await p.waitForTimeout(1500);
  const rest = await p.evaluate(k => Object.keys(sessionStorage).filter(x => x === 'wexdemo_' + k || x.startsWith('demo_' + k + ':')), K);
  console.log('Seitenfehler:', errs.slice(0, 4), '| Reste nach Beenden:', rest.length, '| nach außen:', out.filter(u => !/gstatic|googleapis/.test(u)).slice(0, 4)); await b.close();
})();

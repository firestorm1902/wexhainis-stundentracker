/* Übungen für den Stundentracker (Technik: core/demo/). Bei Änderungen an der Oberfläche hier mitziehen. */
const ME = 'DEMO_ME';
const iso = n => { const d = new Date(); d.setDate(d.getDate() + n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
export function seed() {
  const y = new Date().getFullYear(), row = (datum, taetigkeit, stunden, o) => Object.assign({ uid: ME, name: 'Lena Müller', t: 1, datum, taetigkeit, stunden, notiz: '', status: 'ok', okByName: 'Admin (Beispiel)', okAt: Date.now() }, o);
  const sh = (id, cat, from, to, need) => ({ id, cat, from, to, need, note: '' });
  const ei = (title, n, dl, shifts, o) => Object.assign({ title, date: iso(n), place: 'Vereinsheim', desc: '', dl: Date.now() + dl * 864e5, shifts, showNames: false, closed: false, t: 1, tu: 1, by: 'u_adm', byName: 'Admin (Beispiel)' }, o);
  return { users: { [ME]: { name: 'Lena Müller', email: 'du@uebung.example', std: true, mnr: 79 } }, stdcfg: { main: { soll: 10, rate: 10, name: 'Verein (Beispiel)' }, contacts: { list: [{ uid: 'u_adm', name: 'Admin (Beispiel)', role: 'super' }] } }, config: { stdfeat: {} },
    stunden: { s1: row(y + '-01-01', 'Aufbau Winterfest', 4), s2: row(iso(0), 'Kuchen verkauft', 9, { status: 'abgelehnt', grund: 'Bitte Stunden prüfen: Es waren 3.' }) },
    einsaetze: { e1: ei('Sommerfest', 20, 7, [sh('a', 'Theke', '11:00', '15:00', 3), sh('b', 'Theke', '15:00', '19:00', 3), sh('c', 'Kasse', '11:00', '15:00', 1)], { desc: 'Wir brauchen Helfer an Theke und Kasse.' }),
      e2: ei('Altpapiersammlung', 25, 10, [sh('a', '', '09:00', '12:00', 6)]), e3: ei('Weihnachtsmarkt', 30, -1, [sh('a', 'Stand', '14:00', '17:00', 1), sh('b', 'Stand', '17:00', '20:00', 2)], { planPub: true, plan: { a: ['u_max'], b: ['u_tom'] } }) },
    einsatzBoard: { e1: { m: { u_max: { s: { a: 'w' } }, u_tom: { s: { b: 'w', c: 'a' } } } }, e2: { m: {} }, e3: { m: {} } } };
}
export function tracks({ $, get, vals, put, vis, first, shown, overlay }) {
  const nav = v => () => first('nav [data-v=' + v + ']:not(.on)');
  const btn = (re, root) => () => [...document.querySelectorAll((root || '#vEins') + ' button')].find(b => shown(b) && re.test(b.textContent)) || null;
  const item = (re, sel) => () => { const x = [...document.querySelectorAll('#list .item')].find(e => re.test(e.textContent)); return x && x.offsetHeight ? x.querySelector(sel) : null; };
  const open = re => () => btn(/← Alle Einsätze/)() && !([...document.querySelectorAll('#vEins h2')].some(h => re.test(h.textContent))) ? btn(/← Alle Einsätze/)() : [...document.querySelectorAll('#vEins .ecard')].find(c => c.offsetHeight > 0 && re.test(c.textContent)) || null;
  const neu = () => vals('stunden').find(r => r.uid === ME && r._id !== 's1' && r._id !== 's2'), meld = e => get('einsatzMeld', e + '_' + ME);
  const clock = () => { try { return !!localStorage.getItem('st_clock_' + ME); } catch (e) { return false; } };
  const send = () => { const e = [['#std', 2.5], ['#tat', 1]].find(([s]) => $(s) && !$(s).value.trim()); return e ? first(e[0]) : first('#bs'); };
  const yes = re => () => overlay() ? btn(re, '#dlg,#modal')() : null;
  const hello = 'Du bist hier als <b>Lena Müller</b> angemeldet. Alles ist nur Übung: Nichts geht an den Verein.', bye = 'Tippe auf <b>Übung beenden</b>, dann bist du wieder in der echten App.';
  return {
    member: { steps: [
      { t: 'Willkommen', say: hello + ' Oben siehst du deine <b>Pflichtstunden</b>: was geschafft ist und was noch fehlt.', ok: () => true },
      { t: 'Stunden eintragen', say: 'Du hast heute <b>2,5</b> Stunden den Platz gepflegt. Trage unter <b>Eintragen</b> die Stunden und die <b>Tätigkeit</b> ein und tippe auf <b>Senden</b>.', low: 'Stunden und Tätigkeit eintragen, dann „Senden“.', hl: [nav('new'), send], ok: () => !!neu() },
      { t: 'Eintrag ansehen', say: 'Tippe unten auf <b>Liste</b>. Dein Eintrag <b>wartet auf Genehmigung</b>, erst danach zählt er.', hl: [nav('list')], ok: () => vis('#vList') },
      { t: 'Vertippt? Ändern', say: 'Solange der Eintrag wartet, kannst du ihn ändern. Tippe in der Liste auf den <b>Stift</b>, ändere die Stunden auf <b>3</b> und tippe auf <b>Änderung senden</b>.', low: 'Stunden auf 3 ändern, dann „Änderung senden“.', hl: [() => { const x = $('#bc'); return x && x.offsetHeight ? ($('#std').value.trim() === '3' ? first('#bs') : first('#std')) : null; }, item(/wartet auf/, '[aria-label=Bearbeiten]'), nav('list')], ok: () => { const r = neu(); return !!r && +r.stunden === 3; } },
      { t: 'Genehmigung', say: 'Ein Admin prüft deinen Eintrag. Tippe hier in der Karte auf <b>Admin genehmigt</b>. Bei dir meldet es die Glocke.', act: () => ({ label: '✓ Admin genehmigt (Simulation)', fn: () => { const r = neu(); if (r) put('stunden', r._id, { status: 'ok', okByName: 'Admin (Beispiel)', okAt: Date.now() }, true); } }), ok: () => { const r = neu(); return !!r && r.status === 'ok'; } },
      { t: 'Abgelehnt? Korrigieren', say: 'Beim Eintrag <b>Kuchen verkauft</b> steht, warum er abgelehnt wurde. Tippe in der <b>Liste</b> auf den Stift, trage <b>3</b> Stunden ein und sende ihn neu. Oder lösche ihn mit der Mülltonne.', low: 'Stunden auf 3 ändern und senden, oder „Löschen“ bestätigen.', hl: [yes(/^Löschen/), () => { const x = $('#bc'); return x && x.offsetHeight ? ($('#std').value.trim() === '3' ? first('#bs') : first('#std')) : null; }, item(/abgelehnt/, '[aria-label=Bearbeiten]'), nav('list')], ok: () => { const r = get('stunden', 's2'); return !r || r.status === 'offen'; } },
      { t: 'Stempeluhr starten', say: 'Du musst Stunden nicht selbst rechnen. Tippe unter <b>Eintragen</b> auf <b>Einstempeln</b>, wenn du anfängst. Die Uhr läuft auch bei geschlossener App weiter.', hl: ['#ckIn', nav('new')], ok: clock },
      { t: 'Ausstempeln', say: 'Tippe auf <b>Ausstempeln</b>. Sonst übernimmt die App jetzt die Zeit (auf Viertelstunden aufgerundet) ins Formular, und du musst nur noch die Tätigkeit eintragen und senden. In der Übung war es zu kurz.', hl: ['#ckOut', nav('new')], ok: () => !clock() },
      { t: 'Geschafft! 🎉', say: 'So sammelst du deine Pflichtstunden. Für Schichten bei Festen gibt es eine eigene Übung „Einsätze“. ' + bye, ok: () => true }
    ] },
    eins: { steps: [
      { t: 'Willkommen', say: hello + ' Bei <b>Einsätzen</b> meldest du dich für Schichten, zum Beispiel an der Theke.', ok: () => true },
      { t: 'Einsatz öffnen', say: 'Tippe unten auf <b>Einsätze</b> und dann auf das <b>Sommerfest</b>.', hl: [open(/Sommerfest/), nav('eins')], ok: () => vis('#esh-a') && /Sommerfest/.test($('#vEins').textContent) },
      { t: 'Schicht wählen und senden', say: 'Wähle bei einer Schicht <b>⭐ Wunsch</b>, bei anderen gern <b>✓ Geht auch</b>. Danach unten auf <b>Anmeldung senden</b> tippen.', hl: [open(/Sommerfest/), nav('eins'), () => vis('#vEins .seg .kw, #vEins .seg .ka') ? btn(/^Anmeldung senden/)() : btn(/Wunsch/)()], ok: () => !!meld('e1') && Object.keys(meld('e1').s || {}).length > 0 },
      { t: 'Absagen', say: 'Bei der <b>Altpapiersammlung</b> kannst du nicht. Gehe zurück zu allen Einsätzen, öffne sie und tippe auf <b>Ich kann diesmal gar nicht</b>. So müssen die Planer nicht nachfragen.', hl: [open(/Altpapier/), nav('eins'), btn(/gar nicht/)], ok: () => !!meld('e2') },
      { t: 'Der Schichtplan steht', say: 'Nach dem Anmeldeschluss verteilen die Planer die Schichten. Tippe hier in der Karte auf <b>Plan veröffentlichen</b>.', act: () => ({ label: '📋 Plan veröffentlichen (Simulation)', fn: () => { const s = Object.keys(meld('e1').s)[0], plan = { a: ['u_max'], b: ['u_tom'], c: [] }; plan[s] = plan[s].concat(ME); put('einsaetze', 'e1', { planPub: true, closed: true, plan, planAt: Date.now() }, true); } }), ok: () => !!get('einsaetze', 'e1').planPub },
      { t: 'Doch keine Zeit?', say: 'Öffne wieder das <b>Sommerfest</b>. Oben steht deine Schicht. Tippe bei ihr auf <b>Schicht abgeben</b> und bestätige. Du bleibst eingeteilt, bis die Planer Ersatz eintragen.', low: 'Bestätige mit „Abgeben“.', hl: [yes(/^Abgeben/), open(/Sommerfest/), nav('eins'), btn(/Schicht abgeben/)], ok: () => { const a = ((get('einsatzBoard', 'e1') || {}).ab || {})[ME]; return !!a && Object.keys(a).length > 0; } },
      { t: 'Einspringen', say: 'Beim <b>Weihnachtsmarkt</b> ist noch ein Platz frei, obwohl der Plan schon steht. Öffne ihn, klappe <b>Stand</b> auf und tippe auf <b>Ich kann einspringen</b>.', hl: [open(/Weihnachtsmarkt/), nav('eins'), btn(/einspringen/), '#vEins .ecatd:not([open]) > summary'], ok: () => Object.keys((meld('e3') || {}).nach || {}).length > 0 },
      { t: 'Geschafft! 🎉', say: 'Nach dem Einsatz werden dir die Stunden gutgeschrieben, du musst sie nicht selbst eintragen. ' + bye, ok: () => true }
    ] }
  };
}

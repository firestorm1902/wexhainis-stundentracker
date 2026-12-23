/* Übungsmodus: Beispieldaten im Speicher dieses Tabs (sessionStorage). Aufbau: { 'sammlung' oder 'chats/id/msgs': { dokId: daten } }.
   Die Anfangsdaten und Schritte liefert die App selbst: <App>/demo/guide.js mit seed(track) und tracks(api). */
const KEY = 'demo_' + window.__DEMOK + ':__fs';
export const ME = 'DEMO_ME';
let st = {};
const subs = new Set();
export const deep = o => o === undefined ? undefined : JSON.parse(JSON.stringify(o));
const save = () => { try { if (sessionStorage.getItem('wexdemo_' + window.__DEMOK) !== null) sessionStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* Speicher voll (Fotos): bleibt bis zum Neuladen im Arbeitsspeicher */ } };
export const guide = import(new URL('./demo/guide.js', location.href).href);
export const ready = guide.then(g => { try { st = JSON.parse(sessionStorage.getItem(KEY) || 'null'); } catch (e) { st = null; } if (!st) { st = deep(g.seed(window.__DEMO)); save(); } });
export const all = c => st[c] || {};
export const get = (c, id) => (st[c] || {})[id];
export const vals = c => Object.entries(st[c] || {}).map(([id, d]) => Object.assign({ _id: id }, d));
export const sub = f => { subs.add(f); return () => subs.delete(f); };
export const changed = () => { save(); subs.forEach(f => setTimeout(f, 0)); };
// Für simulierte Handlungen anderer Mitglieder
export function put(c, id, d, merge) { st[c] = st[c] || {}; st[c][id] = merge ? Object.assign({}, st[c][id], d) : d; changed(); }
export function del(c, id) { if (st[c]) delete st[c][id]; changed(); }

/* Schreibvorgänge wie Firestore: set (auch merge), update mit Punkt-Pfaden, Sonderwerte */
const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
function val(v, old) {
  if (v && typeof v.toMillis === 'function') return v.toMillis();
  if (isObj(v) && v.__op) switch (v.__op) {
    case 'ts': return Date.now();
    case 'inc': return (+old || 0) + v.n;
    case 'au': { const a = Array.isArray(old) ? old.slice() : []; v.v.forEach(x => { if (!a.some(y => JSON.stringify(y) === JSON.stringify(x))) a.push(x); }); return a; }
    case 'ar': return (Array.isArray(old) ? old : []).filter(y => !v.v.some(x => JSON.stringify(x) === JSON.stringify(y)));
    default: return undefined;
  }
  if (Array.isArray(v)) return v.map(x => val(x));
  if (isObj(v)) { const o = {}; for (const k in v) { const x = val(v[k]); if (x !== undefined) o[k] = x; } return o; }
  return v;
}
function into(o, src) { for (const k in src) { const v = src[k]; if (isObj(v) && v.__op === 'del') delete o[k]; else if (isObj(v) && !v.__op && typeof v.toMillis !== 'function') { if (!isObj(o[k])) o[k] = {}; into(o[k], v); } else o[k] = val(v, o[k]); } }
const err = (code, m) => Object.assign(new Error(m || code), { code });
export function apply(ops) {
  for (const o of ops) if (o.t === 'upd' && !get(o.c, o.id)) throw err('not-found');
  for (const o of ops) {
    const c = st[o.c] = st[o.c] || {};
    if (o.t === 'del') delete c[o.id];
    else if (o.t === 'set') { const b = o.merge && c[o.id] ? c[o.id] : {}; if (o.merge) into(b, o.d); else Object.assign(b, val(o.d)); c[o.id] = b; }
    else for (const k in o.d) { const p = k.split('.'); let x = c[o.id]; while (p.length > 1) { const n = p.shift(); x = isObj(x[n]) ? x[n] : (x[n] = {}); } const v = o.d[k]; if (isObj(v) && v.__op === 'del') delete x[p[0]]; else x[p[0]] = val(v, x[p[0]]); }
  }
  changed();
}
const num = v => v && typeof v.toMillis === 'function' ? v.toMillis() : v;
export function run(q) {
  let L = Object.entries(st[q.c] || {}).map(([id, d]) => ({ id, d }));
  const at = (x, f) => f === '__id__' ? x.id : f.split('.').reduce((o, k) => o == null ? undefined : o[k], x.d);
  for (const [f, op, v0] of q.w) { const v = Array.isArray(v0) ? v0.map(num) : num(v0);
    L = L.filter(x => { const a = at(x, f); if (a === undefined) return false;
      switch (op) { case '==': return a === v; case '!=': return a !== v; case 'in': return v.includes(a); case 'not-in': return !v.includes(a); case '>': return a > v; case '>=': return a >= v; case '<': return a < v; case '<=': return a <= v;
        case 'array-contains': return Array.isArray(a) && a.includes(v); case 'array-contains-any': return Array.isArray(a) && a.some(y => v.includes(y)); default: throw err('invalid-argument', op); } }); }
  if (q.o.length) L = L.filter(x => at(x, q.o[0][0]) !== undefined).sort((a, b) => { for (const [f, dir] of q.o) { const p = at(a, f), r = at(b, f); if (p !== r) return (p > r ? 1 : -1) * (dir === 'desc' ? -1 : 1); } return 0; });
  if (q.after) { const i = L.findIndex(x => x.id === q.after); L = L.slice(i + 1); }
  if (q.lim) L = L.slice(0, q.lim);
  return L;
}

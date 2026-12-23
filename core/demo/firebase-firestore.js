/* Übungsmodus: die von den Apps benutzten Firestore-Funktionen auf den Beispieldaten (store.js) */
import { ready, get, run, apply, sub, deep } from './store.js';
const DB = {}, rid = () => 'n' + Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
export const initializeFirestore = () => DB, getFirestore = () => DB, persistentLocalCache = o => o, persistentMultipleTabManager = () => ({}), waitForPendingWrites = async () => {};
export const collection = (a, ...p) => ({ type: 'q', c: (a && a.type === 'doc' ? [a.c, a.id] : []).concat(p).join('/'), w: [], o: [], lim: 0, after: null });
export function doc(a, ...p) {
  if (a && a.type === 'q') { const id = p[0] || rid(); return { type: 'doc', c: a.c, id, path: a.c + '/' + id }; }
  const s = p.join('/').split('/'), id = s.pop(); return { type: 'doc', c: s.join('/'), id, path: s.join('/') + '/' + id };
}
export const query = (c, ...x) => { const q = Object.assign({}, c, { w: c.w.slice(), o: c.o.slice() }); x.forEach(y => { if (y.w) q.w.push(y.w); if (y.o) q.o.push(y.o); if (y.lim) q.lim = y.lim; if (y.after) q.after = y.after; }); return q; };
export const where = (f, op, v) => ({ w: [f, op, v] }), orderBy = (f, d) => ({ o: [f, d || 'asc'] }), limit = n => ({ lim: n }), startAfter = d => ({ after: d.id }), documentId = () => '__id__';
export const serverTimestamp = () => ({ __op: 'ts' }), increment = n => ({ __op: 'inc', n }), deleteField = () => ({ __op: 'del' }), arrayUnion = (...v) => ({ __op: 'au', v }), arrayRemove = (...v) => ({ __op: 'ar', v });
export class Timestamp {
  constructor(ms) { this.m = ms; }
  toMillis() { return this.m; } toDate() { return new Date(this.m); } get seconds() { return Math.floor(this.m / 1000); }
  static now() { return new Timestamp(Date.now()); } static fromMillis(m) { return new Timestamp(m); } static fromDate(d) { return new Timestamp(+d); }
}
const META = { hasPendingWrites: false, fromCache: false };
const dSnap = (c, id, d) => ({ id, ref: { type: 'doc', c, id, path: c + '/' + id }, exists: () => d !== undefined, data: () => deep(d), get: f => deep((d || {})[f]), metadata: META });
const qSnap = q => { const docs = run(q).map(x => dSnap(q.c, x.id, x.d)); return { docs, size: docs.length, empty: !docs.length, forEach: f => docs.forEach(f), metadata: META }; };
// Nur-Super-Admin-Prüfung: in der Übung ist niemand Super-Admin
const deny = r => { if (/^(supercheck|admincheck|boardcheck)$/.test(r.c)) throw Object.assign(new Error('permission-denied'), { code: 'permission-denied' }); };
export async function getDoc(r) { await ready; deny(r); return dSnap(r.c, r.id, get(r.c, r.id)); }
export const getDocFromServer = getDoc;
export async function getDocs(q) { await ready; return qSnap(q); }
export async function getCountFromServer(q) { await ready; const n = run(q).length; return { data: () => ({ count: n }) }; }
export function onSnapshot(r, a, b) {
  const cb = typeof a === 'function' ? a : b; let live = true, last = null, off = null;
  const f = () => { if (!live) return; const s = r.type === 'doc' ? dSnap(r.c, r.id, get(r.c, r.id)) : qSnap(r), k = r.type === 'doc' ? JSON.stringify(s.data()) + '' : JSON.stringify(s.docs.map(d => [d.id, d.data()])); if (k === last) return; last = k; cb(s); };
  ready.then(() => { if (!live) return; off = sub(f); f(); });
  return () => { live = false; if (off) off(); };
}
const write = async ops => { await ready; apply(ops); };
const S = (r, d, o) => ({ t: 'set', c: r.c, id: r.id, d, merge: !!(o && o.merge) }), U = (r, d) => ({ t: 'upd', c: r.c, id: r.id, d }), D = r => ({ t: 'del', c: r.c, id: r.id });
export const setDoc = (r, d, o) => write([S(r, d, o)]), updateDoc = (r, d) => write([U(r, d)]), deleteDoc = r => write([D(r)]);
export const addDoc = async (c, d) => { const r = doc(c); await write([S(r, d)]); return r; };
const batch = ops => { const b = { set: (r, d, o) => { ops.push(S(r, d, o)); return b; }, update: (r, d) => { ops.push(U(r, d)); return b; }, delete: r => { ops.push(D(r)); return b; } }; return b; };
export const writeBatch = () => { const ops = []; return Object.assign(batch(ops), { commit: () => write(ops) }); };
export async function runTransaction(db, fn) { const ops = [], res = await fn(Object.assign(batch(ops), { get: getDoc })); await write(ops); return res; }

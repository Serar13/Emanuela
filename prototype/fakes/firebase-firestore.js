// Firestore în memorie (preluat din prototipul SmartStudent): citiri, interogări,
// ascultări live, scrieri, loturi, numărători.
import { demoWorld, Timestamp } from './world.js';

export { Timestamp };

const SERVER_TS = { __serverTimestamp: true };
export const serverTimestamp = () => SERVER_TS;
export const documentId = () => '__name__';
export const initializeFirestore = () => ({});
export const getFirestore = () => ({});
export const persistentLocalCache = () => ({});
export const persistentMultipleTabManager = () => ({});

const store = () => demoWorld.docs; // Map<path, data>
const subs = new Set();

let idCounter = 0;
const autoId = () => `demo${Date.now().toString(36)}${(idCounter++).toString(36)}`;

const clone = (v) => {
  if (v instanceof Timestamp) return new Timestamp(v.seconds, v.nanoseconds);
  if (Array.isArray(v)) return v.map(clone);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, clone(x)]));
  return v;
};
const resolve = (v) => {
  if (v === SERVER_TS || (v && v.__serverTimestamp === true)) return Timestamp.now();
  if (Array.isArray(v)) return v.map(resolve);
  if (v && typeof v === 'object' && !(v instanceof Timestamp)) {
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, resolve(x)]));
  }
  return v;
};

const segs = (args) => args.flatMap((a) => (typeof a === 'string' ? a.split('/').filter(Boolean) : a && a.path ? a.path.split('/') : []));

export function collection(parent, ...rest) {
  const path = segs([parent && parent.path ? parent : '', ...rest]).join('/');
  return { type: 'collection', path, id: path.split('/').pop() };
}
export function doc(parent, ...rest) {
  let parts = segs([parent && parent.path ? parent : '', ...rest]);
  if (parent && parent.type === 'collection' && rest.length === 0) parts = [...parts, autoId()];
  const path = parts.join('/');
  return { type: 'doc', path, id: parts[parts.length - 1], parent: { path: parts.slice(0, -1).join('/') } };
}

export const where = (field, op, value) => ({ kind: 'where', field, op, value });
export const orderBy = (field, dir = 'asc') => ({ kind: 'orderBy', field, dir });
export const limit = (n) => ({ kind: 'limit', n });
export const startAfter = (snap) => ({ kind: 'startAfter', snap });
export const query = (col, ...cs) => ({ type: 'query', path: col.path, constraints: cs });

const getField = (data, id, field) => {
  if (field === '__name__') return id;
  return field.split('.').reduce((o, k) => (o == null ? undefined : o[k]), data);
};
const norm = (v) => (v instanceof Timestamp ? v.toMillis() : v instanceof Date ? v.getTime() : v);
const cmp = (a, b) => {
  a = norm(a); b = norm(b);
  if (a == null && b == null) return 0;
  if (a == null) return -1;
  if (b == null) return 1;
  return a < b ? -1 : a > b ? 1 : 0;
};
const matches = (data, id, c) => {
  const v = norm(getField(data, id, c.field));
  const t = Array.isArray(c.value) ? c.value.map(norm) : norm(c.value);
  switch (c.op) {
    case '==': return v === t;
    case '!=': return v !== t;
    case '<': return v != null && v < t;
    case '<=': return v != null && v <= t;
    case '>': return v != null && v > t;
    case '>=': return v != null && v >= t;
    case 'in': return t.includes(v);
    case 'not-in': return !t.includes(v);
    case 'array-contains': return Array.isArray(v) && v.map(norm).includes(t);
    case 'array-contains-any': return Array.isArray(v) && v.some((x) => t.includes(norm(x)));
    default: return true;
  }
};

const snapOf = (path, data) => ({
  id: path.split('/').pop(),
  ref: doc({ path: '' }, path),
  exists: () => data !== undefined,
  data: () => (data === undefined ? undefined : clone(data)),
  get: (f) => (data === undefined ? undefined : getField(data, path.split('/').pop(), f)),
});

function run(q) {
  const base = q.path;
  const depth = base.split('/').length;
  let rows = [...store().entries()]
    .filter(([p]) => p.startsWith(base + '/') && p.split('/').length === depth + 1)
    .map(([p, d]) => ({ p, d, id: p.split('/').pop() }));
  const cs = q.constraints || [];
  for (const c of cs) if (c.kind === 'where') rows = rows.filter((r) => matches(r.d, r.id, c));
  const orders = cs.filter((c) => c.kind === 'orderBy');
  if (orders.length) {
    rows.sort((a, b) => {
      for (const o of orders) {
        const r = cmp(getField(a.d, a.id, o.field), getField(b.d, b.id, o.field));
        if (r) return o.dir === 'desc' ? -r : r;
      }
      return 0;
    });
    // Firestore lasă afară documentele fără câmpul după care se ordonează.
    rows = rows.filter((r) => orders.every((o) => getField(r.d, r.id, o.field) !== undefined));
  }
  const after = cs.find((c) => c.kind === 'startAfter');
  if (after) {
    const i = rows.findIndex((r) => r.p === after.snap.ref.path);
    if (i >= 0) rows = rows.slice(i + 1);
  }
  const lim = cs.find((c) => c.kind === 'limit');
  if (lim) rows = rows.slice(0, lim.n);
  const docs = rows.map((r) => snapOf(r.p, r.d));
  return { docs, size: docs.length, empty: docs.length === 0, forEach: (f) => docs.forEach(f) };
}

export async function getDocs(q) { return run(q); }
export async function getDoc(ref) { return snapOf(ref.path, store().get(ref.path)); }
export async function getCountFromServer(q) {
  const n = run(q).size;
  return { data: () => ({ count: n }) };
}

export function onSnapshot(target, onNext, onError) {
  const emit = () => {
    try {
      onNext(target.type === 'doc' ? snapOf(target.path, store().get(target.path)) : run(target));
    } catch (e) { if (onError) onError(e); }
  };
  const sub = { target, emit };
  subs.add(sub);
  Promise.resolve().then(emit);
  return () => subs.delete(sub);
}

// Lumea a fost schimbată de alt ecran (vezi #viu=1 în world.js): toți ascultătorii primesc datele noi.
demoWorld.onExternal = () => subs.forEach((s) => s.emit());

const notify = (path) => {
  if (demoWorld.persist) demoWorld.persist();
  const parent = path.split('/').slice(0, -1).join('/');
  subs.forEach((s) => {
    const t = s.target;
    if ((t.type === 'doc' && t.path === path) || (t.type !== 'doc' && t.path === parent)) s.emit();
  });
};

const applyUpdate = (cur, patch) => {
  const out = clone(cur);
  for (const [k, v] of Object.entries(patch)) {
    const parts = k.split('.');
    const prev = parts.reduce((o, p) => (o == null ? undefined : o[p]), out);
    let val = resolve(v);
    if (v && v.__increment !== undefined) val = (Number(prev) || 0) + v.__increment;
    if (v && v.__arrayUnion) val = [...new Set([...(prev || []), ...v.__arrayUnion])];
    if (v && v.__arrayRemove) val = (prev || []).filter((x) => !v.__arrayRemove.includes(x));
    let o = out;
    for (let i = 0; i < parts.length - 1; i++) {
      o[parts[i]] = o[parts[i]] && typeof o[parts[i]] === 'object' ? o[parts[i]] : {};
      o = o[parts[i]];
    }
    o[parts[parts.length - 1]] = val;
  }
  return out;
};

export async function setDoc(ref, data, opts) {
  const cur = store().get(ref.path);
  store().set(ref.path, opts && opts.merge && cur ? applyUpdate(cur, data) : resolve(clone(data)));
  notify(ref.path);
}
export async function addDoc(col, data) {
  const ref = doc(col);
  store().set(ref.path, resolve(clone(data)));
  notify(ref.path);
  return ref;
}
export async function updateDoc(ref, patch) {
  const cur = store().get(ref.path);
  if (!cur) throw Object.assign(new Error('Documentul nu există'), { code: 'not-found' });
  store().set(ref.path, applyUpdate(cur, patch));
  notify(ref.path);
}
export async function deleteDoc(ref) {
  store().delete(ref.path);
  notify(ref.path);
}
export function writeBatch() {
  const ops = [];
  const b = {
    set: (ref, data, opts) => { ops.push(() => setDoc(ref, data, opts)); return b; },
    update: (ref, patch) => { ops.push(() => updateDoc(ref, patch)); return b; },
    delete: (ref) => { ops.push(() => deleteDoc(ref)); return b; },
    commit: async () => { for (const op of ops) await op(); },
  };
  return b;
}

// Ce mai folosesc aplicațiile Emanuela.
export const increment = (n) => ({ __increment: n });
export const arrayUnion = (...v) => ({ __arrayUnion: v });
export const arrayRemove = (...v) => ({ __arrayRemove: v });
export async function runTransaction(_db, fn) {
  return fn({
    get: getDoc,
    set: (r, d, o) => setDoc(r, d, o),
    update: (r, p) => updateDoc(r, p),
    delete: (r) => deleteDoc(r),
  });
}
export const enableIndexedDbPersistence = async () => {};

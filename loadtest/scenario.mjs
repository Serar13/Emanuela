// Scenariu de încărcare: N clienți (implicit 10.000) din orașe diferite folosesc
// aplicația pe emulatoarele Firebase locale (Auth + Firestore cu regulile reale din
// site/firestore.rules + Cloud Functions din functions/). Nu atinge producția.
//
//   node loadtest/scenario.mjs                 # 10.000 de clienți
//   USERS=500 node loadtest/scenario.mjs       # rulare scurtă
//
// Fazele: seed (owner) → conturi de personal → clienți (cont, profil, catalog,
// comenzi, cereri Candy Bar, probe de securitate) → personalul procesează comenzile
// → așteaptă Cloud Functions (ștampile, puncte) → verifică invarianții → raport JSON.

import { writeFileSync, readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';

const PROJECT = 'demo-emanuela';
const FS = `http://127.0.0.1:${process.env.FS_PORT || 8388}`;
const AUTH = `http://127.0.0.1:${process.env.AUTH_PORT || 9399}`;
const DOCS = `${FS}/v1/projects/${PROJECT}/databases/(default)/documents`;
const NAME = (path) => `projects/${PROJECT}/databases/(default)/documents/${path}`;
const USERS = Number(process.env.USERS || 10000);
const CONC = Number(process.env.CONCURRENCY || 150);
const DRAIN_MINUTES = Number(process.env.DRAIN_MINUTES || 25);
const ROOT = new URL('..', import.meta.url).pathname;

// ---------- utilitare ----------
let seed = 20261221;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
const weighted = (pairs) => { let r = rnd() * pairs.reduce((s, [, w]) => s + w, 0); for (const [v, w] of pairs) { if ((r -= w) <= 0) return v; } return pairs[0][0]; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const stats = { ops: {}, errors: {}, denials: {}, probes: [] };
function record(op, ms, ok, detail) {
  const s = (stats.ops[op] ||= { n: 0, ok: 0, fail: 0, ms: [] });
  s.n++; ok ? s.ok++ : s.fail++; s.ms.push(ms);
  if (!ok) { const k = `${op}: ${detail}`.slice(0, 160); stats.errors[k] = (stats.errors[k] || 0) + 1; }
}

function enc(v) {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (typeof v === 'string') return { stringValue: v };
  if (v instanceof Date) return { timestampValue: v.toISOString() };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(enc) } };
  return { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, enc(x)])) } };
}
function dec(v) {
  if (!v) return undefined;
  if ('nullValue' in v) return null;
  if ('booleanValue' in v) return v.booleanValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return v.doubleValue;
  if ('stringValue' in v) return v.stringValue;
  if ('timestampValue' in v) return v.timestampValue;
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(dec);
  if ('mapValue' in v) return decFields(v.mapValue.fields || {});
  return undefined;
}
const decFields = (f) => Object.fromEntries(Object.entries(f || {}).map(([k, x]) => [k, dec(x)]));

async function http(method, url, token, body) {
  const t0 = performance.now();
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await fetch(url, {
        method,
        headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
        body: body ? JSON.stringify(body) : undefined,
      });
      const text = await res.text();
      let json; try { json = text ? JSON.parse(text) : {}; } catch { json = { raw: text }; }
      return { status: res.status, json, ms: performance.now() - t0 };
    } catch (e) {
      // ECONNRESET/socket la încărcare mare: reîncercăm de 3 ori, apoi raportăm.
      if (attempt >= 3) return { status: 0, json: { error: { message: String(e.cause?.code || e.message) } }, ms: performance.now() - t0 };
      await sleep(200 * (attempt + 1));
    }
  }
}
const errMsg = (r) => r.json?.error?.status || r.json?.error?.message || `HTTP ${r.status}`;

// Scriere tip SDK: update + transformări (serverTimestamp, increment) într-un commit.
async function commit(token, writes) {
  return http('POST', `${DOCS}:commit`, token, { writes });
}
function setWrite(path, data, { create = false, mask = null, ts = [], inc = {} } = {}) {
  const w = { update: { name: NAME(path), fields: Object.fromEntries(Object.entries(data).map(([k, v]) => [k, enc(v)])) } };
  if (create) w.currentDocument = { exists: false };
  if (mask) { w.updateMask = { fieldPaths: mask }; w.currentDocument = { exists: true }; }
  const transforms = [
    ...ts.map((f) => ({ fieldPath: f, setToServerValue: 'REQUEST_TIME' })),
    ...Object.entries(inc).map(([f, n]) => ({ fieldPath: f, increment: enc(n) })),
  ];
  if (transforms.length) w.updateTransforms = transforms;
  return w;
}
async function op(name, fn) {
  const r = await fn();
  const ok = r.status >= 200 && r.status < 300 && !(Array.isArray(r.json) && r.json[0]?.error);
  record(name, r.ms, ok, errMsg(r));
  return { ok, ...r };
}
async function query(token, collectionId, where, limit) {
  const sq = { from: [{ collectionId }] };
  if (where) sq.where = { fieldFilter: { field: { fieldPath: where[0] }, op: 'EQUAL', value: enc(where[1]) } };
  if (limit) sq.limit = limit;
  return http('POST', `${DOCS}:runQuery`, token, { structuredQuery: sq });
}
async function count(collectionId, where) {
  const sq = { from: [{ collectionId }] };
  if (where) sq.where = { fieldFilter: { field: { fieldPath: where[0] }, op: 'EQUAL', value: enc(where[1]) } };
  const r = await http('POST', `${DOCS}:runAggregationQuery`, 'owner', { structuredAggregationQuery: { structuredQuery: sq, aggregations: [{ alias: 'n', count: {} }] } });
  return Number(r.json?.[0]?.result?.aggregateFields?.n?.integerValue || 0);
}
async function listAll(collectionId) {
  const out = []; let pageToken = '';
  do {
    const r = await http('GET', `${DOCS}/${collectionId}?pageSize=1000${pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ''}`, 'owner');
    for (const d of r.json.documents || []) out.push({ id: d.name.split('/').pop(), ...decFields(d.fields) });
    pageToken = r.json.nextPageToken || '';
  } while (pageToken);
  return out;
}
async function pool(items, n, worker) {
  let i = 0; let done = 0; const total = items.length; const t0 = Date.now();
  const tick = setInterval(() => process.stdout.write(`\r   ${done}/${total} (${Math.round(done / ((Date.now() - t0) / 1000 || 1))}/s)   `), 2000);
  await Promise.all(Array.from({ length: Math.min(n, total) }, async () => {
    while (i < total) { const idx = i++; await worker(items[idx], idx); done++; }
  }));
  clearInterval(tick); process.stdout.write(`\r   ${done}/${total} în ${((Date.now() - t0) / 1000).toFixed(1)}s            \n`);
}
async function signUp(email) {
  const r = await http('POST', `${AUTH}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo`, null, { email, password: 'Parola-Test-123', returnSecureToken: true });
  record('auth.signUp', r.ms, r.status === 200, errMsg(r));
  return r.status === 200 ? { uid: r.json.localId, token: r.json.idToken } : null;
}

// ---------- date ----------
const seedData = JSON.parse(readFileSync(`${ROOT}seed/seedData.json`, 'utf8'));
const campaignData = JSON.parse(readFileSync(`${ROOT}seed/campaignData.json`, 'utf8'));
const LOCATIONS = [...seedData.locations, ...campaignData.locations];
const CITY_MIX = [ // de unde vin clienții și unde ridică / unde li se livrează
  ['targu-mures-unirii', 26], ['targu-mures-tudor', 20], ['emanuela-experience', 18],
  ['campia-turzii', 10], ['cluj-marasti', 18], ['delivery-only', 8],
];
const DELIVERY_TOWNS = {
  'targu-mures-unirii': ['Târgu Mureș'], 'targu-mures-tudor': ['Târgu Mureș', 'Sângeorgiu de Mureș'],
  'emanuela-experience': ['Târgu Mureș', 'Sâncraiu de Mureș'], 'campia-turzii': ['Câmpia Turzii', 'Turda', 'Luduș'],
  'cluj-marasti': ['Cluj-Napoca', 'Florești', 'Apahida'], 'delivery-only': ['Reghin', 'Sighișoara', 'Luduș', 'Iernut'],
};
const NEAREST = { 'delivery-only': ['targu-mures-unirii', 'targu-mures-tudor'] };
const STREETS = ['Str. Mărăști', 'Bd. 1 Decembrie 1918', 'Str. Gheorghe Doja', 'Str. Libertății', 'Calea Turzii', 'Str. Republicii', 'Str. Avram Iancu'];
const FIRST = ['Ana', 'Maria', 'Ioana', 'Elena', 'Andrei', 'Mihai', 'Alexandru', 'Bianca', 'Raluca', 'Cristina', 'Tudor', 'Paul', 'Szabó', 'Kovács', 'Réka', 'Levente'];
const LAST = ['Pop', 'Moldovan', 'Rus', 'Suciu', 'Pop', 'Nagy', 'Farkas', 'Marin', 'Ionescu', 'Bálint', 'Crișan', 'Muntean'];

const baseProducts = seedData.products.map((p) => ({ ...p, active: true }));
const xmasProducts = campaignData.craciun.products.map((p) => ({ ...p, active: true }));
const allProducts = [...baseProducts, ...xmasProducts];
const xmasCampaign = { ...campaignData.craciun.campaign, active: true };

const PROMOS = {
  PARTENER20: { id: 'partener20', code: 'PARTENER20', title: 'Corporate -20%', promotionKind: 'coupon', discountType: 'percent', discountValue: 20, active: true, usedCount: 0, maxUses: 0 },
  ULTIMA_ORA: { id: 'ultima-ora-savarine', title: 'Ultima oră: savarine -40%', promotionKind: 'last_hour', discountType: 'percent', discountValue: 40, productId: 'savarina', active: true, usedCount: 0, maxUses: 0, remainingQuantity: 150 },
  LIMITAT: { id: 'primii-300', code: 'PRIMII300', title: 'Primii 300 clienți -15%', promotionKind: 'coupon', discountType: 'percent', discountValue: 15, active: true, usedCount: 0, maxUses: 300 },
};
const PASSPORT_IDS = ['macarons', 'savarina', 'tort-red-velvet'];

// ---------- faza 0: reset + seed ----------
async function resetAndSeed() {
  await http('DELETE', `${FS}/emulator/v1/projects/${PROJECT}/databases/(default)/documents`);
  await http('DELETE', `${AUTH}/emulator/v1/projects/${PROJECT}/accounts`);
  const writes = [];
  for (const c of [...seedData.categories, ...campaignData.craciun.category ? [].concat(campaignData.craciun.category) : []]) writes.push(setWrite(`categories/${c.id}`, c));
  for (const p of allProducts) writes.push(setWrite(`products/${p.id}`, p));
  for (const l of LOCATIONS) writes.push(setWrite(`locations/${l.id}`, { ...l, active: true }));
  for (const s of seedData.siteContent) writes.push(setWrite(`siteContent/${s.id}`, s));
  writes.push(setWrite('siteContent/seasonalCampaign', xmasCampaign));
  writes.push(setWrite('siteContent/sweetPassport', { title: 'Pașaportul Dulce', stampsForFree: 9, productIds: PASSPORT_IDS, rewardTitle: 'Un tort mic cadou' }));
  for (const p of Object.values(PROMOS)) writes.push(setWrite(`promotions/${p.id}`, p));
  for (let i = 0; i < writes.length; i += 400) {
    const r = await commit('owner', writes.slice(i, i + 400));
    if (r.status !== 200) throw new Error(`seed: ${errMsg(r)} ${JSON.stringify(r.json).slice(0, 300)}`);
  }
  console.log(`   seed: ${allProducts.length} produse, ${LOCATIONS.length} locații, ${Object.keys(PROMOS).length} promoții, campanie Crăciun, Pașaport Dulce`);
}

// ---------- faza 1: personal ----------
const staff = { byLocation: {}, couriers: [], admin: null };
async function createStaff() {
  const mk = async (email, role, locationId) => {
    const a = await signUp(email);
    await commit('owner', [setWrite(`users/${a.uid}`, { name: email.split('@')[0], email, role, locationId: locationId || '', balance: 0, vipPoints: 0, stamps: 0 }, { ts: ['createdAt'] })]);
    return { ...a, role, locationId };
  };
  for (const l of LOCATIONS) {
    staff.byLocation[l.id] = {
      counter: await mk(`casa.${l.id}@emanuela.test`, 'staff', l.id),
      kitchen: await mk(`bucatarie.${l.id}@emanuela.test`, 'kitchen', l.id),
    };
  }
  for (let i = 1; i <= 6; i++) staff.couriers.push(await mk(`curier${i}@emanuela.test`, 'delivery'));
  staff.admin = await mk('admin@emanuela.test', 'admin');
  console.log(`   personal: ${LOCATIONS.length} case + ${LOCATIONS.length} bucătării, ${staff.couriers.length} curieri, 1 admin`);
}

// ---------- faza 2: clienți ----------
const customers = []; // { uid, token, home, orders: [{id,total,fulfillment,locationId}] }
const orderIndex = []; // toate comenzile create cu succes

function buildOrder(c, kind) {
  const fulfillment = c.home === 'delivery-only' || rnd() < 0.3 ? 'delivery' : 'pickup';
  const locationId = c.home === 'delivery-only' ? pick(NEAREST['delivery-only']) : c.home;
  const loc = LOCATIONS.find((l) => l.id === locationId);
  const campaign = kind === 'campaign';
  const pool = campaign ? xmasProducts : baseProducts;
  const items = Array.from({ length: 1 + Math.floor(rnd() * 3) }, () => {
    const p = pick(pool); return { productId: p.id, name: p.name, price: Number(p.price) || 0, quantity: 1 + Math.floor(rnd() * 2) };
  });
  const subtotal = Math.round(items.reduce((s, i) => s + i.price * i.quantity, 0) * 100) / 100;
  let promo = null;
  if (kind === 'corporate') promo = PROMOS.PARTENER20;
  if (kind === 'limited') promo = PROMOS.LIMITAT;
  if (kind === 'last_hour') {
    promo = PROMOS.ULTIMA_ORA;
    items.splice(0, items.length, { productId: 'savarina', name: 'Savarină', price: 9, quantity: 2 });
  }
  const sub2 = kind === 'last_hour' ? 18 : subtotal;
  const discount = promo ? Math.round(sub2 * promo.discountValue) / 100 : 0;
  const town = pick(DELIVERY_TOWNS[c.home]);
  const gift = rnd() < 0.05;
  return {
    userId: c.uid, customerName: c.name, customerPhone: c.phone, source: rnd() < 0.8 ? 'mobile' : 'site',
    locationId, locationName: loc?.name || '', fulfillmentType: fulfillment,
    deliveryAddress: fulfillment === 'delivery' ? { city: town, street: `${pick(STREETS)} ${1 + Math.floor(rnd() * 90)}`, notes: '' } : null,
    paymentMethod: 'cash_pos', paymentStatus: 'pending_on_delivery', items,
    scheduledPickupDate: campaign ? pick(xmasCampaign.pickupDates) : null,
    campaignId: campaign ? xmasCampaign.id : null,
    isGiftSurprise: gift, giftDetails: gift ? { recipientName: pick(FIRST), message: 'La mulți ani!' } : null,
    subtotal: sub2, discountAmount: discount,
    promotionId: promo?.id || null, promotionCode: promo?.code || '', promotionTitle: promo?.title || '', promotionKind: promo?.promotionKind || '',
    promotionQuantity: kind === 'last_hour' ? 2 : 0,
    pickupCode: String(Math.floor(rnd() * 1e6)).padStart(6, '0'), verificationToken: randomUUID(),
    total: Math.round((sub2 - discount) * 100) / 100, status: 'pending',
  };
}

async function placeOrder(c, kind, retry = false) {
  const id = randomUUID().replace(/-/g, '').slice(0, 20);
  const data = buildOrder(c, kind);
  // Ca în aplicație/site după reparație: comanda + consumul promoției într-un singur batch.
  const writes = [setWrite(`orders/${id}`, data, { ts: ['createdAt', 'updatedAt'] })];
  if (data.promotionId) {
    const inc = { usedCount: 1 };
    if (data.promotionKind === 'last_hour') inc.remainingQuantity = -data.promotionQuantity;
    writes.push(setWrite(`promotions/${data.promotionId}`, {}, { mask: [], inc }));
  }
  const r = await http('POST', `${DOCS}:commit`, c.token, { writes });
  const ok = r.status === 200;
  if (!ok && data.promotionId && errMsg(r) === 'PERMISSION_DENIED') {
    // Reducerea s-a epuizat: aplicația arată mesajul, clientul retrimite fără reducere.
    record(`order.promoEpuizata.${data.promotionId}`, r.ms, true, '');
    if (!retry) return placeOrder(c, 'normal', true);
    return;
  }
  record(`order.create.${kind}`, r.ms, ok, errMsg(r));
  if (!ok) return;
  const o = { id, userId: c.uid, total: data.total, fulfillment: data.fulfillmentType, locationId: data.locationId, promotionId: data.promotionId, promotionQuantity: data.promotionQuantity, kind, productIds: data.items.map((i) => i.productId) };
  c.orders.push(o); orderIndex.push(o);
}

async function customerJourney(i) {
  const home = weighted(CITY_MIX);
  const a = await signUp(`client${i}@loadtest.test`);
  if (!a) return;
  const c = { ...a, home, name: `${pick(FIRST)} ${pick(LAST)}`, phone: `07${String(10000000 + Math.floor(rnd() * 89999999))}`, orders: [] };
  customers.push(c);
  const prof = await op('user.createProfile', () => commit(c.token, [setWrite(`users/${c.uid}`, {
    name: c.name, email: `client${i}@loadtest.test`, phone: c.phone, role: 'customer', city: pick(DELIVERY_TOWNS[home]),
    balance: 0, vipPoints: 0, stamps: 0, birthdayVoucherActive: false,
  }, { create: true, ts: ['createdAt'] })]));
  if (!prof.ok) return;
  // Pornirea aplicației: catalog, locații, campania de sezon, promoții.
  await op('read.products', () => query(c.token, 'products', null, 100));
  await op('read.seasonalCampaign', () => http('GET', `${DOCS}/siteContent/seasonalCampaign`, c.token));
  if (rnd() < 0.5) await op('read.locations', () => query(c.token, 'locations'));
  if (rnd() < 0.5) await op('read.promotions', () => query(c.token, 'promotions'));

  const behaviour = weighted([['browse', 15], ['one', 62], ['two', 15], ['three', 8]]);
  const n = { browse: 0, one: 1, two: 2, three: 3 }[behaviour];
  for (let k = 0; k < n; k++) {
    const kind = weighted([['normal', 58], ['campaign', 25], ['corporate', 8], ['limited', 5], ['last_hour', 4]]);
    await placeOrder(c, kind);
  }
  if (n) await op('read.myOrders', () => query(c.token, 'orders', ['userId', c.uid]));
  if (rnd() < 0.03) {
    await op('offerRequest.candyBar', () => commit(c.token, [setWrite(`offerRequests/${randomUUID()}`, {
      source: 'mobile_candy_bar', eventType: pick(['Nuntă', 'Botez', 'Aniversare', 'Corporate']), package: pick(['basic', 'premium', 'deluxe']),
      gramsPerPerson: 150, guests: 50 + Math.floor(rnd() * 250), customerName: c.name, phone: c.phone, status: 'new',
    }, { ts: ['createdAt'] })]));
  }
  if (rnd() < 0.2) await op('user.updateOwnProfile', () => commit(c.token, [setWrite(`users/${c.uid}`, { phone: c.phone, name: c.name }, { mask: ['phone', 'name'], ts: ['updatedAt'] })]));
}

// ---------- probe de securitate: fiecare TREBUIE refuzată cu PERMISSION_DENIED ----------
async function probe(name, r, { expectAllowed = false } = {}) {
  const denied = r.status === 403 || r.json?.error?.status === 'PERMISSION_DENIED' || (Array.isArray(r.json) && r.json[0]?.error?.status === 'PERMISSION_DENIED');
  const pass = expectAllowed ? (r.status >= 200 && r.status < 300 && !denied) : denied;
  stats.probes.push({ name, pass, status: r.status, detail: pass ? '' : JSON.stringify(r.json).slice(0, 200) });
}
async function securityProbes() {
  const [a, b] = customers.filter((c) => c.orders.length).slice(0, 2);
  const browser = customers.find((c) => !c.orders.length);
  const otherOrder = b.orders[0].id;
  const counter = staff.byLocation['targu-mures-unirii'].counter;
  const base = buildOrder(a, 'normal');
  const newOrder = (patch) => commit(a.token, [setWrite(`orders/${randomUUID()}`, { ...base, ...patch }, { ts: ['createdAt'] })]);
  await probe('client își dă singur rolul admin', await commit(a.token, [setWrite(`users/${a.uid}`, { role: 'admin' }, { mask: ['role'] })]));
  await probe('client își pune singur ștampile', await commit(a.token, [setWrite(`users/${a.uid}`, { stamps: 50 }, { mask: ['stamps'] })]));
  await probe('client își pune sold/balance', await commit(a.token, [setWrite(`users/${a.uid}`, { balance: 1000 }, { mask: ['balance'] })]));
  const fresh = await signUp('cont.nou.probe@loadtest.test');
  await probe('cont nou creat direct cu rol staff', await commit(fresh.token, [setWrite(`users/${fresh.uid}`, { name: 'x', role: 'staff', balance: 0, vipPoints: 0, stamps: 0 }, { create: true })]));
  await probe('cont nou creat cu 1000 lei sold', await commit(fresh.token, [setWrite(`users/${fresh.uid}`, { name: 'x', balance: 1000 }, { create: true })]));
  void browser;
  await probe('client citește profilul altui client', await http('GET', `${DOCS}/users/${b.uid}`, a.token));
  await probe('client citește comanda altui client', await http('GET', `${DOCS}/orders/${otherOrder}`, a.token));
  await probe('client listează toate comenzile', await query(a.token, 'orders', null, 50));
  await probe('client își marchează comanda „completed”', await commit(a.token, [setWrite(`orders/${a.orders[0].id}`, { status: 'completed' }, { mask: ['status'] })]));
  await probe('comandă creată ca „plătită”', await newOrder({ paymentStatus: 'paid' }));
  await probe('comandă creată direct „ready”', await newOrder({ status: 'ready' }));
  await probe('comandă pe numele altui client', await newOrder({ userId: b.uid }));
  await probe('comandă cu total negativ', await newOrder({ total: -50 }));
  await probe('comandă fără cont (anonim)', await commit(null, [setWrite(`orders/${randomUUID()}`, base)]));
  await probe('client modifică prețul unui produs', await commit(a.token, [setWrite('products/savarina', { price: 1 }, { mask: ['price'] })]));
  await probe('client oprește campania de sezon', await commit(a.token, [setWrite('siteContent/seasonalCampaign', { active: false }, { mask: ['active'] })]));
  await probe('client folosește promo de 5 ori dintr-un foc', await commit(a.token, [setWrite('promotions/partener20', {}, { mask: [], inc: { usedCount: 5 } })]));
  await probe('client citește cererile de ofertă', await query(a.token, 'offerRequests', null, 10));
  await probe('client înregistrează un Golden Ticket', await commit(a.token, [setWrite(`goldenTicketClaims/${randomUUID()}`, { status: 'new', recordedBy: a.uid })]));
  await probe('client citește tranzacțiile de fidelitate ale altuia', await query(a.token, 'loyaltyTransactions', ['userId', b.uid]));
  await probe('client trimite push tuturor', await commit(a.token, [setWrite(`notifications/${randomUUID()}`, { title: 'x', body: 'x', target: 'all', status: 'queued' })]));
  await probe('casierul își dă rol de admin', await commit(counter.token, [setWrite(`users/${counter.uid}`, { role: 'admin' }, { mask: ['role'] })]));
  await probe('casierul pune sold unui client', await commit(counter.token, [setWrite(`users/${a.uid}`, { balance: 500 }, { mask: ['balance'] })]));
  await probe('casierul șterge o comandă', await http('DELETE', `${DOCS}/orders/${otherOrder}`, counter.token));
  // Ce trebuie să MEARGĂ:
  await probe('casierul citește profilul clientului (scanare QR)', await http('GET', `${DOCS}/users/${a.uid}`, counter.token), { expectAllowed: true });
  await probe('casierul înregistrează un Golden Ticket', await commit(counter.token, [setWrite(`goldenTicketClaims/${randomUUID()}`, { status: 'new', recordedBy: counter.uid, customerName: a.name, code: 'GT-TEST' }, { ts: ['createdAt'] })]), { expectAllowed: true });
  await probe('adminul citește cererile de ofertă', await query(staff.admin.token, 'offerRequests', null, 10), { expectAllowed: true });
  // Constatare de verificat: regulile nu cunosc fereastra campaniei.
  const late = await newOrder({ campaignId: xmasCampaign.id, scheduledPickupDate: '2026-12-24', createdAtNote: 'după 18 decembrie' });
  stats.campaignWindowServerSide = late.status === 200 ? 'NU — o comandă de Crăciun trimisă direct după închidere e acceptată (doar aplicația/site-ul o blochează)' : 'da';
  // Constatare: totalul nu e recalculat pe server.
  const cheap = await newOrder({ total: 1, subtotal: 1 });
  stats.totalValidatedServerSide = cheap.status === 200 ? 'NU — o comandă de 1 leu pentru un coș de sute de lei e acceptată; personalul trebuie să verifice totalul' : 'da';
}

// ---------- faza 3: personalul procesează comenzile ----------
async function setStatus(token, orderId, status) {
  return op(`staff.status.${status}`, () => commit(token, [setWrite(`orders/${orderId}`, { status }, { mask: ['status'], ts: ['updatedAt'] })]));
}
async function staffPhase() {
  // Comenzile aceluiași client se închid în același moment (cel mai rău caz pentru ștampile).
  const byUser = new Map();
  for (const o of orderIndex) (byUser.get(o.userId) || byUser.set(o.userId, []).get(o.userId)).push(o);
  const groups = [...byUser.values()];
  await pool(groups, CONC, async (orders) => {
    for (const o of orders) {
      const st = staff.byLocation[o.locationId];
      await setStatus(st.kitchen.token, o.id, 'preparing');
      await setStatus(st.kitchen.token, o.id, 'ready');
    }
    await Promise.all(orders.map((o) => {
      const t = o.fulfillment === 'delivery' ? pick(staff.couriers).token : staff.byLocation[o.locationId].counter.token;
      return setStatus(t, o.id, o.fulfillment === 'delivery' ? 'delivered' : 'completed').then((r) => { o.closed = r.ok; });
    }));
  });
}

// ---------- faza 4: Cloud Functions + invarianți ----------
async function waitForFunctions(expected) {
  const t0 = Date.now(); let last = -1; let stableSince = Date.now();
  const timeline = [];
  while (true) {
    const done = await count('loyaltyTransactions');
    timeline.push({ s: Math.round((Date.now() - t0) / 1000), done });
    process.stdout.write(`\r   ștampile procesate de Cloud Functions: ${done}/${expected} după ${Math.round((Date.now() - t0) / 1000)}s   `);
    if (done >= expected) break;
    if (done !== last) { last = done; stableSince = Date.now(); }
    if (Date.now() - stableSince > 120_000 || Date.now() - t0 > DRAIN_MINUTES * 60_000) break;
    await sleep(5000);
  }
  process.stdout.write('\n');
  return { seconds: Math.round((Date.now() - t0) / 1000), timeline };
}

async function verify() {
  const [users, orders, txs, promos] = await Promise.all([listAll('users'), listAll('orders'), listAll('loyaltyTransactions'), listAll('promotions')]);
  const usersById = new Map(users.map((u) => [u.id, u]));
  const ordersById = new Map(orders.map((o) => [o.id, o]));
  const txByUser = new Map(); const txByOrder = new Map();
  for (const t of txs) { if (t.source !== 'order_completed') continue; txByUser.set(t.userId, (txByUser.get(t.userId) || 0) + 1); txByOrder.set(t.orderId, (txByOrder.get(t.orderId) || 0) + 1); }
  const v = { customersChecked: 0, stampMismatch: 0, pointsMismatch: 0, txMismatch: 0, unprocessedOrders: 0, duplicateTx: 0, examples: [] };
  for (const c of customers) {
    const closed = c.orders.filter((o) => o.closed);
    if (!closed.length) continue;
    v.customersChecked++;
    const u = usersById.get(c.uid) || {};
    const stampsTotal = (Number(u.stamps) || 0) + (Number(u.freeStampsRewards) || 0) * 9;
    const expectedPoints = closed.reduce((s, o) => s + Math.floor(o.total / 10), 0);
    const tx = txByUser.get(c.uid) || 0;
    const bad = [];
    if (stampsTotal !== closed.length) { v.stampMismatch++; bad.push(`ștampile ${stampsTotal}≠${closed.length}`); }
    if ((Number(u.vipPoints) || 0) !== expectedPoints) { v.pointsMismatch++; bad.push(`puncte ${u.vipPoints}≠${expectedPoints}`); }
    if (tx !== closed.length) { v.txMismatch++; bad.push(`tranzacții ${tx}≠${closed.length}`); }
    if (bad.length && v.examples.length < 8) v.examples.push({ comenzi: closed.length, probleme: bad.join(', ') });
  }
  for (const o of orderIndex.filter((x) => x.closed)) {
    if (ordersById.get(o.id)?.loyaltyProcessed !== true) v.unprocessedOrders++;
    if ((txByOrder.get(o.id) || 0) > 1) v.duplicateTx++;
  }
  // Promoții: usedCount vs. comenzi, stoc ultima oră.
  const promoReport = {};
  for (const p of promos) {
    const ords = orderIndex.filter((o) => o.promotionId === p.id);
    promoReport[p.id] = {
      comenziCuPromo: ords.length, usedCount: p.usedCount || 0,
      refuzateCaEpuizate: stats.ops[`order.promoEpuizata.${p.id}`]?.n || 0,
      depasire: p.maxUses ? Math.max(0, ords.length - p.maxUses) : 0,
      ...(p.maxUses ? { maxUses: p.maxUses } : {}),
      ...(p.remainingQuantity !== undefined ? { stocInitial: PROMOS.ULTIMA_ORA.remainingQuantity, stocRamas: p.remainingQuantity, bucatiVanduteCuReducere: ords.reduce((n, o) => n + (o.promotionQuantity || 0), 0) } : {}),
    };
  }
  return { v, promoReport, totals: { users: users.length, orders: orders.length, loyaltyTransactions: txs.length } };
}

function pct(arr, p) { const s = [...arr].sort((a, b) => a - b); return Math.round(s[Math.min(s.length - 1, Math.floor(s.length * p))] || 0); }

// ---------- main ----------
const T0 = Date.now();
console.log(`\n🧁 Scenariu Laborator Emanuela: ${USERS} clienți, concurență ${CONC} (emulatoare locale, NU producție)\n`);
console.log('0. Reset + seed'); await resetAndSeed();
console.log('1. Conturi de personal'); await createStaff();
console.log(`2. ${USERS} clienți: cont, profil, catalog, comenzi`);
const tClients = Date.now();
await pool(Array.from({ length: USERS }, (_, i) => i), CONC, (i) => customerJourney(i));
const clientSeconds = (Date.now() - tClients) / 1000;
console.log('3. Probe de securitate'); await securityProbes();
console.log(`4. Personalul procesează ${orderIndex.length} comenzi (bucătărie → gata → predare/livrare)`);
const tStaff = Date.now(); await staffPhase(); const staffSeconds = (Date.now() - tStaff) / 1000;
const closedCount = orderIndex.filter((o) => o.closed).length;
console.log('5. Cloud Functions: ștampile + puncte automate'); const drain = await waitForFunctions(closedCount);
console.log('6. Verificare invarianți'); const { v, promoReport, totals } = await verify();

const perLocation = {};
for (const o of orderIndex) { const k = o.locationId; (perLocation[k] ||= { comenzi: 0, ridicare: 0, livrare: 0, campanie: 0, valoare: 0 }); const p = perLocation[k]; p.comenzi++; p[o.fulfillment === 'delivery' ? 'livrare' : 'ridicare']++; if (o.kind === 'campaign') p.campanie++; p.valoare += o.total; }
for (const p of Object.values(perLocation)) p.valoare = Math.round(p.valoare);
const perHome = {}; for (const c of customers) perHome[c.home] = (perHome[c.home] || 0) + 1;
const ops = Object.fromEntries(Object.entries(stats.ops).map(([k, s]) => [k, { n: s.n, ok: s.ok, fail: s.fail, p50ms: pct(s.ms, 0.5), p95ms: pct(s.ms, 0.95), p99ms: pct(s.ms, 0.99) }]));
const report = {
  rulatLa: new Date().toISOString(), clienti: USERS, concurenta: CONC, durataTotalaSec: Math.round((Date.now() - T0) / 1000),
  fazaClientiSec: Math.round(clientSeconds), fazaPersonalSec: Math.round(staffSeconds), cloudFunctions: { asteptareSec: drain.seconds, comenziInchise: closedCount, timeline: drain.timeline },
  clientiPeZona: perHome, comenziPeLocatie: perLocation, operatii: ops, erori: stats.errors,
  probeSecuritate: { trecute: stats.probes.filter((p) => p.pass).length, total: stats.probes.length, detalii: stats.probes },
  fereastraCampanieePeServer: stats.campaignWindowServerSide, totalVerificatPeServer: stats.totalValidatedServerSide,
  fidelitate: v, promotii: promoReport, documente: totals,
};
const out = new URL(`./results-${USERS}.json`, import.meta.url).pathname;
writeFileSync(out, JSON.stringify(report, null, 2));
console.log(`\nRaport: ${out}`);
console.log(JSON.stringify({ durataTotalaSec: report.durataTotalaSec, comenzi: orderIndex.length, probe: `${report.probeSecuritate.trecute}/${report.probeSecuritate.total}`, fidelitate: { ...v, examples: undefined }, cloudFunctions: { asteptareSec: drain.seconds } }, null, 2));

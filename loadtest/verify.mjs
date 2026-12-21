// Verifică datele rămase în emulator după scenario.mjs, direct din Firestore (owner):
// pentru fiecare client, ștampilele, punctele VIP și tranzacțiile de fidelitate trebuie
// să corespundă comenzilor lui finalizate (completed/delivered).
//   node loadtest/verify.mjs
const PROJECT = 'demo-emanuela';
const DOCS = `http://127.0.0.1:${process.env.FS_PORT || 8388}/v1/projects/${PROJECT}/databases/(default)/documents`;

function dec(v) {
  if (!v) return undefined;
  if ('nullValue' in v) return null;
  if ('booleanValue' in v) return v.booleanValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return v.doubleValue;
  if ('stringValue' in v) return v.stringValue;
  if ('timestampValue' in v) return v.timestampValue;
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(dec);
  if ('mapValue' in v) return Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, dec(x)]));
}
async function listAll(c) {
  const out = []; let t = '';
  do {
    const r = await (await fetch(`${DOCS}/${c}?pageSize=1000${t ? `&pageToken=${encodeURIComponent(t)}` : ''}`, { headers: { authorization: 'Bearer owner' } })).json();
    for (const d of r.documents || []) out.push({ id: d.name.split('/').pop(), ...Object.fromEntries(Object.entries(d.fields || {}).map(([k, x]) => [k, dec(x)])) });
    t = r.nextPageToken || '';
  } while (t);
  return out;
}

const [users, orders, txs] = await Promise.all([listAll('users'), listAll('orders'), listAll('loyaltyTransactions')]);
const closed = orders.filter((o) => ['completed', 'delivered'].includes(o.status));
const byUser = new Map();
for (const o of closed) (byUser.get(o.userId) || byUser.set(o.userId, []).get(o.userId)).push(o);
const txByUser = new Map(); const txByOrder = new Map();
for (const t of txs) if (t.source === 'order_completed') { txByUser.set(t.userId, (txByUser.get(t.userId) || 0) + 1); txByOrder.set(t.orderId, (txByOrder.get(t.orderId) || 0) + 1); }

const r = { comenziFinalizate: closed.length, procesateDeFunctie: closed.filter((o) => o.loyaltyProcessed === true).length, tranzactii: txs.length,
  clientiVerificati: 0, clientiCuMaiMulteComenzi: 0, stampMismatch: 0, pointsMismatch: 0, txMismatch: 0, tranzactiiDuble: 0, exemple: [] };
for (const [uid, os] of byUser) {
  if (!os.every((o) => o.loyaltyProcessed === true)) continue; // încă în coada funcției
  const u = users.find((x) => x.id === uid) || {};
  r.clientiVerificati++; if (os.length > 1) r.clientiCuMaiMulteComenzi++;
  const stamps = (Number(u.stamps) || 0) + (Number(u.freeStampsRewards) || 0) * 9;
  const pts = os.reduce((s, o) => s + Math.floor((Number(o.total) || 0) / 10), 0);
  const bad = [];
  if (stamps !== os.length) { r.stampMismatch++; bad.push(`ștampile ${stamps}≠${os.length}`); }
  if ((Number(u.vipPoints) || 0) !== pts) { r.pointsMismatch++; bad.push(`puncte ${u.vipPoints}≠${pts}`); }
  if ((txByUser.get(uid) || 0) !== os.length) { r.txMismatch++; bad.push(`tranzacții ${txByUser.get(uid) || 0}≠${os.length}`); }
  if (bad.length && r.exemple.length < 10) r.exemple.push({ uid, comenzi: os.length, probleme: bad.join(', ') });
}
for (const n of txByOrder.values()) if (n > 1) r.tranzactiiDuble++;
const passport = users.filter((u) => (u.passportRewards || 0) > 0).length;
r.clientiCuPasaportComplet = passport;
r.clientiCuA10aGratis = users.filter((u) => (u.freeStampsRewards || 0) > 0).length;
console.log(JSON.stringify(r, null, 2));

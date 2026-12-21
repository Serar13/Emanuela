// Lumea prototipului Emanuela: documente, contul „logat” și datele de probă.
// Totul stă în memoria paginii; la reîncărcare se reia de la zero.
// Rolul vine din adresa paginii: …/app/#rol=client (client, staff, kitchen,
// delivery, admin, guest). Scena reîncarcă aplicația cu rolul fiecărui caz.
import seedData from './seedData.json';
import campaignData from './campaignData.json';

const min = 60 * 1000;

// Timestamp e aici (nu în firebase-firestore.js) ca datele de probă să-l poată folosi.
export class Timestamp {
  constructor(seconds, nanoseconds = 0) {
    this.seconds = seconds;
    this.nanoseconds = nanoseconds;
  }
  static now() { return Timestamp.fromMillis(Date.now()); }
  static fromMillis(ms) { return new Timestamp(Math.floor(ms / 1000), (ms % 1000) * 1e6); }
  static fromDate(d) { return Timestamp.fromMillis(d.getTime()); }
  toMillis() { return this.seconds * 1000 + Math.floor(this.nanoseconds / 1e6); }
  toDate() { return new Date(this.toMillis()); }
}
const iso = (msAgo) => new Date(Date.now() - msAgo).toISOString();

const readHash = () => {
  const h = (typeof window !== 'undefined' && window.location.hash) || '';
  return Object.fromEntries(
    h.replace(/^#/, '').split('&').filter(Boolean).map((kv) => kv.split('=').map(decodeURIComponent)),
  );
};

const PEOPLE = {
  client: { uid: 'demo-client', name: 'Ioana Pop', email: 'ioana@exemplu.ro', phone: '0700 000 101', role: 'customer' },
  staff: { uid: 'demo-staff', name: 'Andreea (Vitrină)', email: 'staff@emanuela.demo', phone: '0700 000 102', role: 'staff' },
  kitchen: { uid: 'demo-kitchen', name: 'Mihai (Laborator)', email: 'bucatarie@emanuela.demo', phone: '0700 000 103', role: 'kitchen' },
  delivery: { uid: 'demo-delivery', name: 'Radu (Curier)', email: 'curier@emanuela.demo', phone: '0700 000 104', role: 'delivery' },
  admin: { uid: 'demo-admin', name: 'Emanuela Admin', email: 'admin@emanuela.demo', phone: '0700 000 105', role: 'admin' },
};

const params = readHash();
const roleKey = params.rol || 'client';
// Campania pornită din „webadmin”: craciun | paste | nimic (scena o schimbă din panou).
const campaignKey = ['craciun', 'paste', 'nimic'].includes(params.campanie) ? params.campanie : 'craciun';
const person = PEOPLE[roleKey] || null; // guest → nimeni logat

const authUser = person && {
  uid: person.uid,
  email: person.email,
  displayName: person.name,
  getIdToken: async () => 'demo-token',
  getIdTokenResult: async () => ({ claims: {} }),
};

export const demoWorld = {
  docs: new Map(),
  role: roleKey,
  campaign: campaignKey,
  params,
  people: PEOPLE,
  auth: { currentUser: authUser || null },
};

const put = (path, data) => demoWorld.docs.set(path, data);

function seed() {
  for (const [col, rows] of Object.entries(seedData)) {
    if (!Array.isArray(rows)) continue;
    for (const r of rows) {
      const row = { ...r };
      // Pozele rămân pe domeniul prototipului (aplicația ar trimite /images/... spre site-ul live).
      for (const k of Object.keys(row)) {
        if (typeof row[k] === 'string' && row[k].startsWith('/images/') && typeof window !== 'undefined') {
          row[k] = window.location.origin + row[k];
        }
      }
      put(`${col}/${r.id}`, row);
    }
  }

  // Conturile tuturor rolurilor (ca listele de comenzi să aibă nume reale).
  const loyalty = {
    'demo-client': { balance: 0, vipPoints: 240, stamps: 6, birthdayVoucherActive: true },
  };
  for (const p of Object.values(PEOPLE)) {
    put(`users/${p.uid}`, {
      name: p.name, email: p.email, phone: p.phone, role: p.role,
      balance: 0, vipPoints: 0, stamps: 0, birthdayVoucherActive: false,
      createdAt: iso(40 * 24 * 60 * min),
      ...(loyalty[p.uid] || {}),
    });
  }

  // A cincea locație, din regulamentul Golden Ticket (participă de la deschidere).
  put('locations/cluj-marasti', {
    name: 'Emanuela Experience - Cluj-Napoca (Mărăști)', city: 'Cluj-Napoca', phone: '0728 929 440',
    address: 'Bulevardul 21 Decembrie 1989 nr. 137, Bloc M4, parter',
    schedule: 'Luni-Sâmbătă 08:00-20:00; Duminică 10:00-16:00', active: true, sortOrder: 5,
  });

  // Campaniile (categorie, produse cu poze și preț vechi, promoții) vin din seed/campaignData.json,
  // aceleași date care se pun în producție. Aici se pornește doar campania aleasă din scenă.
  (campaignData.locations || []).forEach((l) => put(`locations/${l.id}`, { ...l, active: true }));
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const loadCampaign = (key) => {
    const c = campaignData[key];
    if (!c) return;
    put(`categories/${c.category.id}`, { ...c.category, active: true });
    c.products.forEach((pr) => put(`products/${pr.id}`, { ...pr, imageUrl: origin + pr.imageUrl, active: true }));
    (c.promotions || []).forEach((pm) => put(`promotions/${pm.id}`, { ...pm, active: true }));
    put('siteContent/seasonalCampaign', { ...c.campaign, active: true });
  };
  if (campaignKey === 'craciun') {
    loadCampaign('craciun');
    // O revendicare Golden Ticket înregistrată ieri la vitrină, de validat de admin.
    put('goldenTicketClaims/demo-claim-1', {
      campaignId: 'craciun-2026', series: 'GT-B', code: 'K7Q2-19', customerName: 'Mihaela Rus',
      phone: '0700 000 301', channel: 'location', status: 'new',
      recordedBy: 'demo-staff', recordedByName: 'Andreea (Vitrină)',
      createdAt: Timestamp.fromMillis(Date.now() - 20 * 60 * min),
    });
  } else if (campaignKey === 'paste') {
    loadCampaign('paste');
  }


  // Cod corporate de probă (oferta publică e datată 2024: codul e fictiv).
  put('promotions/demo-corporate', {
    title: 'Angajați firme partenere -20%', description: 'Comenzi de minim 150 lei, cu legitimația de angajat.',
    code: 'PARTENER20', requiresCode: true, discountType: 'percent', discountValue: 20, minimumOrder: 150,
    category: 'secret', active: true,
  });

  // Ofertă de probă pentru tabul Oferte.
  put('promotions/demo-flash', {
    title: 'Monoporții -15% în weekend', description: 'Valabil la ridicare din orice laborator Emanuela.',
    code: 'WEEKEND15', discount: 15, expiry: 'Duminică, 23:59', active: true, imageUrl: (typeof window !== 'undefined' ? window.location.origin : '') + '/images/mousse-baby-pink.jpeg',
  });

  // Mese de probă (rezervarea rămâne o cerere confirmată de personal).
  const layout = [
    { n: 1, x: 18, y: 30, seats: 2, shape: 'round', zone: 'Lângă vitrină' },
    { n: 2, x: 50, y: 30, seats: 4, shape: 'square', zone: 'Salon' },
    { n: 3, x: 82, y: 30, seats: 2, shape: 'round', zone: 'Fereastră' },
    { n: 4, x: 30, y: 68, seats: 6, shape: 'rectangle', zone: 'Salon' },
    { n: 5, x: 74, y: 68, seats: 4, shape: 'square', zone: 'Terasă' },
  ];
  (seedData.locations || []).forEach((loc) => {
    layout.forEach((t) => put(`tables/${loc.id}-m${t.n}`, {
      locationId: loc.id, name: `Masa ${t.n}`, number: t.n, seats: t.seats, x: t.x, y: t.y,
      shape: t.shape, zone: t.zone, active: true, reservable: true,
    }));
  });

  // Comenzi deja în lucru, ca panourile operaționale să nu fie goale.
  const fixed = (msAgo) => Timestamp.fromMillis(Date.now() - msAgo);
  const order = (id, o) => put(`orders/${id}`, {
    source: 'mobile', paymentMethod: 'cash_pos', ...o,
    createdAt: fixed(o.ago), updatedAt: fixed(o.ago),
  });
  order('EM-1041', {
    ago: 4 * min, userId: 'demo-other', customerName: 'Maria Ionescu', customerPhone: '0700 000 201',
    status: 'pending', fulfillmentType: 'pickup', locationId: 'targu-mures-unirii',
    locationName: 'Emanuela - Cartierul Unirii',
    items: [{ productId: 'mousse-baby-pink', name: 'Mousse Baby Pink', price: 16, quantity: 4 }], total: 64,
  });
  order('EM-1039', {
    ago: 18 * min, userId: 'demo-other2', customerName: 'Andrei Muntean', customerPhone: '0700 000 202',
    status: 'preparing', fulfillmentType: 'delivery',
    deliveryAddress: 'Str. Bolyai 14, Târgu Mureș', address: 'Str. Bolyai 14, Târgu Mureș',
    items: [{ productId: 'tort-red-velvet', name: 'Tort Red Velvet', price: 252, quantity: 1 }], total: 252,
  });
  order('EM-1036', {
    ago: 35 * min, userId: 'demo-other3', customerName: 'Elena Szabo', customerPhone: '0700 000 203',
    status: 'ready', fulfillmentType: 'delivery', deliveryAddress: 'Bd. 1 Decembrie 1918 nr. 40, Târgu Mureș', address: 'Bd. 1 Decembrie 1918 nr. 40, Târgu Mureș',
    items: [
      { productId: 'macarons', name: 'Macarons', price: 90, quantity: 1 },
      { productId: 'cake-pops', name: 'Cake Pops', price: 6.5, quantity: 6 },
    ], total: 129,
  });
  order('EM-1038', {
    ago: 10 * min, userId: 'demo-other4', customerName: 'Ana Kovacs', customerPhone: '0700 000 204',
    status: 'ready', pickupCode: '482913', verificationToken: 'demo-token-ana', pickupAt: 'Azi, 10:30', fulfillmentType: 'pickup', locationId: 'targu-mures-unirii',
    locationName: 'Emanuela - Cartierul Unirii',
    items: [{ productId: 'tort-choco-vanilla', name: 'Tort Choco Vanilla', price: 127.5, quantity: 1 }], total: 127.5,
  });
  order('EM-1030', {
    ago: 90 * min, userId: 'demo-client', customerName: 'Ioana Pop', customerPhone: '0700 000 101',
    status: 'completed', fulfillmentType: 'pickup', locationId: 'targu-mures-tudor',
    locationName: 'Emanuela - Cartierul Tudor',
    items: [{ productId: 'savarina', name: 'Savarină', price: 9, quantity: 2 }], total: 18,
  });

  // Notificare de probă pentru client.
  put('notifications/demo-n1', {
    title: 'Comanda ta e gata de ridicare', body: 'Te așteptăm la Cartierul Tudor.',
    userId: 'demo-client', createdAt: fixed(80 * min), read: false,
  });
}

const KEY = 'emanuela-prototip-lume';

// Cazurile care trec prin mai multe roluri păstrează lumea între reîncărcări
// (#lume=pastreaza): comanda plasată de client apare apoi în bucătărie.
const enc = (v) => {
  if (v instanceof Timestamp) return { __ts: v.toMillis() };
  if (Array.isArray(v)) return v.map(enc);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, enc(x)]));
  return v;
};
const dec = (v) => {
  if (v && typeof v === 'object' && '__ts' in v) return Timestamp.fromMillis(v.__ts);
  if (Array.isArray(v)) return v.map(dec);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, dec(x)]));
  return v;
};

demoWorld.persist = () => {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(enc([...demoWorld.docs.entries()])));
  } catch (e) { /* fără sessionStorage, lumea rămâne doar în pagină */ }
};

let restored = false;
if (params.lume === 'pastreaza') {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (raw) {
      dec(JSON.parse(raw)).forEach(([k, v]) => demoWorld.docs.set(k, v));
      restored = true;
    }
  } catch (e) { restored = false; }
}
if (!restored) seed();
demoWorld.persist();

// #viu=1 (scenele video cu mai multe ecrane în aceeași pagină): când alt ecran scrie
// în lumea comună, o recitim și anunțăm ascultătorii, ca totul să se actualizeze live.
if (params.viu === '1' && typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key !== KEY || !e.newValue) return;
    try {
      demoWorld.docs.clear();
      dec(JSON.parse(e.newValue)).forEach(([k, v]) => demoWorld.docs.set(k, v));
      if (demoWorld.onExternal) demoWorld.onExternal();
    } catch (err) { /* ignorăm */ }
  });
}

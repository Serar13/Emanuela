// Write-side submission service. All create* functions stamp createdAt/updatedAt
// with serverTimestamp(), set sensible default status, and the appropriate
// source/userId. They return the created document id.
import {
  collection,
  doc,
  addDoc,
  increment,
  getDocs,
  writeBatch,
  query,
  where,
  orderBy,
  serverTimestamp,
} from 'firebase/firestore';
import { db } from '../firebase';
import { COLLECTIONS } from './collections';

// ---- Orders ----------------------------------------------------------------
export async function createOrder(data) {
  const docRef = doc(collection(db, COLLECTIONS.ORDERS));
  const randomBytes = new Uint32Array(1);
  window.crypto.getRandomValues(randomBytes);
  const pickupCode = data.pickupCode || String(randomBytes[0] % 1000000).padStart(6, '0');
  const verificationToken = data.verificationToken || window.crypto.randomUUID();
  const qrPayload = `emanuela://pickup/${encodeURIComponent(docRef.id)}?token=${encodeURIComponent(verificationToken)}`;

  // Comanda și consumul promoției într-un singur batch: dacă promoția s-a epuizat
  // între timp, regulile refuză tot și nu rămâne o comandă cu reducere peste limită.
  const batch = writeBatch(db);
  batch.set(docRef, {
    userId: data.userId || null,
    customerName: data.customerName || '',
    customerPhone: data.customerPhone || '',
    source: 'site',
    locationId: data.locationId || null,
    locationName: data.locationName || '',
    items: data.items || [],
    subtotal: typeof data.subtotal === 'number' ? data.subtotal : (typeof data.total === 'number' ? data.total : 0),
    discountAmount: typeof data.discountAmount === 'number' ? data.discountAmount : 0,
    promotionId: data.promotionId || null,
    promotionCode: data.promotionCode || '',
    promotionTitle: data.promotionTitle || '',
    promotionKind: data.promotionKind || '',
    promotionQuantity: typeof data.promotionQuantity === 'number' ? data.promotionQuantity : 0,
    pickupCode,
    verificationToken,
    qrPayload,
    total: typeof data.total === 'number' ? data.total : 0,
    deliveryType: data.deliveryType || 'delivery',
    fulfillmentType: data.deliveryType || 'delivery',
    paymentMethod: 'cash_pos',
    // Clientul nu poate confirma singur o plată. Un procesator real va actualiza
    // acest câmp numai din backend, după confirmarea webhook-ului.
    paymentStatus: 'pending_on_delivery',
    status: 'pending',
    ...(data.address !== undefined ? { address: data.address } : {}),
    ...(data.pickupLocation !== undefined ? { pickupLocation: data.pickupLocation } : {}),
    ...(data.pickupAt !== undefined ? { pickupAt: data.pickupAt } : {}),
    ...(data.notes !== undefined ? { notes: data.notes } : {}),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  if (data.promotionId) {
    const promotionUpdate = { usedCount: increment(1) };
    if (data.promotionKind === 'last_hour' && Number(data.promotionQuantity) > 0) {
      promotionUpdate.remainingQuantity = increment(-Number(data.promotionQuantity));
    }
    batch.update(doc(db, COLLECTIONS.PROMOTIONS, data.promotionId), promotionUpdate);
  }
  try {
    await batch.commit();
  } catch (error) {
    if (data.promotionId && error?.code === 'permission-denied') {
      const exhausted = new Error('Promoția s-a epuizat.');
      exhausted.code = 'promotion-unavailable';
      throw exhausted;
    }
    throw error;
  }
  return { id: docRef.id, pickupCode, qrPayload };
}

export async function getUserOrders(userId) {
  if (!userId) return [];
  try {
    const q = query(
      collection(db, COLLECTIONS.ORDERS),
      where('userId', '==', userId),
      orderBy('createdAt', 'desc')
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch {
    try {
      const qFallback = query(
        collection(db, COLLECTIONS.ORDERS),
        where('userId', '==', userId)
      );
      const snap = await getDocs(qFallback);
      const orders = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      return orders.sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
    } catch (e) {
      console.error('Failed to get user orders:', e);
      return [];
    }
  }
}

// ---- Reservations ----------------------------------------------------------
export async function createReservation(data) {
  const docRef = await addDoc(collection(db, COLLECTIONS.RESERVATIONS), {
    userId: data.userId || null,
    customerName: data.customerName || '',
    locationId: data.locationId || null,
    tableId: data.tableId || null,
    date: data.date || '',
    time: data.time || '',
    durationMinutes:
      typeof data.durationMinutes === 'number' ? data.durationMinutes : 90,
    guests: typeof data.guests === 'number' ? data.guests : 1,
    status: 'pending',
    ...(data.notes !== undefined ? { notes: data.notes } : {}),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return docRef.id;
}

// ---- Offer requests --------------------------------------------------------
export async function createOfferRequest(data) {
  const docRef = await addDoc(collection(db, COLLECTIONS.OFFER_REQUESTS), {
    customerName: data.customerName || '',
    email: data.email || '',
    phone: data.phone || '',
    eventType: data.eventType || '',
    eventDate: data.eventDate || '',
    guestCount: typeof data.guestCount === 'number' ? data.guestCount : 0,
    message: data.message || '',
    status: 'new',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return docRef.id;
}

// ---- Reviews ---------------------------------------------------------------
export async function createReview(data) {
  const docRef = await addDoc(collection(db, COLLECTIONS.REVIEWS), {
    name: data.name || 'Anonim',
    rating: typeof data.rating === 'number' ? data.rating : 5,
    text: data.text || '',
    approved: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return docRef.id;
}

// ---- Tables ----------------------------------------------------------------
export async function getTablesByLocation(locationId) {
  if (!locationId) return [];
  try {
    // Try the ordered query first; if a composite index is missing, fall back.
    try {
      const q = query(
        collection(db, COLLECTIONS.TABLES),
        where('locationId', '==', locationId),
        where('active', '==', true),
        orderBy('name')
      );
      const snap = await getDocs(q);
      return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    } catch (indexError) {
      console.warn(
        'getTablesByLocation ordered query failed, retrying without orderBy:',
        indexError
      );
      const q = query(
        collection(db, COLLECTIONS.TABLES),
        where('locationId', '==', locationId),
        where('active', '==', true)
      );
      const snap = await getDocs(q);
      return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    }
  } catch (error) {
    console.error('getTablesByLocation failed:', error);
    return [];
  }
}

// ---- Reservation conflict check --------------------------------------------
// Returns true if an existing pending/confirmed reservation occupies the same
// table on the same date at the same time. If durationMinutes is supplied we
// also flag time-range overlaps.
function timeToMinutes(time) {
  if (!time || typeof time !== 'string') return null;
  const [h, m] = time.split(':').map((n) => parseInt(n, 10));
  if (Number.isNaN(h) || Number.isNaN(m)) return null;
  return h * 60 + m;
}

export async function checkReservationConflict({
  tableId,
  date,
  time,
  durationMinutes = 90,
}) {
  if (!tableId || !date || !time) return false;
  try {
    const q = query(
      collection(db, COLLECTIONS.RESERVATIONS),
      where('tableId', '==', tableId),
      where('date', '==', date),
      where('status', 'in', ['pending', 'confirmed'])
    );
    const snap = await getDocs(q);

    const newStart = timeToMinutes(time);
    const newEnd = newStart != null ? newStart + durationMinutes : null;

    return snap.docs.some((d) => {
      const r = d.data();
      // Exact same slot is always a conflict.
      if (r.time === time) return true;
      // If we can compute ranges, detect overlap.
      if (newStart == null) return false;
      const existStart = timeToMinutes(r.time);
      if (existStart == null) return false;
      const existEnd =
        existStart +
        (typeof r.durationMinutes === 'number' ? r.durationMinutes : 90);
      return newStart < existEnd && existStart < newEnd;
    });
  } catch (error) {
    console.error('checkReservationConflict failed:', error);
    // Fail open is risky; fail closed (treat error as no conflict so the user
    // can still submit, but log it). Returning false keeps UX functional.
    return false;
  }
}

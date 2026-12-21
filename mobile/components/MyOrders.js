// „Comenzile mele”: comenzile clientului, live din Firestore, cu status, codul de
// ridicare și QR-ul. Înainte, după „Am salvat codul”, clientul nu-și mai găsea comanda
// nicăieri în aplicație (nici push-ul „Comanda e gata” nu ducea la ea).
//  - <ActiveOrders />  sus în tab-ul „Comandă & Ridică” (comenzile în curs)
//  - <MyOrdersList />  în Profil (în curs + ultimele finalizate)
import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, TouchableOpacity, Modal, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import QRCode from 'react-native-qrcode-svg';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../firebase';
import { COLLECTIONS } from '../services/collections';
import { useApp } from '../context/AppContext';
import { buildPickupQrPayload } from '../services/orderVerification';
import { formatPickupDate } from '../services/seasonalCampaign';

const DONE = ['completed', 'delivered', 'cancelled'];

const millis = (value) => {
  if (!value) return 0;
  if (typeof value.toMillis === 'function') return value.toMillis();
  if (typeof value.seconds === 'number') return value.seconds * 1000;
  const parsed = new Date(value).getTime();
  return Number.isNaN(parsed) ? 0 : parsed;
};

export function statusInfo(order) {
  const delivery = order?.fulfillmentType === 'delivery';
  switch (order?.status) {
    case 'preparing':
      return { label: 'În preparare', hint: 'Cofetarii lucrează la comanda ta.', color: '#C2410C', bg: '#FFEDD5', icon: 'restaurant-outline' };
    case 'ready':
      return delivery
        ? { label: 'Pe drum', hint: 'Curierul a preluat comanda.', color: '#0369A1', bg: '#E0F2FE', icon: 'bicycle-outline' }
        : { label: 'Gata de ridicare', hint: 'Arată codul la vitrină.', color: '#15803D', bg: '#DCFCE7', icon: 'bag-check-outline' };
    case 'completed':
      return { label: 'Ridicată', hint: '', color: '#6B7280', bg: '#F3F4F6', icon: 'checkmark-circle-outline' };
    case 'delivered':
      return { label: 'Livrată', hint: '', color: '#6B7280', bg: '#F3F4F6', icon: 'checkmark-circle-outline' };
    case 'cancelled':
      return { label: 'Anulată', hint: '', color: '#B91C1C', bg: '#FEE2E2', icon: 'close-circle-outline' };
    case 'pending':
    default:
      return { label: 'Primită', hint: 'Echipa verifică și confirmă comanda.', color: '#B45309', bg: '#FEF3C7', icon: 'time-outline' };
  }
}

export function useMyOrders() {
  const { user } = useApp();
  const [orders, setOrders] = useState([]);
  useEffect(() => {
    if (!user?.uid) { setOrders([]); return undefined; }
    const q = query(collection(db, COLLECTIONS.ORDERS), where('userId', '==', user.uid));
    return onSnapshot(
      q,
      (snap) => setOrders(snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => millis(b.createdAt) - millis(a.createdAt))),
      (err) => console.warn('My orders listener failed:', err)
    );
  }, [user?.uid]);
  return orders;
}

const whenLabel = (order) => {
  if (order.scheduledPickupDate) return formatPickupDate(order.scheduledPickupDate);
  return order.pickupAt || '';
};

function OrderCard({ order, colors, onShowCode }) {
  const s = statusInfo(order);
  const active = !DONE.includes(order.status);
  const delivery = order.fulfillmentType === 'delivery';
  const place = delivery
    ? (order.deliveryAddress?.street ? `${order.deliveryAddress.street}${order.deliveryAddress.city ? `, ${order.deliveryAddress.city}` : ''}` : 'Livrare la domiciliu')
    : (order.locationName || 'Laborator Emanuela');
  const items = (order.items || []).map((i) => `${i.quantity || 1}× ${i.name}`).join(', ');
  return (
    <View style={[styles.card, { backgroundColor: colors?.cardBg || '#fff', borderColor: colors?.border || '#F0D5DF' }]}>
      <View style={styles.cardTop}>
        <View style={[styles.pill, { backgroundColor: s.bg }]}>
          <Ionicons name={s.icon} size={14} color={s.color} />
          <Text style={[styles.pillText, { color: s.color }]}>{s.label}</Text>
        </View>
        <Text style={[styles.total, { color: colors?.text || '#241A1C' }]}>{Number(order.total || 0).toFixed(2)} RON</Text>
      </View>
      <Text style={[styles.items, { color: colors?.text || '#241A1C' }]} numberOfLines={2}>{items || `Comanda #${order.id.slice(0, 8)}`}</Text>
      <Text style={[styles.meta, { color: colors?.textMuted || '#7C6060' }]} numberOfLines={2}>
        {delivery ? 'Livrare: ' : 'Ridicare: '}{place}{whenLabel(order) ? ` · ${whenLabel(order)}` : ''}
      </Text>
      {active && s.hint ? <Text style={[styles.hint, { color: s.color }]}>{s.hint}</Text> : null}
      {active && order.pickupCode ? (
        <TouchableOpacity style={styles.codeBtn} onPress={() => onShowCode(order)} accessibilityLabel="Arată codul de ridicare">
          <Ionicons name="qr-code-outline" size={18} color="#fff" />
          <Text style={styles.codeBtnText}>Cod {order.pickupCode} · arată QR</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

function CodeModal({ order, onClose }) {
  if (!order) return null;
  const payload = order.qrPayload || (order.verificationToken ? buildPickupQrPayload(order.id, order.verificationToken) : '');
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <Text style={styles.sheetEyebrow}>{order.fulfillmentType === 'delivery' ? 'COD LIVRARE' : 'COD RIDICARE'}</Text>
          <Text style={styles.sheetTitle}>Arată codul la vitrină</Text>
          {payload ? (
            <View style={styles.qrBox}><QRCode value={payload} size={180} color="#28191D" backgroundColor="#FFFFFF" /></View>
          ) : null}
          <Text style={styles.bigCode}>{order.pickupCode}</Text>
          <Text style={styles.sheetMeta}>Comanda #{order.id.slice(0, 8)} · {order.locationName || ''}</Text>
          <TouchableOpacity style={styles.closeBtn} onPress={onClose}><Text style={styles.closeText}>Închide</Text></TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

/** Comenzile în curs, sus în „Comandă & Ridică”. Nu arată nimic dacă nu ai comenzi active. */
export function ActiveOrders({ colors, inList = false }) {
  const { isLoggedIn } = useApp();
  const orders = useMyOrders();
  const [codeFor, setCodeFor] = useState(null);
  const active = useMemo(() => orders.filter((o) => !DONE.includes(o.status)), [orders]);
  if (!isLoggedIn || !active.length) return null;
  return (
    <View style={[styles.section, inList && styles.sectionInList]}>
      <Text style={[styles.sectionTitle, { color: colors?.text || '#241A1C' }]}>
        {active.length === 1 ? 'Comanda ta în curs' : `Comenzile tale în curs (${active.length})`}
      </Text>
      {active.map((o) => <OrderCard key={o.id} order={o} colors={colors} onShowCode={setCodeFor} />)}
      <CodeModal order={codeFor} onClose={() => setCodeFor(null)} />
    </View>
  );
}

/** Lista completă din Profil: în curs + ultimele 10 finalizate. */
export function MyOrdersList({ colors }) {
  const orders = useMyOrders();
  const [codeFor, setCodeFor] = useState(null);
  const [showAll, setShowAll] = useState(false);
  const visible = showAll ? orders : orders.slice(0, 5);
  return (
    <View>
      {orders.length === 0 ? (
        <Text style={[styles.empty, { color: colors?.textMuted || '#7C6060' }]}>Încă nu ai comenzi. Ce zici de o prăjitură?</Text>
      ) : visible.map((o) => <OrderCard key={o.id} order={o} colors={colors} onShowCode={setCodeFor} />)}
      {orders.length > 5 ? (
        <TouchableOpacity onPress={() => setShowAll((v) => !v)} style={styles.moreBtn}>
          <Text style={styles.moreText}>{showAll ? 'Arată mai puține' : `Vezi toate (${orders.length})`}</Text>
        </TouchableOpacity>
      ) : null}
      <CodeModal order={codeFor} onClose={() => setCodeFor(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  section: { paddingHorizontal: 16, paddingTop: 12 },
  sectionInList: { paddingHorizontal: 0, paddingTop: 0, marginBottom: 6 },
  sectionTitle: { fontSize: 16, fontWeight: '800', marginBottom: 8 },
  card: { borderWidth: 1, borderRadius: 16, padding: 14, marginBottom: 10 },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  pillText: { fontSize: 13, fontWeight: '800' },
  total: { fontSize: 15, fontWeight: '800' },
  items: { fontSize: 14.5, fontWeight: '700', marginTop: 10 },
  meta: { fontSize: 13, marginTop: 4, lineHeight: 18 },
  hint: { fontSize: 13, fontWeight: '700', marginTop: 6 },
  codeBtn: {
    marginTop: 12, minHeight: 44, borderRadius: 999, backgroundColor: '#E92D79',
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 14,
  },
  codeBtnText: { color: '#fff', fontSize: 15, fontWeight: '800' },
  backdrop: { flex: 1, backgroundColor: 'rgba(20,10,14,0.55)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  sheet: { width: '100%', maxWidth: 380, backgroundColor: '#fff', borderRadius: 24, padding: 22, alignItems: 'center' },
  sheetEyebrow: { color: '#E92D79', fontSize: 12, fontWeight: '800', letterSpacing: 1 },
  sheetTitle: { color: '#241A1C', fontSize: 20, fontWeight: '800', marginTop: 4 },
  qrBox: { marginTop: 16, padding: 12, borderRadius: 16, backgroundColor: '#fff', borderWidth: 1, borderColor: '#F0D5DF' },
  bigCode: { marginTop: 14, fontSize: 34, fontWeight: '900', letterSpacing: 6, color: '#241A1C' },
  sheetMeta: { marginTop: 4, color: '#7C6060', fontSize: 13 },
  closeBtn: { marginTop: 18, minHeight: 44, alignSelf: 'stretch', borderRadius: 999, backgroundColor: '#241A1C', alignItems: 'center', justifyContent: 'center' },
  closeText: { color: '#fff', fontSize: 15, fontWeight: '800' },
  empty: { fontSize: 14, paddingVertical: 8 },
  moreBtn: { paddingVertical: 10, alignItems: 'center', minHeight: 44, justifyContent: 'center' },
  moreText: { color: '#E92D79', fontWeight: '800', fontSize: 14 },
});

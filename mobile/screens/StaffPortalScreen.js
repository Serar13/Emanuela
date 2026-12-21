import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  FlatList,
  ActivityIndicator,
  Alert,
  TextInput,
  Modal
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { collection, query, orderBy, onSnapshot, doc, getDoc, addDoc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../context/AppContext';
import { parsePickupQrPayload } from '../services/orderVerification';
import { sendAdminPush } from '../services/notificationService';
import { GoldenTicketStaffPanel, isGoldenTicketOn } from '../components/GoldenTicket';

// Adresa de livrare: aplicația o salvează ca obiect {city, address, notes}; comenzile vechi o aveau text.
const formatDeliveryAddress = (order) => {
  const a = order.deliveryAddress;
  if (a && typeof a === 'object') {
    return [a.address, a.city].filter(Boolean).join(', ') + (a.notes ? ` (${a.notes})` : '');
  }
  return (typeof a === 'string' && a) || order.address || 'Adresă la telefon';
};

export default function StaffPortalScreen({ onClose, onViewCustomer }) {
  const { colors, user, userRole, isAdmin, updateOrderStatus, products, logout, seasonalCampaign, sweetPassportConfig } = useApp();
  const insets = useSafeAreaInsets();

  const [activeTab, setActiveTab] = useState('orders'); // 'orders' | 'stock'
  const [orderFilter, setOrderFilter] = useState('all'); // 'all' | 'pending' | 'preparing' | 'ready' | 'completed'
  const [orders, setOrders] = useState([]);
  const [loadingOrders, setLoadingOrders] = useState(true);
  const [updatingOrderId, setUpdatingOrderId] = useState(null);
  const [roleModalVisible, setRoleModalVisible] = useState(false);
  const [operatingMode, setOperatingMode] = useState(userRole === 'admin' ? 'admin' : userRole);
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();
  const [manualCode, setManualCode] = useState('');
  // Predare din listă: comanda nu se mai închide dintr-o atingere; se cere codul clientului.
  const [handoffOrder, setHandoffOrder] = useState(null);
  const [handoffCode, setHandoffCode] = useState('');
  const [handoffError, setHandoffError] = useState('');
  const [verifiedOrder, setVerifiedOrder] = useState(null);
  const [scannedMember, setScannedMember] = useState(null);
  const [memberStampsToAdd, setMemberStampsToAdd] = useState(1);
  const [memberReceiptAmount, setMemberReceiptAmount] = useState('');
  const [memberSelectedPassportIds, setMemberSelectedPassportIds] = useState([]);
  const [savingMemberLoyalty, setSavingMemberLoyalty] = useState(false);
  const [verificationMethod, setVerificationMethod] = useState(null);
  const [verificationError, setVerificationError] = useState('');
  const [scannerLocked, setScannerLocked] = useState(false);
  const [pushTitle, setPushTitle] = useState('');
  const [pushBody, setPushBody] = useState('');
  const [pushTarget, setPushTarget] = useState('Offers');
  const [sendingPush, setSendingPush] = useState(false);
  const [pushFeedback, setPushFeedback] = useState('');

  useEffect(() => {
    if (userRole !== 'admin') setOperatingMode(userRole);
  }, [userRole]);

  // Subscribe to real-time orders from Firestore
  useEffect(() => {
    setLoadingOrders(true);
    const q = query(collection(db, 'orders'), orderBy('createdAt', 'desc'));
    
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const items = snapshot.docs.map(docSnap => ({
        id: docSnap.id,
        ...docSnap.data()
      }));
      setOrders(items);
      setLoadingOrders(false);
    }, (err) => {
      console.error('Error fetching live orders for staff portal:', err);
      setLoadingOrders(false);
    });

    return () => unsubscribe();
  }, []);

  const handleStatusChange = async (orderId, newStatus) => {
    setUpdatingOrderId(orderId);
    try {
      await updateOrderStatus(orderId, newStatus);
    } catch {
      Alert.alert('Eroare', 'Nu am putut actualiza statusul comenzii.');
    } finally {
      setUpdatingOrderId(null);
    }
  };

  const handleCancelOrder = (orderId) => {
    Alert.alert(
      'Anulează Comanda',
      'Sigur dorești să anulezi această comandă?',
      [
        { text: 'Nu', style: 'cancel' },
        { 
          text: 'Da, anulează', 
          style: 'destructive',
          onPress: () => handleStatusChange(orderId, 'cancelled')
        }
      ]
    );
  };

  const openHandoff = (order) => {
    setHandoffOrder(order);
    setHandoffCode('');
    setHandoffError('');
  };
  const closeHandoff = () => setHandoffOrder(null);
  const confirmHandoffWithCode = async () => {
    if (!handoffOrder) return;
    if (handoffCode.replace(/\D/g, '') !== String(handoffOrder.pickupCode || '')) {
      setHandoffError('Codul nu se potrivește cu această comandă. Cere-i clientului să-l citească din aplicație sau scanează QR-ul.');
      return;
    }
    const id = handoffOrder.id;
    setHandoffOrder(null);
    await handleStatusChange(id, 'completed');
  };
  const handoffWithoutCode = () => {
    if (!handoffOrder) return;
    const o = handoffOrder;
    Alert.alert(
      'Predai fără cod?',
      `Verifică identitatea clientului:\n${o.customerName || 'Client'}${o.customerPhone ? ` · ${o.customerPhone}` : ''}\n\nPredai comanda doar dacă numele și telefonul se potrivesc.`,
      [
        { text: 'Nu', style: 'cancel' },
        { text: 'Da, se potrivesc', onPress: async () => { setHandoffOrder(null); await handleStatusChange(o.id, 'completed'); } }
      ]
    );
  };
  const confirmDelivered = (order) => {
    Alert.alert(
      'Comanda a fost livrată?',
      `${order.customerName || 'Client'} · ${Number(order.total || 0).toFixed(2)} RON${order.paymentStatus === 'pending_on_delivery' ? '\nPlata se încasează la ușă (numerar sau card).' : ''}`,
      [
        { text: 'Nu încă', style: 'cancel' },
        { text: 'Da, livrată', onPress: () => handleStatusChange(order.id, 'completed') }
      ]
    );
  };

  const verifyPickupReference = async (value, method = 'manual') => {
    const normalized = String(value || '').trim();

    // 1. Check if it's a Customer Loyalty Member QR (EM-MEMBER:<uid>)
    if (normalized.startsWith('EM-MEMBER:')) {
      const memberUid = normalized.slice('EM-MEMBER:'.length).trim();
      if (!memberUid) {
        setVerificationError('Cod QR de membru invalid.');
        setScannerLocked(false);
        return;
      }
      try {
        const snap = await getDoc(doc(db, 'users', memberUid));
        if (!snap.exists()) {
          setVerificationError('Clientul nu a fost găsit în baza de date.');
          setScannerLocked(false);
          return;
        }
        setVerificationError('');
        setVerifiedOrder(null);
        setScannedMember({ uid: memberUid, ...snap.data() });
        setMemberStampsToAdd(1);
        setMemberReceiptAmount('');
        setMemberSelectedPassportIds([]);
        setScannerLocked(true);
      } catch (err) {
        console.error('Member QR lookup failed:', err);
        setVerificationError('Nu am putut citi profilul clientului. Verifică conexiunea.');
        setScannerLocked(false);
      }
      return;
    }

    // 2. Otherwise check if it's an Order Pickup QR or 6-digit pickup code
    const parsed = parsePickupQrPayload(normalized);
    const order = parsed
      ? orders.find((item) => item.id === parsed.orderId && item.verificationToken === parsed.verificationToken)
      : orders.find((item) => String(item.pickupCode || '') === normalized.replace(/\D/g, ''));

    if (!order) {
      setVerifiedOrder(null);
      setScannedMember(null);
      setVerificationError('Cod invalid sau comandă inexistentă. Verifică bonul și încearcă din nou.');
      setScannerLocked(false);
      return;
    }

    setVerificationError('');
    setScannedMember(null);
    setVerifiedOrder(order);
    setVerificationMethod(parsed ? 'qr' : method);
    setManualCode(String(order.pickupCode || ''));
    setScannerLocked(true);
  };

  const resetVerification = () => {
    setVerifiedOrder(null);
    setScannedMember(null);
    setMemberStampsToAdd(1);
    setMemberReceiptAmount('');
    setMemberSelectedPassportIds([]);
    setVerificationMethod(null);
    setVerificationError('');
    setManualCode('');
    setScannerLocked(false);
  };

  const passportConfiguredItems = React.useMemo(() => {
    const ids = Array.isArray(sweetPassportConfig?.productIds) ? sweetPassportConfig.productIds : [];
    const byId = new Map((products || []).map((p) => [p.id, p]));
    const snaps = new Map((sweetPassportConfig?.items || []).map((s) => [s.id, s]));
    return ids.map((id) => ({
      id,
      name: byId.get(id)?.name || snaps.get(id)?.name || 'Produs'
    }));
  }, [sweetPassportConfig, products]);

  const handleGrantMemberLoyalty = async () => {
    if (!scannedMember || savingMemberLoyalty) return;
    setSavingMemberLoyalty(true);
    try {
      const stampsForFree = Math.max(1, Number(sweetPassportConfig?.stampsForFree) || 9);
      const requiredIds = passportConfiguredItems.map((i) => i.id);

      let nextStamps = (Number(scannedMember.stamps) || 0) + Math.max(0, Number(memberStampsToAdd) || 0);
      let nextFreeRewards = Number(scannedMember.freeStampsRewards) || 0;
      let unlockedFreeStamp = false;
      if (nextStamps >= stampsForFree) {
        nextFreeRewards += Math.floor(nextStamps / stampsForFree);
        nextStamps = nextStamps % stampsForFree;
        unlockedFreeStamp = true;
      }

      const existingPassport = Array.isArray(scannedMember.passportStamps) ? scannedMember.passportStamps : [];
      const passportSet = new Set([...existingPassport, ...memberSelectedPassportIds]);
      let nextPassportStamps = Array.from(passportSet);
      let nextPassportRewards = Number(scannedMember.passportRewards) || 0;
      let nextPassportCompleted = Number(scannedMember.passportCompletedCount) || 0;
      let unlockedPassport = false;

      if (requiredIds.length > 0 && requiredIds.every((id) => passportSet.has(id))) {
        nextPassportRewards += 1;
        nextPassportCompleted += 1;
        nextPassportStamps = [];
        unlockedPassport = true;
      }

      const receiptNum = Number(String(memberReceiptAmount || '').replace(',', '.')) || 0;
      const pointsAdded = Math.max(0, Math.floor(receiptNum / 10));
      const nextVipPoints = (Number(scannedMember.vipPoints) || 0) + pointsAdded;

      await updateDoc(doc(db, 'users', scannedMember.uid), {
        stamps: nextStamps,
        freeStampsRewards: nextFreeRewards,
        vipPoints: nextVipPoints,
        passportStamps: nextPassportStamps,
        passportRewards: nextPassportRewards,
        passportCompletedCount: nextPassportCompleted,
        updatedAt: serverTimestamp()
      });

      await addDoc(collection(db, 'loyaltyTransactions'), {
        userId: scannedMember.uid,
        staffId: user?.uid || 'staff',
        staffName: user?.name || user?.email || 'Staff',
        source: 'counter_qr',
        stampsAdded: Math.max(0, Number(memberStampsToAdd) || 0),
        pointsAdded,
        receiptAmount: receiptNum,
        passportItemsAdded: memberSelectedPassportIds,
        unlockedFreeStamp,
        unlockedPassport,
        createdAt: serverTimestamp()
      });

      const congrats = [];
      if (unlockedFreeStamp) congrats.push('🎁 Clientul a deblocat A 10-A GRATIS!');
      if (unlockedPassport) congrats.push('👑 Clientul a completat Pașaportul Dulce și a câștigat premiul!');

      Alert.alert(
        'Fidelitate actualizată ✅',
        `Acordat lui ${scannedMember.name || 'Client'}: +${memberStampsToAdd} ștampile${memberSelectedPassportIds.length ? `, +${memberSelectedPassportIds.length} arome Pașaport` : ''}${pointsAdded ? `, +${pointsAdded} pct VIP` : ''}.${congrats.length ? `\n\n${congrats.join('\n')}` : ''}`
      );
      resetVerification();
    } catch (err) {
      console.error('Grant member loyalty failed:', err);
      Alert.alert('Eroare', 'Nu s-a putut actualiza fidelitatea clientului.');
    } finally {
      setSavingMemberLoyalty(false);
    }
  };

  const handleRedeemMemberReward = async (rewardKind) => {
    if (!scannedMember || savingMemberLoyalty) return;
    setSavingMemberLoyalty(true);
    try {
      const updates = { updatedAt: serverTimestamp() };
      if (rewardKind === 'free_stamp') {
        updates.freeStampsRewards = Math.max(0, (Number(scannedMember.freeStampsRewards) || 0) - 1);
      } else {
        updates.passportRewards = Math.max(0, (Number(scannedMember.passportRewards) || 0) - 1);
      }

      await updateDoc(doc(db, 'users', scannedMember.uid), updates);
      await addDoc(collection(db, 'loyaltyTransactions'), {
        userId: scannedMember.uid,
        staffId: user?.uid || 'staff',
        staffName: user?.name || user?.email || 'Staff',
        source: rewardKind === 'free_stamp' ? 'redeem_10th_free' : 'redeem_passport_reward',
        createdAt: serverTimestamp()
      });

      setScannedMember((prev) => (prev ? { ...prev, ...updates } : null));
      Alert.alert('Premiu revendicat ✅', rewardKind === 'free_stamp' ? 'A 10-a GRATIS a fost marcată ca folosită.' : 'Premiul Pașaportului Dulce a fost marcat ca folosit.');
    } catch (err) {
      console.error('Redeem reward failed:', err);
      Alert.alert('Eroare', 'Nu s-a putut revendica premiul.');
    } finally {
      setSavingMemberLoyalty(false);
    }
  };

  const completeVerifiedHandoff = () => {
    if (!verifiedOrder) return;
    const isPrepaid = ['paid', 'paid_stripe', 'paid_online'].includes(verifiedOrder.paymentStatus);
    const paymentMessage = isPrepaid
      ? 'Plata online este înregistrată. Confirmi că ai predat comanda clientului?'
      : 'Comanda nu apare plătită online. Confirmă încasarea la POS/numerar înainte de predare.';

    Alert.alert('Confirmă predarea', paymentMessage, [
      { text: 'Înapoi', style: 'cancel' },
      {
        text: isPrepaid ? 'Confirmă predarea' : 'Am încasat și predau',
        onPress: async () => {
          setUpdatingOrderId(verifiedOrder.id);
          try {
            await updateDoc(doc(db, 'orders', verifiedOrder.id), {
              status: 'completed',
              paymentStatus: isPrepaid ? verifiedOrder.paymentStatus : 'paid_at_pickup',
              completedAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
              handoff: {
                verifiedBy: user?.uid || null,
                verifiedByName: user?.name || user?.email || 'Worker Emanuela',
                method: verificationMethod || 'manual',
                pickupCode: verifiedOrder.pickupCode || '',
                verifiedAt: new Date().toISOString()
              }
            });
            Alert.alert('Predare confirmată', `Comanda #${verifiedOrder.id.slice(0, 8)} a fost finalizată.`);
            resetVerification();
          } catch (error) {
            console.error('Order handoff failed:', error);
            Alert.alert('Eroare', 'Predarea nu a putut fi salvată. Nu preda comanda până nu reîncerci.');
          } finally {
            setUpdatingOrderId(null);
          }
        }
      }
    ]);
  };

  const handleSendPush = async () => {
    if (!pushTitle.trim() || !pushBody.trim()) {
      setPushFeedback('Completează titlul și mesajul.');
      return;
    }
    setSendingPush(true);
    setPushFeedback('');
    try {
      const result = await sendAdminPush({
        title: pushTitle,
        body: pushBody,
        targetScreen: pushTarget,
        category: 'mobile_admin',
        sentBy: user?.email || user?.name || 'Mobile admin'
      });
      setPushFeedback(`Notificare înregistrată pentru ${result.recipientsCount} dispozitive.`);
      setPushTitle('');
      setPushBody('');
    } catch (error) {
      console.error('Mobile push failed:', error);
      setPushFeedback(`Trimiterea a eșuat: ${error.message}`);
    } finally {
      setSendingPush(false);
    }
  };

  const handleToggleProductStock = async (productId, currentAvailability) => {
    try {
      const newAvail = currentAvailability === 'available' ? 'out_of_stock' : 'available';
      const ref = doc(db, 'products', productId);
      await updateDoc(ref, {
        availability: newAvail,
        updatedAt: serverTimestamp()
      });
    } catch {
      Alert.alert('Eroare', 'Nu am putut actualiza stocul produsului.');
    }
  };

  const handleChangeOperatingMode = (newMode) => {
    if (newMode === 'customer') {
      setRoleModalVisible(false);
      if (onViewCustomer) onViewCustomer();
      else onClose?.();
      return;
    }
    setOperatingMode(newMode);
    setRoleModalVisible(false);
    setActiveTab(newMode === 'admin' ? 'orders' : newMode === 'kitchen' ? 'orders' : 'scan');
  };

  const handleLogout = () => {
    Alert.alert('Deconectare', 'Sigur vrei să ieși din contul de lucru?', [
      { text: 'Rămân conectat', style: 'cancel' },
      { text: 'Deconectare', style: 'destructive', onPress: logout }
    ]);
  };

  const getStatusBadge = (status) => {
    switch (status) {
      case 'preparing':
        return { label: 'În preparare', bg: '#ffedd5', text: '#c2410c', icon: 'woman-outline' };
      case 'ready':
        return { label: 'Gata / Pe drum', bg: '#e0f2fe', text: '#0369a1', icon: 'gift-outline' };
      case 'completed':
        return { label: 'Finalizată', bg: '#dcfce7', text: '#15803d', icon: 'checkmark-circle-outline' };
      case 'cancelled':
        return { label: 'Anulată', bg: '#fee2e2', text: '#b91c1c', icon: 'close-circle-outline' };
      case 'pending':
      default:
        return { label: 'În așteptare (Nouă)', bg: '#fef3c7', text: '#b45309', icon: 'time-outline' };
    }
  };

  const filteredOrders = orders.filter(order => {
    if (orderFilter === 'all') return true;
    if (orderFilter === 'pending') return order.status === 'pending';
    if (orderFilter === 'preparing') return order.status === 'preparing';
    if (orderFilter === 'ready') return order.status === 'ready' || order.status === 'in_delivery';
    if (orderFilter === 'completed') return order.status === 'completed';
    return true;
  });

  const getRoleLabel = (r) => {
    switch (r) {
      case 'admin': return '👑 Administrator';
      case 'kitchen':
      case 'bucatar': return '👩‍🍳 Bucătar / Laborator';
      case 'staff':
      case 'ospatar': return '🍽️ Staff Sală / Ospătar';
      case 'delivery': return '🛵 Curier Livrări';
      default: return '👤 Client';
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      {/* Top Bar with Role & Close */}
      <View style={[styles.header, { backgroundColor: colors.cardBg, borderColor: colors.border }]}>
        <View style={styles.headerLeft}>
          <View style={styles.roleBadgeContainer}>
            <Text style={styles.roleBadgeText}>
              {isAdmin && operatingMode !== 'admin'
                ? `👑 Admin · ${getRoleLabel(operatingMode)}`
                : getRoleLabel(userRole)}
            </Text>
          </View>
          <Text style={[styles.headerSubtitle, { color: colors.textMuted }]}>
            Panou Operațional Emanuela
          </Text>
        </View>

        <View style={styles.headerRight}>
          {onViewCustomer && (
            <TouchableOpacity
              style={[styles.customerPreviewBtn, { borderColor: colors.border }]}
              onPress={onViewCustomer}
            >
              <Ionicons name="eye-outline" size={16} color={colors.gold} />
              <Text style={[styles.switchRoleText, { color: colors.gold }]}>Client</Text>
            </TouchableOpacity>
          )}

          {isAdmin && (
            <TouchableOpacity
              style={[styles.switchRoleBtn, { borderColor: colors.border }]}
              onPress={() => setRoleModalVisible(!roleModalVisible)}
            >
              <Ionicons name="swap-horizontal" size={16} color={colors.gold} />
              <Text style={[styles.switchRoleText, { color: colors.gold }]}>Mod</Text>
            </TouchableOpacity>
          )}

          {onClose && (
            <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
              <Ionicons name="close" size={24} color={colors.text} />
            </TouchableOpacity>
          )}

          {!onClose && (
            <TouchableOpacity style={styles.logoutIconBtn} onPress={handleLogout} accessibilityLabel="Deconectare">
              <Ionicons name="log-out-outline" size={21} color="#c2415b" />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Role Switcher Drawer (if active) */}
      {isAdmin && roleModalVisible && (
        <View style={[styles.roleSwitchCard, { backgroundColor: colors.cardBg, borderColor: colors.border }]}>
          <Text style={[styles.roleSwitchTitle, { color: colors.text }]}>Alege interfața de lucru</Text>
          <Text style={[styles.roleSwitchHint, { color: colors.textMuted }]}>Rolul contului rămâne Administrator. Poți reveni oricând aici.</Text>
          <View style={styles.roleButtonsRow}>
            {[
              { id: 'admin', label: '👑 Admin' },
              { id: 'kitchen', label: '👩‍🍳 Bucătar' },
              { id: 'staff', label: '🍽️ Staff' },
              { id: 'delivery', label: '🛵 Curier' },
              { id: 'customer', label: '👤 Vezi ca client' }
            ].map(r => (
              <TouchableOpacity
                key={r.id}
                style={[
                  styles.roleChoiceBtn,
                  operatingMode === r.id && { backgroundColor: colors.gold, borderColor: colors.gold }
                ]}
                onPress={() => handleChangeOperatingMode(r.id)}
              >
                <Text style={[
                  styles.roleChoiceText,
                  { color: operatingMode === r.id ? '#fff' : colors.text }
                ]}>
                  {r.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      )}

      {/* Tab 1: Orders (KDS) */}
      {activeTab === 'orders' && (
        <View style={styles.tabContent}>
          {/* Order Status Filter Chips */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterScroll}>
            {[
              { id: 'all', label: 'Toate' },
              { id: 'pending', label: '🟡 Noi (În așteptare)' },
              { id: 'preparing', label: '👩‍🍳 În preparare' },
              { id: 'ready', label: '📦 Gata / Pe drum' },
              { id: 'completed', label: '✅ Finalizate' }
            ].map(f => (
              <TouchableOpacity
                key={f.id}
                style={[
                  styles.filterChip,
                  orderFilter === f.id && { backgroundColor: colors.gold, borderColor: colors.gold }
                ]}
                onPress={() => setOrderFilter(f.id)}
              >
                <Text style={[
                  styles.filterChipText,
                  { color: orderFilter === f.id ? '#fff' : colors.text }
                ]}>
                  {f.label}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          {/* Orders List */}
          {loadingOrders ? (
            <View style={styles.centerBox}>
              <ActivityIndicator size="large" color={colors.gold} />
              <Text style={[styles.loadingText, { color: colors.textMuted }]}>Se încarcă comenzile în timp real...</Text>
            </View>
          ) : filteredOrders.length === 0 ? (
            <View style={styles.centerBox}>
              <Ionicons name="checkmark-done-circle-outline" size={48} color={colors.textMuted} />
              <Text style={[styles.emptyOrdersTitle, { color: colors.text }]}>Nicio comandă în această categorie</Text>
              <Text style={[styles.emptyOrdersSub, { color: colors.textMuted }]}>
                Comenzile noi vor apărea automat aici în timp real.
              </Text>
            </View>
          ) : (
            <FlatList
              data={filteredOrders}
              keyExtractor={(item) => item.id}
              contentContainerStyle={{ padding: 14, paddingBottom: 40 }}
              renderItem={({ item }) => {
                const badge = getStatusBadge(item.status);
                const isDelivery = item.fulfillmentType === 'delivery' || item.deliveryType === 'delivery';
                const isUpdating = updatingOrderId === item.id;

                return (
                  <View style={[styles.orderCard, { backgroundColor: colors.cardBg, borderColor: colors.border }]}>
                    {/* Header */}
                    <View style={styles.orderCardHeader}>
                      <View style={{ flex: 1, paddingRight: 8 }}>
                        <Text style={[styles.orderCardId, { color: colors.text }]}>#{item.id.slice(0, 8)}</Text>
                        <Text style={[styles.orderClientText, { color: colors.textMuted }]}>
                          Client: <Text style={{ fontWeight: 'bold', color: colors.text }}>{item.customerName || 'Anonim'}</Text>
                          {item.customerPhone ? ` • ${item.customerPhone}` : ''}
                        </Text>
                      </View>
                      <View style={[styles.statusBadgePill, { backgroundColor: badge.bg }]}>
                        <Ionicons name={badge.icon} size={14} color={badge.text} />
                        <Text style={[styles.statusBadgeLabel, { color: badge.text }]}>{badge.label}</Text>
                      </View>
                    </View>

                    {/* Fulfillment Details */}
                    <View style={styles.fulfillmentRow}>
                      <Ionicons name={isDelivery ? "car-outline" : "storefront-outline"} size={16} color={colors.gold} />
                      <Text style={[styles.fulfillmentText, { color: colors.text }]}>
                        {isDelivery 
                          ? `Livrare: ${formatDeliveryAddress(item)}`
                          : `Ridicare din: ${item.pickupLocation?.name || item.locationName || 'Laborator Emanuela'}`
                        }
                      </Text>
                    </View>
                    {item.scheduledPickupDate ? (
                      <View style={styles.fulfillmentRow}>
                        <Ionicons name="calendar" size={16} color="#1F5C4A" />
                        <Text style={[styles.fulfillmentText, { color: '#1F5C4A', fontWeight: '800' }]}>
                          Comandă programată · {item.pickupAt}
                        </Text>
                      </View>
                    ) : null}
                    {item.isGiftSurprise && item.giftDetails ? (
                      <View style={[styles.fulfillmentRow, { alignItems: 'flex-start' }]}>
                        <Ionicons name="gift" size={16} color="#E92D79" />
                        <Text style={[styles.fulfillmentText, { color: colors.text }]}>
                          Cadou pentru {item.giftDetails.recipientName}
                          {item.giftDetails.recipientPhone ? ` · ${item.giftDetails.recipientPhone}` : ''}
                          {item.giftDetails.cardMessage ? `\nFelicitare: „${item.giftDetails.cardMessage}”` : ''}
                          {item.giftDetails.isAnonymous ? '\nDe la: anonim' : ''}
                        </Text>
                      </View>
                    ) : null}
                    {item.pickupAt && !item.scheduledPickupDate && !isDelivery && (
                      <View style={styles.fulfillmentRow}>
                        <Ionicons name="time-outline" size={16} color={colors.gold} />
                        <Text style={[styles.fulfillmentText, { color: colors.text }]}>{isDelivery ? 'Livrare solicitată' : 'Ridicare solicitată'}: {item.pickupAt}</Text>
                      </View>
                    )}

                    {/* Payment Info */}
                    <View style={styles.paymentRow}>
                      <Ionicons 
                        name={item.paymentMethod === 'card_stripe' || item.paymentStatus === 'paid_stripe' ? "card" : "cash-outline"} 
                        size={15} 
                        color={item.paymentMethod === 'card_stripe' ? '#15803d' : '#b45309'} 
                      />
                      <Text style={[styles.paymentText, { color: item.paymentMethod === 'card_stripe' ? '#15803d' : '#b45309' }]}>
                        {item.paymentMethod === 'card_stripe' || item.paymentStatus === 'paid_stripe'
                          ? 'Plătit Online (Stripe) 💳'
                          : 'Plată la primire (Numerar / POS) 💵'}
                      </Text>
                    </View>
                    {Number(item.discountAmount) > 0 && (
                      <View style={styles.fulfillmentRow}>
                        <Ionicons name="pricetag-outline" size={16} color="#15803d" />
                        <Text style={[styles.fulfillmentText, { color: '#15803d' }]}>
                          {item.promotionTitle || item.promotionCode || 'Promoție'}: -{Number(item.discountAmount).toFixed(2)} RON
                        </Text>
                      </View>
                    )}

                    {/* Notes if any */}
                    {item.notes && (
                      <View style={styles.notesBox}>
                        <Text style={styles.notesLabel}>⚠️ Mențiuni client:</Text>
                        <Text style={styles.notesText}>{item.notes}</Text>
                      </View>
                    )}

                    {/* Items List */}
                    <View style={styles.itemsBox}>
                      <Text style={[styles.itemsHeading, { color: colors.textMuted }]}>PRODUSE DE PREGĂTIT:</Text>
                      {(item.items || []).map((it, idx) => (
                        <View key={idx} style={styles.itemRow}>
                          <View style={styles.itemQtyBadge}>
                            <Text style={styles.itemQtyText}>{it.quantity}x</Text>
                          </View>
                          <Text style={[styles.itemName, { color: colors.text }]}>{it.name}</Text>
                          <Text style={[styles.itemPrice, { color: colors.textMuted }]}>
                            {(Number(it.price) * Number(it.quantity)).toFixed(2)} RON
                          </Text>
                        </View>
                      ))}
                    </View>

                    {/* Total */}
                    <View style={styles.totalRow}>
                      <Text style={[styles.totalLabel, { color: colors.textMuted }]}>Total Comandă:</Text>
                      <Text style={[styles.totalValue, { color: colors.gold }]}>
                        {Number(item.total || 0).toFixed(2)} RON
                      </Text>
                    </View>

                    {/* Action Buttons for Kitchen / Staff */}
                    <View style={styles.actionsRow}>
                      {isUpdating ? (
                        <ActivityIndicator size="small" color={colors.gold} style={{ padding: 10 }} />
                      ) : (
                        <>
                          {item.status === 'pending' && (
                            <TouchableOpacity
                              style={[styles.actionBtn, styles.actionBtnPreparing]}
                              onPress={() => handleStatusChange(item.id, 'preparing')}
                            >
                              <Ionicons name="woman" size={16} color="#fff" />
                              <Text style={styles.actionBtnText}>Începe Prepararea</Text>
                            </TouchableOpacity>
                          )}

                          {item.status === 'preparing' && (
                            <TouchableOpacity
                              style={[styles.actionBtn, styles.actionBtnReady]}
                              onPress={() => handleStatusChange(item.id, 'ready')}
                            >
                              <Ionicons name="gift" size={16} color="#fff" />
                              <Text style={styles.actionBtnText}>Gata de Ridicare / Pe Drum</Text>
                            </TouchableOpacity>
                          )}

                          {(item.status === 'ready' || item.status === 'in_delivery') && (
                            <TouchableOpacity
                              style={[styles.actionBtn, styles.actionBtnComplete]}
                              onPress={() => (isDelivery ? confirmDelivered(item) : openHandoff(item))}
                            >
                              <Ionicons name={isDelivery ? 'checkmark-circle' : 'qr-code'} size={16} color="#fff" />
                              <Text style={styles.actionBtnText}>{isDelivery ? 'Marchează livrată' : 'Predă clientului'}</Text>
                            </TouchableOpacity>
                          )}

                          {item.status !== 'completed' && item.status !== 'cancelled' && (
                            <TouchableOpacity
                              style={styles.cancelBtn}
                              onPress={() => handleCancelOrder(item.id)}
                            >
                              <Ionicons name="close" size={18} color="#ef4444" />
                            </TouchableOpacity>
                          )}
                        </>
                      )}
                    </View>
                  </View>
                );
              }}
            />
          )}
        </View>
      )}

      {activeTab === 'golden' && (
        <ScrollView keyboardShouldPersistTaps="handled">
          <GoldenTicketStaffPanel campaign={seasonalCampaign} colors={colors} user={user} isAdmin={isAdmin} />
        </ScrollView>
      )}

      {activeTab === 'scan' && (
        <ScrollView contentContainerStyle={styles.scanContent} keyboardShouldPersistTaps="handled">
          <View style={styles.scanIntro}>
            <View style={styles.scanIntroIcon}><Ionicons name="qr-code" size={25} color="#E92D79" /></View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.scanTitle, { color: colors.text }]}>Scanează Comandă sau Client</Text>
              <Text style={[styles.scanSubtitle, { color: colors.textMuted }]}>Scanează QR-ul comenzii (predare) sau QR-ul de membru (ștampile & Pașaport Dulce la casă).</Text>
            </View>
          </View>

          {scannedMember && (
            <View style={[styles.manualCodeCard, { backgroundColor: colors.cardBg, borderColor: '#E92D79', borderWidth: 1.5, marginBottom: 16 }]}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <View>
                  <Text style={{ fontSize: 17, fontWeight: '800', color: colors.text }}>
                    👤 {scannedMember.name || scannedMember.email || 'Client Emanuela'}
                  </Text>
                  <Text style={{ fontSize: 12, color: colors.textMuted }}>
                    Ștampile: {Number(scannedMember.stamps) || 0}/{Number(sweetPassportConfig?.stampsForFree) || 9} · Puncte VIP: {Number(scannedMember.vipPoints) || 0}
                  </Text>
                </View>
                <TouchableOpacity onPress={resetVerification} style={{ padding: 6 }}>
                  <Ionicons name="close-circle" size={26} color={colors.textMuted} />
                </TouchableOpacity>
              </View>

              {(Number(scannedMember.freeStampsRewards) || 0) > 0 && (
                <TouchableOpacity
                  style={{ backgroundColor: '#10b981', borderRadius: 10, padding: 12, marginBottom: 10, alignItems: 'center' }}
                  onPress={() => handleRedeemMemberReward('free_stamp')}
                  disabled={savingMemberLoyalty}
                >
                  <Text style={{ color: '#fff', fontWeight: '800', fontSize: 14 }}>
                    🎁 Revendică A 10-a GRATIS ({scannedMember.freeStampsRewards} disp.)
                  </Text>
                </TouchableOpacity>
              )}

              {(Number(scannedMember.passportRewards) || 0) > 0 && (
                <TouchableOpacity
                  style={{ backgroundColor: '#f59e0b', borderRadius: 10, padding: 12, marginBottom: 10, alignItems: 'center' }}
                  onPress={() => handleRedeemMemberReward('passport')}
                  disabled={savingMemberLoyalty}
                >
                  <Text style={{ color: '#fff', fontWeight: '800', fontSize: 14 }}>
                    👑 Revendică Premiu Pașaport Complet ({scannedMember.passportRewards} disp.)
                  </Text>
                </TouchableOpacity>
              )}

              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 6, marginBottom: 12 }}>
                <Text style={{ fontWeight: '700', color: colors.text }}>☕ Ștampile de acordat (a 10-a gratis):</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <TouchableOpacity
                    style={{ width: 32, height: 32, borderRadius: 8, backgroundColor: colors.inputBg, alignItems: 'center', justifyContent: 'center' }}
                    onPress={() => setMemberStampsToAdd((v) => Math.max(0, v - 1))}
                  >
                    <Text style={{ fontSize: 18, fontWeight: '800', color: colors.text }}>−</Text>
                  </TouchableOpacity>
                  <Text style={{ fontSize: 16, fontWeight: '800', color: colors.text }}>{memberStampsToAdd}</Text>
                  <TouchableOpacity
                    style={{ width: 32, height: 32, borderRadius: 8, backgroundColor: colors.inputBg, alignItems: 'center', justifyContent: 'center' }}
                    onPress={() => setMemberStampsToAdd((v) => Math.min(20, v + 1))}
                  >
                    <Text style={{ fontSize: 18, fontWeight: '800', color: colors.text }}>+</Text>
                  </TouchableOpacity>
                </View>
              </View>

              {passportConfiguredItems.length > 0 && (
                <View style={{ marginBottom: 12 }}>
                  <Text style={{ fontWeight: '700', color: colors.text, marginBottom: 6 }}>
                    🛂 Bifează produsele cumpărate din Pașaportul Dulce:
                  </Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                    {passportConfiguredItems.map((item) => {
                      const alreadyHas = Array.isArray(scannedMember.passportStamps) && scannedMember.passportStamps.includes(item.id);
                      const isPicked = memberSelectedPassportIds.includes(item.id);
                      return (
                        <TouchableOpacity
                          key={item.id}
                          disabled={alreadyHas}
                          onPress={() =>
                            setMemberSelectedPassportIds((prev) =>
                              prev.includes(item.id) ? prev.filter((x) => x !== item.id) : [...prev, item.id]
                            )
                          }
                          style={{
                            paddingHorizontal: 10,
                            paddingVertical: 7,
                            borderRadius: 8,
                            borderWidth: 1,
                            borderColor: alreadyHas ? '#10b981' : isPicked ? '#E92D79' : colors.border,
                            backgroundColor: alreadyHas ? '#ecfdf5' : isPicked ? '#fdf2f8' : colors.inputBg
                          }}
                        >
                          <Text style={{ fontSize: 12, fontWeight: '700', color: alreadyHas ? '#047857' : isPicked ? '#E92D79' : colors.text }}>
                            {alreadyHas ? '✓ ' : isPicked ? '+ ' : ''}{item.name}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>
              )}

              <TextInput
                value={memberReceiptAmount}
                onChangeText={setMemberReceiptAmount}
                placeholder="Sumă bon RON (opțional, pentru puncte VIP)"
                placeholderTextColor={colors.textMuted}
                keyboardType="decimal-pad"
                style={[styles.manualCodeInput, { color: colors.text, borderColor: colors.border, backgroundColor: colors.inputBg, marginBottom: 12, width: '100%' }]}
              />

              <TouchableOpacity
                style={[styles.verifyButton, { width: '100%', paddingVertical: 13 }]}
                onPress={handleGrantMemberLoyalty}
                disabled={savingMemberLoyalty}
              >
                <Text style={{ color: '#fff', fontWeight: '800', fontSize: 15 }}>
                  {savingMemberLoyalty ? 'Se salvează...' : '✅ Confirmă & Acordă Clientului'}
                </Text>
              </TouchableOpacity>
            </View>
          )}

          {!verifiedOrder && !scannedMember && (
            <>
              {!cameraPermission?.granted ? (
                <TouchableOpacity style={styles.cameraPermissionCard} onPress={requestCameraPermission}>
                  <Ionicons name="camera-outline" size={34} color="#E92D79" />
                  <Text style={styles.cameraPermissionTitle}>Activează camera</Text>
                  <Text style={styles.cameraPermissionText}>Camera este folosită exclusiv pentru scanarea codului QR al comenzii.</Text>
                </TouchableOpacity>
              ) : (
                <View style={styles.cameraFrame}>
                  <CameraView
                    style={StyleSheet.absoluteFill}
                    facing="back"
                    barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
                    onBarcodeScanned={scannerLocked ? undefined : ({ data }) => {
                      setScannerLocked(true);
                      verifyPickupReference(data, 'qr');
                    }}
                  />
                  <View style={styles.scanGuide} />
                  <View style={styles.cameraCaption}><Text style={styles.cameraCaptionText}>Încadrează QR-ul în chenar</Text></View>
                </View>
              )}

              <View style={[styles.manualCodeCard, { backgroundColor: colors.cardBg, borderColor: colors.border }]}>
                <Text style={[styles.manualCodeLabel, { color: colors.text }]}>Sau introdu codul de ridicare</Text>
                <View style={styles.manualCodeRow}>
                  <TextInput
                    value={manualCode}
                    onChangeText={(value) => setManualCode(value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="000000"
                    placeholderTextColor={colors.textMuted}
                    keyboardType="number-pad"
                    maxLength={6}
                    style={[styles.manualCodeInput, { color: colors.text, borderColor: colors.border, backgroundColor: colors.inputBg }]}
                  />
                  <TouchableOpacity
                    style={[styles.verifyButton, manualCode.length !== 6 && styles.disabledButton]}
                    disabled={manualCode.length !== 6}
                    onPress={() => verifyPickupReference(manualCode, 'manual')}
                  >
                    <Text style={styles.verifyButtonText}>Verifică</Text>
                  </TouchableOpacity>
                </View>
                {!!verificationError && <Text style={styles.verificationError}>{verificationError}</Text>}
              </View>
            </>
          )}

          {verifiedOrder && (
            <View style={[styles.verifiedCard, { backgroundColor: colors.cardBg, borderColor: colors.border }]}>
              <View style={styles.verifiedHeader}>
                <View style={styles.verifiedCheck}><Ionicons name="checkmark" size={25} color="#fff" /></View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.verifiedEyebrow}>COMANDĂ IDENTIFICATĂ</Text>
                  <Text style={[styles.verifiedTitle, { color: colors.text }]}>#{verifiedOrder.id.slice(0, 8)}</Text>
                </View>
                <TouchableOpacity onPress={resetVerification}><Ionicons name="close" size={24} color={colors.textMuted} /></TouchableOpacity>
              </View>

              <View style={styles.verifiedGrid}>
                <View><Text style={styles.verifiedLabel}>Client</Text><Text style={[styles.verifiedValue, { color: colors.text }]}>{verifiedOrder.customerName || 'Nespecificat'}</Text></View>
                <View><Text style={styles.verifiedLabel}>Cod</Text><Text style={[styles.verifiedValue, { color: colors.text }]}>{verifiedOrder.pickupCode}</Text></View>
                <View><Text style={styles.verifiedLabel}>Locație</Text><Text style={[styles.verifiedValue, { color: colors.text }]}>{verifiedOrder.locationName || verifiedOrder.pickupLocation?.name || 'Emanuela'}</Text></View>
                <View><Text style={styles.verifiedLabel}>Total</Text><Text style={[styles.verifiedValue, { color: colors.text }]}>{Number(verifiedOrder.total || 0).toFixed(2)} RON</Text></View>
              </View>

              <View style={[styles.paymentVerification, ['paid', 'paid_stripe', 'paid_online'].includes(verifiedOrder.paymentStatus) ? styles.paymentVerified : styles.paymentPending]}>
                <Ionicons name={['paid', 'paid_stripe', 'paid_online'].includes(verifiedOrder.paymentStatus) ? 'shield-checkmark' : 'cash-outline'} size={20} color={['paid', 'paid_stripe', 'paid_online'].includes(verifiedOrder.paymentStatus) ? '#15803d' : '#b45309'} />
                <Text style={['paid', 'paid_stripe', 'paid_online'].includes(verifiedOrder.paymentStatus) ? styles.paymentVerifiedText : styles.paymentPendingText}>
                  {['paid', 'paid_stripe', 'paid_online'].includes(verifiedOrder.paymentStatus) ? 'Plată online înregistrată' : 'Necesită încasare la ridicare'}
                </Text>
              </View>

              <Text style={[styles.verifiedItemsTitle, { color: colors.textMuted }]}>VERIFICĂ PRODUSELE</Text>
              {(verifiedOrder.items || []).map((item, index) => (
                <View key={`${item.productId || item.name}-${index}`} style={styles.verifiedItemRow}>
                  <Text style={styles.verifiedQty}>{item.quantity}x</Text>
                  <Text style={[styles.verifiedItemName, { color: colors.text }]}>{item.name}</Text>
                </View>
              ))}

              {verifiedOrder.status === 'completed' ? (
                <View style={styles.alreadyCompleted}><Text style={styles.alreadyCompletedText}>Această comandă a fost deja predată.</Text></View>
              ) : (
                <TouchableOpacity
                  style={[styles.handoffButton, verifiedOrder.status !== 'ready' && styles.handoffWarning]}
                  onPress={completeVerifiedHandoff}
                  disabled={updatingOrderId === verifiedOrder.id}
                >
                  {updatingOrderId === verifiedOrder.id ? <ActivityIndicator color="#fff" /> : <>
                    <Ionicons name="bag-check" size={20} color="#fff" />
                    <Text style={styles.handoffButtonText}>{verifiedOrder.status === 'ready' ? 'Confirmă predarea' : 'Predare înainte de status „gata”'}</Text>
                  </>}
                </TouchableOpacity>
              )}
            </View>
          )}
        </ScrollView>
      )}

      {isAdmin && activeTab === 'push' && (
        <ScrollView contentContainerStyle={styles.pushContent} keyboardShouldPersistTaps="handled">
          <Text style={[styles.pushTitle, { color: colors.text }]}>Trimite notificare</Text>
          <Text style={[styles.pushSubtitle, { color: colors.textMuted }]}>Mesajul ajunge pe telefoanele care au acordat permisiunea pentru notificări.</Text>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pushTemplates}>
            {[
              { label: '⚡ Happy Hour', title: 'Happy Hour la Emanuela', body: 'Reducerea este activă acum. Deschide aplicația și vezi bunătățile disponibile!', target: 'Offers' },
              { label: '🛍️ Ridicare', title: 'Comanda ta te așteaptă', body: 'Comanda este pregătită și poate fi ridicată din locația selectată.', target: 'OrderPickup' },
              { label: '🍰 Noutate', title: 'O bunătate nouă în meniu', body: 'Descoperă cel mai nou desert pregătit în laboratorul Emanuela.', target: 'Menu' }
            ].map((template) => (
              <TouchableOpacity key={template.label} style={styles.pushTemplate} onPress={() => {
                setPushTitle(template.title);
                setPushBody(template.body);
                setPushTarget(template.target);
              }}><Text style={styles.pushTemplateText}>{template.label}</Text></TouchableOpacity>
            ))}
          </ScrollView>

          <View style={[styles.pushForm, { backgroundColor: colors.cardBg, borderColor: colors.border }]}>
            <Text style={[styles.pushFieldLabel, { color: colors.text }]}>Titlu</Text>
            <TextInput value={pushTitle} onChangeText={setPushTitle} maxLength={70} placeholder="Titlul notificării" placeholderTextColor={colors.textMuted} style={[styles.pushInput, { color: colors.text, borderColor: colors.border, backgroundColor: colors.inputBg }]} />
            <Text style={[styles.pushCounter, { color: colors.textMuted }]}>{pushTitle.length}/70</Text>

            <Text style={[styles.pushFieldLabel, { color: colors.text }]}>Mesaj</Text>
            <TextInput value={pushBody} onChangeText={setPushBody} maxLength={180} multiline placeholder="Mesaj scurt și clar" placeholderTextColor={colors.textMuted} style={[styles.pushInput, styles.pushTextArea, { color: colors.text, borderColor: colors.border, backgroundColor: colors.inputBg }]} />
            <Text style={[styles.pushCounter, { color: colors.textMuted }]}>{pushBody.length}/180</Text>

            <Text style={[styles.pushFieldLabel, { color: colors.text }]}>Deschide ecranul</Text>
            <View style={styles.pushTargets}>
              {[['Offers', 'Oferte'], ['Menu', 'Meniu'], ['OrderPickup', 'Comandă'], ['Profile', 'Profil']].map(([value, label]) => (
                <TouchableOpacity key={value} style={[styles.pushTarget, pushTarget === value && styles.pushTargetActive]} onPress={() => setPushTarget(value)}>
                  <Text style={[styles.pushTargetText, pushTarget === value && styles.pushTargetTextActive]}>{label}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <View style={styles.pushPreview}>
              <View style={styles.pushPreviewTop}><Text style={styles.pushAppName}>LABORATOR EMANUELA</Text><Text style={styles.pushNow}>acum</Text></View>
              <Text style={styles.pushPreviewTitle}>{pushTitle || 'Titlul notificării'}</Text>
              <Text style={styles.pushPreviewBody}>{pushBody || 'Mesajul va apărea aici înainte de trimitere.'}</Text>
            </View>

            {!!pushFeedback && <Text style={styles.pushFeedback}>{pushFeedback}</Text>}
            <TouchableOpacity style={[styles.sendPushButton, sendingPush && styles.disabledButton]} disabled={sendingPush} onPress={handleSendPush}>
              {sendingPush ? <ActivityIndicator color="#fff" /> : <><Ionicons name="send" size={18} color="#fff" /><Text style={styles.sendPushText}>Trimite către toate dispozitivele</Text></>}
            </TouchableOpacity>
          </View>
        </ScrollView>
      )}

      {/* Tab 2: Stock & Display Case */}
      {activeTab === 'stock' && (
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 50 }}>
          <Text style={[styles.stockTitle, { color: colors.text }]}>Gestionare Disponibilitate Vitrină</Text>
          <Text style={[styles.stockSubtitle, { color: colors.textMuted }]}>
            Apasă pe un produs pentru a-l marca rapid ca În Stoc sau Epuizat Temporar în aplicație și site.
          </Text>

          {products.map(p => {
            const isAvail = p.availability !== 'out_of_stock';
            return (
              <View key={p.id} style={[styles.stockCard, { backgroundColor: colors.cardBg, borderColor: colors.border }]}>
                <View style={styles.stockCardLeft}>
                  <Text style={[styles.productNameStock, { color: colors.text }]}>{p.name}</Text>
                  <Text style={[styles.productMetaStock, { color: colors.textMuted }]}>
                    {p.price} RON • {p.weight || p.unit || 'buc'}
                  </Text>
                </View>

                <TouchableOpacity
                  style={[
                    styles.stockToggleBtn,
                    { backgroundColor: isAvail ? '#dcfce7' : '#fee2e2', borderColor: isAvail ? '#15803d' : '#b91c1c' }
                  ]}
                  onPress={() => handleToggleProductStock(p.id, p.availability)}
                >
                  <Ionicons 
                    name={isAvail ? "checkmark-circle" : "alert-circle"} 
                    size={16} 
                    color={isAvail ? '#15803d' : '#b91c1c'} 
                  />
                  <Text style={[styles.stockToggleText, { color: isAvail ? '#15803d' : '#b91c1c' }]}>
                    {isAvail ? 'În Stoc Vitrină' : 'Epuizat Temporar'}
                  </Text>
                </TouchableOpacity>
              </View>
            );
          })}
        </ScrollView>
      )}
      {/* Main Tabs: bara de jos, ca în aplicația clientului (mai la îndemână cu o mână) */}
      <View
        style={[
          styles.bottomBar,
          { backgroundColor: colors.cardBg, borderColor: colors.border, paddingBottom: Math.max(insets.bottom, 8) }
        ]}
      >
        {[
          { id: 'orders', icon: 'restaurant', label: 'Comenzi', badge: orders.filter(o => o.status === 'pending' || o.status === 'preparing').length },
          { id: 'scan', icon: 'qr-code', label: 'Scanează' },
          { id: 'stock', icon: 'cube', label: 'Vitrină' },
          ...(isGoldenTicketOn(seasonalCampaign) ? [{ id: 'golden', icon: 'ticket', label: 'Ticket' }] : []),
          ...(isAdmin ? [{ id: 'push', icon: 'notifications', label: 'Push' }] : [])
        ].map((tab) => {
          const active = activeTab === tab.id;
          return (
            <TouchableOpacity
              key={tab.id}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              style={styles.bottomTab}
              onPress={() => setActiveTab(tab.id)}
            >
              <View>
                <Ionicons name={active ? tab.icon : `${tab.icon}-outline`} size={22} color={active ? colors.gold : colors.textMuted} />
                {tab.badge ? (
                  <View style={styles.bottomBadge}><Text style={styles.bottomBadgeText}>{tab.badge}</Text></View>
                ) : null}
              </View>
              <Text style={[styles.bottomTabText, { color: active ? colors.gold : colors.textMuted }]}>{tab.label}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <Modal visible={Boolean(handoffOrder)} transparent animationType="fade" onRequestClose={closeHandoff}>
        <View style={handoffStyles.backdrop}>
          <View style={[handoffStyles.sheet, { backgroundColor: colors.cardBg }]}>
            <Text style={handoffStyles.eyebrow}>PREDARE COMANDĂ</Text>
            <Text style={[handoffStyles.title, { color: colors.text }]}>
              {handoffOrder?.customerName || 'Client'} · #{handoffOrder?.id?.slice(0, 8)}
            </Text>
            <Text style={[handoffStyles.items, { color: colors.textMuted }]}>
              {(handoffOrder?.items || []).map((i) => `${i.quantity}× ${i.name}`).join(', ')} · {Number(handoffOrder?.total || 0).toFixed(2)} RON
            </Text>
            <Text style={[handoffStyles.label, { color: colors.text }]}>Cere clientului codul de ridicare (6 cifre)</Text>
            <TextInput
              value={handoffCode}
              onChangeText={(v) => { setHandoffCode(v.replace(/\D/g, '').slice(0, 6)); setHandoffError(''); }}
              keyboardType="number-pad"
              maxLength={6}
              placeholder="••••••"
              placeholderTextColor={colors.textMuted}
              style={[handoffStyles.codeInput, { color: colors.text, borderColor: handoffError ? '#ef4444' : colors.border }]}
              accessibilityLabel="Codul de ridicare al clientului"
            />
            {!!handoffError && <Text style={handoffStyles.error}>{handoffError}</Text>}
            <TouchableOpacity
              style={[handoffStyles.primary, handoffCode.length !== 6 && { opacity: 0.45 }]}
              disabled={handoffCode.length !== 6}
              onPress={confirmHandoffWithCode}
            >
              <Ionicons name="bag-check" size={18} color="#fff" />
              <Text style={handoffStyles.primaryText}>Verifică și predă</Text>
            </TouchableOpacity>
            <TouchableOpacity style={handoffStyles.secondary} onPress={() => { closeHandoff(); setActiveTab('scan'); }}>
              <Ionicons name="scan" size={18} color="#E92D79" />
              <Text style={handoffStyles.secondaryText}>Scanează QR-ul clientului</Text>
            </TouchableOpacity>
            <View style={handoffStyles.row}>
              <TouchableOpacity style={handoffStyles.link} onPress={handoffWithoutCode}>
                <Text style={[handoffStyles.linkText, { color: colors.textMuted }]}>Clientul nu are codul</Text>
              </TouchableOpacity>
              <TouchableOpacity style={handoffStyles.link} onPress={closeHandoff}>
                <Text style={[handoffStyles.linkText, { color: colors.textMuted }]}>Renunță</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const handoffStyles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(20,10,14,0.55)', justifyContent: 'center', padding: 20 },
  sheet: { borderRadius: 22, padding: 20 },
  eyebrow: { color: '#E92D79', fontSize: 12, fontWeight: '800', letterSpacing: 1 },
  title: { fontSize: 19, fontWeight: '800', marginTop: 4 },
  items: { fontSize: 13.5, marginTop: 4, lineHeight: 19 },
  label: { fontSize: 14, fontWeight: '700', marginTop: 16, marginBottom: 8 },
  codeInput: { borderWidth: 1.5, borderRadius: 14, paddingVertical: 12, fontSize: 28, fontWeight: '800', letterSpacing: 10, textAlign: 'center' },
  error: { color: '#ef4444', fontSize: 13, marginTop: 8, lineHeight: 18 },
  primary: { marginTop: 14, minHeight: 48, borderRadius: 999, backgroundColor: '#15803d', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  primaryText: { color: '#fff', fontSize: 16, fontWeight: '800' },
  secondary: { marginTop: 10, minHeight: 46, borderRadius: 999, borderWidth: 1.5, borderColor: '#E92D79', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  secondaryText: { color: '#E92D79', fontSize: 15, fontWeight: '800' },
  row: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 10 },
  link: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 6 },
  linkText: { fontSize: 14, fontWeight: '700', textDecorationLine: 'underline' },
});

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 16,
    borderBottomWidth: 1,
  },
  headerLeft: {
    flex: 1,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  roleBadgeContainer: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(233, 45, 121, 0.12)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
  },
  roleBadgeText: {
    color: '#E92D79',
    fontWeight: 'bold',
    fontSize: 12,
  },
  headerSubtitle: {
    fontSize: 11,
    marginTop: 2,
  },
  switchRoleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 12,
  },
  customerPreviewBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 12,
  },
  logoutIconBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fff1f2',
  },
  switchRoleText: {
    fontSize: 12,
    fontWeight: 'bold',
  },
  closeBtn: {
    padding: 6,
  },
  roleSwitchCard: {
    marginHorizontal: 14,
    marginTop: 12,
    marginBottom: 8,
    padding: 16,
    borderRadius: 18,
    borderWidth: 1,
  },
  roleSwitchTitle: {
    fontSize: 15,
    fontWeight: 'bold',
    marginBottom: 3,
  },
  roleSwitchHint: {
    fontSize: 11,
    lineHeight: 16,
    marginBottom: 12,
  },
  roleButtonsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  roleChoiceBtn: {
    borderWidth: 1,
    borderColor: '#ccc',
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 12,
  },
  roleChoiceText: {
    fontSize: 12,
    fontWeight: '600',
  },
  bottomBar: {
    flexDirection: 'row',
    borderTopWidth: 1,
    paddingTop: 8,
  },
  bottomTab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    paddingVertical: 2,
  },
  bottomTabText: {
    fontSize: 11,
    fontWeight: '700',
  },
  bottomBadge: {
    position: 'absolute',
    top: -5,
    right: -10,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    paddingHorizontal: 4,
    backgroundColor: '#E92D79',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottomBadgeText: {
    color: '#fff',
    fontSize: 10,
    fontWeight: '800',
  },
  tabBar: {
    borderBottomWidth: 1,
    flexGrow: 0,
  },
  tabBarContent: {
    minWidth: '100%',
  },
  tabBtn: {
    minWidth: 92,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
  },
  tabBtnActive: {
    borderBottomWidth: 2,
    borderBottomColor: '#E92D79',
  },
  tabBtnText: {
    fontSize: 13,
    fontWeight: 'bold',
  },
  tabContent: {
    flex: 1,
  },
  filterScroll: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    maxHeight: 52,
  },
  filterChip: {
    borderWidth: 1,
    borderColor: '#e0e0e0',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    marginRight: 8,
    alignSelf: 'center',
  },
  filterChipText: {
    fontSize: 12,
    fontWeight: '600',
  },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 30,
  },
  loadingText: {
    marginTop: 10,
    fontSize: 13,
  },
  emptyOrdersTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    marginTop: 12,
  },
  emptyOrdersSub: {
    fontSize: 12,
    marginTop: 4,
    textAlign: 'center',
  },
  orderCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    marginBottom: 14,
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  orderCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  orderCardId: {
    fontSize: 16,
    fontWeight: 'bold',
  },
  orderClientText: {
    fontSize: 12,
    marginTop: 2,
  },
  statusBadgePill: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  statusBadgeLabel: {
    fontSize: 11,
    fontWeight: 'bold',
  },
  fulfillmentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 8,
  },
  fulfillmentText: {
    fontSize: 12,
    fontWeight: '500',
  },
  paymentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
  },
  paymentText: {
    fontSize: 11,
    fontWeight: 'bold',
  },
  notesBox: {
    backgroundColor: '#fef9c3',
    borderLeftWidth: 3,
    borderLeftColor: '#facc15',
    padding: 8,
    borderRadius: 6,
    marginTop: 8,
  },
  notesLabel: {
    fontSize: 11,
    fontWeight: 'bold',
    color: '#854d0e',
  },
  notesText: {
    fontSize: 12,
    color: '#854d0e',
    fontStyle: 'italic',
    marginTop: 2,
  },
  itemsBox: {
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#f0f0f0',
  },
  itemsHeading: {
    fontSize: 10,
    fontWeight: 'bold',
    letterSpacing: 0.5,
    marginBottom: 6,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 3,
  },
  itemQtyBadge: {
    backgroundColor: 'rgba(233, 45, 121, 0.12)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    marginRight: 8,
  },
  itemQtyText: {
    color: '#E92D79',
    fontWeight: 'bold',
    fontSize: 12,
  },
  itemName: {
    flex: 1,
    fontSize: 13,
    fontWeight: '500',
  },
  itemPrice: {
    fontSize: 12,
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#f0f0f0',
  },
  totalLabel: {
    fontSize: 12,
  },
  totalValue: {
    fontSize: 16,
    fontWeight: 'bold',
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
  },
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 8,
  },
  actionBtnPreparing: {
    backgroundColor: '#ea580c',
  },
  actionBtnReady: {
    backgroundColor: '#0284c7',
  },
  actionBtnComplete: {
    backgroundColor: '#16a34a',
  },
  actionBtnText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 13,
  },
  cancelBtn: {
    padding: 8,
    borderWidth: 1,
    borderColor: '#fca5a5',
    borderRadius: 8,
    backgroundColor: '#fef2f2',
  },
  stockTitle: {
    fontSize: 16,
    fontWeight: 'bold',
  },
  stockSubtitle: {
    fontSize: 12,
    marginTop: 4,
    marginBottom: 16,
  },
  stockCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 10,
  },
  stockCardLeft: {
    flex: 1,
  },
  productNameStock: {
    fontSize: 14,
    fontWeight: 'bold',
  },
  productMetaStock: {
    fontSize: 11,
    marginTop: 2,
  },
  stockToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
  },
  stockToggleText: {
    fontSize: 11,
    fontWeight: 'bold',
  },
  scanContent: {
    padding: 16,
    paddingBottom: 50,
  },
  scanIntro: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 14,
  },
  scanIntroIcon: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: '#fdf0f4',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scanTitle: {
    fontSize: 18,
    fontWeight: '800',
  },
  scanSubtitle: {
    fontSize: 12,
    lineHeight: 17,
    marginTop: 2,
  },
  cameraPermissionCard: {
    height: 240,
    borderRadius: 20,
    backgroundColor: '#fdf0f4',
    borderWidth: 1,
    borderColor: '#f3c5d7',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 30,
  },
  cameraPermissionTitle: {
    color: '#28191D',
    fontSize: 16,
    fontWeight: '800',
    marginTop: 10,
  },
  cameraPermissionText: {
    color: '#7c6060',
    fontSize: 12,
    lineHeight: 17,
    textAlign: 'center',
    marginTop: 5,
  },
  cameraFrame: {
    height: 270,
    borderRadius: 22,
    overflow: 'hidden',
    backgroundColor: '#1a0e12',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scanGuide: {
    width: 180,
    height: 180,
    borderRadius: 22,
    borderWidth: 3,
    borderColor: '#fff',
    backgroundColor: 'transparent',
  },
  cameraCaption: {
    position: 'absolute',
    bottom: 14,
    backgroundColor: 'rgba(0,0,0,0.62)',
    borderRadius: 99,
    paddingHorizontal: 13,
    paddingVertical: 7,
  },
  cameraCaptionText: {
    color: '#fff',
    fontSize: 11,
    fontWeight: '700',
  },
  manualCodeCard: {
    borderWidth: 1,
    borderRadius: 18,
    padding: 14,
    marginTop: 14,
  },
  manualCodeLabel: {
    fontSize: 12,
    fontWeight: '800',
    marginBottom: 8,
  },
  manualCodeRow: {
    flexDirection: 'row',
    gap: 8,
  },
  manualCodeInput: {
    flex: 1,
    minWidth: 0,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: 5,
  },
  verifyButton: {
    backgroundColor: '#E92D79',
    borderRadius: 12,
    flexShrink: 0,
    paddingHorizontal: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  verifyButtonText: {
    color: '#fff',
    fontWeight: '800',
  },
  disabledButton: {
    opacity: 0.48,
  },
  verificationError: {
    color: '#b42318',
    fontSize: 12,
    lineHeight: 17,
    marginTop: 9,
  },
  verifiedCard: {
    borderWidth: 1,
    borderRadius: 22,
    padding: 16,
  },
  verifiedHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingBottom: 13,
    borderBottomWidth: 1,
    borderBottomColor: '#f0e0e8',
  },
  verifiedCheck: {
    width: 45,
    height: 45,
    borderRadius: 14,
    backgroundColor: '#15803d',
    alignItems: 'center',
    justifyContent: 'center',
  },
  verifiedEyebrow: {
    color: '#15803d',
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 1.2,
  },
  verifiedTitle: {
    fontSize: 19,
    fontWeight: '900',
    marginTop: 2,
  },
  verifiedGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    paddingVertical: 14,
  },
  verifiedLabel: {
    color: '#9a8189',
    fontSize: 9,
    fontWeight: '800',
    textTransform: 'uppercase',
  },
  verifiedValue: {
    width: 145,
    fontSize: 12,
    fontWeight: '700',
    marginTop: 2,
  },
  paymentVerification: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 11,
    borderRadius: 12,
  },
  paymentVerified: {
    backgroundColor: '#dcfce7',
  },
  paymentPending: {
    backgroundColor: '#fef3c7',
  },
  paymentVerifiedText: {
    color: '#15803d',
    fontSize: 12,
    fontWeight: '800',
  },
  paymentPendingText: {
    color: '#b45309',
    fontSize: 12,
    fontWeight: '800',
  },
  verifiedItemsTitle: {
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 1,
    marginTop: 16,
    marginBottom: 6,
  },
  verifiedItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#f7edf1',
  },
  verifiedQty: {
    color: '#E92D79',
    fontWeight: '900',
    width: 36,
  },
  verifiedItemName: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
  },
  handoffButton: {
    flexDirection: 'row',
    gap: 8,
    backgroundColor: '#15803d',
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 16,
  },
  handoffWarning: {
    backgroundColor: '#b45309',
  },
  handoffButtonText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '900',
  },
  alreadyCompleted: {
    backgroundColor: '#f1f5f9',
    borderRadius: 12,
    padding: 12,
    marginTop: 14,
  },
  alreadyCompletedText: {
    color: '#475569',
    textAlign: 'center',
    fontWeight: '700',
  },
  pushContent: {
    padding: 16,
    paddingBottom: 50,
  },
  pushTitle: {
    fontSize: 20,
    fontWeight: '900',
  },
  pushSubtitle: {
    fontSize: 12,
    lineHeight: 18,
    marginTop: 3,
  },
  pushTemplates: {
    gap: 8,
    paddingVertical: 14,
  },
  pushTemplate: {
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 99,
    backgroundColor: '#fdf0f4',
    borderWidth: 1,
    borderColor: '#f3c5d7',
  },
  pushTemplateText: {
    color: '#7a2146',
    fontSize: 11,
    fontWeight: '800',
  },
  pushForm: {
    borderWidth: 1,
    borderRadius: 20,
    padding: 15,
  },
  pushFieldLabel: {
    fontSize: 12,
    fontWeight: '800',
    marginBottom: 6,
    marginTop: 5,
  },
  pushInput: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
  },
  pushTextArea: {
    minHeight: 88,
    textAlignVertical: 'top',
  },
  pushCounter: {
    fontSize: 9,
    textAlign: 'right',
    marginTop: 3,
  },
  pushTargets: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 14,
  },
  pushTarget: {
    borderRadius: 9,
    backgroundColor: '#f5edf0',
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  pushTargetActive: {
    backgroundColor: '#E92D79',
  },
  pushTargetText: {
    color: '#6e5960',
    fontSize: 10,
    fontWeight: '700',
  },
  pushTargetTextActive: {
    color: '#fff',
  },
  pushPreview: {
    backgroundColor: '#231f20',
    borderRadius: 15,
    padding: 13,
    marginTop: 2,
  },
  pushPreviewTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 7,
  },
  pushAppName: {
    color: '#F2BF78',
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  pushNow: {
    color: '#aaa',
    fontSize: 9,
  },
  pushPreviewTitle: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '800',
  },
  pushPreviewBody: {
    color: '#ddd',
    fontSize: 11,
    lineHeight: 16,
    marginTop: 3,
  },
  pushFeedback: {
    color: '#7a2146',
    fontSize: 11,
    lineHeight: 16,
    marginTop: 10,
  },
  sendPushButton: {
    flexDirection: 'row',
    gap: 7,
    backgroundColor: '#E92D79',
    borderRadius: 13,
    paddingVertical: 13,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
  },
  sendPushText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '900',
  },
});

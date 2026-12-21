import React, { useState, useMemo } from 'react';
import { 
  StyleSheet, 
  Text, 
  View, 
  ScrollView, 
  TouchableOpacity, 
  Alert,
  Modal,
  Image
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import QRCode from 'react-native-qrcode-svg';
import { useApp } from '../context/AppContext';

export default function LoyaltyScreen({ navigation }) {
  const {
    stamps,
    maxStamps,
    freeStampsRewards,
    passportStamps,
    passportRewards,
    passportCompletedCount,
    sweetPassportConfig,
    products,
    vipPoints,
    user,
    colors,
    isLoggedIn,
    requestAuth: openAuth,
    t
  } = useApp();
  const styles = getStyles(colors);
  const [qrVisible, setQrVisible] = useState(false);

  // Build real Sweet Passport items from WebAdmin config (enriched with live catalog)
  const passportItems = useMemo(() => {
    const configuredIds = Array.isArray(sweetPassportConfig?.productIds) ? sweetPassportConfig.productIds : [];
    const configuredSnapshots = Array.isArray(sweetPassportConfig?.items) ? sweetPassportConfig.items : [];
    const productsById = new Map((products || []).map((p) => [p.id, p]));
    const snapById = new Map(configuredSnapshots.map((s) => [s.id, s]));

    if (configuredIds.length > 0) {
      return configuredIds
        .map((id) => {
          const live = productsById.get(id);
          const snap = snapById.get(id);
          if (!live && !snap) return null;
          return {
            id,
            name: live?.name || snap?.name || 'Produs Emanuela',
            desc: live?.description || `${Number(live?.price ?? snap?.price ?? 0).toFixed(0)} RON`,
            image: live?.image || live?.imageUrl || snap?.image || '',
            categoryId: live?.categoryId || live?.category || snap?.categoryId || ''
          };
        })
        .filter(Boolean);
    }

    // Graceful fallback if admin hasn't selected products yet: first 6 active products
    return (products || []).slice(0, 6).map((p) => ({
      id: p.id,
      name: p.name,
      desc: p.description || `${Number(p.price || 0).toFixed(0)} RON`,
      image: p.image || p.imageUrl || '',
      categoryId: p.categoryId || p.category || ''
    }));
  }, [sweetPassportConfig, products]);

  const tastedIds = useMemo(() => {
    const validSet = new Set(passportItems.map((i) => i.id));
    return (Array.isArray(passportStamps) ? passportStamps : []).filter((id) => validSet.has(id));
  }, [passportItems, passportStamps]);

  const handlePassportItemPress = (item, isTasted) => {
    if (!isLoggedIn) {
      requestAuth();
      return;
    }
    if (isTasted) {
      Alert.alert(
        `✅ ${item.name}`,
        'Această aromă este deja ștampilată în Pașaportul tău Dulce! Continuă să le descoperi pe toate pentru a câștiga premiul.'
      );
      return;
    }
    Alert.alert(
      `🔒 ${item.name}`,
      'Ștampila se deblochează automat când finalizezi o comandă cu acest produs în aplicație, sau când îl cumperi fizic din cofetărie și arăți codul tău QR la casă.',
      [
        { text: 'Închide', style: 'cancel' },
        { text: 'Arată QR la Casă', onPress: () => setQrVisible(true) },
        {
          text: 'Vezi în Meniu',
          onPress: () => navigation?.navigate?.(t('menu'), { productId: item.id, categoryId: item.categoryId, _pushTs: Date.now() })
        }
      ]
    );
  };

  // Determine VIP Tier
  let vipTier = 'Bronze Member';
  let nextTierPoints = 250;
  let progress = vipPoints / nextTierPoints;
  let tierColor = '#cd7f32';

  if (vipPoints >= 500) {
    vipTier = 'Gold Ambassador';
    nextTierPoints = 1000;
    progress = (vipPoints - 500) / 500;
    tierColor = '#d4af37';
  } else if (vipPoints >= 200) {
    vipTier = 'Silver Connoisseur';
    nextTierPoints = 500;
    progress = (vipPoints - 200) / 300;
    tierColor = '#c0c0c0';
  }

  // Generate stamp grid items (9 paid + 10th FREE gift slot)
  const renderStamps = () => {
    const stampItems = [];
    for (let i = 0; i < maxStamps; i++) {
      const isStamped = i < stamps;
      stampItems.push(
        <View key={i} style={[styles.stampSlot, isStamped && styles.stampSlotActive]}>
          {isStamped ? (
            <Ionicons name="checkmark" size={26} color={colors.bg} />
          ) : (
            <Text style={styles.stampNumber}>{i + 1}</Text>
          )}
        </View>
      );
    }
    stampItems.push(
      <View key="free-slot" style={[styles.stampSlot, { borderColor: colors.gold, borderStyle: 'dashed' }]}>
        <Text style={{ fontSize: 18 }}>🎁</Text>
        <Text style={{ fontSize: 9, fontWeight: '800', color: colors.gold }}>GRATIS</Text>
      </View>
    );
    return stampItems;
  };

  const requestAuth = () => {
    const reason = t('needAccountDesc');
    Alert.alert(
      t('needAccountTitle'),
      reason,
      [
        { text: t('cancel'), style: 'cancel' },
        {
          text: t('connectOrRegister'),
          onPress: () => openAuth(reason)
        }
      ]
    );
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.contentContainer} showsVerticalScrollIndicator={false}>
      {/* 1. Stamp Card Header */}
      <View style={styles.cardContainer}>
        <View style={styles.cardHeader}>
          <Text style={styles.cardTitle}>Emanuela Loyalty Card</Text>
          <Ionicons name="ribbon" size={24} color={colors.gold} />
        </View>
        <Text style={styles.cardSubtitle}>
          {sweetPassportConfig?.stampsRewardLabel || '9 ștampile → a 10-a GRATIS'} · Scanează QR-ul la casă sau comandă în aplicație.
        </Text>
        
        {freeStampsRewards > 0 && (
          <View style={{ backgroundColor: '#ecfdf5', borderColor: '#10b981', borderWidth: 1, borderRadius: 12, padding: 12, marginBottom: 12 }}>
            <Text style={{ color: '#065f46', fontWeight: '800', fontSize: 14 }}>
              🎁 Ai {freeStampsRewards}× „A 10-a GRATIS” disponibilă!
            </Text>
            <Text style={{ color: '#047857', fontSize: 12, marginTop: 2 }}>
              Arată codul tău QR la casă pentru revendicare.
            </Text>
          </View>
        )}

        {/* Stamp Grid */}
        <View style={styles.stampGrid}>
          {renderStamps()}
        </View>

        <Text style={styles.stampsLeftText}>
          Încă {Math.max(0, maxStamps - stamps)} ștampile până la a {maxStamps + 1}-a GRATIS!
        </Text>
      </View>

      {/* QR Code trigger */}
      <TouchableOpacity style={styles.qrButton} onPress={() => (isLoggedIn ? setQrVisible(true) : requestAuth())}>
        <Ionicons name="qr-code-outline" size={22} color={colors.cardBg} />
        <Text style={styles.qrButtonText}>Arată Codul QR la Casă</Text>
      </TouchableOpacity>

      {/* 2. THE SWEET TASTE PASSPORT (Pașaportul Dulce Emanuela) */}
      <View style={styles.passportCard}>
        <View style={styles.passportHeader}>
          <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
            <Text style={{ fontSize: 24, marginRight: 8 }}>🛂</Text>
            <View style={{ flex: 1 }}>
              <Text style={styles.passportTitle}>{sweetPassportConfig?.title || 'Pașaportul Dulce Emanuela'}</Text>
              <Text style={styles.passportSubtitle}>
                {sweetPassportConfig?.subtitle || 'Se bifează automat la comenzi finalizate sau prin QR la casă'}
              </Text>
            </View>
          </View>
          <View style={styles.passportCounterBadge}>
            <Text style={styles.passportCounterText}>
              {tastedIds.length} / {passportItems.length}
            </Text>
          </View>
        </View>

        {passportRewards > 0 && (
          <View style={{ backgroundColor: '#fef3c7', borderColor: '#f59e0b', borderWidth: 1, borderRadius: 12, padding: 12, marginBottom: 12 }}>
            <Text style={{ color: '#92400e', fontWeight: '800', fontSize: 14 }}>
              👑 Ai {passportRewards}× Premiu Pașaport Complet disponibil!
            </Text>
            <Text style={{ color: '#b45309', fontSize: 12, marginTop: 2 }}>
              {sweetPassportConfig?.rewardTitle || '1 Prăjitură Cadou din vitrină'} · Arată QR-ul la casă.
            </Text>
          </View>
        )}

        {/* Passport Progress Bar */}
        <View style={styles.passportProgressBarBg}>
          <View
            style={[
              styles.passportProgressBarFill,
              { width: `${passportItems.length ? (tastedIds.length / passportItems.length) * 100 : 0}%` }
            ]}
          />
        </View>

        <Text style={styles.passportMilestoneText}>
          {passportCompletedCount > 0
            ? `👑 Connoisseur Emanuela (${passportCompletedCount}× completat) · Mai ai ${Math.max(0, passportItems.length - tastedIds.length)} arome pentru următorul premiu!`
            : `Încă ${Math.max(0, passportItems.length - tastedIds.length)} arome de descoperit pentru a debloca premiul complet!`}
        </Text>

        {/* Passport Grid */}
        <View style={styles.passportGrid}>
          {passportItems.map(item => {
            const isTasted = tastedIds.includes(item.id);
            return (
              <TouchableOpacity
                key={item.id}
                style={[styles.passportItemCard, isTasted && styles.passportItemCardTasted]}
                onPress={() => handlePassportItemPress(item, isTasted)}
                activeOpacity={0.75}
              >
                <View style={styles.passportItemTop}>
                  {item.image ? (
                    <Image source={{ uri: item.image }} style={{ width: 34, height: 34, borderRadius: 8 }} />
                  ) : (
                    <Text style={{ fontSize: 22 }}>🍰</Text>
                  )}
                  <View style={[styles.stampPill, isTasted && styles.stampPillActive]}>
                    <Ionicons 
                      name={isTasted ? "checkmark-circle" : "lock-closed-outline"} 
                      size={13} 
                      color={isTasted ? '#12100e' : colors.textMuted} 
                    />
                    <Text style={[styles.stampPillText, isTasted && styles.stampPillTextActive]}>
                      {isTasted ? 'Ștampilat' : 'De gustat'}
                    </Text>
                  </View>
                </View>

                <Text style={styles.passportItemName} numberOfLines={1}>{item.name}</Text>
                <Text style={styles.passportItemDesc} numberOfLines={2}>{item.desc}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Connoisseur perk note */}
        <View style={styles.connoisseurNote}>
          <Ionicons name="trophy-outline" size={16} color={colors.gold} />
          <Text style={styles.connoisseurNoteText}>
            Premiu la completarea integrală ({passportItems.length}/{passportItems.length}): {sweetPassportConfig?.rewardTitle || '1 Prăjitură Cadou din vitrină + Badge Connoisseur 👑'}
          </Text>
        </View>
      </View>

      {/* 3. VIP Tracker section */}
      <View style={styles.vipContainer}>
        <View style={styles.vipHeader}>
          <View>
            <Text style={styles.vipLabel}>Statut Club VIP</Text>
            <Text style={[styles.vipValue, { color: tierColor }]}>{vipTier}</Text>
          </View>
          <Text style={styles.vipPoints}>{vipPoints} {t('vipPointsLabel')}</Text>
        </View>

        <View style={styles.progressBarBg}>
          <View style={[styles.progressBarFill, { width: `${Math.min(progress * 100, 100)}%`, backgroundColor: tierColor }]} />
        </View>

        <Text style={styles.progressText}>
          {vipPoints < nextTierPoints 
            ? `Mai ai nevoie de ${nextTierPoints - vipPoints} puncte pentru următorul nivel.`
            : 'Felicitări! Ești la nivelul maxim.'}
        </Text>
      </View>

      {/* 4. Rewards Description list */}
      <View style={styles.infoSection}>
        <Text style={styles.sectionTitle}>Beneficii Niveluri VIP</Text>
        <Text style={[styles.infoBody, { marginBottom: 12 }]}>Beneficiile nivelurilor se oferă în cofetărie: arată Codul QR de Membru la casă.</Text>
        
        <View style={styles.infoRow}>
          <Ionicons name="shield-checkmark" size={20} color="#cd7f32" style={styles.infoIcon} />
          <View style={styles.infoTextContainer}>
            <Text style={styles.infoHeadline}>Bronze Member (0 - 199 pct)</Text>
            <Text style={styles.infoBody}>Primești 1 punct VIP la fiecare 10 lei: automat la comenzile din aplicație, sau la casă când arăți Codul QR de Membru.</Text>
          </View>
        </View>

        <View style={styles.infoRow}>
          <Ionicons name="shield-checkmark" size={20} color="#c0c0c0" style={styles.infoIcon} />
          <View style={styles.infoTextContainer}>
            <Text style={styles.infoHeadline}>Silver Connoisseur (200 - 499 pct)</Text>
            <Text style={styles.infoBody}>Băutură din cafea gratuită la fiecare 3 vizite + acces la pre-comenzi.</Text>
          </View>
        </View>

        <View style={styles.infoRow}>
          <Ionicons name="shield-checkmark" size={20} color="#d4af37" style={styles.infoIcon} />
          <View style={styles.infoTextContainer}>
            <Text style={styles.infoHeadline}>Gold Ambassador (500+ pct)</Text>
            <Text style={styles.infoBody}>Invitații la degustări secrete + rezervări prioritare gratuite.</Text>
          </View>
        </View>
      </View>

      {/* Real Scannable Member QR Modal */}
      <Modal visible={qrVisible} transparent={true} animationType="fade" onRequestClose={() => setQrVisible(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.qrModalContainer}>
            <View style={styles.qrModalHeader}>
              <Text style={styles.qrModalTitle}>Codul tău QR de Membru</Text>
              <TouchableOpacity onPress={() => setQrVisible(false)}>
                <Ionicons name="close" size={28} color={colors.text} />
              </TouchableOpacity>
            </View>
            
            <Text style={styles.qrModalDesc}>
              Arată acest QR vânzătoarei când cumperi fizic (cash sau card) pentru ștampile (a 10-a gratis), Pașaportul Dulce și revendicarea premiilor.
            </Text>

            <View style={[styles.qrBox, { backgroundColor: '#ffffff', padding: 20 }]}>
              {user?.uid ? (
                <QRCode value={`EM-MEMBER:${user.uid}`} size={190} backgroundColor="#ffffff" color="#111827" />
              ) : null}
              <Text style={[styles.qrModalTitle, { marginTop: 14, color: '#111827', letterSpacing: 1 }]}>
                EM-{(user?.uid || '').slice(-8).toUpperCase()}
              </Text>
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const getStyles = (colors) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg
  },
  contentContainer: {
    padding: 16,
    paddingBottom: 40
  },
  cardContainer: {
    backgroundColor: colors.cardBg,
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 16,
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 3
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8
  },
  cardTitle: {
    color: colors.gold,
    fontSize: 18,
    fontWeight: 'bold'
  },
  cardSubtitle: {
    color: colors.textMuted,
    fontSize: 12,
    marginBottom: 20
  },
  stampGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    marginBottom: 16
  },
  stampSlot: {
    width: '28%',
    aspectRatio: 1,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: colors.border,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
    backgroundColor: colors.inputBg
  },
  stampSlotActive: {
    backgroundColor: colors.gold,
    borderColor: colors.gold,
    borderStyle: 'solid'
  },
  stampNumber: {
    color: colors.textMuted,
    fontSize: 16,
    fontWeight: 'bold'
  },
  stampsLeftText: {
    color: colors.textMuted,
    fontSize: 12,
    textAlign: 'center',
    marginTop: 8
  },
  qrButton: {
    backgroundColor: colors.gold,
    borderRadius: 24,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16
  },
  qrButtonText: {
    color: '#12100e',
    fontSize: 16,
    fontWeight: 'bold',
    marginLeft: 8
  },
  passportCard: {
    backgroundColor: colors.cardBg,
    borderRadius: 20,
    padding: 18,
    borderWidth: 1.5,
    borderColor: colors.gold,
    marginBottom: 16,
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.15,
    shadowRadius: 6
  },
  passportHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10
  },
  passportTitle: {
    fontSize: 15,
    fontWeight: 'bold',
    color: colors.text
  },
  passportSubtitle: {
    fontSize: 11,
    color: colors.textMuted,
    marginTop: 2
  },
  passportCounterBadge: {
    backgroundColor: colors.gold,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12
  },
  passportCounterText: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#12100e'
  },
  passportProgressBarBg: {
    height: 6,
    backgroundColor: colors.inputBg,
    borderRadius: 3,
    overflow: 'hidden',
    marginBottom: 8
  },
  passportProgressBarFill: {
    height: '100%',
    backgroundColor: colors.gold,
    borderRadius: 3
  },
  passportMilestoneText: {
    fontSize: 11,
    color: colors.gold,
    fontWeight: '600',
    marginBottom: 14
  },
  passportGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    justifyContent: 'space-between'
  },
  passportItemCard: {
    width: '48.5%',
    backgroundColor: colors.inputBg,
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 8
  },
  passportItemCardTasted: {
    borderColor: colors.gold,
    backgroundColor: colors.goldMuted
  },
  passportItemTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6
  },
  stampPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.cardBg,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
    gap: 3,
    borderWidth: 1,
    borderColor: colors.border
  },
  stampPillActive: {
    backgroundColor: colors.gold,
    borderColor: colors.gold
  },
  stampPillText: {
    fontSize: 9,
    fontWeight: '600',
    color: colors.textMuted
  },
  stampPillTextActive: {
    color: '#12100e',
    fontWeight: 'bold'
  },
  passportItemName: {
    fontSize: 12,
    fontWeight: 'bold',
    color: colors.text,
    marginBottom: 2
  },
  passportItemDesc: {
    fontSize: 10,
    color: colors.textMuted,
    lineHeight: 13
  },
  connoisseurNote: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.inputBg,
    padding: 10,
    borderRadius: 10,
    marginTop: 8,
    gap: 8,
    borderWidth: 1,
    borderColor: colors.border
  },
  connoisseurNoteText: {
    fontSize: 11,
    color: colors.textMuted,
    flex: 1,
    lineHeight: 15
  },
  vipContainer: {
    backgroundColor: colors.cardBg,
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 16
  },
  vipHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14
  },
  vipLabel: {
    color: colors.textMuted,
    fontSize: 12
  },
  vipValue: {
    fontSize: 18,
    fontWeight: 'bold',
    marginTop: 2
  },
  vipPoints: {
    color: colors.text,
    fontSize: 15,
    fontWeight: 'bold'
  },
  progressBarBg: {
    height: 8,
    backgroundColor: colors.inputBg,
    borderRadius: 4,
    overflow: 'hidden',
    marginBottom: 8
  },
  progressBarFill: {
    height: '100%',
    borderRadius: 4
  },
  progressText: {
    color: colors.textMuted,
    fontSize: 11,
    marginTop: 4
  },
  infoSection: {
    backgroundColor: colors.cardBg,
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 16
  },
  sectionTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: 'bold',
    marginBottom: 14
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 12
  },
  infoIcon: {
    marginRight: 12,
    marginTop: 2
  },
  infoTextContainer: {
    flex: 1
  },
  infoHeadline: {
    color: colors.text,
    fontSize: 13,
    fontWeight: 'bold'
  },
  infoBody: {
    color: colors.textMuted,
    fontSize: 12,
    marginTop: 2,
    lineHeight: 16
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24
  },
  qrModalContainer: {
    backgroundColor: colors.cardBg,
    borderRadius: 20,
    padding: 24,
    width: '100%',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border
  },
  qrModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    width: '100%',
    marginBottom: 16
  },
  qrModalTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: colors.text
  },
  qrModalDesc: {
    fontSize: 13,
    color: colors.textMuted,
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 20
  },
  qrBox: {
    backgroundColor: colors.inputBg,
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.gold
  }
});

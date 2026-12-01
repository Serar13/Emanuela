import React, { useState, useMemo, useEffect } from 'react';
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
import { useApp } from '../context/AppContext';
import { GoldenTicketCard } from '../components/GoldenTicket';
import { isCampaignActive, campaignTheme, describeCampaign, formatShortDate } from '../services/seasonalCampaign';
import { CandyBarCard, CandyBarRequestModal } from '../components/CandyBarRequest';

const OFFER_TABS = [
  { id: 'all', label: 'Toate', icon: 'sparkles-outline' },
  { id: 'happy', label: 'Happy Hour', icon: 'flash-outline' },
  { id: 'last_hour', label: 'Ultima oră', icon: 'timer-outline' },
  { id: 'flash', label: 'Flash Deals', icon: 'flash-outline' },
  { id: 'secret', label: 'Meniu Secret', icon: 'lock-open-outline' },
  { id: 'vouchers', label: 'Cadouri & VIP', icon: 'gift-outline' },
  { id: 'news', label: 'Evenimente', icon: 'newspaper-outline' }
];

const toDate = (value) => {
  if (!value) return null;
  if (typeof value?.toDate === 'function') return value.toDate();
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

const getDiscountLabel = (offer) => {
  const value = Number(offer.discountValue) || 0;
  if (!value) return offer.promotionKind === 'happy_hour' ? 'HAPPY HOUR' : 'OFERTĂ SPECIALĂ';
  return offer.discountType === 'fixed' ? `-${value} RON` : `-${value}%`;
};

const getValidityLabel = (offer) => {
  const end = toDate(offer.endsAt);
  if (end) {
    return `Până la ${end.toLocaleDateString('ro-RO', { day: '2-digit', month: 'short' })}, ${end.toLocaleTimeString('ro-RO', { hour: '2-digit', minute: '2-digit' })}`;
  }
  if (offer.dailyStartTime && offer.dailyEndTime) {
    return `Zilnic ${offer.dailyStartTime}–${offer.dailyEndTime}`;
  }
  return 'În limita disponibilității';
};

const isOfferCurrentlyAvailable = (offer, now = new Date()) => {
  const startsAt = toDate(offer.startsAt);
  const endsAt = toDate(offer.endsAt);
  if ((startsAt && now < startsAt) || (endsAt && now > endsAt)) return false;
  const activeDays = Array.isArray(offer.activeDays) ? offer.activeDays.map(Number) : [];
  if (activeDays.length && !activeDays.includes(now.getDay())) return false;
  if (offer.dailyStartTime && offer.dailyEndTime) {
    const toMinutes = (value) => {
      const [hours, minutes] = value.split(':').map(Number);
      return hours * 60 + minutes;
    };
    const start = toMinutes(offer.dailyStartTime);
    const end = toMinutes(offer.dailyEndTime);
    const current = now.getHours() * 60 + now.getMinutes();
    if (!(start <= end ? current >= start && current <= end : current >= start || current <= end)) return false;
  }
  return true;
};

export default function OffersScreen({ navigation, route }) {
  const { offers, products, colors, isLoggedIn, requestAuth: openAuth, t, birthdayVoucherActive, seasonalCampaign, user } = useApp();
  const styles = getStyles(colors);

  const [activeTab, setActiveTab] = useState(route?.params?.initialTab || 'all');

  useEffect(() => {
    if (route?.params?.initialTab) {
      setActiveTab(route.params.initialTab);
    }
  }, [route?.params?.initialTab, route?.params?._pushTs]);
  const [candyBarVisible, setCandyBarVisible] = useState(false);
  const [activeModalOffer, setActiveModalOffer] = useState(null);
  const [clockTick, setClockTick] = useState(Date.now());

  useEffect(() => {
    const timer = setInterval(() => setClockTick(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);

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

  const handleActivateOffer = (offer) => {
    if (!isLoggedIn) {
      requestAuth();
      return;
    }
    setActiveModalOffer(offer);
  };

  const happyHourOffers = useMemo(() => offers.filter(o => o.promotionKind === 'happy_hour' && isOfferCurrentlyAvailable(o, new Date(clockTick))), [offers, clockTick]);
  const lastHourOffers = useMemo(() => offers.filter(o => o.promotionKind === 'last_hour' && Number(o.remainingQuantity) > 0 && isOfferCurrentlyAvailable(o, new Date(clockTick))), [offers, clockTick]);
  const flashOffers = useMemo(() => offers.filter(o => o.category === 'flash' && !['happy_hour', 'last_hour'].includes(o.promotionKind)), [offers]);
  const secretOffers = useMemo(() => offers.filter(o => o.category === 'secret'), [offers]);

  const getTargetProduct = (offer) => products.find((product) => product.id === offer.targetProductId);

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.contentContainer} showsVerticalScrollIndicator={false}>
      {/* 1. Header Banner */}
      <View style={styles.heroBanner}>
        <View style={styles.heroContent}>
          <View style={styles.heroBadge}>
            <Ionicons name="sparkles" size={13} color="#12100e" />
            <Text style={styles.heroBadgeText}>Privilegii Club Emanuela</Text>
          </View>
          <Text style={styles.heroTitle}>Oferte & Rețete Exclusive</Text>
          <Text style={styles.heroSubtitle}>
            Beneficiază de reduceri fulger, sortimente speciale deblocate și cadouri de fidelitate.
          </Text>
          <View style={styles.heroStatsRow}>
            <View style={styles.heroStat}>
              <Text style={styles.heroStatValue}>{offers.length}</Text>
              <Text style={styles.heroStatLabel}>oferte active</Text>
            </View>
            <View style={styles.heroStatDivider} />
            <View style={styles.heroStat}>
              <Text style={styles.heroStatValue}>9+1</Text>
              <Text style={styles.heroStatLabel}>recompensă club</Text>
            </View>
            <View style={styles.heroStatDivider} />
            <View style={styles.heroStat}>
              <Text style={styles.heroStatValue}>VIP</Text>
              <Text style={styles.heroStatLabel}>doar în aplicație</Text>
            </View>
          </View>
        </View>
      </View>

      {/* 2. Filter Tabs */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabsRow}>
        {OFFER_TABS.map(tab => {
          const isActive = activeTab === tab.id;
          return (
            <TouchableOpacity
              key={tab.id}
              style={[styles.tabBtn, isActive && styles.tabBtnActive]}
              onPress={() => setActiveTab(tab.id)}
            >
              <Ionicons 
                name={tab.icon} 
                size={15} 
                color={isActive ? '#12100e' : colors.textMuted} 
                style={{ marginRight: 6 }} 
              />
              <Text style={[styles.tabBtnText, isActive && styles.tabBtnTextActive]}>
                {tab.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {(activeTab === 'all' || activeTab === 'vouchers') && (
        <GoldenTicketCard campaign={seasonalCampaign} colors={colors} />
      )}
      {(activeTab === 'all' || activeTab === 'news') && (
        <CandyBarCard colors={colors} onPress={() => setCandyBarVisible(true)} />
      )}

      {(activeTab === 'all' || activeTab === 'happy') && happyHourOffers.length > 0 && (
        <View style={styles.sectionBlock}>
          <View style={styles.sectionHeader}>
            <View style={styles.sectionTitleRow}>
              <View style={styles.happyIcon}><Ionicons name="flash" size={17} color="#fff" /></View>
              <View>
                <Text style={styles.sectionHeading}>Happy Hour</Text>
                <Text style={styles.sectionCaption}>Prețuri speciale, activate automat</Text>
              </View>
            </View>
          </View>
          {happyHourOffers.map((offer) => (
            <View key={offer.id} style={styles.happyCard}>
              <View style={styles.campaignTopRow}>
                <Text style={styles.campaignEyebrow}>⚡ ACUM ÎN APLICAȚIE</Text>
                <Text style={styles.happyDiscount}>{getDiscountLabel(offer)}</Text>
              </View>
              <Text style={styles.campaignTitle}>{offer.title}</Text>
              <Text style={styles.campaignDescription}>{offer.desc}</Text>
              <View style={styles.campaignBottomRow}>
                <View><Text style={styles.campaignMetaLabel}>INTERVAL</Text><Text style={styles.campaignMetaValue}>{offer.dailyStartTime || '—'} – {offer.dailyEndTime || '—'}</Text></View>
                <TouchableOpacity style={styles.campaignButton} onPress={() => navigation?.navigate?.(t('menu'))}>
                  <Text style={styles.campaignButtonText}>Comandă acum</Text><Ionicons name="arrow-forward" size={14} color="#fff" />
                </TouchableOpacity>
              </View>
            </View>
          ))}
        </View>
      )}

      {(activeTab === 'all' || activeTab === 'last_hour') && lastHourOffers.length > 0 && (
        <View style={styles.sectionBlock}>
          <View style={styles.sectionHeader}>
            <View style={styles.sectionTitleRow}>
              <View style={styles.lastHourIcon}><Ionicons name="timer" size={17} color="#fff" /></View>
              <View>
                <Text style={styles.sectionHeading}>Prăjitura de ultimă oră</Text>
                <Text style={styles.sectionCaption}>Salvăm bunătățile, tu plătești mai puțin</Text>
              </View>
            </View>
          </View>
          {lastHourOffers.map((offer) => {
            const product = getTargetProduct(offer);
            return (
              <View key={offer.id} style={styles.lastHourCard}>
                {product?.imageUrl ? <Image source={{ uri: product.imageUrl }} style={styles.lastHourImage} /> : null}
                <View style={styles.lastHourBody}>
                  <View style={styles.campaignTopRow}>
                    <Text style={styles.lastHourEyebrow}>DOAR {Number(offer.remainingQuantity) || 0} BUCĂȚI</Text>
                    <Text style={styles.lastHourDiscount}>{getDiscountLabel(offer)}</Text>
                  </View>
                  <Text style={styles.campaignTitle}>{offer.title}</Text>
                  <Text style={styles.campaignDescription}>{offer.desc || 'Lot proaspăt, disponibil la preț redus în limita stocului.'}</Text>
                  <View style={styles.campaignBottomRow}>
                    <Text style={styles.expiryTag}>{offer.productExpiryAt ? `Termen: ${toDate(offer.productExpiryAt)?.toLocaleDateString('ro-RO')}` : getValidityLabel(offer)}</Text>
                    <TouchableOpacity style={[styles.campaignButton, styles.lastHourButton]} onPress={() => navigation?.navigate?.(t('menu'))}>
                      <Text style={styles.campaignButtonText}>Rezervă</Text><Ionicons name="bag-handle-outline" size={14} color="#fff" />
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            );
          })}
        </View>
      )}

      {/* 3. Flash Offers Section */}
      {(activeTab === 'all' || activeTab === 'flash') && (
        <View style={styles.sectionBlock}>
          <View style={styles.sectionHeader}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Ionicons name="flash" size={18} color="#e57373" style={{ marginRight: 6 }} />
              <Text style={styles.sectionHeading}>Oferte Flash Limitate</Text>
            </View>
            <View style={styles.countdownBadge}>
              <Ionicons name="time-outline" size={12} color="#e57373" />
              <Text style={styles.countdownText}>Expiră curând</Text>
            </View>
          </View>

          {flashOffers.length === 0 ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyCardText}>Nu există oferte flash active chiar acum. Revino curând!</Text>
            </View>
          ) : (
            flashOffers.map(offer => (
              <View key={offer.id} style={styles.flashCard}>
                <View style={styles.cardTopRow}>
                  <View style={styles.discountBadge}>
                    <Text style={styles.discountBadgeText}>{getDiscountLabel(offer)}</Text>
                  </View>
                  <Text style={styles.expiryTag}>{getValidityLabel(offer)}</Text>
                </View>

                <Text style={styles.cardTitle}>{offer.title}</Text>
                <Text style={styles.cardDesc}>{offer.desc}</Text>

                <View style={styles.cardFooter}>
                  <View style={styles.codeSnippet}>
                    <Text style={styles.codeSnippetLabel}>{offer.code ? 'Cod promo:' : 'Aplicare:'}</Text>
                    <Text style={styles.codeSnippetValue}>{offer.code || 'AUTOMATĂ'}</Text>
                  </View>
                  <TouchableOpacity style={styles.activateBtn} onPress={() => handleActivateOffer(offer)}>
                    <Text style={styles.activateBtnText}>{offer.code ? 'Folosește' : 'Vezi oferta'}</Text>
                    <Ionicons name="arrow-forward" size={14} color="#12100e" style={{ marginLeft: 4 }} />
                  </TouchableOpacity>
                </View>
              </View>
            ))
          )}
        </View>
      )}

      {/* 4. Secret Menu Section */}
      {(activeTab === 'all' || activeTab === 'secret') && (
        <View style={styles.sectionBlock}>
          <View style={styles.sectionHeader}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Ionicons name="lock-open" size={18} color={colors.gold} style={{ marginRight: 6 }} />
              <Text style={styles.sectionHeading}>Meniu Secret Deblocat</Text>
            </View>
            <View style={styles.secretTag}>
              <Text style={styles.secretTagText}>Doar în aplicație</Text>
            </View>
          </View>

          {secretOffers.length === 0 ? (
            <View style={styles.secretCardPlaceholder}>
              <Ionicons name="sparkles" size={24} color={colors.gold} style={{ marginBottom: 6 }} />
              <Text style={styles.secretCardTitle}>Rețete Secrete de Sezon</Text>
              <Text style={styles.secretCardDesc}>
                Descoperă sortimentele inedite de mousse cu fistic de Bronte, tartele cu fructe exotice și rețetele de laborator disponibile exclusiv pentru membrii aplicației.
              </Text>
              <TouchableOpacity
                style={styles.goToMenuBtn}
                onPress={() => navigation?.navigate?.(t('menu'))}
              >
                <Text style={styles.goToMenuBtnText}>Explorează în Catalog</Text>
              </TouchableOpacity>
            </View>
          ) : (
            secretOffers.map(offer => (
              <View key={offer.id} style={styles.secretCard}>
                <View style={styles.secretIconRow}>
                  <View style={styles.secretCrownBox}>
                    <Ionicons name="star" size={16} color="#12100e" />
                  </View>
                  <Text style={styles.secretCardCategory}>Sortiment Secret</Text>
                </View>

                <Text style={styles.secretCardTitle}>{offer.title}</Text>
                <Text style={styles.secretCardDesc}>{offer.desc}</Text>

                <TouchableOpacity
                  style={styles.goToMenuBtn}
                  onPress={() => navigation?.navigate?.(t('menu'))}
                >
                  <Ionicons name="restaurant-outline" size={16} color="#12100e" style={{ marginRight: 6 }} />
                  <Text style={styles.goToMenuBtnText}>Vezi în Meniu</Text>
                </TouchableOpacity>
              </View>
            ))
          )}
        </View>
      )}

      {/* 5. Vouchers & VIP Rewards */}
      {(activeTab === 'all' || activeTab === 'vouchers') && (
        <View style={styles.sectionBlock}>
          <View style={styles.sectionHeader}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Ionicons name="gift" size={18} color={colors.champagne} style={{ marginRight: 6 }} />
              <Text style={styles.sectionHeading}>Vouchere & Recompense VIP</Text>
            </View>
          </View>

          {/* Birthday Slice Gift Card */}
          <View style={styles.rewardCard}>
            <View style={styles.rewardLeft}>
              <View style={styles.rewardIconCircle}>
                <Text style={{ fontSize: 22 }}>🎂</Text>
              </View>
            </View>
            <View style={styles.rewardContent}>
              <Text style={styles.rewardTitle}>Felie Cadou de Ziua Ta</Text>
              <Text style={styles.rewardDesc}>
                De ziua ta aniversară, o prăjitură artizanală din orice vitrină a laboratorului este din partea casei!
              </Text>
              <View style={styles.rewardStatusPill}>
                <Ionicons name="checkmark-circle" size={14} color="#81c784" />
                <Text style={styles.rewardStatusText}>Activ pentru toți membrii înregistrați</Text>
              </View>
            </View>
          </View>

          {/* 9+1 Stamp Card */}
          <View style={styles.rewardCard}>
            <View style={styles.rewardLeft}>
              <View style={[styles.rewardIconCircle, { backgroundColor: colors.goldMuted }]}>
                <Text style={{ fontSize: 22 }}>🍰</Text>
              </View>
            </View>
            <View style={styles.rewardContent}>
              <Text style={styles.rewardTitle}>Club 9 + 1 Gratuit</Text>
              <Text style={styles.rewardDesc}>
                Cumpără 9 porții la pahar sau felii de tort, iar a 10-a este gratuită automat prin cardul de fidelitate.
              </Text>
            </View>
          </View>
        </View>
      )}

      {/* 6. Events & News */}
      {(activeTab === 'all' || activeTab === 'news') && (
        <View style={styles.sectionBlock}>
          <View style={styles.sectionHeader}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Ionicons name="newspaper" size={18} color={colors.text} style={{ marginRight: 6 }} />
              <Text style={styles.sectionHeading}>Noutăți din Laborator</Text>
            </View>
          </View>

          {isCampaignActive(seasonalCampaign) ? (
            <View style={styles.newsCard}>
              <View style={styles.newsDateBadge}>
                <Ionicons name="calendar-outline" size={12} color={colors.gold} />
                <Text style={styles.newsDateText}>{seasonalCampaign.orderUntil ? `Comenzi până pe ${formatShortDate(seasonalCampaign.orderUntil)}` : 'Acum în laborator'}</Text>
              </View>
              <Text style={styles.newsTitle}>{seasonalCampaign.title} {campaignTheme(seasonalCampaign)?.emoji}</Text>
              <Text style={styles.newsDesc}>{describeCampaign(seasonalCampaign).replace('\n', ' · ')}. Comandă din aplicație și ridică în ziua aleasă, fără să stai la coadă.</Text>
            </View>
          ) : null}

          <View style={styles.newsCard}>
            <View style={styles.newsDateBadge}>
              <Ionicons name="calendar-outline" size={12} color={colors.gold} />
              <Text style={styles.newsDateText}>Tot anul</Text>
            </View>
            <Text style={styles.newsTitle}>Degustare gratuită pentru evenimente 🍰</Text>
            <Text style={styles.newsDesc}>
              Pregătești o nuntă, un botez sau un eveniment de firmă? Programează o degustare gratuită prin cererea de Candy Bar din aplicație sau sună la 0755.047.191 (Târgu Mureș) / 0755.175.245 (Câmpia Turzii).
            </Text>
          </View>
        </View>
      )}

      <CandyBarRequestModal
        visible={candyBarVisible}
        onClose={() => setCandyBarVisible(false)}
        user={user}
        colors={colors}
      />

      {/* Promo Code Modal Simulator */}
      <Modal visible={activeModalOffer !== null} transparent={true} animationType="fade" onRequestClose={() => setActiveModalOffer(null)}>
        <View style={styles.modalOverlay}>
          <View style={styles.promoModalBox}>
            <View style={styles.promoModalHeader}>
              <Text style={styles.promoModalTitle}>Cod Promoțional</Text>
              <TouchableOpacity onPress={() => setActiveModalOffer(null)}>
                <Ionicons name="close" size={26} color={colors.text} />
              </TouchableOpacity>
            </View>

            <Text style={styles.promoOfferName}>{activeModalOffer?.title}</Text>
            <Text style={styles.promoOfferDesc}>
              Prezintă acest cod la casa de marcat sau adaugă-l în comandă pentru a primi reducerea.
            </Text>

            <View style={styles.codeTicket}>
              <Text style={styles.codeTicketText}>{activeModalOffer?.code || 'SE APLICĂ AUTOMAT'}</Text>
              <Text style={styles.codeTicketSub}>{getValidityLabel(activeModalOffer || {})}</Text>
            </View>

            <TouchableOpacity style={styles.closePromoBtn} onPress={() => setActiveModalOffer(null)}>
              <Text style={styles.closePromoBtnText}>Gata, mulțumesc!</Text>
            </TouchableOpacity>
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
  heroBanner: {
    backgroundColor: colors.cardBg,
    borderRadius: 20,
    padding: 20,
    borderWidth: 1.5,
    borderColor: colors.gold,
    marginBottom: 16,
    overflow: 'hidden'
  },
  heroContent: {
    zIndex: 2
  },
  heroBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.gold,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    alignSelf: 'flex-start',
    marginBottom: 10,
    gap: 4
  },
  heroBadgeText: {
    fontSize: 11,
    fontWeight: 'bold',
    color: '#12100e'
  },
  heroTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: colors.text,
    marginBottom: 6
  },
  heroSubtitle: {
    fontSize: 13,
    color: colors.textMuted,
    lineHeight: 18
  },
  heroStatsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 16,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  heroStat: {
    flex: 1,
  },
  heroStatValue: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '900',
  },
  heroStatLabel: {
    color: colors.textMuted,
    fontSize: 9,
    marginTop: 2,
  },
  heroStatDivider: {
    width: 1,
    height: 28,
    marginHorizontal: 10,
    backgroundColor: colors.border,
  },
  tabsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 20
  },
  tabBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.cardBg,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border
  },
  tabBtnActive: {
    backgroundColor: colors.gold,
    borderColor: colors.gold
  },
  tabBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textMuted
  },
  tabBtnTextActive: {
    color: '#12100e',
    fontWeight: 'bold'
  },
  sectionBlock: {
    marginBottom: 24
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12
  },
  sectionHeading: {
    fontSize: 16,
    fontWeight: 'bold',
    color: colors.text
  },
  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  sectionCaption: {
    color: colors.textMuted,
    fontSize: 10,
    marginTop: 2,
  },
  happyIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ff7900',
  },
  lastHourIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#e92d79',
  },
  happyCard: {
    padding: 18,
    borderRadius: 20,
    backgroundColor: '#fff2df',
    borderWidth: 1,
    borderColor: '#ffca80',
    shadowColor: '#ff7900',
    shadowOpacity: 0.13,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
  },
  campaignTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  campaignEyebrow: {
    color: '#b44b00',
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.7,
  },
  happyDiscount: {
    color: '#fff',
    backgroundColor: '#ff7900',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    fontSize: 14,
    fontWeight: '900',
  },
  campaignTitle: {
    color: '#2a1b1f',
    fontSize: 18,
    fontWeight: '900',
    marginTop: 12,
  },
  campaignDescription: {
    color: '#715b61',
    fontSize: 12,
    lineHeight: 18,
    marginTop: 5,
  },
  campaignBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginTop: 16,
  },
  campaignMetaLabel: {
    color: '#9b7a63',
    fontSize: 8,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  campaignMetaValue: {
    color: '#2a1b1f',
    fontSize: 13,
    fontWeight: '800',
    marginTop: 2,
  },
  campaignButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#2a1b1f',
    borderRadius: 12,
    paddingHorizontal: 13,
    paddingVertical: 10,
  },
  campaignButtonText: {
    color: '#fff',
    fontSize: 11,
    fontWeight: '800',
  },
  lastHourCard: {
    flexDirection: 'row',
    overflow: 'hidden',
    borderRadius: 20,
    backgroundColor: '#fff7fa',
    borderWidth: 1,
    borderColor: '#f3a6c5',
    marginBottom: 10,
  },
  lastHourImage: {
    width: 108,
    minHeight: 170,
    backgroundColor: '#f6e5ec',
  },
  lastHourBody: {
    flex: 1,
    padding: 15,
  },
  lastHourEyebrow: {
    color: '#9b3a55',
    fontSize: 8,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  lastHourDiscount: {
    color: '#fff',
    backgroundColor: '#e92d79',
    borderRadius: 9,
    paddingHorizontal: 8,
    paddingVertical: 5,
    fontSize: 12,
    fontWeight: '900',
  },
  lastHourButton: {
    backgroundColor: '#e92d79',
  },
  countdownBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(229, 115, 115, 0.15)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    gap: 4
  },
  countdownText: {
    fontSize: 11,
    fontWeight: 'bold',
    color: '#e57373'
  },
  flashCard: {
    backgroundColor: colors.cardBg,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 12,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4
  },
  cardTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10
  },
  discountBadge: {
    backgroundColor: '#e57373',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6
  },
  discountBadgeText: {
    fontSize: 11,
    fontWeight: 'bold',
    color: '#12100e'
  },
  expiryTag: {
    fontSize: 11,
    color: colors.textMuted
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: 'bold',
    color: colors.text,
    marginBottom: 6
  },
  cardDesc: {
    fontSize: 13,
    color: colors.textMuted,
    lineHeight: 18,
    marginBottom: 14
  },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: 12
  },
  codeSnippet: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6
  },
  codeSnippetLabel: {
    fontSize: 11,
    color: colors.textMuted
  },
  codeSnippetValue: {
    fontSize: 13,
    fontWeight: 'bold',
    color: colors.gold,
    letterSpacing: 1
  },
  activateBtn: {
    backgroundColor: colors.gold,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center'
  },
  activateBtnText: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#12100e'
  },
  secretTag: {
    backgroundColor: colors.goldMuted,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6
  },
  secretTagText: {
    fontSize: 11,
    fontWeight: 'bold',
    color: colors.gold
  },
  secretCard: {
    backgroundColor: colors.cardBg,
    borderRadius: 16,
    padding: 18,
    borderWidth: 1.5,
    borderColor: colors.gold,
    marginBottom: 12
  },
  secretCardPlaceholder: {
    backgroundColor: colors.cardBg,
    borderRadius: 16,
    padding: 20,
    borderWidth: 1.5,
    borderColor: colors.gold,
    alignItems: 'center',
    textAlign: 'center'
  },
  secretIconRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
    gap: 6
  },
  secretCrownBox: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.gold,
    alignItems: 'center',
    justifyContent: 'center'
  },
  secretCardCategory: {
    fontSize: 11,
    fontWeight: 'bold',
    color: colors.gold,
    textTransform: 'uppercase'
  },
  secretCardTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: colors.text,
    marginBottom: 6
  },
  secretCardDesc: {
    fontSize: 13,
    color: colors.textMuted,
    lineHeight: 18,
    marginBottom: 16
  },
  goToMenuBtn: {
    backgroundColor: colors.gold,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center'
  },
  goToMenuBtnText: {
    fontSize: 13,
    fontWeight: 'bold',
    color: '#12100e'
  },
  rewardCard: {
    flexDirection: 'row',
    backgroundColor: colors.cardBg,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 10,
    alignItems: 'center'
  },
  rewardLeft: {
    marginRight: 14
  },
  rewardIconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.inputBg,
    alignItems: 'center',
    justifyContent: 'center'
  },
  rewardContent: {
    flex: 1
  },
  rewardTitle: {
    fontSize: 14,
    fontWeight: 'bold',
    color: colors.text,
    marginBottom: 4
  },
  rewardDesc: {
    fontSize: 12,
    color: colors.textMuted,
    lineHeight: 16,
    marginBottom: 6
  },
  rewardStatusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4
  },
  rewardStatusText: {
    fontSize: 11,
    color: '#81c784',
    fontWeight: '600'
  },
  newsCard: {
    backgroundColor: colors.cardBg,
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 10
  },
  newsDateBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 6
  },
  newsDateText: {
    fontSize: 11,
    color: colors.textMuted
  },
  newsTitle: {
    fontSize: 14,
    fontWeight: 'bold',
    color: colors.text,
    marginBottom: 6
  },
  newsDesc: {
    fontSize: 12,
    color: colors.textMuted,
    lineHeight: 18
  },
  emptyCard: {
    backgroundColor: colors.cardBg,
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center'
  },
  emptyCardText: {
    fontSize: 12,
    color: colors.textMuted
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24
  },
  promoModalBox: {
    backgroundColor: colors.cardBg,
    borderRadius: 20,
    padding: 20,
    width: '100%',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border
  },
  promoModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    width: '100%',
    marginBottom: 12
  },
  promoModalTitle: {
    fontSize: 17,
    fontWeight: 'bold',
    color: colors.gold
  },
  promoOfferName: {
    fontSize: 15,
    fontWeight: 'bold',
    color: colors.text,
    textAlign: 'center',
    marginBottom: 6
  },
  promoOfferDesc: {
    fontSize: 12,
    color: colors.textMuted,
    textAlign: 'center',
    lineHeight: 16,
    marginBottom: 16
  },
  codeTicket: {
    backgroundColor: colors.inputBg,
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 20,
    alignItems: 'center',
    width: '100%',
    borderWidth: 1.5,
    borderColor: colors.gold,
    borderStyle: 'dashed',
    marginBottom: 16
  },
  codeTicketText: {
    fontSize: 20,
    fontWeight: 'bold',
    color: colors.gold,
    letterSpacing: 2
  },
  codeTicketSub: {
    fontSize: 11,
    color: colors.textMuted,
    marginTop: 4
  },
  closePromoBtn: {
    backgroundColor: colors.gold,
    borderRadius: 12,
    paddingVertical: 12,
    width: '100%',
    alignItems: 'center'
  },
  closePromoBtnText: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#12100e'
  }
});

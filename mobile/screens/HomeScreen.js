import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  TouchableOpacity,
  FlatList,
  Modal,
  Alert,
  ActivityIndicator,
  Image,
  Animated,
  TextInput
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import QRCode from 'react-native-qrcode-svg';
import { useApp } from '../context/AppContext';
import AiInquiryModal from '../components/AiInquiryModal';
import { evaluatePromotion, findBestPromotion } from '../services/promotionEngine';
import { getDeliveryAvailability } from '../services/deliveryAvailability';
import {
  cartHasCampaignProducts, isCampaignOrderWindowOpen, showsGoldenTicket,
  getCampaignPickupOptions, formatPickupDate, formatShortDate, campaignTheme
} from '../services/seasonalCampaign';
import { ChristmasBanner, GoldenTicketBadge, CampaignPickupPicker } from '../components/SeasonalCampaign';
import { ActiveOrders } from '../components/MyOrders';
import { getPickupSlots, isLocationOpenNow } from '../services/pickupSlots';

const FALLBACK_LOCATIONS = ['Târgu Mureș', 'Câmpia Turzii'];

export default function HomeScreen({ route }) {
  const {
    cart, addToCart, removeFromCart, updateQuantity, clearCart,
    placeOrder, colors, isLoggedIn, requestAuth: openAuth, resumeCheckout, setResumeCheckout, t,
    products, categories: catalogCategories, productsLoading, locations, offers, orderSettings,
    seasonalCampaign
  } = useApp();
  const styles = getStyles(colors);
  const quickMode = Boolean(route?.params?.quickMode);

  const [selectedCategory, setSelectedCategory] = useState(route?.params?.categoryId || 'all');
  const [cartVisible, setCartVisible] = useState(false);

  // Deep-link from push notification to a specific category or product
  useEffect(() => {
    const targetCategoryId = route?.params?.categoryId;
    const targetProductId = route?.params?.productId;
    if (targetCategoryId) {
      setSelectedCategory(targetCategoryId);
    }
    if (targetProductId && Array.isArray(products) && products.length > 0) {
      const found = products.find((p) => p.id === targetProductId);
      if (found) {
        if (found.categoryId || found.category) {
          setSelectedCategory(found.categoryId || found.category);
        }
        setInquiryProduct(found);
      }
    }
  }, [route?.params?.categoryId, route?.params?.productId, route?.params?._pushTs, products]);

  // AI Inquiry Modal State
  const [aiModalVisible, setAiModalVisible] = useState(false);
  const [inquiryProduct, setInquiryProduct] = useState(null);

  // Custom Animated Toast for "Adăugat în coș"
  const [toastProduct, setToastProduct] = useState(null);
  const toastAnim = useRef(new Animated.Value(-100)).current;
  const toastTimeoutRef = useRef(null);
  const listRef = useRef(null);

  // Bottom Sheet & Backdrop animations
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(600)).current;

  // Checkout Fulfillment States
  const [fulfillmentType, setFulfillmentType] = useState('pickup'); // 'pickup' | 'delivery'
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [deliveryCity, setDeliveryCity] = useState('Târgu Mureș');
  const [deliveryNotes, setDeliveryNotes] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('cash_pos'); // plata online (card_stripe) se activează după integrarea cu procesatorul
  const [isProcessingOrder, setIsProcessingOrder] = useState(false);
  const [pickupSlot, setPickupSlot] = useState('');
  const [campaignPickupDate, setCampaignPickupDate] = useState(null);
  const [promoCode, setPromoCode] = useState('');
  const [selectedPromotion, setSelectedPromotion] = useState(null);
  const [promoMessage, setPromoMessage] = useState('');
  const [orderConfirmation, setOrderConfirmation] = useState(null);
  const [availabilityTick, setAvailabilityTick] = useState(Date.now());

  const deliveryAvailability = useMemo(
    () => getDeliveryAvailability(orderSettings, new Date(availabilityTick)),
    [availabilityTick, orderSettings]
  );

  useEffect(() => {
    const timer = setInterval(() => setAvailabilityTick(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!deliveryAvailability.isAvailable && fulfillmentType === 'delivery') {
      setFulfillmentType('pickup');
    }
  }, [deliveryAvailability.isAvailable, fulfillmentType]);

  // Surprise Gift Delivery States
  const [isGiftSurprise, setIsGiftSurprise] = useState(false);
  const [giftRecipientName, setGiftRecipientName] = useState('');
  const [giftRecipientPhone, setGiftRecipientPhone] = useState('');
  const [giftCardMessage, setGiftCardMessage] = useState('');
  const [giftIsAnonymous, setGiftIsAnonymous] = useState(false);

  // Location names sourced from Firestore (graceful fallback to static list).
  const locationNames = useMemo(() => {
    const names = (locations || []).map(l => l.name).filter(Boolean);
    return names.length > 0 ? names : FALLBACK_LOCATIONS;
  }, [locations]);

  const [pickupLocation, setPickupLocation] = useState(FALLBACK_LOCATIONS[0]);
  // Când se încarcă locațiile reale, ridicarea pornește din prima (nu din „Târgu Mureș”, care nu e o cofetărie).
  useEffect(() => {
    if (locationNames.length > 0 && !locationNames.includes(pickupLocation)) setPickupLocation(locationNames[0]);
  }, [locationNames, pickupLocation]);

  const selectedLocationObj = useMemo(
    () => (locations || []).find(l => l.name === pickupLocation),
    [locations, pickupLocation]
  );

  // Orele de ridicare vin din programul locației (webadmin → Locații → Program):
  // nu mai oferim „cât mai repede” când cofetăria e închisă.
  const [slotClock, setSlotClock] = useState(() => Date.now());
  useEffect(() => {
    if (!cartVisible) return undefined;
    setSlotClock(Date.now());
    const timer = setInterval(() => setSlotClock(Date.now()), 60000);
    return () => clearInterval(timer);
  }, [cartVisible]);
  const pickupSlots = useMemo(
    () => getPickupSlots(selectedLocationObj?.schedule, new Date(slotClock)),
    [selectedLocationObj?.schedule, slotClock]
  );
  const locationOpenNow = isLocationOpenNow(selectedLocationObj?.schedule, new Date(slotClock));
  useEffect(() => {
    if (pickupSlots.length && !pickupSlots.includes(pickupSlot)) setPickupSlot(pickupSlots[0]);
  }, [pickupSlots, pickupSlot]);


  const filteredProducts = selectedCategory === 'all'
    ? products
    : products.filter(p => p.category === selectedCategory);

  const cartTotal = cart.reduce((sum, item) => sum + (item.price * item.quantity), 0);
  const promoOptions = useMemo(() => ({ items: cart, subtotal: cartTotal }), [cart, cartTotal]);
  const automaticPromotion = findBestPromotion(offers, promoOptions);
  const selectedPromotionResult = selectedPromotion ? evaluatePromotion(selectedPromotion, promoOptions) : null;
  const effectivePromotion = selectedPromotionResult?.valid && (!automaticPromotion.valid || selectedPromotionResult.discount >= automaticPromotion.discount)
    ? selectedPromotionResult
    : automaticPromotion;
  const discountAmount = effectivePromotion.valid ? effectivePromotion.discount : 0;
  const freeDeliveryThreshold = Number(orderSettings.freeDeliveryThreshold) || 250;
  const configuredDeliveryFee = Number(orderSettings.deliveryFee) || 15;
  const transportFee = fulfillmentType === 'delivery' && cartTotal < freeDeliveryThreshold
    ? configuredDeliveryFee
    : 0;
  const finalTotal = Math.max(0, cartTotal - discountAmount + transportFee);

  const getProductDeal = (product) => findBestPromotion(offers, {
    items: [{ ...product, productId: product.id, quantity: 1 }],
    subtotal: product.price,
    now: new Date(availabilityTick)
  });

  const applyPromoCode = () => {
    const result = findBestPromotion(offers, promoOptions, promoCode);
    if (!result.valid) {
      setSelectedPromotion(null);
      setPromoMessage(result.reason || 'Codul nu poate fi aplicat.');
      return;
    }
    if (automaticPromotion.valid && automaticPromotion.discount > result.discount) {
      setSelectedPromotion(null);
      setPromoMessage(`Happy Hour este mai avantajos (-${automaticPromotion.discount.toFixed(2)} RON).`);
      return;
    }
    setSelectedPromotion(result.promotion);
    setPromoCode(String(result.promotion.code || '').toUpperCase());
    setPromoMessage(`Cod aplicat: -${result.discount.toFixed(2)} RON`);
  };

  // Toast notification in the app's style
  const showToast = (item) => {
    if (toastTimeoutRef.current) {
      clearTimeout(toastTimeoutRef.current);
    }
    setToastProduct(item);
    Animated.spring(toastAnim, {
      toValue: 20,
      useNativeDriver: true,
      bounciness: 8
    }).start();

    toastTimeoutRef.current = setTimeout(() => {
      Animated.timing(toastAnim, {
        toValue: -100,
        duration: 250,
        useNativeDriver: true
      }).start(() => setToastProduct(null));
    }, 2800);
  };

  const handleAddToCart = (item) => {
    if (item.availability === 'out_of_stock') {
      Alert.alert('Produs epuizat', `${item.name} este epuizat temporar în vitrină. Revino mai târziu sau alege alt produs.`);
      return;
    }
    addToCart(item);
    showToast(item);
  };

  // Open & Close Bottom Sheet with smooth stationary backdrop
  const openCart = () => {
    setCartVisible(true);
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 200,
        useNativeDriver: true
      }),
      Animated.spring(slideAnim, {
        toValue: 0,
        tension: 50,
        friction: 8,
        useNativeDriver: true
      })
    ]).start();
  };

  const closeCart = () => {
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 0,
        duration: 180,
        useNativeDriver: true
      }),
      Animated.timing(slideAnim, {
        toValue: 600,
        duration: 220,
        useNativeDriver: true
      })
    ]).start(() => {
      setCartVisible(false);
    });
  };

  const openAiInquiry = (product) => {
    setInquiryProduct(product);
    setAiModalVisible(true);
  };

  const promptAuth = (reason) => {
    Alert.alert(
      t('needAccountTitle'),
      reason,
      [
        { text: t('cancel'), style: 'cancel' },
        {
          text: t('connectOrRegister'),
          onPress: () => openAuth(reason, { resumeCheckout: true })
        }
      ]
    );
  };

  // Tocmai s-a conectat/și-a făcut cont din coș: redeschidem coșul cu produsele lui.
  useEffect(() => {
    if (isLoggedIn && resumeCheckout && !quickMode) {
      setResumeCheckout(false);
      if (cart.length) openCart(); // cu animația normală (altfel coșul nu se derulează)
    }
  }, [isLoggedIn, resumeCheckout, quickMode, cart.length, setResumeCheckout]);

  const handleCheckout = async () => {
    if (cart.length === 0) return;

    if (!isLoggedIn) {
      promptAuth(t('connectingOrRegistering'));
      return;
    }

    const soldOutItem = cart.find((i) => products.find((p) => p.id === i.id)?.availability === 'out_of_stock');
    if (soldOutItem) {
      Alert.alert('Produs epuizat', `${soldOutItem.name} s-a epuizat între timp. Scoate-l din coș ca să poți trimite comanda.`);
      return;
    }

    if (fulfillmentType === 'delivery' && !getDeliveryAvailability(orderSettings).isAvailable) {
      setFulfillmentType('pickup');
      Alert.alert('Livrarea este închisă', deliveryAvailability.message);
      return;
    }

    if (fulfillmentType === 'delivery' && !deliveryAddress.trim()) {
      Alert.alert('Adresă lipsă', 'Te rugăm să introduci adresa de livrare pentru a putea trimite comanda.');
      return;
    }

    // Comenzile de Crăciun: doar în perioada campaniei și pe o zi de ridicare a ei.
    const isCampaignOrder = cartHasCampaignProducts(cart, seasonalCampaign);
    const campaignDate = campaignPickupDate || getCampaignPickupOptions(seasonalCampaign)[0]?.key || null;
    if (isCampaignOrder && !isCampaignOrderWindowOpen(seasonalCampaign)) {
      Alert.alert(
        `Comenzile de ${campaignTheme(seasonalCampaign)?.label || 'sezon'} s-au încheiat`,
        `Produsele din campanie se comandă până pe ${formatShortDate(seasonalCampaign.orderUntil)}. Le poți găsi în vitrinele noastre, cât sunt pe stoc.`
      );
      return;
    }
    // Ziua aleasă se salvează și la livrare, ca bucătăria să știe pentru când pregătește.
    const campaignPickupLabel = isCampaignOrder && campaignDate ? formatPickupDate(campaignDate) : null;

    setIsProcessingOrder(true);

    const orderMetadata = {
      items: cart,
      locationId: fulfillmentType === 'pickup' ? (selectedLocationObj?.id || '') : '',
      locationName: fulfillmentType === 'pickup' ? pickupLocation : `Livrare: ${deliveryCity}`,
      fulfillmentType,
      deliveryAddress: fulfillmentType === 'delivery' ? {
        city: deliveryCity,
        address: deliveryAddress.trim(),
        notes: deliveryNotes.trim()
      } : null,
      paymentMethod,
      // Nu marcăm niciodată „plătit” fără o plată reală: confirmarea vine de la procesatorul de plăți.
      paymentStatus: 'pending_on_delivery',
      pickupAt: campaignPickupLabel || (fulfillmentType === 'pickup' ? pickupSlot : null),
      scheduledPickupDate: campaignPickupLabel ? campaignDate : null,
      campaignId: isCampaignOrder ? (seasonalCampaign.id || null) : null,
      subtotal: cartTotal,
      discountAmount,
      promotionId: effectivePromotion.valid ? effectivePromotion.promotion.id : null,
      promotionCode: effectivePromotion.valid ? (effectivePromotion.promotion.code || '') : '',
      promotionTitle: effectivePromotion.valid ? effectivePromotion.promotion.title : '',
      promotionKind: effectivePromotion.valid ? effectivePromotion.promotion.promotionKind : '',
      promotionQuantity: effectivePromotion.valid ? (effectivePromotion.discountedQuantity || 0) : 0,
      isGiftSurprise,
      giftDetails: isGiftSurprise ? {
        recipientName: giftRecipientName.trim() || 'Persoană dragă',
        recipientPhone: giftRecipientPhone.trim() || '',
        cardMessage: giftCardMessage.trim() || '',
        isAnonymous: giftIsAnonymous
      } : null
    };

    try {
      const result = await placeOrder(finalTotal, orderMetadata);
      if (result?.promotionUnavailable) {
        // Coșul rămâne. Scoatem codul ales (copie veche a promoției); promoțiile automate
        // sunt citite live, deci totalul afișat devine cel fără reducere.
        setSelectedPromotion(null);
        setPromoMessage('');
        Alert.alert(
          'Reducerea s-a epuizat',
          `Altcineva a prins ultimele ${effectivePromotion.promotion?.promotionKind === 'last_hour' ? 'bucăți' : 'locuri'} cu reducere chiar acum. Comanda nu a fost trimisă — verifică totalul actualizat și trimite din nou.`
        );
      } else if (result) {
        clearCart();
        closeCart();
        setOrderConfirmation({
          ...result,
          locationName: fulfillmentType === 'pickup' ? pickupLocation : deliveryCity,
          pickupAt: campaignPickupLabel || (fulfillmentType === 'pickup' ? pickupSlot : null),
          fulfillmentType,
          total: finalTotal,
          paymentMethod
        });
      } else {
        Alert.alert('Eroare', 'Nu s-a putut plasa comanda. Te rugăm să încerci din nou.');
      }
    } catch (err) {
      console.error(err);
      Alert.alert('Eroare', 'A apărut o problemă la procesarea comenzii.');
    } finally {
      setIsProcessingOrder(false);
    }
  };

  const categories = useMemo(() => [
    { id: 'all', name: t('all') || 'Toate', icon: 'grid-outline' },
    ...(catalogCategories || []).map((category) => ({
      id: category.id,
      name: category.name,
      icon: category.slug?.includes('tort') ? 'restaurant-outline' : 'sparkles-outline'
    }))
  ], [catalogCategories, t]);

  return (
    <View style={styles.container}>
      {quickMode && (
        <View style={styles.quickOrderHero}>
          <View style={styles.quickOrderIcon}>
            <Ionicons name="flash" size={22} color="#fff" />
          </View>
          <View style={styles.quickOrderCopy}>
            <Text style={styles.quickOrderEyebrow}>COMANDĂ RAPIDĂ</Text>
            <Text style={styles.quickOrderTitle}>Alegi, comanzi, ridici.</Text>
            <Text style={styles.quickOrderText}>Produsele sunt pregătite înainte să ajungi. Plătești la ridicare, fără stat la coadă.</Text>
          </View>
          <View style={styles.quickOrderTime}>
            <Ionicons name="time-outline" size={15} color={colors.gold} />
            <Text style={styles.quickOrderTimeText}>30–45 min</Text>
          </View>
        </View>
      )}

      {/* Category List */}
      <View style={styles.categoryContainer}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categoryScroll}>
          {categories.map(cat => (
            <TouchableOpacity 
              key={cat.id} 
              style={[
                styles.categoryButton, 
                selectedCategory === cat.id && styles.categoryButtonActive,
                cat.id === 'secret' && styles.secretCategoryButton
              ]}
              onPress={() => setSelectedCategory(cat.id)}
            >
              <Ionicons 
                name={cat.icon} 
                size={16} 
                color={selectedCategory === cat.id ? '#12100e' : (cat.id === 'secret' ? colors.gold : colors.textMuted)} 
              />
              <Text style={[
                styles.categoryText, 
                selectedCategory === cat.id && styles.categoryTextActive,
                cat.id === 'secret' && styles.secretCategoryText
              ]}>
                {cat.name}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {/* Product List */}
      <FlatList
        ref={listRef}
        key={quickMode ? 'quick-grid' : 'catalog-list'}
        data={filteredProducts}
        ListHeaderComponent={(
          <>
            {/* Comanda în curs (cod + QR) — aici duce și push-ul „Comanda ta e gata”. */}
            <ActiveOrders inList colors={colors} />
            <ChristmasBanner
              inList
              campaign={seasonalCampaign}
              onPress={() => seasonalCampaign?.categoryId && setSelectedCategory(seasonalCampaign.categoryId)}
            />
          </>
        )}
        numColumns={quickMode ? 2 : 1}
        columnWrapperStyle={quickMode ? styles.quickColumn : undefined}
        keyExtractor={item => item.id}
        contentContainerStyle={[styles.listContent, quickMode && styles.quickListContent]}
        ListEmptyComponent={(
          <View style={styles.emptyState}>
            {productsLoading ? (
              <>
                <ActivityIndicator color={colors.gold} />
                <Text style={styles.emptyStateText}>{t('loadingCakes')}</Text>
              </>
            ) : (
              <Text style={styles.emptyStateText}>{t('cartEmpty')}</Text>
            )}
          </View>
        )}
        renderItem={({ item }) => {
          const isOnDemand = item.price <= 0 || item.availability === 'unavailable';
          const cartItem = cart.find((entry) => entry.id === item.id);
          const productDeal = !isOnDemand ? getProductDeal(item) : { valid: false };
          const promotionalPrice = productDeal.valid ? Math.max(0, item.price - productDeal.discount) : item.price;
          // Prețul vechi tăiat (reducere permanentă din catalog sau Happy Hour): cel mai mare dintre ele e „înainte”.
          const compareBase = Math.max(item.oldPrice > item.price ? item.oldPrice : 0, productDeal.valid ? item.price : 0);
          const savePercent = compareBase > promotionalPrice ? Math.round((1 - promotionalPrice / compareBase) * 100) : 0;
          const onSale = !isOnDemand && savePercent > 0;
          const dealLabel = productDeal.promotion?.promotionKind === 'last_hour' ? 'ULTIMA ORĂ' : 'HAPPY HOUR';

          if (quickMode) {
            return (
              <View style={styles.quickProductCard}>
                <View style={styles.quickImageWrap}>
                  {item.imageUrl ? (
                    <Image source={{ uri: item.imageUrl }} style={styles.quickProductImage} resizeMode="cover" />
                  ) : (
                    <View style={styles.quickImageFallback}>
                      <Ionicons name="restaurant-outline" size={28} color={colors.gold} />
                    </View>
                  )}
                  {cartItem && (
                    <View style={styles.quickInCartBadge}>
                      <Text style={styles.quickInCartText}>{cartItem.quantity} în coș</Text>
                    </View>
                  )}
                  {productDeal.valid ? (
                    <View style={[styles.liveDealBadge, productDeal.promotion.promotionKind === 'last_hour' && styles.lastHourBadge]}>
                      <Text style={styles.liveDealBadgeText}>{dealLabel} · -{savePercent}%</Text>
                    </View>
                  ) : onSale ? (
                    <View style={styles.saleBadge}>
                      <Text style={styles.liveDealBadgeText}>-{savePercent}%</Text>
                    </View>
                  ) : null}
                </View>
                <View style={styles.quickProductBody}>
                  <Text style={styles.quickProductName} numberOfLines={2}>{item.name}</Text>
                  {item.availability === 'out_of_stock' && <Text style={{ color: '#b91c1c', fontSize: 11, fontWeight: '800' }}>EPUIZAT TEMPORAR</Text>}
                  <Text style={styles.quickProductMeta} numberOfLines={1}>{item.weight || item.unit || 'Pregătit proaspăt'}</Text>
                  <View style={styles.quickProductFooter}>
                    <View>
                      {onSale && <Text style={styles.oldPrice}>{compareBase.toFixed(2)} RON</Text>}
                      <Text style={[styles.quickProductPrice, onSale && styles.dealPrice]} numberOfLines={1}>
                        {isOnDemand ? 'La cerere' : `${promotionalPrice.toFixed(2)} RON`}
                      </Text>
                    </View>
                    {isOnDemand ? (
                      <TouchableOpacity style={styles.quickAskButton} onPress={() => openAiInquiry(item)}>
                        <Ionicons name="chatbubble-ellipses-outline" size={18} color="#fff" />
                      </TouchableOpacity>
                    ) : cartItem ? (
                      <View style={styles.quickQuantity}>
                        <TouchableOpacity onPress={() => updateQuantity(item.id, -1)} style={styles.quickQuantityBtn}>
                          <Ionicons name="remove" size={15} color={colors.text} />
                        </TouchableOpacity>
                        <Text style={styles.quickQuantityText}>{cartItem.quantity}</Text>
                        <TouchableOpacity onPress={() => updateQuantity(item.id, 1)} style={styles.quickQuantityBtn}>
                          <Ionicons name="add" size={15} color={colors.text} />
                        </TouchableOpacity>
                      </View>
                    ) : (
                      <TouchableOpacity style={styles.quickAddButton} onPress={() => handleAddToCart(item)}>
                        <Ionicons name="add" size={20} color="#fff" />
                      </TouchableOpacity>
                    )}
                  </View>
                </View>
              </View>
            );
          }

          return (
            <View style={[styles.productCard, item.category === 'secret' && styles.secretProductCard, productDeal.valid && styles.liveDealCard]}>
              {item.imageUrl ? (
                <Image source={{ uri: item.imageUrl }} style={styles.productImage} resizeMode="cover" />
              ) : null}
              <View style={styles.productInfo}>
                <View style={styles.titleRow}>
                  <Text style={styles.productName}>{item.name}</Text>
                  {item.category === 'secret' && (
                    <View style={styles.secretBadge}>
                      <Text style={styles.secretBadgeText}>{t('secretBadge')}</Text>
                    </View>
                  )}
                </View>
                {showsGoldenTicket(item, seasonalCampaign) && <GoldenTicketBadge />}
                {productDeal.valid && (
                  <View style={styles.productDealRow}>
                    <Text style={styles.productDealLabel}>{dealLabel}</Text>
                    {productDeal.promotion.promotionKind === 'last_hour' && (
                      <Text style={styles.productDealStock}>{Number(productDeal.promotion.remainingQuantity) || 0} buc. rămase</Text>
                    )}
                  </View>
                )}
                {item.availability === 'out_of_stock' && <Text style={{ color: '#b91c1c', fontSize: 12, fontWeight: '800', marginBottom: 2 }}>EPUIZAT TEMPORAR</Text>}
                <Text style={styles.productDesc} numberOfLines={2}>{item.desc}</Text>
                
                {isOnDemand ? (
                  <TouchableOpacity style={styles.onDemandBadge} onPress={() => openAiInquiry(item)}>
                    <Ionicons name="sparkles" size={13} color={colors.gold} />
                    <Text style={styles.onDemandText}>Preț la cerere · Discută cu AI</Text>
                  </TouchableOpacity>
                ) : (
                  <View style={styles.productPriceRow}>
                    {onSale && <Text style={styles.productOldPrice}>{compareBase.toFixed(2)} RON</Text>}
                    <Text style={[styles.productPrice, onSale && styles.dealPrice]}>{promotionalPrice.toFixed(2)} RON</Text>
                    {onSale && !productDeal.valid && (
                      <View style={styles.savePill}><Text style={styles.savePillText}>-{savePercent}%</Text></View>
                    )}
                  </View>
                )}
              </View>

              {/* Action Button: AI Dialog for On-Demand vs Add to Cart for priced */}
              {isOnDemand ? (
                <TouchableOpacity 
                  style={[styles.addButton, styles.aiDialogButton]} 
                  onPress={() => openAiInquiry(item)}
                >
                  <Ionicons name="chatbubble-ellipses-outline" size={20} color="#1b1713" />
                </TouchableOpacity>
              ) : (
                <TouchableOpacity 
                  style={[styles.addButton, item.category === 'secret' && styles.secretAddButton]} 
                  onPress={() => handleAddToCart(item)}
                >
                  <Ionicons name="add" size={22} color="#1b1713" />
                </TouchableOpacity>
              )}
            </View>
          );
        }}
      />

      {/* Floating Animated Toast in Mobile App Style */}
      {toastProduct && (
        <Animated.View style={[styles.toastContainer, { transform: [{ translateY: toastAnim }] }]}>
          <View style={styles.toastCard}>
            <View style={styles.toastIconBox}>
              <Ionicons name="checkmark-circle" size={22} color="#2e7d32" />
            </View>
            <View style={styles.toastInfo}>
              <Text style={styles.toastTitle}>Adăugat în coș!</Text>
              <Text style={styles.toastSubtitle} numberOfLines={1}>{toastProduct.name}</Text>
            </View>
            <TouchableOpacity style={styles.toastCartBtn} onPress={openCart}>
              <Text style={styles.toastCartBtnText}>Vezi coșul</Text>
              <Ionicons name="arrow-forward" size={14} color="#1b1713" style={{ marginLeft: 4 }} />
            </TouchableOpacity>
          </View>
        </Animated.View>
      )}

      {/* Floating Cart Button */}
      {cart.length > 0 && (
        <TouchableOpacity style={styles.floatingCart} onPress={openCart}>
          <View style={styles.cartLeft}>
            <Ionicons name="cart" size={24} color="#12100e" />
            <View style={styles.badgeCount}>
              <Text style={styles.badgeText}>{cart.reduce((s, i) => s + i.quantity, 0)}</Text>
            </View>
          </View>
          <Text style={styles.cartCenter}>{t('cartTitle')}</Text>
          <Text style={styles.cartRight}>{cartTotal.toFixed(2)} RON</Text>
        </TouchableOpacity>
      )}

      {/* Cart Bottom Sheet with Stationary Animated Backdrop */}
      <Modal visible={cartVisible} animationType="none" transparent={true} onRequestClose={closeCart}>
        <View style={styles.modalWrapper}>
          {/* Backdrop remains static and automatically fades in */}
          <Animated.View style={[styles.modalBackdrop, { opacity: fadeAnim }]}>
            <TouchableOpacity style={StyleSheet.absoluteFill} onPress={closeCart} activeOpacity={1} />
          </Animated.View>

          {/* Bottom Sheet Slides Up Smoothly */}
          <Animated.View style={[styles.modalContainer, { transform: [{ translateY: slideAnim }] }]}>
            <View style={styles.modalHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Ionicons name="cart" size={22} color={colors.gold} style={{ marginRight: 8 }} />
                <Text style={styles.modalTitle}>{t('cartTitle')}</Text>
              </View>
              <TouchableOpacity onPress={closeCart} style={styles.closeModalBtn}>
                <Ionicons name="close" size={26} color={colors.text} />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.cartList} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              {/* Cart Items List */}
              {cart.map(item => (
                <View key={item.id} style={styles.cartItem}>
                  <View style={styles.cartItemInfo}>
                    <Text style={styles.cartItemName}>{item.name}</Text>
                    <Text style={styles.cartItemPrice}>{item.price} RON / buc</Text>
                  </View>
                  <View style={styles.cartItemControls}>
                    <TouchableOpacity onPress={() => updateQuantity(item.id, -1)} style={styles.qtyBtn}>
                      <Ionicons name="remove" size={16} color={colors.text} />
                    </TouchableOpacity>
                    <Text style={styles.qtyText}>{item.quantity}</Text>
                    <TouchableOpacity onPress={() => updateQuantity(item.id, 1)} style={styles.qtyBtn}>
                      <Ionicons name="add" size={16} color={colors.text} />
                    </TouchableOpacity>
                    <TouchableOpacity onPress={() => removeFromCart(item.id)} style={styles.deleteBtn}>
                      <Ionicons name="trash-outline" size={18} color="#e57373" />
                    </TouchableOpacity>
                  </View>
                </View>
              ))}

              {!isLoggedIn && (
                <TouchableOpacity style={styles.guestNotice} onPress={() => promptAuth(t('connectingOrRegistering'))}>
                  <Ionicons name="person-circle-outline" size={22} color="#E92D79" />
                  <Text style={styles.guestNoticeText}>
                    Pentru trimitere ai nevoie de un cont gratuit (30 de secunde). Coșul rămâne, iar după cont revii direct aici.
                  </Text>
                </TouchableOpacity>
              )}

              {/* Order Mode Toggle: Ridicare vs Livrare */}
              <View style={styles.checkoutConfig}>
                <Text style={styles.configLabel}>Modalitate Comandă:</Text>
                <View style={styles.orderModeRow}>
                  <TouchableOpacity
                    style={[styles.orderModeBtn, fulfillmentType === 'pickup' && styles.orderModeBtnActive]}
                    onPress={() => setFulfillmentType('pickup')}
                  >
                    <Ionicons 
                      name="storefront-outline" 
                      size={18} 
                      color={fulfillmentType === 'pickup' ? '#12100e' : colors.text} 
                      style={{ marginRight: 6 }} 
                    />
                    <Text style={[styles.orderModeText, fulfillmentType === 'pickup' && styles.orderModeTextActive]}>
                      Ridicare din locație
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.orderModeBtn,
                      fulfillmentType === 'delivery' && styles.orderModeBtnActive,
                      !deliveryAvailability.isAvailable && styles.orderModeBtnDisabled
                    ]}
                    onPress={() => setFulfillmentType('delivery')}
                    disabled={!deliveryAvailability.isAvailable}
                  >
                    <Ionicons 
                      name="car-outline" 
                      size={18} 
                      color={fulfillmentType === 'delivery' ? '#12100e' : colors.text} 
                      style={{ marginRight: 6 }} 
                    />
                    <Text style={[styles.orderModeText, fulfillmentType === 'delivery' && styles.orderModeTextActive]}>
                      Livrare la domiciliu
                    </Text>
                  </TouchableOpacity>
                </View>

                {!deliveryAvailability.isAvailable && (
                  <View style={styles.deliveryClosedNotice}>
                    <Ionicons name="time-outline" size={18} color="#9b3a55" />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.deliveryClosedTitle}>Livrarea este închisă pentru astăzi</Text>
                      <Text style={styles.deliveryClosedText}>{deliveryAvailability.message}</Text>
                    </View>
                  </View>
                )}

                {/* Sub-config depending on mode */}
                {fulfillmentType === 'pickup' ? (
                  <View style={{ marginTop: 10 }}>
                    <Text style={styles.subConfigLabel}>Alege locația pentru ridicare:</Text>
                    <View style={styles.locationGrid}>
                      {locationNames.map(loc => (
                        <TouchableOpacity
                          key={loc}
                          style={[styles.pickerOption, styles.locationOption, pickupLocation === loc && styles.pickerOptionActive]}
                          onPress={() => setPickupLocation(loc)}
                        >
                          <Text style={[styles.pickerText, pickupLocation === loc && styles.pickerTextActive]}>
                            {/* „Emanuela - Cartierul Unirii” → „Cartierul Unirii” (înainte toate apăreau „Emanuela”) */}
                            {loc.includes(' - ') ? loc.split(' - ').slice(1).join(' - ') : loc}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                    {cartHasCampaignProducts(cart, seasonalCampaign) ? (
                      <CampaignPickupPicker
                        campaign={seasonalCampaign}
                        value={campaignPickupDate || getCampaignPickupOptions(seasonalCampaign)[0]?.key}
                        onChange={setCampaignPickupDate}
                        colors={colors}
                      />
                    ) : (<>
                    <Text style={[styles.subConfigLabel, { marginTop: 8 }]}>Când dorești să ridici?</Text>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pickupSlotsRow}>
                      {pickupSlots.map(slot => (
                        <TouchableOpacity
                          key={slot}
                          style={[styles.slotChip, pickupSlot === slot && styles.slotChipActive]}
                          onPress={() => setPickupSlot(slot)}
                        >
                          <Text style={[styles.slotChipText, pickupSlot === slot && styles.slotChipTextActive]}>{slot}</Text>
                        </TouchableOpacity>
                      ))}
                    </ScrollView>
                    {!locationOpenNow && pickupSlots.length ? (
                      <Text style={styles.slotClosedNote}>
                        Locația e închisă acum. Prima ridicare posibilă: {pickupSlots[0].replace(' (cât mai repede)', '')}.
                        {selectedLocationObj?.schedule ? ` Program: ${selectedLocationObj.schedule}.` : ''}
                      </Text>
                    ) : null}
                    </>)}
                    <View style={styles.skipQueueNotice}>
                      <Ionicons name="flash" size={16} color="#8a5d00" />
                      <Text style={styles.skipQueueText}>Comanda te așteaptă pregătită, cu cod de ridicare. Nu mai stai la coadă.</Text>
                    </View>
                  </View>
                ) : (
                  <View style={styles.deliveryFormContainer}>
                    {cartHasCampaignProducts(cart, seasonalCampaign) && (
                      <CampaignPickupPicker
                        campaign={seasonalCampaign}
                        delivery
                        value={campaignPickupDate || getCampaignPickupOptions(seasonalCampaign)[0]?.key}
                        onChange={setCampaignPickupDate}
                        colors={colors}
                      />
                    )}
                    <Text style={styles.subConfigLabel}>Adresă de livrare:</Text>
                    <TextInput
                      style={styles.deliveryInput}
                      placeholder="Strada, Număr, Bloc, Apartament, Interfon"
                      placeholderTextColor={colors.textMuted}
                      value={deliveryAddress}
                      onChangeText={setDeliveryAddress}
                    />
                    <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
                      {['Târgu Mureș', 'Câmpia Turzii'].map(c => (
                        <TouchableOpacity
                          key={c}
                          style={[styles.cityChip, deliveryCity === c && styles.cityChipActive]}
                          onPress={() => setDeliveryCity(c)}
                        >
                          <Text style={[styles.cityChipText, deliveryCity === c && styles.cityChipTextActive]}>{c}</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                    <TextInput
                      style={[styles.deliveryInput, { marginTop: 8 }]}
                      placeholder="Instrucțiuni curier (opțional)"
                      placeholderTextColor={colors.textMuted}
                      value={deliveryNotes}
                      onChangeText={setDeliveryNotes}
                    />
                  </View>
                )}

                {/* Surprise Someone Special (Gift Delivery) */}
                <View style={styles.giftCardSection}>
                  <TouchableOpacity
                    style={[styles.giftToggleRow, isGiftSurprise && styles.giftToggleRowActive]}
                    onPress={() => setIsGiftSurprise(!isGiftSurprise)}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, paddingRight: 12 }}>
                      <Text style={{ fontSize: 20, marginRight: 8 }}>🎁</Text>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.giftToggleTitle, isGiftSurprise && { color: colors.gold }]}>
                          Surprinde pe cineva drag (Comandă Cadou)
                        </Text>
                        <Text style={styles.giftToggleSubtitle}>
                          {fulfillmentType === 'delivery' ? 'Livrare cadou & felicitare caligrafică incluse gratuit' : 'Ambalaj de cadou & felicitare caligrafică incluse gratuit'}
                        </Text>
                      </View>
                    </View>
                    <Ionicons 
                      name={isGiftSurprise ? "checkbox" : "square-outline"} 
                      size={22} 
                      color={isGiftSurprise ? colors.gold : colors.textMuted} 
                    />
                  </TouchableOpacity>

                  {isGiftSurprise && (
                    <View style={styles.giftFieldsBox}>
                      <Text style={styles.subConfigLabel}>Numele persoanei dragi (Destinatar):</Text>
                      <TextInput
                        style={styles.deliveryInput}
                        placeholder="Ex: Maria Popescu"
                        placeholderTextColor={colors.textMuted}
                        value={giftRecipientName}
                        onChangeText={setGiftRecipientName}
                      />

                      <Text style={[styles.subConfigLabel, { marginTop: 8 }]}>Număr de telefon destinatar:</Text>
                      <TextInput
                        style={styles.deliveryInput}
                        placeholder="Ex: 0740 123 456 (pentru curier)"
                        placeholderTextColor={colors.textMuted}
                        keyboardType="phone-pad"
                        value={giftRecipientPhone}
                        onChangeText={setGiftRecipientPhone}
                      />

                      <Text style={[styles.subConfigLabel, { marginTop: 8 }]}>Mesajul tău pentru felicitare:</Text>
                      <TextInput
                        style={[styles.deliveryInput, { height: 65, textAlignVertical: 'top' }]}
                        placeholder="Ex: La mulți ani, mami dragă! Te iubim mult!"
                        placeholderTextColor={colors.textMuted}
                        multiline
                        value={giftCardMessage}
                        onChangeText={setGiftCardMessage}
                      />

                      <View style={styles.giftNoticePill}>
                        <Ionicons name="sparkles" size={14} color={colors.gold} />
                        <Text style={styles.giftNoticeText}>
                          💌 Personalul cofetăriei va transcrie manual mesajul tău pe o felicitare elegantă de lux cu sigiliu de ceară.
                        </Text>
                      </View>

                      <TouchableOpacity 
                        style={styles.anonymousToggleRow}
                        onPress={() => setGiftIsAnonymous(!giftIsAnonymous)}
                      >
                        <Ionicons 
                          name={giftIsAnonymous ? "checkbox" : "square-outline"} 
                          size={18} 
                          color={giftIsAnonymous ? colors.gold : colors.textMuted} 
                        />
                        <Text style={styles.anonymousToggleText}>
                          Păstrează expeditorul anonim până la deschiderea felicitării
                        </Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </View>

                {/* Clarified Timp de Pregătire (nu și pentru comenzile de Crăciun, care au zi fixă) */}
                {!cartHasCampaignProducts(cart, seasonalCampaign) && (
                <View style={styles.prepTimeBox}>
                  <Ionicons name="timer-outline" size={20} color={colors.gold} />
                  <View style={{ flex: 1, marginLeft: 10 }}>
                    <Text style={styles.prepTimeTitle}>Timp de pregătire: ~30-45 minute</Text>
                    <Text style={styles.prepTimeDesc}>
                      Fiecare produs este pregătit proaspăt și ambalat la temperatură controlată.
                    </Text>
                  </View>
                </View>
                )}

                <View style={styles.promoBox}>
                  <Text style={styles.configLabel}>Cod de reducere</Text>
                  <View style={styles.promoRow}>
                    <TextInput
                      style={[styles.deliveryInput, { flex: 1 }]}
                      value={promoCode}
                      onChangeText={(value) => setPromoCode(value.toUpperCase())}
                      placeholder="EMANUELA20"
                      placeholderTextColor={colors.textMuted}
                      autoCapitalize="characters"
                    />
                    <TouchableOpacity style={styles.applyPromoButton} onPress={applyPromoCode}>
                      <Text style={styles.applyPromoText}>Aplică</Text>
                    </TouchableOpacity>
                  </View>
                  {!!promoMessage && <Text style={[styles.promoFeedback, { color: selectedPromotion ? '#15803d' : '#b42318' }]}>{promoMessage}</Text>}
                  {automaticPromotion.valid && effectivePromotion.promotion.id === automaticPromotion.promotion.id && (
                    <Text style={styles.happyHourText}>⚡ {automaticPromotion.promotion.title || 'Happy Hour'} aplicat automat: -{automaticPromotion.discount.toFixed(2)} RON</Text>
                  )}
                </View>

                {/* Online Payment (Stripe) vs Cash */}
                <Text style={[styles.configLabel, { marginTop: 16 }]}>Metodă de Plată:</Text>
                <View style={styles.paymentMethodsRow}>
                  <TouchableOpacity
                    style={[styles.paymentMethodCard, { opacity: 0.55 }]}
                    onPress={() => Alert.alert('Plata online, în curând', 'Plata cu cardul online se activează în curând. Până atunci poți plăti cu cardul (POS) sau numerar la ridicare / livrare.')}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                      <Ionicons name="card" size={20} color={paymentMethod === 'card_stripe' ? colors.gold : colors.textMuted} />
                      <Text style={[styles.paymentMethodName, paymentMethod === 'card_stripe' && styles.paymentMethodNameActive]}>
                        Card online
                      </Text>
                    </View>
                    <Text style={styles.paymentMethodSub}>În curând</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.paymentMethodCard, paymentMethod === 'cash_pos' && styles.paymentMethodCardActive]}
                    onPress={() => setPaymentMethod('cash_pos')}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                      <Ionicons name="cash-outline" size={20} color={paymentMethod === 'cash_pos' ? colors.gold : colors.textMuted} />
                      <Text style={[styles.paymentMethodName, paymentMethod === 'cash_pos' && styles.paymentMethodNameActive]}>
                        La preluare / livrare
                      </Text>
                    </View>
                    <Text style={styles.paymentMethodSub}>Numerar sau Card POS</Text>
                  </TouchableOpacity>
                </View>
              </View>

              {/* Total and Checkout Button */}
              <View style={styles.modalFooter}>
                {discountAmount > 0 && (
                  <View style={styles.totalRow}>
                    <Text style={[styles.totalLabel, { color: '#15803d' }]}>{effectivePromotion.promotion.title || 'Reducere'}:</Text>
                    <Text style={[styles.totalValue, { color: '#15803d', fontSize: 16 }]}>-{discountAmount.toFixed(2)} RON</Text>
                  </View>
                )}
                {fulfillmentType === 'delivery' && (
                  <View style={styles.totalRow}>
                    <Text style={styles.totalLabel}>Livrare:</Text>
                    <Text style={[styles.totalValue, { fontSize: 16 }]}>
                      {transportFee > 0 ? `${transportFee.toFixed(2)} RON` : 'Gratuită'}
                    </Text>
                  </View>
                )}
                <View style={styles.totalRow}>
                  <Text style={styles.totalLabel}>Total Comandă:</Text>
                  <Text style={styles.totalValue}>{finalTotal.toFixed(2)} RON</Text>
                </View>

                <TouchableOpacity 
                  style={[styles.checkoutButton, isProcessingOrder && { opacity: 0.7 }]} 
                  onPress={handleCheckout}
                  disabled={isProcessingOrder}
                >
                  {isProcessingOrder ? (
                    <ActivityIndicator size="small" color="#1b1713" />
                  ) : (
                    <>
                      <Ionicons 
                        name={paymentMethod === 'card_stripe' ? "lock-closed-outline" : "paper-plane-outline"} 
                        size={20} 
                        color="#1b1713" 
                        style={{ marginRight: 8 }} 
                      />
                      <Text style={styles.checkoutButtonText}>
                        {paymentMethod === 'card_stripe' ? 'Plătește prin Stripe & Trimite' : 'Trimite Comanda'}
                      </Text>
                    </>
                  )}
                </TouchableOpacity>
              </View>
            </ScrollView>
          </Animated.View>
        </View>
      </Modal>

      <Modal
        visible={Boolean(orderConfirmation)}
        animationType="slide"
        transparent
        onRequestClose={() => setOrderConfirmation(null)}
      >
        <View style={styles.confirmationBackdrop}>
          <View style={styles.confirmationCard}>
            <View style={styles.confirmationIcon}>
              <Ionicons name="checkmark" size={28} color="#fff" />
            </View>
            <Text style={styles.confirmationEyebrow}>COMANDĂ ÎNREGISTRATĂ</Text>
            <Text style={styles.confirmationTitle}>Arată codul la ridicare</Text>
            <Text style={styles.confirmationDescription}>
              Echipa verifică comanda scanând acest cod QR. Îl poți spune și cu voce tare, cifră cu cifră.
            </Text>

            {orderConfirmation?.qrPayload && (
              <View style={styles.qrCard}>
                <QRCode
                  value={orderConfirmation.qrPayload}
                  size={174}
                  color="#28191D"
                  backgroundColor="#FFFFFF"
                />
              </View>
            )}

            <Text style={styles.pickupCodeLabel}>COD RIDICARE</Text>
            <Text style={styles.pickupCode}>{orderConfirmation?.pickupCode}</Text>
            <Text style={styles.confirmationOrderId}>Comanda #{orderConfirmation?.id?.slice(0, 8)}</Text>

            <View style={styles.confirmationMeta}>
              <View style={styles.confirmationMetaFull}>
                <Text style={styles.confirmationMetaLabel}>{orderConfirmation?.fulfillmentType === 'delivery' ? 'Livrare' : 'Locație'}</Text>
                <Text style={styles.confirmationMetaValue}>{orderConfirmation?.locationName}</Text>
              </View>
              {orderConfirmation?.pickupAt ? (
                <View>
                  <Text style={styles.confirmationMetaLabel}>{orderConfirmation?.fulfillmentType === 'delivery' ? 'Livrare' : 'Ridicare'}</Text>
                  <Text style={styles.confirmationMetaValue}>{orderConfirmation.pickupAt}</Text>
                </View>
              ) : null}
              <View>
                <Text style={styles.confirmationMetaLabel}>Total</Text>
                <Text style={styles.confirmationMetaValue}>{Number(orderConfirmation?.total || 0).toFixed(2)} RON</Text>
              </View>
            </View>

            <TouchableOpacity
              style={styles.confirmationButton}
              onPress={() => {
                setOrderConfirmation(null);
                // Urcăm în capul listei, unde apare „Comanda ta în curs” cu codul.
                listRef.current?.scrollToOffset?.({ offset: 0, animated: true });
              }}
            >
              <Text style={styles.confirmationButtonText}>Am salvat codul</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* AI Assistant Modal for On-Demand Pricing */}
      <AiInquiryModal
        visible={aiModalVisible}
        onClose={() => setAiModalVisible(false)}
        product={inquiryProduct}
      />
    </View>
  );
}

const getStyles = (colors) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg
  },
  quickOrderHero: {
    margin: 14,
    marginBottom: 4,
    borderRadius: 22,
    padding: 16,
    backgroundColor: '#28191D',
    flexDirection: 'row',
    alignItems: 'center',
    shadowColor: '#28191D',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.18,
    shadowRadius: 16,
    elevation: 5,
  },
  quickOrderIcon: {
    width: 44,
    height: 44,
    borderRadius: 15,
    backgroundColor: colors.gold,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  quickOrderCopy: {
    flex: 1,
  },
  quickOrderEyebrow: {
    color: '#F2BF78',
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 1.4,
  },
  quickOrderTitle: {
    color: '#fff',
    fontSize: 17,
    fontWeight: '900',
    marginTop: 2,
  },
  quickOrderText: {
    color: '#D9C8CE',
    fontSize: 10,
    lineHeight: 14,
    marginTop: 3,
  },
  quickOrderTime: {
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 8,
  },
  quickOrderTimeText: {
    color: '#fff',
    fontSize: 9,
    fontWeight: '800',
    marginTop: 3,
  },
  confirmationBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(32, 17, 22, 0.72)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20
  },
  confirmationCard: {
    width: '100%',
    maxWidth: 390,
    borderRadius: 28,
    backgroundColor: '#FFF8F2',
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingTop: 26,
    paddingBottom: 20
  },
  confirmationIcon: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#15803d',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14
  },
  confirmationEyebrow: {
    color: '#E92D79',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.8
  },
  confirmationTitle: {
    color: '#28191D',
    fontSize: 24,
    fontWeight: '800',
    marginTop: 5
  },
  confirmationDescription: {
    color: '#7c6060',
    fontSize: 12,
    lineHeight: 18,
    textAlign: 'center',
    marginTop: 8,
    marginBottom: 16
  },
  qrCard: {
    backgroundColor: '#fff',
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: '#F1D9E2'
  },
  pickupCodeLabel: {
    color: '#8a6d76',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 1.5,
    marginTop: 14
  },
  pickupCode: {
    color: '#28191D',
    fontSize: 31,
    fontWeight: '900',
    letterSpacing: 7,
    marginTop: 2
  },
  confirmationOrderId: {
    color: '#8a6d76',
    fontSize: 11,
    marginTop: 2
  },
  confirmationMetaFull: {
    width: '100%'
  },
  confirmationMeta: {
    width: '100%',
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 10,
    backgroundColor: '#fff',
    borderRadius: 14,
    padding: 13,
    marginTop: 16
  },
  confirmationMetaLabel: {
    color: '#9a8189',
    fontSize: 9,
    fontWeight: '700',
    textTransform: 'uppercase'
  },
  confirmationMetaValue: {
    color: '#28191D',
    fontSize: 12,
    fontWeight: '700',
    marginTop: 3
  },
  confirmationButton: {
    width: '100%',
    backgroundColor: '#E92D79',
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 16
  },
  confirmationButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '800'
  },
  categoryContainer: {
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: colors.cardBg
  },
  categoryScroll: {
    paddingHorizontal: 16
  },
  categoryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: colors.inputBg,
    marginRight: 8,
    borderWidth: 1,
    borderColor: 'transparent'
  },
  categoryButtonActive: {
    backgroundColor: colors.gold
  },
  secretCategoryButton: {
    borderColor: colors.gold,
    borderWidth: 1
  },
  categoryText: {
    color: colors.textMuted,
    marginLeft: 6,
    fontSize: 13,
    fontWeight: '600'
  },
  categoryTextActive: {
    color: '#12100e'
  },
  secretCategoryText: {
    color: colors.gold
  },
  listContent: {
    padding: 16,
    paddingBottom: 110
  },
  quickListContent: {
    paddingTop: 12,
  },
  quickColumn: {
    gap: 10,
  },
  quickProductCard: {
    flex: 1,
    minWidth: 0,
    marginBottom: 10,
    borderRadius: 18,
    overflow: 'hidden',
    backgroundColor: colors.cardBg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  quickImageWrap: {
    height: 118,
    position: 'relative',
    backgroundColor: colors.inputBg,
  },
  quickProductImage: {
    width: '100%',
    height: '100%',
  },
  quickImageFallback: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickInCartBadge: {
    position: 'absolute',
    top: 8,
    right: 8,
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 4,
    backgroundColor: '#28191D',
  },
  quickInCartText: {
    color: '#fff',
    fontSize: 9,
    fontWeight: '800',
  },
  liveDealBadge: {
    position: 'absolute',
    left: 8,
    top: 8,
    backgroundColor: '#ff7a00',
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 9,
    shadowColor: '#ff7a00',
    shadowOpacity: 0.3,
    shadowRadius: 8,
  },
  lastHourBadge: {
    backgroundColor: '#e92d79',
  },
  liveDealBadgeText: {
    color: '#fff',
    fontSize: 8,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  saleBadge: {
    position: 'absolute',
    left: 8,
    top: 8,
    backgroundColor: '#E92D79',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 9,
  },
  savePill: {
    backgroundColor: '#E92D79',
    borderRadius: 8,
    paddingHorizontal: 7,
    paddingVertical: 2,
    alignSelf: 'center',
  },
  savePillText: {
    color: '#fff',
    fontSize: 11,
    fontWeight: '800',
  },
  oldPrice: {
    color: colors.textMuted,
    fontSize: 11,
    textDecorationLine: 'line-through',
    marginBottom: 1,
  },
  dealPrice: {
    color: '#e92d79',
  },
  quickProductBody: {
    padding: 11,
  },
  quickProductName: {
    color: colors.text,
    fontSize: 13,
    lineHeight: 17,
    fontWeight: '800',
    minHeight: 34,
  },
  quickProductMeta: {
    color: colors.textMuted,
    fontSize: 10,
    marginTop: 2,
  },
  quickProductFooter: {
    minHeight: 38,
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  quickProductPrice: {
    flex: 1,
    color: colors.gold,
    fontSize: 12,
    fontWeight: '900',
    marginRight: 5,
  },
  quickAddButton: {
    width: 34,
    height: 34,
    borderRadius: 12,
    backgroundColor: colors.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickAskButton: {
    width: 34,
    height: 34,
    borderRadius: 12,
    backgroundColor: '#28191D',
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickQuantity: {
    height: 34,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.inputBg,
  },
  quickQuantityBtn: {
    width: 28,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickQuantityText: {
    color: colors.text,
    fontSize: 11,
    fontWeight: '900',
  },
  emptyState: {
    paddingTop: 60,
    alignItems: 'center',
    justifyContent: 'center'
  },
  emptyStateText: {
    color: colors.textMuted,
    fontSize: 13,
    marginTop: 12,
    textAlign: 'center'
  },
  productCard: {
    flexDirection: 'row',
    backgroundColor: colors.cardBg,
    borderRadius: 14,
    padding: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'space-between'
  },
  liveDealCard: {
    borderColor: '#f3a6c5',
    backgroundColor: '#fff8fb',
    shadowColor: '#e92d79',
    shadowOpacity: 0.08,
    shadowRadius: 10,
  },
  productImage: {
    width: 90,
    height: 100,
    borderRadius: 10,
    marginRight: 12,
    backgroundColor: '#eadfd8'
  },
  secretProductCard: {
    borderColor: colors.gold,
    borderWidth: 1.5
  },
  productInfo: {
    flex: 1,
    marginRight: 8
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4
  },
  productName: {
    color: colors.text,
    fontSize: 15,
    fontWeight: 'bold'
  },
  secretBadge: {
    backgroundColor: colors.gold,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    marginLeft: 8
  },
  secretBadgeText: {
    color: '#12100e',
    fontSize: 10,
    fontWeight: 'bold'
  },
  productDesc: {
    color: colors.textMuted,
    fontSize: 12,
    marginBottom: 6,
    lineHeight: 16
  },
  productDealRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 7,
    marginBottom: 5,
  },
  productDealLabel: {
    color: '#fff',
    backgroundColor: '#e92d79',
    fontSize: 8,
    fontWeight: '900',
    letterSpacing: 0.6,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
  },
  productDealStock: {
    color: '#9b3a55',
    fontSize: 10,
    fontWeight: '700',
  },
  productPriceRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 8,
  },
  productOldPrice: {
    color: colors.textMuted,
    fontSize: 12,
    textDecorationLine: 'line-through',
  },
  productPrice: {
    color: colors.gold,
    fontSize: 15,
    fontWeight: 'bold'
  },
  onDemandBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.inputBg,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    alignSelf: 'flex-start'
  },
  onDemandText: {
    color: colors.gold,
    fontSize: 11,
    fontWeight: 'bold',
    marginLeft: 4
  },
  addButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.gold,
    alignItems: 'center',
    justifyContent: 'center'
  },
  aiDialogButton: {
    backgroundColor: colors.champagne
  },
  secretAddButton: {
    backgroundColor: colors.text
  },
  toastContainer: {
    position: 'absolute',
    top: 10,
    left: 16,
    right: 16,
    zIndex: 9999
  },
  toastCard: {
    backgroundColor: colors.cardBg,
    borderRadius: 16,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: colors.gold,
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8
  },
  toastIconBox: {
    marginRight: 10
  },
  toastInfo: {
    flex: 1
  },
  toastTitle: {
    fontSize: 13,
    fontWeight: 'bold',
    color: colors.text
  },
  toastSubtitle: {
    fontSize: 12,
    color: colors.textMuted
  },
  toastCartBtn: {
    backgroundColor: colors.gold,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center'
  },
  toastCartBtnText: {
    fontSize: 11,
    fontWeight: 'bold',
    color: '#1b1713'
  },
  floatingCart: {
    position: 'absolute',
    bottom: 16,
    left: 16,
    right: 16,
    backgroundColor: colors.gold,
    flexDirection: 'row',
    borderRadius: 30,
    paddingVertical: 14,
    paddingHorizontal: 20,
    alignItems: 'center',
    justifyContent: 'space-between',
    elevation: 5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 5
  },
  cartLeft: {
    flexDirection: 'row',
    alignItems: 'center'
  },
  badgeCount: {
    backgroundColor: '#12100e',
    borderRadius: 10,
    paddingHorizontal: 6,
    paddingVertical: 2,
    marginLeft: 6
  },
  badgeText: {
    color: colors.gold,
    fontSize: 12,
    fontWeight: 'bold'
  },
  cartCenter: {
    color: '#12100e',
    fontSize: 15,
    fontWeight: 'bold'
  },
  cartRight: {
    color: '#12100e',
    fontSize: 15,
    fontWeight: 'bold'
  },
  modalWrapper: {
    flex: 1,
    justifyContent: 'flex-end'
  },
  modalBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.65)'
  },
  modalContainer: {
    backgroundColor: colors.cardBg,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    maxHeight: '90%',
    paddingBottom: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.2,
    shadowRadius: 10,
    elevation: 10
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 18,
    borderBottomWidth: 1,
    borderBottomColor: colors.border
  },
  modalTitle: {
    color: colors.text,
    fontSize: 17,
    fontWeight: 'bold'
  },
  closeModalBtn: {
    padding: 4
  },
  cartList: {
    paddingHorizontal: 16,
    paddingVertical: 10
  },
  cartItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    paddingBottom: 10
  },
  cartItemInfo: {
    flex: 1
  },
  cartItemName: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '600'
  },
  cartItemPrice: {
    color: colors.gold,
    fontSize: 12,
    marginTop: 2
  },
  cartItemControls: {
    flexDirection: 'row',
    alignItems: 'center'
  },
  qtyBtn: {
    backgroundColor: colors.inputBg,
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center'
  },
  qtyText: {
    color: colors.text,
    marginHorizontal: 10,
    fontSize: 14,
    fontWeight: 'bold'
  },
  deleteBtn: {
    marginLeft: 12,
    padding: 4
  },
  checkoutConfig: {
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: colors.border
  },
  configLabel: {
    color: colors.text,
    fontSize: 13,
    fontWeight: 'bold',
    marginBottom: 8
  },
  subConfigLabel: {
    color: colors.textMuted,
    fontSize: 12,
    marginBottom: 6
  },
  orderModeRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 10
  },
  orderModeBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: 12,
    backgroundColor: colors.inputBg,
    borderWidth: 1,
    borderColor: colors.border
  },
  orderModeBtnActive: {
    backgroundColor: colors.gold,
    borderColor: colors.gold
  },
  orderModeBtnDisabled: {
    opacity: 0.42
  },
  orderModeText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.text
  },
  orderModeTextActive: {
    color: '#12100e',
    fontWeight: 'bold'
  },
  deliveryClosedNotice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 9,
    padding: 11,
    marginBottom: 10,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: '#efccd9',
    backgroundColor: '#fff5f8'
  },
  deliveryClosedTitle: {
    color: '#542e3b',
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 2
  },
  deliveryClosedText: {
    color: '#795964',
    fontSize: 11,
    lineHeight: 16
  },
  rowPicker: {
    flexDirection: 'row',
    marginBottom: 8,
    gap: 8
  },
  pickerOption: {
    flex: 1,
    backgroundColor: colors.inputBg,
    paddingVertical: 9,
    borderRadius: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'transparent'
  },
  locationGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8
  },
  locationOption: {
    flex: 0,
    flexGrow: 1,
    flexBasis: '30%',
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 8
  },
  guestNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    marginBottom: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#F3C9DA',
    backgroundColor: '#FDF0F5'
  },
  guestNoticeText: {
    flex: 1,
    color: '#7A2148',
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600'
  },
  pickerOptionActive: {
    borderColor: colors.gold,
    backgroundColor: colors.goldMuted
  },
  pickerText: {
    color: colors.textMuted,
    fontSize: 13,
    fontWeight: 'bold',
    textAlign: 'center'
  },
  pickerTextActive: {
    color: colors.gold
  },
  pickupSlotsRow: {
    gap: 8,
    paddingBottom: 4
  },
  slotChip: {
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.inputBg,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 16
  },
  slotChipActive: {
    borderColor: colors.gold,
    backgroundColor: colors.goldMuted
  },
  slotChipText: {
    color: colors.textMuted,
    fontSize: 13,
    fontWeight: '600'
  },
  slotClosedNote: {
    color: colors.textMuted,
    fontSize: 12.5,
    lineHeight: 18,
    marginTop: 8
  },
  slotChipTextActive: {
    color: colors.gold
  },
  skipQueueNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: '#fff3c4',
    borderRadius: 10,
    padding: 10,
    marginTop: 9
  },
  skipQueueText: {
    flex: 1,
    color: '#6b4c00',
    fontSize: 11,
    lineHeight: 16,
    fontWeight: '600'
  },
  deliveryFormContainer: {
    marginTop: 6
  },
  deliveryInput: {
    backgroundColor: colors.inputBg,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    color: colors.text,
    fontSize: 13,
    borderWidth: 1,
    borderColor: colors.border
  },
  cityChip: {
    backgroundColor: colors.inputBg,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border
  },
  cityChipActive: {
    borderColor: colors.gold,
    backgroundColor: colors.goldMuted
  },
  cityChipText: {
    fontSize: 12,
    color: colors.textMuted
  },
  cityChipTextActive: {
    color: colors.gold,
    fontWeight: 'bold'
  },
  prepTimeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.inputBg,
    padding: 12,
    borderRadius: 12,
    marginTop: 12,
    borderWidth: 1,
    borderColor: colors.border
  },
  prepTimeTitle: {
    fontSize: 13,
    fontWeight: 'bold',
    color: colors.text
  },
  prepTimeDesc: {
    fontSize: 11,
    color: colors.textMuted,
    marginTop: 2
  },
  paymentMethodsRow: {
    gap: 8,
    marginTop: 4
  },
  promoBox: {
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.cardBg,
    borderRadius: 12,
    padding: 12,
    marginTop: 12
  },
  promoRow: {
    flexDirection: 'row',
    gap: 8
  },
  applyPromoButton: {
    justifyContent: 'center',
    backgroundColor: colors.gold,
    borderRadius: 10,
    paddingHorizontal: 15
  },
  applyPromoText: {
    color: '#fff',
    fontWeight: '800',
    fontSize: 12
  },
  promoFeedback: {
    marginTop: 7,
    fontSize: 11,
    fontWeight: '700'
  },
  happyHourText: {
    marginTop: 8,
    borderRadius: 8,
    backgroundColor: '#fff3c4',
    color: '#6b4c00',
    padding: 8,
    fontSize: 11,
    fontWeight: '800'
  },
  paymentMethodCard: {
    backgroundColor: colors.inputBg,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1.5,
    borderColor: colors.border
  },
  paymentMethodCardActive: {
    borderColor: colors.gold,
    backgroundColor: colors.goldMuted
  },
  paymentMethodName: {
    fontSize: 13,
    fontWeight: 'bold',
    color: colors.text,
    marginLeft: 8
  },
  paymentMethodNameActive: {
    color: colors.gold
  },
  paymentMethodSub: {
    fontSize: 11,
    color: colors.textMuted,
    marginTop: 4,
    marginLeft: 28
  },
  modalFooter: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: 16,
    marginTop: 14,
    paddingBottom: 24
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12
  },
  totalLabel: {
    color: colors.textMuted,
    fontSize: 14
  },
  totalValue: {
    color: colors.text,
    fontSize: 18,
    fontWeight: 'bold'
  },
  checkoutButton: {
    backgroundColor: colors.gold,
    borderRadius: 20,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row'
  },
  checkoutButtonText: {
    color: '#12100e',
    fontSize: 15,
    fontWeight: 'bold'
  },
  giftCardSection: {
    backgroundColor: colors.inputBg,
    borderRadius: 14,
    padding: 12,
    marginTop: 10,
    borderWidth: 1,
    borderColor: colors.border
  },
  giftToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between'
  },
  giftToggleRowActive: {
    marginBottom: 8
  },
  giftToggleTitle: {
    fontSize: 13,
    fontWeight: 'bold',
    color: colors.text
  },
  giftToggleSubtitle: {
    fontSize: 11,
    color: colors.textMuted,
    marginTop: 2
  },
  giftFieldsBox: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: 10,
    marginTop: 4
  },
  giftNoticePill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.cardBg,
    padding: 8,
    borderRadius: 8,
    marginTop: 8,
    gap: 6,
    borderWidth: 1,
    borderColor: colors.border
  },
  giftNoticeText: {
    fontSize: 11,
    color: colors.textMuted,
    flex: 1,
    lineHeight: 15
  },
  anonymousToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 8,
    gap: 8
  },
  anonymousToggleText: {
    fontSize: 11,
    color: colors.textMuted
  }
});

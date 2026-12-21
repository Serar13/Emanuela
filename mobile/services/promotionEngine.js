export const LAST_HOUR_MAX_PER_ORDER = 20;

const toDate = (value) => {
  if (!value) return null;
  if (typeof value.toDate === 'function') return value.toDate();
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

const parseTime = (value) => {
  if (!value || !/^\d{2}:\d{2}$/.test(value)) return null;
  const [hours, minutes] = value.split(':').map(Number);
  return hours * 60 + minutes;
};

const normalizeItem = (item) => ({
  productId: item.product?.id || item.productId || item.id || '',
  categoryId: item.product?.categoryId || item.product?.category || item.categoryId || item.category || '',
  price: Number(item.product?.price ?? item.price) || 0,
  quantity: Number(item.quantity) || 1,
});

export function evaluatePromotion(promotion, { items = [], subtotal = 0, now = new Date() } = {}) {
  if (!promotion || promotion.active === false) return { valid: false, reason: 'Promoția nu este activă.' };
  const startsAt = toDate(promotion.startsAt);
  const endsAt = toDate(promotion.endsAt);
  if ((startsAt && now < startsAt) || (endsAt && now > endsAt)) {
    return { valid: false, reason: 'Promoția nu este disponibilă în acest interval.' };
  }
  const activeDays = Array.isArray(promotion.activeDays) ? promotion.activeDays.map(Number) : [];
  if (activeDays.length && !activeDays.includes(now.getDay())) {
    return { valid: false, reason: 'Promoția nu este disponibilă astăzi.' };
  }
  const start = parseTime(promotion.dailyStartTime);
  const end = parseTime(promotion.dailyEndTime);
  if (start !== null && end !== null) {
    const current = now.getHours() * 60 + now.getMinutes();
    const inWindow = start <= end ? current >= start && current <= end : current >= start || current <= end;
    if (!inWindow) return { valid: false, reason: 'Happy Hour nu este activ acum.' };
  }
  if (Number(promotion.maxUses) > 0 && Number(promotion.usedCount) >= Number(promotion.maxUses)) {
    return { valid: false, reason: 'Codul și-a atins limita de utilizări.' };
  }
  if (promotion.promotionKind === 'last_hour' && Number(promotion.remainingQuantity) <= 0) {
    return { valid: false, reason: 'Lotul promoțional s-a epuizat.' };
  }
  if (subtotal < (Number(promotion.minimumOrder) || 0)) {
    return { valid: false, reason: `Comanda minimă este ${Number(promotion.minimumOrder).toFixed(2)} RON.` };
  }
  const eligibleItems = items.map(normalizeItem).filter((item) => {
    if (promotion.targetProductId && item.productId !== promotion.targetProductId) return false;
    if (promotion.targetCategoryId && item.categoryId !== promotion.targetCategoryId) return false;
    return true;
  });
  let discountedQuantity = eligibleItems.reduce((sum, item) => sum + item.quantity, 0);
  let eligible = eligibleItems.reduce((sum, item) => sum + item.price * item.quantity, 0);
  if (promotion.promotionKind === 'last_hour') {
    // Cel mult 20 de bucăți cu reducere pe comandă (aceeași limită ca în firestore.rules).
    const available = Math.min(Number(promotion.remainingQuantity) || 0, LAST_HOUR_MAX_PER_ORDER);
    let remaining = available;
    eligible = eligibleItems.reduce((sum, item) => {
      const quantity = Math.min(item.quantity, remaining);
      remaining -= quantity;
      return sum + item.price * quantity;
    }, 0);
    discountedQuantity = Math.min(discountedQuantity, available);
  }
  if (!eligible) return { valid: false, reason: 'Produsele din coș nu sunt eligibile.' };
  let discount = promotion.discountType === 'fixed'
    ? Number(promotion.discountValue) || 0
    : eligible * (Number(promotion.discountValue) || 0) / 100;
  if (Number(promotion.maximumDiscount) > 0) discount = Math.min(discount, Number(promotion.maximumDiscount));
  discount = Math.max(0, Math.min(discount, subtotal));
  return discount ? { valid: true, discount, discountedQuantity, promotion } : { valid: false, reason: 'Reducerea nu se aplică acestui coș.' };
}

export function findBestPromotion(promotions, options, code = '') {
  const normalizedCode = code.trim().toUpperCase();
  const candidates = (promotions || []).filter((promotion) => normalizedCode
    ? String(promotion.code || '').trim().toUpperCase() === normalizedCode
    : ['happy_hour', 'last_hour'].includes(promotion.promotionKind) && !promotion.requiresCode);
  if (normalizedCode && !candidates.length) return { valid: false, reason: 'Codul introdus nu există.' };
  const evaluated = candidates.map((promotion) => evaluatePromotion(promotion, options));
  return evaluated.filter((result) => result.valid).sort((a, b) => b.discount - a.discount)[0]
    || evaluated[0]
    || { valid: false, reason: '' };
}

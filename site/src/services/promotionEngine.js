const toDate = (value) => {
  if (!value) return null;
  if (typeof value.toDate === 'function') return value.toDate();
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

export const LAST_HOUR_MAX_PER_ORDER = 20;

const minutesOfDay = (date) => date.getHours() * 60 + date.getMinutes();

const parseTime = (value) => {
  if (!value || !/^\d{2}:\d{2}$/.test(value)) return null;
  const [hours, minutes] = value.split(':').map(Number);
  return hours * 60 + minutes;
};

const isInSchedule = (promotion, now) => {
  const startsAt = toDate(promotion.startsAt);
  const endsAt = toDate(promotion.endsAt);
  if (startsAt && now < startsAt) return false;
  if (endsAt && now > endsAt) return false;

  const activeDays = Array.isArray(promotion.activeDays) ? promotion.activeDays.map(Number) : [];
  if (activeDays.length && !activeDays.includes(now.getDay())) return false;

  const start = parseTime(promotion.dailyStartTime);
  const end = parseTime(promotion.dailyEndTime);
  if (start !== null && end !== null) {
    const current = minutesOfDay(now);
    const inWindow = start <= end
      ? current >= start && current <= end
      : current >= start || current <= end;
    if (!inWindow) return false;
  }
  return true;
};

const normalizeItem = (item) => ({
  productId: item.product?.id || item.productId || item.id || '',
  categoryId: item.product?.categoryId || item.product?.category || item.categoryId || item.category || '',
  price: Number(item.product?.price ?? item.price) || 0,
  quantity: Number(item.quantity) || 1,
});

const eligibleSubtotal = (promotion, items) => items
  .map(normalizeItem)
  .filter((item) => {
    if (promotion.targetProductId && item.productId !== promotion.targetProductId) return false;
    if (promotion.targetCategoryId && item.categoryId !== promotion.targetCategoryId) return false;
    return true;
  })
  .reduce((sum, item) => sum + item.price * item.quantity, 0);

export function evaluatePromotion(promotion, { items = [], subtotal = 0, now = new Date() } = {}) {
  if (!promotion || promotion.active === false) return { valid: false, reason: 'Promoția nu este activă.' };
  if (!isInSchedule(promotion, now)) return { valid: false, reason: 'Promoția nu este disponibilă în acest interval.' };
  if (Number(promotion.maxUses) > 0 && Number(promotion.usedCount) >= Number(promotion.maxUses)) {
    return { valid: false, reason: 'Codul și-a atins limita de utilizări.' };
  }
  if (promotion.promotionKind === 'last_hour' && Number(promotion.remainingQuantity) <= 0) {
    return { valid: false, reason: 'Lotul promoțional s-a epuizat.' };
  }
  if (subtotal < (Number(promotion.minimumOrder) || 0)) {
    return { valid: false, reason: `Comanda minimă este ${Number(promotion.minimumOrder).toFixed(2)} RON.` };
  }

  let eligible = eligibleSubtotal(promotion, items);
  let discountedQuantity = items.reduce((sum, item) => sum + (Number(item.quantity) || 1), 0);
  if (promotion.promotionKind === 'last_hour') {
    // Cel mult 20 de bucăți cu reducere pe comandă (aceeași limită ca în firestore.rules),
    // iar la stoc se scad doar bucățile eligibile, nu tot coșul.
    const available = Math.min(Number(promotion.remainingQuantity) || 0, LAST_HOUR_MAX_PER_ORDER);
    let remaining = available;
    const eligibleItems = items.filter((item) => {
      if (promotion.targetProductId && item.productId !== promotion.targetProductId) return false;
      if (promotion.targetCategoryId && item.categoryId !== promotion.targetCategoryId) return false;
      return true;
    });
    eligible = eligibleItems.reduce((sum, item) => {
      const quantity = Math.min(Number(item.quantity) || 1, remaining);
      remaining -= quantity;
      return sum + (Number(item.price) || 0) * quantity;
    }, 0);
    discountedQuantity = available - remaining;
  }
  if (eligible <= 0) return { valid: false, reason: 'Produsele din coș nu sunt eligibile.' };

  let discount = promotion.discountType === 'fixed'
    ? Number(promotion.discountValue) || 0
    : eligible * (Number(promotion.discountValue) || 0) / 100;
  if (Number(promotion.maximumDiscount) > 0) {
    discount = Math.min(discount, Number(promotion.maximumDiscount));
  }
  discount = Math.max(0, Math.min(discount, subtotal));
  if (!discount) return { valid: false, reason: 'Promoția nu generează o reducere pentru acest coș.' };

  return { valid: true, discount, discountedQuantity, eligibleSubtotal: eligible, promotion };
}

export function findBestPromotion(promotions, options, code = '') {
  const normalizedCode = code.trim().toUpperCase();
  const candidates = (promotions || []).filter((promotion) => {
    if (normalizedCode) return String(promotion.code || '').trim().toUpperCase() === normalizedCode;
    return ['happy_hour', 'last_hour'].includes(promotion.promotionKind) && !promotion.requiresCode;
  });

  if (normalizedCode && candidates.length === 0) {
    return { valid: false, reason: 'Codul introdus nu există.' };
  }

  const evaluated = candidates.map((promotion) => evaluatePromotion(promotion, options));
  const valid = evaluated.filter((result) => result.valid).sort((a, b) => b.discount - a.discount);
  return valid[0] || evaluated[0] || { valid: false, reason: '' };
}


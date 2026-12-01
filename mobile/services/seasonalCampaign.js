// Campania de sezon (ex. Oferta de Crăciun), citită live din documentul Firestore
// siteContent/seasonalCampaign. Încă nu există un ecran în webadmin pentru el:
// adminul îl editează în consola Firebase. Implicit e oprită: aplicația nu arată
// nimic până când documentul nu are `active: true`.
//
// Exemplu de document:
// {
//   active: true, id: 'craciun-2026', title: 'Oferta de Crăciun',
//   categoryId: 'oferta-craciun',
//   orderFrom: '2026-11-29', orderUntil: '2026-12-18',
//   pickupDates: ['2026-12-22', '2026-12-23', '2026-12-24'],
//   goldenTicket: {
//     enabled: true, productIds: ['cutie-asortata-premium', 'cutie-asortata-deluxe'],
//     appOrdersEligible: false,      // vezi regulamentul: canalele oficiale sunt site-ul și locațiile
//     prizes: '5.000 · 2.500 · 1.000 lei', claimUntil: '2027-01-31',
//     whatsapp: '+40 755 047 191', email: 'officeemalab@gmail.com', hashtag: '#GoldenTicketEmanuela',
//     rulesUrl: 'https://laboratoremanuela.ro/golden-ticket/'
//   }
// }

export const DEFAULT_SEASONAL_CAMPAIGN = { active: false };

// Temele pe care adminul le poate porni din webadmin (Campanii). Documentul
// siteContent/seasonalCampaign are `theme`; fără el (documente vechi) e „craciun”.
export const SEASONAL_THEMES = {
  craciun: {
    id: 'craciun', label: 'Crăciun', emoji: '🎄', effect: 'snow',
    splashLine: 'Sărbători cu bunătate', splashSub: 'Oferta de Crăciun',
    bannerBg: '#1F5C4A', bannerBorder: '#C9962B', accent: '#C9962B',
    splashBg: '#F4F8F5', splashBlob: '#CFE6DB',
  },
  paste: {
    id: 'paste', label: 'Paște', emoji: '🐣', effect: 'eggs',
    splashLine: 'Paște fericit', splashSub: 'Dulciuri de Paște',
    bannerBg: '#7B5BB5', bannerBorder: '#F2BF78', accent: '#F2BF78',
    splashBg: '#FFF9EC', splashBlob: '#E9DDF7',
  },
};

export function campaignTheme(campaign) {
  if (!isCampaignActive(campaign)) return null;
  return SEASONAL_THEMES[campaign.theme || 'craciun'] || SEASONAL_THEMES.craciun;
}

const TIME_ZONE = 'Europe/Bucharest';

/** Data de azi în fusul orar al cofetăriei, ca „AAAA-LL-ZZ”. */
export function todayKey(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(now);
  const get = (type) => parts.find((p) => p.type === type)?.value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}

const ZILE = ['Duminică', 'Luni', 'Marți', 'Miercuri', 'Joi', 'Vineri', 'Sâmbătă'];
const LUNI = ['ianuarie', 'februarie', 'martie', 'aprilie', 'mai', 'iunie', 'iulie',
  'august', 'septembrie', 'octombrie', 'noiembrie', 'decembrie'];

const parseKey = (key) => {
  const [y, m, d] = String(key || '').split('-').map(Number);
  return y && m && d ? { y, m, d, weekday: new Date(Date.UTC(y, m - 1, d, 12)).getUTCDay() } : null;
};

/** „2026-12-22” → „Marți, 22 decembrie” (fără să depindă de datele de limbă ale telefonului). */
export function formatPickupDate(key) {
  const p = parseKey(key);
  return p ? `${ZILE[p.weekday]}, ${p.d} ${LUNI[p.m - 1]}` : String(key || '');
}

/** „2026-12-18” → „18 decembrie”. */
export function formatShortDate(key) {
  const p = parseKey(key);
  return p ? `${p.d} ${LUNI[p.m - 1]}` : String(key || '');
}

/** „2027-01-31” → „31 ianuarie 2027”. */
export function formatLongDate(key) {
  const p = parseKey(key);
  return p ? `${p.d} ${LUNI[p.m - 1]} ${p.y}` : String(key || '');
}

/** Pornită din webadmin și, dacă are fereastră de afișare (showFrom/showUntil), în interiorul ei. */
export function isCampaignActive(campaign, now = new Date()) {
  if (!campaign || !campaign.active) return false;
  const today = todayKey(now);
  if (campaign.showFrom && today < campaign.showFrom) return false;
  if (campaign.showUntil && today > campaign.showUntil) return false;
  return true;
}

/** Comenzile pentru campanie se primesc doar între orderFrom și orderUntil (inclusiv). */
export function isCampaignOrderWindowOpen(campaign, now = new Date()) {
  if (!isCampaignActive(campaign)) return false;
  const today = todayKey(now);
  if (campaign.orderFrom && today < campaign.orderFrom) return false;
  if (campaign.orderUntil && today > campaign.orderUntil) return false;
  return true;
}

export function isCampaignProduct(product, campaign) {
  if (!isCampaignActive(campaign) || !product) return false;
  const categoryId = product.categoryId || product.category;
  return Boolean(campaign.categoryId && categoryId === campaign.categoryId);
}

export function cartHasCampaignProducts(cart, campaign) {
  return (cart || []).some((item) => isCampaignProduct(item, campaign));
}

/** Produsul poate conține un Golden Ticket (doar dacă regulamentul include comenzile din aplicație). */
export function showsGoldenTicket(product, campaign) {
  const gt = campaign?.goldenTicket;
  if (!isCampaignActive(campaign) || !gt?.enabled || !gt.appOrdersEligible) return false;
  return (gt.productIds || []).includes(product?.id);
}

/** Zilele de ridicare oferite la checkout pentru o comandă de campanie. */
export function getCampaignPickupOptions(campaign) {
  return (campaign?.pickupDates || []).map((key) => ({ key, label: formatPickupDate(key) }));
}

/** Rezumatul afișat în bannerul din catalog. */
export function describeCampaign(campaign) {
  if (!isCampaignActive(campaign)) return '';
  const dates = campaign.pickupDates || [];
  const first = dates[0];
  const last = dates[dates.length - 1];
  // „22–24 decembrie” în aceeași lună, „29 aprilie–1 mai” când trece în luna următoare.
  const sameMonth = first && last && first.slice(0, 7) === last.slice(0, 7);
  const pickup = dates.length
    ? `ridicare ${sameMonth ? formatShortDate(first).split(' ')[0] : formatShortDate(first)}${last !== first ? `–${formatShortDate(last)}` : ''}`
    : '';
  const until = campaign.orderUntil ? `comenzi până pe ${formatShortDate(campaign.orderUntil)}` : '';
  return [until, pickup].filter(Boolean).join('\n');
}

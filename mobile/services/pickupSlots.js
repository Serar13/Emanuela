// Orele de ridicare oferite la coș, calculate din programul locației (câmpul text
// `schedule` din webadmin → Locații, ex. „Luni-Sâmbătă 08:00-20:00; Duminică 10:00-16:00”).
// Înainte erau fixe („Cât mai repede (30-45 min)”, „În 60 minute”...) și se puteau alege
// și la 21:00 sau când locația era închisă.

const TIME_ZONE = 'Europe/Bucharest';
export const PREP_MINUTES = 45;      // cât durează pregătirea unei comenzi
const STEP = 15;                     // rotunjim la sfert de oră
const DEFAULT_SCHEDULE = 'Luni-Sâmbătă 08:00-20:00; Duminică 10:00-16:00';

// 0 = duminică ... 6 = sâmbătă (ca Date.getDay)
const DAY_NAMES = ['Duminică', 'Luni', 'Marți', 'Miercuri', 'Joi', 'Vineri', 'Sâmbătă'];
const strip = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const DAY_KEYS = ['duminica', 'luni', 'marti', 'miercuri', 'joi', 'vineri', 'sambata'];
const dayIndex = (word) => {
  const w = strip(word).replace(/[^a-z]/g, '');
  if (!w) return -1;
  return DAY_KEYS.findIndex((k) => k === w || (w.length >= 2 && k.startsWith(w)));
};
const toMin = (hh, mm) => Number(hh) * 60 + Number(mm);

/** „Luni-Sâmbătă 08:00-20:00; Duminică 10:00-16:00” → { 0: [600, 960], 1: [480, 1200], ... } (null = închis). */
export function parseSchedule(text) {
  const hours = {};
  // Fiecare grup: „<zile> <HH:MM-HH:MM>” sau „<zile> închis”, separate prin ; , sau rând nou.
  const re = /([^\d;|\n]*?)\s*:?\s*(?:(\d{1,2})[:.](\d{2})\s*[-–—]\s*(\d{1,2})[:.](\d{2})|(închis|inchis))/gi;
  let match;
  while ((match = re.exec(String(text || ''))) !== null) {
    const dayPart = match[1].replace(/^[\s,;]+|[\s,:]+$/g, '');
    let days = [];
    if (/zilnic|toate zilele|non-?stop/.test(strip(dayPart))) days = [0, 1, 2, 3, 4, 5, 6];
    else {
      for (const chunk of dayPart.split(/[,]/)) {
        const range = chunk.split(/\s*[-–—]\s*/).map(dayIndex);
        if (range.length === 2 && range[0] >= 0 && range[1] >= 0) {
          for (let d = range[0]; ; d = (d + 1) % 7) { days.push(d); if (d === range[1]) break; }
        } else if (range.length === 1 && range[0] >= 0) days.push(range[0]);
      }
    }
    for (const d of days) hours[d] = match[6] ? null : [toMin(match[2], match[3]), toMin(match[4], match[5])];
  }
  return Object.values(hours).some(Boolean) ? hours : null;
}

function bucharestNow(now) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: TIME_ZONE, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(now);
  const get = (t) => parts.find((p) => p.type === t)?.value;
  const weekday = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(get('weekday'));
  return { weekday, minutes: Number(get('hour')) * 60 + Number(get('minute')) };
}

const hhmm = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const roundUp = (m) => Math.ceil(m / STEP) * STEP;

/**
 * Până la `max` ore de ridicare, toate în programul locației.
 * Etichetele sunt și ce vede personalul pe comandă: „Azi, 10:15 (cât mai repede)”, „Mâine, 09:00”, „Luni, 09:00”.
 */
export function getPickupSlots(schedule, now = new Date(), max = 4) {
  const hours = parseSchedule(schedule) || parseSchedule(DEFAULT_SCHEDULE);
  const { weekday, minutes } = bucharestNow(now);
  const slots = [];
  for (let offset = 0; offset < 8 && slots.length < max; offset++) {
    const day = (weekday + offset) % 7;
    const h = hours[day];
    if (!h) continue;
    const [open, close] = h;
    const earliest = offset === 0 ? Math.max(roundUp(minutes + PREP_MINUTES), open + 30) : open + 30;
    const last = close - STEP; // ultima ridicare: cu un sfert de oră înainte de închidere
    if (earliest > last) continue;
    const dayLabel = offset === 0 ? 'Azi' : offset === 1 ? 'Mâine' : DAY_NAMES[day];
    const candidates = [earliest];
    for (let m = earliest + 60; m <= last && candidates.length < max; m += 60) candidates.push(m);
    candidates.forEach((m, i) => {
      if (slots.length >= max) return;
      const asap = offset === 0 && i === 0 && earliest === roundUp(minutes + PREP_MINUTES);
      slots.push(`${dayLabel}, ${hhmm(m)}${asap ? ' (cât mai repede)' : ''}`);
    });
    if (offset === 0 && slots.length >= 2) break; // azi are destule ore; nu amestecăm cu mâine
  }
  return slots;
}

/** Locația e deschisă acum? (pentru mesajul de sub ore) */
export function isLocationOpenNow(schedule, now = new Date()) {
  const hours = parseSchedule(schedule) || parseSchedule(DEFAULT_SCHEDULE);
  const { weekday, minutes } = bucharestNow(now);
  const h = hours[weekday];
  return Boolean(h && minutes >= h[0] && minutes < h[1]);
}

// Verifică ora de ridicare aleasă pe site față de programul locației (câmpul text
// `schedule` din webadmin → Locații). Același parser ca în aplicație
// (mobile/services/pickupSlots.js), ca regulile să fie identice.
const PREP_MINUTES = 45;
const DEFAULT_SCHEDULE = 'Luni-Sâmbătă 08:00-20:00; Duminică 10:00-16:00';

// 0 = duminică ... 6 = sâmbătă (ca Date.getDay)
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

const hhmm = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

/**
 * value = „AAAA-LL-ZZTHH:MM” din <input type="datetime-local">, citit ca oră din România.
 * Întoarce '' dacă e în regulă, altfel mesajul pentru client.
 */
export function pickupTimeProblem(schedule, value, now = new Date()) {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(String(value || ''));
  if (!m) return 'Te rugăm să alegi data și ora ridicării.';
  const hours = parseSchedule(schedule) || parseSchedule(DEFAULT_SCHEDULE);
  const weekday = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], 12)).getUTCDay();
  const minutes = +m[4] * 60 + +m[5];
  const h = hours[weekday];
  const program = schedule ? ` Program: ${schedule}.` : '';
  if (!h) return `Locația e închisă în ziua aleasă.${program}`;
  if (minutes < h[0] + 30 || minutes > h[1] - 15) {
    return `Alege o oră între ${hhmm(h[0] + 30)} și ${hhmm(h[1] - 15)} în ziua aceea (avem nevoie de timp să pregătim comanda).${program}`;
  }
  const chosen = new Date(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:00`);
  if (chosen.getTime() < now.getTime() + PREP_MINUTES * 60000) {
    return 'Avem nevoie de cel puțin 45 de minute să pregătim comanda. Alege o oră puțin mai târziu.';
  }
  return '';
}

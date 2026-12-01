// Campania de sezon (Crăciun / Paște), pornită din webadmin → Campanii.
// Documentul siteContent/seasonalCampaign e citit live; ultima valoare e ținută
// în localStorage ca tema să apară din prima secundă la următoarea vizită.
import { useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase';

const CACHE_KEY = 'emanuela_seasonal_campaign';

export const SEASONAL_THEMES = {
  craciun: { id: 'craciun', label: 'Crăciun', emoji: '🎄', effect: 'snow', splashLine: 'Sărbători cu bunătate', accent: '#1f5c4a' },
  paste: { id: 'paste', label: 'Paște', emoji: '🐣', effect: 'eggs', splashLine: 'Paște fericit', accent: '#7b5bb5' },
};

const todayKey = () => {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Bucharest', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
  const g = (t) => p.find((x) => x.type === t)?.value;
  return `${g('year')}-${g('month')}-${g('day')}`;
};

export function isCampaignActive(c) {
  if (!c || !c.active) return false;
  const today = todayKey();
  if (c.showFrom && today < c.showFrom) return false;
  if (c.showUntil && today > c.showUntil) return false;
  return true;
}

export function campaignTheme(c) {
  if (!isCampaignActive(c)) return null;
  return SEASONAL_THEMES[c.theme || 'craciun'] || SEASONAL_THEMES.craciun;
}

const readCache = () => {
  try { return JSON.parse(localStorage.getItem(CACHE_KEY) || 'null'); } catch { return null; }
};

let current = readCache();
const listeners = new Set();
let started = false;

function start() {
  if (started) return;
  started = true;
  onSnapshot(
    doc(db, 'siteContent', 'seasonalCampaign'),
    (snap) => {
      current = snap.exists() ? snap.data() : null;
      try { localStorage.setItem(CACHE_KEY, JSON.stringify(current)); } catch { /* ignorăm */ }
      listeners.forEach((fn) => fn(current));
    },
    () => { /* fără campanie dacă nu se poate citi */ }
  );
}

export function useSeasonalCampaign() {
  const [campaign, setCampaign] = useState(current);
  useEffect(() => {
    start();
    listeners.add(setCampaign);
    return () => listeners.delete(setCampaign);
  }, []);
  return campaign;
}

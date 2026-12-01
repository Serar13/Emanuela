// Efecte de sezon pe site: ninsoare (Crăciun) sau ouă de Paște. Doar decor:
// nu prinde click-uri, se oprește la „reduce motion”, se vede cât timp campania
// e pornită în webadmin.
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { campaignTheme, useSeasonalCampaign } from '../services/seasonalCampaign';
import './SeasonalTheme.css';

const EGG_COLORS = ['#f9c5d8', '#bfe3f5', '#ffe08a', '#cdebc5', '#e3cff5', '#ffd0a8'];
const r = (a, b) => a + Math.random() * (b - a);

function useParticles(effect, count) {
  return useMemo(() => Array.from({ length: count }, (_, i) => ({
    id: i,
    left: r(0, 100),
    size: effect === 'snow' ? r(3, 8) : r(16, 26),
    dur: effect === 'snow' ? r(9, 16) : r(12, 20),
    delay: -r(0, 18),
    drift: r(-60, 60),
    opacity: effect === 'snow' ? r(0.45, 0.95) : r(0.85, 1),
    color: EGG_COLORS[i % EGG_COLORS.length],
    kind: effect === 'snow' ? 'flake' : ['egg', 'egg', 'egg', 'tulip', 'chick'][i % 5],
    spin: r(-40, 40),
  })), [effect, count]);
}

function Particles({ effect, count }) {
  const parts = useParticles(effect, count);
  return parts.map((p) => (
    <span
      key={p.id}
      className={`sx-p sx-${p.kind}`}
      style={{
        left: `${p.left}%`,
        '--s': `${p.size}px`,
        '--c': p.color,
        '--drift': `${p.drift}px`,
        '--spin': `${p.spin * 6}deg`,
        opacity: p.opacity,
        animationDuration: `${p.dur}s`,
        animationDelay: `${p.delay}s`,
      }}
    >
      {p.kind === 'tulip' ? '🌷' : p.kind === 'chick' ? '🐣' : null}
    </span>
  ));
}

const LUNI = ['ianuarie', 'februarie', 'martie', 'aprilie', 'mai', 'iunie', 'iulie', 'august', 'septembrie', 'octombrie', 'noiembrie', 'decembrie'];
const shortDate = (key) => {
  const [y, m, d] = String(key || '').split('-').map(Number);
  return y && m && d ? `${d} ${LUNI[m - 1]}` : '';
};

/** Strat peste tot site-ul + o etichetă mică, care se poate închide, spre oferta campaniei. */
export default function SeasonalTheme() {
  const campaign = useSeasonalCampaign();
  const theme = campaignTheme(campaign);
  const [closed, setClosed] = useState(() => {
    try { return sessionStorage.getItem('emanuela_pill_closed') === '1'; } catch { return false; }
  });
  if (!theme) return null;
  const until = shortDate(campaign.orderUntil);
  const close = () => {
    setClosed(true);
    try { sessionStorage.setItem('emanuela_pill_closed', '1'); } catch { /* ignorăm */ }
  };
  return (
    <>
      <div className={`sx-layer sx-theme-${theme.id}`} aria-hidden="true">
        <Particles effect={theme.effect} count={theme.effect === 'snow' ? 60 : 16} />
      </div>
      {!closed && (
        <div className={`sx-pill sx-theme-${theme.id}`}>
          <Link to="/meniu" className="sx-pill-link">
            <span className="sx-pill-emoji">{theme.emoji}</span>
            <span className="sx-pill-text">
              <strong>{campaign.title || `Oferta de ${theme.label}`}</strong>
              {until ? <small>comenzi până pe {until}</small> : null}
            </span>
            <span className="sx-pill-go">Vezi ofertele →</span>
          </Link>
          <button type="button" className="sx-pill-x" onClick={close} aria-label="Închide mesajul">×</button>
        </div>
      )}
    </>
  );
}

/** Decor pentru ecranul de pornire (ouă împrăștiate / brazi + ninsoare mai deasă). */
export function SeasonalSplashArt() {
  const theme = campaignTheme(useSeasonalCampaign());
  if (!theme) return null;
  return (
    <>
      <div className={`sx-splash-art sx-theme-${theme.id}`} aria-hidden="true">
        {theme.id === 'paste' ? (
          <>
            {EGG_COLORS.map((c, i) => <span key={c} className={`sx-splash-egg e${i + 1}`} style={{ '--c': c }} />)}
            <span className="sx-splash-emoji t1">🌷</span>
            <span className="sx-splash-emoji t2">🐣</span>
            <span className="sx-splash-emoji t3">🌷</span>
          </>
        ) : (
          <>
            <span className="sx-splash-emoji t1">🎄</span>
            <span className="sx-splash-emoji t2">✨</span>
            <span className="sx-splash-emoji t3">❄️</span>
          </>
        )}
      </div>
      <div className={`sx-layer sx-theme-${theme.id}`} aria-hidden="true">
        <Particles effect={theme.effect} count={theme.effect === 'snow' ? 70 : 20} />
      </div>
    </>
  );
}

/** Eticheta de sub tagline, „Paște fericit” / „Sărbători cu bunătate”. */
export function SeasonalSplashLine() {
  const theme = campaignTheme(useSeasonalCampaign());
  if (!theme) return null;
  return <span className="sx-splash-line" style={{ color: theme.accent }}>{theme.emoji} {theme.splashLine}</span>;
}

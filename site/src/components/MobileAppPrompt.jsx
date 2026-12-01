import { useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import './MobileAppPrompt.css';

const APK_URL = '/downloads/laborator-emanuela.apk';
const DISMISS_COOLDOWN_MS = 1000 * 60 * 60 * 24 * 3;
const DOWNLOAD_COOLDOWN_MS = 1000 * 60 * 60 * 24 * 14;

function isStandaloneDisplay() {
  if (typeof window === 'undefined') return false;
  return window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true;
}

function isMobileViewport() {
  if (typeof window === 'undefined') return false;
  return window.innerWidth <= 768;
}

function getPlatform() {
  if (typeof navigator === 'undefined') return 'generic';
  const ua = navigator.userAgent || '';
  if (/iPhone|iPad|iPod/i.test(ua)) return 'ios';
  if (/Android/i.test(ua)) return 'android';
  return 'generic';
}

export default function MobileAppPrompt() {
  const { t } = useApp();
  const location = useLocation();
  const [visible, setVisible] = useState(false);
  const [eligible, setEligible] = useState(false);

  const platform = useMemo(() => getPlatform(), []);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const sessionShown = sessionStorage.getItem('cch_mobile_prompt_shown') === '1';
    const pageViews = parseInt(sessionStorage.getItem('cch_mobile_prompt_views') || '0', 10) + 1;
    sessionStorage.setItem('cch_mobile_prompt_views', String(pageViews));

    const dismissedAt = parseInt(localStorage.getItem('cch_mobile_prompt_dismissed_at') || '0', 10);
    const downloadedAt = parseInt(localStorage.getItem('cch_mobile_prompt_downloaded_at') || '0', 10);
    const now = Date.now();

    const cooledDown =
      now - dismissedAt > DISMISS_COOLDOWN_MS &&
      now - downloadedAt > DOWNLOAD_COOLDOWN_MS;

    const canShow =
      isMobileViewport() &&
      platform === 'android' &&
      !isStandaloneDisplay() &&
      !sessionShown &&
      pageViews >= 2 &&
      cooledDown &&
      location.pathname !== '/profil';

    setEligible(canShow);
  }, [location.pathname, platform]);

  useEffect(() => {
    if (!eligible) {
      setVisible(false);
      return undefined;
    }

    const timer = window.setTimeout(() => {
      sessionStorage.setItem('cch_mobile_prompt_shown', '1');
      setVisible(true);
    }, 9000);

    return () => window.clearTimeout(timer);
  }, [eligible]);

  const handleClose = () => {
    localStorage.setItem('cch_mobile_prompt_dismissed_at', String(Date.now()));
    setVisible(false);
  };

  const handleDownload = () => {
    localStorage.setItem('cch_mobile_prompt_downloaded_at', String(Date.now()));
    setVisible(false);
  };

  if (!visible) return null;

  return (
    <div className="mobile-app-prompt" role="dialog" aria-label={t('mobilePromptTitle')} aria-live="polite">
      <button
        type="button"
        className="mobile-app-prompt-close"
        onClick={handleClose}
        aria-label={t('closeLabel')}
      >
        ✕
      </button>

      <div className="mobile-app-prompt-copy">
        <span className="mobile-app-prompt-kicker">{t('mobilePromptKicker')}</span>
        <h3>{t('mobilePromptTitle')}</h3>
        <p>{t('mobilePromptDesc')}</p>
      </div>

      <div className="mobile-app-prompt-actions">
        <a
          href={APK_URL}
          download="laborator-emanuela.apk"
          className="mobile-app-prompt-primary"
          onClick={handleDownload}
        >
          Descarcă APK Android
        </a>
      </div>
    </div>
  );
}

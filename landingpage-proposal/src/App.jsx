import { useState, useEffect, useRef } from 'react';
import { 
  Check, 
  Download, 
  Sparkles, 
  Globe, 
  Smartphone, 
  Zap,
  CheckCircle2,
  ExternalLink,
  RotateCcw
} from 'lucide-react';
import './App.css';

export default function App() {
  // URL-ul site-ului demo creat deja pentru client.
  const demoSiteUrl = "https://laborator-emanuela.web.app/";

  // Simulatorul de Notificări Push & Aplicație Mobilă
  const [phoneState, setPhoneState] = useState('lock'); // 'lock' | 'splash'
  const [notifications, setNotifications] = useState([]);
  const [, setIsPlayingScenario] = useState(false);
  const [splashStep, setSplashStep] = useState('loading'); // 'loading' | 'fadeOutLogo' | 'surprise'
  const [tappedNotifId, setTappedNotifId] = useState(null);
  const [showVirtualCursor, setShowVirtualCursor] = useState(false);

  const timeoutsRef = useRef([]);
  const phoneWrapperRef = useRef(null);
  const hasTriggeredRef = useRef(false);

  const playChime = () => {
    try {
      const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      
      osc.type = 'sine';
      osc.frequency.setValueAtTime(587.33, audioCtx.currentTime); // D5
      osc.frequency.setValueAtTime(880, audioCtx.currentTime + 0.1); // A5
      
      gain.gain.setValueAtTime(0.1, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.4);
      
      osc.start(audioCtx.currentTime);
      osc.stop(audioCtx.currentTime + 0.4);
    } catch (e) {
      console.log("AudioContext is blocked or not supported", e);
    }
  };

  const sendPushNotification = (title, body) => {
    playChime();
    const newNotif = {
      id: Date.now() + Math.random(),
      title,
      body,
      time: "acum"
    };
    setNotifications(prev => [newNotif, ...prev]);
  };

  const runDemoScenario = () => {
    // Curățăm orice timeout-uri anterioare sau stări active
    timeoutsRef.current.forEach(clearTimeout);
    timeoutsRef.current = [];
    
    setNotifications([]);
    setPhoneState('lock');
    setSplashStep('loading');
    setShowVirtualCursor(false);
    setTappedNotifId(null);
    setIsPlayingScenario(true);

    // Secunda 1: Laborator Emanuela (Cuptor Cald)
    const t1 = setTimeout(() => {
      sendPushNotification(
        "Laborator Emanuela 🍰",
        "Tocmai am scos din cuptor o tavă caldă de Tort Red Velvet. Treci pe la noi în următoarea oră și ai 20% reducere!"
      );
    }, 1000);

    // Secunda 3: Fidelitate
    const t2 = setTimeout(() => {
      sendPushNotification(
        "Fidelitate 🎁", 
        "Sarah, mai ai doar o ștampilă până la felia ta gratuită de Red Velvet. Ne vedem azi?"
      );
    }, 3000);

    // Secunda 5: Masa ta e gata
    const t3 = setTimeout(() => {
      sendPushNotification(
        "Masa ta e gata! ✅",
        "Rezervarea ta pentru 4 persoane în locația din Târgu Mureș este confirmată pentru ora 19:30."
      );
    }, 5000);

    // Secunda 6.5: Afișăm cursorul virtual deasupra notificării de Fidelitate
    const t4 = setTimeout(() => {
      setShowVirtualCursor(true);
    }, 6500);

    // Secunda 7.2: Simulăm apăsarea (aplicăm clasa de apăsare notificării de Fidelitate)
    const t5 = setTimeout(() => {
      setNotifications(prev => {
        const fidelitate = prev.find(n => n.title.includes("Fidelitate"));
        if (fidelitate) {
          setTappedNotifId(fidelitate.id);
        }
        return prev;
      });
    }, 7200);

    // Secunda 7.6: Trecem la splash screen (starea 'loading')
    const t6 = setTimeout(() => {
      setShowVirtualCursor(false);
      setPhoneState('splash');
      setSplashStep('loading');
    }, 7600);

    // Secunda 9.6 (după 2s de loading): Pornim fade-out-ul logo-ului
    const t7 = setTimeout(() => {
      setSplashStep('fadeOutLogo');
    }, 9600);

    // Secunda 10.2 (după 0.6s de fade-out): Afișăm mesajul de surpriză
    const t8 = setTimeout(() => {
      setSplashStep('surprise');
      setIsPlayingScenario(false);
    }, 10200);

    timeoutsRef.current = [t1, t2, t3, t4, t5, t6, t7, t8];
  };

  const handleNotificationClick = (id) => {
    // Oprim rularea campaniilor pe lockscreen
    timeoutsRef.current.forEach(clearTimeout);
    timeoutsRef.current = [];
    setIsPlayingScenario(false);
    setShowVirtualCursor(false);
    setTappedNotifId(id);

    // Trecem la splash screen-ul aplicației
    setPhoneState('splash');
    setSplashStep('loading');

    // După 2 secunde, pornim fade-out-ul logo-ului
    const tSplash1 = setTimeout(() => {
      setSplashStep('fadeOutLogo');
    }, 2000);

    // După încă 0.6 secunde, afișăm mesajul de surpriză
    const tSplash2 = setTimeout(() => {
      setSplashStep('surprise');
    }, 2600);

    timeoutsRef.current = [tSplash1, tSplash2];
  };

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting && !hasTriggeredRef.current) {
            hasTriggeredRef.current = true;
            runDemoScenario();
          }
        });
      },
      { threshold: 0.5 }
    );

    if (phoneWrapperRef.current) {
      observer.observe(phoneWrapperRef.current);
    }

    return () => {
      observer.disconnect();
      timeoutsRef.current.forEach(clearTimeout);
    };
    // The demo must auto-run only once when the phone first enters the viewport.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="animate-fade">
      {/* HEADER NAVIGATION */}
      <nav className="proposal-nav">
        <div className="proposal-container" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
          <img
            src="/logo-emanuela.webp"
            alt="Laborator Emanuela"
            className="nav-logo"
            style={{ height: '44px' }}
          />
        </div>
      </nav>

      {/* HERO / INTRO SECTION */}
      <header className="hero-section">
        <div className="proposal-container">
          <div className="client-badge">
            <Sparkles size={14} fill="currentColor" />
            <span>Propus exclusiv pentru: Laborator Emanuela</span>
          </div>
          
          <h1>Propunere de <span>Parteneriat Digital</span></h1>
          <p className="hero-subtitle">
            Soluție digitală completă și integrată: Web Development, Mobile Application & Social Media Management
          </p>
          <p style={{ maxWidth: '720px', margin: '0 auto', fontSize: '15px', color: '#64748b' }}>
            Această propunere B2B reprezintă strategia noastră de a unifica prezența digitală a
            <strong> Laborator Emanuela</strong> (Târgu Mureș, Câmpia Turzii) sub o singură umbrelă
            tehnologică modernă. Înlocuim serviciile fragmentate cu un ecosistem optimizat pentru fidelizarea clienților și creșterea vânzărilor directe.
          </p>

          {/* DRAFT LIVE & SATISFACTION GUARANTEE BANNER */}
          <div className="demo-banner">
            <span className="demo-badge">DRAFT LIVE DISPONIBIL</span>
            <p className="demo-banner-text">
              Am dezvoltat deja o versiune de lucru interactivă (draft) pentru noul site web! O puteți naviga și testa direct de pe telefon sau calculator:
            </p>
            <div style={{ marginTop: '12px', marginBottom: '8px' }}>
              <a href={demoSiteUrl} target="_blank" rel="noopener noreferrer" className="demo-banner-link">
                <span>Vizualizează site-ul web creat</span>
                <ExternalLink size={14} />
              </a>
            </div>
            <p className="demo-guarantee">
              <strong>🛡️ Garanție Zero Risc:</strong> Propunem o colaborare bazată pe rezultate palpabile. Plătiți dezvoltarea platformei doar dacă sunteți pe deplin mulțumiți de produsul final. În caz contrar, costurile sunt zero.
            </p>
          </div>
        </div>
      </header>

      {/* INVESTMENT OVERVIEW */}
      <section className="proposal-container" style={{ marginBottom: '80px' }}>
        <h2 className="pricing-section-title">Investiție proiect</h2>
        <div className="accelerator-card active">
          <div className="card-top-tag"><Zap size={14} fill="currentColor" /><span>Ofertă premium, end-to-end</span></div>
          <h2>12.000 EUR <span style={{ fontSize: '0.45em', fontWeight: 500 }}>total</span></h2>
          <p className="intro-text">O investiție clară de 1.000 EUR / lună, timp de 12 luni, pentru lansarea unui ecosistem digital propriu: site, aplicație mobilă, webadmin, automatizări operaționale și un agent AI construit pe informațiile reale ale laboratorului.</p>
          <div className="ownership-note"><CheckCircle2 size={18} /><span>Codul sursă, GitHub, Firebase, conturile de publicare și toate datele comerciale rămân în proprietatea Laborator Emanuela. Mentenanța tehnică este inclusă gratuit în primul an.</span></div>
        </div>

        <div className="pricing-grid" style={{ marginTop: '24px' }}>
          <div className="pricing-card accelerator-active">
            <div>
              <div className="card-header-icon">
                <Globe size={24} />
              </div>
              <h3>Platformă Web Premium</h3>
              <p className="card-desc">Site de prezentare ultra-modern cu meniu interactiv, comenzi rapide și rezervări online.</p>
              
              <div className="card-demo-link-container">
                <a href={demoSiteUrl} target="_blank" rel="noopener noreferrer" className="card-demo-link">
                  <span>Vezi site-ul de prezentare creat ↗</span>
                </a>
              </div>
              
              <ul className="features-list">
                <li>
                  <Check size={16} className="check-icon" />
                  <span>Design responsive, personalizat (optimizat pentru mobil)</span>
                </li>
                <li>
                  <Check size={16} className="check-icon" />
                  <span>Panou de administrare Firestore (produse, stocuri, rezervări)</span>
                </li>
                <li>
                  <Check size={16} className="check-icon" />
                  <span>SEO tehnic și local: sitemap, date structurate, pagini de locație și Core Web Vitals</span>
                </li>
                <li>
                  <Check size={16} className="check-icon" />
                  <span>Integrări Google Maps, locații dinamice și formulare feedback</span>
                </li>
              </ul>
            </div>
            
            <div className="card-price-container"><span className="price-indicator-text"><CheckCircle2 size={14} /> Inclus în investiția totală</span></div>
          </div>

          <div className="pricing-card accelerator-active plan-card">
            <div>
              <div className="card-header-icon">
                <Zap size={24} />
              </div>
              <h3>Plan clar de lansare & mentenanță</h3>
              <p className="card-desc">O ofertă fără tranșe ascunse, cu suport tehnic inclus pe durata primului an.</p>
              <ul className="features-list">
                <li><Check size={16} className="check-icon" /><span>12 rate lunare egale, de 1.000 EUR, pentru o investiție totală de 12.000 EUR</span></li>
                <li><Check size={16} className="check-icon" /><span>Mentenanță gratuită 12 luni: monitorizare, actualizări tehnice și corecții de stabilitate</span></li>
                <li><Check size={16} className="check-icon" /><span>Instruire pentru echipă și predarea accesurilor administrative</span></li>
                <li><Check size={16} className="check-icon" /><span>Funcționalitățile noi, campaniile Ads și serviciile externe se aprobă separat, înainte de activare</span></li>
              </ul>
            </div>
            <div className="card-price-container"><span className="price-indicator-text"><CheckCircle2 size={14} /> 1.000 EUR / lună, 12 luni</span></div>
          </div>

          <div className="pricing-card accelerator-active">
            <div>
              <div className="card-header-icon">
                <Smartphone size={24} />
              </div>
              <h3>Aplicație Mobilă iOS & Android</h3>
              <p className="card-desc">Aplicație mobilă de fidelitate, portofel digital și notificări push directe.</p>
              
              <ul className="features-list">
                <li>
                  <Check size={16} className="check-icon" />
                  <span>Ecrane intuitive: Meniu, Portofel, Card ștampile, Rezervări</span>
                </li>
                <li>
                  <Check size={16} className="check-icon" />
                  <span>Card digital de fidelitate (9 ștampile = 1 felie gratuită)</span>
                </li>
                <li>
                  <Check size={16} className="check-icon" />
                  <span>Portofel digital cu reîncărcare, vouchere și coduri de scanare QR</span>
                </li>
                <li>
                  <Check size={16} className="check-icon" />
                  <span>Rezervări reale, notificări push securizate și fluxuri de fidelizare</span>
                </li>
              </ul>
            </div>
            <div className="card-price-container"><span className="price-indicator-text"><CheckCircle2 size={14} /> Inclus în investiția totală</span></div>
          </div>

          <div className="pricing-card accelerator-active">
            <div>
              <div className="card-header-icon">
                <Globe size={24} />
              </div>
              <h3>SEO, Măsurare & Conformitate</h3>
              <p className="card-desc">Fundația tehnică necesară ca oamenii să poată găsi locațiile Emanuela, iar echipa să poată măsura ce funcționează.</p>
              <ul className="features-list">
                <li><Check size={16} className="check-icon" /><span>SEO tehnic: sitemap, robots.txt, meta title/description, canonical URL și date structurate LocalBusiness / Product / FAQ</span></li>
                <li><Check size={16} className="check-icon" /><span>SEO local: locații, hărți, pagini locale și pregătire pentru Google Business Profile</span></li>
                <li><Check size={16} className="check-icon" /><span>Google Analytics 4, Search Console și evenimente de conversie pentru cereri, comenzi și rezervări</span></li>
                <li><Check size={16} className="check-icon" /><span>Cookie consent, pagini de confidențialitate, accesibilitate de bază și optimizare Core Web Vitals</span></li>
              </ul>
            </div>
            <div className="card-price-container"><span className="price-indicator-text"><CheckCircle2 size={14} /> Inclus în investiția totală</span></div>
          </div>
        </div>
      </section>

      {/* SNEAK PEEK MOBILE APP SECTION */}
      <section className="proposal-container" style={{ marginBottom: '80px' }}>
        <div className="sneak-peek-container">
          <div className="sneak-peek-grid">
            <div className="sneak-peek-image-box" style={{ flexDirection: 'column', gap: '20px', alignItems: 'center' }}>
              <div className="phone-mockup" ref={phoneWrapperRef}>
                {/* Dynamic notch island */}
                <div className="phone-dynamic-island" />
                
                {/* 1. Lock Screen UI */}
                {phoneState === 'lock' && (
                  <div className="phone-lockscreen">
                    {/* Status Bar */}
                    <div className="phone-status-bar-lock">
                      <span>01:17</span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor"><path d="M12,21.35L10.55,20.03C5.4,15.36 2,12.27 2,8.5C2,5.41 4.42,3 7.5,3C9.24,3 10.91,3.81 12,5.08C13.09,3.81 14.76,3 16.5,3C19.58,3 22,5.41 22,8.5C22,12.27 18.6,15.36 13.45,20.03L12,21.35Z" /></svg>
                        <span>100%</span>
                      </div>
                    </div>

                    {/* Clock & Date */}
                    <div className="lockscreen-clock">
                      <span className="lockscreen-date-lbl">Joi, 18 Iunie</span>
                      <span className="lockscreen-time-lbl">01:17</span>
                    </div>

                    {/* Notification Center Tray */}
                    <div className="lockscreen-notification-tray">
                      {notifications.length === 0 ? (
                        <div className="lockscreen-empty-feed">
                          Se trimit notificări în timp real... 🔔
                        </div>
                      ) : (
                        notifications.map((notif) => {
                          const isTapped = notif.id === tappedNotifId;
                          const isFidelitate = notif.title.includes("Fidelitate");
                          return (
                            <div 
                              key={notif.id} 
                              className={`ios-notification animate-slide-in clickable-notification ${isTapped ? 'simulated-active' : ''}`}
                              onClick={() => handleNotificationClick(notif.id)}
                              style={{ position: 'relative' }}
                            >
                              <div className="ios-notification-header">
                                <div className="ios-app-brand">
                                  <img
                                    src="/logo-emanuela.webp"
                                    className="ios-app-icon"
                                    alt="Logo"
                                  />
                                  <span className="ios-app-title">LABORATOR EMANUELA</span>
                                </div>
                                <span className="ios-time-lbl">{notif.time}</span>
                              </div>
                              <div className="ios-notification-body">
                                <h5>{notif.title}</h5>
                                <p>{notif.body}</p>
                              </div>

                              {/* Cursor virtual suprapus pe notificare */}
                              {showVirtualCursor && isFidelitate && (
                                <div className="virtual-tap-cursor" />
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>

                    {/* Lock Screen Actions */}
                    <div className="lockscreen-actions-row">
                      <div className="lockscreen-circle-btn">
                        <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor"><path d="M12,2A10,10 0 0,0 2,12A10,10 0 0,0 12,22A10,10 0 0,0 22,12A10,10 0 0,0 12,2M12,4A8,8 0 0,1 20,12A8,8 0 0,1 12,20A8,8 0 0,1 4,12A8,8 0 0,1 12,4Z" /></svg>
                      </div>
                      <div className="lockscreen-indicator-bar" />
                      <div className="lockscreen-circle-btn">
                        <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor"><path d="M4,4H7L9,2H15L17,4H20A2,2 0 0,1 22,6V18A2,2 0 0,1 20,20H4A2,2 0 0,1 2,18V6A2,2 0 0,1 4,4M12,7A5,5 0 0,0 7,12A5,5 0 0,0 12,17A5,5 0 0,0 17,12A5,5 0 0,0 12,7M12,9A3,3 0 0,1 15,12A3,3 0 0,1 12,15A3,3 0 0,1 9,12A3,3 0 0,1 12,9Z" /></svg>
                      </div>
                    </div>
                  </div>
                )}

                {/* 2. Splash Screen UI — faithful reproduction of the real mobile SplashScreen */}
                {phoneState === 'splash' && (
                  <div className="phone-splash-screen animate-fade-in">
                    <div className="phone-status-bar-app">
                      <span>01:17</span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor"><path d="M12,21.35L10.55,20.03C5.4,15.36 2,12.27 2,8.5C2,5.41 4.42,3 7.5,3C9.24,3 10.91,3.81 12,5.08C13.09,3.81 14.76,3 16.5,3C19.58,3 22,5.41 22,8.5C22,12.27 18.6,15.36 13.45,20.03L12,21.35Z" /></svg>
                        <span>100%</span>
                      </div>
                    </div>

                    {/* Center stage: holds the brand block while loading, then the
                        surprise message — both perfectly centred between the status
                        bar and the home indicator. */}
                    <div className="splash-stage">
                      {splashStep !== 'surprise' && (
                        <div className={`splash-logo-container ${splashStep === 'fadeOutLogo' ? 'animate-fade-out' : ''}`}>
                          <img
                            src="/logo-emanuela.webp"
                            alt="Laborator Emanuela"
                            className="splash-brand-logo"
                          />
                          <h4 className="splash-brand-name">Laborator Emanuela</h4>
                          <p className="splash-brand-tagline">Lingurițe de bunătate</p>
                        </div>
                      )}

                      {splashStep === 'surprise' && (
                        <div className="splash-surprise-container animate-fade-in">
                          <p className="surprise-text">
                            Mai bine nu, haide să nu stricăm surpriza. 😉
                          </p>
                        </div>
                      )}
                    </div>

                    {/* Loader pinned near the bottom, matching the mobile layout */}
                    {splashStep !== 'surprise' && (
                      <div className={`splash-loader ${splashStep === 'fadeOutLogo' ? 'animate-fade-out' : ''}`}>
                        <div className="splash-spinner"></div>
                        <p className="splash-loading-text">Se încarcă sortimentele delicioase...</p>
                      </div>
                    )}

                    <div className="lockscreen-indicator-bar dark-color" />
                  </div>
                )}
              </div>

              {/* Minimal restart link/button */}
              <div className="restart-demo-container">
                <button 
                  className="restart-demo-link" 
                  onClick={runDemoScenario}
                  title="Resetează simularea și pornește notificările push de la început"
                >
                  <RotateCcw size={14} />
                  <span>Reia Prezentarea 🔁</span>
                </button>
              </div>
            </div>
            
            <div className="sneak-peek-text-box">
              <span className="sneak-peek-badge">SIMULATOR LUNĂ DE START</span>
              <h2>Puterea Marketingului Direct</h2>
              <p style={{ marginBottom: '20px', fontSize: '15.5px', lineHeight: '1.6' }}>
                Acest simulator demonstrează cum aplicația mobilă devine cel mai puternic canal de comunicare cu clienții. Trimiți campanii instant direct pe ecranul blocat (Lock Screen), ocolind aglomerația din mail sau rețelele sociale.
              </p>

              {/* WHY THIS IS POWERFUL ACCENT BOX */}
              <div style={{
                backgroundColor: 'var(--color-primary-light)',
                borderLeft: '4px solid var(--color-primary)',
                padding: '16px',
                borderRadius: '0 12px 12px 0',
                marginBottom: '24px',
                fontSize: '14.5px',
                lineHeight: '1.5',
                color: 'var(--color-text-muted)'
              }}>
                <strong>💡 De ce este tare:</strong> Creează un canal direct și măsurabil către clienți. Mesajele ajung instantaneu, fără algoritmii rețelelor sociale și fără cost per mesaj în infrastructura inclusă.
              </div>
              
              <div className="sneak-peek-features">
                <div className="peek-feature-item">
                  <div className="peek-feature-number">1</div>
                  <div>
                    <h4>Notificări la Cuptor Cald (Geo-fenced / Programate)</h4>
                    <p style={{ fontSize: '14px' }}>
                      Clienții din apropierea magazinului primesc o alertă push când un nou lot de torturi și prăjituri (Red Velvet, Fructe de Pădure) este proaspăt scos din cuptor. Atrage instant trafic pietonal în locație.
                    </p>
                  </div>
                </div>
                
                <div className="peek-feature-item">
                  <div className="peek-feature-number">2</div>
                  <div>
                    <h4>Notificări de Loialitate & Recompense</h4>
                    <p style={{ fontSize: '14px' }}>
                      Sistemul îi amintește automat clientului (ex: Sarah) când mai are nevoie de o singură ștampilă până la felia gratuită, stimulând o vizită repetată în acea zi.
                    </p>
                  </div>
                </div>
                
                <div className="peek-feature-item">
                  <div className="peek-feature-number">3</div>
                  <div>
                    <h4>Confirmări Instantanee & Rezervări</h4>
                    <p style={{ fontSize: '14px' }}>
                    Clienții primesc confirmări push în timp real pentru rezervările de mese făcute la Târgu Mureș sau Câmpia Turzii, ridicând nivelul de încredere în serviciile brandului.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SOCIAL MEDIA LAUNCH BONUS */}
      <section className="social-section">
        <div className="proposal-container">
          <div className="social-header">
            <span className="section-eyebrow">Pe lângă platformă</span>
            <h2>Ce este inclus, ce rămâne separat</h2>
            <p>Oferta include lansarea, agentul AI și primul an de mentenanță. Costurile externe sunt afișate separat, ca să nu existe surprize.</p>
          </div>

          <div className="social-grid">
            <div className="social-card">
              <div>
                <h3>8 reel-uri de promovare</h3>
                <div className="monthly-price">Inclus<span> la lansare</span></div>
                <ul className="social-features">
                  <li><Check size={16} /><span>Concept, filmare și editare verticală pentru Instagram Reels și TikTok</span></li>
                  <li><Check size={16} /><span>Cadre cu produse, laborator, locații, echipă și experiența din aplicație</span></li>
                  <li><Check size={16} /><span>Texte, CTA-uri și versiuni pregătite pentru publicare</span></li>
                </ul>
              </div>
              <div style={{ borderTop: '1px solid var(--color-border)', paddingTop: '20px', fontSize: '13.5px', color: '#64748b' }}>Pachet one-time de lansare, inclus fără cost suplimentar în investiția de 12.000 EUR.</div>
            </div>

            <div className="social-card social-card--included">
              <div>
                <h3>Agent AI pentru cereri și oferte</h3>
                <div className="monthly-price">Inclus<span> în proiect</span></div>
                <ul className="social-features">
                  <li><Check size={16} /><span>Asistent conversațional antrenat pe meniu, gramaje, locații, întrebări frecvente și reguli comerciale aprobate</span></li>
                  <li><Check size={16} /><span>Calificare cereri de ofertă și transmitere structurată către webadmin</span></li>
                  <li><Check size={16} /><span>Administrare conținut din webadmin, fără răspunsuri inventate sau prețuri hardcodate</span></li>
                </ul>
              </div>
              <div style={{ borderTop: '1px solid var(--color-border)', paddingTop: '20px', fontSize: '13.5px', color: 'var(--color-primary)' }}>Include implementarea inițială. Costurile de utilizare ale modelului AI se stabilesc transparent după volum.</div>
            </div>

            <div className="social-card">
              <div>
                <h3>Costuri externe</h3>
                <div className="monthly-price social-card-note">Aprobate<span> înainte de activare</span></div>
                <ul className="social-features">
                  <li><Check size={16} /><span>Bugetele de Ads, comisioanele App Store / Google Play și serviciile terțe</span></li>
                  <li><Check size={16} /><span>Mentenanța după primele 12 luni gratuite, dacă este dorită</span></li>
                  <li><Check size={16} /><span>Conținut social lunar suplimentar, peste cele 8 reel-uri incluse</span></li>
                </ul>
              </div>
              <div style={{ borderTop: '1px solid var(--color-border)', paddingTop: '20px', fontSize: '13.5px', color: '#64748b' }}>Primul an de mentenanță tehnică este inclus. Orice cost recurent este aprobat în prealabil și raportat separat.</div>
            </div>
          </div>
        </div>
      </section>

      {/* DELIVERY ROADMAP */}
      <section className="proposal-container accelerator-focus-section">
        <div className="accelerator-card active">
          <div className="card-top-tag">
            <Zap size={14} fill="currentColor" />
            <span>Structură de livrare propusă</span>
          </div>
          
          <h2>De la demo la produs operațional</h2>
          <p className="intro-text">
            Livrăm o platformă utilizabilă de echipă, nu doar un concept vizual: funcții testate, date configurabile din webadmin și procese clare pentru lansare.
          </p>

          <div className="ownership-note">
            <CheckCircle2 size={18} />
            <span>Codul site-ului și aplicației, baza de date, GitHub și accesul Firebase rămân în proprietatea Laborator Emanuela.</span>
          </div>

          <div className="steps-list">
            {/* Step 1 */}
            <div className="step-row">
              <div className="step-badge">1</div>
              <div className="step-details">
                <h4>Etapa 1: Fundament & experiență digitală</h4>
                <p>
                  Finalizăm site-ul premium, aplicația iOS/Android, webadmin-ul, catalogul administrabil și arhitectura Firebase securizată.
                </p>
                <span className="step-pricing" style={{ color: 'var(--color-primary)' }}>Plan de plată: 1.000 EUR / lună, timp de 12 luni</span>
              </div>
            </div>

            {/* Step 2 */}
            <div className="step-row">
              <div className="step-badge">2</div>
              <div className="step-details">
                <h4>Etapa 2: Automatizări, AI și testare</h4>
                <p>
                  Conectăm agentul AI la conținutul aprobat din webadmin, implementăm rezervările reale, fluxurile de ofertare și notificările push administrate server-side.
                </p>
                <span className="step-pricing" style={{ color: 'var(--color-primary)' }}>Mentenanță tehnică inclusă gratuit în primul an</span>
              </div>
            </div>

            {/* Step 3 */}
            <div className="step-row">
              <div className="step-badge">3</div>
              <div className="step-details">
                <h4>Etapa 3: Lansare & conținut de promovare</h4>
                <p>
                  Publicăm platforma, predăm accesurile și livrăm cele 8 reel-uri de lansare. Urmărim perioada inițială pentru corecții de stabilizare și instruirea echipei.
                </p>
                <span className="step-pricing" style={{ color: 'var(--color-primary)' }}>Total: 12.000 EUR, fără costuri de dezvoltare suplimentare</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* CALL TO ACTION & PDF EXPORT SECTION */}
      <section id="contact-propunere" className="proposal-container" style={{ marginBottom: '80px' }}>
        <div className="cta-section">
          <h2>Sună ca planul de dezvoltare de care aveți nevoie?</h2>
          <p>
            Descărcați propunerea în format PDF pentru a salva detaliile ofertei și contactați-ne pentru a programa 
            ședința de kick-off în care vom stabili direcția vizuală și calendarul de lansare.
          </p>
          
          <div className="cta-buttons-group">
            <a href="/emanuela-propunere.pdf" className="btn btn-primary" download="propunere-laborator-emanuela.pdf">
              <Download size={16} />
              <span>Descarcă Propunerea în format PDF</span>
            </a>
          </div>
          
          <p className="cta-tip">
            * Fișierul descărcat este un PDF pregătit pentru trimitere directă, cu structură clară pentru website, mobile app, webadmin, prețuri și reguli comerciale.
          </p>
        </div>
      </section>

      {/* FOOTER */}
      <footer className="proposal-footer">
        <div className="proposal-container">
          <p>Propus cu încredere și profesionalism de 🤝 <strong>partenerul tău digital</strong>, 2026.</p>
          <p style={{ fontSize: '12px', marginTop: '6px', color: '#94a3b8' }}>
            Această ofertă comercială este confidențială și destinată exclusiv managementului Laborator Emanuela.
          </p>
        </div>
      </footer>
    </div>
  );
}

import { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import './Header.css';

export default function Header() {
  const {
    cartCount,
    setIsCartOpen,
    language,
    setLanguage,
    t,
    currentUser,
    setShowAuthModal
  } = useApp();

  const location = useLocation();
  const [langDropdownOpen, setLangDropdownOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  const handleLogoClick = (e) => {
    if (location.pathname === '/') {
      e.preventDefault();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  useEffect(() => {
    const handleScroll = () => {
      if (window.scrollY > 20) {
        setScrolled(true);
      } else {
        setScrolled(false);
      }
    };
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const languages = [
    { code: 'ro', label: 'RO', flag: '🇷🇴' },
    { code: 'en', label: 'EN', flag: '🇬🇧' },
    { code: 'hu', label: 'HU', flag: '🇭🇺' }
  ];

  const currentLang = languages.find(l => l.code === language) || languages[0];
  const languageLabels = {
    ro: 'Română',
    en: 'English',
    hu: 'Magyar',
  };

  const handleLangSelect = (code) => {
    setLanguage(code);
    setLangDropdownOpen(false);
  };

  const closeMobileMenu = () => setMobileMenuOpen(false);

  const navigation = [
    { to: '/meniu', label: t('navMenu') },
    { to: '/candy-bar', label: t('navCandyBar') },
    { to: '/despre-noi', label: t('navAbout') },
    { to: '/jurnal', label: 'Jurnal' },
    { to: '/contact', label: t('navContact') },
  ];

  return (
    <>
      <header className={`main-header ${scrolled ? 'scrolled' : ''}`}>
        <div className="header-container">
        <div className="header-left">
          <nav className="header-navigation" aria-label="Navigație principală">
            {navigation.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className={`header-nav-link ${location.pathname === item.to ? 'active' : ''}`}
              >
                {item.label}
              </Link>
            ))}
          </nav>

          <button
            type="button"
            className={`mobile-menu-toggle ${mobileMenuOpen ? 'is-open' : ''}`}
            onClick={() => setMobileMenuOpen((isOpen) => !isOpen)}
            aria-label={mobileMenuOpen ? 'Închide meniul' : 'Deschide meniul'}
            aria-expanded={mobileMenuOpen}
          >
            <span />
            <span />
            <span />
          </button>
        </div>

        {/* Brand */}
        <div className="brand-logo-area">
          <Link to="/" className="logo-link" onClick={handleLogoClick}>
            <img
              src="/images/logo-emanuela.webp"
              alt="Laborator Emanuela"
              className="logo-img"
            />
            <span className="brand-title">LABORATOR EMANUELA</span>
          </Link>
        </div>

        <div className="header-right">
          <div className="lang-selector-wrapper">
            <button 
              className="lang-selector-btn" 
              onClick={() => setLangDropdownOpen(!langDropdownOpen)}
              aria-haspopup="true"
              aria-expanded={langDropdownOpen}
              title={t('headerChangeLanguage')}
            >
              <span className="lang-flag">{currentLang.flag}</span>
              <span className="lang-code-text">{currentLang.label}</span>
              <span className="arrow-icon">{langDropdownOpen ? '▲' : '▼'}</span>
            </button>

            {langDropdownOpen && (
              <ul className="lang-dropdown-menu">
                {languages.map(lang => (
                  <li key={lang.code}>
                    <button 
                      className={`lang-dropdown-item ${lang.code === language ? 'active' : ''}`}
                      onClick={() => handleLangSelect(lang.code)}
                    >
                      <span className="lang-flag">{lang.flag}</span>
                      <span>{languageLabels[lang.code]}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {currentUser ? (
            <Link 
              to="/profil" 
              className="user-profile-btn"
              title={currentUser.name || t('headerProfile')}
            >
              <svg className="profile-btn-icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg>
            </Link>
          ) : (
            <button 
              className="login-trigger-btn"
              onClick={() => setShowAuthModal(true)}
              title={t('headerLoginTitle')}
            >
              <svg className="profile-btn-icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg>
            </button>
          )}

          <button 
            className="cart-trigger-btn" 
            onClick={() => setIsCartOpen(true)}
            aria-label={t('headerCartAria')}
          >
            <svg className="cart-icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 4h2.2l2.1 10.2a1 1 0 0 0 1 .8h8.4a1 1 0 0 0 1-.76L19.5 8H6.1" /><circle cx="9.5" cy="19" r="1.4" /><circle cx="16.5" cy="19" r="1.4" /></svg>
            {cartCount > 0 && (
              <span className="cart-badge">{cartCount}</span>
            )}
          </button>

        </div>
        </div>
      </header>

      <nav className={`mobile-menu-panel ${mobileMenuOpen ? 'is-open' : ''}`} aria-label="Navigație mobilă">
        {navigation.map((item) => (
          <Link
            key={item.to}
            to={item.to}
            className={`mobile-menu-link ${location.pathname === item.to ? 'active' : ''}`}
            aria-current={location.pathname === item.to ? 'page' : undefined}
            onClick={closeMobileMenu}
          >
            {item.label}
          </Link>
        ))}
        <Link to="/meniu" className="mobile-menu-link mobile-menu-cta" onClick={closeMobileMenu}>
          {t('navReservations')}
        </Link>
      </nav>
    </>
  );
}

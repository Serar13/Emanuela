import { Suspense, lazy, useEffect, useState } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import PageTransition from './components/PageTransition';
import { AppProvider } from './context/AppContext';
import Header from './components/Header';
import CartSidebar from './components/CartSidebar';
import AuthModal from './components/AuthModal';
import AiChatWidget from './components/AiChatWidget';
import Footer from './components/Footer';
import SplashScreen from './components/SplashScreen';
import SeasonalTheme from './components/SeasonalTheme';
import { prefetchCatalog, preloadImages } from './services/prefetch';
// Home is the landing page — keep it in the initial bundle.
import Home from './pages/Home';
import PasswordResetPage from './pages/PasswordResetPage';
import './App.css';
import './components/Skeleton.css';

// Secondary pages are code-split and prefetched in the background once the
// app is interactive, so navigation stays instant without bloating first load.
const MenuPage = lazy(() => import('./pages/MenuPage'));
const AboutPage = lazy(() => import('./pages/AboutPage'));
const CandyBarPage = lazy(() => import('./pages/CandyBarPage'));
const ReviewsPage = lazy(() => import('./pages/ReviewsPage'));
const ContactPage = lazy(() => import('./pages/ContactPage'));
const ProfilePage = lazy(() => import('./pages/ProfilePage'));
const OrdersPage = lazy(() => import('./pages/OrdersPage'));
const JournalPage = lazy(() => import('./pages/JournalPage'));
const ArticlePage = lazy(() => import('./pages/ArticlePage'));

// Lazy route chunks, prefetched on idle (after Home is interactive).
const ROUTE_IMPORTERS = [
  () => import('./pages/MenuPage'),
  () => import('./pages/AboutPage'),
  () => import('./pages/CandyBarPage'),
  () => import('./pages/ReviewsPage'),
  () => import('./pages/ContactPage'),
  () => import('./pages/ProfilePage'),
  () => import('./pages/OrdersPage'),
  () => import('./pages/JournalPage'),
  () => import('./pages/ArticlePage'),
];

const CANDY_BAR_BROCHURE_SLIDES = [
  '/images/candy-bar-01.png',
  '/images/candy-bar-02.png',
  '/images/wedding-cake-flowers.jpg',
  '/images/children-cake-unicorn.webp',
];

const CANDY_BAR_MENU_IMAGES = [
  '/images/cake-pops.jpg',
  '/images/macarons.jpg',
  '/images/mousse-baby-blue.jpeg',
  '/images/mousse-baby-pink.jpeg',
  '/images/savarina.jpeg',
  '/images/tort-choco-vanilla.jpeg',
  '/images/tort-red-velvet.jpg',
];

function prefetchRoutes() {
  const idle =
    window.requestIdleCallback || ((cb) => setTimeout(() => cb(), 200));
  ROUTE_IMPORTERS.forEach((imp) => idle(() => imp().catch(() => {})));
}

function warmCandyBarAssets() {
  preloadImages(CANDY_BAR_BROCHURE_SLIDES, 10000);
  preloadImages(CANDY_BAR_MENU_IMAGES, 10000);
}

function RouteFallback() {
  return (
    <div className="route-fallback" aria-hidden="true">
      <div className="skeleton skeleton-hero" />
      <div className="skeleton skeleton-line" />
      <div className="skeleton skeleton-line" />
      <div className="skeleton skeleton-line short" />
    </div>
  );
}

function MainApp() {
  const location = useLocation();
  const isPasswordReset = location.pathname === '/resetare-parola';
  const seen =
    typeof sessionStorage !== 'undefined' &&
    sessionStorage.getItem('emanuela_splash_seen') === '1';
  const [splashDone, setSplashDone] = useState(seen);

  // Start warming data + route chunks immediately — this runs underneath the
  // splash so the Home page is ready by the time the intro finishes.
  useEffect(() => {
    if (isPasswordReset) return;
    prefetchCatalog();
    prefetchRoutes();
    warmCandyBarAssets();
  }, [isPasswordReset]);

  if (isPasswordReset) {
    return (
      <Routes>
        <Route path="/resetare-parola" element={<PasswordResetPage />} />
      </Routes>
    );
  }

  const finishSplash = () => {
    try {
      sessionStorage.setItem('emanuela_splash_seen', '1');
    } catch {
      /* sessionStorage may be unavailable (private mode) — ignore */
    }
    setSplashDone(true);
  };

  return (
    <>
      {!splashDone && <SplashScreen onDone={finishSplash} />}
      {/* Ninsoare / ouă de Paște, cât timp campania e pornită din webadmin */}
      <SeasonalTheme />

      <div className="app-wrapper smooth-scroll">
        {/* Global Header */}
        <Header />

        {/* Pages Switch Router */}
        <main className="main-content-layout">
          <Suspense fallback={<RouteFallback />}>
            <PageTransition>
              <Routes>
                <Route path="/" element={<Home />} />
                <Route path="/meniu" element={<MenuPage />} />
                <Route path="/despre-noi" element={<AboutPage />} />
                <Route path="/candy-bar" element={<CandyBarPage />} />
                <Route path="/recenzii" element={<ReviewsPage />} />
                <Route path="/contact" element={<ContactPage />} />
                <Route path="/rezervari" element={<Navigate to="/meniu" replace />} />
                <Route path="/profil" element={<ProfilePage />} />
                <Route path="/comenzi" element={<OrdersPage />} />
                <Route path="/istoric-comenzi" element={<OrdersPage />} />
                <Route path="/jurnal" element={<JournalPage />} />
                <Route path="/jurnal/:slug" element={<ArticlePage />} />
              </Routes>
            </PageTransition>
          </Suspense>
        </main>

        {/* Global Overlays */}
        <CartSidebar />
        <AuthModal />
        <AiChatWidget />

        {/* Global Footer */}
        <Footer />
      </div>
    </>
  );
}

export default function App() {
  return (
    <AppProvider>
      <Router>
        <MainApp />
      </Router>
    </AppProvider>
  );
}

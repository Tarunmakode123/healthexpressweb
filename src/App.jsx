import React, { useState, useEffect, lazy, Suspense } from 'react';
import { BrowserRouter as Router, Routes, Route, useLocation, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { CartProvider } from './context/CartContext';
import { ToastProvider } from './components/common/Toast';
import CartDrawer from './components/cart/CartDrawer';
import CalculatorModal from './components/common/CalculatorModal';
import Navbar from './components/layout/Navbar';
import Footer from './components/layout/Footer';
import PrescriptionModal from './components/common/PrescriptionModal';
import CallbackModal from './components/common/CallbackModal';
import CallbackBottomStrip from './components/layout/CallbackBottomStrip';
import CareManagerCTA from './components/common/CareManagerCTA';
import HealthExpressAssistant from './components/chat/HealthExpressAssistant';
import { getSeoMetadata } from './seo/metadata';

import HomePage from './pages/public/HomePage';

const CHUNK_RELOAD_KEY = 'he_chunk_reload_at';

function isChunkLoadError(error) {
  const msg = String(error?.message || error || '');
  return (
    msg.includes('Failed to fetch dynamically imported module') ||
    msg.includes('Importing a module script failed') ||
    msg.includes('Loading chunk') ||
    msg.includes('ChunkLoadError')
  );
}

function tryAutoReloadForStaleChunk() {
  try {
    const lastReload = Number(sessionStorage.getItem(CHUNK_RELOAD_KEY) || 0);
    if (Date.now() - lastReload > 15000) {
      sessionStorage.setItem(CHUNK_RELOAD_KEY, String(Date.now()));
      window.location.reload();
      return true;
    }
  } catch {
    // Ignore storage errors
  }
  return false;
}

function lazyWithRetry(importer) {
  return lazy(() =>
    importer().catch((error) => {
      if (isChunkLoadError(error) && tryAutoReloadForStaleChunk()) {
        return new Promise(() => {});
      }
      throw error;
    })
  );
}

class RouteErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error) {
    if (isChunkLoadError(error)) {
      tryAutoReloadForStaleChunk();
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-[60vh] flex items-center justify-center p-6 bg-white text-slate-800 font-sans">
          <div className="max-w-md w-full rounded-2xl border border-slate-200 bg-slate-50 p-6 text-center space-y-4 shadow-sm">
            <h2 className="text-lg font-bold text-slate-900">Something went wrong loading this page</h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              A recent update may have refreshed the app. Please reload the page to continue.
            </p>
            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-4 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-xs font-bold cursor-pointer"
              >
                Reload Page
              </button>
              <a
                href="/"
                className="px-4 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-semibold"
              >
                Go Home
              </a>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const ServicesPage = lazyWithRetry(() => import('./pages/catalog/ServicesPage'));
const HomeNursingCarePage = lazyWithRetry(() => import('./pages/catalog/HomeNursingCarePage'));
const ServiceDetailPage = lazyWithRetry(() => import('./pages/catalog/ServiceDetailPage'));
const HealthLibraryPage = lazyWithRetry(() => import('./pages/library/HealthLibraryPage'));
const ArticleDetailPage = lazyWithRetry(() => import('./pages/library/ArticleDetailPage'));
const HealthCalculatorsPage = lazyWithRetry(() => import('./pages/library/HealthCalculatorsPage'));
const CalculatorDetailPage = lazyWithRetry(() => import('./pages/library/CalculatorDetailPage'));
const SurgeriesPage = lazyWithRetry(() => import('./pages/catalog/SurgeriesPage'));
const SurgeryDetailPage = lazyWithRetry(() => import('./pages/catalog/SurgeryDetailPage'));
const AboutPage = lazyWithRetry(() => import('./pages/public/AboutPage'));
const HowItWorksPage = lazyWithRetry(() => import('./pages/public/HowItWorksPage'));
const ProvidersPage = lazyWithRetry(() => import('./pages/public/ProvidersPage'));
const ContactPage = lazyWithRetry(() => import('./pages/public/ContactPage'));
const TelemedicinePage = lazyWithRetry(() => import('./pages/telemedicine/TelemedicinePage'));
const DoctorDetailPage = lazyWithRetry(() => import('./pages/telemedicine/DoctorDetailPage'));
const GenomicsPage = lazyWithRetry(() => import('./pages/catalog/GenomicsPage'));
const LegalPage = lazyWithRetry(() => import('./pages/public/LegalPage'));
const ImportantInfoBeforeBookingPage = lazyWithRetry(() => import('./pages/public/ImportantInfoBeforeBookingPage'));
const AuthPage = lazyWithRetry(() => import('./pages/portals/AuthPage'));
const GenericDashboardPage = lazyWithRetry(() => import('./pages/portals/GenericDashboardPage'));
const AdminDashboardPage = lazyWithRetry(() => import('./pages/portals/AdminDashboardPage'));
const DispatchDashboard = lazyWithRetry(() => import('./pages/admin/Dispatch'));
const OrderTrackingPage = lazyWithRetry(() => import('./pages/portals/OrderTrackingPage'));
const PhlebotomistPortalPage = lazyWithRetry(() => import('./pages/portals/PhlebotomistPortalPage'));
const PhlebotomistOnboardingPage = lazyWithRetry(() => import('./pages/portals/PhlebotomistOnboardingPage'));

function PageRouteFallback() {
  return (
    <div className="min-h-[55vh] flex items-center justify-center p-6 text-purple-900 font-sans">
      <div className="flex flex-col items-center gap-3">
        <div className="w-8 h-8 border-4 border-purple-600 border-t-transparent rounded-full animate-spin" />
        <span className="text-xs font-extrabold tracking-wide text-slate-500">Loading...</span>
      </div>
    </div>
  );
}

// Protected Route Component for Authenticated User Session & Optional RBAC Permissions
function ProtectedRoute({ children, requiredPermissions = [], redirectTo = '/auth' }) {
  const { session, isLoading, hasPermission } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-slate-50 text-purple-900 font-sans">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-4 border-purple-600 border-t-transparent rounded-full animate-spin" />
          <span className="text-xs font-extrabold tracking-wide">Authenticating...</span>
        </div>
      </div>
    );
  }

  if (!session?.user) {
    return <Navigate to={redirectTo} replace />;
  }

  if (requiredPermissions.length > 0 && !requiredPermissions.some((perm) => hasPermission(perm))) {
    return <Navigate to="/" replace />;
  }

  return children;
}

function RouteSeo() {
  const { pathname } = useLocation();

  useEffect(() => {
    const metadata = getSeoMetadata(pathname);
    document.title = metadata.title;

    const robotsTags = document.querySelectorAll('meta[name="robots"]');
    let robots = robotsTags[0];
    if (!robots) {
      robots = document.createElement('meta');
      robots.name = 'robots';
      document.head.appendChild(robots);
    }
    robotsTags.forEach((meta, index) => {
      if (index > 0) meta.remove();
    });
    robots.content = metadata.robots;

    const descriptions = document.querySelectorAll('meta[name="description"]');
    let description = descriptions[0];
    if (!description) {
      description = document.createElement('meta');
      description.name = 'description';
      document.head.appendChild(description);
    }
    descriptions.forEach((meta, index) => {
      if (index > 0) meta.remove();
    });
    description.content = metadata.description;

    const openGraphTitle = document.querySelectorAll('meta[property="og:title"]');
    let ogTitle = openGraphTitle[0];
    if (!ogTitle) {
      ogTitle = document.createElement('meta');
      ogTitle.setAttribute('property', 'og:title');
      document.head.appendChild(ogTitle);
    }
    openGraphTitle.forEach((meta, index) => {
      if (index > 0) meta.remove();
    });
    ogTitle.content = metadata.title;

    const openGraphDescription = document.querySelectorAll('meta[property="og:description"]');
    let ogDescription = openGraphDescription[0];
    if (!ogDescription) {
      ogDescription = document.createElement('meta');
      ogDescription.setAttribute('property', 'og:description');
      document.head.appendChild(ogDescription);
    }
    openGraphDescription.forEach((meta, index) => {
      if (index > 0) meta.remove();
    });
    ogDescription.content = metadata.description;

    const openGraphImages = document.querySelectorAll('meta[property="og:image"]');
    let ogImage = openGraphImages[0];
    if (!ogImage) {
      ogImage = document.createElement('meta');
      ogImage.setAttribute('property', 'og:image');
      document.head.appendChild(ogImage);
    }
    openGraphImages.forEach((meta, index) => {
      if (index > 0) meta.remove();
    });
    ogImage.content = metadata.ogImage;

    const canonicalLinks = document.querySelectorAll('link[rel="canonical"]');
    let canonicalLink = canonicalLinks[0];
    if (!canonicalLink) {
      canonicalLink = document.createElement('link');
      canonicalLink.rel = 'canonical';
      document.head.appendChild(canonicalLink);
    }
    canonicalLinks.forEach((link, index) => {
      if (index > 0) link.remove();
    });
    canonicalLink.href = metadata.canonicalUrl;

    const openGraphUrls = document.querySelectorAll('meta[property="og:url"]');
    let openGraphUrl = openGraphUrls[0];
    if (!openGraphUrl) {
      openGraphUrl = document.createElement('meta');
      openGraphUrl.setAttribute('property', 'og:url');
      document.head.appendChild(openGraphUrl);
    }
    openGraphUrls.forEach((meta, index) => {
      if (index > 0) meta.remove();
    });
    openGraphUrl.content = metadata.canonicalUrl;
  }, [pathname]);

  return null;
}

// Helper component to scroll window to top on route navigation & track PAGE_VIEW
function ScrollToTop() {
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo(0, 0);
    import('./utils/analytics.js').then(({ logAnalyticsEvent }) => {
      logAnalyticsEvent('PAGE_VIEW', { pagePath: pathname, metadata: { page_path: pathname }, deduplicate: true });
    }).catch(() => {});
  }, [pathname]);

  return null;
}

function CapacitorBridge() {
  useEffect(() => {
    let listenerHandle = null;
    (async () => {
      try {
        const { Capacitor } = await import('@capacitor/core');
        if (!Capacitor.isNativePlatform()) return;
        const { App: CapApp } = await import('@capacitor/app');
        listenerHandle = await CapApp.addListener('backButton', ({ canGoBack }) => {
          if (canGoBack && window.location.pathname !== '/') {
            window.history.back();
          } else {
            CapApp.exitApp();
          }
        });
      } catch {
        // Ignore on web
      }
    })();
    return () => {
      if (listenerHandle && typeof listenerHandle.remove === 'function') {
        listenerHandle.remove();
      }
    };
  }, []);

  return null;
}

function MainLayout() {
  const location = useLocation();
  const isAdminRoute = location.pathname.startsWith('/admin');
  const isDashboardRoute = location.pathname.startsWith('/dashboard');
  const isPhlebotomistRoute = location.pathname.startsWith('/phlebotomist');
  const isStandaloneApp = isAdminRoute || isDashboardRoute || isPhlebotomistRoute;

  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [isCalcModalOpen, setIsCalcModalOpen] = useState(false);
  const [activeCalcSlug, setActiveCalcSlug] = useState('bmi-calculator');
  const [isCallbackModalOpen, setIsCallbackModalOpen] = useState(false);
  const [callbackInitialPhone, setCallbackInitialPhone] = useState('');

  const handleOpenUploadModal = () => setIsUploadModalOpen(true);
  const handleCloseUploadModal = () => setIsUploadModalOpen(false);

  const handleOpenCallbackModal = (phone = '') => {
    setCallbackInitialPhone(phone);
    setIsCallbackModalOpen(true);
  };
  const handleCloseCallbackModal = () => setIsCallbackModalOpen(false);

  const handleOpenCalcModal = (slug = 'bmi-calculator') => {
    setActiveCalcSlug(slug);
    setIsCalcModalOpen(true);
  };
  const handleCloseCalcModal = () => setIsCalcModalOpen(false);

  useEffect(() => {
    const handleGlobalCalcModal = (e) => {
      const slug = e.detail?.slug || 'bmi-calculator';
      handleOpenCalcModal(slug);
    };

    const handleGlobalCallbackModal = (e) => {
      const phone = e.detail?.phone || '';
      handleOpenCallbackModal(phone);
    };

    window.addEventListener('open-calculator-modal', handleGlobalCalcModal);
    window.addEventListener('open-callback-modal', handleGlobalCallbackModal);
    return () => {
      window.removeEventListener('open-calculator-modal', handleGlobalCalcModal);
      window.removeEventListener('open-callback-modal', handleGlobalCallbackModal);
    };
  }, []);

  return (
    <>
      <RouteSeo />
      <ScrollToTop />
      <div className={`min-h-screen flex flex-col font-sans font-healthians selection:bg-purple-100 selection:text-purple-900 antialiased w-full max-w-full overflow-x-hidden ${isAdminRoute ? 'bg-slate-900 text-slate-100' : 'bg-white text-slate-900'}`}>
        <CapacitorBridge />
        
        {/* Responsive Header Navbar (Public Consumer Pages Only) */}
        {!isStandaloneApp && (
          <Navbar onOpenUploadModal={handleOpenUploadModal} onOpenCalculatorModal={handleOpenCalcModal} />
        )}

        {/* Main Content Area */}
        <main className="flex-1">
          <RouteErrorBoundary>
          <Suspense fallback={<PageRouteFallback />}>
          <Routes>
            <Route path="/" element={<HomePage onOpenUploadModal={handleOpenUploadModal} onOpenCalculatorModal={handleOpenCalcModal} />} />
            <Route path="/services" element={<ServicesPage onOpenUploadModal={handleOpenUploadModal} />} />
            <Route path="/home-nursing-care" element={<HomeNursingCarePage onOpenUploadModal={handleOpenUploadModal} />} />
            <Route path="/home-nursing" element={<Navigate to="/home-nursing-care" replace />} />
            <Route path="/services/:slug" element={<ServiceDetailPage onOpenUploadModal={handleOpenUploadModal} />} />
            <Route path="/surgeries" element={<SurgeriesPage onOpenUploadModal={handleOpenUploadModal} />} />
            <Route path="/surgeries/:slug" element={<SurgeryDetailPage onOpenUploadModal={handleOpenUploadModal} />} />
            <Route path="/health-library" element={<HealthLibraryPage onOpenUploadModal={handleOpenUploadModal} />} />
            <Route path="/health-library/:slug" element={<ArticleDetailPage onOpenUploadModal={handleOpenUploadModal} />} />
            <Route path="/health-calculators" element={<HealthCalculatorsPage onOpenCalculatorModal={handleOpenCalcModal} />} />
            <Route path="/health-calculators/:slug" element={<CalculatorDetailPage onOpenUploadModal={handleOpenUploadModal} />} />
            <Route path="/about" element={<AboutPage onOpenUploadModal={handleOpenUploadModal} />} />
            <Route path="/how-it-works" element={<HowItWorksPage onOpenUploadModal={handleOpenUploadModal} />} />
            <Route path="/providers" element={<ProvidersPage />} />
            <Route path="/contact" element={<ContactPage />} />
            <Route path="/telemedicine" element={<TelemedicinePage onOpenUploadModal={handleOpenUploadModal} />} />
            <Route path="/telemedicine/:slug" element={<DoctorDetailPage onOpenUploadModal={handleOpenUploadModal} />} />
            <Route path="/genomics" element={<GenomicsPage />} />
            <Route path="/legal/:type" element={<LegalPage />} />
            <Route path="/important-information-before-booking" element={<ImportantInfoBeforeBookingPage onOpenUploadModal={handleOpenUploadModal} />} />
            <Route path="/auth" element={<AuthPage />} />
            <Route path="/login" element={<AuthPage />} />
            <Route path="/signup" element={<AuthPage />} />
            <Route path="/track" element={<OrderTrackingPage />} />
            <Route path="/track/:orderCode" element={<OrderTrackingPage />} />
            <Route path="/account" element={<Navigate to="/dashboard" replace />} />
            <Route path="/dashboard" element={<ProtectedRoute><GenericDashboardPage /></ProtectedRoute>} />
            <Route path="/phlebotomist" element={<PhlebotomistPortalPage />} />
            <Route path="/join-phlebotomist" element={<PhlebotomistOnboardingPage />} />
            <Route path="/admin/dispatch" element={<DispatchDashboard />} />
            <Route path="/admin" element={<AdminDashboardPage />} />
            <Route path="/admin/*" element={<AdminDashboardPage />} />
          </Routes>
          </Suspense>
          </RouteErrorBoundary>
        </main>

        {/* Public Website Footer & Floating Widgets (Public Consumer Pages Only) */}
        {!isStandaloneApp && (
          <>
            <Footer onOpenUploadModal={handleOpenUploadModal} />
            <CareManagerCTA />
            <CallbackBottomStrip onOpenCallbackModal={handleOpenCallbackModal} />
            <HealthExpressAssistant onOpenUploadModal={handleOpenUploadModal} />
          </>
        )}

        {/* Global Slide-over Cart & Modals */}
        <CartDrawer />

        <CalculatorModal 
          isOpen={isCalcModalOpen}
          calculatorSlug={activeCalcSlug}
          onClose={handleCloseCalcModal}
        />

        <PrescriptionModal 
          isOpen={isUploadModalOpen} 
          onClose={handleCloseUploadModal} 
        />

        <CallbackModal
          isOpen={isCallbackModalOpen}
          onClose={handleCloseCallbackModal}
          initialPhone={callbackInitialPhone}
        />

      </div>
    </>
  );
}

export default function App() {
  return (
    <RouteErrorBoundary>
      <AuthProvider>
        <CartProvider>
          <ToastProvider>
            <Router>
              <MainLayout />
            </Router>
          </ToastProvider>
        </CartProvider>
      </AuthProvider>
    </RouteErrorBoundary>
  );
}

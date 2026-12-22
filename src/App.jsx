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
import HealthExpressIntro from './components/common/HealthExpressIntro';
import { getSeoMetadata } from './seo/metadata';

import HomePage from './pages/HomePage';

const ServicesPage = lazy(() => import('./pages/ServicesPage'));
const HomeNursingCarePage = lazy(() => import('./pages/HomeNursingCarePage'));
const ServiceDetailPage = lazy(() => import('./pages/ServiceDetailPage'));
const HealthLibraryPage = lazy(() => import('./pages/HealthLibraryPage'));
const ArticleDetailPage = lazy(() => import('./pages/ArticleDetailPage'));
const HealthCalculatorsPage = lazy(() => import('./pages/HealthCalculatorsPage'));
const CalculatorDetailPage = lazy(() => import('./pages/CalculatorDetailPage'));
const SurgeriesPage = lazy(() => import('./pages/SurgeriesPage'));
const SurgeryDetailPage = lazy(() => import('./pages/SurgeryDetailPage'));
const AboutPage = lazy(() => import('./pages/AboutPage'));
const HowItWorksPage = lazy(() => import('./pages/HowItWorksPage'));
const ProvidersPage = lazy(() => import('./pages/ProvidersPage'));
const ContactPage = lazy(() => import('./pages/ContactPage'));
const TelemedicinePage = lazy(() => import('./pages/TelemedicinePage'));
const DoctorDetailPage = lazy(() => import('./pages/DoctorDetailPage'));
const GenomicsPage = lazy(() => import('./pages/GenomicsPage'));
const LegalPage = lazy(() => import('./pages/LegalPage'));
const ImportantInfoBeforeBookingPage = lazy(() => import('./pages/ImportantInfoBeforeBookingPage'));
const AuthPage = lazy(() => import('./pages/AuthPage'));
const GenericDashboardPage = lazy(() => import('./pages/GenericDashboardPage'));
const AdminDashboardPage = lazy(() => import('./pages/AdminDashboardPage'));
const DispatchDashboard = lazy(() => import('./pages/admin/Dispatch'));
const OrderTrackingPage = lazy(() => import('./pages/OrderTrackingPage'));
const PhlebotomistPortalPage = lazy(() => import('./pages/PhlebotomistPortalPage'));
const PhlebotomistOnboardingPage = lazy(() => import('./pages/PhlebotomistOnboardingPage'));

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
      {!isStandaloneApp && <HealthExpressIntro />}
      <div className={`min-h-screen flex flex-col font-sans font-healthians selection:bg-purple-100 selection:text-purple-900 antialiased w-full max-w-full overflow-x-hidden ${isAdminRoute ? 'bg-slate-900 text-slate-100' : 'bg-white text-slate-900'}`}>
        <CapacitorBridge />
        
        {/* Responsive Header Navbar (Public Consumer Pages Only) */}
        {!isStandaloneApp && (
          <Navbar onOpenUploadModal={handleOpenUploadModal} onOpenCalculatorModal={handleOpenCalcModal} />
        )}

        {/* Main Content Area */}
        <main className="flex-1">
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
    <AuthProvider>
      <CartProvider>
        <ToastProvider>
          <Router>
            <MainLayout />
          </Router>
        </ToastProvider>
      </CartProvider>
    </AuthProvider>
  );
}

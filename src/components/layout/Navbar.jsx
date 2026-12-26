import React, { useState, useEffect, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { 
  Menu, X, MessageSquare, ArrowRight, Upload, User, LogOut, 
  ShoppingBag, ShieldAlert, MapPin, ChevronDown,
  Package, FileText, Navigation, Loader2, AlertCircle, Phone, Bell, Search 
} from 'lucide-react';
import { fetchServices } from '../../services/catalogService';
import { openWhatsApp, DEFAULT_MESSAGES } from '../../utils/whatsapp';
import { HEALTH_MANAGER_PHONE, HEALTH_MANAGER_DISPLAY_PHONE } from '../../config/constants';
import { fetchSiteContentMap } from '../../services/cmsService';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import { fetchUserNotifications, subscribeUserNotifications } from '../../services/notificationService';
import { unsubscribeChannel } from '../../services/realtimeService';
import WaitlistModal from '../common/WaitlistModal';
import AuthModal from '../common/AuthModal';
import LanguageSelector from '../common/LanguageSelector';
import { checkPincodeServiceability } from '../../services/serviceabilityService';

const CITIES_LIST = [
  { name: 'Bengaluru', isLive: true, badge: 'LIVE' },
  { name: 'Delhi NCR', isLive: false, badge: 'Coming Soon' },
  { name: 'Mumbai', isLive: false, badge: 'Coming Soon' },
  { name: 'Hyderabad', isLive: false, badge: 'Coming Soon' },
  { name: 'Chennai', isLive: false, badge: 'Coming Soon' },
  { name: 'Kolkata', isLive: false, badge: 'Coming Soon' },
  { name: 'Pune', isLive: false, badge: 'Coming Soon' },
  { name: 'Indore', isLive: false, badge: 'Coming Soon' }
];

export default function Navbar({ onOpenUploadModal }) {
  const [isScrolled, setIsScrolled] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [showLocationMenu, setShowLocationMenu] = useState(false);
  const locationMenuRef = useRef(null);
  const [showAdminExitModal, setShowAdminExitModal] = useState(false);
  const [pendingTarget, setPendingTarget] = useState(null);

  // Waitlist Modal state
  const [isWaitlistOpen, setIsWaitlistOpen] = useState(false);
  const [waitlistCity, setWaitlistCity] = useState('Delhi NCR');
  const [isTrackAuthOpen, setIsTrackAuthOpen] = useState(false);

  // Global Navbar Search state
  const [navSearchQuery, setNavSearchQuery] = useState('');
  const [navSearchResults, setNavSearchResults] = useState([]);
  const [navSearchLoading, setNavSearchLoading] = useState(false);
  const [navSearchOpen, setNavSearchOpen] = useState(false);
  const navSearchRef = useRef(null);

  useEffect(() => {
    const q = navSearchQuery.trim();
    if (q.length < 2) {
      setNavSearchResults([]);
      setNavSearchLoading(false);
      return undefined;
    }
    let active = true;
    setNavSearchLoading(true);
    const timer = setTimeout(async () => {
      try {
        const res = await fetchServices({ search: q, pageSize: 8 });
        if (active) {
          setNavSearchResults(res?.services || []);
        }
      } catch {
        if (active) setNavSearchResults([]);
      } finally {
        if (active) setNavSearchLoading(false);
      }
    }, 220);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [navSearchQuery]);

  useEffect(() => {
    const onDocClick = (e) => {
      if (navSearchRef.current && !navSearchRef.current.contains(e.target)) {
        setNavSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const handleNavSearchSubmit = (e) => {
    e.preventDefault();
    const q = navSearchQuery.trim();
    if (!q) return;
    setNavSearchOpen(false);
    setIsMobileMenuOpen(false);
    navigate(`/services?search=${encodeURIComponent(q)}`);
  };

  const handleSelectSearchService = (item) => {
    setNavSearchOpen(false);
    setNavSearchQuery('');
    setIsMobileMenuOpen(false);
    navigate(`/services/${item.slug}`);
  };

  useEffect(() => {
    const onOpenAuth = () => setIsTrackAuthOpen(true);
    window.addEventListener('open-auth-modal', onOpenAuth);
    return () => window.removeEventListener('open-auth-modal', onOpenAuth);
  }, []);

  const handleTrackOrderClick = (e) => {
    e.preventDefault();
    setIsMobileMenuOpen(false);
    if (showCustomerAccount) {
      if (location.pathname.startsWith('/admin') && isAdminUser) {
        setPendingTarget('/dashboard?tab=orders');
        setShowAdminExitModal(true);
        return;
      }
      navigate('/dashboard?tab=orders');
      return;
    }
    setIsTrackAuthOpen(true);
  };

  const [supportPhone, setSupportPhone] = useState(HEALTH_MANAGER_PHONE);
  const [supportDisplayPhone, setSupportDisplayPhone] = useState(HEALTH_MANAGER_DISPLAY_PHONE);

  useEffect(() => {
    let active = true;
    fetchSiteContentMap().then((map) => {
      if (!active || !map?.contact_info) return;
      if (map.contact_info.whatsapp) setSupportPhone(map.contact_info.whatsapp);
      if (map.contact_info.phone) setSupportDisplayPhone(map.contact_info.phone);
    });
    return () => { active = false; };
  }, []);

  // Location state (remembered during browsing session; defaults to "City or Zip" when unset)
  const [selectedLocation, setSelectedLocation] = useState(() => {
    try {
      return sessionStorage.getItem('he_user_location') || '';
    } catch {
      return '';
    }
  });
  const [pincodeInput, setPincodeInput] = useState(() => {
    try {
      return sessionStorage.getItem('he_user_pincode') || '';
    } catch {
      return '';
    }
  });
  const [isCheckingPincode, setIsCheckingPincode] = useState(false);

  // Geolocation states
  const [isDetectingLocation, setIsDetectingLocation] = useState(false);
  const [locationError, setLocationError] = useState(null);

  const location = useLocation();
  const navigate = useNavigate();
  const { user, isLoggedIn, logout } = useAuth();
  const { itemCount, openCart } = useCart();
  const [unreadNotifCount, setUnreadNotifCount] = useState(0);

  const isAdminUser = Boolean(
    user && (
      user.name?.toLowerCase() === 'admin' ||
      user.email?.toLowerCase()?.includes('admin') ||
      user.role === 'admin'
    )
  );

  useEffect(() => {
    if (!isLoggedIn || !user?.id || isAdminUser) {
      setUnreadNotifCount(0);
      return;
    }

    let isMounted = true;
    const refreshCount = async () => {
      try {
        const { unreadCount } = await fetchUserNotifications(user.id);
        if (isMounted) setUnreadNotifCount(unreadCount);
      } catch {
        // Silent fail so navbar stays clean if migration not yet applied
      }
    };

    refreshCount();
    const channel = subscribeUserNotifications(user.id, refreshCount);

    return () => {
      isMounted = false;
      if (channel) unsubscribeChannel(channel);
    };
  }, [isLoggedIn, user?.id, isAdminUser]);

  const showCustomerAccount = isLoggedIn && !isAdminUser;

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 15);
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Intercept navigation links if leaving /admin while signed in
  const handleLinkClick = (e, targetHref) => {
    if (location.pathname === '/admin' && targetHref !== '/admin') {
      e.preventDefault();
      setPendingTarget(targetHref);
      setShowAdminExitModal(true);
    }
  };

  // Close menus on route change
  useEffect(() => {
    setIsMobileMenuOpen(false);
    setShowProfileMenu(false);
    setShowLocationMenu(false);
    setLocationError(null);
  }, [location]);

  // Lock body scroll when mobile drawer is open
  useEffect(() => {
    if (isMobileMenuOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isMobileMenuOpen]);

  useEffect(() => {
    const syncLocationFromEvent = (e) => {
      const pin = e?.detail?.pincode || '';
      const city = e?.detail?.city || '';
      if (pin) {
        setSelectedLocation(city ? `${city}, ${pin}` : `PIN: ${pin}`);
        setPincodeInput(pin);
      } else if (city) {
        setSelectedLocation(city);
        setPincodeInput('');
      } else {
        setSelectedLocation('');
        setPincodeInput('');
      }
    };
    window.addEventListener('he-location-change', syncLocationFromEvent);
    return () => window.removeEventListener('he-location-change', syncLocationFromEvent);
  }, []);

  const handleSelectLocation = (locName) => {
    if (locName === 'Bengaluru' || locName === 'Bangalore') {
      setSelectedLocation('Bengaluru');
      setPincodeInput('');
      try {
        sessionStorage.setItem('he_user_location', 'Bengaluru');
        sessionStorage.setItem('he_user_city', 'Bengaluru');
        sessionStorage.removeItem('he_user_pincode');
        localStorage.setItem('he_user_city', 'Bengaluru');
      } catch { /* ignore */ }
      window.dispatchEvent(new CustomEvent('he-location-change', { detail: { city: 'Bengaluru', pincode: '', isServiceable: true } }));
      setLocationError(null);
      setShowLocationMenu(false);
    } else {
      setShowLocationMenu(false);
      setIsMobileMenuOpen(false);
      setWaitlistCity(locName);
      setIsWaitlistOpen(true);
    }
  };

  const handleApplyPincode = async (e) => {
    if (e) e.preventDefault();
    const cleaned = pincodeInput.replace(/\D/g, '').slice(0, 6);
    if (!/^\d{6}$/.test(cleaned)) {
      setLocationError('Please enter a valid 6-digit PIN code.');
      return;
    }

    setLocationError(null);
    setIsCheckingPincode(true);
    try {
      const res = await checkPincodeServiceability(cleaned);
      const isOk = Boolean(res.isServiceable ?? res.serviceable);
      const resolvedCity = res.city || '';
      const label = resolvedCity ? `${resolvedCity}, ${cleaned}` : `PIN: ${cleaned}`;
      setSelectedLocation(label);
      setPincodeInput(cleaned);
      try {
        sessionStorage.setItem('he_user_location', label);
        sessionStorage.setItem('he_user_city', resolvedCity);
        sessionStorage.setItem('he_user_pincode', cleaned);
      } catch { /* ignore */ }
      window.dispatchEvent(
        new CustomEvent('he-location-change', {
          detail: { city: resolvedCity, pincode: cleaned, isServiceable: isOk }
        })
      );
      setShowLocationMenu(false);

      if (!isOk || location.pathname === '/services') {
        navigate(`/services?pincode=${cleaned}`);
      }
    } catch {
      setLocationError('Could not verify PIN code right now. Please try again.');
    } finally {
      setIsCheckingPincode(false);
    }
  };

  const handleClearLocation = () => {
    setSelectedLocation('');
    setPincodeInput('');
    setLocationError(null);
    try {
      sessionStorage.removeItem('he_user_location');
      sessionStorage.removeItem('he_user_pincode');
    } catch { /* ignore */ }
    window.dispatchEvent(new CustomEvent('he-location-change', { detail: { city: '', pincode: '' } }));
    setShowLocationMenu(false);
  };

  useEffect(() => {
    if (!showLocationMenu) return;
    const handleClickOutside = (event) => {
      if (locationMenuRef.current && !locationMenuRef.current.contains(event.target)) {
        setShowLocationMenu(false);
      }
    };
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setShowLocationMenu(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [showLocationMenu]);

  const matchSupportedCity = (rawCity) => {
    if (!rawCity) return null;
    const lowerRaw = String(rawCity).toLowerCase();
    const matched = CITIES_LIST.find((c) => {
      const lowerLoc = c.name.toLowerCase();
      return (
        lowerRaw.includes(lowerLoc) ||
        lowerLoc.includes(lowerRaw) ||
        (c.name === 'Bengaluru' && (lowerRaw.includes('bangalore') || lowerRaw.includes('bengaluru'))) ||
        (c.name === 'Delhi NCR' &&
          (lowerRaw.includes('delhi') ||
            lowerRaw.includes('gurgaon') ||
            lowerRaw.includes('gurugram') ||
            lowerRaw.includes('noida') ||
            lowerRaw.includes('faridabad') ||
            lowerRaw.includes('ghaziabad')))
      );
    });
    return matched ? matched.name : rawCity;
  };

  const matchCityByBoundingBox = (lat, lon) => {
    const boxes = [
      { name: 'Bengaluru', minLat: 12.7, maxLat: 13.3, minLon: 77.3, maxLon: 77.9 },
      { name: 'Mumbai', minLat: 18.85, maxLat: 19.35, minLon: 72.75, maxLon: 73.1 },
      { name: 'Delhi NCR', minLat: 28.35, maxLat: 28.9, minLon: 76.8, maxLon: 77.55 },
      { name: 'Hyderabad', minLat: 17.2, maxLat: 17.6, minLon: 78.25, maxLon: 78.7 },
      { name: 'Chennai', minLat: 12.85, maxLat: 13.25, minLon: 80.1, maxLon: 80.35 },
      { name: 'Pune', minLat: 18.4, maxLat: 18.7, minLon: 73.7, maxLon: 74.0 }
    ];
    const hit = boxes.find((b) => lat >= b.minLat && lat <= b.maxLat && lon >= b.minLon && lon <= b.maxLon);
    return hit ? hit.name : null;
  };

  // Reverse Geocoding helper to resolve city from GPS coordinates
  const detectCityFromCoords = async (lat, lon) => {
    // 1. Primary: BigDataCloud client reverse-geocode (CORS-friendly, no User-Agent restriction)
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 5000);
      const res = await fetch(
        `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=en`,
        { signal: controller.signal }
      );
      clearTimeout(timeoutId);
      if (res.ok) {
        const data = await res.json();
        const rawCity = data.city || data.locality || data.principalSubdivision;
        const resolved = matchSupportedCity(rawCity);
        if (resolved) return resolved;
      }
    } catch (err) {
      console.warn('BigDataCloud reverse geocoding fallback:', err);
    }

    // 2. Fallback: OpenStreetMap Nominatim
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 5000);
      const res = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}&zoom=10`,
        { signal: controller.signal }
      );
      clearTimeout(timeoutId);
      if (res.ok) {
        const data = await res.json();
        const addr = data.address || {};
        const rawCity = addr.city || addr.town || addr.village || addr.county || addr.state_district || addr.state;
        const resolved = matchSupportedCity(rawCity);
        if (resolved) return resolved;
      }
    } catch (err) {
      console.warn('Nominatim reverse geocoding fallback:', err);
    }

    // 3. Offline/CSP fallback: major Indian metro coordinate bounding boxes
    return matchCityByBoundingBox(lat, lon);
  };

  // Handler for "Use Current Location"
  const handleUseCurrentLocation = () => {
    if (isDetectingLocation) return;
    setLocationError(null);

    if (!navigator || !navigator.geolocation) {
      setLocationError("Geolocation is not supported by your browser. Please select your city manually.");
      return;
    }

    setIsDetectingLocation(true);

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const { latitude, longitude } = position.coords;
        const resolvedCity = await detectCityFromCoords(latitude, longitude);
        setIsDetectingLocation(false);

        if (resolvedCity) {
          handleSelectLocation(resolvedCity);
        } else {
          setLocationError("Unable to detect your city name. Please select manually.");
        }
      },
      (error) => {
        setIsDetectingLocation(false);
        if (error.code === error.PERMISSION_DENIED) {
          setLocationError("Location access was denied. Please select your city manually.");
        } else {
          setLocationError("Unable to detect your location. Please select your city manually.");
        }
      },
      { timeout: 10000, maximumAge: 60000 }
    );
  };

  // Menu bar service category navigation links
  const menuBarLinks = [
    { label: 'All Services', href: '/services' },
    { label: 'Lab Tests', href: '/services?category=lab-tests' },
    { label: 'Radiology', href: '/services?category=imaging' },
    { label: 'Health Packages', href: '/services?category=health-packages' },
    { label: 'Home Nursing', href: '/home-nursing-care' },
    { label: 'Genomics', href: '/genomics' },
    { label: 'Surgeries', href: '/surgeries' },
    { label: 'Telemedicine', href: '/telemedicine', badge: 'Soon' },
    { label: 'Health Library', href: '/health-library' },
    { label: 'Calculators', href: '/health-calculators' },
    { label: 'For Providers', href: '/providers' },
    { label: 'About', href: '/about' }
  ];

  return (
    <header className={`sticky top-0 z-40 bg-white transition-all duration-200 border-b border-slate-200/90 ${
      isScrolled ? 'shadow-md' : 'shadow-2xs'
    }`}>
      
      {/* ================= 1. TOP UTILITY BAR ================= */}
      <div className="bg-white border-b border-slate-100 py-1 sm:py-1.5">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between gap-3">
            
            {/* Left: Brand Logo & Location Selector */}
            <div className="flex items-center gap-3 sm:gap-4 shrink-0">
              <Link to="/" onClick={(e) => handleLinkClick(e, '/')} className="flex items-center group py-0.5 notranslate" translate="no">
                <img 
                  src="/logo.png" 
                  alt="Health Express - Everything Health Fast Tracked" 
                  className="h-9 sm:h-10 lg:h-11 w-auto object-contain transition-transform group-hover:scale-[1.02]"
                />
              </Link>

              {/* Desktop Location Dropdown */}
              <div ref={locationMenuRef} className="hidden lg:block relative">
                <button
                  onClick={() => setShowLocationMenu(!showLocationMenu)}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-50 hover:bg-purple-50 text-slate-700 hover:text-purple-900 border border-slate-200/90 text-xs font-bold transition-all cursor-pointer"
                  title="City or Zip"
                >
                  <MapPin className="w-3.5 h-3.5 text-purple-700 shrink-0" />
                  <span className="truncate max-w-[110px]">{selectedLocation || 'City or Zip'}</span>
                  <ChevronDown className="w-3 h-3 text-slate-400" />
                </button>

                {showLocationMenu && (
                  <div className="absolute left-0 mt-2 w-72 bg-white rounded-2xl shadow-xl border border-slate-200 p-3 z-50 animate-in fade-in duration-100 text-left space-y-2.5">
                    
                    {/* Enter 6-digit PIN Code */}
                    <form onSubmit={handleApplyPincode} className="space-y-1.5">
                      <label className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 block">
                        Enter PIN / ZIP Code
                      </label>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={6}
                          value={pincodeInput}
                          onChange={(e) => setPincodeInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                          placeholder="e.g. 560001"
                          className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-purple-600"
                        />
                        <button
                          type="submit"
                          disabled={isCheckingPincode}
                          className="px-3 py-1.5 rounded-lg bg-purple-700 hover:bg-purple-800 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                        >
                          {isCheckingPincode ? '...' : 'Check'}
                        </button>
                      </div>
                      {selectedLocation && (
                        <button
                          type="button"
                          onClick={handleClearLocation}
                          className="text-[11px] font-semibold text-slate-500 hover:text-purple-700 underline cursor-pointer"
                        >
                          Reset location (show all services)
                        </button>
                      )}
                    </form>

                    {/* Prominent "Use Current Location" Action */}
                    <button
                      onClick={handleUseCurrentLocation}
                      disabled={isDetectingLocation}
                      className="w-full text-left p-2 rounded-xl bg-purple-50 hover:bg-purple-100 text-purple-900 border border-purple-200 transition-colors flex items-center justify-between group cursor-pointer disabled:opacity-60 mb-2"
                    >
                      <div className="flex items-center gap-2">
                        <Navigation className={`w-4 h-4 text-purple-700 shrink-0 ${isDetectingLocation ? 'animate-spin' : 'group-hover:scale-110 transition-transform'}`} />
                        <div>
                          <span className="text-xs font-extrabold block leading-tight">
                            {isDetectingLocation ? 'Detecting your location...' : 'Use Current Location'}
                          </span>
                          <span className="text-[10px] text-purple-700 font-semibold block mt-0.5">
                            {isDetectingLocation ? 'Finding your GPS coordinates' : 'Detect my current city'}
                          </span>
                        </div>
                      </div>
                      {isDetectingLocation && <Loader2 className="w-3.5 h-3.5 text-purple-700 animate-spin shrink-0" />}
                    </button>

                    {/* Location Error / Feedback */}
                    {locationError && (
                      <div className="mb-2 p-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-[10px] font-semibold flex items-start gap-1.5 leading-snug">
                        <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                        <span>{locationError}</span>
                      </div>
                    )}

                    {/* Manual City Selection List */}
                    <div className="border-t border-slate-100 pt-1">
                      <div className="flex items-center justify-between px-2.5 py-1">
                        <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                          SELECT CITY
                        </span>
                        <span className="text-[9px] font-bold text-purple-700 bg-purple-50 px-1.5 py-0.5 rounded">
                          Bengaluru Live
                        </span>
                      </div>
                      <div className="max-h-60 overflow-y-auto space-y-1">
                        {CITIES_LIST.map((cityObj) => (
                          <button
                            key={cityObj.name}
                            onClick={() => handleSelectLocation(cityObj.name)}
                            className={`w-full text-left px-2.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center justify-between cursor-pointer ${
                              cityObj.isLive
                                ? 'bg-purple-50 text-purple-900 border border-purple-200/80 font-black shadow-2xs'
                                : 'text-slate-700 hover:bg-slate-50 border border-transparent'
                            }`}
                          >
                            <span className="flex items-center gap-1.5">
                              {cityObj.name}
                            </span>
                            {cityObj.isLive ? (
                              <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-black border border-emerald-300">
                                Active Live
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[10px] font-bold border border-amber-200 hover:bg-purple-100 hover:text-purple-900 transition-colors">
                                Coming Soon 🔔
                              </span>
                            )}
                          </button>
                        ))}
                      </div>
                    </div>

                  </div>
                )}
              </div>

              {/* Desktop / Tablet Language Selector */}
              <div className="hidden sm:block">
                <LanguageSelector />
              </div>
            </div>

            {/* Center: Global Search Bar (Desktop) */}
            <div ref={navSearchRef} className="hidden md:block relative flex-1 max-w-sm mx-2">
              <form onSubmit={handleNavSearchSubmit} className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={navSearchQuery}
                  onFocus={() => setNavSearchOpen(true)}
                  onChange={(e) => {
                    setNavSearchQuery(e.target.value);
                    setNavSearchOpen(true);
                  }}
                  placeholder="Search tests, scans, packages..."
                  aria-label="Search tests, scans, or packages"
                  className="w-full pl-8 pr-7 py-1.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-purple-500 text-xs text-slate-900 placeholder:text-slate-400 outline-none transition-colors"
                />
                {navSearchQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setNavSearchQuery('');
                      setNavSearchResults([]);
                    }}
                    aria-label="Clear search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </form>

              {navSearchOpen && navSearchQuery.trim().length >= 2 && (
                <div className="absolute left-0 right-0 mt-1.5 bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden z-50">
                  {navSearchLoading ? (
                    <div className="p-3 text-xs text-slate-500 flex items-center gap-2">
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-purple-600" />
                      <span>Searching tests...</span>
                    </div>
                  ) : navSearchResults.length === 0 ? (
                    <div className="p-3 text-xs text-slate-500">
                      No tests found for &ldquo;{navSearchQuery.trim()}&rdquo;. Press Enter to browse all services.
                    </div>
                  ) : (
                    <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                      {navSearchResults.map((item) => (
                        <button
                          key={item.id || item.slug}
                          type="button"
                          onClick={() => handleSelectSearchService(item)}
                          className="w-full text-left px-3.5 py-2.5 hover:bg-purple-50 transition-colors flex items-center justify-between gap-3 cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-slate-900 truncate">{item.name}</div>
                            <div className="text-[10px] text-slate-500 truncate">{item.category_name || 'Diagnostic Test'}</div>
                          </div>
                          <div className="text-xs font-extrabold text-purple-700 shrink-0">
                            ₹{Number(item.discount_price ?? item.price ?? 0).toLocaleString('en-IN')}
                          </div>
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={handleNavSearchSubmit}
                        className="w-full text-center px-3 py-2 bg-slate-50 hover:bg-purple-50 text-[11px] font-bold text-purple-700 cursor-pointer"
                      >
                        View all results for &ldquo;{navSearchQuery.trim()}&rdquo; →
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Right: Auth State, Orders, Cart, WhatsApp */}
            <div className="hidden md:flex items-center gap-2.5 shrink-0 text-xs">

              <button
                type="button"
                onClick={handleTrackOrderClick}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-900 hover:bg-emerald-100 font-bold transition-colors whitespace-nowrap cursor-pointer"
              >
                <Package className="w-3.5 h-3.5" />
                <span>Track Order</span>
                <span className="rounded-md bg-emerald-200 px-1.5 py-0.5 text-[9px] font-black uppercase text-emerald-900">
                  Live
                </span>
              </button>

              {/* Customer Support Phone Display (Healthians Style - Image 3) */}
              <a
                href={`tel:${supportPhone}`}
                className="hidden lg:flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-purple-50 hover:bg-purple-100 text-slate-800 border border-purple-200/90 transition-all group notranslate"
                translate="no"
                title={`Call Customer Support (${supportDisplayPhone})`}
              >
                <div className="w-7 h-7 rounded-lg bg-purple-700 text-white flex items-center justify-center shrink-0 shadow-2xs group-hover:scale-105 transition-transform">
                  <Phone className="w-3.5 h-3.5" />
                </div>
                <div className="text-left leading-tight">
                  <span className="text-[10px] text-purple-700 font-extrabold uppercase tracking-wider block">
                    Customer Support
                  </span>
                  <span className="text-xs font-black text-slate-900 group-hover:text-purple-900 block font-mono">
                    {supportDisplayPhone}
                  </span>
                </div>
              </a>

              {/* Logged-in Account Dropdown vs Logged-out Sign In */}
              {showCustomerAccount ? (
                <div className="relative">
                  <button
                    onClick={() => setShowProfileMenu(!showProfileMenu)}
                    className="px-3 py-1.5 rounded-xl text-xs font-bold text-purple-900 bg-purple-100 hover:bg-purple-200 transition-all border border-purple-200 shadow-2xs flex items-center gap-1.5 cursor-pointer"
                  >
                    <div className="w-5 h-5 rounded-full bg-purple-700 text-white flex items-center justify-center text-[10px] font-bold">
                      {user?.name ? user.name.charAt(0).toUpperCase() : 'U'}
                    </div>
                    <span>{user?.name ? user.name.split(' ')[0] : 'Account'}</span>
                    <ChevronDown className="w-3 h-3 text-purple-700" />
                  </button>

                  {showProfileMenu && (
                    <div className="absolute right-0 mt-2 w-48 bg-white rounded-2xl shadow-xl border border-slate-200 p-2 z-50 animate-in fade-in duration-100 text-left">
                      <Link
                        to="/dashboard"
                        onClick={() => setShowProfileMenu(false)}
                        className="w-full text-left px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:bg-purple-50 hover:text-purple-900 flex items-center gap-2"
                      >
                        <User className="w-3.5 h-3.5 text-purple-600" />
                        <span>My Dashboard</span>
                      </Link>
                      <Link
                        to="/dashboard?tab=orders"
                        onClick={() => setShowProfileMenu(false)}
                        className="w-full text-left px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:bg-purple-50 hover:text-purple-900 flex items-center gap-2"
                      >
                        <Package className="w-3.5 h-3.5 text-purple-600" />
                        <span>My Orders</span>
                      </Link>
                      <Link
                        to="/dashboard?tab=vault"
                        onClick={() => setShowProfileMenu(false)}
                        className="w-full text-left px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:bg-purple-50 hover:text-purple-900 flex items-center gap-2"
                      >
                        <FileText className="w-3.5 h-3.5 text-purple-600" />
                        <span>Health Records</span>
                      </Link>
                      <Link
                        to="/dashboard?tab=notifications"
                        onClick={() => setShowProfileMenu(false)}
                        className="w-full text-left px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:bg-purple-50 hover:text-purple-900 flex items-center justify-between gap-2"
                      >
                        <span className="flex items-center gap-2">
                          <Bell className="w-3.5 h-3.5 text-purple-600" />
                          <span>Notifications</span>
                        </span>
                        {unreadNotifCount > 0 && (
                          <span className="px-1.5 py-0.5 rounded-full bg-purple-700 text-white text-[10px] font-black">
                            {unreadNotifCount > 99 ? '99+' : unreadNotifCount}
                          </span>
                        )}
                      </Link>
                      <div className="my-1 border-t border-slate-100" />
                      <button
                        onClick={() => {
                          logout();
                          setShowProfileMenu(false);
                        }}
                        className="w-full text-left px-3 py-2 rounded-xl text-xs font-semibold text-rose-600 hover:bg-rose-50 flex items-center gap-2 cursor-pointer"
                      >
                        <LogOut className="w-3.5 h-3.5 text-rose-500" />
                        <span>Sign Out</span>
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <Link
                  to="/auth"
                  className="px-3.5 py-1.5 rounded-xl text-xs font-bold text-purple-900 bg-purple-50 hover:bg-purple-100 transition-all border border-purple-200 shadow-2xs"
                >
                  Login
                </Link>
              )}

              {/* Notification Bell (Signed-in Users) */}
              {isLoggedIn && !isAdminUser && (
                <Link
                  to="/dashboard?tab=notifications"
                  className="relative p-2 rounded-xl bg-purple-50 hover:bg-purple-100 text-purple-800 border border-purple-200/80 transition-all flex items-center justify-center"
                  aria-label="Notifications"
                  title="Notifications"
                >
                  <Bell className="w-4 h-4" />
                  {unreadNotifCount > 0 && (
                    <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-amber-400 text-purple-950 text-[10px] font-black flex items-center justify-center border border-purple-900 shadow-2xs">
                      {unreadNotifCount > 99 ? '99+' : unreadNotifCount}
                    </span>
                  )}
                </Link>
              )}

              {/* Cart Icon Button */}
              <button
                onClick={openCart}
                className="relative p-2 rounded-xl bg-purple-700 hover:bg-purple-800 text-white transition-all shadow-2xs flex items-center gap-1.5 cursor-pointer"
                aria-label="Open Cart"
              >
                <ShoppingBag className="w-4 h-4 text-purple-100" />
                <span className="font-extrabold text-xs">Cart</span>
                {itemCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-white text-purple-900 text-[10px] font-black min-w-[18px] text-center shadow-2xs">
                    {itemCount}
                  </span>
                )}
              </button>

            </div>

            {/* Mobile Actions Header Bar */}
            <div className="md:hidden flex items-center gap-1.5 sm:gap-2">
              <LanguageSelector className="scale-90 origin-right" />
              <a
                href={`tel:${supportPhone}`}
                className="p-2.5 min-w-[40px] min-h-[40px] rounded-xl bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200 flex items-center justify-center active:scale-95 transition-transform"
                title={`Call Customer Support (${supportDisplayPhone})`}
                aria-label="Call Customer Support"
              >
                <Phone className="w-4 h-4 text-purple-700" />
              </a>

              {isLoggedIn && !isAdminUser && (
                <Link
                  to="/dashboard?tab=notifications"
                  className="relative p-2.5 min-w-[40px] min-h-[40px] rounded-xl bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200 flex items-center justify-center active:scale-95 transition-transform"
                  aria-label="Notifications"
                >
                  <Bell className="w-4 h-4 text-purple-700" />
                  {unreadNotifCount > 0 && (
                    <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-amber-400 text-purple-950 text-[10px] font-black flex items-center justify-center border border-purple-900 shadow-2xs">
                      {unreadNotifCount > 99 ? '99+' : unreadNotifCount}
                    </span>
                  )}
                </Link>
              )}

              <button
                onClick={openCart}
                className="relative p-2.5 min-w-[44px] min-h-[44px] rounded-xl bg-purple-700 hover:bg-purple-800 text-white flex items-center justify-center cursor-pointer touch-target active:scale-95 transition-transform"
                aria-label="Open Cart"
              >
                <ShoppingBag className="w-5 h-5 text-white" />
                {itemCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-amber-400 text-purple-950 text-[10px] font-black flex items-center justify-center border border-purple-900 shadow-2xs">
                    {itemCount}
                  </span>
                )}
              </button>

              <button
                onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
                className="p-2.5 min-w-[44px] min-h-[44px] text-slate-700 hover:text-purple-700 hover:bg-purple-50 rounded-xl cursor-pointer touch-target active:scale-95 transition-transform flex items-center justify-center"
                aria-label="Toggle Navigation Menu"
              >
                {isMobileMenuOpen ? <X className="w-6 h-6 text-purple-700" /> : <Menu className="w-6 h-6" />}
              </button>
            </div>

          </div>
        </div>
      </div>

      {/* ================= 2. SECOND LEVEL MENU / SERVICES BAR ================= */}
      <div className="relative bg-slate-50/90 border-t border-slate-100 py-1 overflow-x-auto no-scrollbar">
        <div
          aria-hidden="true"
          className="md:hidden pointer-events-none fixed right-0 h-8 w-8 bg-gradient-to-l from-slate-50 to-transparent z-10"
        />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <nav className="flex items-center gap-1 sm:gap-1.5 text-xs font-bold text-slate-700 whitespace-nowrap">
            {menuBarLinks.map((item) => {
              const isActive = location.pathname + location.search === item.href || (item.href === '/services' && location.pathname === '/services' && !location.search);
              return (
                <Link
                  key={item.label}
                  to={item.href}
                  onClick={(e) => handleLinkClick(e, item.href)}
                  className={`px-2.5 py-1 rounded-lg transition-all flex items-center gap-1.5 ${
                    isActive
                      ? 'bg-purple-800 text-white shadow-2xs font-extrabold'
                      : 'hover:bg-purple-100/70 hover:text-purple-900 text-slate-700'
                  }`}
                >
                  <span>{item.label}</span>
                  {item.badge && (
                    <span className={`text-[9px] font-black uppercase px-1.5 py-0.5 rounded-md ${
                      isActive ? 'bg-amber-400 text-purple-950' : 'bg-purple-100 text-purple-800'
                    }`}>
                      {item.badge}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>
        </div>
      </div>

      {/* Mobile Drawer Modal */}
      {isMobileMenuOpen && (
        <div className="md:hidden fixed inset-x-0 top-[105px] bottom-0 bg-slate-900/40 backdrop-blur-sm z-50 animate-in fade-in duration-150">
          <div className="bg-white border-b border-purple-100 shadow-xl px-5 pt-4 pb-8 max-h-[85vh] overflow-y-auto space-y-4 text-left">
            {/* Mobile Global Search */}
            <form onSubmit={handleNavSearchSubmit} className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={navSearchQuery}
                onChange={(e) => setNavSearchQuery(e.target.value)}
                placeholder="Search tests, scans, packages..."
                className="w-full pl-9 pr-16 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-900 outline-none focus:border-purple-500"
              />
              <button
                type="submit"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 px-2.5 py-1 rounded-lg bg-purple-700 text-white text-[11px] font-bold cursor-pointer"
              >
                Go
              </button>
            </form>

            {/* Mobile Location & Language Selectors */}
            <div className="space-y-2 pt-1 border-t border-slate-100 text-xs">
              
              {/* Mobile Language Selector Box */}
              <div className="bg-purple-50/60 p-2.5 rounded-xl border border-purple-100 flex items-center justify-between">
                <div className="flex items-center gap-1.5 font-bold text-slate-800">
                  <span>Language / ಭಾಷೆ / भाषा:</span>
                </div>
                <LanguageSelector />
              </div>

              {/* Location Box with "Use Current Location" */}
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-purple-700" />
                    <span className="font-bold text-slate-700">Selected City:</span>
                  </div>
                  <select
                    value={selectedLocation}
                    onChange={(e) => handleSelectLocation(e.target.value)}
                    className="bg-transparent font-extrabold text-purple-900 outline-none cursor-pointer text-xs"
                  >
                    {CITIES_LIST.map(c => (
                      <option key={c.name} value={c.name}>
                        {c.name} {c.isLive ? '(Active Live)' : '(Coming Soon 🔔)'}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  onClick={handleUseCurrentLocation}
                  disabled={isDetectingLocation}
                  className="w-full py-2 px-3 rounded-lg bg-purple-100 hover:bg-purple-200 text-purple-900 text-xs font-extrabold flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
                >
                  <Navigation className={`w-3.5 h-3.5 text-purple-700 ${isDetectingLocation ? 'animate-spin' : ''}`} />
                  <span>{isDetectingLocation ? 'Detecting your location...' : 'Use Current Location'}</span>
                </button>

                {locationError && (
                  <p className="text-[10px] text-amber-800 font-semibold text-center pt-0.5">
                    {locationError}
                  </p>
                )}
              </div>
            </div>

            {/* Mobile Services Navigation */}
            <div className="space-y-1 pt-2">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 px-2 py-1 block">
                Health Express Services
              </span>
              {menuBarLinks.map((item) => (
                <Link
                  key={item.label}
                  to={item.href}
                  onClick={(e) => {
                    setIsMobileMenuOpen(false);
                    handleLinkClick(e, item.href);
                  }}
                  className="px-3 py-2 rounded-xl text-xs font-bold text-slate-800 hover:bg-purple-50 hover:text-purple-900 flex items-center justify-between"
                >
                  <span>{item.label}</span>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                </Link>
              ))}
              <button
                type="button"
                onClick={handleTrackOrderClick}
                className="w-full px-3 py-2 rounded-xl text-xs font-bold text-slate-800 hover:bg-purple-50 hover:text-purple-900 flex items-center justify-between cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  Track Order
                  <span className="rounded-md bg-emerald-100 px-1.5 py-0.5 text-[9px] font-black uppercase text-emerald-800">
                    Live
                  </span>
                </span>
                <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
              </button>
            </div>

            {/* Mobile Actions */}
            <div className="pt-3 border-t border-slate-100 space-y-2">
              {showCustomerAccount ? (
                <>
                  <Link
                    to="/dashboard"
                    onClick={() => setIsMobileMenuOpen(false)}
                    className="w-full py-3 px-4 rounded-xl bg-purple-50 border border-purple-200 text-purple-900 font-bold text-xs flex items-center justify-between"
                  >
                    <span>My Account & Dashboard ({user?.name || 'Patient'})</span>
                    <User className="w-4 h-4 text-purple-700" />
                  </Link>

                  <button
                    onClick={() => {
                      logout();
                      setIsMobileMenuOpen(false);
                    }}
                    className="w-full py-2.5 px-4 rounded-xl bg-rose-50 text-rose-700 font-bold text-xs flex items-center justify-between"
                  >
                    <span>Sign Out</span>
                    <LogOut className="w-4 h-4 text-rose-600" />
                  </button>
                </>
              ) : (
                <Link
                  to="/auth"
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="w-full py-3 px-4 rounded-xl bg-purple-700 text-white font-bold text-xs flex items-center justify-between"
                >
                  <span>Login</span>
                  <ArrowRight className="w-4 h-4 text-white" />
                </Link>
              )}

              <button
                onClick={() => {
                  onOpenUploadModal();
                  setIsMobileMenuOpen(false);
                }}
                className="w-full py-3 px-4 rounded-xl bg-slate-900 text-white font-bold text-xs flex items-center justify-between"
              >
                <span>Upload Prescription / Order</span>
                <Upload className="w-4 h-4 text-purple-200" />
              </button>
            </div>

          </div>
        </div>
      )}

      {/* Admin Exit Modal */}
      {showAdminExitModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-purple-100 space-y-5 text-left">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 rounded-2xl bg-purple-50 border border-purple-200 flex items-center justify-center shrink-0">
                <ShieldAlert className="w-6 h-6 text-purple-700" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-slate-900">Leaving Admin Panel</h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  You are navigating away from the Health Express Control Center. Would you like to sign out before returning to the website?
                </p>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100 flex flex-col sm:flex-row gap-2.5">
              <button
                onClick={async () => {
                  setShowAdminExitModal(false);
                  await logout();
                  const target = pendingTarget || '/';
                  setPendingTarget(null);
                  navigate(target);
                }}
                className="flex-1 px-4 py-2.5 rounded-xl bg-purple-700 hover:bg-purple-800 text-white font-bold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-md shadow-purple-700/20"
              >
                <LogOut className="w-4 h-4" />
                <span>Log Out & Exit</span>
              </button>

              <button
                onClick={() => {
                  setShowAdminExitModal(false);
                  const target = pendingTarget || '/';
                  setPendingTarget(null);
                  navigate(target);
                }}
                className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition-colors cursor-pointer"
              >
                Stay Signed In
              </button>

              <button
                onClick={() => {
                  setShowAdminExitModal(false);
                  setPendingTarget(null);
                }}
                className="px-3 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-500 font-semibold text-xs transition-colors cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 5. WAITLIST MODAL */}
      <WaitlistModal
        isOpen={isWaitlistOpen}
        onClose={() => setIsWaitlistOpen(false)}
        defaultCity={waitlistCity}
      />

      {/* 6. TRACK ORDER AUTH MODAL */}
      <AuthModal
        isOpen={isTrackAuthOpen}
        onClose={() => setIsTrackAuthOpen(false)}
        onSuccess={() => {
          setIsTrackAuthOpen(false);
          navigate('/dashboard?tab=orders');
        }}
      />

    </header>
  );
}

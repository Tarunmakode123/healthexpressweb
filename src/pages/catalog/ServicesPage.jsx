import React, { useState, useEffect, useTransition } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { 
  FlaskConical, Scan, Dna, Home, ShieldCheck, 
  Search, ChevronRight, MessageSquare, Upload, SlidersHorizontal, 
  X, ChevronDown, ChevronUp, ShoppingBag, RefreshCw, Filter, MapPin, Stethoscope, ArrowRight,
  Heart, Droplets, Activity, Sparkles, Brain, Crosshair, Clock, Zap, CheckCircle2, CheckSquare
} from 'lucide-react';
import { fetchServices } from '../../services/catalogService';
import { checkPincodeServiceability } from '../../services/serviceabilityService';
import { supabase, isSupabaseConfigured } from '../../lib/supabase';
import { useCart } from '../../context/CartContext';
import { useAuth } from '../../context/AuthContext';
import { openWhatsApp } from '../../utils/whatsapp';
import {
  formatServicePriceDisplay,
  getServiceAvailabilityState,
  getHighValueAttributeBadges,
  getConciseCardDescription,
  getCategoryPrimaryCta,
  getHealthPackageKeyParameters
} from '../../utils/productCardHelpers';
import WaitlistModal from '../../components/common/WaitlistModal';
import AuthModal from '../../components/common/AuthModal';
import {
  GenomicsDnaHelixIcon,
  DnaSampleCollectionIcon,
  NgsSequencingIcon,
  GeneticCounselorSessionIcon,
  HealthVaultDnaIcon,
  GenomicsServiceIcon
} from '../../components/common/GenomicsIcons';

const CATEGORY_HERO_DATA = {
  'all': {
    badge: 'ALL SERVICES',
    headline: 'Complete Care, All in One Place',
    supportingLine: 'From tests to treatment, care begins here.',
    placeholder: 'Search all diagnostic tests, scans, packages & services...'
  },
  'lab-tests': {
    badge: 'LAB TESTS',
    headline: 'Tests Made Simple',
    supportingLine: 'Accurate tests. Trusted reports.',
    placeholder: 'Search blood tests (e.g. CBC, Lipid Profile, Thyroid, HbA1c)...'
  },
  'imaging': {
    badge: 'RADIOLOGY',
    headline: 'See Health Clearly',
    supportingLine: 'Expert imaging, closer to you.',
    placeholder: 'Search radiology scans (e.g. MRI Brain, CT Chest, Ultrasound, X-Ray)...'
  },
  'health-packages': {
    badge: 'HEALTH PACKAGES',
    headline: 'Health, Covered',
    supportingLine: 'Smart checks for every need.',
    placeholder: 'Search comprehensive full body health packages...'
  },
  'home-nursing': {
    badge: 'HOME NURSING',
    headline: 'Care at Home',
    supportingLine: 'Skilled support. Familiar comfort.',
    placeholder: 'Search home nursing, eldercare & physiotherapy...'
  },
  'genetics': {
    badge: 'GENOMICS',
    headline: 'Know Your DNA',
    supportingLine: 'Insights tailored to you.',
    placeholder: 'Search genetic testing & hereditary health risk panels...'
  }
};

// Healthians-style Organ / Medical Icon Resolver for Cards
function getServiceIconAndStyle(service) {
  const name = (service.name || service.service_name || '').toLowerCase();
  const cat = service.category_id || '';

  if (name.includes('lipid') || name.includes('cholesterol') || name.includes('heart') || name.includes('cardiac')) {
    return { icon: Heart, style: 'bg-red-50 text-red-600 border-red-200' };
  }
  if (name.includes('blood') || name.includes('cbc') || name.includes('hemogram') || name.includes('iron') || name.includes('ferritin')) {
    return { icon: Droplets, style: 'bg-rose-50 text-rose-600 border-rose-200' };
  }
  if (name.includes('thyroid') || name.includes('tsh') || name.includes('t3')) {
    return { icon: Activity, style: 'bg-purple-50 text-purple-600 border-purple-200' };
  }
  if (name.includes('glucose') || name.includes('sugar') || name.includes('diabetes') || name.includes('hba1c')) {
    return { icon: Sparkles, style: 'bg-amber-50 text-amber-600 border-amber-200' };
  }
  if (name.includes('mri') || name.includes('scan') || name.includes('ct ') || name.includes('brain')) {
    return { icon: Brain, style: 'bg-indigo-50 text-indigo-600 border-indigo-200' };
  }
  if (name.includes('x-ray') || name.includes('bone') || name.includes('joint')) {
    return { icon: Crosshair, style: 'bg-slate-100 text-slate-700 border-slate-300' };
  }
  if (cat === 'home-nursing') {
    return { icon: Home, style: 'bg-emerald-50 text-emerald-600 border-emerald-200' };
  }
  if (cat === 'genetics' || service.source === 'Genomics' || service.service_type === 'genomics' || name.startsWith('genetics')) {
    return { isGenomics: true, style: 'bg-pink-50 text-pink-600 border-pink-200' };
  }
  if (cat === 'health-packages') {
    return { icon: ShieldCheck, style: 'bg-amber-50 text-amber-600 border-amber-200' };
  }
  if (cat === 'imaging') {
    return { icon: Scan, style: 'bg-blue-50 text-blue-600 border-blue-200' };
  }
  return { icon: FlaskConical, style: 'bg-purple-50 text-purple-700 border-purple-200' };
}

// Category Icon Mapping
const categoryIconMap = {
  'lab-tests': FlaskConical,
  'imaging': Scan,
  'genetics': GenomicsDnaHelixIcon,
  'home-nursing': Home,
  'health-packages': ShieldCheck
};

const PRICE_RANGES = [
  { id: 'all', label: 'All Prices' },
  { id: 'under-500', label: 'Under ₹500' },
  { id: '500-1000', label: '₹500 – ₹1,000' },
  { id: '1000-5000', label: '₹1,000 – ₹5,000' },
  { id: 'above-5000', label: 'Above ₹5,000' }
];

const FULFILLMENT_OPTIONS = [
  { id: 'all', label: 'All Fulfillment Types' },
  { id: 'home-collection', label: 'Home Collection' },
  { id: 'centre-visit', label: 'Centre Visit' },
  { id: 'online', label: 'Online' },
  { id: 'home-delivery', label: 'Home Delivery' }
];

const LOCATIONS = [
  { id: 'all', label: 'All Locations (Bengaluru Active)', isLive: true },
  { id: 'Bengaluru', label: 'Bengaluru', isLive: true, badge: 'Active Live' },
  { id: 'Delhi NCR', label: 'Delhi NCR', isLive: false, badge: 'Coming Soon' },
  { id: 'Mumbai', label: 'Mumbai', isLive: false, badge: 'Coming Soon' },
  { id: 'Hyderabad', label: 'Hyderabad', isLive: false, badge: 'Coming Soon' },
  { id: 'Chennai', label: 'Chennai', isLive: false, badge: 'Coming Soon' },
  { id: 'Kolkata', label: 'Kolkata', isLive: false, badge: 'Coming Soon' },
  { id: 'Pune', label: 'Pune', isLive: false, badge: 'Coming Soon' }
];

const SPECIALITIES = [
  { id: 'all', label: 'All Specialities' },
  { id: 'Cardiology', label: 'Cardiology' },
  { id: 'Diabetology & Endocrinology', label: 'Diabetology & Endocrinology' },
  { id: 'Oncology & Pathology', label: 'Oncology & Pathology' },
  { id: 'Neurology', label: 'Neurology' },
  { id: 'Orthopedics', label: 'Orthopedics' },
  { id: 'Gastroenterology', label: 'Gastroenterology' },
  { id: 'General Wellness', label: 'General Wellness' }
];

export default function ServicesPage({ onOpenUploadModal }) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { addToCart, openCart } = useCart();
  const { isLoggedIn, user, session } = useAuth();
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [pendingService, setPendingService] = useState(null);
  const [isPending, startTransition] = useTransition();

  const handleBookNow = (e, service, discountPrice) => {
    e.preventDefault();
    e.stopPropagation();

    addToCart({
      ...service,
      price: discountPrice
    });

    if (session?.user || (isLoggedIn && user)) {
      openCart();
    } else {
      setPendingService(service);
      setIsAuthModalOpen(true);
    }
  };

  const handleAuthModalSuccess = () => {
    setIsAuthModalOpen(false);
    openCart();
  };

  // Read URL State parameters
  const initialPrice = searchParams.get('price') || 'all';
  const initialFulfillment = searchParams.get('fulfillment') || 'all';
  const initialLocation = searchParams.get('location') || 'all';
  const initialSpeciality = searchParams.get('speciality') || 'all';
  const initialProvider = searchParams.get('provider') || 'all';
  const initialSort = searchParams.get('sort') || 'relevance';

  // Filter States
  const searchQuery = searchParams.get('search') || '';
  const selectedCategory = searchParams.get('category') || 'all';
  const [selectedPriceRange, setSelectedPriceRange] = useState(initialPrice);
  const [selectedFulfillment, setSelectedFulfillment] = useState(initialFulfillment);
  const [selectedLocation, setSelectedLocation] = useState(initialLocation);
  const [selectedSpeciality, setSelectedSpeciality] = useState(initialSpeciality);
  const [selectedProvider, setSelectedProvider] = useState(initialProvider);
  const [sortBy, setSortBy] = useState(initialSort);

  // PIN code serviceability state (remembered in sessionStorage)
  const [activePincode, setActivePincode] = useState(() => {
    const urlPin = searchParams.get('pincode') || '';
    if (/^\d{6}$/.test(urlPin)) return urlPin;
    try {
      return sessionStorage.getItem('he_user_pincode') || '';
    } catch {
      return '';
    }
  });
  const [pincodeStatus, setPincodeStatus] = useState({ checked: false, isServiceable: true, areaName: '', city: '' });
  const [isEditingPin, setIsEditingPin] = useState(false);
  const [pinDraft, setPinDraft] = useState('');
  const [isNotifyModalOpen, setIsNotifyModalOpen] = useState(false);
  const [notifyPin, setNotifyPin] = useState('');
  const [notifyPhone, setNotifyPhone] = useState('');
  const [notifySubmitting, setNotifySubmitting] = useState(false);
  const [notifySuccess, setNotifySuccess] = useState(false);
  const [notifyError, setNotifyError] = useState('');
  const urlPage = Number.parseInt(searchParams.get('page') || '1', 10);
  const currentPage = Number.isInteger(urlPage) && urlPage > 0 ? urlPage : 1;
  const [isMobileFilterOpen, setIsMobileFilterOpen] = useState(false);

  // Async Catalog Data State
  const [catalogData, setCatalogData] = useState({
    services: [],
    totalMatches: 0,
    totalPages: 1,
    categories: [],
    providers: []
  });
  const [isLoading, setIsLoading] = useState(true);

  // Collapsible Filter Accordion Sections
  const [openSections, setOpenSections] = useState({
    categories: true,
    provider: true,
    fulfillment: true,
    location: true,
    speciality: true,
    price: true
  });

  const toggleSection = (section) => {
    setOpenSections(prev => ({ ...prev, [section]: !prev[section] }));
  };

  // Synchronize URL parameters when filters change
  const updateUrlParams = (updates) => {
    const params = new URLSearchParams(searchParams);
    Object.entries(updates).forEach(([key, value]) => {
      if (value === null || value === 'all' || value === '' || value === false || (key === 'page' && value === 1)) {
        params.delete(key);
      } else {
        params.set(key, String(value));
      }
    });
    setSearchParams(params, { replace: true });
  };

  // Fetch catalog data when filters or pagination changes
  useEffect(() => {
    let isMounted = true;
    setIsLoading(true);

    fetchServices({
      category: selectedCategory,
      provider: selectedProvider,
      search: searchQuery,
      priceRange: selectedPriceRange,
      fulfillment: selectedFulfillment,
      location: selectedLocation,
      speciality: selectedSpeciality,
      sortBy,
      page: currentPage,
      pageSize: 30
    }).then(res => {
      if (isMounted) {
        setCatalogData(res);
        setIsLoading(false);
      }
    }).catch(err => {
      if (isMounted) {
        console.error('Catalog fetch error:', err);
        setIsLoading(false);
      }
    });

    return () => { isMounted = false; };
  }, [selectedCategory, selectedProvider, searchQuery, selectedPriceRange, selectedFulfillment, selectedLocation, selectedSpeciality, sortBy, currentPage]);

  // Sync activePincode from URL or Navbar location changes and check serviceability
  useEffect(() => {
    const urlPin = searchParams.get('pincode') || '';
    if (/^\d{6}$/.test(urlPin) && urlPin !== activePincode) {
      setActivePincode(urlPin);
    }
  }, [searchParams, activePincode]);

  useEffect(() => {
    const handleLocationEvt = (e) => {
      const pin = e?.detail?.pincode || '';
      setActivePincode(pin);
      if (!pin) {
        updateUrlParams({ pincode: '' });
      }
    };
    window.addEventListener('he-location-change', handleLocationEvt);
    return () => window.removeEventListener('he-location-change', handleLocationEvt);
  }, []);

  useEffect(() => {
    let mounted = true;
    if (!/^\d{6}$/.test(activePincode)) {
      setPincodeStatus({ checked: false, isServiceable: true, areaName: '', city: '' });
      return;
    }
    checkPincodeServiceability(activePincode).then((res) => {
      if (mounted) {
        setPincodeStatus({
          checked: true,
          isServiceable: Boolean(res.isServiceable),
          areaName: res.areaName || '',
          city: res.city || ''
        });
      }
    }).catch(() => {
      if (mounted) setPincodeStatus({ checked: true, isServiceable: true, areaName: '', city: '' });
    });
    return () => { mounted = false; };
  }, [activePincode]);

  const handleUpdatePincode = async (e) => {
    if (e) e.preventDefault();
    const cleaned = pinDraft.replace(/\D/g, '').slice(0, 6);
    if (!/^\d{6}$/.test(cleaned)) return;
    setActivePincode(cleaned);
    setIsEditingPin(false);
    const res = await checkPincodeServiceability(cleaned);
    const resolvedCity = res.city || '';
    const label = resolvedCity ? `${resolvedCity}, ${cleaned}` : `PIN: ${cleaned}`;
    try {
      sessionStorage.setItem('he_user_pincode', cleaned);
      sessionStorage.setItem('he_user_city', resolvedCity);
      sessionStorage.setItem('he_user_location', label);
    } catch { /* ignore */ }
    window.dispatchEvent(
      new CustomEvent('he-location-change', {
        detail: { city: resolvedCity, pincode: cleaned, isServiceable: Boolean(res.isServiceable) }
      })
    );
    updateUrlParams({ pincode: cleaned });
  };

  const handleOpenNotifyModal = () => {
    setNotifyPin(activePincode || '');
    setNotifyPhone('');
    setNotifySuccess(false);
    setNotifyError('');
    setIsNotifyModalOpen(true);
  };

  const handleSubmitNotify = async (e) => {
    e.preventDefault();
    const pin = notifyPin.replace(/\D/g, '').slice(0, 6);
    const phone = notifyPhone.replace(/\D/g, '');
    if (!/^\d{6}$/.test(pin)) {
      setNotifyError('Please enter a valid 6-digit PIN code.');
      return;
    }
    if (phone.length < 10) {
      setNotifyError('Please enter a valid 10-digit mobile number.');
      return;
    }
    setNotifyError('');
    setNotifySubmitting(true);
    try {
      if (isSupabaseConfigured && supabase) {
        await supabase.from('enquiries').insert([
          {
            full_name: `PIN Waitlist (${pin})`,
            phone_e164: phone.length === 10 ? `+91${phone}` : `+${phone}`,
            city: `PIN ${pin}`,
            notes: `Notify me when diagnostic services are available at PIN ${pin}`,
            status: 'waitlist_pending'
          }
        ]);
      }
      setNotifySuccess(true);
    } catch {
      setNotifyError('Unable to submit right now. Please try again.');
    } finally {
      setNotifySubmitting(false);
    }
  };

  // Analytics search tracker
  useEffect(() => {
    if (searchQuery.trim().length > 0) {
      const timer = setTimeout(() => {
        import('../../utils/analytics.js').then(({ logAnalyticsEvent }) => {
          logAnalyticsEvent('SEARCH', {
            metadata: { results_count: catalogData.totalMatches },
            deduplicate: true
          });
        }).catch(() => {});
      }, 500);
      return () => clearTimeout(timer);
    }
  }, [searchQuery, catalogData.totalMatches]);

  // Filter Event Handlers
  const handleCategoryChange = (catId) => {
    updateUrlParams({ category: catId, page: 1 });
  };

  const handleSearchChange = (val) => {
    updateUrlParams({ search: val, page: 1 });
  };

  const handlePriceChange = (priceId) => {
    setSelectedPriceRange(priceId);
    updateUrlParams({ price: priceId, page: 1 });
  };

  const handleFulfillmentChange = (fulId) => {
    setSelectedFulfillment(fulId);
    updateUrlParams({ fulfillment: fulId, page: 1 });
  };

  // Waitlist Modal State
  const [isWaitlistOpen, setIsWaitlistOpen] = useState(false);
  const [waitlistCity, setWaitlistCity] = useState('Delhi NCR');

  const handleSpecialityChange = (specId) => {
    setSelectedSpeciality(specId);
    updateUrlParams({ speciality: specId, page: 1 });
  };

  const handleProviderChange = (provId) => {
    setSelectedProvider(provId);
    updateUrlParams({ provider: provId, page: 1 });
  };

  const handleLocationChange = (locId) => {
    setSelectedLocation(locId);
    updateUrlParams({ location: locId, page: 1 });

    if (locId !== 'all' && locId !== 'Bengaluru') {
      const locObj = LOCATIONS.find(l => l.id === locId);
      setWaitlistCity(locObj ? locObj.label : locId);
      setIsWaitlistOpen(true);
    }
  };

  const handleSortChange = (sortVal) => {
    setSortBy(sortVal);
    updateUrlParams({ sort: sortVal });
  };

  const handlePageChange = (newPage) => {
    updateUrlParams({ page: newPage });
    window.scrollTo({ top: 220, behavior: 'smooth' });
  };

  const handleResetFilters = () => {
    setSelectedPriceRange('all');
    setSelectedFulfillment('all');
    setSelectedLocation('all');
    setSelectedSpeciality('all');
    setSelectedProvider('all');
    setSortBy('relevance');
    setSearchParams({}, { replace: true });
  };

  const handleClearSpecificFilter = (filterKey) => {
    if (!filterKey) return;
    if (filterKey === 'all') {
      handleResetFilters();
    } else if (filterKey === 'category') {
      handleCategoryChange('all');
    } else if (filterKey === 'provider') {
      handleProviderChange('all');
    } else if (filterKey === 'location') {
      handleLocationChange('all');
    } else if (filterKey === 'speciality') {
      handleSpecialityChange('all');
    } else if (filterKey === 'fulfillment') {
      handleFulfillmentChange('all');
    } else if (filterKey === 'price') {
      handlePriceChange('all');
    } else if (filterKey === 'search') {
      handleSearchChange('');
    }
  };

  const hasActiveFilters = selectedCategory !== 'all' || selectedProvider !== 'all' || searchQuery || selectedPriceRange !== 'all' || selectedFulfillment !== 'all' || selectedLocation !== 'all' || selectedSpeciality !== 'all';

  const { services, totalMatches, totalPages, categories, providers = [] } = catalogData;
  const currentHero = CATEGORY_HERO_DATA[selectedCategory] || CATEGORY_HERO_DATA['all'];

  return (
    <div className="min-h-screen bg-[#FFFFFF] pb-20 text-slate-900 text-left font-sans">
      
      {/* 1. COMPACT PROMINENT SEARCH + UPLOAD PRESCRIPTION BAR */}
      <div className="bg-purple-50/60 border-b border-purple-200/70 py-3.5">
        <div className="max-w-[1520px] mx-auto px-3 sm:px-5 lg:px-6 flex flex-col lg:flex-row lg:items-center gap-3">
          <div className="shrink-0">
            <h1 className="text-lg sm:text-xl font-semibold text-slate-900 tracking-tight">
              {selectedCategory === 'all'
                ? 'All Services'
                : (categories.find((c) => c.id === selectedCategory || c.slug === selectedCategory)?.name || currentHero.badge)}
            </h1>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-1">
            {/* Wide Prominent Search Bar */}
            <div className="relative flex items-center flex-1 bg-white border-2 border-purple-300 hover:border-purple-500 focus-within:border-purple-700 focus-within:ring-2 focus-within:ring-purple-200 transition-all shadow-xs">
              <Search className="w-4 h-4 text-purple-700 ml-3 shrink-0" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => handleSearchChange(e.target.value)}
                placeholder={currentHero.placeholder}
                className="w-full py-2.5 pl-2.5 pr-8 text-xs sm:text-sm font-medium text-slate-900 placeholder:text-slate-400 bg-transparent outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => handleSearchChange('')}
                  className="pr-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                  aria-label="Clear search"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => handleSearchChange(searchQuery)}
                className="px-4 py-2.5 bg-purple-700 hover:bg-purple-800 text-white text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
              >
                <span>Search</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <span className="hidden sm:inline-block text-[11px] font-semibold uppercase tracking-wider text-slate-400 px-1 shrink-0">
              OR
            </span>

            {/* Highlighted Upload Prescription CTA */}
            <button
              type="button"
              onClick={onOpenUploadModal}
              className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-medium text-xs sm:text-sm shadow-xs transition-colors flex items-center justify-center gap-2 cursor-pointer shrink-0"
            >
              <Upload className="w-4 h-4 text-emerald-100" />
              <span>Upload Prescription</span>
              <span className="text-[10px] font-semibold bg-white/20 px-1.5 py-0.5 uppercase tracking-wide">
                Have a Rx?
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* 2. MAIN MARKETPLACE CONTENT AREA (Full-width Amazon-style density) */}
      <div className="max-w-[1520px] mx-auto px-3 sm:px-5 lg:px-6 pt-4">

        {/* PIN CODE SERVICEABILITY BANNER (When a PIN code is entered & unavailable) */}
        {activePincode && pincodeStatus.checked && !pincodeStatus.isServiceable && (
          <div className="mb-6 space-y-4">
            {/* Selected PIN Code Bar with Change */}
            <div className="bg-white rounded-2xl border border-slate-200 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm shadow-2xs">
              <div className="flex items-center gap-2 font-bold text-slate-800">
                <MapPin className="w-4 h-4 text-purple-700 shrink-0" />
                <span>Your Selected Location PIN code:</span>
                <span className="font-mono font-semibold text-purple-900 bg-purple-50 px-2.5 py-0.5 rounded-lg border border-purple-200">
                  {activePincode}
                </span>
              </div>

              {isEditingPin ? (
                <form onSubmit={handleUpdatePincode} className="flex items-center gap-2">
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={pinDraft}
                    onChange={(e) => setPinDraft(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="Enter 6-digit PIN"
                    className="w-32 px-2.5 py-1 rounded-lg border border-slate-300 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-purple-600"
                    autoFocus
                  />
                  <button
                    type="submit"
                    className="px-3 py-1 rounded-lg bg-purple-700 text-white text-xs font-bold cursor-pointer"
                  >
                    Update
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsEditingPin(false)}
                    className="text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    Cancel
                  </button>
                </form>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setPinDraft(activePincode);
                    setIsEditingPin(true);
                  }}
                  className="text-xs font-medium text-purple-700 hover:text-purple-900 underline cursor-pointer"
                >
                  Change
                </button>
              )}
            </div>

            {/* 2-Part Left-Right Unavailable Diagnostic Layout */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Left Card */}
              <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-2xs space-y-4">
                <div className="space-y-3">
                  <h2 className="text-base sm:text-lg font-medium text-slate-900">
                    Diagnostic services are not currently available at this PIN code.
                  </h2>
                  <button
                    type="button"
                    onClick={handleOpenNotifyModal}
                    className="px-5 py-2.5 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-xs sm:text-sm font-medium shadow-xs cursor-pointer transition-colors"
                  >
                    Notify me when available
                  </button>
                </div>

                <div className="pt-3 border-t border-slate-100 space-y-2 text-xs">
                  <div className="font-medium text-slate-800">Explore other available services:</div>

                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-slate-600">
                    <span className="font-bold text-slate-800">Across India:</span>
                    <Link to="/telemedicine" className="text-purple-700 hover:underline font-semibold">Telemedicine</Link>
                    <span>·</span>
                    <Link to="/surgeries" className="text-purple-700 hover:underline font-semibold">Surgery</Link>
                    <span>·</span>
                    <Link to="/genomics" className="text-purple-700 hover:underline font-semibold">Genomics</Link>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-slate-600">
                    <span className="font-bold text-slate-800">Across City:</span>
                    <Link to="/home-nursing-care" className="text-purple-700 hover:underline font-semibold">Home Care/Nursing</Link>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-slate-600">
                    <span className="font-bold text-slate-800">PIN-code dependent:</span>
                    <button type="button" onClick={() => handleCategoryChange('lab-tests')} className="text-purple-700 hover:underline font-semibold cursor-pointer">Lab Tests</button>
                    <span>·</span>
                    <button type="button" onClick={() => handleCategoryChange('imaging')} className="text-purple-700 hover:underline font-semibold cursor-pointer">Radiology</button>
                    <span>·</span>
                    <button type="button" onClick={() => handleCategoryChange('health-packages')} className="text-purple-700 hover:underline font-semibold cursor-pointer">Health Packages</button>
                  </div>
                </div>
              </div>

              {/* Right Card */}
              <div className="bg-slate-50 rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-2xs flex flex-col justify-between space-y-4">
                <div className="space-y-2">
                  <h2 className="text-base sm:text-lg font-medium text-slate-900">
                    We&apos;re not far away.
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                    Even if your PIN code is outside our regular service area, we may still be able to help. We sometimes make special arrangements for locations just beyond our coverage.
                  </p>
                  <p className="text-xs sm:text-sm font-bold text-slate-800 pt-1">
                    Send us your request. Our team will check what&apos;s possible and get back to you.
                  </p>
                </div>

                <div>
                  <button
                    type="button"
                    onClick={() =>
                      openWhatsApp(
                        `Namaste Health Express! My PIN code is ${activePincode}. Could you please check if a special arrangement is possible for diagnostic sample collection at my location?`
                      )
                    }
                    className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-medium shadow-xs inline-flex items-center gap-2 cursor-pointer transition-colors"
                  >
                    <MessageSquare className="w-4 h-4" />
                    <span>Request Special Arrangement</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
        
        {/* Results Bar & Mobile Filter Trigger */}
        <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-2xs mb-6 flex flex-wrap items-center justify-between gap-3 text-xs">
          
          <div className="flex items-center gap-3">
            {/* Mobile Filter Drawer Button */}
            <button
              onClick={() => setIsMobileFilterOpen(true)}
              className="lg:hidden px-3 py-1.5 rounded-xl bg-purple-50 text-purple-900 border border-purple-200 font-medium flex items-center gap-1.5 cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-purple-700" />
              <span>Filters {hasActiveFilters ? '(Active)' : ''}</span>
            </button>

            <span className="font-bold text-slate-600">
              Showing <strong className="text-slate-900 font-medium">{services.length}</strong> of{' '}
              <strong className="text-purple-900 font-semibold">{totalMatches.toLocaleString()}</strong> services
            </span>
          </div>

          <div className="flex items-center gap-4">
            {/* Sort Control */}
            <div className="flex items-center gap-1.5">
              <span className="text-slate-500 font-bold hidden sm:inline">Sort by:</span>
              <select
                value={sortBy}
                onChange={(e) => handleSortChange(e.target.value)}
                className="bg-slate-50 border border-slate-200 text-slate-900 text-xs font-bold py-1.5 px-2.5 rounded-xl outline-none focus:ring-2 focus:ring-purple-600 cursor-pointer"
              >
                <option value="relevance">Relevance</option>
                <option value="price-low">Price: Low to High</option>
                <option value="price-high">Price: High to Low</option>
                <option value="name-az">Name: A–Z</option>
                <option value="name-za">Name: Z–A</option>
              </select>
            </div>

            {hasActiveFilters && (
              <div className="relative shrink-0">
                <select
                  value=""
                  onChange={(e) => {
                    handleClearSpecificFilter(e.target.value);
                    e.target.value = "";
                  }}
                  className="bg-purple-50 hover:bg-purple-100 text-purple-900 border border-purple-200 text-xs font-bold py-1.5 px-2.5 rounded-xl outline-none cursor-pointer focus:ring-2 focus:ring-purple-600 transition-colors"
                >
                  <option value="" disabled hidden>Clear Filter</option>
                  <option value="all" className="font-medium text-purple-900">All Filters</option>
                  {selectedCategory !== 'all' && <option value="category">Category</option>}
                  {selectedProvider !== 'all' && <option value="provider">Service Provider</option>}
                  {selectedLocation !== 'all' && <option value="location">Location</option>}
                  {selectedSpeciality !== 'all' && <option value="speciality">Speciality</option>}
                  {selectedFulfillment !== 'all' && <option value="fulfillment">Fulfillment</option>}
                  {selectedPriceRange !== 'all' && <option value="price">Price Range</option>}
                  {searchQuery && <option value="search">Search</option>}
                </select>
              </div>
            )}
          </div>
        </div>

        {/* PARALLEL DUAL-COLUMN LAYOUT (Compact Left Rail + 5-Column Amazon Grid) */}
        <div className="flex flex-col lg:flex-row gap-4 items-start">
          
          {/* 3. LEFT FILTER SIDEBAR (DESKTOP) */}
          <aside className="hidden lg:block w-[230px] shrink-0">
            <div className="sticky top-20 space-y-3">
              <div className="bg-white rounded-xl border border-slate-200 shadow-2xs p-3.5 space-y-4 text-xs">
                
                {/* Catalog Filters Header */}
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <span className="font-semibold text-slate-900 uppercase tracking-wider flex items-center gap-1.5 text-xs shrink-0">
                    <Filter className="w-3.5 h-3.5 text-purple-700" /> Catalog Filters
                  </span>
                </div>

                {/* Filter Group 1: Category */}
                <div className="space-y-2 border-b border-slate-100 pb-4">
                  <button
                    onClick={() => toggleSection('categories')}
                    className="w-full flex items-center justify-between font-medium text-slate-900 text-xs cursor-pointer"
                  >
                    <span>Category</span>
                    {openSections.categories ? <ChevronUp className="w-3.5 h-3.5 text-slate-400" /> : <ChevronDown className="w-3.5 h-3.5 text-slate-400" />}
                  </button>

                  {openSections.categories && (
                    <div className="space-y-1.5 pt-1">
                      <label className="flex items-center gap-2 font-medium text-slate-700 cursor-pointer hover:text-purple-900">
                        <input
                          type="radio"
                          name="sidebarCategory"
                          checked={selectedCategory === 'all'}
                          onChange={() => handleCategoryChange('all')}
                          className="text-purple-700 focus:ring-purple-600"
                        />
                        <span>All Categories</span>
                      </label>

                      {categories.map((cat) => {
                        const catKey = cat.slug || cat.id;
                        return (
                          <label key={cat.id || catKey} className="flex items-center justify-between font-medium text-slate-700 cursor-pointer hover:text-purple-900">
                            <div className="flex items-center gap-2">
                              <input
                                type="radio"
                                name="sidebarCategory"
                                checked={selectedCategory === catKey || selectedCategory === cat.id}
                                onChange={() => handleCategoryChange(catKey)}
                                className="text-purple-700 focus:ring-purple-600"
                              />
                              <span>{cat.name}</span>
                            </div>
                            {Number(cat.count) > 0 && (
                              <span className="text-[10px] text-slate-400 font-mono">
                                {Number(cat.count).toLocaleString()}
                              </span>
                            )}
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Filter Group 1.5: Service Provider */}
                {providers.length > 0 && (
                  <div className="space-y-2 border-b border-slate-100 pb-4">
                    <button
                      onClick={() => toggleSection('provider')}
                      className="w-full flex items-center justify-between font-medium text-slate-900 text-xs cursor-pointer"
                    >
                      <span>Service Provider</span>
                      {openSections.provider ? <ChevronUp className="w-3.5 h-3.5 text-slate-400" /> : <ChevronDown className="w-3.5 h-3.5 text-slate-400" />}
                    </button>

                    {openSections.provider && (
                      <div className="space-y-1.5 pt-1">
                        <label className="flex items-center gap-2 font-medium text-slate-700 cursor-pointer hover:text-purple-900">
                          <input
                            type="radio"
                            name="sidebarProvider"
                            checked={selectedProvider === 'all'}
                            onChange={() => handleProviderChange('all')}
                            className="text-purple-700 focus:ring-purple-600"
                          />
                          <span>All Providers</span>
                        </label>

                        {providers.map((prov) => (
                          <label key={prov} className="flex items-center gap-2 font-medium text-slate-700 cursor-pointer hover:text-purple-900">
                            <input
                              type="radio"
                              name="sidebarProvider"
                              checked={selectedProvider === prov}
                              onChange={() => handleProviderChange(prov)}
                              className="text-purple-700 focus:ring-purple-600"
                            />
                            <span className="truncate">{prov}</span>
                          </label>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Filter Group 2: Location (City) */}
                <div className="space-y-2 border-b border-slate-100 pb-4">
                  <button
                    onClick={() => toggleSection('location')}
                    className="w-full flex items-center justify-between font-medium text-slate-900 text-xs cursor-pointer"
                  >
                    <span className="flex items-center gap-1">
                      <MapPin className="w-3 h-3 text-purple-700" /> Location (City)
                    </span>
                    {openSections.location ? <ChevronUp className="w-3.5 h-3.5 text-slate-400" /> : <ChevronDown className="w-3.5 h-3.5 text-slate-400" />}
                  </button>

                  {openSections.location && (
                    <div className="space-y-1.5 pt-1">
                      {LOCATIONS.map((loc) => (
                        <label key={loc.id} className="flex items-center justify-between font-medium text-slate-700 cursor-pointer hover:text-purple-900">
                          <div className="flex items-center gap-2">
                            <input
                              type="radio"
                              name="sidebarLocation"
                              checked={selectedLocation === loc.id}
                              onChange={() => handleLocationChange(loc.id)}
                              className="text-purple-700 focus:ring-purple-600"
                            />
                            <span>{loc.label}</span>
                          </div>
                          {!loc.isLive && (
                            <span className="text-[9px] font-bold text-amber-800 bg-amber-100 px-1.5 py-0.5 rounded border border-amber-200">
                              Coming Soon 🔔
                            </span>
                          )}
                        </label>
                      ))}
                    </div>
                  )}
                </div>

                {/* Filter Group 3: Speciality */}
                <div className="space-y-2 border-b border-slate-100 pb-4">
                  <button
                    onClick={() => toggleSection('speciality')}
                    className="w-full flex items-center justify-between font-medium text-slate-900 text-xs cursor-pointer"
                  >
                    <span className="flex items-center gap-1">
                      <Stethoscope className="w-3 h-3 text-purple-700" /> Speciality
                    </span>
                    {openSections.speciality ? <ChevronUp className="w-3.5 h-3.5 text-slate-400" /> : <ChevronDown className="w-3.5 h-3.5 text-slate-400" />}
                  </button>

                  {openSections.speciality && (
                    <div className="space-y-1.5 pt-1">
                      {SPECIALITIES.map((spec) => (
                        <label key={spec.id} className="flex items-center gap-2 font-medium text-slate-700 cursor-pointer hover:text-purple-900">
                          <input
                            type="radio"
                            name="sidebarSpeciality"
                            checked={selectedSpeciality === spec.id}
                            onChange={() => handleSpecialityChange(spec.id)}
                            className="text-purple-700 focus:ring-purple-600"
                          />
                          <span className="truncate max-w-[170px]">{spec.label}</span>
                        </label>
                      ))}
                    </div>
                  )}
                </div>

                {/* Filter Group 4: Service Fulfillment */}
                <div className="space-y-2 border-b border-slate-100 pb-4">
                  <button
                    onClick={() => toggleSection('fulfillment')}
                    className="w-full flex items-center justify-between font-medium text-slate-900 text-xs cursor-pointer"
                  >
                    <span>Service Fulfillment</span>
                    {openSections.fulfillment ? <ChevronUp className="w-3.5 h-3.5 text-slate-400" /> : <ChevronDown className="w-3.5 h-3.5 text-slate-400" />}
                  </button>

                  {openSections.fulfillment && (
                    <div className="space-y-1.5 pt-1">
                      {FULFILLMENT_OPTIONS.map((ful) => (
                        <label key={ful.id} className="flex items-center gap-2 font-medium text-slate-700 cursor-pointer hover:text-purple-900">
                          <input
                            type="radio"
                            name="sidebarFulfillment"
                            checked={selectedFulfillment === ful.id}
                            onChange={() => handleFulfillmentChange(ful.id)}
                            className="text-purple-700 focus:ring-purple-600"
                          />
                          <span>{ful.label}</span>
                        </label>
                      ))}
                    </div>
                  )}
                </div>

                {/* Filter Group 5: Price Range */}
                <div className="space-y-2">
                  <button
                    onClick={() => toggleSection('price')}
                    className="w-full flex items-center justify-between font-medium text-slate-900 text-xs cursor-pointer"
                  >
                    <span>Price Range</span>
                    {openSections.price ? <ChevronUp className="w-3.5 h-3.5 text-slate-400" /> : <ChevronDown className="w-3.5 h-3.5 text-slate-400" />}
                  </button>

                  {openSections.price && (
                    <div className="space-y-1.5 pt-1">
                      {PRICE_RANGES.map((range) => (
                        <label key={range.id} className="flex items-center gap-2 font-medium text-slate-700 cursor-pointer hover:text-purple-900">
                          <input
                            type="radio"
                            name="priceRange"
                            checked={selectedPriceRange === range.id}
                            onChange={() => handlePriceChange(range.id)}
                            className="text-purple-700 focus:ring-purple-600"
                          />
                          <span>{range.label}</span>
                        </label>
                      ))}
                    </div>
                  )}
                </div>

              </div>
            </div>
          </aside>

          {/* 4. RIGHT SERVICE RESULTS CATALOG (5 CARDS PER ROW ON DESKTOP) */}
          <main className="flex-1 min-w-0 w-full space-y-4">
            
            {isLoading ? (
              /* SKELETON LOADING GRID */
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-2.5">
                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(i => (
                  <div key={i} className="bg-white rounded-xl p-3 border border-slate-200 animate-pulse space-y-2.5 h-48">
                    <div className="h-3.5 bg-slate-200 rounded w-1/3" />
                    <div className="h-4 bg-slate-200 rounded w-3/4" />
                    <div className="h-7 bg-slate-100 rounded w-full" />
                    <div className="h-5 bg-slate-200 rounded w-1/2 mt-auto" />
                  </div>
                ))}
              </div>
            ) : services.length > 0 ? (
              /* SLEEK MARKETPLACE CARDS (3 PER ROW FOR HEALTH PACKAGES 2-COL CHECKLIST, 5 PER ROW OTHERWISE) */
              <div className={
                selectedCategory === 'health-packages'
                  ? 'grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 items-stretch'
                  : 'grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-2.5 items-stretch'
              }>
                {services.map((service) => {
                  const IconComp = categoryIconMap[service.category_id] || FlaskConical;
                  const isHomeNursing = service.service_type === 'home_nursing' || service.category_id === 'home-nursing' || service.subcategory === 'Home Nursing' || service.category_name === 'Home Nursing';
                  const isHealthPackage = service.category_id === 'health-packages' || String(service.category_name || '').toLowerCase().includes('package');
                  const showCategoryPill = selectedCategory === 'all';
                  const displayServiceName = String(service.name || '').replace(/^HEX\s+/i, '');
                  const packageTotalParams = service.parameters_count || service.tests_included || (Array.isArray(service.parameters) ? service.parameters.length : 0);
                  const packageKeyParams = isHealthPackage ? getHealthPackageKeyParameters(service, 8) : [];

                  const displayCategoryName = (service.category_name || 'Healthcare')
                    .replace('Imaging & Radiology', 'Radiology')
                    .replace('Pathology & Diagnostics', 'Pathology');

                  const priceInfo = formatServicePriceDisplay({
                    ...service,
                    price: service.mrp || service.price,
                    discount_price: service.selling_price || service.discount_price || service.mrp
                  });
                  const availability = getServiceAvailabilityState(
                    { ...service, is_home_nursing: isHomeNursing },
                    selectedLocation
                  );
                  const attributeBadges = isHomeNursing ? [] : getHighValueAttributeBadges(service);
                  const conciseDescription = getConciseCardDescription(service);
                  const ctaLabel = getCategoryPrimaryCta(displayCategoryName, availability.status);

                  return (
                    <div
                      key={service.id || service.slug}
                      onClick={() => navigate(`/services/${service.slug}`)}
                      className="bg-white rounded-xl border border-slate-200/90 hover:border-purple-500 hover:bg-purple-50/25 hover:shadow-md hover:shadow-purple-900/10 hover:-translate-y-0.5 p-3 sm:p-3.5 transition-all duration-150 flex flex-col justify-between text-left group h-full cursor-pointer"
                    >
                      <div className="space-y-1.5 flex-1">
                        {/* 1. Category label + icon (ONLY under All Services) */}
                        {showCategoryPill && (
                          <div className="flex items-center justify-between">
                            <span className="text-[9.5px] font-medium uppercase tracking-wider text-purple-800 bg-purple-50 px-2 py-0.5 rounded-full border border-purple-100 inline-flex items-center gap-1 w-fit">
                              <IconComp className="w-2.5 h-2.5 text-purple-700 shrink-0" />
                              <span>{displayCategoryName}</span>
                            </span>
                          </div>
                        )}

                        {/* 2. Service / Test Name (Bold, fixed 2-line slot) */}
                        <Link
                          to={`/services/${service.slug}`}
                          onClick={(e) => e.stopPropagation()}
                          className="text-[13.5px] font-bold text-slate-900 group-hover:text-purple-800 transition-colors line-clamp-2 leading-snug min-h-[2.375rem] block"
                          title={displayServiceName}
                        >
                          {displayServiceName}
                        </Link>

                        {/* Parameter count subtitle for Health Packages */}
                        {isHealthPackage && packageTotalParams > 0 && (
                          <div className="text-[10.5px] font-bold uppercase tracking-wider text-teal-600">
                            {packageTotalParams} Parameters
                          </div>
                        )}

                        {/* 3. Concise description (fixed 2-line slot) + aligned "see more" */}
                        <div className="space-y-0.5">
                          <p className="text-[11.5px] font-normal text-slate-500 leading-snug line-clamp-2 min-h-[2rem]">
                            {conciseDescription}
                          </p>
                          {!isHealthPackage && (
                            <span className="inline-block text-[11px] font-semibold text-purple-800 group-hover:underline">
                              see more
                            </span>
                          )}
                        </div>

                        {/* 8 Key Parameters 2-Column Checklist (4 + 4) for Health Packages */}
                        {isHealthPackage && packageKeyParams.length > 0 ? (
                          <div className="pt-2 border-t border-slate-100 space-y-2.5">
                            <div className="grid grid-cols-2 gap-x-3 gap-y-1.5">
                              {packageKeyParams.map((paramName, pIdx) => (
                                <div key={pIdx} className="flex items-start gap-1.5 text-[11px] text-slate-700 leading-snug">
                                  <CheckSquare className="w-3.5 h-3.5 text-teal-600 shrink-0 mt-0.5" />
                                  <span className="line-clamp-2">{paramName}</span>
                                </div>
                              ))}
                            </div>
                            {packageTotalParams > packageKeyParams.length && (
                              <div className="pt-1 flex justify-center">
                                <Link
                                  to={`/services/${service.slug}`}
                                  onClick={(e) => e.stopPropagation()}
                                  className="px-3.5 py-1.5 rounded-lg border border-teal-200 bg-teal-50/60 hover:bg-teal-100/70 text-[11px] font-semibold text-teal-800 transition-colors"
                                >
                                  View All {packageTotalParams} Parameters
                                </Link>
                              </div>
                            )}
                          </div>
                        ) : isHealthPackage && packageTotalParams > 0 ? (
                          <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-teal-50 border border-teal-100 text-[10.5px] font-medium text-teal-900">
                            <ShieldCheck className="w-3 h-3 text-teal-600 shrink-0" />
                            <span>Includes {packageTotalParams} Parameters</span>
                          </div>
                        ) : null}

                        {/* 4. Conditional high-value attribute badges & multi-lab badge */}
                        {(attributeBadges.length > 0 || Number(service.provider_count) > 1) && (
                          <div className="flex flex-wrap items-center gap-1 pt-0.5">
                            {Number(service.provider_count) > 1 && (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full border bg-purple-50 text-purple-800 border-purple-200 inline-flex items-center gap-1">
                                <span>Compare {service.provider_count} Labs</span>
                              </span>
                            )}
                            {attributeBadges.map((badge) => (
                              <span
                                key={badge.key}
                                className={`text-[10px] font-medium px-2 py-0.5 rounded-full border inline-flex items-center gap-1 ${
                                  badge.tone === 'amber'
                                    ? 'bg-amber-50 text-amber-900 border-amber-200'
                                    : 'bg-sky-50 text-sky-900 border-sky-200'
                                }`}
                              >
                                {badge.tone === 'amber' ? (
                                  <Clock className="w-2.5 h-2.5 text-amber-600 shrink-0" />
                                ) : (
                                  <MapPin className="w-2.5 h-2.5 text-sky-600 shrink-0" />
                                )}
                                <span>{badge.label}</span>
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* 5. Price & 6. Primary CTA */}
                      <div className="pt-2.5 border-t border-slate-100 space-y-2 mt-auto">
                        {!isHomeNursing && (
                          <div className="flex items-baseline justify-between gap-1 min-h-[22px]">
                            {priceInfo.hasPrice ? (
                              <>
                                <div className="flex items-baseline gap-1 min-w-0 whitespace-nowrap">
                                  <span className="text-[14px] font-semibold text-slate-900">
                                    {priceInfo.displayPriceText}
                                  </span>
                                  {priceInfo.mrpPrice && (
                                    <span className="text-[10.5px] font-normal text-slate-400 line-through">
                                      ₹{priceInfo.mrpPrice.toLocaleString('en-IN')}
                                    </span>
                                  )}
                                </div>
                                {priceInfo.discountPercent && (
                                  <span className="text-[10px] font-medium text-rose-700 whitespace-nowrap shrink-0">
                                    ({priceInfo.discountPercent.toLowerCase()})
                                  </span>
                                )}
                              </>
                            ) : (
                              <span className="text-[11.5px] font-medium text-slate-600">Price on request</span>
                            )}
                          </div>
                        )}

                        <button
                          type="button"
                          disabled={availability.status === 'unavailable'}
                          onClick={(e) => {
                            e.stopPropagation();
                            if (availability.status === 'unavailable') return;
                            if (isHomeNursing || !priceInfo.hasPrice) {
                              openWhatsApp(`Namaste Health Express! I am interested in ${service.name}. Please share availability and pricing.`);
                              return;
                            }
                            handleBookNow(e, service, priceInfo.effectivePrice);
                          }}
                          className={`w-full py-1.5 px-2.5 rounded-lg font-medium text-xs flex items-center justify-center gap-1 transition-all text-center cursor-pointer border disabled:opacity-50 disabled:cursor-not-allowed ${
                            isHomeNursing
                              ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-200'
                              : 'bg-purple-700 hover:bg-purple-800 text-white border-purple-700'
                          }`}
                        >
                          {isHomeNursing && <MessageSquare className="w-3.5 h-3.5" />}
                          <span>{ctaLabel}</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              /* EMPTY FILTER STATE */
              <div className="bg-white rounded-2xl p-8 border border-slate-200 text-center space-y-4 my-4">
                <div className="w-12 h-12 rounded-full bg-purple-100 text-purple-700 flex items-center justify-center mx-auto">
                  <Search className="w-6 h-6" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-base font-medium text-slate-900">No matching services found</h3>
                  <p className="text-xs text-slate-500 font-medium">
                    Try clearing filters or searching for another test, scan, or service.
                  </p>
                </div>
                <button
                  onClick={handleResetFilters}
                  className="px-4 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 text-white font-bold text-xs shadow-2xs inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Clear All Filters</span>
                </button>
              </div>
            )}

            {/* 5. PAGINATION CONTROL */}
            {totalPages > 1 && (
              <div className="bg-white p-4 rounded-2xl border border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs font-bold text-slate-600">
                <span>
                  Page <strong className="text-slate-900">{currentPage}</strong> of <strong className="text-slate-900">{totalPages}</strong> ({totalMatches.toLocaleString()} total items)
                </span>

                <div className="flex items-center gap-1.5">
                  <button
                    disabled={currentPage <= 1}
                    onClick={() => handlePageChange(currentPage - 1)}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-purple-50 text-slate-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                  >
                    Previous
                  </button>

                  {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                    let pageNum = i + 1;
                    if (totalPages > 5 && currentPage > 3) {
                      pageNum = currentPage - 3 + i;
                      if (pageNum > totalPages) pageNum = totalPages - (4 - i);
                    }
                    return (
                      <button
                        key={pageNum}
                        onClick={() => handlePageChange(pageNum)}
                        className={`w-8 h-8 rounded-lg font-medium transition-all cursor-pointer ${
                          currentPage === pageNum
                            ? 'bg-purple-800 text-white shadow-2xs'
                            : 'border border-slate-200 hover:bg-purple-50 text-slate-700'
                        }`}
                      >
                        {pageNum}
                      </button>
                    );
                  })}

                  <button
                    disabled={currentPage >= totalPages}
                    onClick={() => handlePageChange(currentPage + 1)}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-purple-50 text-slate-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}

          </main>

        </div>

      </div>

      {/* 6. MOBILE FILTER SLIDE-OVER DRAWER */}
      {isMobileFilterOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex justify-end animate-in fade-in">
          <div className="bg-white w-full max-w-xs h-full p-5 overflow-y-auto space-y-5 text-xs text-left shadow-2xl">
            
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <span className="font-semibold text-slate-900 text-sm flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-purple-700" /> Filter Services
              </span>
              <button
                onClick={() => setIsMobileFilterOpen(false)}
                className="p-1 rounded-full bg-slate-100 text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Mobile Categories */}
            <div className="space-y-2">
              <span className="font-medium text-slate-900">Category</span>
              <div className="space-y-1.5 pt-1">
                <label className="flex items-center gap-2 font-medium text-slate-700">
                  <input
                    type="radio"
                    name="mobileCategory"
                    checked={selectedCategory === 'all'}
                    onChange={() => handleCategoryChange('all')}
                  />
                  <span>All Categories</span>
                </label>
                {categories.map((cat) => {
                  const catKey = cat.slug || cat.id;
                  return (
                    <label key={cat.id || catKey} className="flex items-center justify-between font-medium text-slate-700">
                      <div className="flex items-center gap-2">
                        <input
                          type="radio"
                          name="mobileCategory"
                          checked={selectedCategory === catKey || selectedCategory === cat.id}
                          onChange={() => handleCategoryChange(catKey)}
                        />
                        <span>{cat.name}</span>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Mobile Location */}
            <div className="space-y-2 border-t border-slate-100 pt-3">
              <span className="font-medium text-slate-900">Location (City)</span>
              <div className="space-y-1.5 pt-1">
                {LOCATIONS.map((loc) => (
                  <label key={loc.id} className="flex items-center gap-2 font-medium text-slate-700">
                    <input
                      type="radio"
                      name="mobileLocation"
                      checked={selectedLocation === loc.id}
                      onChange={() => handleLocationChange(loc.id)}
                    />
                    <span>{loc.label}</span>
                  </label>
                ))}
              </div>
            </div>

            {/* Mobile Speciality */}
            <div className="space-y-2 border-t border-slate-100 pt-3">
              <span className="font-medium text-slate-900">Speciality</span>
              <div className="space-y-1.5 pt-1">
                {SPECIALITIES.map((spec) => (
                  <label key={spec.id} className="flex items-center gap-2 font-medium text-slate-700">
                    <input
                      type="radio"
                      name="mobileSpeciality"
                      checked={selectedSpeciality === spec.id}
                      onChange={() => handleSpecialityChange(spec.id)}
                    />
                    <span>{spec.label}</span>
                  </label>
                ))}
              </div>
            </div>

            {/* Mobile Fulfillment */}
            <div className="space-y-2 border-t border-slate-100 pt-3">
              <span className="font-medium text-slate-900">Service Fulfillment</span>
              <div className="space-y-1.5 pt-1">
                {FULFILLMENT_OPTIONS.map((ful) => (
                  <label key={ful.id} className="flex items-center gap-2 font-medium text-slate-700">
                    <input
                      type="radio"
                      name="mobileFulfillment"
                      checked={selectedFulfillment === ful.id}
                      onChange={() => handleFulfillmentChange(ful.id)}
                    />
                    <span>{ful.label}</span>
                  </label>
                ))}
              </div>
            </div>

            {/* Mobile Price */}
            <div className="space-y-2 border-t border-slate-100 pt-3">
              <span className="font-medium text-slate-900">Price Range</span>
              <div className="space-y-1.5 pt-1">
                {PRICE_RANGES.map((range) => (
                  <label key={range.id} className="flex items-center gap-2 font-medium text-slate-700">
                    <input
                      type="radio"
                      name="mobilePrice"
                      checked={selectedPriceRange === range.id}
                      onChange={() => handlePriceChange(range.id)}
                    />
                    <span>{range.label}</span>
                  </label>
                ))}
              </div>
            </div>

            {/* Mobile Service Provider */}
            {providers.length > 0 && (
              <div className="space-y-2 border-t border-slate-100 pt-3">
                <span className="font-medium text-slate-900">Service Provider</span>
                <div className="space-y-1.5 pt-1">
                  <label className="flex items-center gap-2 font-medium text-slate-700">
                    <input
                      type="radio"
                      name="mobileProvider"
                      checked={selectedProvider === 'all'}
                      onChange={() => handleProviderChange('all')}
                    />
                    <span>All Providers</span>
                  </label>
                  {providers.map((prov) => (
                    <label key={prov} className="flex items-center gap-2 font-medium text-slate-700">
                      <input
                        type="radio"
                        name="mobileProvider"
                        checked={selectedProvider === prov}
                        onChange={() => handleProviderChange(prov)}
                      />
                      <span>{prov}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            <div className="pt-4 border-t border-slate-100 space-y-2">
              <button
                onClick={() => setIsMobileFilterOpen(false)}
                className="w-full py-3 bg-purple-700 text-white font-medium rounded-xl text-center cursor-pointer"
              >
                Apply Filters ({totalMatches.toLocaleString()})
              </button>
              <button
                onClick={() => {
                  handleResetFilters();
                  setIsMobileFilterOpen(false);
                }}
                className="w-full py-2 text-slate-500 font-bold text-center cursor-pointer"
              >
                Reset
              </button>
            </div>

          </div>
        </div>
      )}

      {/* NOTIFY ME WHEN AVAILABLE MODAL (PIN CODE WAITLIST) */}
      {isNotifyModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full p-6 space-y-4 relative text-left">
            <button
              type="button"
              onClick={() => setIsNotifyModalOpen(false)}
              aria-label="Close"
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="space-y-1 pr-6">
              <h3 className="text-lg font-semibold text-slate-900">
                Want Health Express in your area?
              </h3>
              <p className="text-xs text-slate-600">
                Register your interest and we&apos;ll let you know when these services become available at your PIN code.
              </p>
            </div>

            {notifySuccess ? (
              <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 space-y-2">
                <div className="flex items-center gap-2 font-medium text-sm">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>Request Submitted!</span>
                </div>
                <p className="text-xs">
                  We&apos;ve registered PIN code <strong>{notifyPin}</strong>. Our team will notify you on <strong>{notifyPhone}</strong> as soon as diagnostic services open in your area.
                </p>
              </div>
            ) : (
              <form onSubmit={handleSubmitNotify} className="space-y-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Your PIN code</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={notifyPin}
                    onChange={(e) => setNotifyPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="Enter PIN code"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-purple-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Contact number</label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    value={notifyPhone}
                    onChange={(e) => setNotifyPhone(e.target.value.replace(/\D/g, '').slice(0, 12))}
                    placeholder="Enter mobile number"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-purple-600"
                  />
                </div>

                {notifyError && (
                  <p className="text-xs font-semibold text-rose-600">{notifyError}</p>
                )}

                <button
                  type="submit"
                  disabled={notifySubmitting}
                  className="w-full py-3 rounded-xl bg-purple-700 hover:bg-purple-800 text-white font-medium text-sm shadow-sm cursor-pointer disabled:opacity-60"
                >
                  {notifySubmitting ? 'Submitting...' : 'Submit Request'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* WAITLIST MODAL */}
      <WaitlistModal
        isOpen={isWaitlistOpen}
        onClose={() => setIsWaitlistOpen(false)}
        defaultCity={waitlistCity}
      />

      {/* PHONE NUMBER LOGIN-OTP MODAL DIRECTLY FROM BOOK NOW */}
      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
        onSuccess={handleAuthModalSuccess}
        title={pendingService ? `Book ${pendingService.name || 'Service'}` : "Login to Book"}
        subtitle="Enter your mobile number to receive an instant verification OTP."
      />

    </div>
  );
}

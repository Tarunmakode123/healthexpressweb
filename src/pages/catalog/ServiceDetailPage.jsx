import React, { useState, useEffect, useMemo } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  FlaskConical, Scan, Dna, Home, Stethoscope, ShieldCheck,
  Clock, AlertCircle, MessageSquare, ArrowRight, ChevronRight, ChevronDown,
  HelpCircle, Upload, TestTube2, CheckCircle2, FileText, MapPin, Building2,
  SlidersHorizontal, Navigation
} from 'lucide-react';
import { ALL_SERVICES, CATEGORIES } from '../../data/services';
import { openWhatsApp } from '../../utils/whatsapp';
import { useCart } from '../../context/CartContext';
import { fetchServiceBySlug } from '../../services/catalogService';
import { checkPincodeServiceability, resolveCityFromPincode } from '../../services/serviceabilityService';
import {
  resolveNearestBranch,
  filterAndSortProviderRows,
  PINCODE_COORDS_MAP,
} from '../../utils/multiProviderHelpers';

function getCategoryIcon(categoryId) {
  switch (categoryId) {
    case 'lab-tests': return FlaskConical;
    case 'imaging': return Scan;
    case 'genetics': return Dna;
    case 'home-care': return Home;
    case 'surgery': return Stethoscope;
    case 'health-packages': return ShieldCheck;
    default: return TestTube2;
  }
}

function groupPackageParameters(params = []) {
  if (!Array.isArray(params) || params.length === 0) return [];
  const standalone = [];
  const groupMap = new Map();

  for (const raw of params) {
    const item = String(raw || '').trim();
    if (!item) continue;
    const sepIdx = item.indexOf(' — ');
    if (sepIdx > 0) {
      const groupName = item.slice(0, sepIdx).trim();
      const paramLabel = item.slice(sepIdx + 3).trim();
      if (!groupMap.has(groupName)) {
        groupMap.set(groupName, []);
      }
      groupMap.get(groupName).push(paramLabel);
    } else {
      standalone.push(item);
    }
  }

  const groups = [];
  if (standalone.length > 0) {
    groups.push({ title: 'Individual Tests & Consultations', items: standalone });
  }
  for (const [title, items] of groupMap.entries()) {
    groups.push({ title, items });
  }
  return groups;
}

function parseTurnaroundHours(tat = '') {
  const str = String(tat || '').toLowerCase();
  const numMatch = str.match(/(\d+)/);
  if (!numMatch) return 999;
  const val = Number.parseInt(numMatch[1], 10);
  if (str.includes('day')) return val * 24;
  if (str.includes('week')) return val * 168;
  return val;
}

export default function ServiceDetailPage({ onOpenUploadModal }) {
  const { slug } = useParams();
  const { addToCart } = useCart();
  const [openFaqIndex, setOpenFaqIndex] = useState(null);
  const [openParamGroups, setOpenParamGroups] = useState({});

  const initialService = ALL_SERVICES.find((s) => s.slug === slug) || ALL_SERVICES[0];
  const [service, setService] = useState(initialService);
  const [selectedOfferingId, setSelectedOfferingId] = useState(null);

  // Filter & Sort state for "Choose a lab"
  const [fulfillmentFilter, setFulfillmentFilter] = useState('all'); // 'all' | 'home' | 'centre'
  const [sortBy, setSortBy] = useState('price-low'); // 'price-low' | 'price-high' | 'distance' | 'fastest'
  const [tatFilter, setTatFilter] = useState('all'); // 'all' | '24h'
  const [minPriceFilter, setMinPriceFilter] = useState('');
  const [maxPriceFilter, setMaxPriceFilter] = useState('');
  const [showAllProviders, setShowAllProviders] = useState(false);

  // Exact User Address + Coordinates for Nearest-Lab Distance
  const [userPincode, setUserPincode] = useState(() => {
    try { return sessionStorage.getItem('he_user_pincode') || ''; } catch { return ''; }
  });
  const [userAddress, setUserAddress] = useState(() => {
    try { return sessionStorage.getItem('he_user_address') || ''; } catch { return ''; }
  });
  const [userCoords, setUserCoords] = useState(() => {
    try {
      const lat = Number(sessionStorage.getItem('he_user_lat'));
      const lng = Number(sessionStorage.getItem('he_user_lng'));
      return Number.isFinite(lat) && Number.isFinite(lng) && (lat !== 0 || lng !== 0) ? { lat, lng } : null;
    } catch { return null; }
  });
  const [detectingGps, setDetectingGps] = useState(false);
  const [gpsError, setGpsError] = useState('');

  // Active Location Display & Inline Pincode Change
  const [locationLabel, setLocationLabel] = useState(() => {
    try {
      const pin = sessionStorage.getItem('he_user_pincode') || '';
      const storedCity = sessionStorage.getItem('he_user_city') || '';
      const city = pin ? (storedCity || resolveCityFromPincode(pin)) : (storedCity || 'Bengaluru');
      if (pin) return city ? `${city}, ${pin}` : `PIN: ${pin}`;
      return city || 'Bengaluru';
    } catch {
      return 'Bengaluru';
    }
  });
  const [pinServiceable, setPinServiceable] = useState(true);
  const [editingLocation, setEditingLocation] = useState(false);
  const [pinDraft, setPinDraft] = useState('');
  const [showFullImportantInfo, setShowFullImportantInfo] = useState(false);

  useEffect(() => {
    try {
      const pin = sessionStorage.getItem('he_user_pincode') || '';
      if (/^\d{6}$/.test(pin)) {
        checkPincodeServiceability(pin).then((res) => {
          setPinServiceable(Boolean(res.isServiceable));
          const city = res.city || resolveCityFromPincode(pin);
          setLocationLabel(city ? `${city}, ${pin}` : `PIN: ${pin}`);
        }).catch(() => {});
      }
    } catch {
      // ignore
    }

    const onLocChange = (e) => {
      const pin = e?.detail?.pincode || '';
      const city = e?.detail?.city || (pin ? resolveCityFromPincode(pin) : 'Bengaluru');
      if (typeof e?.detail?.isServiceable === 'boolean') {
        setPinServiceable(e.detail.isServiceable);
      } else if (!pin) {
        setPinServiceable(true);
      }
      setLocationLabel(pin ? (city ? `${city}, ${pin}` : `PIN: ${pin}`) : (city || 'Bengaluru'));
    };
    window.addEventListener('he-location-change', onLocChange);
    return () => window.removeEventListener('he-location-change', onLocChange);
  }, []);

  useEffect(() => {
    let isMounted = true;
    setShowAllProviders(false);
    setShowFullImportantInfo(false);
    if (slug) {
      fetchServiceBySlug(slug).then((res) => {
        if (isMounted && res) {
          setService(res);
          const firstOffering =
            Array.isArray(res.provider_offerings) && res.provider_offerings.length > 0
              ? res.provider_offerings[0]
              : null;
          setSelectedOfferingId(firstOffering?.id || null);
        }
      }).catch(() => {});
    }
    return () => { isMounted = false; };
  }, [slug]);

  useEffect(() => {
    if (slug) {
      import('../../utils/analytics.js').then(({ logAnalyticsEvent }) => {
        logAnalyticsEvent('SERVICE_VIEW', { metadata: { service_id: slug }, deduplicate: true });
      }).catch(() => {});
    }
  }, [slug]);

  const category = CATEGORIES.find((c) => c.id === service.category_id) || CATEGORIES[0];
  const IconComponent = getCategoryIcon(service.category_id);

  const isHomeNursing =
    service?.service_type === 'home_nursing' ||
    service?.category_id === 'home-nursing' ||
    service?.category_name === 'Home Nursing' ||
    service?.subcategory === 'Home Nursing';

  const providerOfferings = useMemo(() => {
    const raw = Array.isArray(service?.provider_offerings) ? service.provider_offerings : [];
    const loc = {
      lat: userCoords?.lat,
      lng: userCoords?.lng,
      pincode: userPincode,
    };
    return raw.map((o) => {
      const nearest = resolveNearestBranch(o.branches || [], loc);
      return {
        ...o,
        nearestBranch: nearest.branch,
        distanceKm: nearest.distanceKm,
        isApproximateDistance: nearest.isApproximate,
      };
    });
  }, [service?.provider_offerings, userCoords, userPincode]);

  const filteredOfferings = useMemo(() => {
    let list = [...providerOfferings];
    if (fulfillmentFilter === 'home') {
      list = list.filter((o) => o.home_collection_available || !o.centre_visit_required);
    } else if (fulfillmentFilter === 'centre') {
      list = list.filter((o) => o.centre_visit_required);
    }

    if (tatFilter === '24h') {
      list = list.filter((o) => parseTurnaroundHours(o.turnaround_time) <= 24);
    }

    const sortKeyMap = {
      'price-low': 'price_asc',
      'price-high': 'price_desc',
      distance: 'distance_asc',
      fastest: 'tat_asc',
      recommended: 'price_asc',
    };

    return filterAndSortProviderRows(list, {
      minPrice: minPriceFilter,
      maxPrice: maxPriceFilter,
      sortBy: sortKeyMap[sortBy] || 'price_asc',
    });
  }, [providerOfferings, fulfillmentFilter, tatFilter, minPriceFilter, maxPriceFilter, sortBy]);

  const handleDetectGpsLocation = () => {
    if (!navigator.geolocation) {
      setGpsError('Geolocation is not supported in this browser.');
      return;
    }
    setDetectingGps(true);
    setGpsError('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = {
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        };
        setUserCoords(coords);
        setDetectingGps(false);
        try {
          sessionStorage.setItem('he_user_lat', String(coords.lat));
          sessionStorage.setItem('he_user_lng', String(coords.lng));
        } catch { /* ignore */ }
      },
      () => {
        setDetectingGps(false);
        setGpsError('Location permission denied. Enter your PIN code or area below.');
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handleSaveManualArea = (pinVal, addrVal) => {
    const cleanPin = String(pinVal || '').replace(/\D/g, '').slice(0, 6);
    setUserPincode(cleanPin);
    setUserAddress(addrVal);
    try {
      sessionStorage.setItem('he_user_pincode', cleanPin);
      sessionStorage.setItem('he_user_address', addrVal || '');
      if (!userCoords && PINCODE_COORDS_MAP[cleanPin]) {
        setLocationLabel(`${PINCODE_COORDS_MAP[cleanPin].area}, ${cleanPin}`);
      }
    } catch { /* ignore */ }
  };

  const visibleOfferings = showAllProviders ? filteredOfferings : filteredOfferings.slice(0, 3);

  const selectedOffering =
    providerOfferings.find((o) => o.id === selectedOfferingId) ||
    filteredOfferings[0] ||
    providerOfferings[0] ||
    null;

  const discountPrice = Number(
    selectedOffering?.selling_price ?? service?.discount_price ?? service?.discounted_price ?? service?.price ?? 0,
  );
  const mrpPrice = Number(selectedOffering?.mrp ?? service?.mrp ?? service?.price ?? discountPrice);
  const effectiveTurnaround = selectedOffering?.turnaround_time ?? service?.turnaround_time;

  const cartItemPayload = {
    ...service,
    provider_id: selectedOffering?.provider_id || null,
    provider_name: selectedOffering?.provider_name || service?.provider || null,
    discount_price: discountPrice,
    price: mrpPrice > discountPrice ? mrpPrice : discountPrice,
    turnaround_time: effectiveTurnaround,
    centre_visit_required: selectedOffering
      ? Boolean(selectedOffering.centre_visit_required)
      : Boolean(service?.centre_visit_required),
  };

  const prepText =
    service?.patient_preparation ||
    service?.preparation ||
    'Follow partner lab instructions before sample collection. Carry any existing prescription if applicable.';

  const isFastingRequired =
    service?.fasting_required ||
    (/fasting/i.test(prepText) && !/not routinely required|not required|no fasting/i.test(prepText));
  const fastingLabel = isFastingRequired ? 'Fasting Required' : 'Fasting: Follow lab instructions';
  const sampleType = service?.specimen_type || service?.sample_type || 'Blood sample';

  const whatsappMsg = isHomeNursing
    ? `Hi Health Express, I am interested in ${service.name}. Please share more details.`
    : `Namaste Health Express! I am interested in "${service.name}"${selectedOffering?.provider_name ? ` (${selectedOffering.provider_name})` : ''}. Please share booking availability.`;

  const relatedServices = ALL_SERVICES.filter(
    (s) => s.category_id === service.category_id && s.slug !== service.slug,
  ).slice(0, 4);

  const parameterGroups = useMemo(
    () => groupPackageParameters(service?.parameters),
    [service?.parameters],
  );

  useEffect(() => {
    const initialOpen = {};
    parameterGroups.slice(0, 2).forEach((g) => {
      initialOpen[g.title] = true;
    });
    setOpenParamGroups(initialOpen);
  }, [slug, parameterGroups]);

  const allGroupsExpanded =
    parameterGroups.length > 0 && parameterGroups.every((g) => Boolean(openParamGroups[g.title]));

  const toggleAllParamGroups = () => {
    if (allGroupsExpanded) {
      setOpenParamGroups({});
    } else {
      const next = {};
      parameterGroups.forEach((g) => {
        next[g.title] = true;
      });
      setOpenParamGroups(next);
    }
  };

  const handleSavePin = async (e) => {
    e.preventDefault();
    const clean = pinDraft.replace(/\D/g, '').slice(0, 6);
    if (/^\d{6}$/.test(clean)) {
      const res = await checkPincodeServiceability(clean);
      const resolvedCity = res.city || resolveCityFromPincode(clean);
      const label = resolvedCity ? `${resolvedCity}, ${clean}` : `PIN: ${clean}`;
      try {
        sessionStorage.setItem('he_user_pincode', clean);
        sessionStorage.setItem('he_user_city', resolvedCity || '');
        sessionStorage.setItem('he_user_location', resolvedCity ? label : `PIN: ${clean}`);
      } catch {
        // ignore storage errors
      }
      setPinServiceable(Boolean(res.isServiceable));
      setLocationLabel(label);
      window.dispatchEvent(
        new CustomEvent('he-location-change', {
          detail: { city: resolvedCity || '', pincode: clean, isServiceable: Boolean(res.isServiceable) }
        })
      );
    }
    setEditingLocation(false);
  };

  const cleanedOverview = (service.overview || service.description || '')
    .replace(/cadabams/gi, 'accredited partner centers')
    .replace(/labspring/gi, 'accredited partner laboratories')
    .trim();

  const faqs = [
    {
      q: 'How will I receive my reports?',
      a: 'Your NABL-accredited lab report is uploaded directly to your Health Express Dashboard and shared via WhatsApp/Email within the turnaround time.',
    },
    {
      q: 'Is home sample collection safe and hygienic?',
      a: 'Yes, certified phlebotomists follow strict hygiene standards using sealed, sterile single-use vacutainers and temperature-controlled sample bags.',
    },
    {
      q: 'Can I compare multiple diagnostic partners?',
      a: 'Yes. Select any available partner above to compare pricing, report turnaround time, and collection mode before clicking Continue.',
    },
  ];

  const importantInfoText = (service.important_info || '').trim();
  const hasLongImportantInfo = importantInfoText.length > 200;

  const prepCard = (
    <div className="p-4 rounded-xl bg-[#F7F7F7] border border-slate-200/80 space-y-2">
      <div className="text-xs font-bold uppercase tracking-wider text-slate-500">Preparation &amp; Important Note</div>
      <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{prepText}</p>
      {importantInfoText && (
        <div className="pt-1 space-y-1.5">
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            {hasLongImportantInfo && !showFullImportantInfo
              ? `${importantInfoText.slice(0, 190).trimEnd()}…`
              : importantInfoText}
          </p>
          {hasLongImportantInfo && (
            <button
              type="button"
              onClick={() => setShowFullImportantInfo((prev) => !prev)}
              className="text-xs font-semibold text-purple-700 hover:underline cursor-pointer"
            >
              {showFullImportantInfo ? 'Show less' : 'Read full guidelines'}
            </button>
          )}
        </div>
      )}
    </div>
  );

  return (
    <div className="min-h-screen bg-[#FFFFFF] pb-28 pt-4 font-sans text-slate-800 text-left">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">

        {/* BREADCRUMB NAVIGATION */}
        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 py-1 overflow-x-auto whitespace-nowrap">
          <Link to="/" className="hover:text-purple-700 transition-colors">Home</Link>
          <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <Link to={`/services?category=${service.category_id}`} className="hover:text-purple-700 transition-colors">
            {category?.name || 'Services'}
          </Link>
          <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <span className="text-purple-900 font-bold truncate max-w-[260px]">{service.name}</span>
        </nav>

        {/* ========================================================= */}
        {/* 1. FULL-WIDTH TOP TEST HEADER */}
        {/* ========================================================= */}
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
            <div className="space-y-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-purple-100 text-purple-900 text-[11px] font-bold border border-purple-200">
                <IconComponent className="w-3.5 h-3.5 text-purple-700" />
                <span>{category?.name || 'Healthcare'}</span>
              </span>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
                {service.name}
              </h1>
              {cleanedOverview && (
                <p className="text-xs sm:text-sm text-slate-600 max-w-3xl leading-relaxed">
                  {cleanedOverview}
                </p>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-purple-50 text-purple-900 border border-purple-200 text-xs font-bold">
                <CheckCircle2 className="w-3.5 h-3.5 text-purple-700" />
                <span>Verified partner options</span>
              </span>
            </div>
          </div>

          {/* Quick Spec Line */}
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-slate-600 font-medium">
            <span className="inline-flex items-center gap-1.5">
              <TestTube2 className="w-3.5 h-3.5 text-purple-700" />
              <span>{sampleType}</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <AlertCircle className="w-3.5 h-3.5 text-purple-700" />
              <span>{fastingLabel}</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-purple-700" />
              <span>{effectiveTurnaround || 'Report time varies by provider'}</span>
            </span>
          </div>

          {/* Location Availability Banner */}
          <div className={`px-4 py-2.5 rounded-xl border flex flex-wrap items-center justify-between gap-2 text-xs ${
            pinServiceable
              ? 'bg-purple-50/80 border-purple-100'
              : 'bg-amber-50 border-amber-200'
          }`}>
            <div className="flex items-center gap-2 text-slate-700 flex-wrap">
              <MapPin className={`w-4 h-4 shrink-0 ${pinServiceable ? 'text-purple-700' : 'text-amber-700'}`} />
              <span>
                {pinServiceable ? (
                  <>Showing options available for <strong className="text-slate-900">{locationLabel}</strong></>
                ) : (
                  <>Home collection is not yet live in <strong className="text-slate-900">{locationLabel}</strong> (currently serving Bengaluru 560xxx)</>
                )}
              </span>
              {!editingLocation ? (
                <button
                  type="button"
                  onClick={() => setEditingLocation(true)}
                  className="text-purple-700 hover:underline font-bold cursor-pointer ml-1"
                >
                  Change
                </button>
              ) : (
                <form onSubmit={handleSavePin} className="inline-flex items-center gap-1.5 ml-2">
                  <input
                    type="text"
                    maxLength={6}
                    value={pinDraft}
                    onChange={(e) => setPinDraft(e.target.value.replace(/\D/g, ''))}
                    placeholder="6-digit pincode"
                    className="w-28 px-2.5 py-1 rounded-lg border border-purple-300 bg-white text-xs font-semibold focus:outline-none"
                  />
                  <button type="submit" className="px-2.5 py-1 rounded-lg bg-purple-700 text-white font-bold text-[11px] cursor-pointer">
                    Apply
                  </button>
                  <button type="button" onClick={() => setEditingLocation(false)} className="text-slate-500 text-[11px] cursor-pointer">
                    Cancel
                  </button>
                </form>
              )}
            </div>

            {onOpenUploadModal && (
              <button
                type="button"
                onClick={onOpenUploadModal}
                className="text-purple-800 hover:text-purple-950 font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Upload Prescription</span>
              </button>
            )}
          </div>
        </section>

        {/* ========================================================= */}
        {/* 2. FILTER BAR + "CHOOSE A LAB" FULL-WIDTH COMPARISON */}
        {/* ========================================================= */}
        {!isHomeNursing ? (
          <section className="space-y-4">
            {/* Exact Location & Distance Bar */}
            <div className="rounded-2xl border border-purple-200/80 bg-purple-50/40 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-purple-700 shrink-0" />
                  <span className="text-xs font-extrabold text-slate-900">
                    Your Location for Exact Lab Distance
                  </span>
                  {userCoords && (
                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                      {userCoords.source === 'gps' ? 'GPS Active' : `PIN ${userPincode || ''}`}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={handleDetectGpsLocation}
                  disabled={detectingGps}
                  className="px-3 py-1.5 rounded-xl bg-white border border-purple-300 hover:border-purple-500 text-purple-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-60"
                >
                  <Navigation className="w-3.5 h-3.5" />
                  <span>{detectingGps ? 'Detecting...' : 'Use My GPS Location'}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                <input
                  type="text"
                  value={userAddress}
                  onChange={(e) => setUserAddress(e.target.value)}
                  placeholder="Enter house / street / area (e.g. Indiranagar, Bengaluru)"
                  className="sm:col-span-7 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs text-slate-800 focus:outline-none focus:border-purple-500"
                />
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={userPincode}
                  onChange={(e) => setUserPincode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="6-digit PIN (e.g. 560016)"
                  className="sm:col-span-3 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs text-slate-800 focus:outline-none focus:border-purple-500"
                />
                <button
                  type="button"
                  onClick={handleSaveManualArea}
                  className="sm:col-span-2 px-3 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-xs font-bold cursor-pointer transition-colors"
                >
                  Check Distance
                </button>
              </div>

              {gpsError && (
                <p className="text-[11px] font-medium text-rose-600">{gpsError}</p>
              )}
            </div>

            {/* Filter & Sort Controls */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setFulfillmentFilter(fulfillmentFilter === 'home' ? 'all' : 'home')}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 border cursor-pointer transition-colors ${
                    fulfillmentFilter === 'home'
                      ? 'bg-purple-700 text-white border-purple-700 shadow-xs'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-purple-300'
                  }`}
                >
                  <Home className="w-3.5 h-3.5" />
                  <span>Home collection</span>
                </button>
                <button
                  type="button"
                  onClick={() => setFulfillmentFilter(fulfillmentFilter === 'centre' ? 'all' : 'centre')}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 border cursor-pointer transition-colors ${
                    fulfillmentFilter === 'centre'
                      ? 'bg-purple-700 text-white border-purple-700 shadow-xs'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-purple-300'
                  }`}
                >
                  <Building2 className="w-3.5 h-3.5" />
                  <span>Centre visit</span>
                </button>

                {/* Price Range Filter */}
                <div className="flex items-center gap-1.5 bg-white border border-slate-200 rounded-xl px-2.5 py-1 text-xs">
                  <span className="text-[11px] font-bold text-slate-500">₹</span>
                  <input
                    type="number"
                    min="0"
                    value={minPriceFilter}
                    onChange={(e) => setMinPriceFilter(e.target.value)}
                    placeholder="Min"
                    aria-label="Minimum price"
                    className="w-16 py-1 text-xs font-semibold text-slate-800 focus:outline-none"
                  />
                  <span className="text-slate-300">-</span>
                  <input
                    type="number"
                    min="0"
                    value={maxPriceFilter}
                    onChange={(e) => setMaxPriceFilter(e.target.value)}
                    placeholder="Max"
                    aria-label="Maximum price"
                    className="w-16 py-1 text-xs font-semibold text-slate-800 focus:outline-none"
                  />
                </div>

                <div className="flex items-center gap-1.5 pl-1 text-xs">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-slate-400" />
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 focus:outline-none focus:border-purple-500 cursor-pointer"
                  >
                    <option value="recommended">Sort: Recommended</option>
                    <option value="price-low">Sort: Lowest Price</option>
                    <option value="price-high">Sort: Highest Price</option>
                    <option value="nearest">Sort: Nearest Lab</option>
                    <option value="fastest">Sort: Fastest Report</option>
                  </select>

                  <select
                    value={tatFilter}
                    onChange={(e) => setTatFilter(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 focus:outline-none focus:border-purple-500 cursor-pointer"
                  >
                    <option value="all">Report time: Any</option>
                    <option value="24h">Within 24 hours</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Choose a Lab Tabular Comparison */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <h2 className="text-lg font-extrabold text-slate-900">
                    Compare Lab Providers ({filteredOfferings.length})
                  </h2>
                  <p className="text-xs text-slate-500">
                    Same test across verified partner labs. Filter by price or nearest branch distance.
                  </p>
                </div>
              </div>

              {filteredOfferings.length === 0 ? (
                <div className="p-6 rounded-2xl border border-slate-200 bg-[#F7F7F7] text-xs text-slate-600 flex flex-wrap items-center justify-between gap-3">
                  <span>No partners match your current filters. Reset filters to view all options.</span>
                  <button
                    type="button"
                    onClick={() => {
                      setFulfillmentFilter('all');
                      setTatFilter('all');
                      setMinPriceFilter('');
                      setMaxPriceFilter('');
                    }}
                    className="px-3 py-1.5 rounded-lg bg-purple-700 text-white font-bold cursor-pointer"
                  >
                    Reset Filters
                  </button>
                </div>
              ) : (
                <>
                  {/* Desktop Tabular Layout */}
                  <div className="hidden md:block overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                          <th className="py-3 px-4">Lab Provider</th>
                          <th className="py-3 px-4">Nearest Branch & Distance</th>
                          <th className="py-3 px-4">Report Time</th>
                          <th className="py-3 px-4">Collection</th>
                          <th className="py-3 px-4">Price</th>
                          <th className="py-3 px-4 text-right">Select</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-xs">
                        {visibleOfferings.map((offering) => {
                          const isSelected = selectedOffering?.id === offering.id;
                          const price = Number(offering.selling_price || 0);
                          const mrp = Number(offering.mrp || 0);
                          const isHome = offering.home_collection_available || !offering.centre_visit_required;
                          const branch = offering.nearestBranch;

                          return (
                            <tr
                              key={offering.id}
                              onClick={() => setSelectedOfferingId(offering.id)}
                              className={`cursor-pointer transition-colors ${
                                isSelected
                                  ? 'bg-purple-50/60'
                                  : 'hover:bg-slate-50/80'
                              }`}
                            >
                              <td className="py-3.5 px-4 align-top">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="text-sm font-bold text-slate-900">
                                    {offering.provider_name}
                                  </span>
                                  {offering.is_lowest && (
                                    <span className="px-2 py-0.5 rounded-full bg-purple-100 text-purple-900 border border-purple-200 text-[10px] font-bold">
                                      Lowest Price
                                    </span>
                                  )}
                                </div>
                                <div className="mt-1 text-[11px] text-slate-500 flex items-center gap-1">
                                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                  <span>{offering.accreditation || 'NABL-accredited lab'}</span>
                                </div>
                              </td>

                              <td className="py-3.5 px-4 align-top max-w-[260px]">
                                {offering.distanceKm != null ? (
                                  <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sky-50 text-sky-800 border border-sky-200 font-bold text-[11px] mb-1">
                                    <MapPin className="w-3 h-3 shrink-0" />
                                    <span>
                                      {offering.isApproximateDistance ? '~' : ''}
                                      {offering.distanceKm} km away
                                    </span>
                                  </div>
                                ) : (
                                  <div className="text-[11px] font-semibold text-slate-400 mb-1">
                                    Enter PIN / GPS for distance
                                  </div>
                                )}
                                {branch ? (
                                  <div className="text-[11px] text-slate-600 line-clamp-2" title={branch.address}>
                                    {branch.branch_name ? `${branch.branch_name}: ` : ''}
                                    {branch.address}
                                  </div>
                                ) : (
                                  <div className="text-[11px] text-slate-400">Home pickup service</div>
                                )}
                              </td>

                              <td className="py-3.5 px-4 align-top text-slate-700 font-medium whitespace-nowrap">
                                <div className="inline-flex items-center gap-1.5">
                                  <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                  <span>{offering.turnaround_time || 'Contact for TAT'}</span>
                                </div>
                              </td>

                              <td className="py-3.5 px-4 align-top text-slate-700 font-medium whitespace-nowrap">
                                <div className="flex flex-col gap-1">
                                  {isHome && (
                                    <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                                      <Home className="w-3.5 h-3.5 shrink-0" />
                                      Home collection
                                    </span>
                                  )}
                                  {offering.centre_visit_required && (
                                    <span className="inline-flex items-center gap-1 text-sky-700 font-semibold">
                                      <Building2 className="w-3.5 h-3.5 shrink-0" />
                                      Centre visit
                                    </span>
                                  )}
                                </div>
                              </td>

                              <td className="py-3.5 px-4 align-top whitespace-nowrap">
                                <div className="flex items-baseline gap-1.5">
                                  <span className="text-base font-extrabold text-slate-900">
                                    ₹{price.toLocaleString('en-IN')}
                                  </span>
                                  {mrp > price && (
                                    <span className="text-[11px] text-slate-400 line-through">
                                      ₹{mrp.toLocaleString('en-IN')}
                                    </span>
                                  )}
                                </div>
                                {offering.discount_percentage && (
                                  <div className="text-[10px] font-bold text-emerald-700">
                                    {offering.discount_percentage} OFF
                                  </div>
                                )}
                              </td>

                              <td className="py-3.5 px-4 align-top text-right whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setSelectedOfferingId(offering.id);
                                  }}
                                  className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                                    isSelected
                                      ? 'bg-purple-700 hover:bg-purple-800 text-white border-purple-700 shadow-xs'
                                      : 'bg-white hover:bg-purple-50 text-slate-800 border-slate-300'
                                  }`}
                                >
                                  {isSelected ? 'Selected' : 'Select'}
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile Card Fallback */}
                  <div className="md:hidden space-y-3">
                    {visibleOfferings.map((offering) => {
                      const isSelected = selectedOffering?.id === offering.id;
                      const price = Number(offering.selling_price || 0);
                      const mrp = Number(offering.mrp || 0);
                      const isHome = offering.home_collection_available || !offering.centre_visit_required;
                      const branch = offering.nearestBranch;

                      return (
                        <div
                          key={offering.id}
                          onClick={() => setSelectedOfferingId(offering.id)}
                          className={`relative rounded-2xl border p-4 transition-all cursor-pointer space-y-3 ${
                            isSelected
                              ? 'border-purple-600 bg-purple-50/40 ring-1 ring-purple-600/30 shadow-sm'
                              : 'border-slate-200 bg-white'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="text-sm font-bold text-slate-900">
                                {offering.provider_name}
                              </div>
                              <div className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                <span>{offering.accreditation || 'NABL-accredited lab'}</span>
                              </div>
                            </div>
                            <div className="text-right">
                              <div className="text-base font-extrabold text-slate-900">
                                ₹{price.toLocaleString('en-IN')}
                              </div>
                              {mrp > price && (
                                <div className="text-[11px] text-slate-400 line-through">
                                  ₹{mrp.toLocaleString('en-IN')}
                                </div>
                              )}
                            </div>
                          </div>

                          {(offering.distanceKm != null || branch) && (
                            <div className="text-[11px] text-slate-600 bg-slate-50 rounded-xl p-2.5 space-y-1">
                              {offering.distanceKm != null && (
                                <div className="font-bold text-sky-800 inline-flex items-center gap-1">
                                  <MapPin className="w-3 h-3" />
                                  <span>
                                    {offering.isApproximateDistance ? '~' : ''}
                                    {offering.distanceKm} km from your location
                                  </span>
                                </div>
                              )}
                              {branch && (
                                <div className="text-slate-600">
                                  {branch.branch_name ? `${branch.branch_name}: ` : ''}
                                  {branch.address}
                                </div>
                              )}
                            </div>
                          )}

                          <div className="flex items-center justify-between gap-2 pt-1">
                            <div className="flex items-center gap-3 text-[11px] text-slate-600">
                              <span className="inline-flex items-center gap-1">
                                <Clock className="w-3.5 h-3.5 text-slate-400" />
                                {offering.turnaround_time || 'Contact for TAT'}
                              </span>
                              {isHome && (
                                <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                                  <Home className="w-3.5 h-3.5 text-emerald-600" />
                                  Home
                                </span>
                              )}
                              {offering.centre_visit_required && (
                                <span className="inline-flex items-center gap-1 text-sky-700 font-semibold">
                                  <Building2 className="w-3.5 h-3.5 text-sky-600" />
                                  Centre
                                </span>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedOfferingId(offering.id);
                              }}
                              className={`px-4 py-2 rounded-xl text-xs font-bold border ${
                                isSelected
                                  ? 'bg-purple-700 text-white border-purple-700'
                                  : 'bg-white text-slate-800 border-slate-300'
                              }`}
                            >
                              {isSelected ? 'Selected' : 'Select'}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}

              {filteredOfferings.length > 3 && (
                <button
                  type="button"
                  onClick={() => setShowAllProviders((prev) => !prev)}
                  className="text-xs font-bold text-purple-700 hover:text-purple-900 inline-flex items-center gap-1 cursor-pointer pt-1"
                >
                  <span>
                    {showAllProviders
                      ? 'Show fewer options'
                      : `View all ${filteredOfferings.length} available options`}
                  </span>
                  <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showAllProviders ? 'rotate-180' : ''}`} />
                </button>
              )}
            </div>
          </section>
        ) : (
          <div className="p-5 rounded-2xl border border-emerald-200 bg-emerald-50/50 flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <h2 className="text-base font-bold text-slate-900">Home Nursing Coordination</h2>
              <p className="text-xs text-slate-600">Connect with our Care Manager for nurse availability, shift duration, and custom quotes.</p>
            </div>
            <button
              type="button"
              onClick={() => openWhatsApp(whatsappMsg)}
              className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs inline-flex items-center gap-2 cursor-pointer"
            >
              <MessageSquare className="w-4 h-4" />
              <span>Contact Us on WhatsApp →</span>
            </button>
          </div>
        )}

        {/* ========================================================= */}
        {/* 3. BOTTOM INFO: LEFT = WHAT'S INCLUDED, RIGHT = ABOUT THIS TEST */}
        {/* ========================================================= */}
        <section className="pt-4 border-t border-slate-200/80 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">

          {/* Left: What's Included (Grouped Parameters) */}
          <div className="lg:col-span-6 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <FlaskConical className="w-4 h-4 text-purple-700" />
                <span>
                  What&apos;s included
                  {service.parameters_count || service.parameters?.length
                    ? ` (${service.parameters_count || service.parameters.length} Parameters)`
                    : ''}
                </span>
              </h2>
              {parameterGroups.length > 1 && (
                <button
                  type="button"
                  onClick={toggleAllParamGroups}
                  className="text-xs font-semibold text-purple-700 hover:underline cursor-pointer"
                >
                  {allGroupsExpanded ? 'Collapse All' : 'Expand All'}
                </button>
              )}
            </div>

            {parameterGroups.length > 0 ? (
              <div className="space-y-2.5">
                {parameterGroups.map((group) => {
                  const isOpen = Boolean(openParamGroups[group.title]);
                  return (
                    <div
                      key={group.title}
                      className="rounded-xl border border-slate-200/90 bg-[#F7F7F7] overflow-hidden"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setOpenParamGroups((prev) => ({ ...prev, [group.title]: !prev[group.title] }))
                        }
                        className="w-full px-4 py-2.5 flex items-center justify-between gap-3 text-left hover:bg-slate-100/80 transition-colors cursor-pointer"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="w-2 h-2 rounded-full bg-purple-600 shrink-0" />
                          <span className="text-xs font-bold text-slate-900 truncate">{group.title}</span>
                          <span className="text-[10px] font-semibold text-purple-700 bg-white px-2 py-0.5 rounded-full border border-purple-200/70 shrink-0">
                            {group.items.length}
                          </span>
                        </div>
                        <ChevronDown className={`w-4 h-4 text-purple-700 shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                      </button>

                      {isOpen && (
                        <div className="px-4 pb-3 pt-2 border-t border-slate-200/70 bg-white flex flex-wrap gap-1.5">
                          {group.items.map((param, idx) => (
                            <span
                              key={`${group.title}-${idx}`}
                              className="px-2.5 py-1 rounded-full bg-[#F7F7F7] border border-slate-200/80 text-[11px] font-medium text-slate-700"
                            >
                              {param}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="p-4 rounded-xl bg-[#F7F7F7] border border-slate-200/80 text-xs sm:text-sm text-slate-600 leading-relaxed">
                Includes full diagnostic evaluation and verified digital report for <strong>{service.name}</strong>.
              </div>
            )}
            {parameterGroups.length === 0 && prepCard}
          </div>

          {/* Right: About This Test */}
          <div className="lg:col-span-6 lg:border-l lg:border-slate-200/80 lg:pl-8 space-y-4">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <FileText className="w-4 h-4 text-purple-700" />
              <span>About this test</span>
            </h2>

            {cleanedOverview && (
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                {cleanedOverview}
              </p>
            )}

            {service.what_does_it_check && (
              <div className="space-y-1">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">What does it check?</h3>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{service.what_does_it_check}</p>
              </div>
            )}

            {service.why_it_is_done && (
              <div className="space-y-1">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">Why is it done?</h3>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{service.why_it_is_done}</p>
              </div>
            )}

            {service.what_results_tell && (
              <div className="space-y-1">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">Understanding your results</h3>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{service.what_results_tell}</p>
              </div>
            )}

            {parameterGroups.length > 0 && prepCard}

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => openWhatsApp(whatsappMsg)}
                className="px-3.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>Chat with Health Advisor</span>
              </button>
            </div>
          </div>
        </section>

        {/* Disclaimer */}
        <div className="flex items-start gap-2 text-[11px] text-slate-500 pt-1">
          <AlertCircle className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
          <span>
            Exact inclusions, sample requirements, and report timelines can vary by laboratory. Review your selected partner&apos;s details before booking.
          </span>
        </div>

        {/* ========================================================= */}
        {/* 4. RECOMMENDATIONS OF OTHER TESTS */}
        {/* ========================================================= */}
        {relatedServices.length > 0 && (
          <section className="pt-8 border-t border-slate-200/80 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">
                Recommended {category?.name || 'Tests'}
              </h2>
              <Link
                to={`/services?category=${service.category_id}`}
                className="text-xs font-bold text-purple-700 hover:text-purple-900 flex items-center gap-1"
              >
                <span>View All</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {relatedServices.map((relItem) => {
                const RelIcon = getCategoryIcon(relItem.category_id);
                return (
                  <div
                    key={relItem.id}
                    className="bg-white rounded-2xl border border-slate-200/80 hover:border-purple-300 hover:shadow-md p-5 flex flex-col justify-between transition-all group"
                  >
                    <div className="space-y-2.5">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-purple-900 bg-purple-50 px-2.5 py-0.5 rounded-full border border-purple-100 inline-flex items-center gap-1 w-fit">
                        <RelIcon className="w-3 h-3 text-purple-700 shrink-0" />
                        <span>{category?.name || 'Healthcare'}</span>
                      </span>
                      <Link
                        to={`/services/${relItem.slug}`}
                        className="font-bold text-sm text-slate-900 group-hover:text-purple-800 transition-colors line-clamp-2 leading-snug block"
                      >
                        {relItem.name}
                      </Link>
                    </div>

                    <div className="pt-3 border-t border-slate-100 space-y-3 mt-3">
                      <div className="flex items-baseline justify-between">
                        <div className="flex items-baseline gap-1.5">
                          <span className="text-base font-bold text-slate-900">
                            From ₹{Number(relItem.discount_price || 0).toLocaleString('en-IN')}
                          </span>
                          {relItem.price && relItem.price > relItem.discount_price && (
                            <span className="text-xs text-slate-400 line-through">
                              ₹{Number(relItem.price).toLocaleString('en-IN')}
                            </span>
                          )}
                        </div>
                        {relItem.discount_percentage && (
                          <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                            {relItem.discount_percentage} OFF
                          </span>
                        )}
                      </div>

                      <Link
                        to={`/services/${relItem.slug}`}
                        className="w-full py-2 px-3 rounded-xl bg-purple-700 hover:bg-purple-800 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition-all"
                      >
                        <span>View Options</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* ========================================================= */}
        {/* 5. FAQs */}
        {/* ========================================================= */}
        <section className="pt-6 border-t border-slate-200/80 space-y-3">
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <HelpCircle className="w-4 h-4 text-purple-700" />
            <span>Frequently Asked Questions</span>
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {faqs.map((item, idx) => {
              const isOpen = openFaqIndex === idx;
              return (
                <div key={idx} className="rounded-xl border border-slate-200/80 bg-[#F7F7F7] overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                    className="w-full px-4 py-3 text-left font-semibold text-xs text-slate-900 flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <span>{item.q}</span>
                    <span className="text-purple-700 font-bold">{isOpen ? '−' : '+'}</span>
                  </button>
                  {isOpen && (
                    <div className="px-4 pb-3 pt-1 text-xs text-slate-600 leading-relaxed border-t border-slate-200/60 bg-white">
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* ========================================================= */}
      {/* STICKY BOTTOM CONTINUE BAR */}
      {/* ========================================================= */}
      {!isHomeNursing && (
        <div className="fixed bottom-0 inset-x-0 z-50 bg-white/95 backdrop-blur-md border-t border-slate-200 shadow-lg">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                {service.name}
                {selectedOffering?.provider_name ? ` • ${selectedOffering.provider_name}` : ''}
                {` • ₹${discountPrice.toLocaleString('en-IN')}`}
              </div>
              <div className="text-[11px] text-slate-500 truncate">
                {effectiveTurnaround || 'Verified partner lab'}
                {mrpPrice > discountPrice ? ` • MRP ₹${mrpPrice.toLocaleString('en-IN')}` : ''}
              </div>
            </div>

            <button
              type="button"
              onClick={() => addToCart(cartItemPayload)}
              className="px-6 py-2.5 rounded-xl bg-purple-700 hover:bg-purple-800 text-white font-bold text-xs sm:text-sm shrink-0 shadow-sm active:scale-95 transition-all cursor-pointer"
            >
              Continue
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

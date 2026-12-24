import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Search, UploadCloud, MessageCircle,
  FlaskConical, Scan, Home, Dna, ChevronLeft, ChevronRight, X,
  Award, Zap, MessageSquare
} from 'lucide-react';
import { openWhatsApp, DEFAULT_MESSAGES } from '../../utils/whatsapp';
import { searchServicesQuery } from '../../services/serviceSearchEngine';

const HERO_SLIDES = [
  {
    src: '/images/hero-slide-offer-1500.jpg',
    alt: 'Limited Time Offer — Get ₹1,500 Off on Full Body Health Checkups',
    href: '/services'
  },
  {
    src: '/images/hero-slide-home-nursing-v2.jpg',
    alt: 'Home Nursing Care at Home — Book Now',
    href: '/home-nursing-care'
  }
];

export default function HeroSection({ onOpenUploadModal }) {
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [searchResults, setSearchResults] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [activeSlide, setActiveSlide] = useState(0);
  const [isSliderPaused, setIsSliderPaused] = useState(false);
  const searchContainerRef = useRef(null);

  // Auto-advance right-hand hero slider every 3 seconds
  useEffect(() => {
    if (isSliderPaused) return undefined;
    const timer = setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % HERO_SLIDES.length);
    }, 3000);
    return () => clearInterval(timer);
  }, [isSliderPaused]);

  // Debounced search query resolution across catalog
  useEffect(() => {
    if (!searchQuery.trim()) {
      setSearchResults([]);
      setIsSearching(false);
      return;
    }

    setIsSearching(true);
    const handler = setTimeout(async () => {
      const res = await searchServicesQuery(searchQuery, { limit: 5 });
      setSearchResults(res.items || []);
      setIsSearching(false);
    }, 200);

    return () => clearTimeout(handler);
  }, [searchQuery]);

  // Close search dropdown on click outside
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(e.target)) {
        setIsSearchFocused(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSelectService = (slug) => {
    setIsSearchFocused(false);
    navigate(`/services/${slug}`);
  };

  return (
    <section className="relative isolate overflow-hidden bg-gradient-to-br from-[#faf8ff] via-[#f5f0ff] to-[#ede4ff] pt-4 pb-6 sm:pt-5 sm:pb-7 lg:pt-5 lg:pb-8">
      {/* Organic Layered Lavender-to-White Wave Transition */}
      <svg
        className="pointer-events-none absolute bottom-0 left-0 w-full h-8 sm:h-10 text-[#e9deff]/65 -z-10"
        viewBox="0 0 1440 120"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path
          fill="currentColor"
          d="M0,48 C280,104 540,8 840,56 C1100,98 1280,32 1440,52 L1440,120 L0,120 Z"
        />
      </svg>
      <svg
        className="pointer-events-none absolute bottom-0 left-0 w-full h-6 sm:h-8 text-white -z-10"
        viewBox="0 0 1440 120"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path
          fill="currentColor"
          d="M0,74 C320,18 620,114 960,64 C1180,32 1320,76 1440,62 L1440,120 L0,120 Z"
        />
      </svg>

      <div className="relative z-10 mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="relative grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-8 items-center">

          {/* LEFT COLUMN: EYEBROW, HEADLINE, SEARCH, CTAS & TRUST STRIP */}
          <div className="relative z-10 lg:col-span-6 space-y-3 text-left">

            {/* EYEBROW WITH LINE */}
            <div className="flex items-center gap-3">
              <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.18em] text-purple-800">
                Healthcare at Your Doorstep
              </span>
              <span className="h-[1.5px] w-10 bg-purple-700/70 rounded-full" />
            </div>

            {/* EDITORIAL HEADLINE & SUBTITLE */}
            <div className="space-y-1.5">
              <h1 className="text-2xl sm:text-3xl lg:text-[34px] xl:text-[38px] font-black text-[#2e0b4f] tracking-tight leading-[1.1]">
                Your Personal <span className="text-purple-700">Health Manager,</span> for You and Your Family
              </h1>
              <p className="text-xs sm:text-sm text-slate-600 font-medium">
                Quality care at home. Trusted partners. Transparent pricing.
              </p>
            </div>

            {/* CLEAN SEARCH PILL */}
            <div ref={searchContainerRef} className="relative max-w-xl">
              <div
                className={`relative flex items-center bg-white rounded-full transition-all duration-200 border ${
                  isSearchFocused
                    ? 'border-purple-400 shadow-lg shadow-purple-900/10'
                    : 'border-purple-100/80 shadow-md shadow-purple-900/5 hover:shadow-lg'
                }`}
              >
                <div className="pl-4 text-slate-700">
                  <Search className="w-4 h-4 sm:w-5 sm:h-5" />
                </div>

                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onFocus={() => setIsSearchFocused(true)}
                  placeholder="Search tests, services or health packages"
                  className="w-full py-2.5 pl-3 pr-10 text-xs sm:text-sm font-medium text-slate-900 placeholder:text-slate-500 bg-transparent outline-none"
                />

                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                    className="pr-4 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              {/* SEARCH AUTOCOMPLETE DROPDOWN */}
              {isSearchFocused && (
                <div className="absolute top-full left-0 right-0 mt-2 bg-white rounded-2xl border border-slate-200 shadow-2xl z-50 overflow-hidden animate-in fade-in">
                  {isSearching ? (
                    <div className="p-4 text-xs font-semibold text-slate-500 flex items-center gap-2">
                      <div className="w-3.5 h-3.5 border-2 border-purple-600 border-t-transparent rounded-full animate-spin" />
                      <span>Searching healthcare catalog...</span>
                    </div>
                  ) : searchQuery && searchResults.length > 0 ? (
                    <div className="p-2 space-y-1">
                      <div className="px-3 py-1 text-[10px] uppercase font-bold tracking-wider text-slate-400">
                        Matching Healthcare Services
                      </div>
                      {searchResults.map((item) => (
                        <button
                          key={item.id}
                          onClick={() => handleSelectService(item.slug)}
                          className="w-full text-left p-2.5 rounded-xl hover:bg-purple-50 flex items-center justify-between transition-colors group cursor-pointer"
                        >
                          <div className="overflow-hidden">
                            <div className="text-xs font-bold text-slate-900 group-hover:text-purple-900 truncate">
                              {item.name}
                            </div>
                            <div className="text-[10px] text-slate-500 truncate">
                              {item.shortDesc || item.subcategory}
                            </div>
                          </div>
                          <span className="text-[10px] font-bold text-purple-700 bg-purple-100 px-2.5 py-0.5 rounded-full shrink-0">
                            View →
                          </span>
                        </button>
                      ))}
                    </div>
                  ) : searchQuery && searchResults.length === 0 ? (
                    <div className="p-4 text-center space-y-2">
                      <p className="text-xs text-slate-600 font-medium">
                        No direct service matches for "{searchQuery}".
                      </p>
                      <button
                        onClick={() => {
                          setIsSearchFocused(false);
                          openWhatsApp(
                            `Hello Health Express! I am looking for assistance with "${searchQuery}". Please guide me.`
                          );
                        }}
                        className="inline-flex items-center gap-1.5 text-xs text-emerald-700 font-bold hover:underline cursor-pointer"
                      >
                        <MessageSquare className="w-3.5 h-3.5 fill-current" />
                        <span>Ask your Health Manager on WhatsApp</span>
                      </button>
                    </div>
                  ) : (
                    <div className="p-3 space-y-2 text-left">
                      <div className="px-2 text-[10px] uppercase font-bold tracking-wider text-slate-400">
                        Popular Service Categories
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <Link
                          to="/services"
                          onClick={() => setIsSearchFocused(false)}
                          className="p-2.5 rounded-xl bg-slate-50 hover:bg-purple-50 text-xs font-semibold text-slate-900 hover:text-purple-900 flex items-center gap-2 transition-colors"
                        >
                          <FlaskConical className="w-4 h-4 text-purple-700" />
                          <span>Lab Blood Tests</span>
                        </Link>
                        <Link
                          to="/services"
                          onClick={() => setIsSearchFocused(false)}
                          className="p-2.5 rounded-xl bg-slate-50 hover:bg-purple-50 text-xs font-semibold text-slate-900 hover:text-purple-900 flex items-center gap-2 transition-colors"
                        >
                          <Scan className="w-4 h-4 text-purple-700" />
                          <span>Diagnostic Imaging</span>
                        </Link>
                        <Link
                          to="/home-nursing-care"
                          onClick={() => setIsSearchFocused(false)}
                          className="p-2.5 rounded-xl bg-slate-50 hover:bg-purple-50 text-xs font-semibold text-slate-900 hover:text-purple-900 flex items-center gap-2 transition-colors"
                        >
                          <Home className="w-4 h-4 text-purple-700" />
                          <span>Home Nursing Care</span>
                        </Link>
                        <Link
                          to="/services?category=genetics"
                          onClick={() => setIsSearchFocused(false)}
                          className="p-2.5 rounded-xl bg-purple-50/60 hover:bg-purple-100 text-xs font-semibold text-purple-900 flex items-center gap-2 transition-colors"
                        >
                          <Dna className="w-4 h-4 text-purple-700" />
                          <span>Genetics &amp; Genomics</span>
                        </Link>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* ACTION BUTTONS: UPLOAD PRESCRIPTION + WHATSAPP US */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
              <button
                type="button"
                onClick={onOpenUploadModal}
                className="w-full sm:w-auto px-6 py-3 rounded-xl bg-gradient-to-r from-[#6d14b8] to-[#5a0d9a] hover:from-[#5e10a1] hover:to-[#4c0985] text-white font-bold text-sm shadow-md shadow-purple-800/25 transition-all flex items-center justify-center gap-2.5 touch-target active:scale-95 cursor-pointer"
              >
                <UploadCloud className="w-4 h-4" />
                <span>Upload Prescription</span>
              </button>

              <button
                type="button"
                onClick={() => openWhatsApp(DEFAULT_MESSAGES.general)}
                className="w-full sm:w-auto px-6 py-3 rounded-xl bg-white/95 hover:bg-white border border-purple-700/60 text-[#2e0b4f] font-bold text-sm shadow-2xs transition-all flex items-center justify-center gap-2 touch-target active:scale-95 cursor-pointer"
              >
                <MessageCircle className="w-4 h-4 text-purple-700" />
                <span>WhatsApp Us</span>
              </button>
            </div>

            {/* 3-ITEM TRUST ROW WITH VERTICAL DIVIDERS */}
            <div className="pt-2 grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-0 max-w-xl">
              <div className="flex items-center gap-2.5 sm:pr-4 sm:border-r sm:border-purple-200/90">
                <Home className="w-5 h-5 text-purple-700 shrink-0" />
                <span className="text-[11px] font-semibold text-slate-700 leading-tight">
                  Home Collection
                  <br />
                  in 30 Minutes*
                </span>
              </div>

              <div className="flex items-center gap-2.5 sm:px-4 sm:border-r sm:border-purple-200/90">
                <Award className="w-5 h-5 text-purple-700 shrink-0" />
                <span className="text-[11px] font-semibold text-slate-700 leading-tight">
                  NABL
                  <br />
                  Accredited Partners
                </span>
              </div>

              <div className="flex items-center gap-2.5 sm:pl-4">
                <Zap className="w-5 h-5 text-purple-700 shrink-0" />
                <span className="text-[11px] font-semibold text-slate-700 leading-tight">
                  Quick
                  <br />
                  Report Turnaround
                </span>
              </div>
            </div>
          </div>

          {/* RIGHT COLUMN: OFFER STRIP + COMPACT AUTO-SLIDING CAROUSEL (3s) */}
          <div
            className="lg:col-span-6 relative space-y-2 max-w-[490px] w-full mx-auto lg:ml-auto"
            onMouseEnter={() => setIsSliderPaused(true)}
            onMouseLeave={() => setIsSliderPaused(false)}
          >
            {/* OFFER STRIP ON TOP OF SLIDER */}
            <div className="bg-gradient-to-r from-slate-900 via-purple-950 to-slate-900 text-white py-1.5 px-3 rounded-xl shadow-xs border border-purple-800/40 flex flex-wrap items-center justify-between gap-2 text-[11px] font-medium">
              <div className="flex items-center gap-1.5">
                <span className="bg-amber-400 text-slate-950 font-black px-2 py-0.5 rounded text-[10px] uppercase tracking-wider shrink-0">
                  OFFER
                </span>
                <span className="font-extrabold text-amber-300">Upto 70% off</span>
                <span className="text-slate-300">on select services.</span>
              </div>

              <button
                type="button"
                onClick={() =>
                  openWhatsApp(
                    'Hello Health Express, I would like to connect with my Care Manager today for the up to 70% discount offer.'
                  )
                }
                className="text-amber-300 hover:text-white font-bold underline transition-colors cursor-pointer inline-flex items-center gap-1 active:scale-95"
              >
                <span>Connect with Care Manager</span>
                <span>→</span>
              </button>
            </div>

            {/* COMPACT SLIDER CARD WITH EDGE ARROWS */}
            <div className="relative">
              <div className="relative overflow-hidden rounded-2xl border border-white/80 bg-white shadow-lg shadow-purple-900/10">
                <div
                  className="flex transition-transform duration-500 ease-out"
                  style={{ transform: `translateX(-${activeSlide * 100}%)` }}
                >
                  {HERO_SLIDES.map((slide) => (
                    <Link
                      key={slide.src}
                      to={slide.href}
                      className="w-full shrink-0 block h-[175px] sm:h-[205px] lg:h-[220px] bg-white"
                    >
                      <img
                        src={slide.src}
                        alt={slide.alt}
                        className="w-full h-full object-cover"
                      />
                    </Link>
                  ))}
                </div>
              </div>

              <button
                type="button"
                aria-label="Previous slide"
                onClick={() =>
                  setActiveSlide((prev) => (prev - 1 + HERO_SLIDES.length) % HERO_SLIDES.length)
                }
                className="hidden sm:flex absolute -left-4 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white hover:bg-purple-50 text-slate-700 shadow-lg border border-purple-100 items-center justify-center transition cursor-pointer z-10"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                aria-label="Next slide"
                onClick={() => setActiveSlide((prev) => (prev + 1) % HERO_SLIDES.length)}
                className="hidden sm:flex absolute -right-4 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white hover:bg-purple-50 text-slate-700 shadow-lg border border-purple-100 items-center justify-center transition cursor-pointer z-10"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {/* PAGINATION DOTS */}
            <div className="flex items-center justify-center gap-2 pt-0.5">
              {HERO_SLIDES.map((slide, idx) => (
                <button
                  key={slide.src}
                  type="button"
                  aria-label={`Go to slide ${idx + 1}`}
                  onClick={() => setActiveSlide(idx)}
                  className={`h-2 rounded-full transition-all cursor-pointer ${
                    activeSlide === idx
                      ? 'w-2.5 bg-purple-700'
                      : 'w-2 bg-purple-200 hover:bg-purple-400'
                  }`}
                />
              ))}
            </div>
          </div>

        </div>
      </div>
    </section>
  );
}

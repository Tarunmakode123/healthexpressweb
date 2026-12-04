import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Search, Upload, ArrowRight, Sparkles, MessageSquare,
  FlaskConical, Scan, Home, Dna, ChevronLeft, ChevronRight, X
} from 'lucide-react';
import { openWhatsApp } from '../../utils/whatsapp';
import { searchServicesQuery } from '../../services/serviceSearchEngine';

const ROTATING_PLACEHOLDERS = [
  "Search healthcare services...",
  "Search lab tests (CBC, HbA1c)...",
  "Search home nursing care...",
  "Search surgeries & procedures...",
  "Search health checkup packages..."
];

const POPULAR_CHIPS = [
  { label: 'CBC', query: 'cbc' },
  { label: 'Thyroid Profile', query: 'thyroid' },
  { label: 'MRI', query: 'mri' },
  { label: 'HbA1c', query: 'hba1c' },
  { label: 'Home Nursing', query: 'nursing' }
];

const HERO_SLIDES = [
  {
    src: '/images/hero-slide-sample-collection.jpg',
    alt: '30-Minute Home Sample Collection — Book trusted diagnostics from home',
    href: '/services'
  },
  {
    src: '/images/hero-slide-home-nursing.jpg',
    alt: 'Home Nursing, With Care — Trusted nursing support at home',
    href: '/home-nursing-care'
  }
];

export default function HeroSection({ onOpenUploadModal }) {
  const navigate = useNavigate();
  const [placeholderIndex, setPlaceholderIndex] = useState(0);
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

  // Rotating placeholder effect
  useEffect(() => {
    const interval = setInterval(() => {
      setPlaceholderIndex((prev) => (prev + 1) % ROTATING_PLACEHOLDERS.length);
    }, 3500);
    return () => clearInterval(interval);
  }, []);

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
    <section className="relative isolate overflow-hidden bg-gradient-to-b from-slate-50 via-purple-50/20 to-white pt-2 pb-5 sm:pt-3 sm:pb-6 lg:py-4">
      {/* Ambient Lighting Backdrop */}
      <div className="absolute top-0 right-1/4 w-[450px] h-[450px] bg-purple-200/25 rounded-full blur-3xl pointer-events-none -z-10" />
      <div className="absolute bottom-0 left-10 w-80 h-80 bg-indigo-100/25 rounded-full blur-3xl pointer-events-none -z-10" />

      <div className="relative z-10 mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">

        <div className="relative grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-7 items-center">
          
          {/* LEFT COLUMN: POSITIONING, HEADLINE, SEARCH & CTAS */}
          <div className="relative z-10 lg:col-span-6 space-y-3 text-left">
            
            {/* EYEBROW */}
            <div>
              <span className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-purple-100/90 border border-purple-200/80 text-purple-900 font-extrabold text-[11px] uppercase tracking-widest">
                <Sparkles className="w-3 h-3 text-purple-700" />
                YOUR FAMILY'S HEALTH, SIMPLIFIED
              </span>
            </div>

            {/* EDITORIAL BRAND HEADLINE */}
            <h1 className="text-3xl sm:text-4xl lg:text-[42px] xl:text-[46px] font-extrabold text-slate-900 tracking-tight leading-[1.08]">
              Your Personal <span className="text-purple-700">Health Manager,</span> for You and Your Family
            </h1>

            {/* UNIVERSAL HEALTHCARE COMMAND SEARCH */}
            <div ref={searchContainerRef} className="relative max-w-xl space-y-1.5 pt-0.5">
              {/* Search Bar Input */}
              <div 
                className={`relative flex items-center bg-white rounded-xl transition-all duration-200 ${
                  isSearchFocused
                    ? 'shadow-md shadow-purple-200/80'
                    : 'shadow-sm hover:shadow-md'
                }`}
              >
                <div className="pl-3.5 text-purple-700">
                  <Search className="w-4 h-4 sm:w-5 sm:h-5" />
                </div>

                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onFocus={() => setIsSearchFocused(true)}
                  placeholder={ROTATING_PLACEHOLDERS[placeholderIndex]}
                  className="w-full py-3 pl-2.5 pr-10 text-xs sm:text-sm font-semibold text-slate-900 placeholder:text-slate-400 bg-transparent outline-none"
                />

                {searchQuery ? (
                  <button
                    onClick={() => setSearchQuery('')}
                    className="pr-3 text-slate-400 hover:text-slate-600 text-xs font-bold"
                  >
                    <X className="w-4 h-4" />
                  </button>
                ) : (
                  <div className="pr-3 hidden sm:flex items-center gap-1 text-[11px] font-bold text-slate-500 bg-slate-100 px-2.5 py-1 rounded-lg">
                    <span>Search</span>
                    <ArrowRight className="w-3 h-3" />
                  </div>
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
                      <p className="text-xs text-slate-600 font-medium">No direct service matches for "{searchQuery}".</p>
                      <button
                        onClick={() => {
                          setIsSearchFocused(false);
                          openWhatsApp(`Hello Health Express! I am looking for assistance with "${searchQuery}". Please guide me.`);
                        }}
                        className="inline-flex items-center gap-1.5 text-xs text-emerald-700 font-bold hover:underline"
                      >
                        <MessageSquare className="w-3.5 h-3.5 fill-current" />
                        <span>Ask your Health Manager on WhatsApp</span>
                      </button>
                    </div>
                  ) : (
                    /* Default Quick Categories */
                    <div className="p-3 space-y-2 text-left">
                      <div className="px-2 text-[10px] uppercase font-bold tracking-wider text-slate-400">
                        Popular Service Categories
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <Link to="/services" onClick={() => setIsSearchFocused(false)} className="p-2.5 rounded-xl bg-slate-50 hover:bg-purple-50 text-xs font-semibold text-slate-900 hover:text-purple-900 flex items-center gap-2 transition-colors">
                          <FlaskConical className="w-4 h-4 text-purple-700" />
                          <span>Lab Blood Tests</span>
                        </Link>
                        <Link to="/services" onClick={() => setIsSearchFocused(false)} className="p-2.5 rounded-xl bg-slate-50 hover:bg-purple-50 text-xs font-semibold text-slate-900 hover:text-purple-900 flex items-center gap-2 transition-colors">
                          <Scan className="w-4 h-4 text-purple-700" />
                          <span>Diagnostic Imaging</span>
                        </Link>
                        <Link to="/services" onClick={() => setIsSearchFocused(false)} className="p-2.5 rounded-xl bg-slate-50 hover:bg-purple-50 text-xs font-semibold text-slate-900 hover:text-purple-900 flex items-center gap-2 transition-colors">
                          <Home className="w-4 h-4 text-purple-700" />
                          <span>Home Nursing Care</span>
                        </Link>
                        <Link to="/services" onClick={() => setIsSearchFocused(false)} className="p-2.5 rounded-xl bg-purple-50/60 hover:bg-purple-100 text-xs font-semibold text-purple-900 flex items-center gap-2 transition-colors">
                          <Dna className="w-4 h-4 text-purple-700" />
                          <span>Genetics & Genomics</span>
                        </Link>
                      </div>
                    </div>
                  )}

                </div>
              )}

              {/* POPULAR SEARCH CHIPS */}
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                <span className="text-[11px] font-semibold text-slate-400 mr-1">Popular:</span>
                {POPULAR_CHIPS.map((chip) => (
                  <button
                    key={chip.label}
                    onClick={() => {
                      setSearchQuery(chip.query);
                      setIsSearchFocused(true);
                    }}
                    className="px-2.5 py-0.5 rounded-full bg-slate-100 hover:bg-purple-50 text-slate-700 hover:text-purple-900 text-[11px] font-medium transition-colors cursor-pointer"
                  >
                    {chip.label}
                  </button>
                ))}
              </div>

            </div>

            {/* PRIMARY & SECONDARY ACTION BUTTONS (BIGGER & WIDER CTA) */}
            <div className="pt-2 space-y-1.5">
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                
                {/* PRIMARY CTA: Upload Prescription (Bigger & Wider) */}
                <button
                  onClick={onOpenUploadModal}
                  className="w-full sm:w-auto px-7 py-3 rounded-xl bg-purple-700 hover:bg-purple-800 text-white font-extrabold text-sm sm:text-base shadow-lg shadow-purple-700/25 transition-all flex items-center justify-center gap-3 touch-target active:scale-95 cursor-pointer"
                >
                  <Upload className="w-5 h-5 text-purple-200" />
                  <span>Upload Prescription</span>
                  <ArrowRight className="w-4.5 h-4.5 text-purple-200" />
                </button>

                {/* SECONDARY CTA: Explore Services */}
                <Link
                  to="/services"
                  className="w-full sm:w-auto px-6 py-3 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-800 font-bold text-sm shadow-2xs transition-all flex items-center justify-center gap-2 touch-target active:scale-95"
                >
                  <span>Explore Services</span>
                  <ChevronRight className="w-4 h-4 text-slate-400" />
                </Link>

              </div>

              {/* MICROCOPY UNDER PRIMARY CTA */}
              <div className="text-[11px] text-slate-500 font-medium text-center sm:text-left pl-0.5">
                ✓ No account required • Private &amp; secure
              </div>
            </div>

          </div>

          {/* RIGHT COLUMN: OFFER STRIP + AUTO-SLIDING PROMO BANNER CAROUSEL (3s) */}
          <div
            className="lg:col-span-6 relative space-y-2.5"
            onMouseEnter={() => setIsSliderPaused(true)}
            onMouseLeave={() => setIsSliderPaused(false)}
          >
            {/* OFFER STRIP ON TOP OF SLIDER */}
            <div className="bg-gradient-to-r from-slate-900 via-purple-950 to-slate-900 text-white py-2 px-3.5 rounded-xl shadow-xs border border-purple-800/40 flex flex-wrap items-center justify-between gap-2 text-[11px] sm:text-xs font-medium">
              <div className="flex items-center gap-1.5">
                <span className="bg-amber-400 text-slate-950 font-black px-2 py-0.5 rounded text-[10px] uppercase tracking-wider shrink-0">
                  OFFER
                </span>
                <span className="font-extrabold text-amber-300">Upto 70% off</span>
                <span className="text-slate-300">on select services.</span>
              </div>

              <button
                type="button"
                onClick={() => openWhatsApp("Hello Health Express, I would like to connect with my Care Manager today for the up to 70% discount offer.")}
                className="text-amber-300 hover:text-white font-bold underline transition-colors cursor-pointer inline-flex items-center gap-1 active:scale-95"
              >
                <span>Connect with Care Manager</span>
                <span>→</span>
              </button>
            </div>

            <div className="relative overflow-hidden rounded-2xl border border-purple-100/90 bg-white shadow-lg shadow-purple-900/10">
              <div
                className="flex transition-transform duration-500 ease-out"
                style={{ transform: `translateX(-${activeSlide * 100}%)` }}
              >
                {HERO_SLIDES.map((slide) => (
                  <Link
                    key={slide.src}
                    to={slide.href}
                    className="w-full shrink-0 block aspect-[16/9] bg-slate-50"
                  >
                    <img
                      src={slide.src}
                      alt={slide.alt}
                      className="w-full h-full object-cover"
                    />
                  </Link>
                ))}
              </div>

              {/* Previous / Next Controls (hidden on mobile to avoid covering banner copy) */}
              <button
                type="button"
                aria-label="Previous slide"
                onClick={() =>
                  setActiveSlide((prev) => (prev - 1 + HERO_SLIDES.length) % HERO_SLIDES.length)
                }
                className="hidden sm:flex absolute left-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white/90 hover:bg-white text-slate-700 shadow-md items-center justify-center transition cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                aria-label="Next slide"
                onClick={() => setActiveSlide((prev) => (prev + 1) % HERO_SLIDES.length)}
                className="hidden sm:flex absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white/90 hover:bg-white text-slate-700 shadow-md items-center justify-center transition cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {/* Pagination Dots */}
            <div className="flex items-center justify-center gap-2 mt-2.5">
              {HERO_SLIDES.map((slide, idx) => (
                <button
                  key={slide.src}
                  type="button"
                  aria-label={`Go to slide ${idx + 1}`}
                  onClick={() => setActiveSlide(idx)}
                  className={`h-2 rounded-full transition-all cursor-pointer ${
                    activeSlide === idx
                      ? 'w-5 bg-purple-700'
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



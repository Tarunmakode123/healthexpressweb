import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Dna,
  SlidersHorizontal,
  ShieldCheck,
  Home,
  Lock,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Search,
  Clock,
  TestTube2,
  ShoppingBag,
  ArrowRight,
  FileText,
  Sparkles,
  CheckCircle2,
  FlaskConical,
  Stethoscope,
  Activity
} from 'lucide-react';
import { ALL_SERVICES } from '../../data/services';
import { fetchServices } from '../../services/catalogService';
import { useCart } from '../../context/CartContext';

const GENOMICS_FAQS = [
  {
    q: 'What is the difference between genetic testing and epigenetic testing?',
    a: 'Genetic testing looks at your fixed DNA sequence—the traits and health predispositions you inherited from your parents that never change. Epigenetic testing measures reversible chemical tags (like DNA methylation) on top of your DNA that change based on your lifestyle, stress, diet, and aging.'
  },
  {
    q: 'Can I change my epigenetic results?',
    a: 'Yes. Unlike your core genetic code, epigenetic markers are dynamic. Targeted improvements in nutrition, exercise, sleep quality, and stress management can positively shift your DNA methylation patterns and lower your biological age over time.'
  },
  {
    q: 'How is the sample collected?',
    a: 'Depending on the panel you select, testing requires either a simple, painless cheek swab/saliva sample or a standard venous blood draw collected conveniently at your home by a trained technician.'
  },
  {
    q: 'How long does it take to receive my genomic report?',
    a: 'Because genomic sequencing and methylation profiling require advanced laboratory processing, comprehensive digital reports are typically ready within 1 to 4 weeks after your sample reaches the lab, based on the tests you have chosen.'
  },
  {
    q: 'Will a genetic test diagnose a disease?',
    a: 'Predictive and wellness genomic tests identify your risk factors, carrier status, and biological tendencies—they do not diagnose active disease. If a clinical risk is detected, our specialists guide you on follow-up diagnostic screenings.'
  },
  {
    q: 'Should I choose Whole Exome Sequencing (WES) or Whole Genome Sequencing (WGS)?',
    a: 'Whole Exome Sequencing analyzes the ~1–2% of your DNA that codes for proteins (where most known inherited conditions originate), making it a targeted clinical choice. Whole Genome Sequencing maps nearly 100% of your DNA—including non-coding regulatory regions—for the most comprehensive lifelong genetic record.'
  },
  {
    q: 'How is Epigenetics different from Genetic Wellness or Foundational Testing?',
    a: 'Genetic Wellness and Foundational tests look at your fixed DNA sequence that never changes. Epigenetics analyzes reversible DNA methylation tags that shift based on your diet, stress, sleep, and environment, allowing you to track your biological age over time.'
  },
  {
    q: 'What is Pharmacogenomics testing used for?',
    a: 'Pharmacogenomics examines how specific genes influence the way your liver and body metabolize medications. Your doctor can use these results to personalize drug selection and dosing.'
  }
];

const CATEGORY_META = {
  'Wellness & Lifestyle Genetics': {
    tagline: 'Nutrition, fitness, sleep & longevity traits',
    accent: 'from-purple-50 to-indigo-50 border-purple-200 text-purple-900'
  },
  Epigenetics: {
    tagline: 'Biological age & DNA methylation tracking',
    accent: 'from-emerald-50 to-teal-50 border-emerald-200 text-emerald-900'
  },
  'Pharmacogenomics (Drug Safety)': {
    tagline: 'Personalize drug response & dosing safety',
    accent: 'from-sky-50 to-cyan-50 border-sky-200 text-sky-900'
  },
  'Clinical & Comprehensive Sequencing': {
    tagline: 'Whole genome, exome & chromosomal depth',
    accent: 'from-violet-50 to-purple-50 border-violet-200 text-violet-900'
  },
  'Cardiac & Metabolic Health': {
    tagline: 'Inherited heart, lipid & metabolic risk',
    accent: 'from-rose-50 to-pink-50 border-rose-200 text-rose-900'
  },
  'Oncology & Hematology': {
    tagline: 'Hereditary cancer & blood-gene screening',
    accent: 'from-amber-50 to-orange-50 border-amber-200 text-amber-900'
  },
  'Rare, Neurological & Carrier Genetics': {
    tagline: 'Carrier status & rare inherited variants',
    accent: 'from-slate-50 to-slate-100 border-slate-200 text-slate-900'
  }
};

export default function GenomicsPage() {
  const navigate = useNavigate();
  const { addToCart } = useCart();

  const categorySliderRef = useRef(null);
  const catalogSectionRef = useRef(null);
  const comparisonSectionRef = useRef(null);

  const [selectedCategory, setSelectedCategory] = useState('all');
  const [itemTypeTab, setItemTypeTab] = useState('all'); // 'panels' | 'individual' | 'all'
  const [searchQuery, setSearchQuery] = useState('');
  const [visibleCount, setVisibleCount] = useState(24);
  const [openFaqIdx, setOpenFaqIdx] = useState(0);

  const [genomicsServices, setGenomicsServices] = useState(() =>
    ALL_SERVICES.filter((s) => s.category_id === 'genetics')
  );

  useEffect(() => {
    let active = true;
    fetchServices({ category: 'genetics', pageSize: 250 })
      .then((res) => {
        if (active && Array.isArray(res?.services) && res.services.length > 0) {
          setGenomicsServices(res.services);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const assignedCategories = useMemo(() => {
    const counts = {};
    genomicsServices.forEach((s) => {
      const sub = s.subcategory || 'Genomics';
      counts[sub] = (counts[sub] || 0) + 1;
    });
    return Object.entries(counts)
      .map(([name, count]) => ({
        name,
        count,
        ...(CATEGORY_META[name] || {
          tagline: 'Targeted genomic insights',
          accent: 'from-purple-50 to-slate-50 border-purple-200 text-purple-900'
        })
      }))
      .sort((a, b) => b.count - a.count);
  }, [genomicsServices]);

  const panelCount = useMemo(
    () => genomicsServices.filter((s) => (s.item_type || '').toLowerCase() === 'panel').length,
    [genomicsServices]
  );

  const individualCount = genomicsServices.length - panelCount;

  const filteredServices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return genomicsServices.filter((s) => {
      const isPanel = (s.item_type || '').toLowerCase() === 'panel';
      if (itemTypeTab === 'panels' && !isPanel) return false;
      if (itemTypeTab === 'individual' && isPanel) return false;
      if (selectedCategory !== 'all' && s.subcategory !== selectedCategory) return false;
      if (q) {
        const hay = `${s.name || ''} ${s.card_summary || ''} ${s.subcategory || ''} ${s.card_badge || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [genomicsServices, itemTypeTab, selectedCategory, searchQuery]);

  const displayedServices = filteredServices.slice(0, visibleCount);

  const scrollSlider = (dir) => {
    if (!categorySliderRef.current) return;
    categorySliderRef.current.scrollBy({ left: dir * 320, behavior: 'smooth' });
  };

  const handleCategoryCardClick = (catName) => {
    setSelectedCategory(catName);
    if (catName !== 'all') {
      setItemTypeTab('all');
    }
    setVisibleCount(24);
    catalogSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const faqSchema = useMemo(
    () => ({
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: GENOMICS_FAQS.map((item) => ({
        '@type': 'Question',
        name: item.q,
        acceptedAnswer: {
          '@type': 'Answer',
          text: item.a
        }
      }))
    }),
    []
  );

  return (
    <div className="min-h-screen bg-[#FFFFFF] text-slate-900 font-sans text-left pb-16">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }}
      />

      {/* SECTION 1: HERO BANNER (Compact Above-the-Fold) */}
      <section className="relative overflow-hidden bg-gradient-to-br from-slate-950 via-purple-950 to-indigo-950 text-white pt-6 pb-7 sm:pt-8 sm:pb-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
          <div className="max-w-4xl space-y-3">
            <span className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-purple-500/20 border border-purple-400/30 text-purple-200 text-[10px] font-medium tracking-widest uppercase">
              <Dna className="w-3 h-3 text-emerald-300" />
              <span>CLINICAL GENOMICS &amp; EPIGENETICS</span>
            </span>

            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-semibold tracking-tight leading-tight text-white">
              Decode Your Blueprint. Shape Your Future Health.
            </h1>

            <p className="text-xs sm:text-sm text-slate-200 leading-relaxed max-w-3xl">
              Go beyond standard checkups with comprehensive genetic and epigenetic testing. Understand your inherited DNA risks, optimize how your body processes medications, and measure how your lifestyle impacts your biological age—all from the comfort of home.
            </p>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => catalogSectionRef.current?.scrollIntoView({ behavior: 'smooth' })}
                className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-medium text-xs sm:text-sm shadow-lg transition-all cursor-pointer inline-flex items-center gap-2"
              >
                <span>Explore Testing Panels</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => comparisonSectionRef.current?.scrollIntoView({ behavior: 'smooth' })}
                className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/20 text-white font-bold text-xs sm:text-sm transition-all cursor-pointer"
              >
                Genetic vs. Epigenetic: What’s the Difference?
              </button>
            </div>

            {/* Compact Trust Strip */}
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-3 border-t border-white/10 text-xs font-semibold text-slate-100">
              <div className="flex items-center gap-2">
                <Dna className="w-4 h-4 text-emerald-300 shrink-0" />
                <span>NABL Certified Labs</span>
              </div>
              <div className="flex items-center gap-2">
                <Home className="w-4 h-4 text-emerald-300 shrink-0" />
                <span>Free Doorstep Sample Collection</span>
              </div>
              <div className="flex items-center gap-2">
                <Lock className="w-4 h-4 text-emerald-300 shrink-0" />
                <span>100% Encrypted &amp; Private Data</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 2: ASSIGNED WEBSITE CATEGORIES (SLIDING) + TEST PANELS CATALOG */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 space-y-8">
        {/* 2.1 Sliding Assigned Website Categories */}
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="text-xl sm:text-2xl font-semibold text-slate-900">
                Explore by Genomic Category
              </h2>
              <p className="text-xs sm:text-sm text-slate-500">
                Click any category card to filter the tests below.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => scrollSlider(-1)}
                aria-label="Scroll categories left"
                className="p-2 rounded-xl bg-white border border-slate-200 hover:border-purple-300 text-slate-700 shadow-2xs cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => scrollSlider(1)}
                aria-label="Scroll categories right"
                className="p-2 rounded-xl bg-white border border-slate-200 hover:border-purple-300 text-slate-700 shadow-2xs cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div
            ref={categorySliderRef}
            className="flex gap-3.5 overflow-x-auto pb-2 snap-x snap-mandatory scroll-smooth"
          >
            <button
              type="button"
              onClick={() => handleCategoryCardClick('all')}
              className={`snap-start shrink-0 w-56 p-4 rounded-2xl border text-left transition-all cursor-pointer ${
                selectedCategory === 'all'
                  ? 'bg-purple-700 text-white border-purple-700 shadow-md'
                  : 'bg-white text-slate-900 border-slate-200 hover:border-purple-300'
              }`}
            >
              <div className="text-xs font-medium uppercase tracking-wider opacity-80">
                All Categories
              </div>
              <div className="text-base font-semibold mt-1">Complete Genomics</div>
              <div className="text-xs mt-2 opacity-85 font-semibold">
                {genomicsServices.length} Panels &amp; Tests
              </div>
            </button>

            {assignedCategories.map((cat) => {
              const isSelected = selectedCategory === cat.name;
              return (
                <button
                  key={cat.name}
                  type="button"
                  onClick={() => handleCategoryCardClick(cat.name)}
                  className={`snap-start shrink-0 w-64 p-4 rounded-2xl border text-left transition-all cursor-pointer bg-gradient-to-br ${
                    isSelected
                      ? 'ring-2 ring-purple-600 border-purple-600 shadow-md ' + cat.accent
                      : cat.accent + ' hover:shadow-sm'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium uppercase tracking-wider opacity-75">
                      {cat.count} Tests
                    </span>
                    <Dna className="w-4 h-4 opacity-70 shrink-0" />
                  </div>
                  <div className="text-sm font-semibold mt-1.5 line-clamp-1">{cat.name}</div>
                  <div className="text-xs mt-1 opacity-80 line-clamp-1">{cat.tagline}</div>
                </button>
              );
            })}
          </div>
        </div>

        {/* 2.2 Test Panels & Individual Tests Catalog */}
        <div ref={catalogSectionRef} className="space-y-5 pt-2 scroll-mt-20">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <h2 className="text-2xl sm:text-3xl font-semibold text-slate-900">
                Choose Your Genomic Panel
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 mt-1">
                Actionable, science-backed DNA and methylation insights tailored to your health goals.
              </p>
            </div>

            {/* Search Input */}
            <div className="relative w-full md:w-80">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setVisibleCount(24);
                }}
                placeholder="Search panels, genes, or traits..."
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white border border-slate-200 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-purple-600"
              />
            </div>
          </div>

          {/* Interactive Filter Tab Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-2.5 rounded-2xl border border-slate-200 shadow-2xs">
            <div className="flex flex-wrap items-center gap-2">
              {panelCount > 0 && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setItemTypeTab('panels');
                      setVisibleCount(24);
                    }}
                    className={`px-4 py-2 rounded-xl text-xs font-medium transition-all cursor-pointer ${
                      itemTypeTab === 'panels'
                        ? 'bg-purple-700 text-white shadow-xs'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    Featured Panels ({panelCount})
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setItemTypeTab('individual');
                      setVisibleCount(24);
                    }}
                    className={`px-4 py-2 rounded-xl text-xs font-medium transition-all cursor-pointer ${
                      itemTypeTab === 'individual'
                        ? 'bg-purple-700 text-white shadow-xs'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    Individual Tests ({individualCount})
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={() => {
                  setItemTypeTab('all');
                  setVisibleCount(24);
                }}
                className={`px-4 py-2 rounded-xl text-xs font-medium transition-all cursor-pointer ${
                  itemTypeTab === 'all'
                    ? 'bg-purple-700 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                All Genomics ({genomicsServices.length})
              </button>
            </div>

            <div className="flex items-center gap-2 text-xs text-slate-500 px-2">
              {selectedCategory !== 'all' && (
                <button
                  type="button"
                  onClick={() => setSelectedCategory('all')}
                  className="px-2.5 py-1 rounded-lg bg-purple-50 text-purple-800 border border-purple-200 font-bold hover:bg-purple-100 cursor-pointer"
                >
                  {selectedCategory} ✕
                </button>
              )}
              <span className="font-semibold">
                Showing {displayedServices.length} of {filteredServices.length}
              </span>
            </div>
          </div>

          {/* Product Cards Grid */}
          {displayedServices.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-3">
              <p className="text-sm font-bold text-slate-700">
                No genomic panels or tests matched your filter.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory('all');
                  setItemTypeTab('all');
                  setSearchQuery('');
                }}
                className="px-4 py-2 rounded-xl bg-purple-700 text-white text-xs font-bold cursor-pointer"
              >
                Reset Filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {displayedServices.map((service) => {
                const selling = Number(service.selling_price || service.discount_price || service.mrp || 0);
                const mrp = Number(service.mrp || service.price || selling);
                const hasDiscount = mrp > selling && selling > 0;
                const rawOneLiner = (
                  service.card_summary ||
                  service.description ||
                  'Clinical-grade genomic testing with actionable digital reporting'
                ).replace(/\s+/g, ' ').replace(/[.…]+$/, '').trim();
                const oneLiner = rawOneLiner.length <= 88
                  ? rawOneLiner
                  : rawOneLiner.slice(0, 88).replace(/\s+\S*$/, '').trimEnd();

                return (
                  <div
                    key={service.id || service.slug}
                    onClick={() => navigate(`/services/${service.slug}`)}
                    className="bg-white rounded-2xl border border-slate-200/90 hover:border-purple-500 hover:bg-purple-50/25 hover:shadow-md hover:shadow-purple-900/10 hover:-translate-y-0.5 p-5 transition-all duration-150 flex flex-col justify-between cursor-pointer group"
                  >
                    <div className="space-y-3 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="px-2.5 py-0.5 rounded-full bg-purple-50 text-purple-800 border border-purple-200 text-[10px] font-medium uppercase tracking-wider">
                          {service.card_badge || service.item_type || 'Genomics'}
                        </span>
                        <span className="text-[11px] font-semibold text-slate-400 truncate">
                          {service.subcategory}
                        </span>
                      </div>

                      <h3 className="text-[15px] font-bold text-slate-900 group-hover:text-purple-800 transition-colors leading-snug line-clamp-2 min-h-[2.625rem]">
                        {service.name}
                      </h3>

                      <div className="space-y-0.5">
                        <p className="text-xs text-slate-600 leading-relaxed line-clamp-2 min-h-[2.4375rem]">
                          {oneLiner}
                        </p>
                        <span className="inline-block text-[11px] font-semibold text-purple-800 group-hover:underline">
                          see more
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600 pt-1">
                        <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-50 border border-slate-200/80">
                          <TestTube2 className="w-3 h-3 text-purple-700" />
                          <span>{service.specimen_type || 'Saliva / Blood'}</span>
                        </span>
                        <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-50 border border-slate-200/80">
                          <Clock className="w-3 h-3 text-purple-700" />
                          <span>{service.turnaround_time || '1–4 Weeks'}</span>
                        </span>
                      </div>
                    </div>

                    <div className="pt-4 mt-auto border-t border-slate-100 flex items-center justify-between gap-3">
                      <div>
                        <div className="flex items-baseline gap-2">
                          <span className="text-base sm:text-[17px] font-semibold text-slate-900">
                            ₹{selling.toLocaleString('en-IN')}
                          </span>
                          {hasDiscount && (
                            <span className="text-xs text-slate-400 line-through">
                              ₹{mrp.toLocaleString('en-IN')}
                            </span>
                          )}
                        </div>
                        {service.discount_percentage && (
                          <span className="text-[10px] font-medium text-emerald-700">
                            Save {service.discount_percentage}
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          addToCart({ ...service, price: selling });
                        }}
                        className="px-4 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 text-white font-medium text-xs inline-flex items-center gap-1.5 shadow-xs cursor-pointer shrink-0"
                      >
                        <ShoppingBag className="w-3.5 h-3.5" />
                        <span>Book Now</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {visibleCount < filteredServices.length && (
            <div className="text-center pt-2">
              <button
                type="button"
                onClick={() => setVisibleCount((prev) => prev + 24)}
                className="px-6 py-2.5 rounded-xl bg-white border border-purple-300 hover:bg-purple-50 text-purple-900 font-medium text-xs shadow-2xs cursor-pointer"
              >
                Load More ({filteredServices.length - visibleCount} remaining)
              </button>
            </div>
          )}
        </div>
      </section>

      {/* SECTION 3: EDUCATIONAL COMPARISON ("TWO LAYERS OF YOUR HEALTH STORY") */}
      <section
        ref={comparisonSectionRef}
        className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-14 scroll-mt-20"
      >
        <div className="text-center max-w-2xl mx-auto space-y-2 mb-8">
          <h2 className="text-2xl sm:text-3xl font-semibold text-slate-900">
            Two Layers of Your Health Story
          </h2>
          <p className="text-xs sm:text-sm text-slate-600">
            Your DNA isn't just what you were born with—it’s also how your genes respond to your environment every day.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Column 1: Genetic Testing */}
          <div className="bg-white rounded-2xl border border-purple-200 p-6 sm:p-7 shadow-xs space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-purple-100 text-purple-800 flex items-center justify-center shrink-0">
                <Dna className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-lg font-semibold text-slate-900">
                  Genetic Testing (Your Hardware)
                </h3>
                <p className="text-xs font-bold text-purple-700">What you inherited.</p>
              </div>
            </div>

            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              Examines your permanent DNA sequence to uncover inherited health risks, carrier status, nutrient metabolism, and drug sensitivities (pharmacogenomics).
            </p>

            <div className="pt-3 border-t border-slate-100 space-y-2 text-xs">
              <div>
                <span className="font-medium text-slate-900">Best For: </span>
                <span className="text-slate-600">
                  Lifelong preventive planning, family health insights, and personalized nutrition or medication matching.
                </span>
              </div>
              <div>
                <span className="font-medium text-slate-900">Frequency: </span>
                <span className="text-purple-800 font-bold">Once in a lifetime.</span>
              </div>
            </div>
          </div>

          {/* Column 2: Epigenetic Testing */}
          <div className="bg-white rounded-2xl border border-emerald-200 p-6 sm:p-7 shadow-xs space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
                <SlidersHorizontal className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-lg font-semibold text-slate-900">
                  Epigenetic Testing (Your Software)
                </h3>
                <p className="text-xs font-bold text-emerald-700">
                  How you are aging and adapting.
                </p>
              </div>
            </div>

            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              Measures chemical markers (DNA methylation) that turn genes &ldquo;on&rdquo; or &ldquo;off&rdquo; based on your diet, stress, sleep, and environment.
            </p>

            <div className="pt-3 border-t border-slate-100 space-y-2 text-xs">
              <div>
                <span className="font-medium text-slate-900">Best For: </span>
                <span className="text-slate-600">
                  Tracking biological age, measuring cellular inflammation, and seeing if your lifestyle changes are actually working.
                </span>
              </div>
              <div>
                <span className="font-medium text-slate-900">Frequency: </span>
                <span className="text-emerald-800 font-bold">
                  Every 6 to 12 months to track progress.
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 4: HOW IT WORKS */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-14">
        <div className="text-center max-w-2xl mx-auto space-y-2 mb-8">
          <h2 className="text-2xl sm:text-3xl font-semibold text-slate-900">
            From Sample to Actionable Insights in 4 Simple Steps
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            {
              step: '1',
              icon: Sparkles,
              title: 'Order Your Panel Online',
              desc: 'Select the genetic or epigenetic test that fits your goals and schedule your preferred time slot.'
            },
            {
              step: '2',
              icon: Home,
              title: 'Painless Doorstep Collection',
              desc: 'A certified phlebotomist or kit courier arrives at your doorstep for a quick, hygienic saliva swab or blood draw.'
            },
            {
              step: '3',
              icon: FlaskConical,
              title: 'Clinical Lab Sequencing',
              desc: 'Your sample is analyzed in accredited genomic laboratories using next-generation sequencing and methylation arrays.'
            },
            {
              step: '4',
              icon: Stethoscope,
              title: 'Digital Report & Doctor Consult',
              desc: 'Access your easy-to-read interactive report online and review your results with a genetic counselor or preventive care specialist.'
            }
          ].map((item) => {
            const StepIcon = item.icon;
            return (
              <div
                key={item.step}
                className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="w-8 h-8 rounded-full bg-purple-700 text-white text-xs font-semibold flex items-center justify-center">
                    {item.step}
                  </span>
                  <StepIcon className="w-5 h-5 text-purple-700" />
                </div>
                <h3 className="text-sm font-medium text-slate-900">{item.title}</h3>
                <p className="text-xs text-slate-600 leading-relaxed">{item.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* SECTION 5: CLINICAL CREDIBILITY & PRIVACY GUARANTEE */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-14">
        <div className="rounded-3xl bg-slate-900 text-white p-7 sm:p-10 space-y-6">
          <div className="max-w-2xl space-y-2">
            <h2 className="text-2xl sm:text-3xl font-semibold">
              Clinical-Grade Science. Bank-Grade Privacy.
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div className="p-5 rounded-2xl bg-white/5 border border-white/10 space-y-2">
              <Lock className="w-5 h-5 text-emerald-400" />
              <h3 className="text-sm font-medium">Zero Third-Party Data Sharing</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Your genetic code belongs strictly to you. We never sell, rent, or share your raw DNA or epigenetic data with insurers, employers, or third parties.
              </p>
            </div>

            <div className="p-5 rounded-2xl bg-white/5 border border-white/10 space-y-2">
              <CheckCircle2 className="w-5 h-5 text-emerald-400" />
              <h3 className="text-sm font-medium">Evidence-Based Reporting</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Every insight in your report is backed by peer-reviewed clinical studies—no vague horoscopes or unverified claims.
              </p>
            </div>

            <div className="p-5 rounded-2xl bg-white/5 border border-white/10 space-y-2">
              <FileText className="w-5 h-5 text-emerald-400" />
              <h3 className="text-sm font-medium">Doctor-Ready Summaries</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Download clear, clinical summaries you can share directly with your physician to guide real-world treatments and screenings.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 6: FAQ */}
      <section className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 pt-14 space-y-5">
        <div className="text-center space-y-2">
          <h2 className="text-2xl sm:text-3xl font-semibold text-slate-900">
            Frequently Asked Questions About Genomic Testing
          </h2>
        </div>

        <div className="space-y-2.5">
          {GENOMICS_FAQS.map((item, idx) => {
            const isOpen = openFaqIdx === idx;
            return (
              <div
                key={item.q}
                className="bg-white rounded-2xl border border-slate-200 overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => setOpenFaqIdx(isOpen ? -1 : idx)}
                  className="w-full px-5 py-4 flex items-center justify-between gap-4 text-left font-bold text-xs sm:text-sm text-slate-900 hover:bg-slate-50 cursor-pointer"
                >
                  <span>{item.q}</span>
                  {isOpen ? (
                    <ChevronUp className="w-4 h-4 text-purple-700 shrink-0" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                  )}
                </button>
                {isOpen && (
                  <div className="px-5 pb-4 text-xs sm:text-sm text-slate-600 leading-relaxed border-t border-slate-100 pt-3">
                    {item.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* SECTION 7: BOTTOM CONVERSION CTA BANNER */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-14">
        <div className="rounded-3xl bg-gradient-to-r from-purple-700 to-indigo-800 text-white p-8 sm:p-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 shadow-lg">
          <div className="space-y-2 max-w-2xl">
            <h2 className="text-2xl sm:text-3xl font-semibold">
              Ready to Look Inside Your DNA?
            </h2>
            <p className="text-xs sm:text-sm text-purple-100">
              Take the guesswork out of preventive health with personalized genetic and epigenetic testing.
            </p>
          </div>

          <button
            type="button"
            onClick={() => comparisonSectionRef.current?.scrollIntoView({ behavior: 'smooth' })}
            className="px-6 py-3.5 rounded-xl bg-white text-purple-900 hover:bg-purple-50 font-medium text-xs sm:text-sm shadow-md cursor-pointer shrink-0 inline-flex items-center gap-2"
          >
            <Activity className="w-4 h-4" />
            <span>Compare All Genomic Tests</span>
          </button>
        </div>
      </section>
    </div>
  );
}

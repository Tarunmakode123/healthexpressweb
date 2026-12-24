import React, { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { HEALTH_ARTICLES, ARTICLE_CATEGORIES } from '../data/articles';
import { 
  Search, Clock, ArrowRight, BookOpen, ShieldCheck, 
  CheckCircle2, ChevronDown, ChevronUp, MessageSquare, Upload, Zap, Activity, X
} from 'lucide-react';
import { openWhatsApp, DEFAULT_MESSAGES } from '../utils/whatsapp';
import {
  LibraryAllIcon,
  LibraryDiagnosticsIcon,
  LibraryPreventiveIcon,
  LibraryWellnessIcon,
  LibraryPatientGuideIcon,
  ArticleTopicIcon,
  DoctorApprovedSealIcon,
  FeaturedGuideStarIcon,
  MedicalReportConsultIcon
} from '../components/common/LibraryIcons';

import DiscountHeroBanner from '../components/common/DiscountHeroBanner';

const categoryIconMap = {
  'All': LibraryAllIcon,
  'Diagnostics': LibraryDiagnosticsIcon,
  'Preventive Health': LibraryPreventiveIcon,
  'Wellness & Screening': LibraryWellnessIcon,
  'Patient Guide': LibraryPatientGuideIcon,
};

const CATEGORY_CARD_THEMES = {
  'Blood & Lab': 'from-purple-50 via-fuchsia-50/70 to-indigo-50 border-purple-100',
  'Diagnostics': 'from-purple-50 via-violet-50 to-indigo-50 border-purple-100',
  'Diabetes & Thyroid': 'from-teal-50 via-emerald-50/60 to-cyan-50 border-teal-100',
  'Preventive & Nutrition': 'from-emerald-50 via-lime-50/60 to-teal-50 border-emerald-100',
  'Preventive Health': 'from-emerald-50 via-teal-50/60 to-sky-50 border-emerald-100',
  'Heart & Vascular': 'from-rose-50 via-pink-50/60 to-purple-50 border-rose-100',
  'Imaging & Scans': 'from-sky-50 via-blue-50/70 to-indigo-50 border-sky-100',
  "Women's & Fertility": 'from-pink-50 via-rose-50/60 to-purple-50 border-pink-100',
  'Infectious & Fever': 'from-amber-50 via-orange-50/60 to-yellow-50 border-amber-100',
  'Digestive & Liver': 'from-orange-50 via-amber-50/60 to-rose-50 border-orange-100',
  'Kidney & Urinary': 'from-cyan-50 via-sky-50/70 to-teal-50 border-cyan-100',
  'Genetics & Oncology': 'from-indigo-50 via-purple-50/70 to-slate-50 border-indigo-100',
  'Wellness & Screening': 'from-teal-50 via-sky-50/60 to-purple-50 border-teal-100',
  'Patient Guide': 'from-slate-50 via-purple-50/50 to-indigo-50 border-slate-200',
};

export default function HealthLibraryPage({ onOpenUploadModal }) {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [expandedTakeawayId, setExpandedTakeawayId] = useState(null);
  const [visibleCount, setVisibleCount] = useState(20);

  const categories = ARTICLE_CATEGORIES;

  const toggleTakeaways = (e, id) => {
    e.preventDefault();
    e.stopPropagation();
    setExpandedTakeawayId(prev => (prev === id ? null : id));
  };

  const featuredArticle = HEALTH_ARTICLES.find(a => a.isFeatured) || HEALTH_ARTICLES[0];

  const filteredArticles = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return HEALTH_ARTICLES.filter(article => {
      const matchesCategory = selectedCategory === 'All' || article.category === selectedCategory;
      if (!matchesCategory) return false;
      if (!q) return true;
      return (
        article.title?.toLowerCase().includes(q) ||
        article.summary?.toLowerCase().includes(q) ||
        article.category?.toLowerCase().includes(q) ||
        article.cluster?.toLowerCase().includes(q) ||
        article.primaryKeyword?.toLowerCase().includes(q) ||
        (article.tags && article.tags.some(t => t.toLowerCase().includes(q))) ||
        (article.keyTakeaways && article.keyTakeaways.some(k => k.toLowerCase().includes(q)))
      );
    });
  }, [searchTerm, selectedCategory]);

  const visibleArticles = filteredArticles.slice(0, visibleCount);

  return (
    <div className="min-h-screen bg-[#FFFFFF] pb-20 relative text-left font-sans">
      
      {/* 1. COMPACT PROMINENT SEARCH + UPLOAD PRESCRIPTION BAR */}
      <div className="bg-purple-50/60 border-b border-purple-200/70 py-3.5">
        <div className="max-w-[1520px] mx-auto px-3 sm:px-5 lg:px-6 flex flex-col lg:flex-row lg:items-center gap-3">
          <h1 className="text-lg sm:text-xl font-semibold text-slate-900 tracking-tight shrink-0">
            Health Library
          </h1>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-1">
            <div className="relative flex items-center flex-1 bg-white border-2 border-purple-300 hover:border-purple-500 focus-within:border-purple-700 focus-within:ring-2 focus-within:ring-purple-200 transition-all shadow-xs">
              <Search className="w-4 h-4 text-purple-700 ml-3 shrink-0" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  setVisibleCount(20);
                }}
                placeholder="Search medical guides and health articles..."
                className="w-full py-2.5 pl-2.5 pr-8 text-xs sm:text-sm font-medium text-slate-900 placeholder:text-slate-400 bg-transparent outline-none"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  className="pr-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                  aria-label="Clear search"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setSearchTerm(searchTerm)}
                className="px-4 py-2.5 bg-purple-700 hover:bg-purple-800 text-white text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
              >
                <span>Search</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <span className="hidden sm:inline-block text-[11px] font-semibold uppercase tracking-wider text-slate-400 px-1 shrink-0">
              OR
            </span>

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

      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-8 relative z-10">

        {/* Category Filter Tabs */}
        <div className="bg-white p-3.5 sm:p-4 border border-slate-200 shadow-xs flex flex-wrap items-center gap-2">
          {categories.map((cat) => {
            const CatIcon = categoryIconMap[cat];
            return (
              <button
                key={cat}
                onClick={() => {
                  setSelectedCategory(cat);
                  setVisibleCount(20);
                }}
                className={`px-4 py-2 text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 border ${
                  selectedCategory === cat
                    ? 'bg-purple-700 text-white border-purple-700 shadow-xs'
                    : 'bg-slate-50 hover:bg-purple-50 text-slate-700 hover:text-purple-900 border-slate-200'
                }`}
              >
                {CatIcon && <CatIcon className="w-3.5 h-3.5 shrink-0" />}
                <span>{cat}</span>
              </button>
            );
          })}
        </div>

        {/* Featured Article Spotlight (Compact Horizontal Card) */}
        {!searchTerm && selectedCategory === 'All' && featuredArticle && (
          <div className="bg-white p-4 sm:p-5 border border-slate-200 shadow-xs relative overflow-hidden group">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
              
              <div className="lg:col-span-4 relative h-44 sm:h-48 overflow-hidden bg-slate-100">
                <img
                  src={featuredArticle.image}
                  alt={featuredArticle.title}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
                />
                <div className="absolute top-2.5 left-2.5 px-2.5 py-0.5 bg-purple-700 text-white text-[10px] font-bold uppercase tracking-wider flex items-center gap-1 shadow-xs">
                  <FeaturedGuideStarIcon className="w-3 h-3" />
                  <span>Featured Guide</span>
                </div>
              </div>

              <div className="lg:col-span-8 space-y-2.5">
                <div className="flex items-center gap-3 text-[11px] font-semibold text-purple-700">
                  <span className="px-2.5 py-0.5 bg-purple-50 border border-purple-200 flex items-center gap-1.5">
                    <ArticleTopicIcon slug={featuredArticle.slug} category={featuredArticle.category} className="w-3.5 h-3.5 shrink-0" />
                    <span>{featuredArticle.category}</span>
                  </span>
                  <span className="flex items-center gap-1 text-slate-500">
                    <Clock className="w-3 h-3" />
                    {featuredArticle.readTime}
                  </span>
                </div>

                <h2 className="text-lg sm:text-xl font-bold text-slate-900 group-hover:text-purple-950 transition-colors leading-snug">
                  {featuredArticle.title}
                </h2>

                <p className="text-xs text-slate-600 leading-relaxed line-clamp-2">
                  {featuredArticle.summary}
                </p>

                {/* Key Takeaways Box */}
                <div className="p-3 bg-purple-50/60 border border-purple-100 space-y-1">
                  <div className="text-[11px] font-bold text-purple-900 flex items-center gap-1.5">
                    <Zap className="w-3 h-3 fill-purple-700 text-purple-700" />
                    <span>Quick Takeaways:</span>
                  </div>
                  <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-[11px] text-slate-700 font-medium">
                    {featuredArticle.keyTakeaways?.map((kt, idx) => (
                      <li key={idx} className="flex items-start gap-1.5">
                        <CheckCircle2 className="w-3 h-3 text-purple-600 shrink-0 mt-0.5" />
                        <span>{kt}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="pt-1 flex flex-wrap gap-2.5">
                  <Link
                    to={`/health-library/${featuredArticle.slug}`}
                    className="px-4 py-2 bg-purple-700 hover:bg-purple-800 text-white font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <span>Read Full Guide</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>

                  <button
                    onClick={() => openWhatsApp(DEFAULT_MESSAGES.service(featuredArticle.title))}
                    className="px-4 py-2 bg-white hover:bg-purple-50 border border-slate-300 text-purple-900 font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <MessageSquare className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Inquire About {featuredArticle.relatedTest}</span>
                  </button>
                </div>
              </div>

            </div>
          </div>
        )}

        {/* Articles Grid Header */}
        <div className="flex items-center justify-between text-xs font-semibold text-slate-500 border-b border-slate-200 pb-2.5">
          <span>Found <strong className="text-purple-900">{filteredArticles.length}</strong> Evidence-Informed Guides</span>
          <span className="text-emerald-700 font-semibold flex items-center gap-1.5">
            <DoctorApprovedSealIcon className="w-4 h-4 text-emerald-600" />
            <span>100% Doctor Approved</span>
          </span>
        </div>

        {/* Articles Compact Grid (Amazon-style 5-column density) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3.5 items-start">
          {visibleArticles.map((article) => {
            const isTakeawayExpanded = expandedTakeawayId === article.id;
            return (
              <div
                key={article.id}
                className="bg-white border border-slate-200 hover:border-purple-400 hover:shadow-md overflow-hidden flex flex-col justify-between group cursor-pointer transition-all duration-200"
              >
                <div>
                  
                  {/* Branded Editorial Topic Card Header (Zero Stock Photo Repetition) */}
                  <Link
                    to={`/health-library/${article.slug}`}
                    className={`relative h-28 overflow-hidden bg-gradient-to-br ${
                      CATEGORY_CARD_THEMES[article.category] || 'from-purple-50 via-slate-50 to-indigo-50 border-slate-200'
                    } border-b p-3 flex flex-col justify-between group-hover:brightness-[0.98] transition-all`}
                  >
                    <ArticleTopicIcon
                      slug={article.slug}
                      category={article.category}
                      className="absolute -right-3 -bottom-3 w-20 h-20 opacity-10 pointer-events-none group-hover:scale-110 transition-transform duration-500"
                    />

                    <div className="flex items-center justify-between gap-2 relative z-10">
                      <span className="px-2 py-0.5 bg-white/95 text-[10px] font-bold text-purple-900 shadow-2xs flex items-center gap-1 border border-purple-100">
                        <ArticleTopicIcon slug={article.slug} category={article.category} className="w-3 h-3 shrink-0" />
                        <span className="truncate max-w-[130px]">{article.category}</span>
                      </span>

                      <span className="px-1.5 py-0.5 bg-slate-900/80 text-[10px] font-medium text-white flex items-center gap-1 shrink-0">
                        <Clock className="w-2.5 h-2.5 text-purple-300" />
                        <span>{article.readTime}</span>
                      </span>
                    </div>

                    <div className="relative z-10 flex items-center gap-2 pt-1">
                      <div className="w-7 h-7 rounded-lg bg-white/90 border border-purple-200/70 flex items-center justify-center shadow-2xs shrink-0">
                        <ArticleTopicIcon slug={article.slug} category={article.category} className="w-4 h-4" />
                      </div>
                      <span className="text-[11px] font-extrabold text-slate-800 line-clamp-1">
                        {article.cluster || article.primaryKeyword || article.category}
                      </span>
                    </div>
                  </Link>

                  {/* Compact Article Content */}
                  <div className="p-3.5 space-y-2">
                    
                    <div className="flex items-center gap-1 text-[10px] text-emerald-700 font-semibold">
                      <DoctorApprovedSealIcon className="w-3 h-3 text-emerald-600 shrink-0" />
                      <span className="truncate">{article.author || 'Medical Care Board'}</span>
                    </div>

                    <Link to={`/health-library/${article.slug}`} className="block">
                      <h3 className="text-sm font-semibold text-slate-900 group-hover:text-purple-800 transition-colors leading-snug line-clamp-2">
                        {article.title}
                      </h3>
                    </Link>

                    <p className="text-[11px] text-slate-600 line-clamp-2 leading-relaxed">
                      {article.summary}
                    </p>

                    {/* Quick Takeaways Accordion */}
                    {article.keyTakeaways && (
                      <div className="pt-1">
                        <button
                          onClick={(e) => toggleTakeaways(e, article.id)}
                          className="w-full py-1 px-2.5 bg-purple-50 hover:bg-purple-100 border border-purple-100 text-purple-900 text-[10px] font-semibold flex items-center justify-between transition-colors cursor-pointer"
                        >
                          <span>⚡ Quick Takeaways</span>
                          {isTakeawayExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                        </button>

                        {isTakeawayExpanded && (
                          <div className="mt-1.5 p-2.5 bg-slate-50 border border-purple-200 space-y-1 text-left text-[10px] animate-fadeIn">
                            {article.keyTakeaways.map((kt, i) => (
                              <div key={i} className="flex items-start gap-1 text-slate-700">
                                <CheckCircle2 className="w-3 h-3 text-purple-600 shrink-0 mt-0.5" />
                                <span>{kt}</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                  </div>

                </div>

                {/* Compact Footer Action */}
                <div className="px-3.5 py-2.5 border-t border-slate-100 flex items-center justify-between">
                  <Link
                    to={`/health-library/${article.slug}`}
                    className="inline-flex items-center gap-1.5 text-xs font-extrabold text-purple-700 group-hover:text-purple-900 group-hover:translate-x-1 transition-all"
                  >
                    <span>Read Article</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>

                  <button
                    onClick={() => openWhatsApp(DEFAULT_MESSAGES.service(article.title))}
                    className="text-[11px] font-extrabold text-emerald-700 hover:text-emerald-900 flex items-center gap-1"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>Inquire</span>
                  </button>
                </div>

              </div>
            );
          })}
        </div>

        {/* Pagination / Load More */}
        {visibleCount < filteredArticles.length && (
          <div className="flex flex-col items-center gap-2 pt-4">
            <p className="text-xs text-slate-500">
              Showing <strong className="text-slate-800">{visibleArticles.length}</strong> of{' '}
              <strong className="text-slate-800">{filteredArticles.length}</strong> guides
            </p>
            <button
              type="button"
              onClick={() => setVisibleCount((prev) => prev + 20)}
              className="px-6 py-2.5 bg-purple-700 hover:bg-purple-800 text-white text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-2 shadow-xs"
            >
              <span>Load More Guides</span>
              <ChevronDown className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Bottom Healthcare Assistance Banner */}
        <div className="bg-gradient-to-r from-purple-900 via-purple-950 to-slate-950 rounded-3xl p-8 md:p-12 text-white shadow-2xl flex flex-col md:flex-row items-center justify-between gap-8 text-left mt-16">
          <div className="flex items-start gap-5 max-w-xl">
            <div className="hidden sm:flex shrink-0 p-1 bg-white/10 rounded-2xl border border-purple-400/30">
              <MedicalReportConsultIcon className="w-14 h-14" />
            </div>
            <div className="space-y-3">
              <span className="text-[10px] font-black uppercase px-3 py-1 rounded-full bg-emerald-500 text-slate-950 inline-flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3 text-slate-950" />
                Personalized Medical Guidance
              </span>
              <h3 className="text-2xl sm:text-3xl font-extrabold text-white">
                Have questions about your diagnostic report?
              </h3>
              <p className="text-xs sm:text-sm text-purple-200 leading-relaxed">
                Upload your lab report or prescription to have our certified care managers assist you with next steps and doctor consultation.
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 w-full md:w-auto shrink-0">
            <button
              onClick={() => openWhatsApp("Hello Health Express, I have questions regarding a lab test report / prescription.")}
              className="px-8 py-4 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs sm:text-sm shadow-xl flex items-center justify-center gap-2 transition-all hover:scale-105"
            >
              <MessageSquare className="w-4 h-4 text-slate-950" />
              <span>Ask Care Manager on WhatsApp</span>
            </button>
          </div>
        </div>

      </div>
    </div>
  );
}

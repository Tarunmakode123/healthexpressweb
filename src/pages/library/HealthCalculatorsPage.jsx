import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CALCULATORS,
  CALCULATOR_CATEGORIES,
} from '../../data/calculators';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ExternalLink,
  MessageSquare,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import CalculatorIcon, {
  CategoryAllToolsIcon,
  CategoryBodyFitnessIcon,
  CategoryHeartHealthIcon,
  CategoryWomensHealthIcon,
} from '../../components/common/CalculatorIcons';
import { openWhatsApp } from '../../utils/whatsapp';

const categoryIconMap = {
  all: CategoryAllToolsIcon,
  'body-fitness': CategoryBodyFitnessIcon,
  'heart-health': CategoryHeartHealthIcon,
  'womens-health': CategoryWomensHealthIcon,
};

const RESULT_BADGE_STYLES = {
  emerald: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40',
  amber: 'bg-amber-500/20 text-amber-200 border-amber-400/40',
  rose: 'bg-rose-500/20 text-rose-200 border-rose-400/40',
  purple: 'bg-purple-500/20 text-purple-200 border-purple-400/40',
};

function getInitialValues(calc) {
  const initial = {};
  if (calc?.inputs) {
    calc.inputs.forEach((input) => {
      initial[input.id] = input.default;
    });
  }
  return initial;
}

export default function HealthCalculatorsPage() {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState('all');
  const [selectedSlug, setSelectedSlug] = useState(CALCULATORS[0]?.slug || '');
  const [formValues, setFormValues] = useState(() => getInitialValues(CALCULATORS[0]));

  const nonEmptyCategories = useMemo(
    () =>
      CALCULATOR_CATEGORIES.filter((cat) =>
        CALCULATORS.some((c) => c.category === cat.id)
      ),
    []
  );

  const filteredCalculators = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return CALCULATORS.filter((calc) => {
      const matchesCat = activeCategory === 'all' || calc.category === activeCategory;
      if (!q) return matchesCat;
      const matchesSearch =
        calc.title.toLowerCase().includes(q) ||
        calc.shortDesc.toLowerCase().includes(q) ||
        calc.categoryName.toLowerCase().includes(q);
      return matchesCat && matchesSearch;
    });
  }, [activeCategory, searchQuery]);

  const activeCalc = useMemo(() => {
    const inFiltered = filteredCalculators.find((c) => c.slug === selectedSlug);
    if (inFiltered) return inFiltered;
    if (filteredCalculators.length > 0) return filteredCalculators[0];
    return CALCULATORS.find((c) => c.slug === selectedSlug) || CALCULATORS[0];
  }, [filteredCalculators, selectedSlug]);

  useEffect(() => {
    if (activeCalc) {
      setFormValues(getInitialValues(activeCalc));
    }
  }, [activeCalc?.slug]);

  const handleSelectCalculator = (slug) => {
    setSelectedSlug(slug);
  };

  const handleInputChange = (id, val) => {
    setFormValues((prev) => ({ ...prev, [id]: val }));
  };

  const handleReset = () => {
    setFormValues(getInitialValues(activeCalc));
  };

  const result = useMemo(() => {
    if (!activeCalc?.calculate) return null;
    return activeCalc.calculate(formValues);
  }, [activeCalc, formValues]);

  // Visual BMI gauge position (clamped between 14 and 38)
  const bmiGaugePercent = useMemo(() => {
    if (activeCalc?.slug !== 'bmi-calculator' || !result?.mainValue) return null;
    const val = Number(result.mainValue);
    if (Number.isNaN(val)) return null;
    const clamped = Math.min(38, Math.max(14, val));
    return Math.round(((clamped - 14) / (38 - 14)) * 100);
  }, [activeCalc?.slug, result?.mainValue]);

  const badgeClass =
    RESULT_BADGE_STYLES[result?.color] || RESULT_BADGE_STYLES.purple;

  return (
    <div className="min-h-screen bg-[#FFFFFF] pb-20 text-left">
      {/* COMPACT STUDIO HEADER */}
      <section className="bg-gradient-to-b from-purple-50/70 via-white to-slate-50/70 border-b border-slate-200/80 pt-5 pb-5">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 space-y-4">
          <div className="space-y-1.5 max-w-3xl">
            <span className="inline-flex items-center gap-1.5 px-3 py-0.5 bg-purple-100 text-purple-900 border border-purple-200 text-[10px] sm:text-[11px] font-bold uppercase tracking-widest">
              <Sparkles className="w-3 h-3 text-purple-700" />
              INTERACTIVE HEALTH CALCULATORS
            </span>
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
              Know Your Numbers — Live Clinical Studio
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 font-medium">
              Slide or type your measurements for instant, private estimates backed by CDC, WHO, AHA &amp; ACOG formulas.
            </p>
          </div>

          {/* Unified Filter Tabs + Search Toolbar */}
          <div className="bg-white border border-slate-200 p-2.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 shadow-2xs">
            {/* Category Filter Pills (Non-empty categories only) */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1 lg:pb-0 no-scrollbar">
              <button
                type="button"
                onClick={() => setActiveCategory('all')}
                className={`px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer flex items-center gap-1.5 border ${
                  activeCategory === 'all'
                    ? 'bg-purple-700 text-white border-purple-700 shadow-2xs'
                    : 'bg-slate-50 hover:bg-purple-50 text-slate-700 border-slate-200'
                }`}
              >
                <CategoryAllToolsIcon className="w-3.5 h-3.5" />
                <span>All Tools ({CALCULATORS.length})</span>
              </button>

              {nonEmptyCategories.map((cat) => {
                const count = CALCULATORS.filter((c) => c.category === cat.id).length;
                const CatIcon = categoryIconMap[cat.id];
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setActiveCategory(cat.id)}
                    className={`px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer flex items-center gap-1.5 border ${
                      activeCategory === cat.id
                        ? 'bg-purple-700 text-white border-purple-700 shadow-2xs'
                        : 'bg-slate-50 hover:bg-purple-50 text-slate-700 border-slate-200'
                    }`}
                  >
                    {CatIcon && <CatIcon className="w-3.5 h-3.5" />}
                    <span>
                      {cat.name} ({count})
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Structured Search Bar */}
            <div className="w-full lg:w-96 shrink-0">
              <div className="flex items-center bg-slate-50/60 border border-slate-300 focus-within:border-purple-600 focus-within:ring-1 focus-within:ring-purple-600">
                <Search className="w-4 h-4 text-purple-700 ml-3 shrink-0" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Find a calculator (BMI, BMR, Due Date)..."
                  className="w-full py-2 pl-2.5 pr-2 text-xs font-medium text-slate-900 placeholder:text-slate-400 bg-transparent outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                    className="px-2 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {}}
                  className="px-3.5 py-2 bg-purple-700 hover:bg-purple-800 text-white text-xs font-semibold shrink-0 cursor-pointer transition-colors"
                >
                  Search
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* INTERACTIVE 2-PANE CALCULATOR WORKSPACE */}
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pt-6">
        {filteredCalculators.length === 0 ? (
          <div className="bg-white rounded-3xl p-10 border border-slate-200 text-center space-y-3">
            <p className="text-sm font-bold text-slate-700">
              No calculators matched "{searchQuery}".
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setActiveCategory('all');
              }}
              className="px-4 py-2 rounded-xl bg-purple-700 text-white text-xs font-bold cursor-pointer"
            >
              Show All {CALCULATORS.length} Calculators
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* LEFT RAIL: TOOL SELECTOR (Mobile horizontal rail, Desktop vertical list) */}
            <aside className="lg:col-span-4 space-y-2">
              <div className="flex items-center justify-between px-1 pb-1">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                  Select Tool ({filteredCalculators.length})
                </span>
                <span className="text-[11px] font-semibold text-emerald-700 flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  100% Free
                </span>
              </div>

              <div className="flex lg:flex-col gap-2.5 overflow-x-auto lg:overflow-visible pb-2 lg:pb-0 no-scrollbar">
                {filteredCalculators.map((calc) => {
                  const isActive = activeCalc?.slug === calc.slug;
                  return (
                    <button
                      key={calc.id}
                      type="button"
                      onClick={() => handleSelectCalculator(calc.slug)}
                      className={`shrink-0 lg:shrink w-64 lg:w-full text-left p-3.5 rounded-2xl border transition-all flex items-center gap-3 cursor-pointer ${
                        isActive
                          ? 'bg-purple-950 text-white border-purple-900 shadow-md'
                          : 'bg-white hover:bg-purple-50/70 text-slate-800 border-slate-200/90 hover:border-purple-300'
                      }`}
                    >
                      <div
                        className={`w-10 h-10 rounded-xl p-1.5 flex items-center justify-center shrink-0 ${
                          isActive
                            ? 'bg-white/10 border border-purple-400/30'
                            : 'bg-purple-50 border border-purple-100'
                        }`}
                      >
                        <CalculatorIcon slug={calc.slug} className="w-7 h-7" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs sm:text-sm font-extrabold truncate">
                          {calc.title}
                        </div>
                        <div
                          className={`text-[11px] truncate ${
                            isActive ? 'text-purple-200' : 'text-slate-500'
                          }`}
                        >
                          {calc.categoryName}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </aside>

            {/* MAIN INTERACTIVE WORKSPACE */}
            {activeCalc && (
              <main className="lg:col-span-8 bg-white rounded-3xl border border-slate-200/90 shadow-sm overflow-hidden">
                {/* Active Tool Header */}
                <div className="p-5 sm:p-6 border-b border-slate-100 bg-gradient-to-r from-slate-50 via-purple-50/30 to-white flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    <div className="w-12 h-12 rounded-2xl bg-white border border-purple-200/80 p-2 flex items-center justify-center shadow-2xs shrink-0">
                      <CalculatorIcon slug={activeCalc.slug} className="w-8 h-8" />
                    </div>
                    <div>
                      <span className="text-[10px] font-black uppercase tracking-wider text-purple-700">
                        {activeCalc.categoryName}
                      </span>
                      <h2 className="text-lg sm:text-xl font-black text-slate-900">
                        {activeCalc.title}
                      </h2>
                      <p className="text-xs text-slate-600 font-medium">
                        {activeCalc.shortDesc}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleReset}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reset</span>
                    </button>
                    <Link
                      to={`/health-calculators/${activeCalc.slug}`}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-purple-50 hover:bg-purple-100 border border-purple-200 text-xs font-bold text-purple-900"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      <span>Full Guide</span>
                    </Link>
                  </div>
                </div>

                {/* Live Inputs + Live Result */}
                <div className="p-5 sm:p-6 grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
                  {/* Inputs Column */}
                  <div className="md:col-span-6 space-y-4 bg-slate-50/80 p-4 sm:p-5 rounded-2xl border border-slate-200/70">
                    <div className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                      Adjust Your Values
                    </div>

                    {activeCalc.inputs.map((input) => {
                      const val = formValues[input.id] ?? input.default;
                      return (
                        <div key={input.id} className="space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <label
                              htmlFor={`studio-input-${input.id}`}
                              className="text-xs font-bold text-slate-800"
                            >
                              {input.label}
                            </label>

                            {input.type === 'number' && (
                              <input
                                id={`studio-input-${input.id}`}
                                type="number"
                                min={input.min}
                                max={input.max}
                                step={input.step || 1}
                                value={val}
                                onChange={(e) => handleInputChange(input.id, e.target.value)}
                                className="w-24 px-2.5 py-1 rounded-lg bg-white border border-purple-200 text-right text-xs font-extrabold text-purple-900 outline-none focus:ring-2 focus:ring-purple-500"
                              />
                            )}
                          </div>

                          {input.type === 'select' ? (
                            input.options.length <= 3 ? (
                              <div className="grid grid-cols-2 gap-2">
                                {input.options.map((opt) => {
                                  const selected = val === opt.value;
                                  return (
                                    <button
                                      key={opt.value}
                                      type="button"
                                      onClick={() => handleInputChange(input.id, opt.value)}
                                      className={`py-2 px-3 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                                        selected
                                          ? 'bg-purple-700 text-white border-purple-700 shadow-2xs'
                                          : 'bg-white text-slate-700 border-slate-200 hover:border-purple-300'
                                      }`}
                                    >
                                      {opt.label}
                                    </button>
                                  );
                                })}
                              </div>
                            ) : (
                              <select
                                id={`studio-input-${input.id}`}
                                value={val}
                                onChange={(e) => handleInputChange(input.id, e.target.value)}
                                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-900 bg-white outline-none focus:ring-2 focus:ring-purple-600"
                              >
                                {input.options.map((opt) => (
                                  <option key={opt.value} value={opt.value}>
                                    {opt.label}
                                  </option>
                                ))}
                              </select>
                            )
                          ) : input.type === 'date' ? (
                            <input
                              id={`studio-input-${input.id}`}
                              type="date"
                              value={val}
                              onChange={(e) => handleInputChange(input.id, e.target.value)}
                              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-900 bg-white outline-none focus:ring-2 focus:ring-purple-600"
                            />
                          ) : (
                            <div className="space-y-1">
                              <input
                                type="range"
                                min={input.min}
                                max={input.max}
                                step={input.step || 1}
                                value={val || input.default}
                                onChange={(e) => handleInputChange(input.id, e.target.value)}
                                className="w-full accent-purple-700 cursor-pointer"
                              />
                              <div className="flex justify-between text-[10px] font-bold text-slate-400">
                                <span>{input.min}</span>
                                <span>{input.max}</span>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Live Result Column */}
                  <div className="md:col-span-6 space-y-4">
                    {result ? (
                      <div className="bg-gradient-to-br from-slate-900 via-purple-950 to-slate-900 text-white rounded-2xl p-5 sm:p-6 shadow-lg border border-purple-800/40 space-y-4">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`text-[10px] uppercase font-black tracking-wider px-3 py-1 rounded-full border ${badgeClass}`}
                          >
                            {result.category}
                          </span>
                          <span className="text-[11px] text-slate-300 font-semibold flex items-center gap-1">
                            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                            Live Result
                          </span>
                        </div>

                        <div className="flex items-baseline gap-2">
                          <span className="text-3xl sm:text-4xl font-black text-white">
                            {result.mainValue}
                          </span>
                          <span className="text-xs sm:text-sm font-bold text-purple-200">
                            {result.unit}
                          </span>
                        </div>

                        {/* Visual BMI Range Gauge */}
                        {bmiGaugePercent !== null && (
                          <div className="space-y-1.5 pt-1">
                            <div className="relative h-3 rounded-full overflow-hidden flex bg-slate-800">
                              <div className="w-[19%] bg-amber-400" title="Underweight" />
                              <div className="w-[27%] bg-emerald-500" title="Healthy" />
                              <div className="w-[21%] bg-amber-500" title="Overweight" />
                              <div className="w-[33%] bg-rose-500" title="Obesity" />
                              <div
                                className="absolute top-0 bottom-0 w-1.5 bg-white shadow-[0_0_8px_#fff] rounded-full -translate-x-1/2"
                                style={{ left: `${bmiGaugePercent}%` }}
                              />
                            </div>
                            <div className="flex justify-between text-[10px] text-slate-300 font-semibold">
                              <span>&lt;18.5</span>
                              <span>18.5–24.9</span>
                              <span>25–29.9</span>
                              <span>30+</span>
                            </div>
                          </div>
                        )}

                        <p className="text-xs text-slate-200 leading-relaxed bg-white/5 p-3 rounded-xl border border-white/10">
                          {result.summary}
                        </p>

                        {result.details && result.details.length > 0 && (
                          <div className="space-y-1.5 pt-2 border-t border-white/10 text-xs">
                            {result.details.map((item, idx) => (
                              <div
                                key={idx}
                                className="flex justify-between gap-2 text-slate-300"
                              >
                                <span>{item.label}:</span>
                                <strong className="text-white text-right">
                                  {item.value}
                                </strong>
                              </div>
                            ))}
                          </div>
                        )}

                        {result.cta && (
                          <div className="pt-3 border-t border-white/10 space-y-2">
                            <button
                              type="button"
                              onClick={() => openWhatsApp(result.cta.message)}
                              className="w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
                            >
                              <MessageSquare className="w-4 h-4 fill-current" />
                              <span>{result.cta.btnText}</span>
                            </button>

                            {result.cta.serviceLink && (
                              <Link
                                to={result.cta.serviceLink}
                                className="w-full py-2.5 px-4 rounded-xl bg-white/10 hover:bg-white/15 text-purple-100 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors"
                              >
                                <span>{result.cta.serviceName || 'Explore Related Tests'}</span>
                                <ArrowRight className="w-3.5 h-3.5" />
                              </Link>
                            )}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="p-6 rounded-2xl bg-slate-50 border border-slate-200 text-xs text-slate-500 font-medium">
                        Enter valid values on the left to calculate your live result.
                      </div>
                    )}
                  </div>
                </div>

                {/* Sources & Clinical Disclaimer */}
                <div className="px-5 sm:px-6 pb-5 sm:pb-6 space-y-2">
                  {activeCalc.sources && activeCalc.sources.length > 0 && (
                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                      <span className="font-bold text-slate-600">Clinical Reference:</span>
                      {activeCalc.sources.map((src) => (
                        <a
                          key={src.name}
                          href={src.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-purple-700 hover:underline font-semibold"
                        >
                          <span>{src.name}</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      ))}
                    </div>
                  )}
                  <p className="text-[11px] text-slate-500 bg-slate-50 border border-slate-200/80 rounded-xl p-3 leading-relaxed">
                    <strong>Disclaimer:</strong> {activeCalc.disclaimer}
                  </p>
                </div>
              </main>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

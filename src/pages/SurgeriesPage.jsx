import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { 
  SURGERY_SPECIALITIES, POPULAR_SURGERIES_CATEGORIES, SURGERIES_FAQ 
} from '../data/surgeries';
import { 
  Stethoscope, Upload, MessageSquare, ArrowRight, ShieldCheck, ChevronRight, 
  ChevronDown, HelpCircle, CheckCircle2, UserCheck, Activity, Heart, Brain, 
  Eye, Bone, Dna, Sparkles, ShieldAlert, Shield, Clock, Building2, X, Phone, Search
} from 'lucide-react';
import { openWhatsApp, DEFAULT_MESSAGES } from '../utils/whatsapp';
import { HEALTH_MANAGER_PHONE } from '../config/constants';
import DiscountHeroBanner from '../components/common/DiscountHeroBanner';
import SurgerySpecialityIcon, {
  SurgeryCategoryIcon,
  SpecialistMatchIcon,
  HospitalCompareIcon,
  CostTransparencyIcon,
  CareDeskCoordinationIcon
} from '../components/common/SurgeryIcons';

const iconMap = {
  Bone, Activity, Heart, Brain, Stethoscope, Shield, ShieldAlert, 
  HeartPulse: Heart, UserCheck, Eye, Sparkles, CheckCircle2, Dna
};

export default function SurgeriesPage({ onOpenUploadModal }) {
  const navigate = useNavigate();
  const [surgerySearch, setSurgerySearch] = useState('');
  const [openFaqIndex, setOpenFaqIndex] = useState(null);

  const toggleFaq = (idx) => {
    setOpenFaqIndex(openFaqIndex === idx ? null : idx);
  };

  const surgerySliderRows = [
    POPULAR_SURGERIES_CATEGORIES.slice(0, 4),
    POPULAR_SURGERIES_CATEGORIES.slice(4, 8),
    POPULAR_SURGERIES_CATEGORIES.slice(8),
  ].filter((row) => row.length > 0);

  const allSurgeryKeywords = Array.from(
    new Set([
      ...SURGERY_SPECIALITIES.map((s) => s.name),
      ...SURGERY_SPECIALITIES.flatMap((s) => s.procedures || []),
      ...POPULAR_SURGERIES_CATEGORIES.flatMap((g) => g.items.map((it) => it.name)),
    ])
  );

  const handleWhatsAppConsultation = (serviceName = '') => {
    const message = serviceName
      ? `Hello Health Express!\n\nI am inquiring about surgical options for: ${serviceName}.\nPlease help me connect with specialists, compare hospitals, and get estimated treatment costs.`
      : `Hello Health Express!\n\nI am planning a surgery/treatment and would like assistance with finding specialists, hospitals, and estimated costs.`;
    openWhatsApp(message);
  };

  return (
    <div className="min-h-screen bg-slate-50/50 pb-20 text-left relative">
      
      {/* 1. COMPACT PROMINENT SEARCH + UPLOAD PRESCRIPTION BAR */}
      <div className="bg-purple-50/60 border-b border-purple-200/70 py-3.5">
        <div className="max-w-[1520px] mx-auto px-3 sm:px-5 lg:px-6 flex flex-col lg:flex-row lg:items-center gap-3">
          <h1 className="text-lg sm:text-xl font-semibold text-slate-900 tracking-tight shrink-0">
            Surgeries &amp; Specialist Care
          </h1>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-1">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const q = surgerySearch.trim();
                if (!q) return;
                navigate(`/services?search=${encodeURIComponent(q)}`);
              }}
              className="relative flex items-center flex-1 bg-white border-2 border-purple-300 hover:border-purple-500 focus-within:border-purple-700 focus-within:ring-2 focus-within:ring-purple-200 transition-all shadow-xs"
            >
              <Search className="w-4 h-4 text-purple-700 ml-3 shrink-0" />
              <input
                type="text"
                value={surgerySearch}
                onChange={(e) => setSurgerySearch(e.target.value)}
                placeholder="Search surgical procedures (e.g. Laser Piles, Hernia, Gallbladder, Knee)..."
                className="w-full py-2.5 pl-2.5 pr-3 text-xs sm:text-sm font-medium text-slate-900 placeholder:text-slate-400 bg-transparent outline-none"
              />
              <button
                type="submit"
                className="px-4 py-2.5 bg-purple-700 hover:bg-purple-800 text-white text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
              >
                <span>Search</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </form>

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

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-12 space-y-16">
        
        {/* 2. SPECIALITIES SECTION */}
        <section className="space-y-8" id="specialities">
          <div className="text-center max-w-3xl mx-auto space-y-2">
            <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-purple-100 border border-purple-200 text-xs font-extrabold text-purple-900 uppercase">
              SPECIALITIES
            </div>
            <h2 className="text-2xl sm:text-4xl font-extrabold text-slate-900">
              Explore Surgery by Speciality
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 font-normal">
              Surgical specialities supported through Health Express partner hospitals.
            </p>
          </div>

          {/* 16 Clean Non-Clickable Specialty Cards (Icon + Name Only) */}
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
            {SURGERY_SPECIALITIES.map((spec) => {
              return (
                <div
                  key={spec.id}
                  className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-2xs flex items-center gap-3"
                >
                  <div className="w-10 h-10 rounded-xl bg-purple-50 p-1 flex items-center justify-center shrink-0">
                    <SurgerySpecialityIcon id={spec.id} name={spec.name} className="w-8 h-8" />
                  </div>
                  <h3 className="text-xs sm:text-sm font-semibold text-slate-900 leading-snug text-left">
                    {spec.name}
                  </h3>
                </div>
              );
            })}
          </div>

          <div className="text-center pt-2">
            <a
              href="#popular-surgeries"
              className="inline-flex items-center gap-1.5 px-6 py-2.5 rounded-xl bg-purple-50 hover:bg-purple-100 text-purple-900 font-extrabold text-xs transition-colors border border-purple-200"
            >
              <span>View All Specialities</span>
              <ChevronRight className="w-4 h-4" />
            </a>
          </div>
        </section>

        {/* 3. THE PROBLEM SECTION */}
        <section className="bg-white rounded-3xl p-6 sm:p-10 border border-purple-100 shadow-xl shadow-purple-900/5 space-y-4">
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-purple-100 border border-purple-200 text-xs font-extrabold text-purple-900 uppercase">
            SECOND OPINION & COST TRANSPARENCY
          </div>

          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
            Considering Surgery? Explore a Second Opinion
          </h2>

          <div className="space-y-3 text-xs sm:text-sm text-slate-600 leading-relaxed font-medium">
            <p>
              Choosing surgery often means navigating multiple decisions at once — which procedure, which specialist, which hospital, and how much it may cost.
            </p>
            <p>
              Costs can also vary based on the procedure, hospital, location, surgeon, implants, room category and individual clinical requirements.
            </p>
            <p className="text-purple-900 font-bold">
              Health Express brings these considerations together so you can explore your options in one place.
            </p>
          </div>
        </section>

        {/* 4. HOW HEALTH EXPRESS HELPS */}
        <section className="space-y-8">
          <div className="text-center max-w-3xl mx-auto space-y-2">
            <h2 className="text-2xl sm:text-4xl font-extrabold text-slate-900">
              How Health Express Helps You Plan Your Surgery
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {/* Pillar 1 */}
            <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-xs space-y-3 text-left">
              <div className="w-12 h-12 rounded-2xl bg-purple-50 p-1 flex items-center justify-center shrink-0">
                <SpecialistMatchIcon className="w-10 h-10" />
              </div>
              <h3 className="text-base font-extrabold text-slate-900">Find the Right Specialist</h3>
              <p className="text-xs text-slate-600 font-medium leading-relaxed">
                Explore specialists based on your condition, procedure and speciality.
              </p>
            </div>

            {/* Pillar 2 */}
            <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-xs space-y-3 text-left">
              <div className="w-12 h-12 rounded-2xl bg-sky-50 p-1 flex items-center justify-center shrink-0">
                <HospitalCompareIcon className="w-10 h-10" />
              </div>
              <h3 className="text-base font-extrabold text-slate-900">Explore Hospital Options</h3>
              <p className="text-xs text-slate-600 font-medium leading-relaxed">
                Compare relevant hospitals based on location, speciality, facilities and treatment availability.
              </p>
            </div>

            {/* Pillar 3 */}
            <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-xs space-y-3 text-left">
              <div className="w-12 h-12 rounded-2xl bg-amber-50 p-1 flex items-center justify-center shrink-0">
                <CostTransparencyIcon className="w-10 h-10" />
              </div>
              <h3 className="text-base font-extrabold text-slate-900">Understand Treatment Costs</h3>
              <p className="text-xs text-slate-600 font-medium leading-relaxed">
                Get estimated treatment costs and understand the factors that can affect your overall expense.
              </p>
            </div>

            {/* Pillar 4 */}
            <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-xs space-y-3 text-left">
              <div className="w-12 h-12 rounded-2xl bg-emerald-50 p-1 flex items-center justify-center shrink-0">
                <CareDeskCoordinationIcon className="w-10 h-10" />
              </div>
              <h3 className="text-base font-extrabold text-slate-900">Coordinate Your Care</h3>
              <p className="text-xs text-slate-600 font-medium leading-relaxed">
                From consultation scheduling to hospital coordination, our team can help simplify the administrative side of your treatment journey.
              </p>
            </div>
          </div>

          <div className="text-center pt-2">
            <button
              onClick={() => handleWhatsAppConsultation()}
              className="px-8 py-3.5 rounded-2xl bg-purple-700 hover:bg-purple-800 text-white font-extrabold text-xs sm:text-sm shadow-md transition-all hover:scale-105 cursor-pointer inline-flex items-center gap-2"
            >
              <MessageSquare className="w-4 h-4 fill-current" />
              <span>Get Surgery Assistance</span>
            </button>
          </div>
        </section>

        {/* 5. POPULAR SURGERIES SECTION */}
        <section className="space-y-8" id="popular-surgeries">
          <div className="text-center max-w-3xl mx-auto space-y-3">
            <h2 className="text-2xl sm:text-4xl font-extrabold text-slate-900">
              Explore Popular Surgery & Treatment Options
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 font-medium">
              Explore commonly searched surgical procedures across major specialities.
            </p>
            <div className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-purple-50 text-purple-900 border border-purple-200/80 text-xs font-semibold shadow-2xs">
              <span>💡 Surgery costs vary by hospital tier & insurance. Connect with our Care Desk for customized package estimates.</span>
            </div>
          </div>

          {/* 3 Compact Horizontal Slider Rows (Half-Height Cards) */}
          <div className="space-y-4">
            {surgerySliderRows.map((rowGroups, rowIdx) => (
              <div
                key={rowIdx}
                className="flex items-stretch gap-3 overflow-x-auto pb-2 snap-x no-scrollbar"
              >
                {rowGroups.map((catGroup, idx) => (
                  <div
                    key={idx}
                    className="w-[235px] sm:w-[255px] shrink-0 snap-start bg-white rounded-2xl p-3.5 border border-slate-200/80 shadow-2xs flex flex-col justify-between text-left"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <SurgeryCategoryIcon category={catGroup.category} className="w-5 h-5 shrink-0" />
                          <h3 className="text-xs font-semibold text-purple-900 truncate">{catGroup.category}</h3>
                        </div>
                        <span className="text-[10px] font-medium text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full shrink-0">
                          {catGroup.items.length}
                        </span>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {catGroup.items.map((item) => (
                          <Link
                            key={item.slug}
                            to={`/surgeries/${item.slug}`}
                            className="text-[11px] font-normal px-2 py-0.5 rounded-lg bg-slate-50 hover:bg-purple-50 text-slate-700 hover:text-purple-900 border border-slate-200/80 transition-colors"
                          >
                            {item.name}
                          </Link>
                        ))}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleWhatsAppConsultation(catGroup.category)}
                      className="mt-3 w-full py-1.5 px-2.5 rounded-xl bg-purple-50 hover:bg-purple-100 text-purple-900 text-[11px] font-medium transition-colors flex items-center justify-center gap-1 cursor-pointer border border-purple-100"
                    >
                      <span>Get Cost Estimate</span>
                      <ArrowRight className="w-3 h-3 text-purple-700" />
                    </button>
                  </div>
                ))}
              </div>
            ))}
          </div>

          <div className="text-center pt-2">
            <button
              onClick={() => handleWhatsAppConsultation()}
              className="px-8 py-3 rounded-2xl bg-purple-50 hover:bg-purple-100 text-purple-900 font-extrabold text-xs transition-colors border border-purple-200 inline-flex items-center gap-2 cursor-pointer"
            >
              <span>Explore All Surgeries</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </section>

        {/* 6. FINAL CTA SECTION */}
        <section className="bg-gradient-to-br from-slate-900 via-purple-950 to-slate-900 text-white rounded-3xl p-8 sm:p-12 text-center space-y-6 shadow-2xl border border-purple-800/40">
          <div className="max-w-2xl mx-auto space-y-3">
            <h2 className="text-2xl sm:text-4xl font-extrabold text-white">
              Planning a Surgery?
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed font-medium">
              Don't navigate doctors, hospitals and treatment options alone. Share your prescription, diagnosis or medical reports and let Health Express help you explore your options.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            <button
              onClick={onOpenUploadModal}
              className="w-full sm:w-auto px-7 py-3.5 rounded-2xl bg-purple-700 hover:bg-purple-600 text-white font-semibold text-xs sm:text-sm shadow-lg shadow-purple-900/40 transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-95"
            >
              <Upload className="w-4 h-4" />
              <span>Upload Your Doctor’s Note</span>
            </button>

            <button
              onClick={() => handleWhatsAppConsultation()}
              className="w-full sm:w-auto px-7 py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs sm:text-sm shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-95"
            >
              <MessageSquare className="w-4 h-4 fill-current" />
              <span>Talk to Health Manager to Discuss Surgery Options</span>
            </button>
          </div>
        </section>

        {/* 7. FAQ ACCORDION */}
        <section className="space-y-6 max-w-4xl mx-auto">
          <div className="text-center space-y-2">
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
              Frequently Asked Questions
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 font-medium">
              Answers to common questions about planning surgery with Health Express.
            </p>
          </div>

          <div className="space-y-3">
            {SURGERIES_FAQ.map((faq, idx) => (
              <div 
                key={idx}
                className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden transition-all"
              >
                <button
                  onClick={() => toggleFaq(idx)}
                  className="w-full p-5 text-left font-bold text-xs sm:text-sm text-slate-900 flex items-center justify-between gap-4 cursor-pointer hover:text-purple-900"
                >
                  <span>{faq.question}</span>
                  <ChevronDown className={`w-4 h-4 text-purple-700 shrink-0 transition-transform ${openFaqIndex === idx ? 'rotate-180' : ''}`} />
                </button>

                {openFaqIndex === idx && (
                  <div className="px-5 pb-5 text-xs text-slate-600 leading-relaxed border-t border-slate-100 pt-3 font-medium">
                    {faq.answer}
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* 8. SURGERY KEYWORDS DIRECTORY (ABOVE FOOTER) */}
        <section className="pt-6 border-t border-slate-200/80 text-left space-y-2">
          <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Procedures &amp; Surgical Specialities Covered
          </h4>
          <p className="text-[11px] text-slate-400 leading-relaxed font-normal">
            {allSurgeryKeywords.join(' • ')}
          </p>
        </section>

      </div>

    </div>
  );
}

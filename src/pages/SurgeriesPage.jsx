import React, { useState, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { 
  SURGERY_SPECIALITIES, POPULAR_SURGERIES_CATEGORIES, SURGERIES_FAQ 
} from '../data/surgeries';
import { 
  Stethoscope, Upload, MessageSquare, ArrowRight, ShieldCheck, ChevronLeft, ChevronRight, 
  ChevronDown, Search
} from 'lucide-react';
import { openWhatsApp } from '../utils/whatsapp';
import { useAuth } from '../context/AuthContext';
import SurgerySpecialityIcon, {
  SpecialistMatchIcon,
  HospitalCompareIcon,
  CostTransparencyIcon,
  CareDeskCoordinationIcon
} from '../components/common/SurgeryIcons';

const SURGERY_GROUP_ROWS = [
  {
    id: 'orthopaedics-spine-neuro',
    title: 'Orthopaedic, Spine & Neurosurgery',
    subtitle: 'Joint replacement, spine decompression, and brain & nerve surgery.',
    specIds: ['orthopaedics', 'spine', 'neurosurgery'],
    popCategories: ['Orthopaedics', 'Spine Surgery'],
  },
  {
    id: 'cardiac',
    title: 'Cardiac & Cardiothoracic Surgery',
    subtitle: 'Bypass, valve repair, and advanced heart care.',
    specIds: ['cardiac'],
    popCategories: ['Cardiac'],
  },
  {
    id: 'general-gi-urology',
    title: 'General, GI & Urology',
    subtitle: 'Laparoscopic, gastrointestinal, and urological procedures.',
    specIds: ['general-surgery', 'gastrointestinal', 'urology'],
    popCategories: ['General Surgery', 'Urology'],
  },
  {
    id: 'oncology',
    title: 'Oncology & Cancer Surgery',
    subtitle: 'Multidisciplinary surgical oncology and tumour resection.',
    specIds: ['oncology'],
    popCategories: ['Oncology'],
  },
  {
    id: 'gynaecology-fertility',
    title: 'Gynaecology & Fertility',
    subtitle: 'Gynaecological surgeries, IVF, and fertility preservation.',
    specIds: ['gynaecology', 'ivf-fertility'],
    popCategories: ['Gynaecology', 'IVF & Fertility'],
  },
  {
    id: 'ent-ophthalmology',
    title: 'ENT & Ophthalmic Surgery',
    subtitle: 'Ear, nose, throat, cataract, LASIK, and retinal procedures.',
    specIds: ['ent', 'ophthalmology'],
    popCategories: ['Ophthalmology'],
  },
  {
    id: 'plastic-aesthetic-hair',
    title: 'Plastic, Aesthetic & Hair',
    subtitle: 'Reconstructive, cosmetic, and hair restoration procedures.',
    specIds: ['plastic-reconstructive', 'aesthetic-cosmetic', 'hair-aesthetic'],
    popCategories: ['Plastic & Reconstructive Surgery', 'Aesthetics & Cosmetic Surgery', 'Hair & Aesthetic Treatments'],
  },
  {
    id: 'transplant',
    title: 'Transplant',
    subtitle: 'Organ transplant evaluation and surgical coordination.',
    specIds: ['transplant'],
    popCategories: ['Transplant'],
  },
];

export default function SurgeriesPage({ onOpenUploadModal }) {
  const navigate = useNavigate();
  const { isLoggedIn } = useAuth();
  const [surgerySearch, setSurgerySearch] = useState('');
  const [openFaqIndex, setOpenFaqIndex] = useState(null);
  const sliderRefs = useRef({});

  const toggleFaq = (idx) => {
    setOpenFaqIndex(openFaqIndex === idx ? null : idx);
  };

  const scrollRow = (groupId, direction) => {
    const el = sliderRefs.current[groupId];
    if (!el) return;
    el.scrollBy({ left: direction === 'left' ? -300 : 300, behavior: 'smooth' });
  };

  const groupedRows = SURGERY_GROUP_ROWS.map((group) => {
    const cards = [];
    const seen = new Set();

    for (const popCatName of group.popCategories) {
      const popGroup = POPULAR_SURGERIES_CATEGORIES.find((c) => c.category === popCatName);
      if (!popGroup) continue;
      for (const item of popGroup.items || []) {
        const key = item.name.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        const matchedSpec = SURGERY_SPECIALITIES.find((s) => group.specIds.includes(s.id));
        cards.push({
          name: item.name,
          slug: item.slug,
          specId: matchedSpec?.id || group.specIds[0],
          specialityLabel: popCatName,
          desc: matchedSpec?.description || 'Partner hospital surgical coordination & personalized estimate.',
        });
      }
    }

    for (const specId of group.specIds) {
      const spec = SURGERY_SPECIALITIES.find((s) => s.id === specId);
      if (!spec) continue;
      for (const proc of spec.procedures || []) {
        const key = proc.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        cards.push({
          name: proc,
          slug: spec.id,
          specId: spec.id,
          specialityLabel: spec.name,
          desc: spec.description || 'Partner hospital surgical coordination & personalized estimate.',
        });
      }
    }

    return { ...group, cards };
  });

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
    <div className="min-h-screen bg-[#FFFFFF] pb-20 text-left relative">
      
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

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 space-y-16">
        <style>{`
          @keyframes surgery-scroll-left {
            0% { transform: translateX(0); }
            100% { transform: translateX(-50%); }
          }
          @keyframes surgery-scroll-right {
            0% { transform: translateX(-50%); }
            100% { transform: translateX(0); }
          }
          .surgery-marquee-left {
            display: flex;
            width: max-content;
            animation: surgery-scroll-left 38s linear infinite;
          }
          .surgery-marquee-right {
            display: flex;
            width: max-content;
            animation: surgery-scroll-right 38s linear infinite;
          }
          .surgery-marquee-left:hover, .surgery-marquee-right:hover {
            animation-play-state: paused;
          }
          .no-scrollbar::-webkit-scrollbar {
            display: none;
          }
          .no-scrollbar {
            -ms-overflow-style: none;
            scrollbar-width: none;
          }
        `}</style>
        
        {/* 2. GROUPED SURGERY SLIDER ROWS (8 GROUPS) */}
        <section className="space-y-8" id="surgery-groups">
          {groupedRows.map((group, rowIndex) => (
            <div
              key={group.id}
              className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center border-b border-slate-100 pb-8 last:border-b-0"
            >
              {/* Left Fixed Group Box */}
              <div className="lg:col-span-3 bg-white rounded-2xl p-5 border border-purple-200/80 border-l-4 border-l-purple-700 shadow-sm flex flex-col justify-between space-y-4">
                <div className="space-y-2">
                  <span className="inline-block text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-purple-50 text-purple-800 border border-purple-200">
                    Surgical Care
                  </span>
                  <h2 className="text-base sm:text-lg font-extrabold text-slate-900 leading-snug">
                    {group.title}
                  </h2>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {group.subtitle}
                  </p>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => handleWhatsAppConsultation(group.title)}
                    className="text-xs font-bold text-purple-700 hover:text-purple-900 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <span>Get Estimate</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => scrollRow(group.id, 'left')}
                      aria-label={`Scroll ${group.title} left`}
                      className="w-7 h-7 rounded-lg bg-slate-50 hover:bg-purple-50 border border-slate-200 flex items-center justify-center text-slate-700 cursor-pointer transition-colors"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => scrollRow(group.id, 'right')}
                      aria-label={`Scroll ${group.title} right`}
                      className="w-7 h-7 rounded-lg bg-slate-50 hover:bg-purple-50 border border-slate-200 flex items-center justify-center text-slate-700 cursor-pointer transition-colors"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Right Automatic Marquee + Manual Scroll Container */}
              <div className="lg:col-span-9 overflow-hidden relative py-2">
                <div className="absolute left-0 inset-y-0 w-4 sm:w-8 bg-gradient-to-r from-[#FFFFFF] to-transparent z-10 pointer-events-none" />
                <div className="absolute right-0 inset-y-0 w-4 sm:w-8 bg-gradient-to-l from-[#FFFFFF] to-transparent z-10 pointer-events-none" />

                <div
                  ref={(el) => { sliderRefs.current[group.id] = el; }}
                  className="flex overflow-x-auto no-scrollbar scroll-smooth w-full"
                >
                  <div
                    className={rowIndex % 2 === 1 ? 'surgery-marquee-right' : 'surgery-marquee-left'}
                    style={{ animationDuration: `${Math.max(38, group.cards.length * 9.5)}s` }}
                  >
                    {group.cards.concat(group.cards).map((card, idx) => (
                      <div
                        key={`${group.id}-${card.name}-${idx}`}
                        className="w-[260px] sm:w-[280px] shrink-0 bg-white rounded-2xl p-4 mx-2 border border-slate-200/90 hover:border-purple-400 shadow-xs hover:shadow-md transition-all flex flex-col justify-between"
                      >
                        <div className="space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[10px] font-bold text-slate-600 bg-slate-50 border border-slate-200/70 px-2 py-0.5 rounded-full truncate max-w-[175px]">
                              {card.specialityLabel}
                            </span>
                            <span className="text-[9px] font-extrabold text-purple-800 bg-purple-50 border border-purple-200/70 px-2 py-0.5 rounded-full shrink-0 inline-flex items-center gap-0.5">
                              <ShieldCheck className="w-2.5 h-2.5" />
                              <span>Verified</span>
                            </span>
                          </div>

                          <div className="flex items-start gap-2.5 pt-0.5">
                            <div className="w-10 h-10 rounded-xl bg-[#F7F7F7] border border-slate-200/80 p-1.5 flex items-center justify-center shrink-0">
                              <SurgerySpecialityIcon id={card.specId} name={card.specialityLabel} className="w-full h-full" />
                            </div>
                            <div className="space-y-1 min-w-0">
                              <Link
                                to={`/surgeries/${card.slug}`}
                                className="text-xs sm:text-[13px] font-bold text-slate-900 hover:text-purple-800 leading-snug line-clamp-2 block"
                              >
                                {card.name}
                              </Link>
                              <p className="text-[11px] text-slate-500 leading-relaxed line-clamp-2">
                                {card.desc}
                              </p>
                            </div>
                          </div>
                        </div>

                        <div className="pt-3 mt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => handleWhatsAppConsultation(card.name)}
                            className="px-3 py-1.5 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
                          >
                            <span>Get Cost Estimate</span>
                            <ArrowRight className="w-3 h-3" />
                          </button>
                          <Link
                            to={`/surgeries/${card.slug}`}
                            className="text-[11px] font-semibold text-purple-800 hover:underline"
                          >
                            Details
                          </Link>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          ))}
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
        {!isLoggedIn && (
        <section className="pt-6 border-t border-slate-200/80 text-left space-y-2">
          <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Procedures &amp; Surgical Specialities Covered
          </h4>
          <p className="text-[11px] text-slate-400 leading-relaxed font-normal">
            {allSurgeryKeywords.join(' • ')}
          </p>
        </section>
        )}

      </div>

    </div>
  );
}

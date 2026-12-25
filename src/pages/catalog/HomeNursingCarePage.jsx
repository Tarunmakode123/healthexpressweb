import React, { useState, useRef, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { 
  Heart, ShieldCheck, Clock, MapPin, CheckCircle2, ChevronDown, ChevronUp, 
  MessageSquare, Stethoscope, Baby, Users, Home, Activity, Sparkles, 
  ArrowRight, ChevronLeft, ChevronRight, HelpCircle, UserCheck, ShieldAlert,
  Droplet, Syringe, Pill, TestTube
} from 'lucide-react';
import { openWhatsApp, DEFAULT_MESSAGES } from '../../utils/whatsapp';
import { DEFAULT_SUBPAGES_CONTENT, fetchSiteContentMap } from '../../services/cmsService';
import {
  InjectionNursingIcon,
  IvDripNursingIcon,
  WoundDressingNursingIcon,
  CatheterCareNursingIcon,
  NebulizationNursingIcon,
  VitalChecksNursingIcon,
  BloodSugarNursingIcon,
  BloodPressureNursingIcon,
  SampleCollectionNursingIcon,
  MedicationNursingIcon,
  ClinicalNursingCareIcon,
  PostHospitalRecoveryIcon,
  PostOperativeCareIcon,
  ElderlyCareIcon,
  BedsideCaregiverIcon,
  RespiteCareIcon,
  JapaCaregiverIcon,
  DementiaCareProgramIcon,
  CompanionCareProgramIcon,
  DisabilityCareProgramIcon,
  LiveInCareProgramIcon
} from '../../components/common/NursingIcons';

// 10 On-Demand Home Health Care Needs for Carousel 1
const ON_DEMAND_SERVICES = [
  { id: 'injection', title: 'Injection Administration', desc: 'Single dose IM/IV/SC injections administered by trained staff.', icon: InjectionNursingIcon },
  { id: 'iv-drip', title: 'IV Drip / Infusion', desc: 'Saline, IV fluids, and prescribed intravenous infusion administration.', icon: IvDripNursingIcon },
  { id: 'dressing', title: 'Dressing Change', desc: 'Sterile surgical wound care, bed leg ulcers, and burn dressing changes.', icon: WoundDressingNursingIcon },
  { id: 'catheter', title: 'Catheter-Related Care', desc: 'Foley catheter insertion, flushing, bag change, and hygiene care.', icon: CatheterCareNursingIcon },
  { id: 'nebulization', title: 'Nebulization', desc: 'Inhalation therapy and respiratory nebulizer administration at home.', icon: NebulizationNursingIcon },
  { id: 'vitals', title: 'Vital Checks', desc: 'Comprehensive monitoring of Pulse, SpO2, Temperature, and Respiration.', icon: VitalChecksNursingIcon },
  { id: 'blood-sugar', title: 'Blood Sugar Check', desc: 'Fasting and postprandial glucose level check with glucometer.', icon: BloodSugarNursingIcon },
  { id: 'bp-check', title: 'Blood Pressure Check', desc: 'Digital and manual BP monitoring with record keeping.', icon: BloodPressureNursingIcon },
  { id: 'sample-col', title: 'Sample Collection', desc: 'Home blood, urine, and specimen collection for lab testing.', icon: SampleCollectionNursingIcon },
  { id: 'medication', title: 'Medication Administration', desc: 'Oral, topical, and scheduled prescription drug administration.', icon: MedicationNursingIcon }
];

// Running Carousel / Strip Items
const RUNNING_CARE_STRIP = [
  {
    id: 'dementia',
    title: 'Dementia Care',
    desc: 'Focused on safety, daily routines, companionship and family support.',
    icon: DementiaCareProgramIcon
  },
  {
    id: 'companion',
    title: 'Companion Care',
    desc: 'Non-medical companionship and everyday assistance.',
    icon: CompanionCareProgramIcon
  },
  {
    id: 'disability',
    title: 'Disability Care',
    desc: 'Personalized home support helping with daily activities, mobility and independent living.',
    icon: DisabilityCareProgramIcon
  },
  {
    id: 'livein',
    title: 'Live-In Care',
    desc: 'Extended support for individuals who need ongoing assistance and supervision at home.',
    icon: LiveInCareProgramIcon
  }
];

// 4-step process
const HOW_IT_WORKS_STEPS = [
  {
    step: '01',
    title: 'Tell Us What You Need',
    desc: 'Share the patient or family member’s requirements, location, preferred duration and the type of support needed.'
  },
  {
    step: '02',
    title: 'We Coordinate Suitable Options',
    desc: 'Health Express helps identify suitable care options based on the information you provide.'
  },
  {
    step: '03',
    title: 'Discuss & Confirm',
    desc: 'Review the available option, scope of care, pricing, timing and other relevant details before proceeding.'
  },
  {
    step: '04',
    title: 'Care Begins',
    desc: 'Once the arrangement is confirmed, the selected caregiver or healthcare professional provides the agreed support.'
  }
];

// 10 Accordion FAQs
const FAQS = [
  {
    q: 'What is home nursing care?',
    a: 'Home nursing care involves skilled nursing or caregiving services provided in the comfort of your home, ranging from clinical procedures to daily patient assistance.'
  },
  {
    q: 'Can I arrange a home nurse in Bengaluru through Health Express?',
    a: 'Yes, Health Express helps coordinate home nursing and caregiving services across select areas in Bengaluru based on your specific requirements.'
  },
  {
    q: 'What is a Japa caregiver?',
    a: 'A Japa caregiver provides specialized postpartum support for new mothers and newborns, helping with newborn care, traditional mother recovery support, and daily infant assistance.'
  },
  {
    q: 'Can I request a Japa caregiver after delivery?',
    a: 'Yes, you can request a Japa caregiver for postpartum and newborn assistance after childbirth.'
  },
  {
    q: 'Can I arrange elderly care at home?',
    a: 'Yes, Health Express coordinates dedicated elderly care services including daily assistance, mobility support, companionship, and medication reminders.'
  },
  {
    q: 'What is respite care?',
    a: 'Respite care provides temporary relief for primary family caregivers, allowing them time to rest, attend to personal matters, or take a break while care continues seamlessly.'
  },
  {
    q: 'Who can use respite care?',
    a: 'Any family member or primary caregiver caring for an elderly relative, recovering patient, or individual needing long-term assistance can use respite care.'
  },
  {
    q: 'How long can respite care be arranged?',
    a: 'Respite care can be arranged for short-term needs ranging from a few hours or days to several weeks based on family requirements.'
  },
  {
    q: 'Can a family member request care for someone else?',
    a: 'Yes, family members frequently coordinate care on behalf of parents, spouses, or relatives.'
  },
  {
    q: 'How quickly can care start?',
    a: 'Once requirements, location, duration, and caregiver details are discussed and confirmed, care can typically be scheduled quickly.'
  }
];

export default function HomeNursingCarePage() {
  const [openFaqIndex, setOpenFaqIndex] = useState(null);
  const [isCarouselPaused, setIsCarouselPaused] = useState(false);
  const [nursingCopy, setNursingCopy] = useState(DEFAULT_SUBPAGES_CONTENT.home_nursing);
  const carouselRef = useRef(null);

  useEffect(() => {
    let active = true;
    fetchSiteContentMap().then((map) => {
      if (active && map?.subpages_content?.home_nursing) {
        setNursingCopy({ ...DEFAULT_SUBPAGES_CONTENT.home_nursing, ...map.subpages_content.home_nursing });
      }
    });
    return () => { active = false; };
  }, []);

  const handleWhatsAppAction = (customText) => {
    const text = customText || "Hi HealthExpress, I would like to request Home Nursing & Caregiving support in Bengaluru.";
    openWhatsApp(text);
  };

  const toggleFaq = (index) => {
    setOpenFaqIndex(openFaqIndex === index ? null : index);
  };

  const scrollCarousel = (direction) => {
    if (carouselRef.current) {
      const scrollAmount = direction === 'left' ? -280 : 280;
      carouselRef.current.scrollBy({ left: scrollAmount, behavior: 'smooth' });
    }
  };

  useEffect(() => {
    const el = carouselRef.current;
    if (!el || isCarouselPaused) return undefined;

    let animId;
    const step = () => {
      if (el) {
        el.scrollLeft += 0.8;
        const halfWidth = el.scrollWidth / 2;
        if (halfWidth > 0 && el.scrollLeft >= halfWidth) {
          el.scrollLeft -= halfWidth;
        }
      }
      animId = window.requestAnimationFrame(step);
    };

    animId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(animId);
  }, [isCarouselPaused]);

  return (
    <div className="min-h-screen bg-[#FFFFFF] text-slate-900 font-sans text-left">

      {/* 1. AUTO-RUNNING ON-DEMAND HOME NURSING STRIP */}
      
      
      
      
      <section className="bg-white py-10 border-b border-slate-200 shadow-2xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
          
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <span className="text-[10px] font-semibold uppercase tracking-widest px-2.5 py-0.5 rounded bg-purple-100 text-purple-900 border border-purple-200">
                {nursingCopy.eyebrow || 'Small / On-Demand Home Health Needs'}
              </span>
              <h2 className="text-xl sm:text-2xl font-semibold text-slate-900 tracking-tight mt-2">
                {nursingCopy.headline || 'Need something done at home? Just ask.'}
              </h2>
            </div>

            {/* Scroll Controls */}
            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={() => scrollCarousel('left')}
                className="p-2.5 rounded-xl bg-slate-100 hover:bg-purple-100 text-slate-700 hover:text-purple-900 transition-colors cursor-pointer"
                aria-label="Scroll left"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                onClick={() => scrollCarousel('right')}
                className="p-2.5 rounded-xl bg-slate-100 hover:bg-purple-100 text-slate-700 hover:text-purple-900 transition-colors cursor-pointer"
                aria-label="Scroll right"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Auto-Running Sliding Cards */}
          <div
            ref={carouselRef}
            onMouseEnter={() => setIsCarouselPaused(true)}
            onMouseLeave={() => setIsCarouselPaused(false)}
            onTouchStart={() => setIsCarouselPaused(true)}
            onTouchEnd={() => setIsCarouselPaused(false)}
            className="flex items-stretch gap-4 overflow-x-auto no-scrollbar pb-2 pt-1"
          >
            {[...ON_DEMAND_SERVICES, ...ON_DEMAND_SERVICES].map((item, dupIdx) => {
              const IconComp = item.icon || Activity;
              return (
                <div
                  key={`${item.id}-${dupIdx}`}
                  className="min-w-[240px] max-w-[260px] shrink-0 bg-slate-50 rounded-2xl p-4 border border-slate-200/90 hover:border-purple-300 shadow-2xs hover:shadow-md transition-all flex flex-col justify-between group"
                >
                  <div className="space-y-3">
                    <div className="w-11 h-11 rounded-xl p-0.5 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                      <IconComp className="w-10 h-10" />
                    </div>
                    <div>
                      <h3 className="text-xs sm:text-sm font-semibold text-slate-900 group-hover:text-purple-900 transition-colors">
                        {item.title}
                      </h3>
                      <p className="text-[11px] text-slate-500 font-medium leading-relaxed mt-1">
                        {item.desc}
                      </p>
                    </div>
                  </div>

                  <button
                    onClick={() => handleWhatsAppAction(`Hi HealthExpress, I need help with ${item.title} at home.`)}
                    className="w-full mt-4 py-2 px-3 rounded-xl bg-white hover:bg-purple-700 hover:text-white text-purple-900 border border-purple-200 font-semibold text-[11px] transition-colors flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <span>Request Visit</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                </div>
              );
            })}
          </div>

        </div>
      </section>

      {/* 3. INTRO / SEO BODY */}
      <section className="py-8 bg-white border-b border-slate-200 overflow-hidden">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            
            {/* Left Column: Compact Image */}
            <div className="lg:col-span-5 relative flex items-center">
              <div className="relative w-full h-full min-h-[240px] sm:min-h-[280px] overflow-hidden border border-slate-200 shadow-xs bg-purple-50/40 group flex">
                <img
                  src="/images/services/homecareimge.png"
                  alt="Home Nursing Care Coordination"
                  className="w-full h-full object-cover object-center transform transition-transform duration-700 group-hover:scale-105"
                  onError={(e) => {
                    e.target.style.display = 'none';
                  }}
                />
                <div className="absolute inset-0 bg-gradient-to-t from-purple-950/25 via-transparent to-transparent pointer-events-none" />
              </div>
            </div>

            {/* Right Column: Content & Details */}
            <div className="lg:col-span-7 flex flex-col justify-between space-y-4 text-left">
              <div className="space-y-2">
                <span className="text-[10px] font-bold uppercase tracking-widest text-purple-900 bg-purple-50 px-3 py-1 inline-flex items-center gap-1.5 border border-purple-200">
                  <span className="w-1.5 h-1.5 rounded-full bg-purple-600 animate-pulse" />
                  Simpler Care Coordination
                </span>

                <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight leading-snug">
                  Expert Home Nursing Care, <span className="text-purple-700">Right at Your Doorstep</span>
                </h2>
              </div>

              <div className="space-y-2.5 text-xs text-slate-600 font-medium leading-relaxed bg-slate-50/70 p-4 border border-slate-200 text-left">
                <div className="flex items-start gap-2.5 p-2.5 bg-white border border-slate-200/80">
                  <span className="w-1.5 h-1.5 rounded-full bg-purple-600 mt-1.5 shrink-0" />
                  <p>
                    Finding the right support for a loved one can be <strong className="text-slate-900 font-semibold">time-consuming</strong> — especially after a hospital stay, surgery, childbirth, illness or when an elderly family member needs help at home.
                  </p>
                </div>

                <div className="flex items-start gap-2.5 p-2.5 bg-white border border-slate-200/80">
                  <span className="w-1.5 h-1.5 rounded-full bg-purple-600 mt-1.5 shrink-0" />
                  <p>
                    <strong className="text-purple-900 font-semibold">Health Express</strong> helps make the process simpler. Tell us about your care requirement, location, preferred duration and the type of support you need to coordinate suitable options.
                  </p>
                </div>

                <div className="flex items-start gap-2.5 p-2.5 bg-white border border-slate-200/80">
                  <span className="w-1.5 h-1.5 rounded-full bg-purple-600 mt-1.5 shrink-0" />
                  <p>
                    From home nursing and elderly care to post-operative support, patient caregiving, and postpartum assistance, Health Express gives your family <strong className="text-slate-900 font-semibold">one place to start</strong>.
                  </p>
                </div>
              </div>
            </div>

          </div>
        </div>
      </section>

      {/* 4. CARE SERVICES */}
      <section className="py-8 bg-white border-b border-slate-200">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
          
          <div className="text-left space-y-1">
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
              Comprehensive Care Services
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 font-medium">
              Coordinated home health support tailored to your family's specific situation.
            </p>
          </div>

          {/* Category 1: Nursing & Clinical Support */}
          <div className="space-y-3.5">
            <div className="flex items-center gap-2.5 border-b border-slate-200 pb-2">
              <div className="w-6 h-6 bg-purple-100 text-purple-900 flex items-center justify-center font-bold text-xs">
                1
              </div>
              <h3 className="text-base font-bold text-slate-900">
                Nursing &amp; Clinical Support
              </h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              <div className="bg-slate-50/70 p-4 border border-slate-200 hover:border-purple-300 hover:shadow-xs transition-all space-y-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 flex items-center justify-center shrink-0">
                    <ClinicalNursingCareIcon className="w-9 h-9" />
                  </div>
                  <h4 className="text-sm font-semibold text-slate-900">Home Nursing Care</h4>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Professional nursing support for medical needs, recovery, medication, catheter/wound care, and ongoing clinical monitoring at home.
                </p>
              </div>

              <div className="bg-slate-50/70 p-4 border border-slate-200 hover:border-purple-300 hover:shadow-xs transition-all space-y-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 flex items-center justify-center shrink-0">
                    <PostHospitalRecoveryIcon className="w-9 h-9" />
                  </div>
                  <h4 className="text-sm font-semibold text-slate-900">Post-Hospital &amp; Recovery Care</h4>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Assistance with transition from hospital to home, managing treatment plans, vitals monitoring, and rehabilitation support.
                </p>
              </div>

              <div className="bg-slate-50/70 p-4 border border-slate-200 hover:border-purple-300 hover:shadow-xs transition-all space-y-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 flex items-center justify-center shrink-0">
                    <PostOperativeCareIcon className="w-9 h-9" />
                  </div>
                  <h4 className="text-sm font-semibold text-slate-900">Post-Operative Care at Home</h4>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Specialized clinical care following surgical procedures to ensure wound healing, pain management, and complication prevention.
                </p>
              </div>
            </div>
          </div>

          {/* Category 2: Everyday & Family Care */}
          <div className="space-y-3.5">
            <div className="flex items-center gap-2.5 border-b border-slate-200 pb-2">
              <div className="w-6 h-6 bg-purple-100 text-purple-900 flex items-center justify-center font-bold text-xs">
                2
              </div>
              <h3 className="text-base font-bold text-slate-900">
                Everyday &amp; Family Care
              </h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              <div className="bg-slate-50/70 p-4 border border-slate-200 hover:border-purple-300 hover:shadow-xs transition-all space-y-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 flex items-center justify-center shrink-0">
                    <ElderlyCareIcon className="w-9 h-9" />
                  </div>
                  <h4 className="text-sm font-semibold text-slate-900">Elderly Care</h4>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Compassionate daily living assistance, mobility support, companionship, and medication reminders for senior family members.
                </p>
              </div>

              <div className="bg-slate-50/70 p-4 border border-slate-200 hover:border-purple-300 hover:shadow-xs transition-all space-y-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 flex items-center justify-center shrink-0">
                    <BedsideCaregiverIcon className="w-9 h-9" />
                  </div>
                  <h4 className="text-sm font-semibold text-slate-900">Patient Caregivers</h4>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Dedicated non-clinical attendant support helping patients with hygiene, feeding, mobility, and day-to-day comfort.
                </p>
              </div>

              <div className="bg-slate-50/70 p-4 border border-slate-200 hover:border-purple-300 hover:shadow-xs transition-all space-y-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 flex items-center justify-center shrink-0">
                    <RespiteCareIcon className="w-9 h-9" />
                  </div>
                  <h4 className="text-sm font-semibold text-slate-900">Respite Care - Care for Caregivers</h4>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Temporary relief support for primary family caregivers to rest, recharge, or handle personal commitments.
                </p>
              </div>
            </div>
          </div>

          {/* Category 3: Mother & Baby Care */}
          <div className="space-y-3.5">
            <div className="flex items-center gap-2.5 border-b border-slate-200 pb-2">
              <div className="w-6 h-6 bg-purple-100 text-purple-900 flex items-center justify-center font-bold text-xs">
                3
              </div>
              <h3 className="text-base font-bold text-slate-900">
                Mother &amp; Baby Care
              </h3>
            </div>

            <div className="bg-gradient-to-r from-purple-50 to-pink-50/50 p-4 sm:p-5 border border-purple-200 space-y-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 flex items-center justify-center shrink-0">
                  <JapaCaregiverIcon className="w-11 h-11" />
                </div>
                <div>
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-purple-800 bg-purple-100 px-2 py-0.5">
                    Postpartum &amp; Newborn Support
                  </span>
                  <h4 className="text-base sm:text-lg font-bold text-slate-900 mt-0.5">
                    Japa Caregivers for New Mothers &amp; Newborns
                  </h4>
                </div>
              </div>

              <p className="text-xs text-slate-700 leading-relaxed">
                Traditional postpartum care for new mothers and infants including newborn bathing, mother recovery support, infant care guidance, and daily newborn assistance.
              </p>

              <div className="bg-white p-3 border border-purple-200/80 text-xs text-slate-600 space-y-0.5">
                <span className="font-bold text-purple-900 uppercase text-[10px] tracking-wider block">
                  Important Care Distinction:
                </span>
                <p>
                  Japa caregiving is a dedicated practical support role focused on traditional postpartum care and daily newborn assistance. It is generally a support role and does not automatically substitute for licensed clinical nursing/medical care.
                </p>
              </div>
            </div>
          </div>

        </div>
      </section>





















      

      {/* 5. RUNNING CAROUSEL / STRIP */}
      <section className="bg-gradient-to-b from-purple-950 via-purple-900 to-indigo-950 py-8 overflow-hidden relative border-b border-purple-800/40">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 space-y-5 relative z-10">
          <div className="text-left">
            <span className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-widest px-3 py-1 bg-purple-800/90 text-purple-200 border border-purple-700">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-purple-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-purple-300"></span>
              </span>
              Specialized Care Programs
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {RUNNING_CARE_STRIP.map((strip) => {
              const StripIcon = strip.icon;
              return (
                <div
                  key={strip.id}
                  className="bg-purple-900/40 hover:bg-purple-900/80 backdrop-blur-md p-4 border border-purple-700/50 hover:border-purple-400 transition-all duration-300 space-y-2 text-left group"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 bg-purple-800/80 border border-purple-600/60 flex items-center justify-center text-purple-200 group-hover:bg-purple-600 group-hover:text-white transition-colors shrink-0">
                      {StripIcon ? (
                        <StripIcon className="w-5 h-5" />
                      ) : (
                        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                        </svg>
                      )}
                    </div>
                    <h4 className="text-sm font-semibold text-white group-hover:text-purple-200 transition-colors">
                      {strip.title}
                    </h4>
                  </div>
                  <p className="text-xs text-purple-200/90 leading-relaxed">
                    {strip.desc}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 6. HOW HEALTH EXPRESS WORKS */}
      <section className="py-8 bg-white border-b border-slate-200">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
          <div className="text-left space-y-1">
            <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest px-2.5 py-0.5 bg-purple-50 text-purple-900 border border-purple-200">
              <span className="w-1.5 h-1.5 rounded-full bg-purple-600 animate-pulse" />
              Simple 4-Step Process
            </span>
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
              How Health Express <span className="text-purple-700">Works</span>
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 font-medium">
              Getting professional and reliable home nursing support for your family is simple, transparent, and structured.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            {/* Left Column: Compact Image Banner */}
            <div className="lg:col-span-5 relative group">
              <div className="relative h-full min-h-[220px] sm:min-h-[260px] w-full overflow-hidden border border-slate-200 bg-purple-950">
                <img
                  src="/images/services/smileimagetewo.jpg"
                  alt="Health Express Home Care Support"
                  className="w-full h-full object-cover transform group-hover:scale-105 transition-transform duration-700"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-purple-950/80 via-purple-950/20 to-transparent flex flex-col justify-end p-5 text-left">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-purple-200 bg-purple-900/80 px-2.5 py-0.5 w-fit mb-1.5 border border-purple-700/50">
                    Trusted Care 24/7
                  </span>
                  <h3 className="text-base font-semibold text-white tracking-tight">
                    Compassionate Care Right at Your Doorstep
                  </h3>
                </div>
              </div>
            </div>

            {/* Right Column: 4-Step Grid */}
            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-left">
              {HOW_IT_WORKS_STEPS.map((step) => (
                <div
                  key={step.step}
                  className="bg-slate-50/70 p-4 border border-slate-200 hover:border-purple-300 hover:shadow-xs transition-all space-y-2 flex flex-col justify-between"
                >
                  <div className="flex items-center justify-between">
                    <span className="w-7 h-7 bg-purple-900 text-white flex items-center justify-center font-bold text-xs">
                      {step.step}
                    </span>
                    <span className="text-[10px] font-semibold text-purple-700 uppercase tracking-widest bg-purple-50 px-2 py-0.5 border border-purple-100">
                      Step 0{step.step}
                    </span>
                  </div>

                  <div className="space-y-1">
                    <h3 className="text-sm font-semibold text-slate-900">{step.title}</h3>
                    <p className="text-xs text-slate-600 leading-relaxed">{step.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 8. CTA SECTION */}
      <section className="py-8 bg-gradient-to-b from-purple-900 to-slate-900 text-white text-left">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-1.5 max-w-2xl">
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
              Tell Us What Your Family Needs
            </h2>
            <p className="text-xs sm:text-sm text-purple-100 leading-relaxed">
              Whether you need a home nurse, elderly caregiver, patient caregiver, respite care or a Japa caregiver after childbirth, start by telling us what you need. Health Express will help coordinate the next step.
            </p>
            <p className="text-[11px] text-purple-300">
              Availability, pricing and caregiver details are confirmed based on your specific requirement and location.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              onClick={() => handleWhatsAppAction()}
              className="px-5 py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <MessageSquare className="w-4 h-4 text-white" />
              <span>Get Care at Home</span>
            </button>

            <button
              onClick={() => handleWhatsAppAction("Hi HealthExpress, I want to inquire about home nursing in Bengaluru.")}
              className="px-5 py-3 bg-white text-purple-900 font-semibold text-xs flex items-center justify-center gap-2 hover:bg-purple-50 transition-colors cursor-pointer"
            >
              <span>WhatsApp Health Express</span>
            </button>
          </div>
        </div>
      </section>

      {/* 9. FAQ SECTION */}
      <section className="py-8 bg-slate-50/50 border-b border-slate-200">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 space-y-5">
          <div className="text-left space-y-1">
            <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest px-2.5 py-0.5 bg-purple-50 text-purple-900 border border-purple-200">
              Got Questions?
            </span>
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
              Frequently Asked <span className="text-purple-700">Questions</span>
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 font-medium">
              Find clear, straightforward answers regarding our home nursing care services, caregiver arrangements, scheduling flexibility, and clinical safety protocols.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
            <div className="space-y-2.5 text-left">
              {FAQS.slice(0, 5).map((faq, idx) => {
                const isOpen = openFaqIndex === idx;
                return (
                  <div
                    key={idx}
                    className={`bg-white border transition-colors overflow-hidden ${
                      isOpen ? 'border-purple-300' : 'border-slate-200 hover:border-purple-200'
                    }`}
                  >
                    <button
                      onClick={() => toggleFaq(idx)}
                      className="w-full p-3.5 flex items-center justify-between text-left text-xs font-semibold text-slate-900 hover:text-purple-900 cursor-pointer gap-3"
                    >
                      <span className="leading-snug">{faq.q}</span>
                      <div className={`w-6 h-6 flex items-center justify-center shrink-0 ${isOpen ? 'bg-purple-100 text-purple-800' : 'bg-slate-100 text-slate-500'}`}>
                        {isOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                      </div>
                    </button>

                    {isOpen && (
                      <div className="px-3.5 pb-3.5 text-xs text-slate-600 leading-relaxed border-t border-slate-100 pt-2.5 bg-purple-50/20">
                        {faq.a}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="space-y-2.5 text-left">
              {FAQS.slice(5, 10).map((faq, sliceIdx) => {
                const idx = sliceIdx + 5;
                const isOpen = openFaqIndex === idx;
                return (
                  <div
                    key={idx}
                    className={`bg-white border transition-colors overflow-hidden ${
                      isOpen ? 'border-purple-300' : 'border-slate-200 hover:border-purple-200'
                    }`}
                  >
                    <button
                      onClick={() => toggleFaq(idx)}
                      className="w-full p-3.5 flex items-center justify-between text-left text-xs font-semibold text-slate-900 hover:text-purple-900 cursor-pointer gap-3"
                    >
                      <span className="leading-snug">{faq.q}</span>
                      <div className={`w-6 h-6 flex items-center justify-center shrink-0 ${isOpen ? 'bg-purple-100 text-purple-800' : 'bg-slate-100 text-slate-500'}`}>
                        {isOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                      </div>
                    </button>

                    {isOpen && (
                      <div className="px-3.5 pb-3.5 text-xs text-slate-600 leading-relaxed border-t border-slate-100 pt-2.5 bg-purple-50/20">
                        {faq.a}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* 10. TRUST & SAFETY */}
      <section className="py-6 bg-white">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8">
          <div className="bg-slate-50 p-4 border border-slate-200 space-y-2 text-left">
            <div className="flex items-center gap-2 text-purple-900 font-bold text-xs">
              <ShieldAlert className="w-4 h-4 text-purple-700 shrink-0" />
              <span>Trust &amp; Safety Disclaimer</span>
            </div>
            <p className="text-[11px] sm:text-xs text-slate-600 leading-relaxed">
              Care requirements are different for every family. Health Express coordinates options based on the information you provide, but caregiver qualifications, availability, responsibilities, pricing and scope of services should always be confirmed before care begins.
            </p>
            <p className="text-[11px] sm:text-xs text-slate-600 leading-relaxed">
              For medical or clinical needs, families should use appropriately qualified healthcare professionals and follow the advice of the treating doctor or healthcare team.
            </p>
          </div>
        </div>
      </section>

    </div>
  );
}

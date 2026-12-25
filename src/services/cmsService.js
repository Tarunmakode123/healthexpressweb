import { supabase, isSupabaseConfigured } from '../lib/supabase.js';
import { VERIFIED_CONTACT_INFO } from '../data/siteContent.js';
import { DOCTORS, findDoctorBySlug } from '../data/doctors.js';
import { POPULAR_SURGERIES_CATEGORIES, getSurgeryBySlug } from '../data/surgeries.js';
import { HEALTH_ARTICLES } from '../data/articles.js';

export const DEFAULT_HERO_CONFIG = {
  headline_prefix: 'Your Personal',
  headline_highlight: 'Health Manager,',
  headline_suffix: 'for You and Your Family',
  subtitle: 'Quality care at home. Trusted partners. Transparent pricing.',
  search_placeholder: 'Search tests, services or health packages'
};

export const DEFAULT_HERO_PACKAGE_BANNERS = [
  {
    name: 'Annual Preventive Health Assessment',
    slug: 'annual-preventive-health-assessment',
    params: 76,
    sellingPrice: 4500,
    mrp: 13000,
    discount: '65% OFF',
    tag: 'BEST VALUE',
    gradient: 'from-[#f5eeff] via-white to-[#e9d8ff]',
    accent: 'bg-purple-700'
  },
  {
    name: 'Comprehensive Preventive Assessment',
    slug: 'comprehensive-preventive-assessment',
    params: 87,
    sellingPrice: 12000,
    mrp: 24000,
    discount: '50% OFF',
    tag: 'MOST COMPREHENSIVE',
    gradient: 'from-[#eef8ff] via-white to-[#e0f2fe]',
    accent: 'bg-purple-700'
  },
  {
    name: 'Symptom-Led Fever Assessment',
    slug: 'symptom-led-fever-assessment',
    params: 37,
    sellingPrice: 1400,
    mrp: 2800,
    discount: '50% OFF',
    tag: 'FAST SCREENING',
    gradient: 'from-[#ecfdf5] via-white to-[#d1fae5]',
    accent: 'bg-emerald-700'
  },
  {
    name: 'Routine Diabetic Checkup',
    slug: 'routine-diabetic-checkup',
    params: 70,
    sellingPrice: 5000,
    mrp: 9000,
    discount: '44% OFF',
    tag: 'DIABETES CARE',
    gradient: 'from-[#fff7ed] via-white to-[#ffedd5]',
    accent: 'bg-purple-700'
  },
  {
    name: 'Weight Management & Metabolic Health',
    slug: 'weight-management-metabolic-health',
    params: 39,
    sellingPrice: 5000,
    mrp: 10500,
    discount: '52% OFF',
    tag: 'METABOLIC PANEL',
    gradient: 'from-[#fdf2f8] via-white to-[#fce7f3]',
    accent: 'bg-purple-700'
  }
];

export const DEFAULT_MARQUEE_ITEMS = [
  'Longevity',
  'Optimization',
  'Metabolic Health',
  "Men's Hormones",
  "Women's Hormones",
  'Obesity',
  'Athletic Performance',
  'Diet Optimization',
  'Supplement Protocols',
  'Weight Loss',
  'Injury Prevention',
  'Advanced Diagnostics',
  'DEXA Scans',
  'Disease Prevention',
  'Blood Biomarkers',
  'Care Coordination',
  'Holistic Approach'
];

export const DEFAULT_HOMEPAGE_FAQS = [
  {
    question: 'What is Health Express?',
    answer: 'Health Express is a healthcare platform that helps people discover, compare and arrange healthcare services through participating providers. Services include diagnostics, imaging, home healthcare nursing, genetic testing, and preventive healthcare, depending on location and availability.'
  },
  {
    question: 'How does Health Express work?',
    answer: 'Start by uploading your prescription or medical order, or tell us what healthcare service you need. Health Express helps identify relevant services and participating providers, after which you can review the available option and proceed with booking.'
  },
  {
    question: 'Can I upload a prescription or medical order?',
    answer: 'Yes. You can upload a prescription or medical order through Health Express where the service is supported. Our team or platform can use the information provided to help identify relevant healthcare services.'
  },
  {
    question: 'Can I book healthcare services at home?',
    answer: 'Depending on your location and service availability, Health Express may provide access to home sample collection, nursing and other home healthcare services through participating providers.'
  },
  {
    question: 'Does Health Express provide medical advice?',
    answer: 'Health Express is primarily a healthcare marketplace and coordination platform. Medical diagnosis and treatment decisions should be made with an appropriately qualified healthcare professional. Information provided through the Health Library is intended for education and should not replace professional medical advice.'
  },
  {
    question: 'Where is Health Express available?',
    answer: 'Availability depends on the healthcare service and location. Explore your city or start by telling us what you need, and we can help identify available options.'
  }
];

export const DEFAULT_HOMEPAGE_REVIEWS = [
  {
    name: 'Rajesh Sharma',
    location: 'Indiranagar, Bangalore',
    rating: 5,
    date: '2 days ago',
    review: "Health Express made my father's diabetes and lipid profile testing extremely hassle-free. The phlebotomist came right on time for home collection, and we received 100% accurate NABL verified reports within 6 hours!"
  },
  {
    name: 'Priya Verma',
    location: 'Koramangala, Bangalore',
    rating: 5,
    date: '1 week ago',
    review: 'Outstanding service! Transparent pricing with huge discounts compared to local labs. Their dedicated health manager coordinated everything seamlessly on WhatsApp.'
  },
  {
    name: 'Amitabh Banerjee',
    location: 'Jayanagar, Bangalore',
    rating: 5,
    date: '3 days ago',
    review: 'Very professional team. Booking a CBC test took literally one click, and the digital reports were secure and easy to download. Highly recommended for families.'
  },
  {
    name: 'Sneha Patel',
    location: 'Whitefield, Bangalore',
    rating: 5,
    date: '2 weeks ago',
    review: 'I was struggling to schedule a thyroid profile and X-ray coordination for my mother. Health Express solved it all in one place. Amazing support and fast service!'
  },
  {
    name: 'Vikram Singh',
    location: 'HSR Layout, Bangalore',
    rating: 5,
    date: '5 days ago',
    review: 'Clean, fast, and reliable. The free home collection executive was extremely courteous and followed all safety protocols. 5 stars for accuracy and speed.'
  },
  {
    name: 'Ananya Deshmukh',
    location: 'JP Nagar, Bangalore',
    rating: 5,
    date: 'Yesterday',
    review: 'Super fast report delivery! I got my HbA1c test results in just a few hours. The digital dashboard is very clean and easy to access anytime.'
  }
];

export const DEFAULT_TRUST_STRIP = {
  heading_count: '10,000+',
  heading_prefix: 'Why',
  heading_suffix: 'Patients Trust Health Express',
  features: [
    { image: '/images/trust-strip/nabl_accredited.svg', title: 'NABL', subtitle: 'Accredited Labs', iconBg: 'bg-emerald-50 border-emerald-200' },
    { image: '/images/trust-strip/ontime_sample.svg', title: '30 Min', subtitle: 'Home Sample Collection', iconBg: 'bg-amber-50 border-amber-200' },
    { image: '/images/trust-strip/smart_reports.svg', title: 'Smart Reports', subtitle: 'Fast in 4 Hours', iconBg: 'bg-blue-50 border-blue-200' },
    { image: '/images/trust-strip/doctor_consult.svg', title: 'Free Report', subtitle: 'Doctor Consultation', iconBg: 'bg-purple-50 border-purple-200' }
  ]
};

export const DEFAULT_HOME_SERVICES_INTRO = {
  left_eyebrow: 'The Problem We Solve',
  left_heading: "Healthcare shouldn't feel like a second job.",
  left_intro: 'Finding a provider, comparing prices, arranging appointments, coordinating home services and following up on reports can take more effort than it should.',
  left_subhead: "That's where we come in.",
  left_subcopy: 'Health Express brings the coordination together, helping you navigate healthcare without having to manage every detail yourself.',
  left_points: [
    { title: 'Dedicated Health Manager', desc: 'one point of contact from booking to follow-up' },
    { title: 'Whole-Family Profiles', desc: 'manage parents, spouse & children in one account' },
    { title: 'Transparent Comparison', desc: 'compare diagnostic options & pricing upfront' },
    { title: 'Prescription-to-Booking Help', desc: 'upload any Rx and we arrange the rest' }
  ],
  left_cta: 'Coordinate your Family Care',
  right_eyebrow: 'Our Services',
  right_heading: 'Healthcare needs are different. Your starting point should be simple.',
  right_subtitle: 'Explore the services you need, compare available options and let your Health Manager help coordinate the next steps.',
  tiles: [
    { title: 'Lab Tests', subtitle: 'Blood & pathology panels', image: 'https://images.unsplash.com/photo-1579154204601-01588f351e67?auto=format&fit=crop&w=600&q=80', href: '/services?category=lab-tests' },
    { title: 'Radiology', subtitle: 'MRI, CT, X-Ray & Ultrasound', image: 'https://images.unsplash.com/photo-1516549655169-df83a0774514?auto=format&fit=crop&w=600&q=80', href: '/services?category=imaging' },
    { title: 'Genomics', subtitle: 'DNA & hereditary screening', image: 'https://images.unsplash.com/photo-1532187863486-abf9dbad1b69?auto=format&fit=crop&w=600&q=80', href: '/genomics' },
    { title: 'Health Packages', subtitle: 'Full body preventive checkups', image: '/images/service-health-packages.jpg', href: '/services?category=health-packages' },
    { title: 'Home Nursing', subtitle: 'Trained bedside care at home', image: 'https://images.unsplash.com/photo-1576091160550-2173dba999ef?auto=format&fit=crop&w=600&q=80', href: '/home-nursing-care' },
    { title: 'Telemedicine', subtitle: 'Online doctor consultations', image: 'https://images.unsplash.com/photo-1559839734-2b71ea197ec2?auto=format&fit=crop&w=600&q=80', href: '/telemedicine' }
  ]
};

export const DEFAULT_JOURNEY_STEPS = {
  eyebrow: 'Your Health Express',
  steps: [
    { num: '01', title: 'Book with Ease', description: 'Upload your prescription file or choose diagnostic tests from our catalog in seconds.', image: '/images/journey/step1_book.svg', badgeBg: 'bg-[#fff0e6] border-[#ffd8bf]' },
    { num: '02', title: 'Hassle-Free Home Collection', description: 'Safe & timely sample collection by trained, certified phlebotomists right at your doorstep.', image: '/images/journey/step2_collection.svg', badgeBg: 'bg-[#f3e8ff] border-[#e9d5ff]' },
    { num: '03', title: 'Secure Sample Transfer', description: 'Temperature-controlled and safe sample logistics to accredited NABL processing labs.', image: '/images/journey/step3_transfer.svg', badgeBg: 'bg-[#e0f2fe] border-[#bae6fd]' },
    { num: '04', title: 'Quick & Easy Report Access', description: 'Get verified smart digital PDF reports delivered directly via WhatsApp, SMS, and Email.', image: '/images/journey/step4_reports.svg', badgeBg: 'bg-[#dcfce7] border-[#bbf7d0]' }
  ]
};

export const DEFAULT_ADVANTAGES = {
  heading: 'Why Choose Health Express',
  subtitle: 'The Health Express Advantage',
  items: [
    { image: '/images/advantages/advantage_01_pickup.svg', title: 'Free & On-Time Sample Collection', desc: 'Doorstep pickup by certified phlebotomists', iconBg: 'bg-[#d1f9fb] border-[#b2eff2]' },
    { image: '/images/advantages/advantage_02_nursing.svg', title: 'Professional Home Nursing Care', desc: 'Doctor-prescribed home nursing & eldercare', iconBg: 'bg-[#ffe6f2] border-[#ffcce5]' },
    { image: '/images/advantages/advantage_03_manager.svg', title: 'Free Dedicated Health Manager', desc: '1-on-1 assistance on WhatsApp & phone', iconBg: 'bg-[#fff0e6] border-[#ffd8bf]' },
    { image: '/images/advantages/advantage_04_microscope.svg', title: '100% NABL Accredited Labs', desc: 'High-precision partner diagnostic testing', iconBg: 'bg-[#e6ecff] border-[#d4deff]' },
    { image: '/images/advantages/advantage_05_pricing.svg', title: 'Transparent Pricing', desc: 'Save up to 70% off with zero hidden fees', iconBg: 'bg-[#dcfce7] border-[#bbf7d0]' },
    { image: '/images/advantages/advantage_06_reports.svg', title: 'Fast Smart Digital Reports', desc: 'Verified PDF reports delivered in hours', iconBg: 'bg-[#f3e8ff] border-[#e9d5ff]' }
  ]
};

export const DEFAULT_HEALTH_RECORDS_SECTION = {
  eyebrow: 'Smart Digital Vault',
  heading: 'All Your Health Records in One Secure Locker',
  description: 'Keep family reports, prescriptions, and medical history organized. Access your records from anywhere in the world—just a quick signup away!'
};

export const DEFAULT_SUBPAGES_CONTENT = {
  about: {
    eyebrow: 'OUR MISSION & STORY',
    badge: 'Healthcare Made Personal',
    headline: 'Healthcare is personal.',
    highlight: 'So are we.',
    subtitle: 'Behind every diagnostic test, prescription, or home nursing visit is a person — and a family that cares deeply about them. We are building a simpler way to manage healthcare with total peace of mind.',
    milestones: [
      {
        id: 0,
        year: '2025 • Genesis',
        title: 'The Soft Launch in Bengaluru',
        desc: 'Launched with a core mission: simplify diagnostic blood testing & home nursing through NABL-accredited labs and certified care managers.'
      },
      {
        id: 1,
        year: '2026 • Scale & Quality',
        title: 'Smart Cold Chain & 30-Min Logistics',
        desc: 'Expanded to 100+ partner labs, barcoded specimen tracking, and automated digital health record storage.'
      },
      {
        id: 2,
        year: 'Future • Vision',
        title: 'Unified Family Health Manager',
        desc: 'Building a single connected platform for multi-generational healthcare management across diagnostics, nursing, and specialty care.'
      }
    ]
  },
  how_it_works: {
    eyebrow: 'Simple, supported healthcare',
    headline: 'How Health Express Works',
    subtitle: 'From booking and doorstep collection to verified digital reports, our team helps coordinate each step. Trust and quality are built into the journey with trained professionals, accredited lab partners, and transparent care.'
  },
  home_nursing: {
    eyebrow: 'Small / On-Demand Home Health Needs',
    headline: 'Need something done at home? Just ask.'
  },
  providers: {
    eyebrow: 'B2B Healthcare Network',
    badge: 'Partner Onboarding Active',
    headline: 'Scale Your Healthcare Reach,',
    highlight: 'Powered by Health Express.',
    subtitle: 'Join Bengaluru’s fastest-growing connected healthcare network. We connect verified diagnostic labs, imaging centers, home nursing agencies, pharmacies, and specialty clinics with patients seamlessly.'
  }
};

export const DEFAULT_HOMEPAGE_SERVICE_ROWS = [
  {
    categoryName: 'Lab Test',
    badgeLabel: 'Pathology & Diagnostics',
    subtitle: 'Accurate blood screening and comprehensive health packages delivered at home.',
    reverse: false,
    items: [
      { name: 'Complete Blood Count (CBC)', desc: 'Essential screening test detecting anemia, infections, and blood disorders.', brand: 'Health Express Diagnostics', image: '/images/service-icons/service_cbc.svg', iconStyle: 'bg-rose-50 border-rose-200' },
      { name: 'Thyroid Profile (T3 T4 TSH)', desc: 'Hormone level evaluation to monitor thyroid function and metabolism.', brand: 'Health Express Labs', image: '/images/service-icons/service_thyroid.svg', iconStyle: 'bg-purple-50 border-purple-200' },
      { name: 'HbA1c Diabetes Test', desc: 'Reliable 3-month average blood sugar monitoring report for diabetes control.', brand: 'Health Express Care', image: '/images/service-icons/service_diabetes.svg', iconStyle: 'bg-amber-50 border-amber-200' },
      { name: 'Lipid Profile Test', desc: 'Advanced heart health and cholesterol screening for HDL, LDL, and triglycerides.', brand: 'Health Express Wellness', image: '/images/service-icons/service_heart.svg', iconStyle: 'bg-red-50 border-red-200' }
    ]
  },
  {
    categoryName: 'Home Care',
    badgeLabel: 'At-Home Medical Care',
    subtitle: 'Professional nursing, elder care, and medical assistance right at the comfort of your home.',
    reverse: true,
    items: [
      { name: 'Trained Attendant & Elder Care', desc: 'Compassionate caregivers assisting seniors with daily living and medication.', brand: 'Health Express Home Care', image: '/images/service-icons/service_elder_care.svg', iconStyle: 'bg-emerald-50 border-emerald-200' },
      { name: 'Professional Nursing Care', desc: 'Certified nurses providing wound dressing, injections, and post-surgical care.', brand: 'Health Express Nursing', image: '/images/service-icons/service_nursing_care.svg', iconStyle: 'bg-purple-50 border-purple-200' },
      { name: 'Physiotherapy at Home', desc: 'Expert therapists for joint pain relief, stroke rehab, and mobility recovery.', brand: 'Health Express Rehab', image: '/images/service-icons/service_physio.svg', iconStyle: 'bg-blue-50 border-blue-200' },
      { name: 'Critical & ICU Care at Home', desc: '24/7 dedicated setup with oxygen support, monitors, and medical staff.', brand: 'Health Express Critical', image: '/images/service-icons/service_icu.svg', iconStyle: 'bg-orange-50 border-orange-200' }
    ]
  },
  {
    categoryName: 'Radiology',
    badgeLabel: 'Diagnostic Imaging',
    subtitle: 'High-precision imaging scans powered by cutting-edge technology and expert radiologists.',
    reverse: false,
    items: [
      { name: 'MRI Brain Scan', desc: 'High-resolution neurological imaging for precise diagnosis of brain structures.', brand: 'Health Express Imaging', image: '/images/service-icons/service_mri_brain.svg', iconStyle: 'bg-indigo-50 border-indigo-200' },
      { name: 'CT Chest Scan', desc: 'Detailed thoracic imaging for clear visualization of lung and pulmonary health.', brand: 'Health Express Scans', image: '/images/service-icons/service_ct_chest.svg', iconStyle: 'bg-cyan-50 border-cyan-200' },
      { name: 'Ultrasound Whole Abdomen', desc: 'Non-invasive internal organ screening for liver, kidneys, and pancreas.', brand: 'Health Express Diagnostics', image: '/images/service-icons/service_ultrasound.svg', iconStyle: 'bg-teal-50 border-teal-200' },
      { name: 'Digital Xray', desc: 'Instant low-radiation skeletal and chest imaging for bone and joint injuries.', brand: 'Health Express Radiology', image: '/images/service-icons/service_xray.svg', iconStyle: 'bg-slate-100 border-slate-300' }
    ]
  },
  {
    categoryName: 'Surgery',
    badgeLabel: 'Surgical Care',
    subtitle: 'Advanced minimally invasive procedures performed by expert surgeons with fast recovery.',
    reverse: true,
    items: [
      { name: 'Laser Piles Surgery', desc: 'Advanced pain-free modern procedure ensuring exceptionally fast recovery.', brand: 'Health Express Surgical', image: '/images/service-icons/service_laser_piles.svg', iconStyle: 'bg-amber-50 border-amber-200' },
      { name: 'Laparoscopic Hernia Repair', desc: 'State-of-the-art mesh surgery performed by leading surgical specialists.', brand: 'Health Express Care', image: '/images/service-icons/service_hernia.svg', iconStyle: 'bg-blue-50 border-blue-200' },
      { name: 'Gallbladder Removal', desc: 'Safe and effective keyhole laparoscopic procedure ensuring minimal scarring.', brand: 'Health Express Surgery', image: '/images/service-icons/service_gallbladder.svg', iconStyle: 'bg-emerald-50 border-emerald-200' },
      { name: 'Knee Replacement', desc: 'Advanced orthopedic solutions and rehabilitation to restore full mobility.', brand: 'Health Express Orthopedics', image: '/images/service-icons/service_knee.svg', iconStyle: 'bg-purple-50 border-purple-200' }
    ]
  }
];

export const DEFAULT_SITE_CONTENT_MAP = {
  hero_config: DEFAULT_HERO_CONFIG,
  hero_package_banners: { items: DEFAULT_HERO_PACKAGE_BANNERS },
  contact_info: { ...VERIFIED_CONTACT_INFO },
  marquee_strip: { items: DEFAULT_MARQUEE_ITEMS },
  homepage_faqs: { items: DEFAULT_HOMEPAGE_FAQS },
  homepage_reviews: { items: DEFAULT_HOMEPAGE_REVIEWS },
  trust_strip: DEFAULT_TRUST_STRIP,
  home_services_intro: DEFAULT_HOME_SERVICES_INTRO,
  journey_steps: DEFAULT_JOURNEY_STEPS,
  advantages_section: DEFAULT_ADVANTAGES,
  health_records_section: DEFAULT_HEALTH_RECORDS_SECTION,
  subpages_content: DEFAULT_SUBPAGES_CONTENT,
  homepage_service_rows: { rows: DEFAULT_HOMEPAGE_SERVICE_ROWS }
};

let cachedContentMap = null;
let cacheTimestamp = 0;
const CACHE_TTL_MS = 60 * 1000;

export function invalidateSiteContentCache() {
  cachedContentMap = null;
  cacheTimestamp = 0;
}

/**
 * Pure helper to merge DB rows with default site content blocks.
 */
export function mergeSiteContentRows(rows = [], defaults = DEFAULT_SITE_CONTENT_MAP) {
  const merged = { ...defaults };
  if (!Array.isArray(rows)) return merged;

  for (const row of rows) {
    if (!row?.key || typeof row.content !== 'object' || row.content === null) continue;
    const base = defaults[row.key];
    if (base && typeof base === 'object' && !Array.isArray(base)) {
      merged[row.key] = { ...base, ...row.content };
    } else {
      merged[row.key] = row.content;
    }
  }
  return merged;
}

/**
 * Normalize revolving hero package banners safely.
 */
export function normalizeHeroPackageBanners(content, fallback = DEFAULT_HERO_PACKAGE_BANNERS) {
  const rawItems = Array.isArray(content?.items) ? content.items : Array.isArray(content) ? content : null;
  if (!rawItems || rawItems.length === 0) return fallback;

  const valid = rawItems
    .filter((item) => item && String(item.name || '').trim() && String(item.slug || '').trim())
    .map((item, idx) => ({
      name: String(item.name).trim(),
      slug: String(item.slug).trim(),
      params: Number.isFinite(Number(item.params)) ? Number(item.params) : 0,
      sellingPrice: Number.isFinite(Number(item.sellingPrice)) ? Number(item.sellingPrice) : 0,
      mrp: Number.isFinite(Number(item.mrp)) ? Number(item.mrp) : 0,
      discount: String(item.discount || '').trim(),
      tag: String(item.tag || 'FEATURED').trim(),
      gradient: String(item.gradient || fallback[idx % fallback.length]?.gradient || 'from-[#f5eeff] via-white to-[#e9d8ff]'),
      accent: String(item.accent || fallback[idx % fallback.length]?.accent || 'bg-purple-700')
    }));

  return valid.length > 0 ? valid : fallback;
}

/**
 * Public read: fetch active site content from Supabase (with 60s cache + fallback).
 */
export async function fetchSiteContentMap(forceRefresh = false) {
  if (!forceRefresh && cachedContentMap && Date.now() - cacheTimestamp < CACHE_TTL_MS) {
    return cachedContentMap;
  }

  if (!isSupabaseConfigured || !supabase) {
    return DEFAULT_SITE_CONTENT_MAP;
  }

  try {
    const { data, error } = await supabase
      .from('site_content')
      .select('key, label, category, content, is_active, updated_at')
      .eq('is_active', true);

    if (error) {
      return DEFAULT_SITE_CONTENT_MAP;
    }

    const merged = mergeSiteContentRows(data || [], DEFAULT_SITE_CONTENT_MAP);
    cachedContentMap = merged;
    cacheTimestamp = Date.now();
    return merged;
  } catch {
    return DEFAULT_SITE_CONTENT_MAP;
  }
}

/**
 * Admin read: fetch all CMS blocks (including inactive).
 */
export async function fetchAdminSiteContent() {
  if (!isSupabaseConfigured || !supabase) {
    return {
      success: false,
      error: 'Supabase connection is not configured.',
      items: []
    };
  }

  try {
    const { data, error } = await supabase
      .from('site_content')
      .select('*')
      .order('category', { ascending: true })
      .order('key', { ascending: true });

    if (error) {
      const msg = error.message || '';
      const migrationPending = error.code === '42P01' || msg.includes('site_content');
      return {
        success: false,
        migrationPending,
        error: migrationPending
          ? 'Dynamic Site Content migration (20261226_dynamic_site_content.sql) has not been executed yet.'
          : msg,
        items: []
      };
    }

    return { success: true, items: data || [] };
  } catch (err) {
    return { success: false, error: err.message, items: [] };
  }
}

/**
 * Admin write: upsert a site_content block.
 */
export async function upsertAdminSiteContent({ key, label, category = 'general', content, is_active = true }) {
  if (!isSupabaseConfigured || !supabase) {
    return { success: false, error: 'Supabase connection is not configured.' };
  }
  const cleanKey = String(key || '').trim();
  if (!cleanKey) return { success: false, error: 'Content key is required.' };
  if (!content || typeof content !== 'object') {
    return { success: false, error: 'Content payload must be a valid object.' };
  }

  try {
    const { data, error } = await supabase
      .from('site_content')
      .upsert(
        {
          key: cleanKey,
          label: String(label || cleanKey).trim(),
          category: String(category || 'general').trim(),
          content,
          is_active: Boolean(is_active),
          updated_at: new Date().toISOString()
        },
        { onConflict: 'key' }
      )
      .select()
      .single();

    if (error) return { success: false, error: error.message };
    invalidateSiteContentCache();
    return { success: true, item: data };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

// ---------------------------------------------------------------------------
// PHASE 2: DYNAMIC TELEMEDICINE DOCTORS
// ---------------------------------------------------------------------------

let cachedDoctorsList = null;
let doctorsCacheTimestamp = 0;

export function invalidateDoctorsCache() {
  cachedDoctorsList = null;
  doctorsCacheTimestamp = 0;
}

export function normalizeDoctorRecord(row) {
  if (!row) return null;
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    initials: row.initials || 'DR',
    image: row.image || '',
    gradient: row.gradient || 'from-purple-100 via-violet-50 to-indigo-100',
    avatarBg: row.avatar_bg ?? row.avatarBg ?? 'bg-purple-700',
    designation: row.designation || 'Specialist',
    degree: row.degree || 'MBBS',
    startingPrice: Number(row.starting_price ?? row.startingPrice ?? 499),
    modes: Array.isArray(row.modes) && row.modes.length > 0 ? row.modes : ['Video', 'Audio'],
    availability: row.availability || 'Appointment Required',
    verified: row.verified !== false,
    rating: String(row.rating || '4.9'),
    experience: row.experience || '5+ Years',
    languages: Array.isArray(row.languages) && row.languages.length > 0 ? row.languages : ['English', 'Hindi'],
    bio: row.bio || '',
    conditionsTreated: Array.isArray(row.conditions_treated)
      ? row.conditions_treated
      : Array.isArray(row.conditionsTreated)
        ? row.conditionsTreated
        : [],
    education: Array.isArray(row.education) ? row.education : [],
    consultationIncludes: Array.isArray(row.consultation_includes)
      ? row.consultation_includes
      : Array.isArray(row.consultationIncludes)
        ? row.consultationIncludes
        : [],
    faqs: Array.isArray(row.faqs) ? row.faqs : [],
    customFields: row.custom_fields && typeof row.custom_fields === 'object' ? row.custom_fields : {},
    displayOrder: Number(row.display_order ?? row.displayOrder ?? 100),
    isActive: row.is_active !== false
  };
}

export async function fetchDoctorsList(forceRefresh = false) {
  if (!forceRefresh && cachedDoctorsList && Date.now() - doctorsCacheTimestamp < CACHE_TTL_MS) {
    return cachedDoctorsList;
  }
  if (!isSupabaseConfigured || !supabase) {
    return DOCTORS;
  }
  try {
    const { data, error } = await supabase
      .from('doctors')
      .select('*')
      .eq('is_active', true)
      .order('display_order', { ascending: true })
      .order('created_at', { ascending: true });

    if (error || !Array.isArray(data) || data.length === 0) {
      return DOCTORS;
    }
    const normalized = data.map(normalizeDoctorRecord).filter(Boolean);
    cachedDoctorsList = normalized;
    doctorsCacheTimestamp = Date.now();
    return normalized;
  } catch {
    return DOCTORS;
  }
}

export async function fetchDoctorBySlug(slug) {
  const cleanSlug = String(slug || '').trim();
  if (!cleanSlug) return null;
  if (!isSupabaseConfigured || !supabase) {
    return findDoctorBySlug(cleanSlug);
  }
  try {
    const { data, error } = await supabase
      .from('doctors')
      .select('*')
      .eq('slug', cleanSlug)
      .eq('is_active', true)
      .maybeSingle();

    if (error || !data) {
      return findDoctorBySlug(cleanSlug);
    }
    return normalizeDoctorRecord(data);
  } catch {
    return findDoctorBySlug(cleanSlug);
  }
}

export async function fetchAdminDoctors() {
  if (!isSupabaseConfigured || !supabase) {
    return { success: false, error: 'Supabase connection is not configured.', doctors: [] };
  }
  try {
    const { data, error } = await supabase
      .from('doctors')
      .select('*')
      .order('display_order', { ascending: true })
      .order('created_at', { ascending: true });

    if (error) {
      const msg = error.message || '';
      const migrationPending = error.code === '42P01' || msg.includes('doctors');
      return {
        success: false,
        migrationPending,
        error: migrationPending
          ? 'Dynamic Doctors migration (20261226_dynamic_doctors.sql) has not been executed yet.'
          : msg,
        doctors: []
      };
    }
    return { success: true, doctors: (data || []).map(normalizeDoctorRecord) };
  } catch (err) {
    return { success: false, error: err.message, doctors: [] };
  }
}

function slugifyDoctorName(name) {
  return String(name || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

export async function upsertAdminDoctor(payload) {
  if (!isSupabaseConfigured || !supabase) {
    return { success: false, error: 'Supabase connection is not configured.' };
  }
  const name = String(payload?.name || '').trim();
  if (!name) return { success: false, error: 'Doctor name is required.' };
  const slug = String(payload?.slug || '').trim() || slugifyDoctorName(name);
  if (!slug) return { success: false, error: 'Valid slug is required.' };

  const toArray = (v) =>
    Array.isArray(v)
      ? v.map((s) => String(s).trim()).filter(Boolean)
      : String(v || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);

  const row = {
    slug,
    name,
    initials: String(payload.initials || name.replace(/^Dr\.?\s+/i, '').split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase() || 'DR'),
    image: String(payload.image || '').trim() || null,
    gradient: String(payload.gradient || 'from-purple-100 via-violet-50 to-indigo-100').trim(),
    avatar_bg: String(payload.avatarBg || payload.avatar_bg || 'bg-purple-700').trim(),
    designation: String(payload.designation || 'General Physician').trim(),
    degree: String(payload.degree || 'MBBS').trim(),
    starting_price: Number(payload.startingPrice ?? payload.starting_price ?? 499) || 499,
    modes: toArray(payload.modes?.length ? payload.modes : 'Video, Audio'),
    availability: String(payload.availability || 'Appointment Required').trim(),
    verified: payload.verified !== false,
    rating: String(payload.rating || '4.9').trim(),
    experience: String(payload.experience || '5+ Years').trim(),
    languages: toArray(payload.languages?.length ? payload.languages : 'English, Hindi'),
    bio: String(payload.bio || '').trim(),
    conditions_treated: toArray(payload.conditionsTreated ?? payload.conditions_treated),
    education: Array.isArray(payload.education)
      ? payload.education.map((s) => String(s).trim()).filter(Boolean)
      : String(payload.education || '').split('\n').map((s) => s.trim()).filter(Boolean),
    consultation_includes: Array.isArray(payload.consultationIncludes ?? payload.consultation_includes)
      ? (payload.consultationIncludes ?? payload.consultation_includes).map((s) => String(s).trim()).filter(Boolean)
      : String(payload.consultationIncludes || '').split('\n').map((s) => s.trim()).filter(Boolean),
    faqs: Array.isArray(payload.faqs) ? payload.faqs : [],
    custom_fields: payload.customFields && typeof payload.customFields === 'object' ? payload.customFields : (payload.custom_fields || {}),
    display_order: Number(payload.displayOrder ?? payload.display_order ?? 100) || 100,
    is_active: payload.isActive !== false && payload.is_active !== false,
    updated_at: new Date().toISOString()
  };

  try {
    const query = payload.id
      ? supabase.from('doctors').update(row).eq('id', payload.id).select().single()
      : supabase.from('doctors').insert([row]).select().single();

    const { data, error } = await query;
    if (error) return { success: false, error: error.message };
    invalidateDoctorsCache();
    return { success: true, doctor: normalizeDoctorRecord(data) };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

export async function deleteAdminDoctor(id) {
  if (!id) return { success: false, error: 'Missing doctor ID.' };
  if (!isSupabaseConfigured || !supabase) {
    return { success: false, error: 'Supabase connection is not configured.' };
  }
  try {
    const { error } = await supabase.from('doctors').delete().eq('id', id);
    if (error) return { success: false, error: error.message };
    invalidateDoctorsCache();
    return { success: true };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

// ---------------------------------------------------------------------------
// PHASE 3: DYNAMIC SURGERIES & PROCEDURES
// ---------------------------------------------------------------------------

let cachedSurgeriesList = null;
let surgeriesCacheTimestamp = 0;

export function invalidateSurgeriesCache() {
  cachedSurgeriesList = null;
  surgeriesCacheTimestamp = 0;
}

export function getStaticSurgeriesList() {
  const list = [];
  let order = 1;
  for (const cat of POPULAR_SURGERIES_CATEGORIES) {
    for (const item of cat.items || []) {
      list.push({
        slug: item.slug,
        name: item.name,
        category: cat.category,
        priceNotice: 'Custom package estimate based on hospital & insurance',
        description: `Comprehensive evaluation, specialist selection, and hospital coordination for ${item.name} in India.`,
        whyDone: 'Recommended by surgical specialists for clinical management and restoration of function or aesthetic outcome.',
        preparation: 'Pre-operative investigations, blood work, anaesthesia assessment, and specialist consultation.',
        displayOrder: order++,
        isActive: true
      });
    }
  }
  return list;
}

export function normalizeSurgeryRecord(row) {
  if (!row) return null;
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    category: row.category || 'Specialist Surgical Care',
    priceNotice: row.price_notice ?? row.priceNotice ?? 'Custom package estimate based on hospital & insurance',
    description: row.description || '',
    whyDone: row.why_done ?? row.whyDone ?? '',
    preparation: row.preparation || '',
    customFields: row.custom_fields && typeof row.custom_fields === 'object' ? row.custom_fields : {},
    displayOrder: Number(row.display_order ?? row.displayOrder ?? 100),
    isActive: row.is_active !== false
  };
}

export async function fetchSurgeriesList(forceRefresh = false) {
  if (!forceRefresh && cachedSurgeriesList && Date.now() - surgeriesCacheTimestamp < CACHE_TTL_MS) {
    return cachedSurgeriesList;
  }
  if (!isSupabaseConfigured || !supabase) {
    return getStaticSurgeriesList();
  }
  try {
    const { data, error } = await supabase
      .from('surgeries')
      .select('*')
      .eq('is_active', true)
      .order('display_order', { ascending: true })
      .order('created_at', { ascending: true });

    if (error || !Array.isArray(data) || data.length === 0) {
      return getStaticSurgeriesList();
    }
    const normalized = data.map(normalizeSurgeryRecord).filter(Boolean);
    cachedSurgeriesList = normalized;
    surgeriesCacheTimestamp = Date.now();
    return normalized;
  } catch {
    return getStaticSurgeriesList();
  }
}

export async function fetchSurgeryBySlug(slug) {
  const cleanSlug = String(slug || '').trim();
  if (!cleanSlug) return getSurgeryBySlug(cleanSlug);
  if (!isSupabaseConfigured || !supabase) {
    return getSurgeryBySlug(cleanSlug);
  }
  try {
    const { data, error } = await supabase
      .from('surgeries')
      .select('*')
      .eq('slug', cleanSlug)
      .eq('is_active', true)
      .maybeSingle();

    if (error || !data) {
      return getSurgeryBySlug(cleanSlug);
    }
    return normalizeSurgeryRecord(data);
  } catch {
    return getSurgeryBySlug(cleanSlug);
  }
}

export async function fetchAdminSurgeries() {
  if (!isSupabaseConfigured || !supabase) {
    return { success: false, error: 'Supabase connection is not configured.', surgeries: [] };
  }
  try {
    const { data, error } = await supabase
      .from('surgeries')
      .select('*')
      .order('display_order', { ascending: true })
      .order('created_at', { ascending: true });

    if (error) {
      const msg = error.message || '';
      const migrationPending = error.code === '42P01' || msg.includes('surgeries');
      return {
        success: false,
        migrationPending,
        error: migrationPending
          ? 'Dynamic Surgeries migration (20261226_dynamic_surgeries.sql) has not been executed yet.'
          : msg,
        surgeries: []
      };
    }
    return { success: true, surgeries: (data || []).map(normalizeSurgeryRecord) };
  } catch (err) {
    return { success: false, error: err.message, surgeries: [] };
  }
}

export async function upsertAdminSurgery(payload) {
  if (!isSupabaseConfigured || !supabase) {
    return { success: false, error: 'Supabase connection is not configured.' };
  }
  const name = String(payload?.name || '').trim();
  if (!name) return { success: false, error: 'Surgery name is required.' };
  const slug = String(payload?.slug || '').trim() || slugifyDoctorName(name);
  if (!slug) return { success: false, error: 'Valid slug is required.' };

  const row = {
    slug,
    name,
    category: String(payload.category || 'General Surgery').trim(),
    price_notice: String(payload.priceNotice ?? payload.price_notice ?? 'Custom package estimate based on hospital & insurance').trim(),
    description: String(payload.description || '').trim(),
    why_done: String(payload.whyDone ?? payload.why_done ?? '').trim(),
    preparation: String(payload.preparation || '').trim(),
    custom_fields: payload.customFields && typeof payload.customFields === 'object' ? payload.customFields : (payload.custom_fields || {}),
    display_order: Number(payload.displayOrder ?? payload.display_order ?? 100) || 100,
    is_active: payload.isActive !== false && payload.is_active !== false,
    updated_at: new Date().toISOString()
  };

  try {
    const query = payload.id
      ? supabase.from('surgeries').update(row).eq('id', payload.id).select().single()
      : supabase.from('surgeries').insert([row]).select().single();

    const { data, error } = await query;
    if (error) return { success: false, error: error.message };
    invalidateSurgeriesCache();
    return { success: true, surgery: normalizeSurgeryRecord(data) };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

export async function deleteAdminSurgery(id) {
  if (!id) return { success: false, error: 'Missing surgery ID.' };
  if (!isSupabaseConfigured || !supabase) {
    return { success: false, error: 'Supabase connection is not configured.' };
  }
  try {
    const { error } = await supabase.from('surgeries').delete().eq('id', id);
    if (error) return { success: false, error: error.message };
    invalidateSurgeriesCache();
    return { success: true };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

// ---------------------------------------------------------------------------
// PHASE 4: DYNAMIC HEALTH LIBRARY / BLOGS
// ---------------------------------------------------------------------------

let cachedArticlesList = null;
let articlesCacheTimestamp = 0;

export function invalidateArticlesCache() {
  cachedArticlesList = null;
  articlesCacheTimestamp = 0;
}

export function normalizeArticleRecord(row) {
  if (!row) return null;
  return {
    id: row.id || row.slug,
    dbId: row.id || null,
    slug: row.slug,
    title: row.title || 'Health Guide',
    summary: row.summary || '',
    category: row.category || 'Diagnostics',
    readTime: row.read_time ?? row.readTime ?? '4 min read',
    publishedDate: row.published_date ?? row.publishedDate ?? '',
    author: row.author || 'Health Express Editorial Team',
    verified: row.verified !== false,
    isFeatured: Boolean(row.is_featured ?? row.isFeatured),
    image: row.image || '',
    relatedTest: row.related_test ?? row.relatedTest ?? '',
    keyTakeaways: Array.isArray(row.key_takeaways)
      ? row.key_takeaways
      : Array.isArray(row.keyTakeaways)
        ? row.keyTakeaways
        : [],
    faqs: Array.isArray(row.faqs) ? row.faqs : [],
    content: row.content || '',
    customFields: row.custom_fields && typeof row.custom_fields === 'object' ? row.custom_fields : {},
    isActive: row.is_active !== false && row.isActive !== false,
    inDatabase: Boolean(row.id && !row.isStaticFallback)
  };
}

export function mergeArticlesWithOverrides(dbRows = [], baseArticles = HEALTH_ARTICLES) {
  const bySlug = new Map();
  const newDbArticles = [];

  for (const row of dbRows || []) {
    const norm = normalizeArticleRecord(row);
    if (!norm?.slug) continue;
    bySlug.set(norm.slug, norm);
  }

  const baseSlugs = new Set((baseArticles || []).map((a) => a.slug));
  for (const [slug, norm] of bySlug.entries()) {
    if (!baseSlugs.has(slug) && norm.isActive) {
      newDbArticles.push(norm);
    }
  }

  const mergedBase = [];
  for (const base of baseArticles || []) {
    const override = bySlug.get(base.slug);
    if (override) {
      if (override.isActive) {
        mergedBase.push(override);
      }
    } else {
      mergedBase.push({ ...base, isActive: true, inDatabase: false });
    }
  }

  return [...newDbArticles, ...mergedBase];
}

export async function fetchArticlesList(forceRefresh = false) {
  if (!forceRefresh && cachedArticlesList && Date.now() - articlesCacheTimestamp < CACHE_TTL_MS) {
    return cachedArticlesList;
  }
  if (!isSupabaseConfigured || !supabase) {
    return HEALTH_ARTICLES;
  }
  try {
    const { data, error } = await supabase
      .from('articles')
      .select('*')
      .order('updated_at', { ascending: false });

    if (error || !Array.isArray(data) || data.length === 0) {
      return HEALTH_ARTICLES;
    }
    const merged = mergeArticlesWithOverrides(data, HEALTH_ARTICLES);
    cachedArticlesList = merged;
    articlesCacheTimestamp = Date.now();
    return merged;
  } catch {
    return HEALTH_ARTICLES;
  }
}

export async function fetchArticleBySlug(slug) {
  const cleanSlug = String(slug || '').trim();
  const list = await fetchArticlesList();
  return list.find((a) => a.slug === cleanSlug) || list[0] || HEALTH_ARTICLES[0];
}

export async function fetchAdminArticles() {
  if (!isSupabaseConfigured || !supabase) {
    return { success: false, error: 'Supabase connection is not configured.', articles: HEALTH_ARTICLES };
  }
  try {
    const { data, error } = await supabase
      .from('articles')
      .select('*')
      .order('updated_at', { ascending: false });

    if (error) {
      const msg = error.message || '';
      const migrationPending = error.code === '42P01' || msg.includes('articles');
      return {
        success: false,
        migrationPending,
        error: migrationPending
          ? 'Dynamic Articles migration (20261226_dynamic_articles.sql) has not been executed yet.'
          : msg,
        articles: HEALTH_ARTICLES
      };
    }

    const bySlug = new Map((data || []).map((r) => [r.slug, normalizeArticleRecord(r)]));
    const newOnes = (data || [])
      .filter((r) => !HEALTH_ARTICLES.some((b) => b.slug === r.slug))
      .map(normalizeArticleRecord);

    const combined = [
      ...newOnes,
      ...HEALTH_ARTICLES.map((b) => bySlug.get(b.slug) || { ...b, isActive: true, inDatabase: false })
    ];

    return { success: true, articles: combined };
  } catch (err) {
    return { success: false, error: err.message, articles: HEALTH_ARTICLES };
  }
}

export async function upsertAdminArticle(payload) {
  if (!isSupabaseConfigured || !supabase) {
    return { success: false, error: 'Supabase connection is not configured.' };
  }
  const title = String(payload?.title || '').trim();
  if (!title) return { success: false, error: 'Article title is required.' };
  const slug = String(payload?.slug || '').trim() || slugifyDoctorName(title);
  if (!slug) return { success: false, error: 'Valid slug is required.' };

  const takeaways = Array.isArray(payload.keyTakeaways ?? payload.key_takeaways)
    ? (payload.keyTakeaways ?? payload.key_takeaways).map((s) => String(s).trim()).filter(Boolean)
    : String(payload.keyTakeaways || '').split('\n').map((s) => s.trim()).filter(Boolean);

  const row = {
    slug,
    title,
    summary: String(payload.summary || '').trim(),
    category: String(payload.category || 'Diagnostics').trim(),
    read_time: String(payload.readTime ?? payload.read_time ?? '4 min read').trim(),
    published_date: String(payload.publishedDate ?? payload.published_date ?? new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })).trim(),
    author: String(payload.author || 'Health Express Editorial Team').trim(),
    verified: payload.verified !== false,
    is_featured: Boolean(payload.isFeatured ?? payload.is_featured),
    image: String(payload.image || '').trim() || null,
    related_test: String(payload.relatedTest ?? payload.related_test ?? '').trim() || null,
    key_takeaways: takeaways,
    faqs: Array.isArray(payload.faqs) ? payload.faqs : [],
    content: String(payload.content || '').trim(),
    custom_fields: payload.customFields && typeof payload.customFields === 'object' ? payload.customFields : (payload.custom_fields || {}),
    is_active: payload.isActive !== false && payload.is_active !== false,
    updated_at: new Date().toISOString()
  };

  try {
    const { data, error } = await supabase
      .from('articles')
      .upsert(row, { onConflict: 'slug' })
      .select()
      .single();

    if (error) return { success: false, error: error.message };
    invalidateArticlesCache();
    return { success: true, article: normalizeArticleRecord(data) };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

export async function deleteAdminArticle(dbId) {
  if (!dbId) return { success: false, error: 'Missing database article ID.' };
  if (!isSupabaseConfigured || !supabase) {
    return { success: false, error: 'Supabase connection is not configured.' };
  }
  try {
    const { error } = await supabase.from('articles').delete().eq('id', dbId);
    if (error) return { success: false, error: error.message };
    invalidateArticlesCache();
    return { success: true };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

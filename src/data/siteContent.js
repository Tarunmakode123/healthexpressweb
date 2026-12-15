/**
 * Health Express — Central Structured Website Knowledge Module
 *
 * Pure ES module (Deno Edge Function & React compatible — zero DOM/React dependencies).
 * Designed so sections can later be migrated to a Supabase CMS table if needed.
 *
 * IMPORTANT: Do NOT duplicate live test/package prices here — all service pricing
 * and availability must come dynamically from Supabase (`public.services`).
 */

export const VERIFIED_CONTACT_INFO = {
  brand: 'Health Express',
  phone: '+91 76765 58809',
  whatsapp: '+917676558809',
  email: 'hello@healthexpress.care',
  leadership_email: 'neha@healthexpress.care',
  address: "No 9 VMS Tower, Thambu Chetty Palya Main Rd, Opposite Amma's Pastry, Bengaluru, Karnataka - 560016, India",
  hours: '7:00 AM - 9:00 PM (Monday - Sunday)',
  pilot_city: 'Bengaluru',
};

export const SITE_CONTENT_ENTRIES = [
  {
    id: 'about-health-express',
    section: 'about',
    title: 'About Health Express — Mission, Leadership & Care Coordination',
    keywords: ['about', 'health express', 'healthexpress', 'mission', 'founder', 'neha bhansali', 'ceo', 'who are you', 'company', 'bengaluru'],
    summary: 'Health Express is a technology-enabled healthcare coordination platform in Bengaluru founded by Neha Bhansali, combining NABL partner labs, certified home sample collection, barcoded cold-chain transport, and dedicated human Health Managers.',
    content: 'Founded by Neha Bhansali (Founder & CEO, neha@healthexpress.care), Health Express simplifies family healthcare logistics in Bengaluru. We coordinate NABL-accredited diagnostic lab tests with home sample collection, radiology & imaging at partner centers, genomics screening, preventive health packages, home nursing & caregiving, and surgical guidance—backed by a human Care Manager one WhatsApp message away.',
    url_path: '/about',
  },
  {
    id: 'how-it-works-booking',
    section: 'how-it-works',
    title: 'How Health Express Works — 4-Step Booking & Report Journey',
    keywords: ['how it works', 'how to book', 'booking process', 'steps', 'sample collection', 'reports', 'cold chain', 'whatsapp', 'digital report'],
    summary: '4 steps: (1) Book a test or upload your prescription, (2) Certified phlebotomist visits your home, (3) Temperature-controlled cold-chain transfer to NABL labs, (4) Verified digital PDF reports via WhatsApp, SMS, and Email.',
    content: 'Step 01 Book with Ease: Upload your prescription or choose diagnostic tests from the catalog. Step 02 Hassle-Free Home Collection: Trained, certified phlebotomists collect samples safely at your doorstep. Step 03 Secure Sample Transfer: Temperature-controlled logistics to accredited NABL processing labs. Step 04 Quick & Easy Report Access: Verified digital PDF reports delivered via WhatsApp, SMS, and Email.',
    url_path: '/how-it-works',
  },
  {
    id: 'telemedicine-consultations',
    section: 'telemedicine',
    title: 'Telemedicine & Doctor Consultations',
    keywords: ['telemedicine', 'doctor', 'consultation', 'video call', 'online doctor', 'specialist', 'general physician', 'gynecologist', 'pediatrician', 'dermatologist', 'cardiologist', 'endocrinologist', 'neurologist', 'ophthalmologist'],
    summary: 'Speak with verified MBBS & MD/DM/MS specialists via Video, Audio, or Chat by appointment, with digital prescriptions and Care Manager coordination.',
    content: 'Health Express coordinates telemedicine consultations with verified specialists across General Medicine, Gynaecology, Pediatrics, Dermatology, Cardiology, Endocrinology, Neurology, and Ophthalmology via Video, Audio, and Chat (appointment required, digital prescription included). Contact our WhatsApp Care Desk (+91 76765 58809) or submit a request on the Telemedicine page to schedule.',
    url_path: '/telemedicine',
  },
  {
    id: 'home-nursing-overview',
    section: 'home-nursing',
    title: 'Home Nursing Care, Caregivers & Mother-Baby Japa Support',
    keywords: ['home nursing', 'nurse', 'caregiver', 'elderly care', 'japa', 'postpartum', 'respite care', 'post-operative', 'iv drip', 'injection', 'dressing', 'catheter', 'dementia', 'live-in care'],
    summary: 'Coordinated home nursing, post-hospital/post-operative care, elderly care, patient caregivers, respite care, and traditional Japa caregivers in Bengaluru. Personalized quotation required.',
    content: 'Services include On-Demand Needs (Injection Administration, IV Drip/Infusion, Dressing Change, Catheter Care, Nebulization, Vitals, Blood Sugar/BP Checks, Sample Collection, Medication Administration), Comprehensive Care (Home Nursing, Post-Hospital Recovery, Post-Operative Care, Elderly Care, Patient Caregivers, Respite Care), Specialized Programs (Dementia, Companion, Disability, Live-In Care), and Mother & Baby Japa Caregivers (non-clinical postpartum & newborn assistance; does not substitute for licensed clinical nursing). Pricing requires a personalized quotation based on requirement and duration.',
    url_path: '/home-nursing-care',
  },
  {
    id: 'home-nursing-faqs',
    section: 'home-nursing',
    title: 'Home Nursing Care — Frequently Asked Questions',
    keywords: ['home nursing faq', 'japa caregiver', 'respite care', 'elderly care', 'how quickly can care start', 'family member'],
    summary: 'Answers on arranging home nurses in Bengaluru, Japa postpartum support, elderly care, respite care duration, and requesting care on behalf of a parent or relative.',
    content: 'Health Express coordinates home nursing across select areas in Bengaluru. Family members can request care for parents or relatives. Respite care provides short-term relief from hours to weeks. Japa caregivers provide traditional postpartum and newborn assistance. Care typically starts quickly once requirements, location, duration, and scope are confirmed.',
    url_path: '/home-nursing-care',
  },
  {
    id: 'providers-partnership',
    section: 'providers',
    title: 'For Healthcare Providers — B2B Partner Network & Onboarding',
    keywords: ['provider', 'partner', 'b2b', 'lab partnership', 'onboarding', 'diagnostic lab', 'imaging center', 'pharmacy', 'clinic', 'nabl'],
    summary: 'Diagnostic labs, imaging centers, home nursing agencies, pharmacies, preventive wellness centers, genomics labs, and specialist clinics can apply to join the Health Express network with 0% setup fee.',
    content: 'Health Express connects verified diagnostic labs, imaging centers, home nursing agencies, pharmacies, preventive health centers, genomics labs, and specialist clinics with patients across Bengaluru. Partner benefits include 30-minute avg phlebotomist dispatch, 100% cold-chain temperature logging, 0% partner setup fee, 24/7 dedicated care desk, and zero customer acquisition cost. Facilities can submit an application on the For Providers page or email hello@healthexpress.care.',
    url_path: '/providers',
  },
  {
    id: 'contact-support',
    section: 'contact',
    title: 'Contact Health Express — Support Phone, WhatsApp, Email & Office',
    keywords: ['contact', 'phone', 'whatsapp', 'email', 'address', 'office', 'helpline', 'support', 'hours', 'bengaluru'],
    summary: 'Phone/WhatsApp: +91 76765 58809 | Email: hello@healthexpress.care | Hours: 7:00 AM - 9:00 PM (Mon-Sun) | Office: No 9 VMS Tower, Thambu Chetty Palya Main Rd, Bengaluru - 560016.',
    content: 'Reach Health Express Customer Support & WhatsApp Health Manager at +91 76765 58809 or hello@healthexpress.care between 7:00 AM and 9:00 PM (Monday to Sunday). Registered office: No 9 VMS Tower, Thambu Chetty Palya Main Rd, Opposite Amma\'s Pastry, Bengaluru, Karnataka - 560016, India.',
    url_path: '/contact',
  },
];

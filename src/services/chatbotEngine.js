import { HEX_SPECIFICATION } from '../data/chatbotKnowledge.js';
import { DEFAULT_MESSAGES } from '../utils/whatsapp.js';

/**
 * HEALTH EXPRESS — DETERMINISTIC OFFLINE FALLBACK ENGINE
 *
 * Used ONLY when the live Supabase Edge Function (`ai-chat`) is unreachable.
 * IMPORTANT: Never quotes hardcoded prices, discounts, or service counts.
 */

// Offline fallback never queries static ALL_SERVICES prices.

function evaluateGeographyCoverage(rawQuery) {
  const cleanQuery = rawQuery.toLowerCase().replace(/[^\w\s]/g, ' ').replace(/\s+/g, ' ').trim();

  const externalCities = [
    'indore', 'mumbai', 'delhi', 'pune', 'chennai', 'kolkata', 'hyderabad', 
    'ahmedabad', 'jaipur', 'lucknow', 'chandigarh', 'kochi', 'surat', 'bhopal', 'noida', 'gurgaon'
  ];

  const foundExternal = externalCities.find((c) => cleanQuery.includes(c));
  if (foundExternal) {
    const formattedCity = foundExternal.charAt(0).toUpperCase() + foundExternal.slice(1);
    return {
      isCovered: false,
      locationName: formattedCity,
      text: `Health Express is currently available in select areas of Bengaluru. **${formattedCity}** is not currently covered. I can help you join the waitlist so you can be notified when we expand.\n\nLet me connect you to your Health Manager.`
    };
  }

  const matchedLocality = HEX_SPECIFICATION.geographyPilot.approvedLocalities.find(
    (loc) => cleanQuery.includes(loc.toLowerCase())
  );

  if (matchedLocality || cleanQuery.includes('bengaluru') || cleanQuery.includes('bangalore')) {
    const area = matchedLocality || 'Bengaluru';
    return {
      isCovered: true,
      locationName: area,
      text: `📍 **Pilot Coverage Confirmed**: Health Express provides services in **${area}**, Bengaluru! (${HEX_SPECIFICATION.geographyPilot.homeNursingCoverageNote})`
    };
  }

  return {
    isCovered: null,
    locationName: null,
    text: `Health Express is currently available in select areas of Bengaluru. This area is not currently covered. I can help you join the waitlist so you can be notified when we expand.\n\nLet me connect you to your Health Manager.`
  };
}

/**
 * Main HEX Engine decision pipeline
 */
export function processUserMessage(rawQuery, currentPath = '/', userContext = {}) {
  const cleanQuery = rawQuery.toLowerCase().replace(/[^\w\s]/g, ' ').replace(/\s+/g, ' ').trim();
  const ESCALATION = "Let me connect you to your Health Manager.";

  // ----------------------------------------------------
  // 0. GENERAL GREETINGS & SALUTATIONS
  // ----------------------------------------------------
  const greetings = ['hi', 'hello', 'hey', 'greetings', 'namaste', 'hi hex', 'hello hex', 'good morning', 'good evening', 'good afternoon', 'hy', 'hola'];
  if (greetings.includes(cleanQuery) || cleanQuery === 'hi' || cleanQuery === 'hello' || cleanQuery === 'hey') {
    return {
      intent: 'GREETING',
      text: `${HEX_SPECIFICATION.agentIdentity.greeting}\n\nI am your **HealthExpress Care Assistant**. I can explain diagnostic services, home nursing care, pilot coverage in Bengaluru, or connect you with your Health Manager.`,
      quickReplies: [
        { label: "🧪 Lab Diagnostics", action: "nav_services" },
        { label: "🏡 Home Nursing Care", action: "whatsapp_service_nursing" },
        { label: "📄 Upload Prescription", action: "open_upload_modal" },
        { label: "📍 Bengaluru Coverage", action: "whatsapp_locality" },
        { label: "💬 Connect with Health Manager", action: "whatsapp_general" }
      ],
      whatsappMsg: DEFAULT_MESSAGES.general
    };
  }

  // ----------------------------------------------------
  // 1. IDENTITY & WHO ARE YOU INTENT (Section 3 & Rule 1)
  // ----------------------------------------------------
  if (
    cleanQuery.includes('who are you') || 
    cleanQuery.includes('who is hex') || 
    cleanQuery.includes('what is your name') || 
    cleanQuery.includes('tell me about yourself') || 
    cleanQuery.includes('who created you') || 
    cleanQuery.includes('what do you do') || 
    cleanQuery.includes('how can you help') ||
    cleanQuery.includes('who are u') ||
    cleanQuery === 'hex'
  ) {
    return {
      intent: 'IDENTITY_QUERY',
      text: `${HEX_SPECIFICATION.agentIdentity.greeting}\n\nI am your **HealthExpress Care Assistant**. I can explain diagnostic services, home nursing care, pilot coverage in Bengaluru, or connect you directly with your Health Manager.`,
      quickReplies: [
        { label: "🧪 Lab Diagnostics", action: "nav_services" },
        { label: "🏡 Home Nursing Care", action: "whatsapp_service_nursing" },
        { label: "📄 Upload Prescription", action: "open_upload_modal" },
        { label: "📍 Bengaluru Coverage", action: "whatsapp_locality" }
      ],
      whatsappMsg: DEFAULT_MESSAGES.general
    };
  }

  // ----------------------------------------------------
  // 1A. ABOUT HEALTH EXPRESS INTENT
  // ----------------------------------------------------
  if (
    cleanQuery.includes('about healthexpress') || 
    cleanQuery.includes('about health express') || 
    cleanQuery.includes('tell me about healthexpress') || 
    cleanQuery.includes('tell me about health express') || 
    cleanQuery.includes('what is healthexpress') || 
    cleanQuery.includes('what is health express') || 
    cleanQuery.includes('who is healthexpress') || 
    cleanQuery.includes('who is health express') || 
    cleanQuery.includes('what does healthexpress do') || 
    cleanQuery.includes('what does health express do') || 
    cleanQuery.includes('about us') ||
    cleanQuery.includes('tell me about your company')
  ) {
    return {
      intent: 'ABOUT_HEALTHEXPRESS',
      text: `🏥 **About Health Express**\n\nHealth Express is your dedicated technology-enabled personal health manager in Bengaluru! We simplify and coordinate healthcare for you and your family:\n\n• 🔬 **NABL Diagnostics**: Blood & pathology tests with home sample collection across serviceable Bengaluru PIN codes.\n• 🩻 **Radiology & Imaging**: MRI, CT, Ultrasound & X-Rays at accredited partner centers.\n• 🏡 **Home Care & Nursing**: Professional nurses, elderly caregivers, and Japa care at home.\n• 🧬 **Genetics & Genomics**: DNA screening & hereditary risk profiling.\n• 🩺 **Surgery Assistance**: Expert surgical second opinions & hospital admission coordination.`,
      quickReplies: [
        { label: "🧪 Explore All Services", action: "nav_services" },
        { label: "📄 Upload Prescription", action: "open_upload_modal" },
        { label: "📍 Bengaluru Coverage", action: "whatsapp_locality" },
        { label: "💬 Connect with Health Manager", action: "whatsapp_general" }
      ],
      whatsappMsg: DEFAULT_MESSAGES.general
    };
  }

  // ----------------------------------------------------
  // 1B. SERVICES OVERVIEW INTENT
  // ----------------------------------------------------
  if (
    cleanQuery.includes('what are your services') || 
    cleanQuery.includes('what services') || 
    cleanQuery.includes('services offered') || 
    cleanQuery.includes('services available') || 
    cleanQuery.includes('list of services') || 
    cleanQuery.includes('all services') || 
    cleanQuery.includes('show services') || 
    cleanQuery.includes('what do you offer') || 
    cleanQuery.includes('what do you provide') || 
    cleanQuery.includes('what can i book') || 
    cleanQuery.includes('our services') || 
    cleanQuery.includes('services list') || 
    cleanQuery.includes('type of services') || 
    cleanQuery.includes('how many services') ||
    cleanQuery.includes('total services') ||
    cleanQuery.includes('count of services') ||
    cleanQuery.includes('number of services') ||
    cleanQuery === 'services' || 
    cleanQuery === 'service'
  ) {
    return {
      intent: 'SERVICES_OVERVIEW',
      text: `🧪 **Health Express Services (Bengaluru Pilot)**\n\nWe coordinate healthcare services at home or at accredited partner centers:\n\n1. 🔬 **Lab Diagnostics**: NABL blood & pathology tests with home sample collection.\n2. 🩻 **Radiology & Imaging**: X-Rays, Ultrasound, MRI & CT Scans at accredited partner centers.\n3. 🏥 **Health Packages**: Full Body Checkups & preventive screening.\n4. 🧬 **Genetics & Genomics**: DNA screening & hereditary risk profiling.\n5. 🏡 **Home Nursing & Care**: Professional nurses, elderly care, Japa care & recovery support.\n6. 🩺 **Surgery Coordination**: Surgical second opinions & hospital admission guidance.\n\nPlease browse the live catalog or connect with your Health Manager for current pricing.`,
      quickReplies: [
        { label: "🧪 Lab Diagnostics", action: "nav_services" },
        { label: "🏥 Health Packages", action: "nav_services" },
        { label: "🏡 Home Nursing Care", action: "whatsapp_service_nursing" },
        { label: "📄 Upload Prescription", action: "open_upload_modal" },
        { label: "💬 Talk to Health Manager", action: "whatsapp_general" }
      ],
      whatsappMsg: DEFAULT_MESSAGES.general
    };
  }

  // ----------------------------------------------------
  // 1C. HOW IT WORKS / HOW TO BOOK INTENT
  // ----------------------------------------------------
  if (
    cleanQuery.includes('how does it work') || 
    cleanQuery.includes('how it works') || 
    cleanQuery.includes('how to book') || 
    cleanQuery.includes('how to order') || 
    cleanQuery.includes('how to get tested') || 
    cleanQuery.includes('process of booking') || 
    cleanQuery.includes('booking process')
  ) {
    return {
      intent: 'HOW_IT_WORKS',
      text: `⚡ **How Health Express Works**\n\n1️⃣ **Browse & Select**: Choose from our live catalog of lab tests, checkup packages, or home nursing services.\n2️⃣ **Book or Upload**: Schedule your preferred time slot or upload your prescription directly.\n3️⃣ **Doorstep Service**: NABL-certified phlebotomist visits your home for sample collection.\n4️⃣ **Digital Reports**: Verified digital reports delivered to your phone & WhatsApp.\n\nNeed assistance choosing a test or uploading a prescription?`,
      quickReplies: [
        { label: "🧪 Browse Services", action: "nav_services" },
        { label: "📄 Upload Prescription", action: "open_upload_modal" },
        { label: "💬 Chat with Health Manager", action: "whatsapp_general" }
      ],
      whatsappMsg: DEFAULT_MESSAGES.general
    };
  }

  // ----------------------------------------------------
  // 1D. CONTACT & HELPLINE INTENT
  // ----------------------------------------------------
  if (
    cleanQuery.includes('contact number') || 
    cleanQuery.includes('phone number') || 
    cleanQuery.includes('whatsapp number') || 
    cleanQuery.includes('customer care') || 
    cleanQuery.includes('helpline') || 
    cleanQuery.includes('contact detail') || 
    cleanQuery.includes('office address') || 
    cleanQuery.includes('support email') || 
    cleanQuery === 'contact' || 
    cleanQuery === 'phone' || 
    cleanQuery === 'whatsapp'
  ) {
    return {
      intent: 'CONTACT_QUERY',
      text: `📞 **Health Express Contact & Support**\n\n• **WhatsApp / Support Line**: +91 76765 58809\n• **Support Email**: hello@healthexpress.care\n• **Registered Office**: No 9 VMS Tower, Thambu Chetty Palya Main Rd, Bengaluru - 560016\n• **Operating Hours**: 7:00 AM – 9:00 PM (Monday – Sunday)\n\nClick below to connect with your Health Manager directly on WhatsApp!`,
      quickReplies: [
        { label: "💬 Connect on WhatsApp", action: "whatsapp_general" },
        { label: "📄 Upload Prescription", action: "open_upload_modal" }
      ],
      whatsappMsg: DEFAULT_MESSAGES.general
    };
  }

  // ----------------------------------------------------
  // 1E. GENERAL PRICING & COST INTENT
  // ----------------------------------------------------
  if (
    cleanQuery.includes('price list') || 
    cleanQuery.includes('pricing details') || 
    cleanQuery.includes('cost of tests') || 
    cleanQuery.includes('test charges') || 
    cleanQuery.includes('price catalog') || 
    cleanQuery === 'pricing' || 
    cleanQuery === 'price' || 
    cleanQuery === 'cost' || 
    cleanQuery === 'charges'
  ) {
    return {
      intent: 'PRICING_QUERY',
      text: `💰 **Live Pricing & Quotations**\n\nHealth Express displays live NABL lab prices and discounts directly on our Services catalog.\n\n• **Lab Diagnostics, Radiology & Health Packages**: Check live prices on the Services page.\n• **Home Nursing & Surgery**: Personalized quotation based on clinical requirement.\n\n${ESCALATION}`,
      quickReplies: [
        { label: "🧪 Browse All Prices", action: "nav_services" },
        { label: "💬 Request Free Quotation", action: "whatsapp_general" }
      ],
      whatsappMsg: "Namaste Health Express! I would like a price estimate for my healthcare requirement."
    };
  }

  // ----------------------------------------------------
  // 1F. CATEGORY-SPECIFIC OVERVIEWS (No hardcoded prices)
  // ----------------------------------------------------
  if (cleanQuery === 'lab tests' || cleanQuery === 'lab test' || cleanQuery === 'blood tests' || cleanQuery === 'blood test' || cleanQuery === 'pathology') {
    return {
      intent: 'LAB_TESTS_OVERVIEW',
      text: `🔬 **Lab Diagnostics & Pathology Tests**\n\nHealth Express coordinates NABL-accredited lab tests with home sample collection across serviceable Bengaluru PIN codes. Browse our live catalog for current test prices and preparation details.`,
      quickReplies: [
        { label: "🧪 Browse Lab Tests", action: "nav_services" },
        { label: "📄 Upload Prescription", action: "open_upload_modal" },
        { label: "💬 Ask Health Manager", action: "whatsapp_general" }
      ],
      whatsappMsg: DEFAULT_MESSAGES.general
    };
  }

  if (cleanQuery === 'health packages' || cleanQuery === 'health package' || cleanQuery === 'full body checkup' || cleanQuery === 'full body checkups' || cleanQuery === 'master health checkup') {
    return {
      intent: 'HEALTH_PACKAGES_OVERVIEW',
      text: `🏥 **Preventive Health Packages**\n\nHealth Express provides comprehensive preventive health screening packages collected directly at home. Please check the live catalog for current package inclusions and pricing.`,
      quickReplies: [
        { label: "🏥 Explore Health Packages", action: "nav_services" },
        { label: "💬 Book Package via WhatsApp", action: "whatsapp_general" }
      ],
      whatsappMsg: "Namaste Health Express! I am interested in booking a Full Body Health Package."
    };
  }

  if (cleanQuery === 'radiology' || cleanQuery === 'imaging' || cleanQuery === 'scans' || cleanQuery === 'mri scan' || cleanQuery === 'ct scan' || cleanQuery === 'ultrasound' || cleanQuery === 'xray') {
    return {
      intent: 'RADIOLOGY_IMAGING_OVERVIEW',
      text: `🩻 **Radiology & Diagnostic Imaging**\n\nHealth Express coordinates diagnostic imaging (MRI, CT, Ultrasound, X-Ray) at NABL & NABH accredited centers in Bengaluru. Check the live catalog or connect with your Health Manager for current pricing and slots.`,
      quickReplies: [
        { label: "🩻 Browse Imaging Scans", action: "nav_services" },
        { label: "💬 Book Scan Slot on WhatsApp", action: "whatsapp_general" }
      ],
      whatsappMsg: "Namaste Health Express! I would like to book a radiology scan (MRI / CT / Ultrasound / X-Ray)."
    };
  }

  // ----------------------------------------------------
  // 2. EMERGENCY MEDICAL SAFETY CHECK (Rule 11)
  // ----------------------------------------------------
  if (
    cleanQuery.includes('emergency') || 
    cleanQuery.includes('heart attack') || 
    cleanQuery.includes('chest pain') || 
    cleanQuery.includes('stroke') || 
    cleanQuery.includes('unconscious') || 
    cleanQuery.includes('severe bleeding')
  ) {
    return {
      intent: 'EMERGENCY_RESPONSE',
      text: "🚨 **Immediate Medical Notice**: If you or someone around you is experiencing a medical emergency, chest pain, or severe breathing distress, please call emergency services (108 / 112) or reach the nearest hospital immediately.\n\nHealth Express is a service coordination manager and not an emergency triage service.",
      quickReplies: [
        { label: "Connect with Health Manager", action: "whatsapp_general" }
      ],
      whatsappMsg: DEFAULT_MESSAGES.general
    };
  }

  // ----------------------------------------------------
  // 3. MEDICAL ADVICE & CLINICAL DIAGNOSIS BOUNDARY (Rule 11)
  // ----------------------------------------------------
  if (
    cleanQuery.includes('diagnose') || 
    cleanQuery.includes('symptom') || 
    cleanQuery.includes('medicine for') || 
    cleanQuery.includes('cure') || 
    cleanQuery.includes('treatment for') || 
    cleanQuery.includes('dosage') || 
    cleanQuery.includes('prescribe') ||
    cleanQuery.includes('dawa') ||
    cleanQuery.includes('report result mean')
  ) {
    return {
      intent: 'MEDICAL_ADVICE_REQUEST',
      text: HEX_SPECIFICATION.exampleResponses.medicalAdvice,
      quickReplies: [
        { label: "Connect to Health Manager", action: "whatsapp_general" },
        { label: "Upload Prescription", action: "open_upload_modal" }
      ],
      whatsappMsg: "Namaste Health Express! I need medical coordination assistance for my healthcare requirement."
    };
  }

  // ----------------------------------------------------
  // 4. HUMAN HANDOFF & CALLBACK REQUESTS (Rule 13)
  // ----------------------------------------------------
  if (
    cleanQuery.includes('call me') || 
    cleanQuery.includes('callback') || 
    cleanQuery.includes('phone call') || 
    cleanQuery.includes('call back')
  ) {
    return {
      intent: 'CALLBACK_REQUEST',
      text: HEX_SPECIFICATION.exampleResponses.callback,
      quickReplies: [
        { label: "Connect on WhatsApp", action: "whatsapp_general" }
      ],
      whatsappMsg: "Namaste Health Express! I am requesting a callback from the Health Manager team."
    };
  }

  if (
    cleanQuery.includes('talk to human') || 
    cleanQuery.includes('connect to agent') || 
    cleanQuery.includes('speak to manager') || 
    cleanQuery.includes('customer care') || 
    cleanQuery.includes('human support') ||
    cleanQuery.includes('human request')
  ) {
    return {
      intent: 'HUMAN_REQUEST',
      text: HEX_SPECIFICATION.exampleResponses.humanRequest,
      quickReplies: [
        { label: "Chat with Health Manager", action: "whatsapp_general" }
      ],
      whatsappMsg: "Namaste Health Express! I would like to speak directly with my Health Manager."
    };
  }

  // ----------------------------------------------------
  // 5. GEOGRAPHY, PILOT COVERAGE & OUT-OF-AREA WAITLIST (Rules 7 & 17)
  // ----------------------------------------------------
  const isCoverageQuery = 
    cleanQuery.includes('mumbai') || 
    cleanQuery.includes('indore') || 
    cleanQuery.includes('delhi') || 
    cleanQuery.includes('pune') || 
    cleanQuery.includes('chennai') || 
    cleanQuery.includes('kolkata') || 
    cleanQuery.includes('hyderabad') || 
    cleanQuery.includes('ahmedabad') || 
    cleanQuery.includes('jaipur') || 
    cleanQuery.includes('available in') || 
    cleanQuery.includes('service available') || 
    cleanQuery.includes('area') || 
    cleanQuery.includes('location') || 
    cleanQuery.includes('city') || 
    cleanQuery.includes('coverage') || 
    cleanQuery.includes('where do you') || 
    cleanQuery.includes('bengaluru') || 
    cleanQuery.includes('bangalore') ||
    HEX_SPECIFICATION.geographyPilot.approvedLocalities.some((loc) => cleanQuery.includes(loc.toLowerCase()));

  if (isCoverageQuery) {
    const geoResult = evaluateGeographyCoverage(rawQuery);
    return {
      intent: 'COVERAGE_QUERY',
      text: geoResult.text,
      quickReplies: [
        { label: "Check Availability on WhatsApp", action: "whatsapp_locality" }
      ],
      whatsappMsg: `Namaste Health Express! Is service available in my area: "${rawQuery}"?`
    };
  }

  // ----------------------------------------------------
  // 6. OPERATIONAL ACTIONS: BOOKING / PAYMENT / CANCEL (Rule 12)
  // ----------------------------------------------------
  if (
    cleanQuery.includes('book service') || 
    cleanQuery.includes('book appointment') || 
    cleanQuery.includes('schedule test') || 
    cleanQuery.includes('pay now') || 
    cleanQuery.includes('cancel order') || 
    cleanQuery.includes('reschedule')
  ) {
    return {
      intent: 'BOOKING_PAYMENT_CANCEL',
      text: `HealthExpress Assistant is an informational and navigation assistant. I do not directly execute bookings, payments, or operational cancellations.\n\n${ESCALATION}`,
      quickReplies: [
        { label: "Connect to Health Manager", action: "whatsapp_general" }
      ],
      whatsappMsg: `Namaste Health Express! I would like assistance with: ${rawQuery}`
    };
  }

  // ----------------------------------------------------
  // 7. PRESCRIPTION / MEDICAL ORDER (Rule 14)
  // ----------------------------------------------------
  if (
    cleanQuery.includes('prescription') || 
    cleanQuery.includes('rx') || 
    cleanQuery.includes('doctor note') || 
    cleanQuery.includes('upload order')
  ) {
    return {
      intent: 'PRESCRIPTION_UPLOAD',
      text: HEX_SPECIFICATION.exampleResponses.prescription,
      quickReplies: [
        { label: "📄 Upload Prescription File", action: "open_upload_modal" },
        { label: "💬 Send via WhatsApp", action: "whatsapp_prescription" }
      ],
      whatsappMsg: DEFAULT_MESSAGES.prescription
    };
  }

  // ----------------------------------------------------
  // 8. PROVIDER NEUTRALITY CHECK (Rule 10)
  // ----------------------------------------------------
  if (
    cleanQuery.includes('best doctor') || 
    cleanQuery.includes('best hospital') || 
    cleanQuery.includes('top provider') || 
    cleanQuery.includes('best lab') || 
    cleanQuery.includes('recommend provider')
  ) {
    return {
      intent: 'PROVIDER_RECOMMENDATION_REQUEST',
      text: `Health Express presents factual information regarding partner laboratories, imaging centers, and accredited nursing staff. We do not rank or recommend specific providers so you can make an informed choice.\n\n${ESCALATION}`,
      quickReplies: [
        { label: "Explore Diagnostic Partners", action: "nav_services" },
        { label: "Connect to Health Manager", action: "whatsapp_general" }
      ],
      whatsappMsg: "Namaste Health Express! I would like details about your accredited provider options."
    };
  }

  // ----------------------------------------------------
  // 9. COMING SOON SERVICES CHECK (Rule 6)
  // ----------------------------------------------------
  const comingSoonMatch = HEX_SPECIFICATION.comingSoonServices.find(
    (cs) => cleanQuery.includes(cs.id) || cleanQuery.includes(cs.name.toLowerCase())
  );
  if (comingSoonMatch || cleanQuery.includes('telemedicine') || cleanQuery.includes('pharmacy') || cleanQuery.includes('wellness') || cleanQuery.includes('chronic')) {
    return {
      intent: 'COMING_SOON',
      text: `${HEX_SPECIFICATION.exampleResponses.comingSoon}\n\n${comingSoonMatch ? comingSoonMatch.name + ': ' + comingSoonMatch.description : 'Telemedicine, Pharmacy, and Wellness features are scheduled for our upcoming release.'}`,
      quickReplies: [
        { label: "View Active Live Services", action: "nav_services" },
        { label: "Talk to Health Manager", action: "whatsapp_general" }
      ],
      whatsappMsg: "Namaste Health Express! Please inform me when your upcoming services launch."
    };
  }

  // ----------------------------------------------------
  // 10. HOME NURSING & CARE TAXONOMY QUERY (Section 5)
  // ----------------------------------------------------
  if (
    cleanQuery.includes('nursing') || 
    cleanQuery.includes('caregiver') || 
    cleanQuery.includes('japa') || 
    cleanQuery.includes('elderly care') || 
    cleanQuery.includes('post op') || 
    cleanQuery.includes('dementia') ||
    cleanQuery.includes('respite')
  ) {
    return {
      intent: 'HOME_NURSING_TAXONOMY',
      text: `🏡 **Home Nursing & Care Services (LIVE)**\n\nHealth Express provides broader home care coverage across Bengaluru:\n• **Nursing & Clinical**: Home Nursing Care, Post-Operative Care, Recovery Care\n• **Everyday & Family**: Elderly Care, Patient Caregivers, Respite Care\n• **Mother & Baby**: Japa Caregivers, Postpartum & Newborn Support\n• **Specialized Care**: Dementia Care, Companion Care, Disability Care\n\n💰 **Pricing Rule**: Home Nursing requires a personalized quotation based on clinical scope.\n\n${ESCALATION}`,
      quickReplies: [
        { label: "Request Home Care Quotation", action: "whatsapp_service_nursing" }
      ],
      whatsappMsg: "Namaste Health Express! I am interested in Home Healthcare & Nursing in Bengaluru. Please provide a quotation."
    };
  }

  // ----------------------------------------------------
  // 11. LIVE CATALOG UNAVAILABLE / GOLDEN RULE FALLBACK
  // ----------------------------------------------------
  return {
    intent: 'LIVE_DATA_UNAVAILABLE_HANDOFF',
    text: `Live catalog pricing and availability could not be retrieved right now. Please browse the Services page or let me connect you to your Health Manager for the latest details.`,
    quickReplies: [
      { label: "🧪 Browse Live Services", action: "nav_services" },
      { label: "Connect to Health Manager", action: "whatsapp_general" },
      { label: "Send Prescription", action: "whatsapp_prescription" }
    ],
    whatsappMsg: `Namaste Health Express! I have a question regarding: "${rawQuery}". Please assist me.`
  };
}

export async function processUserMessageAsync(rawQuery, currentPath = '/', userContext = {}) {
  return processUserMessage(rawQuery, currentPath, userContext);
}

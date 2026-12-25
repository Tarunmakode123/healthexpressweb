import React, { useState, useEffect } from 'react';
import { DEFAULT_SUBPAGES_CONTENT, fetchSiteContentMap } from '../../services/cmsService';
import { 
  Building2, ShieldCheck, TrendingUp, Handshake, Send, Mail, CheckCircle2, 
  MessageSquare, Sparkles, Zap, ArrowRight, Activity, Clock
} from 'lucide-react';
import { openWhatsApp, DEFAULT_MESSAGES } from '../../utils/whatsapp';
import { supabase, isSupabaseConfigured } from '../../lib/supabase';
import { useAuth } from '../../context/AuthContext';
import { submitVendorApplication } from '../../services/onboardingService';
import CitySearchSelect from '../../components/common/CitySearchSelect';
import {
  ProviderLabIcon, ProviderImagingIcon, ProviderNursingIcon, ProviderPharmacyIcon,
  ProviderPreventiveIcon, ProviderGenomicsIcon, ProviderClinicIcon,
  ZeroCacIcon, CareManagerPartnerIcon, PartnerTrustBadgeIcon,
  DispatchClockIcon, ColdChainTempIcon, ZeroFeeIcon, Desk247Icon
} from '../../components/common/ProviderIcons';

export default function ProvidersPage() {
  const { session } = useAuth();
  const [providersCopy, setProvidersCopy] = useState(DEFAULT_SUBPAGES_CONTENT.providers);

  useEffect(() => {
    let active = true;
    fetchSiteContentMap().then((map) => {
      if (active && map?.subpages_content?.providers) {
        setProvidersCopy({ ...DEFAULT_SUBPAGES_CONTENT.providers, ...map.subpages_content.providers });
      }
    });
    return () => { active = false; };
  }, []);
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [activeProviderType, setActiveProviderType] = useState('Diagnostic Lab');
  const [dailyCapacity, setDailyCapacity] = useState('50-200');
  
  const [formData, setFormData] = useState({
    providerName: '',
    contactPerson: '',
    email: '',
    phone: '',
    providerType: 'Diagnostic Lab',
    city: 'Bengaluru',
    accreditation: 'NABL Accredited',
    message: ''
  });

  const providerTypesData = [
    {
      id: 'Diagnostic Lab',
      icon: ProviderLabIcon,
      title: 'Diagnostic Laboratories & Pathology',
      highlight: 'Home Sample Collection Logistics & Automated Digital Reporting',
      benefits: [
        'Zero phlebotomist overhead — Health Express dispatches certified sample collectors.',
        'Barcoded cold-chain sample transport with live temperature tracking.',
        'Direct PDF/JSON digital report sync into patient backend account.'
      ]
    },
    {
      id: 'Imaging Center',
      icon: ProviderImagingIcon,
      title: 'Imaging & Radiology Centers',
      highlight: 'Prioritized Appointment Scheduling & Fast DICOM Delivery',
      benefits: [
        'Connect directly with patients seeking MRI, CT, Ultrasound, and X-Ray scans.',
        'Automated appointment slot locking with pre-procedure prep instructions.',
        'Digital radiology link delivery directly to patient mobile portal.'
      ]
    },
    {
      id: 'Home Nursing Agency',
      icon: ProviderNursingIcon,
      title: 'Home Healthcare & Nursing Agencies',
      highlight: 'Continuous Care Deployment & Verified Nurse Matching',
      benefits: [
        'Receive qualified patient requests for post-op care, IV therapy, and elderly support.',
        'Dedicated care coordinator manages patient communication & billing.',
        'Standardized vital log reporting & daily progress notes.'
      ]
    },
    {
      id: 'Pharmacy Partner',
      icon: ProviderPharmacyIcon,
      title: 'Medicines & Pharmacy Partners',
      highlight: 'Prescription Order Fulfillment & Express Local Delivery',
      benefits: [
        'Fulfill verified prescription medicine orders for home care patients across Bengaluru.',
        'Seamless integration with Health Express care managers for dosage confirmation.',
        'Fast-track doorstep delivery dispatch with digital payment receipting.'
      ]
    },
    {
      id: 'Preventive Health',
      icon: ProviderPreventiveIcon,
      title: 'Preventive Health & Wellness Centers',
      highlight: 'Comprehensive Health Screening & Executive Packages',
      benefits: [
        'Partner on multi-parameter executive checkups, cardiac risk screens, and diabetes management.',
        'Automated patient reminder loops for annual and semi-annual health checkups.',
        'Digital wellness summary distribution directly to patient vaults.'
      ]
    },
    {
      id: 'Genomics Lab',
      icon: ProviderGenomicsIcon,
      title: 'Genomics & Precision Medicine Labs',
      highlight: 'Saliva & Blood Specimen Logistics & Genetic Counselor Review',
      benefits: [
        'Expand hereditary risk panels & pharmacogenomics reach across Bengaluru.',
        'Secure specimen handling & fast-track digital reporting.',
        'Coordinated post-report genetic counselor consultation scheduling.'
      ]
    },
    {
      id: 'Specialist Clinic',
      icon: ProviderClinicIcon,
      title: 'Specialist & Surgical Guidance Centers',
      highlight: 'Coordinated Surgical Guidance & Patient Referral Routing',
      benefits: [
        'Connect with patients needing specialist opinions, surgical guidance, and post-op care.',
        'Dedicated care coordinator manages referral records and follow-up slots.',
        'Direct care manager communication loop for pre-op & post-op coordination.'
      ]
    }
  ];

  const currentProviderInfo = providerTypesData.find(p => p.id === activeProviderType) || providerTypesData[0];

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setSubmitError('');

    const payload = {
      full_name: `${formData.providerName.trim()} (${formData.contactPerson.trim()})`,
      phone_e164: formData.phone.trim(),
      city: formData.city.trim(),
      status: 'provider_pending',
      notes: JSON.stringify({
        source: 'provider_application',
        providerName: formData.providerName.trim(),
        contactPerson: formData.contactPerson.trim(),
        email: formData.email.trim(),
        phone: formData.phone.trim(),
        providerType: formData.providerType,
        accreditation: formData.accreditation,
        city: formData.city.trim(),
        message: formData.message.trim(),
      }),
    };

    try {
      const typeMap = {
        'Diagnostic Lab': 'DIAGNOSTIC_LAB',
        'Imaging Center': 'DIAGNOSTIC_LAB',
        'Home Nursing Agency': 'HOME_NURSING',
        'Doctor / Clinic': 'DOCTOR_CLINIC',
        'Hospital / Surgery Centre': 'HOSPITAL',
        'Surgery Centre': 'SURGERY_CENTRE',
      };
      const mappedVendorType = typeMap[formData.providerType] || 'DIAGNOSTIC_LAB';

      const vendorRes = await submitVendorApplication({
        applicant_user_id: session?.user?.id || null,
        business_name: formData.providerName.trim(),
        vendor_type: mappedVendorType,
        contact_name: formData.contactPerson.trim(),
        phone_e164: formData.phone.trim(),
        email: formData.email.trim(),
        city: formData.city.trim(),
        accreditation: formData.accreditation,
        collection_model: 'HYBRID',
        notes: formData.message.trim(),
      });

      if (!vendorRes.success && isSupabaseConfigured && supabase) {
        const { error } = await supabase.from('enquiries').insert([payload]);
        if (error) throw error;
      }
      setSubmitted(true);
    } catch (err) {
      console.error('Failed to submit provider application:', err);
      setSubmitError('Unable to save your application right now. Please try again or reach us on WhatsApp.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FFFFFF] pb-20 relative overflow-hidden text-left">

      {/* Compact Left-Aligned Page Header */}
      <section className="bg-gradient-to-b from-purple-50/70 via-white to-slate-50/70 border-b border-slate-200/80 pt-5 pb-6">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-2 max-w-3xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 bg-white border border-purple-200 text-xs font-semibold text-slate-800">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
              </span>
              <span className="text-purple-900 uppercase tracking-wider text-[11px] font-bold">{providersCopy.eyebrow || 'B2B Healthcare Network'}</span>
              <span className="text-slate-300">|</span>
              <span className="text-emerald-700 font-semibold">{providersCopy.badge || 'Partner Onboarding Active'}</span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight leading-snug">
              {providersCopy.headline || 'Scale Your Healthcare Reach,'} <span className="text-purple-700">{providersCopy.highlight || 'Powered by Health Express.'}</span>
            </h1>

            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              {providersCopy.subtitle}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <a
              href="#partner-application-form"
              className="px-4 py-2.5 bg-purple-700 hover:bg-purple-800 text-white text-xs font-semibold inline-flex items-center gap-2 transition-colors"
            >
              <span>Apply as Partner</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </a>
            <button
              type="button"
              onClick={() => openWhatsApp(DEFAULT_MESSAGES.provider)}
              className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>WhatsApp Partner Desk</span>
            </button>
          </div>
        </div>
      </section>

      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-8 relative z-10">

        {/* Live Partner Telemetry Metrics Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="bg-white p-4 border border-slate-200 hover:border-purple-300 hover:shadow-sm transition-all flex items-center gap-3.5">
            <div className="w-10 h-10 bg-purple-50 border border-purple-100 flex items-center justify-center shrink-0">
              <DispatchClockIcon className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xl font-bold text-purple-900 leading-tight">30 Mins</div>
              <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">Avg Phlebotomist Dispatch</div>
            </div>
          </div>

          <div className="bg-white p-4 border border-slate-200 hover:border-purple-300 hover:shadow-sm transition-all flex items-center gap-3.5">
            <div className="w-10 h-10 bg-emerald-50 border border-emerald-100 flex items-center justify-center shrink-0">
              <ColdChainTempIcon className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xl font-bold text-emerald-700 leading-tight">100%</div>
              <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">Cold-Chain Temperature Log</div>
            </div>
          </div>

          <div className="bg-white p-4 border border-slate-200 hover:border-purple-300 hover:shadow-sm transition-all flex items-center gap-3.5">
            <div className="w-10 h-10 bg-amber-50 border border-amber-100 flex items-center justify-center shrink-0">
              <ZeroFeeIcon className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xl font-bold text-purple-900 leading-tight">0%</div>
              <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">Partner Setup Fee</div>
            </div>
          </div>

          <div className="bg-white p-4 border border-slate-200 hover:border-purple-300 hover:shadow-sm transition-all flex items-center gap-3.5">
            <div className="w-10 h-10 bg-sky-50 border border-sky-100 flex items-center justify-center shrink-0">
              <Desk247Icon className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xl font-bold text-emerald-700 leading-tight">24/7</div>
              <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">Dedicated Care Desk</div>
            </div>
          </div>
        </div>

        {/* Interactive Provider Type Switcher */}
        <div className="bg-white p-6 md:p-7 border border-slate-200 shadow-xs space-y-5">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-purple-700" />
                <span>Tailored Partner Integration</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Select your facility category to preview specific logistics & digital benefits
              </p>
            </div>
            
            <span className="px-3 py-1 bg-purple-50 border border-purple-200 text-purple-900 text-[11px] font-semibold uppercase tracking-wide">
              Select Facility Category Below
            </span>
          </div>

          {/* Selector Tabs for All Service Categories */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
            {providerTypesData.map((pt) => {
              const IconComp = pt.icon;
              const isSelected = activeProviderType === pt.id;
              return (
                <button
                  key={pt.id}
                  onClick={() => {
                    setActiveProviderType(pt.id);
                    setFormData(prev => ({ ...prev, providerType: pt.id }));
                  }}
                  className={`p-3 border text-left transition-all cursor-pointer flex flex-col justify-between space-y-2.5 ${
                    isSelected
                      ? 'bg-purple-900 text-white border-purple-900 shadow-sm'
                      : 'bg-slate-50/70 hover:bg-purple-50 text-slate-900 border-slate-200'
                  }`}
                >
                  <IconComp className="w-6 h-6" isSelected={isSelected} />
                  <div className="text-[11px] font-semibold leading-tight">{pt.id}</div>
                </button>
              );
            })}
          </div>

          {/* Active Provider Benefit Box */}
          <div className="p-5 bg-slate-50/60 border border-slate-200 space-y-3.5">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
              <h3 className="text-base font-bold text-slate-900">{currentProviderInfo.title}</h3>
              <span className="text-[11px] font-semibold uppercase px-3 py-1 bg-emerald-50 border border-emerald-200 text-emerald-800">
                {currentProviderInfo.highlight}
              </span>
            </div>

            <ul className="space-y-2 text-xs text-slate-700 font-medium">
              {currentProviderInfo.benefits.map((b, i) => (
                <li key={i} className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-purple-600 shrink-0 mt-0.5" />
                  <span>{b}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Interactive Partner Capacity Calculator */}
        <div className="bg-white p-6 md:p-7 border border-slate-200 shadow-xs space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-emerald-600" />
              <span>Partner Capacity Estimator</span>
            </h2>
            <span className="text-xs text-slate-500 font-medium">Select Daily Processing Volume:</span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {['15-50', '50-200', '200-500', '500+ Enterprise'].map((cap) => (
              <button
                key={cap}
                onClick={() => setDailyCapacity(cap)}
                className={`py-3 px-4 text-xs font-semibold transition-all cursor-pointer border ${
                  dailyCapacity === cap
                    ? 'bg-purple-700 text-white border-purple-700 shadow-sm'
                    : 'bg-slate-50/70 hover:bg-purple-50 text-slate-700 border-slate-200'
                }`}
              >
                {cap} Samples/Day
              </button>
            ))}
          </div>

          <div className="p-4 bg-purple-50/70 border border-purple-200/80 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-slate-800">
            <div className="flex items-center gap-2">
              <Zap className="w-4 h-4 text-purple-700 fill-purple-700 shrink-0" />
              <span>Estimated Logistics SLA: <strong className="text-purple-900 font-bold">30-Min Pickup Guarantee with Dedicated Phlebotomy Team</strong></span>
            </div>
            <button
              onClick={() => openWhatsApp(`Hello Health Express, I am interested in partnering as a ${activeProviderType} with daily processing capacity of ${dailyCapacity} samples/scans.`)}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs shrink-0 transition-colors cursor-pointer"
            >
              Request Custom Partner SLA
            </button>
          </div>
        </div>

        {/* Benefits Bento Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          
          <div className="bg-white p-6 border border-slate-200 hover:border-purple-300 hover:shadow-sm transition-all space-y-3">
            <div className="w-11 h-11 bg-emerald-50 border border-emerald-200/80 flex items-center justify-center">
              <ZeroCacIcon className="w-7 h-7" />
            </div>
            <h3 className="text-base font-bold text-slate-900 leading-snug">Zero Customer Acquisition Cost</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Health Express drives patient volume directly to your lab, nursing unit, or pharmacy without expensive marketing expenditure.
            </p>
          </div>

          <div className="bg-white p-6 border border-slate-200 hover:border-purple-300 hover:shadow-sm transition-all space-y-3">
            <div className="w-11 h-11 bg-purple-50 border border-purple-200/80 flex items-center justify-center">
              <CareManagerPartnerIcon className="w-7 h-7" />
            </div>
            <h3 className="text-base font-bold text-slate-900 leading-snug">Seamless Care Manager Desk</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Our care coordinators validate prescriptions, handle patient queries, and ensure smooth post-report delivery.
            </p>
          </div>

          <div className="bg-white p-6 border border-slate-200 hover:border-purple-300 hover:shadow-sm transition-all space-y-3">
            <div className="w-11 h-11 bg-sky-50 border border-sky-200/80 flex items-center justify-center">
              <PartnerTrustBadgeIcon className="w-7 h-7" />
            </div>
            <h3 className="text-base font-bold text-slate-900 leading-snug">Verified Partner Trust Badge</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Showcase your NABL, ISO, or ICMR accreditation to build trust among patients across Bengaluru.
            </p>
          </div>

        </div>

        {/* Provider Contact Form Section */}
        <div id="partner-application-form" className="bg-white p-6 sm:p-8 border border-slate-200 shadow-xs space-y-6">
          
          <div className="flex items-center gap-4 border-b border-slate-100 pb-4">
            <div className="w-12 h-12 bg-purple-700 text-white flex items-center justify-center shrink-0">
              <Building2 className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-slate-900">Provider Partnership Application</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Direct submission to <strong className="text-purple-900 font-semibold">hello@healthexpress.care</strong> & Provider Relations Desk
              </p>
            </div>
          </div>

          {submitted ? (
            <div className="bg-emerald-50 border border-emerald-300 p-8 text-center space-y-3 animate-fadeIn">
              <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
              <h3 className="text-lg font-bold text-slate-900">Partner Application Submitted!</h3>
              <p className="text-xs text-slate-600 max-w-md mx-auto leading-relaxed">
                Thank you for your interest in joining the Health Express partner network. Our Provider Relations manager will review your details and contact you within 24 hours.
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-800 mb-1">Provider / Facility Name *</label>
                  <input
                    type="text"
                    required
                    value={formData.providerName}
                    onChange={(e) => setFormData({ ...formData, providerName: e.target.value })}
                    placeholder="e.g., Apex Diagnostics Center"
                    className="w-full px-3.5 py-2.5 border border-slate-300 text-xs font-medium focus:outline-none focus:ring-1 focus:ring-purple-600 focus:border-purple-600 bg-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-800 mb-1">Contact Person Name *</label>
                  <input
                    type="text"
                    required
                    value={formData.contactPerson}
                    onChange={(e) => setFormData({ ...formData, contactPerson: e.target.value })}
                    placeholder="e.g., Dr. Rajesh Kumar (Lab Director)"
                    className="w-full px-3.5 py-2.5 border border-slate-300 text-xs font-medium focus:outline-none focus:ring-1 focus:ring-purple-600 focus:border-purple-600 bg-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-800 mb-1">Official Email Address *</label>
                  <input
                    type="email"
                    required
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    placeholder="hello@facility.com"
                    className="w-full px-3.5 py-2.5 border border-slate-300 text-xs font-medium focus:outline-none focus:ring-1 focus:ring-purple-600 focus:border-purple-600 bg-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-800 mb-1">Phone / WhatsApp Number *</label>
                  <input
                    type="tel"
                    required
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    placeholder="+91 98765 43210"
                    className="w-full px-3.5 py-2.5 border border-slate-300 text-xs font-medium focus:outline-none focus:ring-1 focus:ring-purple-600 focus:border-purple-600 bg-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-800 mb-1">Facility Category *</label>
                  <select
                    value={formData.providerType}
                    onChange={(e) => setFormData({ ...formData, providerType: e.target.value })}
                    className="w-full px-3.5 py-2.5 border border-slate-300 text-xs font-medium focus:outline-none focus:ring-1 focus:ring-purple-600 focus:border-purple-600 bg-white cursor-pointer"
                  >
                    <option value="Diagnostic Lab">Diagnostic Laboratory</option>
                    <option value="Imaging Center">Imaging & Radiology Center</option>
                    <option value="Home Nursing Agency">Home Healthcare & Nursing Agency</option>
                    <option value="Pharmacy Partner">Medicines & Pharmacy Partner</option>
                    <option value="Preventive Health">Preventive Health & Wellness Center</option>
                    <option value="Genomics Lab">Genomics & Precision Medicine Lab</option>
                    <option value="Specialist Clinic">Hospital & Specialty Clinic</option>
                    <option value="OTHERS">OTHERS</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-800 mb-1">Facility Accreditation</label>
                  <select
                    value={formData.accreditation}
                    onChange={(e) => setFormData({ ...formData, accreditation: e.target.value })}
                    className="w-full px-3.5 py-2.5 border border-slate-300 text-xs font-medium focus:outline-none focus:ring-1 focus:ring-purple-600 focus:border-purple-600 bg-white cursor-pointer"
                  >
                    <option value="NABL Accredited">NABL Accredited</option>
                    <option value="ISO Certified">ISO 15189 Certified</option>
                    <option value="ICMR Approved">ICMR Approved</option>
                    <option value="NABH Hospital">NABH Accredited</option>
                    <option value="In Progress">Accreditation In Progress</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-800 mb-1">Operational City *</label>
                  <CitySearchSelect
                    value={formData.city}
                    onChange={(selectedCity) => setFormData({ ...formData, city: selectedCity })}
                    placeholder="Search city (e.g. Indore, Bengaluru)..."
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-800 mb-1">Message / Facility Overview</label>
                <textarea
                  rows="4"
                  value={formData.message}
                  onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                  placeholder="Tell us about your diagnostic equipment, daily sample capacity, and partnership goals..."
                  className="w-full px-3.5 py-2.5 border border-slate-300 text-xs font-medium focus:outline-none focus:ring-1 focus:ring-purple-600 focus:border-purple-600 bg-white"
                ></textarea>
              </div>

              {submitError && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
                  {submitError}
                </div>
              )}

              <div className="pt-2 flex flex-col sm:flex-row items-center gap-3">
                
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full sm:w-auto px-6 py-3 bg-purple-700 hover:bg-purple-800 disabled:opacity-60 text-white font-semibold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <Send className="w-4 h-4 text-purple-200" />
                  <span>{submitting ? 'Submitting...' : 'Submit Partner Application'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => openWhatsApp(DEFAULT_MESSAGES.provider)}
                  className="w-full sm:w-auto px-5 py-3 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-900 font-semibold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <MessageSquare className="w-4 h-4 text-emerald-600 fill-emerald-600/20" />
                  <span>Connect with Provider Desk on WhatsApp</span>
                </button>

              </div>
            </form>
          )}

        </div>

      </div>
    </div>
  );
}

import React, { useState } from 'react';
import { Stethoscope, Video, MessageSquare, Clock, ShieldCheck, Sparkles, Send, CheckCircle2, ArrowRight, AlertCircle, Phone, MapPin, Award, Star, Search, Upload } from 'lucide-react';
import { openWhatsApp, DEFAULT_MESSAGES } from '../utils/whatsapp';
import {
  HdVideoConsultIcon,
  LabIntegrationIcon,
  DigitalPrescriptionVaultIcon,
  GeneralMedicineSpecialtyIcon,
  DiabetologySpecialtyIcon,
  CardiologySpecialtyIcon,
  DermatologySpecialtyIcon,
  DoctorSpecialtyIcon
} from '../components/common/TelemedicineIcons';

export default function TelemedicinePage({ onOpenUploadModal }) {
  const [formData, setFormData] = useState({ name: '', phone: '', specialty: 'General Physician', details: '' });
  const [submitted, setSubmitted] = useState(false);
  const [specialtySearch, setSpecialtySearch] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    const msg = `Hello Health Express, I would like to inquire about Telemedicine / Doctor Consultation. Name: ${formData.name} (${formData.phone}). Specialty: ${formData.specialty}. Notes: ${formData.details}`;
    openWhatsApp(msg);
    setSubmitted(true);
  };

  const doctors = [
    { name: "Dr. Ananya Sharma", initials: "AS", gradient: "from-purple-100 via-violet-50 to-indigo-100", avatarBg: "bg-purple-700", designation: "General Physician", degree: "MBBS, MD - General Medicine", startingPrice: 499, modes: ["Video", "Audio", "Chat"], availability: "Appointment Required", verified: true },
    { name: "Dr. Priya Deshmukh", initials: "PD", gradient: "from-rose-100 via-pink-50 to-purple-100", avatarBg: "bg-rose-600", designation: "Consultant Gynecologist", degree: "MBBS, MS - Gynaecology", startingPrice: 599, modes: ["Video", "Audio"], availability: "Appointment Required", verified: true },
    { name: "Dr. Neha Verma", initials: "NV", gradient: "from-amber-100 via-orange-50 to-yellow-100", avatarBg: "bg-amber-600", designation: "Pediatrician", degree: "MBBS, MD - Pediatrics", startingPrice: 549, modes: ["Video", "Audio", "Chat"], availability: "Appointment Required", verified: true },
    { name: "Dr. Pooja Iyer", initials: "PI", gradient: "from-teal-100 via-emerald-50 to-cyan-100", avatarBg: "bg-teal-700", designation: "Dermatologist", degree: "MBBS, MD - Dermatology", startingPrice: 599, modes: ["Video", "Chat"], availability: "Appointment Required", verified: true },
    { name: "Dr. Ritu Saxena", initials: "RS", gradient: "from-red-100 via-rose-50 to-orange-100", avatarBg: "bg-red-600", designation: "Cardiologist", degree: "MBBS, DM - Cardiology", startingPrice: 799, modes: ["Video", "Audio"], availability: "Appointment Required", verified: true },
    { name: "Dr. Sneha Pillai", initials: "SP", gradient: "from-indigo-100 via-blue-50 to-sky-100", avatarBg: "bg-indigo-700", designation: "Endocrinologist", degree: "MBBS, DNB - Endocrinology", startingPrice: 699, modes: ["Video", "Audio"], availability: "Appointment Required", verified: true },
    { name: "Dr. Kavita Menon", initials: "KM", gradient: "from-violet-100 via-purple-50 to-fuchsia-100", avatarBg: "bg-violet-700", designation: "Neurologist", degree: "MBBS, DM - Neurology", startingPrice: 799, modes: ["Video"], availability: "Appointment Required", verified: true },
    { name: "Dr. Meenakshi Roy", initials: "MR", gradient: "from-cyan-100 via-sky-50 to-teal-100", avatarBg: "bg-cyan-700", designation: "Ophthalmologist", degree: "MBBS, MS - Ophthalmology", startingPrice: 599, modes: ["Video", "Audio"], availability: "Appointment Required", verified: true }
  ];

  const filteredDoctors = specialtySearch.trim()
    ? doctors.filter((doc) => {
        const q = specialtySearch.trim().toLowerCase();
        return (
          doc.name.toLowerCase().includes(q) ||
          doc.designation.toLowerCase().includes(q) ||
          doc.degree.toLowerCase().includes(q)
        );
      })
    : doctors;

  return (
    <div className="min-h-screen bg-[#FFFFFF] pb-20 text-left relative">
      {/* 1. COMPACT PROMINENT SEARCH + UPLOAD PRESCRIPTION BAR */}
      <div className="bg-purple-50/60 border-b border-purple-200/70 py-3.5">
        <div className="max-w-[1520px] mx-auto px-3 sm:px-5 lg:px-6 flex flex-col lg:flex-row lg:items-center gap-3">
          <h1 className="text-lg sm:text-xl font-semibold text-slate-900 tracking-tight shrink-0">
            Telemedicine &amp; Doctor Consultations
          </h1>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-1">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const el = document.getElementById('telemedicine-doctors');
                if (el) el.scrollIntoView({ behavior: 'smooth' });
              }}
              className="relative flex items-center flex-1 bg-white border-2 border-purple-300 hover:border-purple-500 focus-within:border-purple-700 focus-within:ring-2 focus-within:ring-purple-200 transition-all shadow-xs"
            >
              <Search className="w-4 h-4 text-purple-700 ml-3 shrink-0" />
              <input
                type="text"
                value={specialtySearch}
                onChange={(e) => setSpecialtySearch(e.target.value)}
                placeholder="Search specialties or doctors (e.g. General Physician, Cardiologist, Dermatologist)..."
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
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-16">

        {/* 2-Column Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
          
          {/* LEFT SIDE: Overview, Specialties & Direct Contact */}
          <div className="lg:col-span-6 space-y-6">
            
            {/* Direct Contact Card */}
            <div className="bg-purple-50/60 p-6 sm:p-8 rounded-3xl border border-purple-100 space-y-5">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-purple-700 text-white flex items-center justify-center font-bold shadow-2xs">
                  <Stethoscope className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-semibold text-slate-900">Doctor Care Coordination</h3>
                  <p className="text-xs font-semibold text-purple-900">Instant Health Manager Assistance</p>
                </div>
              </div>

              <p className="text-xs text-slate-600 leading-relaxed font-medium">
                Need urgent medical guidance or doctor second opinion? Our Health Express patient care team coordinates directly with verified Bengaluru doctors for prescription reviews and care planning.
              </p>

              <div className="space-y-3 pt-1 border-t border-purple-100">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
                    <MessageSquare className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="text-[11px] font-medium text-slate-500 uppercase block">WhatsApp Care Desk</span>
                    <button
                      onClick={() => openWhatsApp('Hello Health Express, I need help with doctor consultation and prescription review.')}
                      className="text-xs font-semibold text-emerald-700 hover:text-emerald-900 underline inline-flex items-center gap-1"
                    >
                      Chat with Care Manager (+91 76765 58809) →
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-xl bg-purple-100 text-purple-800 flex items-center justify-center shrink-0">
                    <Clock className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="text-[11px] font-medium text-slate-500 uppercase block">Support Hours</span>
                    <span className="text-xs font-bold text-slate-800">Monday – Sunday (8:00 AM – 9:00 PM IST)</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Key Specialties Covered */}
            <div className="p-6 rounded-3xl border border-slate-200 bg-slate-50/50 space-y-4">
              <h4 className="text-xs font-semibold text-slate-900 uppercase tracking-wider">
                Specialties Handled
              </h4>
              <div className="grid grid-cols-2 gap-2.5 text-xs font-bold text-slate-700">
                <div className="p-3 rounded-2xl bg-white border border-slate-200/80 flex items-center gap-2.5 shadow-2xs">
                  <GeneralMedicineSpecialtyIcon className="w-5 h-5 shrink-0" />
                  <span>General Medicine</span>
                </div>
                <div className="p-3 rounded-2xl bg-white border border-slate-200/80 flex items-center gap-2.5 shadow-2xs">
                  <DiabetologySpecialtyIcon className="w-5 h-5 shrink-0" />
                  <span>Diabetology & Lipid</span>
                </div>
                <div className="p-3 rounded-2xl bg-white border border-slate-200/80 flex items-center gap-2.5 shadow-2xs">
                  <CardiologySpecialtyIcon className="w-5 h-5 shrink-0" />
                  <span>Cardiology Second Opinion</span>
                </div>
                <div className="p-3 rounded-2xl bg-white border border-slate-200/80 flex items-center gap-2.5 shadow-2xs">
                  <DermatologySpecialtyIcon className="w-5 h-5 shrink-0" />
                  <span>Dermatology & Skin</span>
                </div>
              </div>
            </div>

          </div>

          {/* RIGHT SIDE: PROMINENT "COMING SOON" HERO CARD */}
          <div className="lg:col-span-6 space-y-6">
            
            <div className="relative overflow-hidden bg-gradient-to-br from-purple-900 via-purple-850 to-indigo-950 text-white p-8 sm:p-10 rounded-3xl shadow-xl border border-purple-700/50 space-y-6">
              
              <div className="absolute -right-12 -top-12 w-48 h-48 bg-purple-500/20 rounded-full blur-3xl pointer-events-none" />
              <div className="absolute -left-12 -bottom-12 w-48 h-48 bg-indigo-500/20 rounded-full blur-3xl pointer-events-none" />

              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-amber-400 text-purple-950 text-xs font-semibold uppercase tracking-wider shadow-sm">
                <Sparkles className="w-4 h-4 text-purple-950" />
                <span>Coming Soon</span>
              </div>

              <div className="space-y-2">
                <h2 className="text-2xl sm:text-3xl font-semibold text-white tracking-tight leading-tight">
                  Video &amp; Audio Consultations by Appointment
                </h2>
                <p className="text-xs sm:text-sm font-normal text-purple-200 leading-relaxed">
                  Schedule 1-on-1 video or audio consultations with verified clinicians, digital prescriptions, and coordinated lab follow-ups.
                </p>
              </div>

              <div className="space-y-2.5 pt-2 border-t border-purple-800/80">
                <div className="flex items-center gap-2.5 text-xs font-bold text-purple-100">
                  <HdVideoConsultIcon className="w-4 h-4 shrink-0 text-amber-400" />
                  <span>1-on-1 HD Video & Audio Consultations</span>
                </div>
                <div className="flex items-center gap-2.5 text-xs font-bold text-purple-100">
                  <LabIntegrationIcon className="w-4 h-4 shrink-0 text-amber-400" />
                  <span>NABL Lab Test Order Direct Integration</span>
                </div>
                <div className="flex items-center gap-2.5 text-xs font-bold text-purple-100">
                  <DigitalPrescriptionVaultIcon className="w-4 h-4 shrink-0 text-amber-400" />
                  <span>Verified E-Prescriptions Saved to Health Vault</span>
                </div>
              </div>

              <div className="bg-white/15 backdrop-blur-md p-5 rounded-2xl border border-white/20 space-y-3">
                <div className="text-xs font-semibold text-white flex items-center justify-between">
                  <span>Pre-Register for Telemedicine Access</span>
                  <span className="text-[10px] px-2 py-0.5 rounded-md bg-purple-700 text-purple-100 font-bold">Priority List</span>
                </div>

                <form onSubmit={handleSubmit} className="space-y-3">
                  <div>
                    <input
                      type="text"
                      required
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      placeholder="Your Name"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white/90 text-slate-900 placeholder:text-slate-500 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-amber-400"
                    />
                  </div>
                  <div>
                    <input
                      type="tel"
                      required
                      value={formData.phone}
                      onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                      placeholder="10-Digit Mobile Number"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white/90 text-slate-900 placeholder:text-slate-500 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-amber-400"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full py-3 px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-purple-950 font-semibold text-xs flex items-center justify-center gap-2 shadow-md transition-transform active:scale-[0.99] cursor-pointer"
                  >
                    <span>Inquire / Get Notified on WhatsApp</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </form>
              </div>

            </div>

          </div>

        </div>

        {/* DOCTORS PROFILE SECTION */}
        <div id="telemedicine-doctors" className="pt-12 border-t border-slate-200">
          <div className="text-center max-w-3xl mx-auto mb-10 space-y-3">
            <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-purple-100 text-purple-900 border border-purple-200 text-xs font-medium uppercase tracking-wider">
              <Stethoscope className="w-4 h-4 text-purple-700" />
              <span>Expert Medical Team</span>
            </div>
            <h2 className="text-2xl sm:text-4xl font-medium text-slate-900 tracking-tight">
              Meet Our Experienced Specialists
            </h2>
            <p className="text-sm sm:text-base text-slate-600 font-medium">
              Consult with top-rated medical professionals dedicated to providing compassionate and expert healthcare for you and your family.
            </p>
          </div>

          {/* Profiles Grid: 4 per row (Total 8 profiles across 2 rows) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {filteredDoctors.map((doc, index) => (
              <div 
                key={index}
                className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs hover:shadow-md hover:border-purple-300 transition-all duration-200 flex flex-col overflow-hidden group"
              >
                <div className={`relative w-full h-44 bg-gradient-to-br ${doc.gradient} overflow-hidden flex items-center justify-center`}>
                  <DoctorSpecialtyIcon
                    designation={doc.designation}
                    className="absolute -bottom-4 -right-4 w-28 h-28 opacity-15 pointer-events-none"
                  />
                  <div className="relative z-10 flex flex-col items-center gap-2 pt-3">
                    <div className={`w-20 h-20 rounded-full ${doc.avatarBg} text-white font-semibold text-2xl flex items-center justify-center shadow-lg ring-4 ring-white group-hover:scale-105 transition-transform duration-300`}>
                      {doc.initials}
                    </div>
                  </div>
                  {doc.verified && (
                    <div className="absolute top-3 left-3 bg-emerald-50/95 backdrop-blur-sm px-2 py-0.5 text-[10px] font-medium text-emerald-800 border border-emerald-200 flex items-center gap-1 rounded-full">
                      <ShieldCheck className="w-3 h-3 text-emerald-600" />
                      <span>Verified</span>
                    </div>
                  )}
                  <div className="absolute top-3 right-3 bg-white/95 backdrop-blur-sm px-2 py-0.5 text-[11px] font-medium text-slate-800 flex items-center gap-1 shadow-xs rounded-lg">
                    <Star className="w-3 h-3 text-amber-500 fill-amber-500" />
                    <span>4.9</span>
                  </div>
                </div>

                <div className="p-4 flex flex-col flex-grow text-left space-y-2">
                  <div className="flex items-center gap-1.5">
                    <DoctorSpecialtyIcon designation={doc.designation} className="w-3.5 h-3.5 shrink-0" />
                    <span className="text-[11px] font-medium text-purple-700 uppercase tracking-wide">
                      {doc.designation}
                    </span>
                  </div>

                  <div>
                    <h3 className="text-[15px] font-semibold text-slate-900 tracking-tight leading-snug">
                      {doc.name}
                    </h3>
                    <p className="text-[11px] font-normal text-slate-500 mt-0.5 flex items-center gap-1">
                      <Award className="w-3 h-3 text-purple-600 shrink-0" />
                      <span>{doc.degree}</span>
                    </p>
                  </div>

                  {/* Consultation Modes & Explicit Appointment Status */}
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    {(doc.modes || []).map((mode) => (
                      <span
                        key={mode}
                        className="px-2 py-0.5 rounded-full bg-purple-50 text-purple-800 border border-purple-100 text-[10px] font-medium inline-flex items-center gap-1"
                      >
                        {mode === 'Video' && <Video className="w-2.5 h-2.5" />}
                        {mode === 'Audio' && <Phone className="w-2.5 h-2.5" />}
                        {mode === 'Chat' && <MessageSquare className="w-2.5 h-2.5" />}
                        <span>{mode}</span>
                      </span>
                    ))}
                    <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-900 border border-amber-200 text-[10px] font-medium">
                      {doc.availability}
                    </span>
                  </div>

                  {/* Starting Price & Primary CTA */}
                  <div className="pt-3 mt-auto border-t border-slate-100 space-y-2.5">
                    <div className="flex items-baseline justify-between">
                      <span className="text-base font-semibold text-slate-900">
                        {doc.startingPrice ? `From ₹${doc.startingPrice}` : 'Price on request'}
                      </span>
                      <span className="text-[11px] text-slate-400 font-normal">Consultation</span>
                    </div>
                    <button
                      onClick={() => openWhatsApp(`Hello Health Express, I would like to book an appointment with ${doc.name} (${doc.designation}).`)}
                      className="w-full py-2.5 px-3 bg-purple-700 hover:bg-purple-800 text-white font-medium text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer rounded-xl"
                    >
                      <span>Book Consultation</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

      </div>
    </div>
  );
}
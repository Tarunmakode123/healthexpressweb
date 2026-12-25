import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  ChevronRight, ChevronDown, ShieldCheck, Star, Award, Clock, Globe,
  Video, Phone, MessageSquare, Upload, ArrowRight, CheckCircle2, Stethoscope, ArrowLeft
} from 'lucide-react';
import { findDoctorBySlug } from '../../data/doctors';
import { fetchDoctorBySlug } from '../../services/cmsService';
import { DoctorSpecialtyIcon } from '../../components/common/TelemedicineIcons';
import { openWhatsApp } from '../../utils/whatsapp';
import { HEALTH_MANAGER_PHONE } from '../../config/constants';

export default function DoctorDetailPage({ onOpenUploadModal }) {
  const { slug } = useParams();
  const [doctor, setDoctor] = useState(() => findDoctorBySlug(slug));
  const [loadingDoctor, setLoadingDoctor] = useState(() => !findDoctorBySlug(slug));
  const [selectedMode, setSelectedMode] = useState(doctor?.modes?.[0] || 'Video');
  const [openFaqIndex, setOpenFaqIndex] = useState(null);

  useEffect(() => {
    let active = true;
    const localMatch = findDoctorBySlug(slug);
    setDoctor(localMatch);
    setLoadingDoctor(!localMatch);
    fetchDoctorBySlug(slug).then((liveDoc) => {
      if (!active) return;
      if (liveDoc) {
        setDoctor(liveDoc);
        setSelectedMode((prev) => (liveDoc.modes?.includes(prev) ? prev : liveDoc.modes?.[0] || 'Video'));
      }
      setLoadingDoctor(false);
    });
    return () => { active = false; };
  }, [slug]);

  if (loadingDoctor) {
    return (
      <div className="min-h-screen bg-[#FFFFFF] py-16 px-4 text-center text-xs text-slate-500">
        Loading specialist profile...
      </div>
    );
  }

  if (!doctor) {
    return (
      <div className="min-h-screen bg-[#FFFFFF] py-16 px-4 text-center">
        <div className="max-w-lg mx-auto space-y-4">
          <h1 className="text-2xl font-bold text-slate-900">Doctor Profile Not Found</h1>
          <p className="text-xs sm:text-sm text-slate-600">
            The requested specialist profile could not be found. Please browse our available telemedicine doctors.
          </p>
          <Link
            to="/telemedicine"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-xs font-semibold"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Telemedicine</span>
          </Link>
        </div>
      </div>
    );
  }

  const handleBookConsultation = () => {
    openWhatsApp(
      `Hello Health Express! I would like to book a ${selectedMode} consultation with ${doctor.name} (${doctor.designation}). Please share available appointment slots.`
    );
  };

  return (
    <div className="min-h-screen bg-[#FFFFFF] pb-20 pt-4 font-sans text-slate-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">

        {/* Breadcrumb */}
        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 py-1 overflow-x-auto whitespace-nowrap">
          <Link to="/" className="hover:text-purple-700 transition-colors">Home</Link>
          <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <Link to="/telemedicine" className="hover:text-purple-700 transition-colors">Telemedicine</Link>
          <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <span className="text-purple-900 font-bold truncate max-w-[240px]">{doctor.name}</span>
        </nav>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start text-left">

          {/* LEFT COLUMN: Doctor Profile Details */}
          <div className="lg:col-span-8 space-y-6">

            {/* 1. Doctor Header Card */}
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6 sm:p-7 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center gap-5">
                <div className={`w-24 h-24 rounded-2xl bg-gradient-to-br ${doctor.gradient} border border-slate-200/70 flex items-center justify-center shrink-0 overflow-hidden`}>
                  {doctor.image ? (
                    <img
                      src={doctor.image}
                      alt={doctor.name}
                      className="w-full h-full object-cover object-top"
                    />
                  ) : (
                    <div className={`w-16 h-16 rounded-full ${doctor.avatarBg} text-white font-bold text-xl flex items-center justify-center shadow-md ring-2 ring-white`}>
                      {doctor.initials}
                    </div>
                  )}
                </div>

                <div className="space-y-2 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-purple-100 text-purple-900 text-xs font-bold border border-purple-200">
                      <DoctorSpecialtyIcon designation={doctor.designation} className="w-3.5 h-3.5" />
                      <span>{doctor.designation}</span>
                    </span>
                    {doctor.verified && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-bold">
                        <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Verified</span>
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 text-amber-900 border border-amber-200 text-xs font-bold">
                      <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                      <span>{doctor.rating}</span>
                    </span>
                  </div>

                  <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
                    {doctor.name}
                  </h1>
                  <p className="text-xs sm:text-sm text-slate-600 font-medium flex items-center gap-1.5">
                    <Award className="w-4 h-4 text-purple-700 shrink-0" />
                    <span>{doctor.degree}</span>
                  </p>
                </div>
              </div>

              {/* 4-Pill Quick Specs Grid (#F7F7F7) */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2 text-xs">
                <div className="p-3 rounded-xl bg-[#F7F7F7] border border-slate-200/80">
                  <div className="text-[10px] uppercase font-bold text-slate-400 flex items-center gap-1">
                    <Stethoscope className="w-3.5 h-3.5 text-purple-700 shrink-0" />
                    <span>Experience</span>
                  </div>
                  <div className="font-semibold text-slate-900 mt-1 truncate">
                    {doctor.experience}
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-[#F7F7F7] border border-slate-200/80">
                  <div className="text-[10px] uppercase font-bold text-slate-400 flex items-center gap-1">
                    <Globe className="w-3.5 h-3.5 text-purple-700 shrink-0" />
                    <span>Languages</span>
                  </div>
                  <div className="font-semibold text-slate-900 mt-1 truncate">
                    {(doctor.languages || []).join(', ')}
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-[#F7F7F7] border border-slate-200/80">
                  <div className="text-[10px] uppercase font-bold text-slate-400 flex items-center gap-1">
                    <Video className="w-3.5 h-3.5 text-purple-700 shrink-0" />
                    <span>Modes</span>
                  </div>
                  <div className="font-semibold text-slate-900 mt-1 truncate">
                    {(doctor.modes || []).join(', ')}
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-[#F7F7F7] border border-slate-200/80">
                  <div className="text-[10px] uppercase font-bold text-slate-400 flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-purple-700 shrink-0" />
                    <span>Availability</span>
                  </div>
                  <div className="font-semibold text-slate-900 mt-1 truncate">
                    {doctor.availability}
                  </div>
                </div>
              </div>
            </div>

            {/* 2. About the Doctor */}
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6 space-y-3">
              <h2 className="text-base sm:text-lg font-bold text-slate-900">About {doctor.name}</h2>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                {doctor.bio}
              </p>
            </div>

            {/* 3. Conditions & Symptoms Treated */}
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6 space-y-4">
              <h2 className="text-base sm:text-lg font-bold text-slate-900">Conditions &amp; Symptoms Treated</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                {(doctor.conditionsTreated || []).map((item) => (
                  <div
                    key={item}
                    className="p-3 rounded-xl bg-[#F7F7F7] border border-slate-200/70 font-medium text-slate-800 flex items-center gap-2"
                  >
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>{item}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* 4. Education & Qualifications + What's Included */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6 space-y-3">
                <h2 className="text-base font-bold text-slate-900">Education &amp; Qualifications</h2>
                <ul className="space-y-2 text-xs text-slate-600">
                  {(doctor.education || []).map((edu) => (
                    <li key={edu} className="flex items-start gap-2">
                      <Award className="w-4 h-4 text-purple-700 shrink-0 mt-0.5" />
                      <span>{edu}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6 space-y-3">
                <h2 className="text-base font-bold text-slate-900">What&apos;s Included</h2>
                <ul className="space-y-2 text-xs text-slate-600">
                  {(doctor.consultationIncludes || []).map((inc) => (
                    <li key={inc} className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      <span>{inc}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* 5. FAQs */}
            {doctor.faqs && doctor.faqs.length > 0 && (
              <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6 space-y-4">
                <h2 className="text-base sm:text-lg font-bold text-slate-900">Frequently Asked Questions</h2>
                <div className="space-y-2.5">
                  {doctor.faqs.map((faq, idx) => (
                    <div key={idx} className="rounded-xl border border-slate-200/80 overflow-hidden">
                      <button
                        type="button"
                        onClick={() => setOpenFaqIndex(openFaqIndex === idx ? null : idx)}
                        className="w-full p-4 text-left text-xs sm:text-sm font-bold text-slate-900 flex items-center justify-between gap-3 hover:text-purple-900 cursor-pointer"
                      >
                        <span>{faq.question}</span>
                        <ChevronDown className={`w-4 h-4 text-purple-700 shrink-0 transition-transform ${openFaqIndex === idx ? 'rotate-180' : ''}`} />
                      </button>
                      {openFaqIndex === idx && (
                        <div className="px-4 pb-4 pt-2 text-xs text-slate-600 border-t border-slate-100 leading-relaxed">
                          {faq.answer}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* RIGHT COLUMN: Sticky Booking Card */}
          <div className="lg:col-span-4 lg:sticky lg:top-24 space-y-4">
            <div className="bg-white rounded-2xl border border-purple-200 shadow-lg shadow-purple-900/5 p-6 space-y-5">
              <div className="flex items-baseline justify-between border-b border-slate-100 pb-4">
                <div>
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 block">
                    Consultation Fee
                  </span>
                  <span className="text-2xl font-extrabold text-slate-900">
                    From ₹{doctor.startingPrice}
                  </span>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-amber-50 text-amber-900 border border-amber-200 text-[10px] font-bold">
                  {doctor.availability}
                </span>
              </div>

              <div className="space-y-2">
                <span className="text-xs font-bold text-slate-800 block">Select Consultation Mode</span>
                <div className="grid grid-cols-3 gap-2">
                  {(doctor.modes || []).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setSelectedMode(mode)}
                      className={`py-2 px-2.5 rounded-xl text-xs font-bold border inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                        selectedMode === mode
                          ? 'bg-purple-700 text-white border-purple-700'
                          : 'bg-[#F7F7F7] text-slate-700 border-slate-200 hover:border-purple-300'
                      }`}
                    >
                      {mode === 'Video' && <Video className="w-3.5 h-3.5" />}
                      {mode === 'Audio' && <Phone className="w-3.5 h-3.5" />}
                      {mode === 'Chat' && <MessageSquare className="w-3.5 h-3.5" />}
                      <span>{mode}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2.5 pt-1">
                <button
                  type="button"
                  onClick={handleBookConsultation}
                  className="w-full py-3 px-4 rounded-xl bg-purple-700 hover:bg-purple-800 text-white font-bold text-xs sm:text-sm shadow-md inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  <span>Book {selectedMode} Consultation</span>
                  <ArrowRight className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={onOpenUploadModal}
                  className="w-full py-2.5 px-4 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200 font-bold text-xs inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  <Upload className="w-4 h-4 text-emerald-700" />
                  <span>Upload Prior Reports / Rx</span>
                </button>
              </div>

              <div className="pt-3 border-t border-slate-100 text-[11px] text-slate-500 leading-relaxed">
                Care Manager Support: <strong className="text-slate-800">{HEALTH_MANAGER_PHONE}</strong> (8:00 AM – 9:00 PM IST).
              </div>
            </div>
          </div>

        </div>
      </div>
    </div>
  );
}

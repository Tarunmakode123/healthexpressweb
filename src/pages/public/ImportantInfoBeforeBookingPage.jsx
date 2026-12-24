import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  ShieldCheck,
  CheckCircle2,
  MessageSquare,
  Upload,
  AlertTriangle,
  FileText,
  CheckSquare,
  Square
} from 'lucide-react';
import { PATIENT_BOOKING_GUIDE } from '../../data/patientBookingGuide';
import { openWhatsApp } from '../../utils/whatsapp';

export default function ImportantInfoBeforeBookingPage({ onOpenUploadModal }) {
  const [checkedItems, setCheckedItems] = useState({});

  const toggleItem = (idx) => {
    setCheckedItems((prev) => ({ ...prev, [idx]: !prev[idx] }));
  };

  return (
    <div className="py-10 md:py-14 bg-[#FFFFFF] min-h-screen text-left">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        <Link
          to="/services"
          className="inline-flex items-center gap-2 text-xs font-semibold text-purple-700 hover:text-purple-900 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Diagnostic Services</span>
        </Link>

        {/* Header Card */}
        <header className="bg-white rounded-3xl p-6 sm:p-10 border border-slate-200/80 shadow-xs space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-purple-50 text-purple-900 border border-purple-200 text-[11px] font-semibold uppercase tracking-wider">
            <FileText className="w-3.5 h-3.5 text-purple-700" />
            <span>{PATIENT_BOOKING_GUIDE.eyebrow}</span>
          </div>
          <h1 className="text-2xl sm:text-4xl font-semibold text-slate-900 tracking-tight leading-tight">
            {PATIENT_BOOKING_GUIDE.subtitle}
          </h1>
          <div className="space-y-2.5 text-xs sm:text-sm text-slate-600 leading-relaxed font-normal">
            {PATIENT_BOOKING_GUIDE.intro.map((para, i) => (
              <p key={i}>{para}</p>
            ))}
          </div>

          {/* Quick Jump Pills */}
          <div className="pt-3 border-t border-slate-100 flex flex-wrap gap-1.5">
            {PATIENT_BOOKING_GUIDE.sections.map((sec) => (
              <a
                key={sec.id}
                href={`#${sec.id}`}
                className="px-2.5 py-1 rounded-lg bg-slate-50 hover:bg-purple-50 text-[11px] font-medium text-slate-700 hover:text-purple-900 border border-slate-200 transition-colors"
              >
                {sec.number}. {sec.title}
              </a>
            ))}
          </div>
        </header>

        {/* 15 Numbered Sections */}
        <div className="space-y-5">
          {PATIENT_BOOKING_GUIDE.sections.map((sec) => (
            <section
              key={sec.id}
              id={sec.id}
              className="bg-white rounded-2xl p-6 sm:p-7 border border-slate-200/80 shadow-2xs space-y-3 scroll-mt-24"
            >
              <h2 className="text-base sm:text-lg font-semibold text-slate-900 flex items-center gap-2.5 border-b border-slate-100 pb-3">
                <span className="w-7 h-7 rounded-lg bg-purple-100 text-purple-900 text-xs font-semibold flex items-center justify-center shrink-0">
                  {sec.number}
                </span>
                <span>{sec.title}</span>
              </h2>

              {sec.paragraphs?.map((p, idx) => (
                <p key={idx} className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  {p}
                </p>
              ))}

              {sec.subheading && (
                <p className="text-xs sm:text-sm font-semibold text-slate-800 pt-1">
                  {sec.subheading}
                </p>
              )}

              {sec.bullets && (
                <ul className="space-y-1.5 pl-1">
                  {sec.bullets.map((item, bIdx) => (
                    <li key={bIdx} className="flex items-start gap-2 text-xs sm:text-sm text-slate-600 leading-relaxed">
                      <CheckCircle2 className="w-4 h-4 text-purple-600 shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              )}

              {sec.subsections && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                  {sec.subsections.map((sub, sIdx) => (
                    <div key={sIdx} className="p-4 rounded-xl bg-slate-50 border border-slate-200/70 space-y-2">
                      <h3 className="text-xs sm:text-sm font-semibold text-purple-950">{sub.title}</h3>
                      {sub.text && <p className="text-xs text-slate-600 leading-relaxed">{sub.text}</p>}
                      {sub.bullets && (
                        <ul className="space-y-1">
                          {sub.bullets.map((b, i) => (
                            <li key={i} className="text-xs text-slate-600 flex items-start gap-1.5">
                              <span className="text-purple-600 font-bold">•</span>
                              <span>{b}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                      {sub.note && <p className="text-[11px] text-slate-500 italic pt-1">{sub.note}</p>}
                    </div>
                  ))}
                </div>
              )}

              {sec.closing?.map((p, idx) => (
                <p key={idx} className="text-xs sm:text-sm text-slate-600 leading-relaxed pt-1">
                  {p}
                </p>
              ))}
            </section>
          ))}
        </div>

        {/* Interactive Pre-Booking Checklist */}
        <section className="bg-white rounded-3xl p-6 sm:p-8 border border-purple-200 shadow-xs space-y-4">
          <h2 className="text-lg sm:text-xl font-semibold text-slate-900 flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-600" />
            <span>Before You Confirm Your Booking: Quick Checklist</span>
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {PATIENT_BOOKING_GUIDE.checklist.map((item, idx) => {
              const checked = Boolean(checkedItems[idx]);
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => toggleItem(idx)}
                  className={`p-3 rounded-xl border text-left text-xs flex items-start gap-2.5 transition-colors cursor-pointer ${
                    checked
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                      : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-purple-200'
                  }`}
                >
                  {checked ? (
                    <CheckSquare className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <Square className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                  )}
                  <span>{item}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Need Help Before Booking CTA */}
        <section className="bg-gradient-to-br from-purple-950 via-purple-900 to-slate-900 text-white rounded-3xl p-6 sm:p-10 space-y-4 shadow-lg">
          <h2 className="text-xl sm:text-2xl font-semibold">Need Help Before Booking?</h2>
          <p className="text-xs sm:text-sm text-purple-100 leading-relaxed max-w-3xl">
            Not sure whether you need to fast, how a specimen should be collected, whether a scan requires contrast, or whether home collection is available? Speak to a Health Express Health Manager before confirming your appointment.
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => openWhatsApp('Hello Health Express! I need preparation guidance before booking my test/scan.')}
              className="px-5 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs sm:text-sm flex items-center gap-2 cursor-pointer"
            >
              <MessageSquare className="w-4 h-4" />
              <span>Connect with a Health Manager on WhatsApp</span>
            </button>
            {onOpenUploadModal && (
              <button
                type="button"
                onClick={onOpenUploadModal}
                className="px-5 py-3 rounded-xl bg-white/10 hover:bg-white/20 border border-white/25 text-white font-semibold text-xs sm:text-sm flex items-center gap-2 cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                <span>Upload Your Prescription or Medical Order</span>
              </button>
            )}
          </div>
        </section>

        {/* Important Disclaimer */}
        <section className="bg-amber-50/70 border border-amber-200 rounded-2xl p-6 space-y-3">
          <h2 className="text-sm sm:text-base font-semibold text-amber-950 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
            <span>Important Disclaimer</span>
          </h2>
          <p className="text-xs text-amber-950/90 leading-relaxed">{PATIENT_BOOKING_GUIDE.disclaimer.intro}</p>
          <ul className="space-y-1.5">
            {PATIENT_BOOKING_GUIDE.disclaimer.bullets.map((b, i) => (
              <li key={i} className="text-xs text-amber-950/90 leading-relaxed flex items-start gap-2">
                <span className="font-bold">•</span>
                <span>{b}</span>
              </li>
            ))}
          </ul>
          <p className="text-xs font-medium text-amber-950 pt-1">{PATIENT_BOOKING_GUIDE.disclaimer.closing}</p>
        </section>
      </div>
    </div>
  );
}

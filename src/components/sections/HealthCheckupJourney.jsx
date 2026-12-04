import React from 'react';
import { resolveVideoUrl } from '../../utils/mediaUrl';
import { Upload, MessageSquare } from 'lucide-react';
import { openWhatsApp, DEFAULT_MESSAGES } from '../../utils/whatsapp';

const STEPS = [
  {
    num: '01',
    title: 'Book with Ease',
    description: 'Upload your prescription file or choose diagnostic tests from our catalog in seconds.',
    image: '/images/journey/step1_book.svg',
    badgeBg: 'bg-[#fff0e6] border-[#ffd8bf]'
  },
  {
    num: '02',
    title: 'Hassle-Free Home Collection',
    description: 'Safe & timely sample collection by trained, certified phlebotomists right at your doorstep.',
    image: '/images/journey/step2_collection.svg',
    badgeBg: 'bg-[#f3e8ff] border-[#e9d5ff]'
  },
  {
    num: '03',
    title: 'Secure Sample Transfer',
    description: 'Temperature-controlled and safe sample logistics to accredited NABL processing labs.',
    image: '/images/journey/step3_transfer.svg',
    badgeBg: 'bg-[#e0f2fe] border-[#bae6fd]'
  },
  {
    num: '04',
    title: 'Quick & Easy Report Access',
    description: 'Get verified smart digital PDF reports delivered directly via WhatsApp, SMS, and Email.',
    image: '/images/journey/step4_reports.svg',
    badgeBg: 'bg-[#dcfce7] border-[#bbf7d0]'
  }
];

export default function HealthCheckupJourney({ onOpenUploadModal }) {
  return (
    <section aria-label="Health Checkup Journey" className="bg-[#fafafa] border-b border-slate-200/80 py-10 sm:py-14 font-sans">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8 sm:space-y-10">
        
        <div className="space-y-2 max-w-2xl mx-auto text-center">
          <div className="text-sm sm:text-base font-semibold text-slate-600">
            Your Health Express
          </div>
          <h2 className="text-2xl sm:text-3xl font-bold text-purple-700 tracking-tight">
            Patient Health Checkup Journey
          </h2>
          <div className="h-[2px] w-48 sm:w-60 mx-auto bg-gradient-to-r from-transparent via-purple-500 to-transparent my-2" />
          <p className="text-xs sm:text-sm text-slate-500 font-medium leading-relaxed">
            Experience healthcare built around absolute speed and precision. Book your diagnostic tests instantly, enjoy seamless doorstep sample collection, and trust verified reports every single time.
          </p>
        </div>

        <div className="grid items-stretch gap-6 lg:grid-cols-12 lg:gap-8">
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:col-span-7">
            {STEPS.map((step, idx) => (
              <article key={idx} className="flex min-h-[190px] flex-col rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-sm transition-shadow hover:shadow-md sm:min-h-[210px] sm:p-5">
                <div className="flex items-center justify-between gap-2">
                  <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border p-2 sm:h-12 sm:w-12 ${step.badgeBg}`}>
                    <img src={step.image} alt="" className="h-full w-full object-contain select-none pointer-events-none" />
                  </div>
                  <span className="text-[10px] font-extrabold tracking-[0.16em] text-purple-700 sm:text-xs">
                    Step {step.num}
                  </span>
                </div>
                <h3 className="mt-3 text-xs font-bold leading-snug text-slate-900 sm:text-sm">
                  {step.title}
                </h3>
                <p className="mt-1.5 text-[11px] font-medium leading-relaxed text-slate-500 sm:text-xs">
                  {step.description}
                </p>
              </article>
            ))}
          </div>

          <div className="relative min-h-[220px] overflow-hidden rounded-3xl bg-slate-200 shadow-lg shadow-slate-900/10 sm:aspect-video lg:col-span-5 lg:aspect-auto lg:min-h-full">
            <video
              autoPlay
              muted
              playsInline
              loop
              preload="metadata"
              aria-label="Health Express care journey"
              className="absolute inset-0 h-full w-full object-cover"
            >
              <source src={resolveVideoUrl('/videos/healthexpress.mp4')} type="video/mp4" />
            </video>
          </div>
        </div>

        <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
          <button
            onClick={onOpenUploadModal}
            className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-purple-700 hover:bg-purple-800 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-sm transition-all active:scale-95 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5 text-purple-200" />
            <span>Upload Doctor's Prescription</span>
          </button>

          <button
            onClick={() => openWhatsApp(DEFAULT_MESSAGES.general)}
            className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-sm transition-all active:scale-95 cursor-pointer"
          >
            <MessageSquare className="w-3.5 h-3.5 fill-current text-emerald-200" />
            <span>Connect on WhatsApp</span>
          </button>
        </div>

      </div>
    </section>
  );
}

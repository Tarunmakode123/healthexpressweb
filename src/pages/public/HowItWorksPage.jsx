import React from 'react';
import HealthCheckupJourney from '../../components/sections/HealthCheckupJourney';
import HealthExpressAdvantage from '../../components/sections/HealthExpressAdvantage';

export default function HowItWorksPage({ onOpenUploadModal }) {
  return (
    <main className="min-h-screen bg-white">
      <header className="border-b border-purple-100 bg-gradient-to-b from-purple-50 via-white to-white py-12 sm:py-16">
        <div className="mx-auto max-w-4xl px-4 text-center sm:px-6 lg:px-8">
          <p className="text-xs font-extrabold uppercase tracking-[0.18em] text-purple-700">
            Simple, supported healthcare
          </p>
          <h1 className="mt-3 text-3xl font-black tracking-tight text-slate-950 sm:text-5xl">
            How Health Express Works
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-sm font-medium leading-relaxed text-slate-600 sm:text-base">
            From booking and doorstep collection to verified digital reports, our team helps coordinate each step.
            Trust and quality are built into the journey with trained professionals, accredited lab partners, and transparent care.
          </p>
        </div>
      </header>

      <HealthCheckupJourney onOpenUploadModal={onOpenUploadModal} />
      <HealthExpressAdvantage />
    </main>
  );
}

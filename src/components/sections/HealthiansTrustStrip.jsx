import React from 'react';

const FEATURES = [
  {
    image: '/images/trust-strip/nabl_accredited.svg',
    title: 'CAP & NABL',
    subtitle: 'Accredited Labs',
    iconBg: 'bg-emerald-50 border-emerald-200'
  },
  {
    image: '/images/trust-strip/ontime_sample.svg',
    title: 'On-Time Sample',
    subtitle: 'Doorstep Collection',
    iconBg: 'bg-amber-50 border-amber-200'
  },
  {
    image: '/images/trust-strip/smart_reports.svg',
    title: 'Smart Reports',
    subtitle: 'Fast in 6 Hours',
    iconBg: 'bg-blue-50 border-blue-200'
  },
  {
    image: '/images/trust-strip/doctor_consult.svg',
    title: 'Free Report',
    subtitle: 'Doctor Consultation',
    iconBg: 'bg-purple-50 border-purple-200'
  }
];

export default function HealthiansTrustStrip() {
  return (
    <section aria-label="Why Patients Trust Us" className="border-y border-slate-100 bg-white py-6 font-sans sm:py-8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid gap-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,2fr)] lg:items-center lg:gap-10">
          <div className="max-w-sm">
            <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-purple-700">
              Care you can count on
            </p>
            <h2 className="mt-1 text-lg font-bold leading-snug text-slate-900 sm:text-xl">
              Trusted healthcare, from booking to results.
            </h2>
            <p className="mt-1 text-xs font-medium text-slate-500">
              Chosen by <span className="font-bold text-slate-700">10,000+ patients</span> and families.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-x-5 gap-y-5 sm:grid-cols-4 sm:gap-x-6">
            {FEATURES.map((item) => (
              <div key={item.title} className="flex items-start gap-2.5">
                <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full border p-2 ${item.iconBg}`}>
                  <img src={item.image} alt="" className="h-full w-full object-contain select-none" />
                </div>
                <div className="min-w-0 pt-0.5">
                  <h3 className="text-xs font-bold leading-tight text-slate-900">
                    {item.title}
                  </h3>
                  <p className="mt-1 text-[11px] font-medium leading-snug text-slate-500">
                    {item.subtitle}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

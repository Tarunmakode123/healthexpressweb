import React, { useState, useEffect } from 'react';
import { DEFAULT_TRUST_STRIP, fetchSiteContentMap } from '../../services/cmsService';

export default function HealthiansTrustStrip() {
  const [trustStrip, setTrustStrip] = useState(DEFAULT_TRUST_STRIP);

  useEffect(() => {
    let active = true;
    fetchSiteContentMap().then((map) => {
      if (active && map?.trust_strip) {
        setTrustStrip({ ...DEFAULT_TRUST_STRIP, ...map.trust_strip });
      }
    });
    return () => { active = false; };
  }, []);

  const features = Array.isArray(trustStrip.features) && trustStrip.features.length > 0
    ? trustStrip.features
    : DEFAULT_TRUST_STRIP.features;

  return (
    <section aria-label="Why Patients Trust Us" className="py-3 sm:py-4 font-sans bg-slate-50/60">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs hover:shadow-sm transition-shadow py-2.5 px-4 sm:py-3 sm:px-6 flex flex-col lg:flex-row items-center justify-between gap-3 lg:gap-6">
          <div className="shrink-0 lg:border-r lg:border-dashed lg:border-slate-300 lg:pr-6 text-center lg:text-left">
            <h3 className="text-sm sm:text-base font-bold text-slate-800 leading-tight">
              {trustStrip.heading_prefix || 'Why'} <span className="text-purple-700 font-extrabold">{trustStrip.heading_count || '10,000+'}</span> Patients
              <span className="block text-xs sm:text-sm font-medium text-slate-500 mt-0.5">
                {trustStrip.heading_suffix || 'Trust Health Express'}
              </span>
            </h3>
          </div>

          <div className="flex-1 w-full grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4 lg:gap-6 items-center">
            {features.map((item) => (
              <div key={item.title} className="flex items-center gap-2.5 sm:gap-3 group">
                <div className={`w-10 h-10 sm:w-11 sm:h-11 rounded-xl flex items-center justify-center shrink-0 border shadow-2xs transition-transform duration-300 group-hover:scale-110 p-1.5 ${item.iconBg}`}>
                  <img src={item.image} alt={item.title} className="w-full h-full object-contain filter drop-shadow-2xs select-none pointer-events-none" />
                </div>
                <div className="space-y-0.5 text-left min-w-0">
                  <div className="text-xs sm:text-[13px] font-bold text-slate-900 leading-tight">
                    {item.title}
                  </div>
                  <div className="text-[11px] sm:text-xs font-medium text-slate-500 leading-snug">
                    {item.subtitle}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

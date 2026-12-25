import React, { useState, useEffect } from 'react';
import { DEFAULT_ADVANTAGES, fetchSiteContentMap } from '../../services/cmsService';

export default function HealthExpressAdvantage() {
  const [advData, setAdvData] = useState(DEFAULT_ADVANTAGES);

  useEffect(() => {
    let active = true;
    fetchSiteContentMap().then((map) => {
      if (active && map?.advantages_section) {
        setAdvData({ ...DEFAULT_ADVANTAGES, ...map.advantages_section });
      }
    });
    return () => { active = false; };
  }, []);

  const ADVANTAGES = Array.isArray(advData.items) && advData.items.length > 0
    ? advData.items
    : DEFAULT_ADVANTAGES.items;

  return (
    <section aria-label="Why Choose Health Express" className="bg-white border-b border-slate-200/80 py-7 sm:py-9 font-sans">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8 sm:space-y-10">
        
        {/* Borderless Centered Healthians Heading */}
        <div className="text-center space-y-1.5 max-w-xl mx-auto">
          <h2 className="text-xl sm:text-2xl font-bold text-purple-700 tracking-tight">
            {advData.heading || 'Why Choose Health Express'}
          </h2>
          <p className="text-xs sm:text-sm font-semibold text-slate-500 uppercase tracking-wider">
            {advData.subtitle || 'The Health Express Advantage'}
          </p>
        </div>

        {/* 6-Column Icon Row: Prominent 3D Icons without Numbers */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-6 sm:gap-5 lg:gap-6 pt-2">
          {ADVANTAGES.map((item, idx) => {
            return (
              <div key={idx} className="flex flex-col items-start text-left space-y-3 group">
                
                {/* Enlarged 3D Vector Icon Box */}
                <div className={`w-14 h-14 sm:w-16 sm:h-16 rounded-2xl border flex items-center justify-center transition-all duration-300 group-hover:scale-110 shadow-xs p-2.5 sm:p-3 ${item.iconBg}`}>
                  <img src={item.image} alt={item.title} className="w-full h-full object-contain" />
                </div>

                {/* Caption below */}
                <div className="space-y-1">
                  <h3 className="text-xs sm:text-[13px] font-bold text-slate-900 leading-snug">
                    {item.title}
                  </h3>
                  <p className="text-[11px] text-slate-500 font-medium leading-normal">
                    {item.desc}
                  </p>
                </div>

              </div>
            );
          })}
        </div>

      </div>
    </section>
  );
}

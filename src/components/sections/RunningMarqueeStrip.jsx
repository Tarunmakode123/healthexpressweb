import React from 'react';

const MARQUEE_ITEMS = [
  'Longevity',
  'Optimization',
  'Metabolic Health',
  "Men's Hormones",
  "Women's Hormones",
  'Obesity',
  'Athletic Performance',
  'Diet Optimization',
  'Supplement Protocols',
  'Weight Loss',
  'Injury Prevention',
  'Advanced Diagnostics',
  'DEXA Scans',
  'Disease Prevention',
  'Blood Biomarkers',
  'Care Coordination',
  'Holistic Approach',
];

export default function RunningMarqueeStrip() {
  return (
    <div
      aria-label="Health & Diagnostics Focus Areas"
      className="w-full bg-slate-950 text-white py-2.5 overflow-hidden border-y border-slate-800 select-none font-sans"
    >
      <style>{`
        @keyframes he-marquee-scroll {
          0% { transform: translateX(0); }
          100% { transform: translateX(-50%); }
        }
        .he-marquee-track {
          display: flex;
          width: max-content;
          animation: he-marquee-scroll 38s linear infinite;
        }
        .he-marquee-track:hover {
          animation-play-state: paused;
        }
      `}</style>

      <div className="he-marquee-track items-center">
        {[0, 1].map((dupIdx) => (
          <div key={dupIdx} className="flex items-center shrink-0">
            {MARQUEE_ITEMS.map((item, idx) => (
              <React.Fragment key={`${dupIdx}-${idx}`}>
                <span className="px-4 text-xs sm:text-[13px] font-medium tracking-wide text-slate-100 whitespace-nowrap">
                  {item}
                </span>
                <span className="text-purple-400 text-xs font-bold" aria-hidden="true">
                  •
                </span>
              </React.Fragment>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

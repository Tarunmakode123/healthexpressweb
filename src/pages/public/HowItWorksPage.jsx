import React, { useState, useEffect } from 'react';
import HealthCheckupJourney from '../../components/sections/HealthCheckupJourney';
import HealthExpressAdvantage from '../../components/sections/HealthExpressAdvantage';
import { DEFAULT_SUBPAGES_CONTENT, fetchSiteContentMap } from '../../services/cmsService';

export default function HowItWorksPage({ onOpenUploadModal }) {
  const [pageCopy, setPageCopy] = useState(DEFAULT_SUBPAGES_CONTENT.how_it_works);

  useEffect(() => {
    let active = true;
    fetchSiteContentMap().then((map) => {
      if (active && map?.subpages_content?.how_it_works) {
        setPageCopy({ ...DEFAULT_SUBPAGES_CONTENT.how_it_works, ...map.subpages_content.how_it_works });
      }
    });
    return () => { active = false; };
  }, []);

  return (
    <main className="min-h-screen bg-white">
      <header className="border-b border-purple-100 bg-gradient-to-b from-purple-50 via-white to-white py-12 sm:py-16">
        <div className="mx-auto max-w-4xl px-4 text-center sm:px-6 lg:px-8">
          <p className="text-xs font-extrabold uppercase tracking-[0.18em] text-purple-700">
            {pageCopy.eyebrow || 'Simple, supported healthcare'}
          </p>
          <h1 className="mt-3 text-3xl font-black tracking-tight text-slate-950 sm:text-5xl">
            {pageCopy.headline || 'How Health Express Works'}
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-sm font-medium leading-relaxed text-slate-600 sm:text-base">
            {pageCopy.subtitle}
          </p>
        </div>
      </header>

      <HealthCheckupJourney onOpenUploadModal={onOpenUploadModal} />
      <HealthExpressAdvantage />
    </main>
  );
}

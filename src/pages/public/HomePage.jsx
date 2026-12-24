import React from 'react';
import HeroSection from '../../components/sections/HeroSection';
import RunningMarqueeStrip from '../../components/sections/RunningMarqueeStrip';
import HomeCategoryTiles from '../../components/sections/HomeCategoryTiles';
import HealthiansTrustStrip from '../../components/sections/HealthiansTrustStrip';
import NewServicesSection from '../../components/sections/NewServicesSection';
import HealthCheckupJourney from '../../components/sections/HealthCheckupJourney';
import HealthExpressAdvantage from '../../components/sections/HealthExpressAdvantage';
import HealthRecordsSection from '../../components/sections/HealthRecordsSection';
import Newreviewsection from '../../components/sections/Newreviewsection';
import Newfaqsection from '../../components/sections/Newfaqsection';
import HealthLibrarySection from '../../components/sections/HealthLibrarySection';
import StickyMobileCTA from '../../components/layout/StickyMobileCTA';

export default function HomePage({ onOpenUploadModal, onOpenCalculatorModal }) {
  return (
    <div className="space-y-0 relative font-healthians">
      <HeroSection onOpenUploadModal={onOpenUploadModal} />

      <RunningMarqueeStrip />

      <HealthiansTrustStrip />

      <HomeCategoryTiles onOpenUploadModal={onOpenUploadModal} />

      <NewServicesSection />

      <HealthCheckupJourney onOpenUploadModal={onOpenUploadModal} />

      <HealthExpressAdvantage />

      <HealthRecordsSection />

      <Newreviewsection />

      <Newfaqsection />

      <HealthLibrarySection />

      <StickyMobileCTA onOpenUploadModal={onOpenUploadModal} />
    </div>
  );
}

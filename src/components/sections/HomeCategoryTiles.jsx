import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, MapPin, MessageSquare, X } from 'lucide-react';
import { openWhatsApp } from '../../utils/whatsapp';
import { DEFAULT_HOME_SERVICES_INTRO, fetchSiteContentMap } from '../../services/cmsService';

const SERVICE_TILES = [
  {
    title: 'Lab Tests',
    subtitle: 'Blood & pathology panels',
    image: 'https://images.unsplash.com/photo-1579154204601-01588f351e67?auto=format&fit=crop&w=600&q=80',
    href: '/services?category=lab-tests'
  },
  {
    title: 'Radiology',
    subtitle: 'MRI, CT, X-Ray & Ultrasound',
    image: 'https://images.unsplash.com/photo-1516549655169-df83a0774514?auto=format&fit=crop&w=600&q=80',
    href: '/services?category=imaging'
  },
  {
    title: 'Genomics',
    subtitle: 'DNA & hereditary screening',
    image: 'https://images.unsplash.com/photo-1532187863486-abf9dbad1b69?auto=format&fit=crop&w=600&q=80',
    href: '/genomics'
  },
  {
    title: 'Health Packages',
    subtitle: 'Full body preventive checkups',
    image: '/images/service-health-packages.jpg',
    href: '/services?category=health-packages'
  },
  {
    title: 'Home Nursing',
    subtitle: 'Trained bedside care at home',
    image: 'https://images.unsplash.com/photo-1576091160550-2173dba999ef?auto=format&fit=crop&w=600&q=80',
    href: '/home-nursing-care'
  },
  {
    title: 'Telemedicine',
    subtitle: 'Online doctor consultations',
    image: 'https://images.unsplash.com/photo-1559839734-2b71ea197ec2?auto=format&fit=crop&w=600&q=80',
    href: '/telemedicine'
  }
];

export default function HomeCategoryTiles() {
  const [isAvailabilityOpen, setIsAvailabilityOpen] = useState(false);
  const [introData, setIntroData] = useState(DEFAULT_HOME_SERVICES_INTRO);

  useEffect(() => {
    let active = true;
    fetchSiteContentMap().then((map) => {
      if (active && map?.home_services_intro) {
        setIntroData({ ...DEFAULT_HOME_SERVICES_INTRO, ...map.home_services_intro });
      }
    });
    return () => { active = false; };
  }, []);

  const serviceTiles = Array.isArray(introData.tiles) && introData.tiles.length > 0
    ? introData.tiles
    : SERVICE_TILES;

  return (
    <section aria-label="Explore Our Services" className="bg-white pt-4 pb-8 sm:pt-5 sm:pb-10 font-sans">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* LEFT COLUMN: The Problem We Solve + CTA + Visible Availability Disclaimer */}
          <div className="lg:col-span-5 rounded-3xl border border-slate-200/90 bg-slate-50/70 p-6 sm:p-8 shadow-2xs flex flex-col justify-between text-left space-y-6">
            <div className="space-y-4">
              <div className="text-xs font-extrabold uppercase tracking-wider text-purple-700">
                The Problem We Solve
              </div>

              <h2 className="text-2xl sm:text-3xl font-black text-slate-900 leading-tight tracking-tight">
                Healthcare shouldn&apos;t feel like a second job.
              </h2>

              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                Finding a provider, comparing prices, arranging appointments, coordinating home services and following up on reports can take more effort than it should.
              </p>

              <div className="pt-1 space-y-1.5">
                <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
                  That&apos;s where we come in.
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  Health Express brings the coordination together, helping you navigate healthcare without having to manage every detail yourself.
                </p>
              </div>

              <ul className="pt-2 space-y-2.5 text-xs sm:text-[13px] text-slate-700">
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-purple-700 shrink-0 mt-0.5" />
                  <span><strong className="text-slate-900">Dedicated Health Manager</strong> — one point of contact from booking to follow-up</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-purple-700 shrink-0 mt-0.5" />
                  <span><strong className="text-slate-900">Whole-Family Profiles</strong> — manage parents, spouse &amp; children in one account</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-purple-700 shrink-0 mt-0.5" />
                  <span><strong className="text-slate-900">Transparent Comparison</strong> — compare diagnostic options &amp; pricing upfront</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-purple-700 shrink-0 mt-0.5" />
                  <span><strong className="text-slate-900">Prescription-to-Booking Help</strong> — upload any Rx and we arrange the rest</span>
                </li>
              </ul>
            </div>

            <div className="space-y-4 pt-2">
              <button
                type="button"
                onClick={() =>
                  openWhatsApp('Hello Health Express, I would like help coordinating healthcare for my family.')
                }
                className="w-full sm:w-auto px-5 py-3 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-xs"
              >
                <MessageSquare className="w-4 h-4 shrink-0" />
                <span>Coordinate your Family Care</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>

              {/* Visible Availability Disclaimer */}
              <div className="p-3.5 rounded-2xl bg-white border border-purple-200/80 flex items-start justify-between gap-3 text-xs">
                <div className="flex items-start gap-2 text-slate-700 font-medium leading-snug">
                  <MapPin className="w-4 h-4 text-purple-700 shrink-0 mt-0.5" />
                  <span>Availability of select services depends on your location.</span>
                </div>
                <button
                  type="button"
                  onClick={() => setIsAvailabilityOpen(true)}
                  className="text-purple-700 hover:text-purple-900 font-extrabold hover:underline cursor-pointer shrink-0"
                >
                  Learn more
                </button>
              </div>
            </div>
          </div>

          {/* RIGHT COLUMN: Our Services (3 + 3 Uniform Image Grid) */}
          <div className="lg:col-span-7 rounded-3xl border border-slate-200/90 bg-white p-6 sm:p-8 shadow-2xs flex flex-col justify-start text-left space-y-5">
            <div className="space-y-2">
              <div className="text-xs font-extrabold uppercase tracking-wider text-purple-700">
                {introData.right_eyebrow || 'Our Services'}
              </div>
              <h2 className="text-xl sm:text-2xl font-black text-slate-900 leading-snug">
                {introData.right_heading || 'Healthcare needs are different. Your starting point should be simple.'}
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                {introData.right_subtitle || 'Explore the services you need, compare available options and let your Health Manager help coordinate the next steps.'}
              </p>
            </div>

            {/* 6 Services: 3 on first row, 3 on second row, stretched to fill column height */}
            <div className="grid grid-cols-2 sm:grid-cols-3 sm:grid-rows-2 gap-3.5 sm:gap-4 items-stretch flex-1">
              {serviceTiles.map((tile) => (
                <Link
                  key={tile.title}
                  to={tile.href}
                  className="group rounded-2xl border border-slate-200/90 hover:border-purple-400 bg-white hover:bg-purple-50/30 overflow-hidden flex flex-col justify-between transition-all hover:-translate-y-0.5 hover:shadow-md h-full"
                >
                  <div className="h-28 sm:h-32 lg:h-auto lg:flex-1 lg:min-h-[125px] w-full overflow-hidden bg-slate-100">
                    <img
                      src={tile.image}
                      alt={tile.title}
                      loading="lazy"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                  </div>
                  <div className="p-3 flex flex-col justify-between shrink-0 space-y-1">
                    <div>
                      <div className="text-xs sm:text-[13.5px] font-extrabold text-slate-900 group-hover:text-purple-800 leading-tight">
                        {tile.title}
                      </div>
                      <div className="text-[11px] text-slate-500 leading-snug mt-0.5 line-clamp-1">
                        {tile.subtitle}
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-purple-700 group-hover:text-purple-900 pt-1">
                      <span>Explore</span>
                      <ArrowRight className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Sheet / Popup for Service Availability */}
      {isAvailabilityOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setIsAvailabilityOpen(false)}
        >
          <div
            className="bg-white w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-2xl p-6 space-y-4 text-left"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="text-base sm:text-lg font-black text-slate-900">
                  Service availability
                </h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  Health Express offers services across India, with availability varying by service.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsAvailabilityOpen(false)}
                aria-label="Close"
                className="text-slate-400 hover:text-slate-700 cursor-pointer p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="divide-y divide-slate-100 text-xs sm:text-sm">
              <div className="py-3 flex items-center justify-between gap-3">
                <div>
                  <div className="font-bold text-slate-900">Across India</div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    Telemedicine · Surgery · Genomics
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-[11px] font-bold shrink-0">
                  National
                </span>
              </div>

              <div className="py-3 flex items-center justify-between gap-3">
                <div>
                  <div className="font-bold text-slate-900">Selected cities</div>
                  <div className="text-xs text-slate-500 mt-0.5">Home Nursing</div>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-sky-50 text-sky-800 border border-sky-200 text-[11px] font-bold shrink-0">
                  City-based
                </span>
              </div>

              <div className="py-3 flex items-center justify-between gap-3">
                <div>
                  <div className="font-bold text-slate-900">PIN-code dependent</div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    Lab Tests · Radiology · Health Packages
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-purple-50 text-purple-800 border border-purple-200 text-[11px] font-bold shrink-0">
                  Location check
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

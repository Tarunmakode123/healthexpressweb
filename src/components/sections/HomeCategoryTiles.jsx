import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  FlaskConical,
  Scan,
  Dna,
  ClipboardList,
  HeartPulse,
  Video,
  MapPin,
  X
} from 'lucide-react';

const SERVICE_TILES = [
  {
    title: 'Lab Tests',
    icon: FlaskConical,
    href: '/services?category=lab-tests'
  },
  {
    title: 'Radiology',
    icon: Scan,
    href: '/services?category=imaging'
  },
  {
    title: 'Genomics',
    icon: Dna,
    href: '/genomics'
  },
  {
    title: 'Health Packages',
    icon: ClipboardList,
    href: '/services?category=health-packages'
  },
  {
    title: 'Home Nursing',
    icon: HeartPulse,
    href: '/home-nursing-care'
  },
  {
    title: 'Telemedicine',
    icon: Video,
    href: '/telemedicine'
  }
];

export default function HomeCategoryTiles() {
  const [isAvailabilityOpen, setIsAvailabilityOpen] = useState(false);

  return (
    <section aria-label="Explore Our Services" className="bg-white pt-8 pb-10 sm:pt-10 sm:pb-12 font-sans">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="rounded-3xl border border-slate-200/90 bg-white p-6 sm:p-8 shadow-2xs space-y-6">
          {/* Heading */}
          <div className="space-y-1 text-left">
            <h2 className="text-xl sm:text-2xl font-black text-slate-900">
              Healthcare access, across India.
            </h2>
            <p className="text-xs sm:text-sm font-bold text-slate-600">
              Explore our services
            </p>
          </div>

          {/* 6 Clean Purple Line Icons */}
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-4 sm:gap-6">
            {SERVICE_TILES.map((tile) => {
              const Icon = tile.icon;
              return (
                <Link
                  key={tile.title}
                  to={tile.href}
                  className="flex flex-col items-center text-center group"
                >
                  <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-purple-50 group-hover:bg-purple-100 border border-purple-100 flex items-center justify-center transition-all group-hover:-translate-y-0.5 shadow-2xs">
                    <Icon className="w-6 h-6 sm:w-7 sm:h-7 text-purple-700 stroke-[1.75]" />
                  </div>
                  <span className="text-xs sm:text-[13px] font-bold text-slate-800 group-hover:text-purple-800 mt-2.5 leading-tight">
                    {tile.title}
                  </span>
                </Link>
              );
            })}
          </div>

          {/* Bottom Availability Strip */}
          <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 text-slate-600 font-medium">
              <MapPin className="w-4 h-4 text-purple-700 shrink-0" />
              <span>Availability of select services depends on your location.</span>
            </div>

            <button
              type="button"
              onClick={() => setIsAvailabilityOpen(true)}
              className="text-purple-700 hover:text-purple-900 font-extrabold hover:underline cursor-pointer"
            >
              Learn more
            </button>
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

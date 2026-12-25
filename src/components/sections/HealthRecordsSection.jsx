import React, { useState, useEffect } from 'react';
import { ArrowRight } from 'lucide-react';
import { openWhatsApp } from '../../utils/whatsapp';
import { DEFAULT_HEALTH_RECORDS_SECTION, fetchSiteContentMap } from '../../services/cmsService';

export default function HealthRecordsSection() {
  const [recordsData, setRecordsData] = useState(DEFAULT_HEALTH_RECORDS_SECTION);

  useEffect(() => {
    let active = true;
    fetchSiteContentMap().then((map) => {
      if (active && map?.health_records_section) {
        setRecordsData({ ...DEFAULT_HEALTH_RECORDS_SECTION, ...map.health_records_section });
      }
    });
    return () => { active = false; };
  }, []);

  return (
    // Main section with correct public folder path for recordimg.png
    <section 
      className="py-8 sm:py-10 bg-white relative bg-cover bg-center bg-no-repeat font-sans"
      style={{ backgroundImage: "url('/images/services/recordimg.png')" }}
    >
      {/* Dark overlay to ensure background image balances with the text box */}
      <div className="absolute inset-0 bg-black/35"></div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10 flex justify-end">
        {/* Content Box: White shadow overlay positioned on the right corner */}
        <div className="bg-white/95 backdrop-blur-md p-6 sm:p-8 max-w-xl w-full shadow-xl shadow-black/20 rounded-2xl border border-white/40 space-y-4 text-left">
          
          {/* Eyebrow Tag */}
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-purple-100 text-purple-900 border border-purple-200 text-xs font-bold uppercase tracking-wide">
            <img src="/images/health-vault/vault_locker.svg" alt="Digital Vault" className="w-4 h-4 object-contain" />
            <span>{recordsData.eyebrow || 'Smart Digital Vault'}</span>
          </div>

          {/* Main Heading */}
          <h2 className="text-xl sm:text-2xl lg:text-3xl font-bold text-slate-900 tracking-tight leading-snug">
            {recordsData.heading || 'All Your Health Records in One Secure Locker'}
          </h2>

          {/* Description Text */}
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed font-medium">
            {recordsData.description || 'Keep family reports, prescriptions, and medical history organized. Access your records from anywhere in the world—just a quick signup away!'}
          </p>

          {/* Key Benefit Points */}
          <div className="space-y-3 pt-1">
            <div className="flex items-center gap-3 text-xs sm:text-sm font-semibold text-slate-800">
              <div className="w-8 h-8 rounded-lg bg-purple-50 border border-purple-200 flex items-center justify-center shrink-0 p-1 shadow-2xs">
                <img src="/images/health-vault/vault_cloud_globe.svg" alt="Global Access" className="w-full h-full object-contain" />
              </div>
              <span>Access from anywhere, anytime instantly</span>
            </div>
            <div className="flex items-center gap-3 text-xs sm:text-sm font-semibold text-slate-800">
              <div className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center shrink-0 p-1 shadow-2xs">
                <img src="/images/health-vault/vault_secure_lock.svg" alt="Encrypted Vault" className="w-full h-full object-contain" />
              </div>
              <span>100% Secure & Private digital storage</span>
            </div>
          </div>

          {/* Call to Action Button */}
          <div className="pt-2">
            <button
              onClick={() => openWhatsApp("Hello Health Express, I'd like to sign up and secure my health records in the digital locker.")}
              className="w-full sm:w-auto px-6 py-3 rounded-xl bg-purple-700 hover:bg-purple-800 text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-md shadow-purple-900/20 transition-all duration-300 hover:scale-105 cursor-pointer"
            >
              <span>Get Started with Signup</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

        </div>
      </div>
    </section>
  );
}
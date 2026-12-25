import React, { useState, useEffect, useCallback } from 'react';
import {
  Globe, Save, RefreshCw, AlertTriangle, Plus, Trash2,
  Sparkles, Phone, Scale, Layout
} from 'lucide-react';
import {
  DEFAULT_HERO_CONFIG,
  DEFAULT_HERO_PACKAGE_BANNERS,
  fetchAdminSiteContent,
  upsertAdminSiteContent
} from '../../services/cmsService';
import { VERIFIED_CONTACT_INFO } from '../../data/siteContent';
import { LEGAL_POLICIES } from '../../data/legalPolicies';

const BANNER_THEME_PRESETS = [
  { label: 'Purple Glow', gradient: 'from-[#f5eeff] via-white to-[#e9d8ff]', accent: 'bg-purple-700' },
  { label: 'Sky Blue', gradient: 'from-[#eef8ff] via-white to-[#e0f2fe]', accent: 'bg-purple-700' },
  { label: 'Emerald Mint', gradient: 'from-[#ecfdf5] via-white to-[#d1fae5]', accent: 'bg-emerald-700' },
  { label: 'Warm Amber', gradient: 'from-[#fff7ed] via-white to-[#ffedd5]', accent: 'bg-purple-700' },
  { label: 'Rose Pink', gradient: 'from-[#fdf2f8] via-white to-[#fce7f3]', accent: 'bg-purple-700' }
];

const POLICY_KEYS = [
  { key: 'cookies', label: 'Cookie Policy' },
  { key: 'consent', label: 'Consent & Communications' },
  { key: 'privacy', label: 'Privacy Policy' },
  { key: 'refund', label: 'Refund, Shipping & Fees' },
  { key: 'terms', label: 'Terms & Conditions' },
  { key: 'account-deletion', label: 'Account Deletion' }
];

export default function AdminSiteContentPanel({ onToast }) {
  const [activeSection, setActiveSection] = useState('hero'); // 'hero' | 'banners' | 'contact' | 'legal'
  const [loading, setLoading] = useState(true);
  const [migrationPending, setMigrationPending] = useState(false);
  const [saving, setSaving] = useState(false);

  const [heroForm, setHeroForm] = useState(DEFAULT_HERO_CONFIG);
  const [banners, setBanners] = useState(DEFAULT_HERO_PACKAGE_BANNERS);
  const [contactForm, setContactForm] = useState(VERIFIED_CONTACT_INFO);

  const [legalPoliciesMap, setLegalPoliciesMap] = useState(LEGAL_POLICIES);
  const [selectedPolicyKey, setSelectedPolicyKey] = useState('privacy');

  const notify = useCallback((type, msg) => {
    if (onToast) onToast(type, msg);
  }, [onToast]);

  const loadContent = useCallback(async () => {
    setLoading(true);
    const res = await fetchAdminSiteContent();
    if (res.success) {
      setMigrationPending(false);
      const map = {};
      (res.items || []).forEach((row) => {
        map[row.key] = row.content;
      });
      if (map.hero_config) {
        setHeroForm({ ...DEFAULT_HERO_CONFIG, ...map.hero_config });
      }
      if (Array.isArray(map.hero_package_banners?.items) && map.hero_package_banners.items.length > 0) {
        setBanners(map.hero_package_banners.items);
      }
      if (map.contact_info) {
        setContactForm({ ...VERIFIED_CONTACT_INFO, ...map.contact_info });
      }
      if (map.legal_policies) {
        setLegalPoliciesMap({ ...LEGAL_POLICIES, ...map.legal_policies });
      }
    } else {
      setMigrationPending(Boolean(res.migrationPending));
      if (!res.migrationPending) {
        notify('error', res.error || 'Failed to load site content.');
      }
    }
    setLoading(false);
  }, [notify]);

  useEffect(() => {
    loadContent();
  }, [loadContent]);

  const handleSaveHero = async (e) => {
    e.preventDefault();
    setSaving(true);
    const res = await upsertAdminSiteContent({
      key: 'hero_config',
      label: 'Homepage Hero Headline & Search',
      category: 'homepage',
      content: heroForm
    });
    setSaving(false);
    if (res.success) notify('success', 'Homepage hero updated live.');
    else notify('error', res.error || 'Failed to save hero config.');
  };

  const handleSaveBanners = async (e) => {
    e.preventDefault();
    setSaving(true);
    const cleanItems = banners
      .filter((b) => String(b.name || '').trim() && String(b.slug || '').trim())
      .map((b) => ({
        ...b,
        params: Number(b.params) || 0,
        sellingPrice: Number(b.sellingPrice) || 0,
        mrp: Number(b.mrp) || 0
      }));
    const res = await upsertAdminSiteContent({
      key: 'hero_package_banners',
      label: 'Homepage Revolving 5 Health Package Banners',
      category: 'banners',
      content: { items: cleanItems }
    });
    setSaving(false);
    if (res.success) notify('success', 'Revolving health package banners updated live.');
    else notify('error', res.error || 'Failed to save banners.');
  };

  const handleSaveContact = async (e) => {
    e.preventDefault();
    setSaving(true);
    const res = await upsertAdminSiteContent({
      key: 'contact_info',
      label: 'Support Phone, WhatsApp, Email & Office Address',
      category: 'contact',
      content: contactForm
    });
    setSaving(false);
    if (res.success) notify('success', 'Contact & support details updated live.');
    else notify('error', res.error || 'Failed to save contact details.');
  };

  const handleSaveLegal = async (e) => {
    e.preventDefault();
    setSaving(true);
    const res = await upsertAdminSiteContent({
      key: 'legal_policies',
      label: 'Platform Legal Policies',
      category: 'legal',
      content: legalPoliciesMap
    });
    setSaving(false);
    if (res.success) notify('success', 'Legal policies updated live.');
    else notify('error', res.error || 'Failed to save legal policies.');
  };

  const activePolicy = legalPoliciesMap[selectedPolicyKey] || LEGAL_POLICIES[selectedPolicyKey] || {
    id: selectedPolicyKey,
    title: '',
    effectiveDate: '',
    sections: []
  };

  const updatePolicyField = (field, value) => {
    setLegalPoliciesMap((prev) => ({
      ...prev,
      [selectedPolicyKey]: {
        ...activePolicy,
        [field]: value
      }
    }));
  };

  const updatePolicySection = (idx, field, value) => {
    const nextSections = [...(activePolicy.sections || [])];
    nextSections[idx] = {
      ...nextSections[idx],
      [field]: field === 'content' ? value.split('\n\n').filter((p) => p.trim()) : value
    };
    updatePolicyField('sections', nextSections);
  };

  const addBanner = () => {
    const preset = BANNER_THEME_PRESETS[banners.length % BANNER_THEME_PRESETS.length];
    setBanners((prev) => [
      ...prev,
      {
        name: 'New Health Package',
        slug: 'annual-preventive-health-assessment',
        params: 50,
        sellingPrice: 1999,
        mrp: 3999,
        discount: '50% OFF',
        tag: 'POPULAR',
        gradient: preset.gradient,
        accent: preset.accent
      }
    ]);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-900 border border-slate-800 p-5 rounded-2xl">
        <div>
          <h2 className="text-lg font-black text-white flex items-center gap-2">
            <Globe className="w-5 h-5 text-purple-400" />
            <span>Dynamic Site Content, Banners & Legal CMS</span>
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Edit homepage headlines, revolving health package banners, contact numbers, and legal policies live.
          </p>
        </div>
        <button
          type="button"
          onClick={loadContent}
          className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer self-start"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {migrationPending && (
        <div className="p-4 rounded-2xl bg-amber-950/50 border border-amber-500/40 text-amber-200 text-xs flex items-start gap-3">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <div>
            <div className="font-bold">SQL Migration Required</div>
            <p className="text-amber-300/90 mt-0.5">
              Run <code>supabase/migrations/20261226_dynamic_site_content.sql</code> in Supabase SQL Editor to enable saving CMS changes.
            </p>
          </div>
        </div>
      )}

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'hero', label: 'Homepage Hero', icon: Layout },
          { id: 'banners', label: `Package Banners (${banners.length})`, icon: Sparkles },
          { id: 'contact', label: 'Contact & Support', icon: Phone },
          { id: 'legal', label: 'Legal Policies', icon: Scale }
        ].map((tab) => {
          const IconComp = tab.icon;
          const active = activeSection === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSection(tab.id)}
              className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2 cursor-pointer transition-colors ${
                active
                  ? 'bg-purple-600 text-white'
                  : 'bg-slate-900 border border-slate-800 text-slate-300 hover:bg-slate-800'
              }`}
            >
              <IconComp className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* SECTION 1: HOMEPAGE HERO */}
      {activeSection === 'hero' && (
        <form onSubmit={handleSaveHero} className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4 text-xs">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-slate-400 mb-1 font-semibold">Headline Prefix</label>
              <input
                type="text"
                value={heroForm.headline_prefix}
                onChange={(e) => setHeroForm({ ...heroForm, headline_prefix: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
              />
            </div>
            <div>
              <label className="block text-slate-400 mb-1 font-semibold">Highlighted Phrase (Purple)</label>
              <input
                type="text"
                value={heroForm.headline_highlight}
                onChange={(e) => setHeroForm({ ...heroForm, headline_highlight: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
              />
            </div>
            <div>
              <label className="block text-slate-400 mb-1 font-semibold">Headline Suffix</label>
              <input
                type="text"
                value={heroForm.headline_suffix}
                onChange={(e) => setHeroForm({ ...heroForm, headline_suffix: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-slate-400 mb-1 font-semibold">Hero Subtitle</label>
            <input
              type="text"
              value={heroForm.subtitle}
              onChange={(e) => setHeroForm({ ...heroForm, subtitle: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
            />
          </div>

          <div>
            <label className="block text-slate-400 mb-1 font-semibold">Search Bar Placeholder</label>
            <input
              type="text"
              value={heroForm.search_placeholder}
              onChange={(e) => setHeroForm({ ...heroForm, search_placeholder: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
            />
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? 'Saving...' : 'Save Homepage Hero'}</span>
            </button>
          </div>
        </form>
      )}

      {/* SECTION 2: REVOLVING HEALTH PACKAGE BANNERS */}
      {activeSection === 'banners' && (
        <form onSubmit={handleSaveBanners} className="space-y-4 text-xs">
          <div className="flex items-center justify-between">
            <p className="text-slate-400">
              These banners revolve in the Homepage Hero carousel and link directly to each package page.
            </p>
            <button
              type="button"
              onClick={addBanner}
              className="px-3.5 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Banner</span>
            </button>
          </div>

          <div className="space-y-3">
            {banners.map((b, idx) => (
              <div key={idx} className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-purple-300">Banner #{idx + 1}</span>
                  <button
                    type="button"
                    onClick={() => setBanners((prev) => prev.filter((_, i) => i !== idx))}
                    className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-900/60 text-rose-400 cursor-pointer"
                    title="Remove banner"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-slate-400 mb-1">Package Title *</label>
                    <input
                      type="text"
                      required
                      value={b.name}
                      onChange={(e) => {
                        const next = [...banners];
                        next[idx] = { ...b, name: e.target.value };
                        setBanners(next);
                      }}
                      className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-slate-400 mb-1">Target Service Slug *</label>
                    <input
                      type="text"
                      required
                      value={b.slug}
                      onChange={(e) => {
                        const next = [...banners];
                        next[idx] = { ...b, slug: e.target.value };
                        setBanners(next);
                      }}
                      className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-1">Selling Price (₹)</label>
                    <input
                      type="number"
                      value={b.sellingPrice}
                      onChange={(e) => {
                        const next = [...banners];
                        next[idx] = { ...b, sellingPrice: e.target.value };
                        setBanners(next);
                      }}
                      className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-1">MRP (₹)</label>
                    <input
                      type="number"
                      value={b.mrp}
                      onChange={(e) => {
                        const next = [...banners];
                        next[idx] = { ...b, mrp: e.target.value };
                        setBanners(next);
                      }}
                      className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-1">Discount Label</label>
                    <input
                      type="text"
                      value={b.discount}
                      onChange={(e) => {
                        const next = [...banners];
                        next[idx] = { ...b, discount: e.target.value };
                        setBanners(next);
                      }}
                      placeholder="65% OFF"
                      className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-1">Parameters & Tag</label>
                    <div className="flex gap-2">
                      <input
                        type="number"
                        value={b.params}
                        onChange={(e) => {
                          const next = [...banners];
                          next[idx] = { ...b, params: e.target.value };
                          setBanners(next);
                        }}
                        className="w-20 px-2 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
                      />
                      <input
                        type="text"
                        value={b.tag}
                        onChange={(e) => {
                          const next = [...banners];
                          next[idx] = { ...b, tag: e.target.value };
                          setBanners(next);
                        }}
                        placeholder="BEST VALUE"
                        className="flex-1 px-2 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
                      />
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? 'Saving...' : 'Save Package Banners'}</span>
            </button>
          </div>
        </form>
      )}

      {/* SECTION 3: CONTACT & SUPPORT */}
      {activeSection === 'contact' && (
        <form onSubmit={handleSaveContact} className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-slate-400 mb-1 font-semibold">Support Phone</label>
              <input
                type="text"
                value={contactForm.phone || ''}
                onChange={(e) => setContactForm({ ...contactForm, phone: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
              />
            </div>
            <div>
              <label className="block text-slate-400 mb-1 font-semibold">WhatsApp Number (with country code)</label>
              <input
                type="text"
                value={contactForm.whatsapp || ''}
                onChange={(e) => setContactForm({ ...contactForm, whatsapp: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
              />
            </div>
            <div>
              <label className="block text-slate-400 mb-1 font-semibold">Support Email</label>
              <input
                type="email"
                value={contactForm.email || ''}
                onChange={(e) => setContactForm({ ...contactForm, email: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
              />
            </div>
            <div>
              <label className="block text-slate-400 mb-1 font-semibold">Operating Hours</label>
              <input
                type="text"
                value={contactForm.hours || ''}
                onChange={(e) => setContactForm({ ...contactForm, hours: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-slate-400 mb-1 font-semibold">Registered Office Address</label>
            <textarea
              rows={2}
              value={contactForm.address || ''}
              onChange={(e) => setContactForm({ ...contactForm, address: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? 'Saving...' : 'Save Contact Details'}</span>
            </button>
          </div>
        </form>
      )}

      {/* SECTION 4: LEGAL POLICIES */}
      {activeSection === 'legal' && (
        <form onSubmit={handleSaveLegal} className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4 text-xs">
          <div className="flex flex-wrap gap-2">
            {POLICY_KEYS.map((p) => (
              <button
                key={p.key}
                type="button"
                onClick={() => setSelectedPolicyKey(p.key)}
                className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer ${
                  selectedPolicyKey === p.key
                    ? 'bg-sky-600 text-white'
                    : 'bg-slate-950 border border-slate-800 text-slate-300'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-slate-400 mb-1 font-semibold">Policy Title</label>
              <input
                type="text"
                value={activePolicy.title || ''}
                onChange={(e) => updatePolicyField('title', e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
              />
            </div>
            <div>
              <label className="block text-slate-400 mb-1 font-semibold">Effective Date</label>
              <input
                type="text"
                value={activePolicy.effectiveDate || ''}
                onChange={(e) => updatePolicyField('effectiveDate', e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
              />
            </div>
          </div>

          <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
            {(activePolicy.sections || []).map((sec, sIdx) => (
              <div key={sIdx} className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                <input
                  type="text"
                  value={sec.heading || ''}
                  onChange={(e) => updatePolicySection(sIdx, 'heading', e.target.value)}
                  placeholder="Section heading"
                  className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white font-bold"
                />
                <textarea
                  rows={3}
                  value={(sec.content || []).join('\n\n')}
                  onChange={(e) => updatePolicySection(sIdx, 'content', e.target.value)}
                  placeholder="Separate paragraphs with a blank line..."
                  className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-slate-200"
                />
              </div>
            ))}
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? 'Saving...' : 'Save Legal Policies'}</span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

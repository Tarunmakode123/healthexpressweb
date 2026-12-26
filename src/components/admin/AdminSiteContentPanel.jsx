import React, { useState, useEffect, useCallback } from 'react';
import {
  Globe, Save, RefreshCw, AlertTriangle, Plus, Trash2,
  Sparkles, Phone, Scale, Layout, HelpCircle, Star, Tag
} from 'lucide-react';
import {
  DEFAULT_HERO_CONFIG,
  DEFAULT_HERO_PACKAGE_BANNERS,
  DEFAULT_MARQUEE_ITEMS,
  DEFAULT_HOMEPAGE_FAQS,
  DEFAULT_HOMEPAGE_REVIEWS,
  DEFAULT_TRUST_STRIP,
  DEFAULT_HOME_SERVICES_INTRO,
  DEFAULT_JOURNEY_STEPS,
  DEFAULT_ADVANTAGES,
  DEFAULT_HEALTH_RECORDS_SECTION,
  DEFAULT_SUBPAGES_CONTENT,
  DEFAULT_HOMEPAGE_SERVICE_ROWS,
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
  const [marqueeText, setMarqueeText] = useState(DEFAULT_MARQUEE_ITEMS.join('\n'));
  const [reviews, setReviews] = useState(DEFAULT_HOMEPAGE_REVIEWS);
  const [faqs, setFaqs] = useState(DEFAULT_HOMEPAGE_FAQS);
  const [trustStrip, setTrustStrip] = useState(DEFAULT_TRUST_STRIP);
  const [servicesIntro, setServicesIntro] = useState(DEFAULT_HOME_SERVICES_INTRO);
  const [journeySteps, setJourneySteps] = useState(DEFAULT_JOURNEY_STEPS);
  const [advantagesSection, setAdvantagesSection] = useState(DEFAULT_ADVANTAGES);
  const [recordsSection, setRecordsSection] = useState(DEFAULT_HEALTH_RECORDS_SECTION);
  const [subpagesContent, setSubpagesContent] = useState(DEFAULT_SUBPAGES_CONTENT);
  const [serviceRows, setServiceRows] = useState(DEFAULT_HOMEPAGE_SERVICE_ROWS);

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
      if (Array.isArray(map.marquee_strip?.items) && map.marquee_strip.items.length > 0) {
        setMarqueeText(map.marquee_strip.items.join('\n'));
      }
      if (Array.isArray(map.homepage_reviews?.items) && map.homepage_reviews.items.length > 0) {
        setReviews(map.homepage_reviews.items);
      }
      if (Array.isArray(map.homepage_faqs?.items) && map.homepage_faqs.items.length > 0) {
        setFaqs(map.homepage_faqs.items);
      }
      if (map.trust_strip) setTrustStrip({ ...DEFAULT_TRUST_STRIP, ...map.trust_strip });
      if (map.home_services_intro) setServicesIntro({ ...DEFAULT_HOME_SERVICES_INTRO, ...map.home_services_intro });
      if (map.journey_steps) setJourneySteps({ ...DEFAULT_JOURNEY_STEPS, ...map.journey_steps });
      if (map.advantages_section) setAdvantagesSection({ ...DEFAULT_ADVANTAGES, ...map.advantages_section });
      if (map.health_records_section) setRecordsSection({ ...DEFAULT_HEALTH_RECORDS_SECTION, ...map.health_records_section });
      if (map.subpages_content) setSubpagesContent({ ...DEFAULT_SUBPAGES_CONTENT, ...map.subpages_content });
      if (Array.isArray(map.homepage_service_rows?.rows) && map.homepage_service_rows.rows.length > 0) {
        setServiceRows(map.homepage_service_rows.rows);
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

  const handleSaveMarquee = async (e) => {
    e.preventDefault();
    setSaving(true);
    const items = marqueeText.split('\n').map((s) => s.trim()).filter(Boolean);
    const res = await upsertAdminSiteContent({
      key: 'marquee_strip',
      label: 'Homepage Running Marquee Tags',
      category: 'homepage',
      content: { items }
    });
    setSaving(false);
    if (res.success) notify('success', 'Marquee strip updated live.');
    else notify('error', res.error || 'Failed to save marquee strip.');
  };

  const handleSaveReviews = async (e) => {
    e.preventDefault();
    setSaving(true);
    const cleanReviews = reviews
      .filter((r) => String(r.name || '').trim() && String(r.review || '').trim())
      .map((r) => ({ ...r, rating: Number(r.rating || 5) }));
    const res = await upsertAdminSiteContent({
      key: 'homepage_reviews',
      label: 'Homepage Customer Reviews',
      category: 'homepage',
      content: { items: cleanReviews }
    });
    setSaving(false);
    if (res.success) notify('success', 'Customer reviews updated live.');
    else notify('error', res.error || 'Failed to save reviews.');
  };

  const handleSaveFaqs = async (e) => {
    e.preventDefault();
    setSaving(true);
    const cleanFaqs = faqs.filter((f) => String(f.question || '').trim() && String(f.answer || '').trim());
    const res = await upsertAdminSiteContent({
      key: 'homepage_faqs',
      label: 'Homepage Frequently Asked Questions',
      category: 'homepage',
      content: { items: cleanFaqs }
    });
    setSaving(false);
    if (res.success) notify('success', 'Homepage FAQs updated live.');
    else notify('error', res.error || 'Failed to save FAQs.');
  };

  const handleSaveMarketingSections = async (e) => {
    e.preventDefault();
    setSaving(true);
    const results = await Promise.all([
      upsertAdminSiteContent({ key: 'trust_strip', label: 'Trust Strip', category: 'homepage', content: trustStrip }),
      upsertAdminSiteContent({ key: 'home_services_intro', label: 'Our Services Intro & Tiles', category: 'homepage', content: servicesIntro }),
      upsertAdminSiteContent({ key: 'journey_steps', label: '4-Step Checkup Journey', category: 'homepage', content: journeySteps }),
      upsertAdminSiteContent({ key: 'advantages_section', label: 'Health Express Advantage', category: 'homepage', content: advantagesSection }),
      upsertAdminSiteContent({ key: 'health_records_section', label: 'Digital Health Locker', category: 'homepage', content: recordsSection }),
      upsertAdminSiteContent({ key: 'homepage_service_rows', label: 'Homepage Service Showcase Rows', category: 'homepage', content: { rows: serviceRows } })
    ]);
    setSaving(false);
    const failed = results.find((r) => !r.success);
    if (!failed) notify('success', 'All Homepage marketing sections updated live.');
    else notify('error', failed.error || 'Failed to save marketing sections.');
  };

  const handleSaveSubpages = async (e) => {
    e.preventDefault();
    setSaving(true);
    const res = await upsertAdminSiteContent({
      key: 'subpages_content',
      label: 'Sub-Pages Copy (About, How It Works, Nursing, Providers)',
      category: 'pages',
      content: subpagesContent
    });
    setSaving(false);
    if (res.success) notify('success', 'Sub-pages content updated live.');
    else notify('error', res.error || 'Failed to save sub-pages content.');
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

  const [showNewPolicyBox, setShowNewPolicyBox] = useState(false);
  const [newPolicyName, setNewPolicyName] = useState('');

  const CORE_POLICY_KEY_SET = new Set(POLICY_KEYS.map((p) => p.key));
  const allPolicyTabs = [
    ...POLICY_KEYS,
    ...Object.keys(legalPoliciesMap || {})
      .filter((k) => !CORE_POLICY_KEY_SET.has(k))
      .map((k) => ({
        key: k,
        label: legalPoliciesMap[k]?.shortTitle || legalPoliciesMap[k]?.title || k
      }))
  ];

  const handleCreateCustomPolicy = () => {
    const cleanName = String(newPolicyName || '').trim();
    if (!cleanName) return;
    const slug = cleanName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    if (!slug) {
      notify('error', 'Enter a valid policy name.');
      return;
    }
    if (legalPoliciesMap[slug]) {
      setSelectedPolicyKey(slug);
      setShowNewPolicyBox(false);
      setNewPolicyName('');
      return;
    }
    const todayLabel = new Date().toLocaleDateString('en-US', {
      month: 'long',
      day: 'numeric',
      year: 'numeric'
    });
    setLegalPoliciesMap((prev) => ({
      ...prev,
      [slug]: {
        id: slug,
        title: cleanName.toUpperCase(),
        shortTitle: cleanName,
        effectiveDate: todayLabel,
        sections: [{ heading: '1. OVERVIEW', content: [''] }]
      }
    }));
    setSelectedPolicyKey(slug);
    setNewPolicyName('');
    setShowNewPolicyBox(false);
    notify('success', `Created "${cleanName}". Edit sections and click Save Legal Policies to publish.`);
  };

  const handleDeleteCustomPolicy = (key) => {
    if (CORE_POLICY_KEY_SET.has(key)) return;
    if (!window.confirm(`Delete custom policy "${legalPoliciesMap[key]?.shortTitle || key}"? Click Save Legal Policies afterwards to persist.`)) {
      return;
    }
    setLegalPoliciesMap((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
    setSelectedPolicyKey('cookies');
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

  const addPolicySection = () => {
    const nextSections = [...(activePolicy.sections || []), { heading: 'New Section', content: [''] }];
    updatePolicyField('sections', nextSections);
  };

  const removePolicySection = (idx) => {
    const nextSections = (activePolicy.sections || []).filter((_, i) => i !== idx);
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
          { id: 'sections', label: 'Homepage Sections', icon: Globe },
          { id: 'subpages', label: 'Sub-Pages', icon: Layout },
          { id: 'marquee', label: 'Marquee Strip', icon: Tag },
          { id: 'reviews', label: `Reviews (${reviews.length})`, icon: Star },
          { id: 'faqs', label: `FAQs (${faqs.length})`, icon: HelpCircle },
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
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-2">
              {allPolicyTabs.map((p) => (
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
            <button
              type="button"
              onClick={() => setShowNewPolicyBox((v) => !v)}
              className="px-3 py-1.5 rounded-lg bg-purple-600/20 hover:bg-purple-600/30 text-purple-300 border border-purple-500/40 font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Policy</span>
            </button>
          </div>

          {showNewPolicyBox && (
            <div className="p-3.5 rounded-xl bg-slate-950 border border-purple-500/40 flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={newPolicyName}
                onChange={(e) => setNewPolicyName(e.target.value)}
                placeholder="New policy name (e.g., Telemedicine Policy, Lab Partner SLA)"
                className="flex-1 min-w-[220px] px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-white"
              />
              <button
                type="button"
                onClick={handleCreateCustomPolicy}
                className="px-3.5 py-2 rounded-lg bg-purple-600 hover:bg-purple-500 text-white font-bold cursor-pointer"
              >
                Create Policy
              </button>
              <button
                type="button"
                onClick={() => { setShowNewPolicyBox(false); setNewPolicyName(''); }}
                className="px-3 py-2 rounded-lg bg-slate-800 text-slate-300 font-semibold cursor-pointer"
              >
                Cancel
              </button>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400 bg-slate-950/60 px-3 py-2 rounded-xl border border-slate-800">
            <span>
              Public Page URL: <code className="text-sky-300 font-mono">/legal/{selectedPolicyKey}</code>
            </span>
            {!CORE_POLICY_KEY_SET.has(selectedPolicyKey) && (
              <button
                type="button"
                onClick={() => handleDeleteCustomPolicy(selectedPolicyKey)}
                className="text-rose-400 hover:text-rose-300 font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
                <span>Delete Custom Policy</span>
              </button>
            )}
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
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={sec.heading || ''}
                    onChange={(e) => updatePolicySection(sIdx, 'heading', e.target.value)}
                    placeholder="Section heading"
                    className="flex-1 px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white font-bold"
                  />
                  <button
                    type="button"
                    onClick={() => removePolicySection(sIdx)}
                    title="Delete section"
                    className="p-1.5 rounded-lg bg-slate-900 hover:bg-rose-900/60 text-rose-400 border border-slate-700 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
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

          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={addPolicySection}
              className="px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Section</span>
            </button>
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

      {/* SECTION 5: MARQUEE STRIP */}
      {activeSection === 'marquee' && (
        <form onSubmit={handleSaveMarquee} className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4 text-xs">
          <div>
            <label className="block text-slate-400 mb-1 font-semibold">Running Marquee Focus Tags (one per line)</label>
            <textarea
              rows={10}
              value={marqueeText}
              onChange={(e) => setMarqueeText(e.target.value)}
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
              <span>{saving ? 'Saving...' : 'Save Marquee Strip'}</span>
            </button>
          </div>
        </form>
      )}

      {/* SECTION 6: CUSTOMER REVIEWS */}
      {activeSection === 'reviews' && (
        <form onSubmit={handleSaveReviews} className="space-y-4 text-xs">
          <div className="flex items-center justify-between">
            <p className="text-slate-400">Manage customer testimonials displayed on the Homepage.</p>
            <button
              type="button"
              onClick={() => setReviews((prev) => [...prev, { name: '', location: 'Bengaluru', rating: 5, date: 'Recently', review: '' }])}
              className="px-3.5 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Review</span>
            </button>
          </div>
          <div className="space-y-3">
            {reviews.map((r, idx) => (
              <div key={idx} className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-purple-300">Review #{idx + 1}</span>
                  <button
                    type="button"
                    onClick={() => setReviews((prev) => prev.filter((_, i) => i !== idx))}
                    className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-900/60 text-rose-400 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="text"
                    placeholder="Customer Name"
                    value={r.name}
                    onChange={(e) => { const next = [...reviews]; next[idx] = { ...r, name: e.target.value }; setReviews(next); }}
                    className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
                  />
                  <input
                    type="text"
                    placeholder="Area / City"
                    value={r.location}
                    onChange={(e) => { const next = [...reviews]; next[idx] = { ...r, location: e.target.value }; setReviews(next); }}
                    className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
                  />
                  <input
                    type="text"
                    placeholder="Date label (e.g. 2 days ago)"
                    value={r.date}
                    onChange={(e) => { const next = [...reviews]; next[idx] = { ...r, date: e.target.value }; setReviews(next); }}
                    className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
                  />
                </div>
                <textarea
                  rows={2}
                  placeholder="Review text..."
                  value={r.review}
                  onChange={(e) => { const next = [...reviews]; next[idx] = { ...r, review: e.target.value }; setReviews(next); }}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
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
              <span>{saving ? 'Saving...' : 'Save Reviews'}</span>
            </button>
          </div>
        </form>
      )}

      {/* SECTION 7: HOMEPAGE FAQS */}
      {activeSection === 'faqs' && (
        <form onSubmit={handleSaveFaqs} className="space-y-4 text-xs">
          <div className="flex items-center justify-between">
            <p className="text-slate-400">Add, edit, or reorder Frequently Asked Questions shown on the Homepage.</p>
            <button
              type="button"
              onClick={() => setFaqs((prev) => [...prev, { question: '', answer: '' }])}
              className="px-3.5 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add FAQ</span>
            </button>
          </div>
          <div className="space-y-3">
            {faqs.map((f, idx) => (
              <div key={idx} className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-purple-300">FAQ #{idx + 1}</span>
                  <button
                    type="button"
                    onClick={() => setFaqs((prev) => prev.filter((_, i) => i !== idx))}
                    className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-900/60 text-rose-400 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <input
                  type="text"
                  placeholder="Question"
                  value={f.question}
                  onChange={(e) => { const next = [...faqs]; next[idx] = { ...f, question: e.target.value }; setFaqs(next); }}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white font-semibold"
                />
                <textarea
                  rows={2}
                  placeholder="Answer"
                  value={f.answer}
                  onChange={(e) => { const next = [...faqs]; next[idx] = { ...f, answer: e.target.value }; setFaqs(next); }}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-slate-200"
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
              <span>{saving ? 'Saving...' : 'Save FAQs'}</span>
            </button>
          </div>
        </form>
      )}

      {/* SECTION 8: HOMEPAGE MARKETING SECTIONS */}
      {activeSection === 'sections' && (
        <form onSubmit={handleSaveMarketingSections} className="space-y-5 text-xs">
          {/* Trust Strip */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-white">1. Trust Strip (&ldquo;Why 10,000+ Patients Trust Health Express&rdquo;)</h3>
              <button
                type="button"
                onClick={() =>
                  setTrustStrip({
                    ...trustStrip,
                    features: [...(trustStrip.features || []), { title: 'New Feature', subtitle: 'Feature description' }]
                  })
                }
                className="px-2.5 py-1 rounded-lg bg-sky-600/20 hover:bg-sky-600/30 text-sky-300 border border-sky-500/30 font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>Add Feature</span>
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={trustStrip.heading_count || ''}
                onChange={(e) => setTrustStrip({ ...trustStrip, heading_count: e.target.value })}
                placeholder="10,000+"
                className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
              />
              <input
                type="text"
                value={trustStrip.heading_suffix || ''}
                onChange={(e) => setTrustStrip({ ...trustStrip, heading_suffix: e.target.value })}
                placeholder="Patients Trust Health Express"
                className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {(trustStrip.features || []).map((f, idx) => (
                <div key={idx} className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex gap-2">
                  <input
                    type="text"
                    value={f.title}
                    onChange={(e) => {
                      const next = [...trustStrip.features];
                      next[idx] = { ...f, title: e.target.value };
                      setTrustStrip({ ...trustStrip, features: next });
                    }}
                    className="w-28 px-2 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white font-bold"
                  />
                  <input
                    type="text"
                    value={f.subtitle}
                    onChange={(e) => {
                      const next = [...trustStrip.features];
                      next[idx] = { ...f, subtitle: e.target.value };
                      setTrustStrip({ ...trustStrip, features: next });
                    }}
                    className="flex-1 px-2 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-200"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setTrustStrip({
                        ...trustStrip,
                        features: (trustStrip.features || []).filter((_, i) => i !== idx)
                      })
                    }
                    title="Delete feature"
                    className="p-1.5 rounded-lg bg-slate-900 hover:bg-rose-900/60 text-rose-400 border border-slate-700 cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Our Services Intro & Problem We Solve */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-bold text-white">2. &ldquo;The Problem We Solve&rdquo; &amp; &ldquo;Our Services&rdquo; Section</h3>
            <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-2.5">
              <div className="text-[11px] font-bold text-purple-300 uppercase">Left Column (The Problem We Solve)</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  value={servicesIntro.left_eyebrow || ''}
                  onChange={(e) => setServicesIntro({ ...servicesIntro, left_eyebrow: e.target.value })}
                  placeholder="The Problem We Solve"
                  className="px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white"
                />
                <input
                  type="text"
                  value={servicesIntro.left_heading || ''}
                  onChange={(e) => setServicesIntro({ ...servicesIntro, left_heading: e.target.value })}
                  placeholder="Main heading"
                  className="px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white font-bold"
                />
              </div>
              <textarea
                rows={2}
                value={servicesIntro.left_intro || ''}
                onChange={(e) => setServicesIntro({ ...servicesIntro, left_intro: e.target.value })}
                className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-200"
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  value={servicesIntro.left_subhead || ''}
                  onChange={(e) => setServicesIntro({ ...servicesIntro, left_subhead: e.target.value })}
                  placeholder="That's where we come in."
                  className="px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white font-bold"
                />
                <input
                  type="text"
                  value={servicesIntro.left_cta || ''}
                  onChange={(e) => setServicesIntro({ ...servicesIntro, left_cta: e.target.value })}
                  placeholder="Button label"
                  className="px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white"
                />
              </div>
              <textarea
                rows={2}
                value={servicesIntro.left_subcopy || ''}
                onChange={(e) => setServicesIntro({ ...servicesIntro, left_subcopy: e.target.value })}
                className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-200"
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {(servicesIntro.left_points || []).map((pt, idx) => (
                  <div key={idx} className="flex gap-1.5">
                    <input
                      type="text"
                      value={pt.title}
                      onChange={(e) => {
                        const next = [...servicesIntro.left_points];
                        next[idx] = { ...pt, title: e.target.value };
                        setServicesIntro({ ...servicesIntro, left_points: next });
                      }}
                      className="w-1/2 px-2 py-1 rounded-lg bg-slate-900 border border-slate-700 text-white font-semibold"
                    />
                    <input
                      type="text"
                      value={pt.desc}
                      onChange={(e) => {
                        const next = [...servicesIntro.left_points];
                        next[idx] = { ...pt, desc: e.target.value };
                        setServicesIntro({ ...servicesIntro, left_points: next });
                      }}
                      className="w-1/2 px-2 py-1 rounded-lg bg-slate-900 border border-slate-700 text-slate-300"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setServicesIntro({
                          ...servicesIntro,
                          left_points: (servicesIntro.left_points || []).filter((_, i) => i !== idx)
                        })
                      }
                      title="Delete bullet"
                      className="p-1 rounded-lg bg-slate-900 hover:bg-rose-900/60 text-rose-400 border border-slate-700 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={() =>
                  setServicesIntro({
                    ...servicesIntro,
                    left_points: [...(servicesIntro.left_points || []), { title: 'New Benefit', desc: 'Short description' }]
                  })
                }
                className="px-2.5 py-1 rounded-lg bg-sky-600/20 hover:bg-sky-600/30 text-sky-300 border border-sky-500/30 font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>Add Bullet Point</span>
              </button>
            </div>

            <div className="text-[11px] font-bold text-purple-300 uppercase pt-1">Right Column (Our Services &amp; 6 Tiles)</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={servicesIntro.right_eyebrow || ''}
                onChange={(e) => setServicesIntro({ ...servicesIntro, right_eyebrow: e.target.value })}
                placeholder="Our Services"
                className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
              />
              <input
                type="text"
                value={servicesIntro.right_heading || ''}
                onChange={(e) => setServicesIntro({ ...servicesIntro, right_heading: e.target.value })}
                placeholder="Main heading"
                className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
              />
            </div>
            <input
              type="text"
              value={servicesIntro.right_subtitle || ''}
              onChange={(e) => setServicesIntro({ ...servicesIntro, right_subtitle: e.target.value })}
              placeholder="Subtitle"
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {(servicesIntro.tiles || []).map((t, idx) => (
                <div key={idx} className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-1.5">
                  <input
                    type="text"
                    value={t.title}
                    onChange={(e) => {
                      const next = [...servicesIntro.tiles];
                      next[idx] = { ...t, title: e.target.value };
                      setServicesIntro({ ...servicesIntro, tiles: next });
                    }}
                    className="w-full px-2 py-1 rounded-lg bg-slate-900 border border-slate-700 text-white font-bold"
                  />
                  <input
                    type="text"
                    value={t.subtitle}
                    onChange={(e) => {
                      const next = [...servicesIntro.tiles];
                      next[idx] = { ...t, subtitle: e.target.value };
                      setServicesIntro({ ...servicesIntro, tiles: next });
                    }}
                    className="w-full px-2 py-1 rounded-lg bg-slate-900 border border-slate-700 text-slate-300"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* 4-Step Journey */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-bold text-white">3. 4-Step Health Checkup Journey</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {(journeySteps.steps || []).map((st, idx) => (
                <div key={idx} className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-1.5">
                  <input
                    type="text"
                    value={st.title}
                    onChange={(e) => {
                      const next = [...journeySteps.steps];
                      next[idx] = { ...st, title: e.target.value };
                      setJourneySteps({ ...journeySteps, steps: next });
                    }}
                    className="w-full px-2 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white font-bold"
                  />
                  <textarea
                    rows={2}
                    value={st.description}
                    onChange={(e) => {
                      const next = [...journeySteps.steps];
                      next[idx] = { ...st, description: e.target.value };
                      setJourneySteps({ ...journeySteps, steps: next });
                    }}
                    className="w-full px-2 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-300"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Health Express Advantage */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-bold text-white">4. Why Choose Health Express (Advantage Cards)</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={advantagesSection.heading || ''}
                onChange={(e) => setAdvantagesSection({ ...advantagesSection, heading: e.target.value })}
                className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
              />
              <input
                type="text"
                value={advantagesSection.subtitle || ''}
                onChange={(e) => setAdvantagesSection({ ...advantagesSection, subtitle: e.target.value })}
                className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {(advantagesSection.items || []).map((item, idx) => (
                <div key={idx} className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-1.5">
                  <input
                    type="text"
                    value={item.title}
                    onChange={(e) => {
                      const next = [...advantagesSection.items];
                      next[idx] = { ...item, title: e.target.value };
                      setAdvantagesSection({ ...advantagesSection, items: next });
                    }}
                    className="w-full px-2 py-1 rounded-lg bg-slate-900 border border-slate-700 text-white font-bold"
                  />
                  <input
                    type="text"
                    value={item.desc}
                    onChange={(e) => {
                      const next = [...advantagesSection.items];
                      next[idx] = { ...item, desc: e.target.value };
                      setAdvantagesSection({ ...advantagesSection, items: next });
                    }}
                    className="w-full px-2 py-1 rounded-lg bg-slate-900 border border-slate-700 text-slate-300"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Health Records Vault */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-bold text-white">5. Smart Digital Vault (Health Records Section)</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={recordsSection.eyebrow || ''}
                onChange={(e) => setRecordsSection({ ...recordsSection, eyebrow: e.target.value })}
                className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
              />
              <input
                type="text"
                value={recordsSection.heading || ''}
                onChange={(e) => setRecordsSection({ ...recordsSection, heading: e.target.value })}
                className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
              />
            </div>
            <textarea
              rows={2}
              value={recordsSection.description || ''}
              onChange={(e) => setRecordsSection({ ...recordsSection, description: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-slate-200"
            />
          </div>

          {/* Service Showcase Rows */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-bold text-white">6. Service Showcase Rows (Lab Test, Home Care, Radiology, Surgery)</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {serviceRows.map((row, idx) => (
                <div key={idx} className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-1.5">
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={row.categoryName}
                      onChange={(e) => {
                        const next = [...serviceRows];
                        next[idx] = { ...row, categoryName: e.target.value };
                        setServiceRows(next);
                      }}
                      className="px-2 py-1 rounded-lg bg-slate-900 border border-slate-700 text-white font-bold"
                    />
                    <input
                      type="text"
                      value={row.badgeLabel}
                      onChange={(e) => {
                        const next = [...serviceRows];
                        next[idx] = { ...row, badgeLabel: e.target.value };
                        setServiceRows(next);
                      }}
                      className="px-2 py-1 rounded-lg bg-slate-900 border border-slate-700 text-purple-300"
                    />
                  </div>
                  <textarea
                    rows={2}
                    value={row.subtitle}
                    onChange={(e) => {
                      const next = [...serviceRows];
                      next[idx] = { ...row, subtitle: e.target.value };
                      setServiceRows(next);
                    }}
                    className="w-full px-2 py-1 rounded-lg bg-slate-900 border border-slate-700 text-slate-300"
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? 'Saving...' : 'Save All Homepage Sections'}</span>
            </button>
          </div>
        </form>
      )}

      {/* SECTION 9: SUB-PAGES COPY */}
      {activeSection === 'subpages' && (
        <form onSubmit={handleSaveSubpages} className="space-y-5 text-xs">
          {/* About Us */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-bold text-white">1. About Us Page (/about)</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={subpagesContent.about?.eyebrow || ''}
                onChange={(e) => setSubpagesContent({ ...subpagesContent, about: { ...subpagesContent.about, eyebrow: e.target.value } })}
                placeholder="OUR MISSION & STORY"
                className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
              />
              <input
                type="text"
                value={subpagesContent.about?.badge || ''}
                onChange={(e) => setSubpagesContent({ ...subpagesContent, about: { ...subpagesContent.about, badge: e.target.value } })}
                placeholder="Healthcare Made Personal"
                className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
              />
              <input
                type="text"
                value={subpagesContent.about?.headline || ''}
                onChange={(e) => setSubpagesContent({ ...subpagesContent, about: { ...subpagesContent.about, headline: e.target.value } })}
                placeholder="Healthcare is personal."
                className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
              />
              <input
                type="text"
                value={subpagesContent.about?.highlight || ''}
                onChange={(e) => setSubpagesContent({ ...subpagesContent, about: { ...subpagesContent.about, highlight: e.target.value } })}
                placeholder="So are we."
                className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
              />
            </div>
            <textarea
              rows={2}
              value={subpagesContent.about?.subtitle || ''}
              onChange={(e) => setSubpagesContent({ ...subpagesContent, about: { ...subpagesContent.about, subtitle: e.target.value } })}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-slate-200"
            />
          </div>

          {/* How It Works */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-bold text-white">2. How It Works Page (/how-it-works)</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={subpagesContent.how_it_works?.eyebrow || ''}
                onChange={(e) => setSubpagesContent({ ...subpagesContent, how_it_works: { ...subpagesContent.how_it_works, eyebrow: e.target.value } })}
                className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
              />
              <input
                type="text"
                value={subpagesContent.how_it_works?.headline || ''}
                onChange={(e) => setSubpagesContent({ ...subpagesContent, how_it_works: { ...subpagesContent.how_it_works, headline: e.target.value } })}
                className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
              />
            </div>
            <textarea
              rows={2}
              value={subpagesContent.how_it_works?.subtitle || ''}
              onChange={(e) => setSubpagesContent({ ...subpagesContent, how_it_works: { ...subpagesContent.how_it_works, subtitle: e.target.value } })}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-slate-200"
            />
          </div>

          {/* Home Nursing Care */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-bold text-white">3. Home Nursing Care Page (/home-nursing-care)</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={subpagesContent.home_nursing?.eyebrow || ''}
                onChange={(e) => setSubpagesContent({ ...subpagesContent, home_nursing: { ...subpagesContent.home_nursing, eyebrow: e.target.value } })}
                className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
              />
              <input
                type="text"
                value={subpagesContent.home_nursing?.headline || ''}
                onChange={(e) => setSubpagesContent({ ...subpagesContent, home_nursing: { ...subpagesContent.home_nursing, headline: e.target.value } })}
                className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
              />
            </div>
          </div>

          {/* For Providers */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-bold text-white">4. For Providers Page (/providers)</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={subpagesContent.providers?.eyebrow || ''}
                onChange={(e) => setSubpagesContent({ ...subpagesContent, providers: { ...subpagesContent.providers, eyebrow: e.target.value } })}
                className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
              />
              <input
                type="text"
                value={subpagesContent.providers?.badge || ''}
                onChange={(e) => setSubpagesContent({ ...subpagesContent, providers: { ...subpagesContent.providers, badge: e.target.value } })}
                className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
              />
              <input
                type="text"
                value={subpagesContent.providers?.headline || ''}
                onChange={(e) => setSubpagesContent({ ...subpagesContent, providers: { ...subpagesContent.providers, headline: e.target.value } })}
                className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
              />
              <input
                type="text"
                value={subpagesContent.providers?.highlight || ''}
                onChange={(e) => setSubpagesContent({ ...subpagesContent, providers: { ...subpagesContent.providers, highlight: e.target.value } })}
                className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
              />
            </div>
            <textarea
              rows={2}
              value={subpagesContent.providers?.subtitle || ''}
              onChange={(e) => setSubpagesContent({ ...subpagesContent, providers: { ...subpagesContent.providers, subtitle: e.target.value } })}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-slate-200"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? 'Saving...' : 'Save All Sub-Pages'}</span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

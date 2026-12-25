import { supabase, isSupabaseConfigured } from '../lib/supabase.js';
import { VERIFIED_CONTACT_INFO } from '../data/siteContent.js';

export const DEFAULT_HERO_CONFIG = {
  headline_prefix: 'Your Personal',
  headline_highlight: 'Health Manager,',
  headline_suffix: 'for You and Your Family',
  subtitle: 'Quality care at home. Trusted partners. Transparent pricing.',
  search_placeholder: 'Search tests, services or health packages'
};

export const DEFAULT_HERO_PACKAGE_BANNERS = [
  {
    name: 'Annual Preventive Health Assessment',
    slug: 'annual-preventive-health-assessment',
    params: 76,
    sellingPrice: 4500,
    mrp: 13000,
    discount: '65% OFF',
    tag: 'BEST VALUE',
    gradient: 'from-[#f5eeff] via-white to-[#e9d8ff]',
    accent: 'bg-purple-700'
  },
  {
    name: 'Comprehensive Preventive Assessment',
    slug: 'comprehensive-preventive-assessment',
    params: 87,
    sellingPrice: 12000,
    mrp: 24000,
    discount: '50% OFF',
    tag: 'MOST COMPREHENSIVE',
    gradient: 'from-[#eef8ff] via-white to-[#e0f2fe]',
    accent: 'bg-purple-700'
  },
  {
    name: 'Symptom-Led Fever Assessment',
    slug: 'symptom-led-fever-assessment',
    params: 37,
    sellingPrice: 1400,
    mrp: 2800,
    discount: '50% OFF',
    tag: 'FAST SCREENING',
    gradient: 'from-[#ecfdf5] via-white to-[#d1fae5]',
    accent: 'bg-emerald-700'
  },
  {
    name: 'Routine Diabetic Checkup',
    slug: 'routine-diabetic-checkup',
    params: 70,
    sellingPrice: 5000,
    mrp: 9000,
    discount: '44% OFF',
    tag: 'DIABETES CARE',
    gradient: 'from-[#fff7ed] via-white to-[#ffedd5]',
    accent: 'bg-purple-700'
  },
  {
    name: 'Weight Management & Metabolic Health',
    slug: 'weight-management-metabolic-health',
    params: 39,
    sellingPrice: 5000,
    mrp: 10500,
    discount: '52% OFF',
    tag: 'METABOLIC PANEL',
    gradient: 'from-[#fdf2f8] via-white to-[#fce7f3]',
    accent: 'bg-purple-700'
  }
];

export const DEFAULT_SITE_CONTENT_MAP = {
  hero_config: DEFAULT_HERO_CONFIG,
  hero_package_banners: { items: DEFAULT_HERO_PACKAGE_BANNERS },
  contact_info: { ...VERIFIED_CONTACT_INFO }
};

let cachedContentMap = null;
let cacheTimestamp = 0;
const CACHE_TTL_MS = 60 * 1000;

export function invalidateSiteContentCache() {
  cachedContentMap = null;
  cacheTimestamp = 0;
}

/**
 * Pure helper to merge DB rows with default site content blocks.
 */
export function mergeSiteContentRows(rows = [], defaults = DEFAULT_SITE_CONTENT_MAP) {
  const merged = { ...defaults };
  if (!Array.isArray(rows)) return merged;

  for (const row of rows) {
    if (!row?.key || typeof row.content !== 'object' || row.content === null) continue;
    const base = defaults[row.key];
    if (base && typeof base === 'object' && !Array.isArray(base)) {
      merged[row.key] = { ...base, ...row.content };
    } else {
      merged[row.key] = row.content;
    }
  }
  return merged;
}

/**
 * Normalize revolving hero package banners safely.
 */
export function normalizeHeroPackageBanners(content, fallback = DEFAULT_HERO_PACKAGE_BANNERS) {
  const rawItems = Array.isArray(content?.items) ? content.items : Array.isArray(content) ? content : null;
  if (!rawItems || rawItems.length === 0) return fallback;

  const valid = rawItems
    .filter((item) => item && String(item.name || '').trim() && String(item.slug || '').trim())
    .map((item, idx) => ({
      name: String(item.name).trim(),
      slug: String(item.slug).trim(),
      params: Number.isFinite(Number(item.params)) ? Number(item.params) : 0,
      sellingPrice: Number.isFinite(Number(item.sellingPrice)) ? Number(item.sellingPrice) : 0,
      mrp: Number.isFinite(Number(item.mrp)) ? Number(item.mrp) : 0,
      discount: String(item.discount || '').trim(),
      tag: String(item.tag || 'FEATURED').trim(),
      gradient: String(item.gradient || fallback[idx % fallback.length]?.gradient || 'from-[#f5eeff] via-white to-[#e9d8ff]'),
      accent: String(item.accent || fallback[idx % fallback.length]?.accent || 'bg-purple-700')
    }));

  return valid.length > 0 ? valid : fallback;
}

/**
 * Public read: fetch active site content from Supabase (with 60s cache + fallback).
 */
export async function fetchSiteContentMap(forceRefresh = false) {
  if (!forceRefresh && cachedContentMap && Date.now() - cacheTimestamp < CACHE_TTL_MS) {
    return cachedContentMap;
  }

  if (!isSupabaseConfigured || !supabase) {
    return DEFAULT_SITE_CONTENT_MAP;
  }

  try {
    const { data, error } = await supabase
      .from('site_content')
      .select('key, label, category, content, is_active, updated_at')
      .eq('is_active', true);

    if (error) {
      return DEFAULT_SITE_CONTENT_MAP;
    }

    const merged = mergeSiteContentRows(data || [], DEFAULT_SITE_CONTENT_MAP);
    cachedContentMap = merged;
    cacheTimestamp = Date.now();
    return merged;
  } catch {
    return DEFAULT_SITE_CONTENT_MAP;
  }
}

/**
 * Admin read: fetch all CMS blocks (including inactive).
 */
export async function fetchAdminSiteContent() {
  if (!isSupabaseConfigured || !supabase) {
    return {
      success: false,
      error: 'Supabase connection is not configured.',
      items: []
    };
  }

  try {
    const { data, error } = await supabase
      .from('site_content')
      .select('*')
      .order('category', { ascending: true })
      .order('key', { ascending: true });

    if (error) {
      const msg = error.message || '';
      const migrationPending = error.code === '42P01' || msg.includes('site_content');
      return {
        success: false,
        migrationPending,
        error: migrationPending
          ? 'Dynamic Site Content migration (20261226_dynamic_site_content.sql) has not been executed yet.'
          : msg,
        items: []
      };
    }

    return { success: true, items: data || [] };
  } catch (err) {
    return { success: false, error: err.message, items: [] };
  }
}

/**
 * Admin write: upsert a site_content block.
 */
export async function upsertAdminSiteContent({ key, label, category = 'general', content, is_active = true }) {
  if (!isSupabaseConfigured || !supabase) {
    return { success: false, error: 'Supabase connection is not configured.' };
  }
  const cleanKey = String(key || '').trim();
  if (!cleanKey) return { success: false, error: 'Content key is required.' };
  if (!content || typeof content !== 'object') {
    return { success: false, error: 'Content payload must be a valid object.' };
  }

  try {
    const { data, error } = await supabase
      .from('site_content')
      .upsert(
        {
          key: cleanKey,
          label: String(label || cleanKey).trim(),
          category: String(category || 'general').trim(),
          content,
          is_active: Boolean(is_active),
          updated_at: new Date().toISOString()
        },
        { onConflict: 'key' }
      )
      .select()
      .single();

    if (error) return { success: false, error: error.message };
    invalidateSiteContentCache();
    return { success: true, item: data };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

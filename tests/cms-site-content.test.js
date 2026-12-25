import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SITE_CONTENT_MAP,
  DEFAULT_HERO_PACKAGE_BANNERS,
  mergeSiteContentRows,
  normalizeHeroPackageBanners,
  fetchSiteContentMap,
  normalizeDoctorRecord,
  fetchDoctorsList,
  fetchDoctorBySlug,
  normalizeSurgeryRecord,
  fetchSurgeriesList,
  fetchSurgeryBySlug,
  mergeArticlesWithOverrides
} from '../src/services/cmsService.js';

test('mergeSiteContentRows overrides defaults with DB rows and preserves missing keys', () => {
  const merged = mergeSiteContentRows([
    {
      key: 'hero_config',
      content: { subtitle: 'Updated dynamic subtitle from Admin' }
    },
    {
      key: 'contact_info',
      content: { phone: '+91 99999 00000' }
    }
  ]);

  assert.equal(merged.hero_config.subtitle, 'Updated dynamic subtitle from Admin');
  assert.equal(merged.hero_config.headline_prefix, DEFAULT_SITE_CONTENT_MAP.hero_config.headline_prefix);
  assert.equal(merged.contact_info.phone, '+91 99999 00000');
  assert.equal(merged.contact_info.email, DEFAULT_SITE_CONTENT_MAP.contact_info.email);
  assert.ok(Array.isArray(merged.hero_package_banners.items));
});

test('normalizeHeroPackageBanners filters invalid items and falls back when empty', () => {
  const fallback = normalizeHeroPackageBanners({ items: [] });
  assert.equal(fallback.length, DEFAULT_HERO_PACKAGE_BANNERS.length);

  const custom = normalizeHeroPackageBanners({
    items: [
      { name: 'Full Body Checkup', slug: 'full-body', params: '60', sellingPrice: '1999', mrp: '4000', discount: '50% OFF', tag: 'POPULAR' },
      { name: '', slug: 'invalid-no-name' }
    ]
  });

  assert.equal(custom.length, 1);
  assert.equal(custom[0].name, 'Full Body Checkup');
  assert.equal(custom[0].params, 60);
  assert.equal(custom[0].sellingPrice, 1999);
});

test('fetchSiteContentMap returns defaults cleanly when Supabase is not configured', async () => {
  const map = await fetchSiteContentMap(true);
  assert.equal(map.hero_config.headline_highlight, 'Health Manager,');
  assert.equal(map.hero_package_banners.items.length, 5);
});

test('normalizeDoctorRecord maps DB snake_case fields to UI shape cleanly', () => {
  const doc = normalizeDoctorRecord({
    id: 'doc-1',
    slug: 'dr-test',
    name: 'Dr. Test Kumar',
    designation: 'Cardiologist',
    degree: 'MBBS, DM',
    starting_price: 799,
    avatar_bg: 'bg-rose-600',
    conditions_treated: ['Hypertension', 'Arrhythmia'],
    consultation_includes: ['Video consult'],
    is_active: true
  });

  assert.equal(doc.startingPrice, 799);
  assert.equal(doc.avatarBg, 'bg-rose-600');
  assert.deepEqual(doc.conditionsTreated, ['Hypertension', 'Arrhythmia']);
  assert.deepEqual(doc.consultationIncludes, ['Video consult']);
  assert.equal(doc.isActive, true);
});

test('fetchDoctorsList and fetchDoctorBySlug fall back to static doctors when offline', async () => {
  const list = await fetchDoctorsList(true);
  assert.ok(list.length >= 8);
  const doc = await fetchDoctorBySlug('dr-ananya-sharma');
  assert.equal(doc.name, 'Dr. Ananya Sharma');
});

test('normalizeSurgeryRecord and fetchSurgeriesList fall back cleanly when offline', async () => {
  const s = normalizeSurgeryRecord({
    id: 'surg-1',
    slug: 'knee-replacement',
    name: 'Knee Replacement',
    category: 'Orthopaedics',
    price_notice: 'Custom estimate',
    why_done: 'Pain relief'
  });
  assert.equal(s.priceNotice, 'Custom estimate');
  assert.equal(s.whyDone, 'Pain relief');

  const list = await fetchSurgeriesList(true);
  assert.ok(list.length >= 40);
  const item = await fetchSurgeryBySlug('knee-replacement');
  assert.equal(item.name, 'Knee Replacement');
});

test('mergeArticlesWithOverrides adds new articles, overrides edited ones, and hides inactive ones', () => {
  const base = [
    { slug: 'a1', title: 'Old Title 1', category: 'Diagnostics' },
    { slug: 'a2', title: 'Hidden Article', category: 'Diagnostics' }
  ];
  const dbRows = [
    { id: 'uuid-1', slug: 'a1', title: 'Updated Title 1', is_active: true },
    { id: 'uuid-2', slug: 'a2', title: 'Hidden Article', is_active: false },
    { id: 'uuid-3', slug: 'brand-new', title: 'Brand New Blog', is_active: true }
  ];

  const merged = mergeArticlesWithOverrides(dbRows, base);
  assert.equal(merged.length, 2);
  assert.equal(merged[0].slug, 'brand-new');
  assert.equal(merged[1].title, 'Updated Title 1');
});

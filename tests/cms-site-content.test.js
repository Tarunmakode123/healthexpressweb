import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SITE_CONTENT_MAP,
  DEFAULT_HERO_PACKAGE_BANNERS,
  mergeSiteContentRows,
  normalizeHeroPackageBanners,
  fetchSiteContentMap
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

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  getSeoMetadata,
  INDEXABLE_SEO_ROUTES,
  PRERENDERED_SEO_ROUTES,
  SITE_ORIGIN
} from '../src/seo/metadata.js';

const outputDirectory = fileURLToPath(new URL('../dist/', import.meta.url));
const templatePath = resolve(outputDirectory, 'index.html');
const template = await readFile(templatePath, 'utf8');
const SITEMAP_HINTS = {
  '/': { lastmod: '2025-09-17', changefreq: 'weekly', priority: '1.0' },
  '/services': { lastmod: '2025-09-17', changefreq: 'weekly', priority: '0.8' },
  '/health-library': { lastmod: '2025-09-17', changefreq: 'weekly', priority: '0.8' },
  '/about': { lastmod: '2025-09-17', changefreq: 'monthly', priority: '0.7' },
  '/providers': { lastmod: '2025-09-17', changefreq: 'monthly', priority: '0.7' },
  '/contact': { lastmod: '2025-09-17', changefreq: 'monthly', priority: '0.7' }
};

function validateIndexableRoutes() {
  const seenCanonicalUrls = new Set();
  const seenTitles = new Set();
  const seenDescriptions = new Set();

  for (const routePath of INDEXABLE_SEO_ROUTES) {
    const metadata = getSeoMetadata(routePath);
    const expectedCanonicalUrl = `${SITE_ORIGIN}${routePath === '/' ? '/' : `${routePath}/`}`;
    if (!metadata.indexable) {
      throw new Error(`Non-indexable route was included in the sitemap: ${routePath}`);
    }
    if (metadata.canonicalUrl !== expectedCanonicalUrl) {
      throw new Error(`Canonical URL does not match its sitemap route: ${routePath}`);
    }
    if (seenCanonicalUrls.has(metadata.canonicalUrl)) {
      throw new Error(`Duplicate canonical URL: ${metadata.canonicalUrl}`);
    }
    if (seenTitles.has(metadata.title)) {
      throw new Error(`Duplicate SEO title: ${metadata.title}`);
    }
    if (seenDescriptions.has(metadata.description)) {
      throw new Error(`Duplicate SEO description: ${metadata.description}`);
    }

    seenCanonicalUrls.add(metadata.canonicalUrl);
    seenTitles.add(metadata.title);
    seenDescriptions.add(metadata.description);
  }
}

function escapeAttribute(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

function replaceExactlyOne(html, pattern, replacement, description) {
  const matches = html.match(pattern) || [];
  if (matches.length !== 1) {
    throw new Error(`Expected one ${description} in the built HTML, found ${matches.length}.`);
  }
  return html.replace(pattern, replacement);
}

function renderRouteHtml(routePath) {
  const metadata = getSeoMetadata(routePath);
  let html = template;
  html = replaceExactlyOne(html, /<title>[^<]*<\/title>/gi, `<title>${escapeAttribute(metadata.title)}</title>`, 'title');
  html = replaceExactlyOne(
    html,
    /<meta name="description" content="[^"]*"\s*\/>/gi,
    `<meta name="description" content="${escapeAttribute(metadata.description)}" />`,
    'description'
  );
  html = replaceExactlyOne(
    html,
    /<meta name="robots" content="[^"]*"\s*\/>/gi,
    `<meta name="robots" content="${escapeAttribute(metadata.robots)}" />`,
    'robots directive'
  );
  html = replaceExactlyOne(
    html,
    /<link rel="canonical" href="[^"]*"\s*\/>/gi,
    `<link rel="canonical" href="${escapeAttribute(metadata.canonicalUrl)}" />`,
    'canonical link'
  );
  html = replaceExactlyOne(
    html,
    /<meta property="og:title" content="[^"]*"\s*\/>/gi,
    `<meta property="og:title" content="${escapeAttribute(metadata.title)}" />`,
    'Open Graph title'
  );
  html = replaceExactlyOne(
    html,
    /<meta property="og:description" content="[^"]*"\s*\/>/gi,
    `<meta property="og:description" content="${escapeAttribute(metadata.description)}" />`,
    'Open Graph description'
  );
  html = replaceExactlyOne(
    html,
    /<meta property="og:url" content="[^"]*"\s*\/>/gi,
    `<meta property="og:url" content="${escapeAttribute(metadata.canonicalUrl)}" />`,
    'Open Graph URL'
  );
  html = replaceExactlyOne(
    html,
    /<meta property="og:image" content="[^"]*"\s*\/>/gi,
    `<meta property="og:image" content="${escapeAttribute(metadata.ogImage)}" />`,
    'Open Graph image'
  );

  return html;
}

validateIndexableRoutes();

for (const routePath of PRERENDERED_SEO_ROUTES) {
  const routeSegments = routePath.split('/').filter(Boolean);
  const outputPath = resolve(outputDirectory, ...routeSegments, 'index.html');
  const outputRelativePath = relative(outputDirectory, outputPath);
  if (outputRelativePath.startsWith(`..${sep}`) || outputRelativePath === '..') {
    throw new Error(`SEO route resolves outside the build output directory: ${routePath}`);
  }

  await mkdir(dirname(outputPath), { recursive: true });
  await writeFile(outputPath, renderRouteHtml(routePath));
}

const sitemapEntries = [...INDEXABLE_SEO_ROUTES]
  .sort((left, right) => left.localeCompare(right))
  .map((routePath) => {
    const hint = SITEMAP_HINTS[routePath];
    const optionalTags = hint
      ? `\n    <lastmod>${hint.lastmod}</lastmod>\n    <changefreq>${hint.changefreq}</changefreq>\n    <priority>${hint.priority}</priority>`
      : '';
    return `  <url>\n    <loc>${escapeAttribute(getSeoMetadata(routePath).canonicalUrl)}</loc>${optionalTags}\n  </url>`;
  });
const sitemap = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ...sitemapEntries,
  '</urlset>',
  ''
].join('\n');
await writeFile(resolve(outputDirectory, 'sitemap.xml'), sitemap);

console.log(`Generated route-specific SEO HTML for ${PRERENDERED_SEO_ROUTES.length} routes.`);
console.log(`Generated sitemap.xml with ${INDEXABLE_SEO_ROUTES.length} indexable routes.`);

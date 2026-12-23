import { ALL_SERVICES } from '../data/services';

/**
 * Utilities for Health Library article rendering, "On this page" TOC anchors,
 * and catalog-verified internal backlinking to Health Express services & guides.
 */

const STATIC_BACKLINK_RULES = [
  // Diagnostics & Blood Tests (queries verified against ALL_SERVICES)
  { pattern: /\b(Complete Blood Count|CBC test|CBC)\b/i, href: '/services?search=CBC', label: 'CBC Test' },
  { pattern: /\b(HbA1c test|HbA1c|glycated haemoglobin)\b/i, href: '/services?search=HbA1c', label: 'HbA1c Test' },
  { pattern: /\b(Fasting Blood Glucose|Fasting Blood Sugar|FBS)\b/i, href: '/services?search=Blood%20Glucose%20Fasting', label: 'Blood Glucose Fasting' },
  { pattern: /\b(Lipid Profile|cholesterol test)\b/i, href: '/services?search=Lipid%20Profile', label: 'Lipid Profile' },
  { pattern: /\b(Liver Function Test|LFT)\b/i, href: '/services?search=Liver%20Function', label: 'Liver Function Test' },
  { pattern: /\b(Kidney Function Test|KFT|RFT|Renal Function Test)\b/i, href: '/services?search=Kidney%20Function', label: 'Kidney Function Test' },
  { pattern: /\b(Thyroid Profile|TSH test|thyroid function test)\b/i, href: '/services?search=Thyroid', label: 'Thyroid Tests' },
  { pattern: /\b(Vitamin D test|25-OH Vitamin D|Vitamin D)\b/i, href: '/services?search=Vitamin%20D', label: 'Vitamin D Test' },
  { pattern: /\b(Vitamin B12)\b/i, href: '/services?search=Vitamin%20B12', label: 'Vitamin B12 Test' },
  { pattern: /\b(Iron Studies|Serum Iron|Ferritin)\b/i, href: '/services?search=Iron', label: 'Iron & Ferritin Tests' },
  { pattern: /\b(Full Body Checkup|Preventive Health Checkup|Master Health Checkup)\b/i, href: '/services?category=health-packages', label: 'Health Packages' },
  { pattern: /\b(C-Reactive Protein|CRP test)\b/i, href: '/services?search=CRP', label: 'CRP Test' },
  { pattern: /\b(D-Dimer|D dimer)\b/i, href: '/services?search=D-Dimer', label: 'D-Dimer Test' },
  { pattern: /\b(Troponin)\b/i, href: '/services?search=Troponin', label: 'Troponin Test' },
  { pattern: /\b(PT INR|PT\/INR|Prothrombin Time)\b/i, href: '/services?search=Prothrombin%20Time', label: 'Prothrombin Time (PT) INR' },
  { pattern: /\b(Urine Routine|Urine Culture|Urinalysis)\b/i, href: '/services?search=Urine', label: 'Urine Tests' },
  { pattern: /\b(Dengue|Malaria|Typhoid|Widal)\b/i, href: '/services?search=Fever', label: 'Fever Panel Tests' },
  { pattern: /\b(AMH|Beta hCG|PCOS|fertility panel)\b/i, href: '/services?search=Fertility', label: 'Fertility & Hormone Tests' },
  { pattern: /\b(PSA test|prostate-specific antigen)\b/i, href: '/services?search=PSA', label: 'PSA Test' },
  { pattern: /\b(allergy test|IgE test|food allergy)\b/i, href: '/services?search=Allergy', label: 'Allergy Tests' },

  // Imaging & Radiology
  { pattern: /\b(Ultrasound|Sonography|USG)\b/i, href: '/services?search=Ultrasound', label: 'Ultrasound Scan' },
  { pattern: /\b(MRI scan|MRI)\b/i, href: '/services?search=MRI', label: 'MRI Scan' },
  { pattern: /\b(CT scan|Computed Tomography)\b/i, href: '/services?category=imaging&search=CT', label: 'CT Scan' },
  { pattern: /\b(X-Ray|Chest X-Ray)\b/i, href: '/services?search=X-Ray', label: 'X-Ray' },
  { pattern: /\b(ECG|Electrocardiogram)\b/i, href: '/services?search=ECG', label: 'ECG Test' },
  { pattern: /\b(Echocardiography|2D Echo)\b/i, href: '/services?search=Echo', label: '2D Echo' },
  { pattern: /\b(Mammography|Mammogram)\b/i, href: '/services?search=Mammogram', label: 'Breast / Sonomammogram Scan' },
  { pattern: /\b(DEXA scan|Bone Density)\b/i, href: '/services?search=DEXA', label: 'DEXA Scan' },

  // Care Pathways & Specialties
  { pattern: /\b(doctor consultation|telemedicine|online consultation)\b/i, href: '/telemedicine', label: 'Doctor Consultation' },
  { pattern: /\b(home nursing|home care)\b/i, href: '/home-nursing-care', label: 'Home Nursing Care' },
  { pattern: /\b(genetic testing|genomics|DNA test)\b/i, href: '/genomics', label: 'Genomics' },
  { pattern: /\b(surgical consultation|surgery)\b/i, href: '/surgeries', label: 'Surgeries' },
  { pattern: /\b(health calculator|BMI calculator)\b/i, href: '/health-calculators', label: 'Health Calculators' },
];

const catalogMatchCache = new Map();

function hasCatalogMatch(query) {
  const q = String(query || '').trim().toLowerCase();
  if (q.length < 2) return false;
  if (catalogMatchCache.has(q)) return catalogMatchCache.get(q);

  const matched = ALL_SERVICES.some(
    (s) =>
      (s.name && s.name.toLowerCase().includes(q)) ||
      (s.description && s.description.toLowerCase().includes(q)) ||
      (s.sub_category && s.sub_category.toLowerCase().includes(q))
  );
  catalogMatchCache.set(q, matched);
  return matched;
}

/**
 * Resolve any keyword, tag, or suggested internal link label to a live Health Express URL
 * that is guaranteed to have matching results or a dedicated page.
 */
export function resolveBacklinkUrl(label, allArticles = [], currentSlug = '') {
  const raw = String(label || '').trim();
  if (!raw) return '/services';

  // 1. Check static diagnostic/service rules
  for (const rule of STATIC_BACKLINK_RULES) {
    if (rule.pattern.test(raw)) {
      return rule.href;
    }
  }

  // 2. Check if the cleaned query actually matches >= 1 service in ALL_SERVICES
  const cleanedQuery = raw.replace(/[-_]+/g, ' ').replace(/\btest(s|ing)?\b/gi, '').trim() || raw;
  if (hasCatalogMatch(cleanedQuery)) {
    return `/services?search=${encodeURIComponent(cleanedQuery)}`;
  }

  // 3. Check if another Health Library article closely matches this keyword/topic
  const low = raw.toLowerCase();
  const sibling = allArticles.find(
    (a) =>
      a.slug !== currentSlug &&
      (a.primaryKeyword?.toLowerCase() === low ||
        a.title?.toLowerCase().includes(low))
  );
  if (sibling) {
    return `/health-library/${sibling.slug}`;
  }

  // 4. Safe fallback to All Services (never a 0-result search page)
  return '/services';
}

/**
 * Injects anchor IDs on <h2> tags and automatically turns first occurrences
 * of verified test names, scans, and specialties into clean internal backlinks.
 */
export function prepareArticleHtml(rawHtml, currentArticle, allArticles = []) {
  if (!rawHtml) return '';

  // 1. Inject sequential section IDs on <h2>
  let h2Idx = 0;
  const html = rawHtml.replace(/<h2([^>]*)>/gi, (_match, attrs) => {
    h2Idx += 1;
    if (/id\s*=/.test(attrs)) return `<h2${attrs}>`;
    return `<h2 id="section-${h2Idx}"${attrs}>`;
  });

  // 2. Build dynamic sibling article rules from suggestedLinks + static rules
  const dynamicRules = [];
  const usedHrefs = new Set();

  if (Array.isArray(currentArticle?.suggestedLinks)) {
    for (const linkText of currentArticle.suggestedLinks) {
      const clean = String(linkText || '').trim();
      if (clean.length < 4) continue;
      const href = resolveBacklinkUrl(clean, allArticles, currentArticle.slug);
      if (href === '/services') continue;
      if (!usedHrefs.has(href)) {
        usedHrefs.add(href);
        const escaped = clean.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        dynamicRules.push({
          pattern: new RegExp(`\\b(${escaped})\\b`, 'i'),
          href,
        });
      }
    }
  }

  const allRules = [...dynamicRules, ...STATIC_BACKLINK_RULES];

  // 3. Link only inside <p> and <li> text segments (never inside headings, tags, or existing <a>)
  const linkedHrefs = new Set();
  const maxLinksPerArticle = 8;

  const tokens = html.split(/(<[^>]+>)/g);
  let insideBlockedTag = 0;

  const processed = tokens.map((token) => {
    if (!token) return token;
    if (token.startsWith('<')) {
      const lower = token.toLowerCase();
      if (/^<(a|h1|h2|h3|h4|strong)\b/.test(lower) && !/\/>$/.test(lower)) {
        insideBlockedTag += 1;
      } else if (/^<\/(a|h1|h2|h3|h4|strong)>/.test(lower)) {
        insideBlockedTag = Math.max(0, insideBlockedTag - 1);
      }
      return token;
    }

    if (insideBlockedTag > 0 || linkedHrefs.size >= maxLinksPerArticle) {
      return token;
    }

    let text = token;
    for (const rule of allRules) {
      if (linkedHrefs.size >= maxLinksPerArticle) break;
      if (linkedHrefs.has(rule.href)) continue;

      const m = rule.pattern.exec(text);
      if (m) {
        linkedHrefs.add(rule.href);
        const matched = m[0];
        const before = text.slice(0, m.index);
        const after = text.slice(m.index + matched.length);
        text = `${before}<a href="${rule.href}" data-internal="true" class="text-purple-700 hover:text-purple-900 underline decoration-purple-300 underline-offset-2 font-semibold">${matched}</a>${after}`;
        break;
      }
    }
    return text;
  });

  return processed.join('');
}

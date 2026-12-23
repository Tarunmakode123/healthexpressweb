/**
 * Utilities for Health Library article rendering, "On this page" TOC anchors,
 * and automatic internal backlinking to Health Express services & guides.
 */

const STATIC_BACKLINK_RULES = [
  // Diagnostics & Blood Tests
  { pattern: /\b(Complete Blood Count|CBC test|CBC)\b/i, href: '/services?search=CBC', label: 'CBC Test' },
  { pattern: /\b(HbA1c test|HbA1c|glycated haemoglobin)\b/i, href: '/services?search=HbA1c', label: 'HbA1c Test' },
  { pattern: /\b(Fasting Blood Glucose|Fasting Blood Sugar|FBS)\b/i, href: '/services?search=Fasting%20Blood%20Sugar', label: 'Fasting Blood Sugar' },
  { pattern: /\b(Lipid Profile|cholesterol test)\b/i, href: '/services?search=Lipid%20Profile', label: 'Lipid Profile' },
  { pattern: /\b(Liver Function Test|LFT)\b/i, href: '/services?search=Liver%20Function', label: 'Liver Function Test' },
  { pattern: /\b(Kidney Function Test|KFT|RFT|Renal Function Test)\b/i, href: '/services?search=Kidney%20Function', label: 'Kidney Function Test' },
  { pattern: /\b(Thyroid Profile|TSH test|thyroid function test)\b/i, href: '/services?search=Thyroid', label: 'Thyroid Tests' },
  { pattern: /\b(Vitamin D test|25-OH Vitamin D|Vitamin D)\b/i, href: '/services?search=Vitamin%20D', label: 'Vitamin D Test' },
  { pattern: /\b(Vitamin B12)\b/i, href: '/services?search=Vitamin%20B12', label: 'Vitamin B12 Test' },
  { pattern: /\b(Iron Studies|Serum Iron|Ferritin)\b/i, href: '/services?search=Iron', label: 'Iron & Ferritin Tests' },
  { pattern: /\b(Full Body Checkup|Preventive Health Checkup|Master Health Checkup)\b/i, href: '/services?search=Full%20Body%20Checkup', label: 'Full Body Checkup' },
  { pattern: /\b(C-Reactive Protein|CRP test)\b/i, href: '/services?search=CRP', label: 'CRP Test' },
  { pattern: /\b(D-Dimer|D dimer)\b/i, href: '/services?search=D-Dimer', label: 'D-Dimer Test' },
  { pattern: /\b(Troponin)\b/i, href: '/services?search=Troponin', label: 'Troponin Test' },
  { pattern: /\b(PT INR|PT\/INR|Prothrombin Time)\b/i, href: '/services?search=PT%20INR', label: 'PT INR Test' },
  { pattern: /\b(Urine Routine|Urine Culture|Urinalysis)\b/i, href: '/services?search=Urine', label: 'Urine Tests' },
  { pattern: /\b(Dengue|Malaria|Typhoid|Widal)\b/i, href: '/services?search=Fever', label: 'Fever Panel Tests' },
  { pattern: /\b(AMH|Beta hCG|PCOS|fertility panel)\b/i, href: '/services?search=Fertility', label: 'Fertility & Hormone Tests' },
  { pattern: /\b(PSA test|prostate-specific antigen)\b/i, href: '/services?search=PSA', label: 'PSA Test' },
  { pattern: /\b(allergy test|IgE test|food allergy)\b/i, href: '/services?search=Allergy', label: 'Allergy Tests' },

  // Imaging & Radiology
  { pattern: /\b(Ultrasound|Sonography|USG)\b/i, href: '/services?search=Ultrasound', label: 'Ultrasound Scan' },
  { pattern: /\b(MRI scan|MRI)\b/i, href: '/services?search=MRI', label: 'MRI Scan' },
  { pattern: /\b(CT scan|Computed Tomography)\b/i, href: '/services?search=CT%20Scan', label: 'CT Scan' },
  { pattern: /\b(X-Ray|Chest X-Ray)\b/i, href: '/services?search=X-Ray', label: 'X-Ray' },
  { pattern: /\b(ECG|Electrocardiogram)\b/i, href: '/services?search=ECG', label: 'ECG Test' },
  { pattern: /\b(Echocardiography|2D Echo)\b/i, href: '/services?search=Echo', label: '2D Echo' },
  { pattern: /\b(Mammography|Mammogram)\b/i, href: '/services?search=Mammography', label: 'Mammography' },
  { pattern: /\b(DEXA scan|Bone Density)\b/i, href: '/services?search=DEXA', label: 'DEXA Scan' },

  // Care Pathways & Specialties
  { pattern: /\b(doctor consultation|telemedicine|online consultation)\b/i, href: '/telemedicine', label: 'Doctor Consultation' },
  { pattern: /\b(home nursing|home care)\b/i, href: '/home-nursing-care', label: 'Home Nursing Care' },
  { pattern: /\b(genetic testing|genomics|DNA test)\b/i, href: '/genomics', label: 'Genomics' },
  { pattern: /\b(surgical consultation|surgery)\b/i, href: '/surgeries', label: 'Surgeries' },
  { pattern: /\b(health calculator|BMI calculator)\b/i, href: '/health-calculators', label: 'Health Calculators' },
];

/**
 * Resolve any keyword, tag, or suggested internal link label to a live Health Express URL.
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

  // 2. Check if another Health Library article closely matches this keyword/topic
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

  // 3. Fallback to Health Express service search for the keyword/test name
  const cleanedQuery = raw.replace(/[-_]+/g, ' ').replace(/\btest(s|ing)?\b/gi, '').trim() || raw;
  return `/services?search=${encodeURIComponent(cleanedQuery)}`;
}

/**
 * Injects anchor IDs on <h2> tags and automatically turns first occurrences
 * of test names, scans, and specialties into clean internal backlinks.
 */
export function prepareArticleHtml(rawHtml, currentArticle, allArticles = []) {
  if (!rawHtml) return '';

  // 1. Inject sequential section IDs on <h2>
  let h2Idx = 0;
  let html = rawHtml.replace(/<h2([^>]*)>/gi, (_match, attrs) => {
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

  // Split HTML into tags vs text nodes, tracking depth inside <a>, <h2>, <h3>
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
        // Escape only once per rule; stop further rules on this same text chunk to avoid nested <a>
        text = `${before}<a href="${rule.href}" data-internal="true" class="text-purple-700 hover:text-purple-900 underline decoration-purple-300 underline-offset-2 font-semibold">${matched}</a>${after}`;
        break;
      }
    }
    return text;
  });

  return processed.join('');
}

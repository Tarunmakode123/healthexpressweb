const GENERIC_SEARCH_STOPWORDS = new Set([
  'test',
  'tests',
  'checkup',
  'checkups',
  'health',
  'profile',
  'panel',
  'panels',
  'screening',
  'routine',
  'studies',
  'study',
  'management',
  'and',
  'for',
  'the',
  'with',
  'care',
  'package',
  'packages',
  'full',
  'complete',
  'annual',
  'executive',
  'preventive',
]);

const SHORT_CLINICAL_TOKENS = new Set(['ct']);

const SEARCH_SYNONYM_GROUPS = [
  {
    triggers: ['usg', 'ultrasound', 'sonography'],
    terms: ['usg', 'ultrasound', 'sonography'],
  },
  {
    triggers: ['ct', 'ct scan', 'ct-scan', 'computed tomography'],
    terms: ['ct scan', 'ct ', 'computed tomography'],
  },
  {
    triggers: ['xray', 'x-ray', 'x ray'],
    terms: ['xray', 'x-ray', 'x ray'],
  },
  {
    triggers: ['full body', 'complete health', 'annual health', 'preventive health', 'executive health', 'whole body'],
    terms: ['full body', 'master health', 'comprehensive', 'preventive', 'executive', 'package'],
  },
  {
    triggers: ['senior citizen'],
    terms: ['senior', 'elderly', 'comprehensive', 'full body'],
  },
  {
    triggers: ["women's", 'womens', 'women'],
    terms: ['women', 'female', 'gynec', 'pcod', 'pcos', 'thyroid'],
  },
  {
    triggers: ["men's", 'mens', 'men'],
    terms: ['men', 'male', 'psa', 'testosterone'],
  },
  {
    triggers: ['child health', 'child'],
    terms: ['child', 'pediatric', 'vitamin', 'cbc'],
  },
  {
    triggers: ['diabetes', 'blood sugar', 'fasting blood sugar', 'post-meal blood sugar'],
    terms: ['diabetes', 'glucose', 'sugar', 'hba1c', 'fbs', 'ppbs', 'insulin'],
  },
  {
    triggers: ['heart health', 'heart'],
    terms: ['heart', 'cardiac', 'lipid', 'cholesterol', 'ecg', 'troponin'],
  },
  {
    triggers: ['cbc', 'complete blood count'],
    terms: ['cbc', 'complete blood count', 'hemogram'],
  },
  {
    triggers: ['hba1c'],
    terms: ['hba1c', 'glycosylated', 'diabetes'],
  },
  {
    triggers: ['lipid'],
    terms: ['lipid', 'cholesterol', 'triglyceride'],
  },
  {
    triggers: ['liver function', 'liver'],
    terms: ['lft', 'liver', 'bilirubin', 'sgot', 'sgpt'],
  },
  {
    triggers: ['kidney function', 'kidney'],
    terms: ['kft', 'rft', 'kidney', 'renal', 'creatinine', 'urea'],
  },
  {
    triggers: ['thyroid'],
    terms: ['thyroid', 'tsh', 't3', 't4'],
  },
  {
    triggers: ['vitamin d'],
    terms: ['vitamin d', '25-oh', 'calciferol'],
  },
  {
    triggers: ['vitamin b12'],
    terms: ['vitamin b12', 'b12', 'cobalamin'],
  },
  {
    triggers: ['iron studies', 'anaemia', 'anemia'],
    terms: ['iron', 'ferritin', 'tibc', 'anemia', 'anaemia', 'hemoglobin', 'cbc'],
  },
  {
    triggers: ['urine routine', 'urine'],
    terms: ['urine', 'urinalysis'],
  },
  {
    triggers: ['stool routine', 'stool'],
    terms: ['stool', 'occult blood'],
  },
  {
    triggers: ['electrolytes'],
    terms: ['electrolyte', 'sodium', 'potassium', 'chloride'],
  },
  {
    triggers: ['pregnancy'],
    terms: ['pregnancy', 'beta hcg', 'hcg', 'torch'],
  },
  {
    triggers: ['pcos'],
    terms: ['pcos', 'pcod', 'lh', 'fsh', 'prolactin', 'testosterone'],
  },
  {
    triggers: ['hormone'],
    terms: ['hormone', 'tsh', 'fsh', 'lh', 'prolactin', 'cortisol', 'estradiol'],
  },
  {
    triggers: ['fertility'],
    terms: ['fertility', 'amh', 'fsh', 'lh', 'prolactin', 'semen'],
  },
  {
    triggers: ['allergy'],
    terms: ['allergy', 'ige', 'allergen'],
  },
  {
    triggers: ['fever'],
    terms: ['fever', 'dengue', 'malaria', 'typhoid', 'widal', 'cbc'],
  },
  {
    triggers: ['dengue'],
    terms: ['dengue', 'ns1'],
  },
  {
    triggers: ['typhoid'],
    terms: ['typhoid', 'widal'],
  },
  {
    triggers: ['covid-19', 'covid'],
    terms: ['covid', 'rt-pcr', 'sars'],
  },
  {
    triggers: ['hepatitis b'],
    terms: ['hepatitis b', 'hbsag'],
  },
  {
    triggers: ['hepatitis c'],
    terms: ['hepatitis c', 'hcv', 'anti-hcv'],
  },
  {
    triggers: ['std', 'sexual health'],
    terms: ['std', 'sti', 'hiv', 'vdrl', 'syphilis', 'herpes', 'chlamydia'],
  },
  {
    triggers: ['viral marker'],
    terms: ['viral marker', 'hiv', 'hbsag', 'hcv', 'hepatitis'],
  },
  {
    triggers: ['immunity'],
    terms: ['immunity', 'vitamin', 'zinc', 'cbc', 'immunoglobulin'],
  },
  {
    triggers: ['bone health', 'bone'],
    terms: ['bone', 'calcium', 'vitamin d', 'phosphorus', 'dexa'],
  },
  {
    triggers: ['joint health', 'joint'],
    terms: ['joint', 'arthritis', 'ra factor', 'rheumatoid', 'uric acid', 'esr', 'crp'],
  },
  {
    triggers: ['digestive health', 'digestive'],
    terms: ['digestive', 'liver', 'lft', 'amylase', 'lipase', 'stool', 'h. pylori'],
  },
  {
    triggers: ['infection'],
    terms: ['infection', 'cbc', 'crp', 'esr', 'culture', 'urine'],
  },
  {
    triggers: ['cancer screening', 'cancer'],
    terms: ['cancer', 'psa', 'ca-125', 'ca 125', 'cea', 'afp', 'pap'],
  },
  {
    triggers: ['weight management', 'weight'],
    terms: ['weight', 'thyroid', 'lipid', 'insulin', 'hba1c', 'metabolic'],
  },
];

function sanitizeForPostgrestOr(term) {
  return term
    .replace(/[%_,()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Expands a user search query or footer keyword into related clinical/catalog terms
 * so multi-word or plural phrases (e.g. "Dengue Tests", "Women's Health Checkup")
 * still match relevant services when an exact phrase isn't present.
 */
export function buildExpandedSearchTerms(rawQuery = '', maxTerms = 6) {
  const normalized = String(rawQuery || '')
    .replace(/[\u2018\u2019]/g, "'")
    .trim()
    .toLowerCase();

  if (!normalized) return [];

  const terms = [];
  const seen = new Set();

  const addTerm = (value) => {
    const clean = sanitizeForPostgrestOr(value);
    if (!clean || clean.length < 2 || seen.has(clean)) return;
    seen.add(clean);
    terms.push(clean);
  };

  // Always include the exact normalized query first
  addTerm(normalized);

  // Add curated medical/catalog synonyms for common phrases
  for (const group of SEARCH_SYNONYM_GROUPS) {
    if (group.triggers.some((t) => normalized.includes(t))) {
      for (const synonym of group.terms) {
        addTerm(synonym);
        if (terms.length >= maxTerms) return terms;
      }
    }
  }

  // Extract meaningful individual tokens (ignoring generic words like "test", "checkup")
  const tokens = normalized
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((tok) => (tok.length >= 3 || SHORT_CLINICAL_TOKENS.has(tok)) && !GENERIC_SEARCH_STOPWORDS.has(tok));

  for (const tok of tokens) {
    addTerm(tok);
    if (terms.length >= maxTerms) break;
  }

  return terms.slice(0, maxTerms);
}

/**
 * Formats a service/test name for UI display:
 * - Removes hyphen from X-ray ("X-Ray" -> "Xray")
 * - Adds "USG " prefix to Ultrasound tests that don't already include it
 */
export function formatServiceDisplayName(rawName = '') {
  const name = String(rawName || '').trim();
  if (!name) return '';

  let formatted = name.replace(/\bx-ray\b/gi, 'Xray');
  if (/^ultrasound\b/i.test(formatted) && !/^usg\b/i.test(formatted)) {
    formatted = `USG ${formatted}`;
  }
  return formatted;
}

/**
 * Scores how well a service matches a search query, prioritizing exact/prefix
 * and word-boundary matches over accidental substring matches (e.g. "ct" in "prolactin").
 */
export function scoreServiceSearchRelevance(service, rawQuery = '') {
  const q = String(rawQuery || '').trim().toLowerCase();
  if (!q) return 0;

  const rawName = String(service?.service_name || service?.name || '').toLowerCase();
  const displayName = formatServiceDisplayName(rawName).toLowerCase();
  const sub = String(service?.subcategory || '').toLowerCase();
  const desc = String(service?.description || service?.shortDesc || '').toLowerCase();
  const escapedQ = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const wordRx = new RegExp(`\\b${escapedQ}\\b`, 'i');

  let score = 0;
  if (rawName === q || displayName === q) score += 200;
  if (rawName.startsWith(`${q} `) || displayName.startsWith(`${q} `)) score += 120;
  if (wordRx.test(rawName) || wordRx.test(displayName)) score += 80;

  const expanded = buildExpandedSearchTerms(q, 6);
  for (const term of expanded) {
    const t = term.trim().toLowerCase();
    if (!t) continue;
    const escT = t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const tWordRx = new RegExp(`\\b${escT}\\b`, 'i');
    if (rawName.startsWith(t) || displayName.startsWith(t)) score += 50;
    else if (tWordRx.test(rawName) || tWordRx.test(displayName)) score += 35;
    else if (t.length >= 3 && (rawName.includes(t) || displayName.includes(t))) score += 10;
    else if (tWordRx.test(sub)) score += 8;
    else if (t.length >= 3 && tWordRx.test(desc)) score += 2;
  }

  return score;
}

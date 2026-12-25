/**
 * Pure utilities for CSV parsing, schema matching, unknown column auto-detection,
 * and row normalization for Health Express Admin Bulk Import.
 */

export const ENTITY_IMPORT_SCHEMAS = {
  services: {
    label: 'Service Catalog (Tests & Packages)',
    conflictKey: 'slug',
    required: ['service_name', 'selling_price'],
    knownColumns: [
      'service_name', 'slug', 'service_code', 'category_name', 'subcategory',
      'mrp', 'selling_price', 'b2b_price', 'provider_name', 'turnaround_time',
      'description', 'sample_type', 'fasting_required', 'home_collection_available',
      'centre_visit_required', 'service_type', 'active'
    ],
    aliases: {
      name: 'service_name',
      test_name: 'service_name',
      price: 'selling_price',
      category: 'category_name',
      code: 'service_code',
      provider: 'provider_name',
      tat: 'turnaround_time',
      report_time: 'turnaround_time'
    },
    sampleRow: {
      service_name: 'Vitamin D Total (25-OH)',
      slug: 'vitamin-d-total-25-oh',
      service_code: 'VITD-01',
      category_name: 'Lab Tests',
      mrp: '1500',
      selling_price: '799',
      provider_name: 'Health Express',
      turnaround_time: '24 Hours',
      home_collection_available: 'true'
    }
  },
  doctors: {
    label: 'Telemedicine Doctors',
    conflictKey: 'slug',
    required: ['name', 'designation'],
    knownColumns: [
      'name', 'slug', 'designation', 'degree', 'starting_price', 'experience',
      'rating', 'modes', 'languages', 'availability', 'image', 'bio',
      'conditions_treated', 'is_active'
    ],
    aliases: {
      doctor_name: 'name',
      specialty: 'designation',
      fee: 'starting_price',
      price: 'starting_price',
      consultation_fee: 'starting_price',
      active: 'is_active'
    },
    sampleRow: {
      name: 'Dr. Vikram Mehta',
      slug: 'dr-vikram-mehta',
      designation: 'General Physician',
      degree: 'MBBS, MD - General Medicine',
      starting_price: '499',
      experience: '8+ Years',
      modes: 'Video, Audio, Chat',
      languages: 'English, Hindi',
      is_active: 'true'
    }
  },
  surgeries: {
    label: 'Surgeries & Procedures',
    conflictKey: 'slug',
    required: ['name', 'category'],
    knownColumns: [
      'name', 'slug', 'category', 'price_notice', 'description',
      'why_done', 'preparation', 'is_active'
    ],
    aliases: {
      surgery_name: 'name',
      procedure: 'name',
      procedure_name: 'name',
      active: 'is_active'
    },
    sampleRow: {
      name: 'Laparoscopic Appendectomy',
      slug: 'laparoscopic-appendectomy',
      category: 'General Surgery',
      price_notice: 'Custom package estimate based on hospital & insurance',
      description: 'Minimally invasive appendix removal with rapid recovery.',
      is_active: 'true'
    }
  },
  articles: {
    label: 'Health Library / Blogs',
    conflictKey: 'slug',
    required: ['title'],
    knownColumns: [
      'title', 'slug', 'category', 'author', 'read_time', 'published_date',
      'summary', 'content', 'image', 'related_test', 'is_featured', 'is_active'
    ],
    aliases: {
      headline: 'title',
      blog_title: 'title',
      body: 'content',
      published: 'is_active',
      active: 'is_active'
    },
    sampleRow: {
      title: 'Understanding Thyroid TSH Levels',
      slug: 'understanding-thyroid-tsh-levels',
      category: 'Diagnostics',
      author: 'Health Express Editorial Team',
      read_time: '4 min read',
      summary: 'A simple patient guide to TSH, T3, and T4 ranges.',
      content: '<h2>What is TSH?</h2><p>TSH regulates thyroid hormone production.</p>',
      is_active: 'true'
    }
  }
};

export function normalizeFieldKey(raw) {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

export function slugifyValue(raw) {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * RFC-4180 compliant CSV parser supporting quotes, escaped quotes, and CRLF/LF.
 */
export function parseCsvText(csvText) {
  const clean = String(csvText || '').replace(/^\uFEFF/, '');
  if (!clean.trim()) return { headers: [], rows: [] };

  const matrix = [];
  let row = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    const next = clean[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(cell);
      matrix.push(row);
      row = [];
      cell = '';
      i += 1;
    } else if (ch === '\n' || ch === '\r') {
      row.push(cell);
      matrix.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    matrix.push(row);
  }

  const nonEmpty = matrix.filter((r) => r.some((c) => String(c || '').trim() !== ''));
  if (nonEmpty.length === 0) return { headers: [], rows: [] };

  const headers = nonEmpty[0].map((h) => String(h || '').trim()).filter(Boolean);
  const rows = nonEmpty.slice(1).map((vals) => {
    const obj = {};
    headers.forEach((h, idx) => {
      obj[h] = String(vals[idx] ?? '').trim();
    });
    return obj;
  });

  return { headers, rows };
}

export function buildSampleCsv(entityType) {
  const schema = ENTITY_IMPORT_SCHEMAS[entityType];
  if (!schema) return '';
  const cols = Object.keys(schema.sampleRow);
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  return `${cols.join(',')}\n${cols.map((c) => esc(schema.sampleRow[c])).join(',')}\n`;
}

/**
 * Compare uploaded CSV headers against known schema + existing custom_field_definitions.
 */
export function analyzeImportHeaders(headers = [], entityType = 'services', existingCustomDefs = []) {
  const schema = ENTITY_IMPORT_SCHEMAS[entityType];
  if (!schema) {
    return { knownMappings: [], registeredCustom: [], newCustomFields: [] };
  }

  const existingByKey = new Map(
    (existingCustomDefs || []).map((d) => [d.field_key, d])
  );

  const knownMappings = [];
  const registeredCustom = [];
  const newCustomFields = [];

  for (const rawHeader of headers) {
    const normKey = normalizeFieldKey(rawHeader);
    if (!normKey) continue;

    const targetCol = schema.knownColumns.includes(normKey)
      ? normKey
      : schema.aliases[normKey] || null;

    if (targetCol) {
      knownMappings.push({ header: rawHeader, key: normKey, targetColumn: targetCol });
    } else if (existingByKey.has(normKey)) {
      const def = existingByKey.get(normKey);
      registeredCustom.push({
        header: rawHeader,
        field_key: normKey,
        field_label: def.field_label || rawHeader.trim(),
        show_on_website: def.show_on_website !== false
      });
    } else {
      newCustomFields.push({
        header: rawHeader,
        field_key: normKey,
        field_label: rawHeader.trim(),
        show_on_website: true,
        include: true
      });
    }
  }

  return { knownMappings, registeredCustom, newCustomFields };
}

function parseBool(val, defaultVal = true) {
  if (val === undefined || val === null || val === '') return defaultVal;
  const s = String(val).trim().toLowerCase();
  if (['false', '0', 'no', 'n'].includes(s)) return false;
  if (['true', '1', 'yes', 'y'].includes(s)) return true;
  return defaultVal;
}

/**
 * Convert raw CSV rows into validated database records + `custom_fields` JSONB.
 */
export function prepareImportRows(rawRows = [], entityType = 'services', analysis = null, newFieldSelections = {}) {
  const schema = ENTITY_IMPORT_SCHEMAS[entityType];
  if (!schema) return { validRows: [], errors: ['Unsupported entity type.'] };

  const headerAnalysis = analysis || analyzeImportHeaders(
    rawRows[0] ? Object.keys(rawRows[0]) : [],
    entityType,
    []
  );

  const validRows = [];
  const errors = [];

  rawRows.forEach((rawRow, idx) => {
    const rowNum = idx + 2; // 1-indexed + header row
    const record = {};
    const customFields = {};

    for (const m of headerAnalysis.knownMappings) {
      const val = rawRow[m.header];
      if (val === '' || val === undefined) continue;

      if (['selling_price', 'mrp', 'b2b_price', 'starting_price'].includes(m.targetColumn)) {
        const num = Number(String(val).replace(/[^0-9.]/g, ''));
        if (!Number.isFinite(num)) {
          errors.push(`Row ${rowNum}: Invalid number for "${m.header}" (${val})`);
          return;
        }
        record[m.targetColumn] = num;
      } else if (['active', 'is_active', 'home_collection_available', 'centre_visit_required', 'fasting_required', 'is_featured'].includes(m.targetColumn)) {
        record[m.targetColumn] = parseBool(val, true);
      } else if (['modes', 'languages', 'conditions_treated'].includes(m.targetColumn)) {
        record[m.targetColumn] = String(val).split(',').map((s) => s.trim()).filter(Boolean);
      } else {
        record[m.targetColumn] = val;
      }
    }

    // Registered custom fields
    for (const rc of headerAnalysis.registeredCustom) {
      const val = rawRow[rc.header];
      if (val !== '' && val !== undefined) {
        customFields[rc.field_key] = val;
      }
    }

    // Newly detected custom fields
    for (const nc of headerAnalysis.newCustomFields) {
      const sel = newFieldSelections[nc.field_key];
      const shouldInclude = sel ? sel.include !== false : nc.include !== false;
      if (!shouldInclude) continue;
      const val = rawRow[nc.header];
      if (val !== '' && val !== undefined) {
        customFields[nc.field_key] = val;
      }
    }

    // Auto-generate slug if missing
    if (!record.slug) {
      const baseName = record.service_name || record.name || record.title || '';
      record.slug = slugifyValue(baseName);
    }

    // Validate required fields
    const missing = schema.required.filter((reqCol) => {
      const v = record[reqCol];
      return v === undefined || v === null || String(v).trim() === '';
    });

    if (missing.length > 0) {
      errors.push(`Row ${rowNum}: Missing required field(s): ${missing.join(', ')}`);
      return;
    }

    if (Object.keys(customFields).length > 0) {
      record.custom_fields = customFields;
    }

    validRows.push(record);
  });

  return { validRows, errors };
}

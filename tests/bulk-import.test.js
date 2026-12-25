import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseCsvText,
  analyzeImportHeaders,
  prepareImportRows,
  buildSampleCsv
} from '../src/utils/bulkImportHelpers.js';

test('parseCsvText handles quoted commas, escaped quotes, and BOM', () => {
  const csv = '\uFEFFservice_name,selling_price,Fasting Hours\n"Lipid Profile, Complete",599,"10-12 hrs ""strict"""\n';
  const { headers, rows } = parseCsvText(csv);
  assert.deepEqual(headers, ['service_name', 'selling_price', 'Fasting Hours']);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].service_name, 'Lipid Profile, Complete');
  assert.equal(rows[0]['Fasting Hours'], '10-12 hrs "strict"');
});

test('analyzeImportHeaders separates known aliases, registered custom fields, and new fields', () => {
  const headers = ['Test Name', 'Price', 'Fasting Hours', 'Vendor Margin'];
  const existing = [
    { field_key: 'fasting_hours', field_label: 'Fasting Hours', show_on_website: true }
  ];

  const analysis = analyzeImportHeaders(headers, 'services', existing);
  assert.equal(analysis.knownMappings.length, 2);
  assert.equal(analysis.knownMappings[0].targetColumn, 'service_name');
  assert.equal(analysis.knownMappings[1].targetColumn, 'selling_price');
  assert.equal(analysis.registeredCustom.length, 1);
  assert.equal(analysis.registeredCustom[0].field_key, 'fasting_hours');
  assert.equal(analysis.newCustomFields.length, 1);
  assert.equal(analysis.newCustomFields[0].field_key, 'vendor_margin');
});

test('prepareImportRows packs custom fields, validates required fields, and auto-generates slugs', () => {
  const { rows } = parseCsvText(
    'Test Name,Price,Fasting Hours,Vendor Margin\nVitamin B12,499,No fasting,15%\n,200,8 hrs,10%\n'
  );
  const analysis = analyzeImportHeaders(
    ['Test Name', 'Price', 'Fasting Hours', 'Vendor Margin'],
    'services',
    []
  );
  const { validRows, errors } = prepareImportRows(rows, 'services', analysis, {
    fasting_hours: { include: true },
    vendor_margin: { include: false }
  });

  assert.equal(validRows.length, 1);
  assert.equal(errors.length, 1);
  assert.equal(validRows[0].service_name, 'Vitamin B12');
  assert.equal(validRows[0].slug, 'vitamin-b12');
  assert.equal(validRows[0].selling_price, 499);
  assert.deepEqual(validRows[0].custom_fields, { fasting_hours: 'No fasting' });
});

test('buildSampleCsv generates valid parseable CSV for doctors', () => {
  const sample = buildSampleCsv('doctors');
  const { headers, rows } = parseCsvText(sample);
  assert.ok(headers.includes('name'));
  assert.equal(rows.length, 1);
});

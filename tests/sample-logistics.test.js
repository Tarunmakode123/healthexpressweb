import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getSampleStatusMeta,
  normalizeSampleBarcode
} from '../src/services/sampleLogisticsService.js';

test('normalizeSampleBarcode validates and uppercases tube barcodes', () => {
  assert.deepEqual(normalizeSampleBarcode('  hx-tube-0012 '), {
    isValid: true,
    barcode: 'HX-TUBE-0012',
    error: null
  });
  assert.equal(normalizeSampleBarcode('12').isValid, false);
  assert.equal(normalizeSampleBarcode('bad!@#').isValid, false);
});

test('getSampleStatusMeta maps all Phase 7 sample states', () => {
  assert.equal(getSampleStatusMeta('COLLECTED').label, 'Collected');
  assert.equal(getSampleStatusMeta('RECEIVED').label, 'Received at Lab');
  assert.equal(getSampleStatusMeta('REJECTED').label, 'Rejected (Recollection)');
});

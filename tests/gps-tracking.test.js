import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildExternalMapUrl,
  buildOsmEmbedUrl,
  estimateEtaMinutes,
  formatLocationAge,
  isLocationStale
} from '../src/services/gpsTrackingService.js';

test('isLocationStale flags missing, invalid, and old timestamps (>120s)', () => {
  const now = Date.parse('2026-12-04T00:00:00Z');
  assert.equal(isLocationStale(null, now), true);
  assert.equal(isLocationStale('invalid-date', now), true);
  assert.equal(isLocationStale('2026-12-03T23:59:00Z', now), false);
  assert.equal(isLocationStale('2026-12-03T23:57:00Z', now), true);
});

test('formatLocationAge formats seconds, minutes, and hours cleanly', () => {
  const now = Date.parse('2026-12-04T00:00:00Z');
  assert.equal(formatLocationAge('2026-12-03T23:59:55Z', now), 'Just now');
  assert.equal(formatLocationAge('2026-12-03T23:59:15Z', now), '45s ago');
  assert.equal(formatLocationAge('2026-12-03T23:55:00Z', now), '5 min ago');
  assert.equal(formatLocationAge(null, now), 'Unavailable');
});

test('buildOsmEmbedUrl and buildExternalMapUrl generate valid map URLs', () => {
  const embed = buildOsmEmbedUrl(12.9716, 77.5946);
  assert.match(embed, /^https:\/\/www\.openstreetmap\.org\/export\/embed\.html\?bbox=/);
  assert.match(embed, /marker=12\.971600%2C77\.594600/);

  assert.equal(
    buildExternalMapUrl(12.9716, 77.5946),
    'https://www.google.com/maps?q=12.971600,77.594600'
  );
  assert.equal(buildOsmEmbedUrl(NaN, 77.5), null);
});

test('estimateEtaMinutes computes positive ETA using Haversine distance', () => {
  const eta = estimateEtaMinutes(12.9716, 77.5946, 12.9352, 77.6245);
  assert.ok(eta >= 1 && eta < 60);
  assert.equal(estimateEtaMinutes(12.9716, null, 12.9352, 77.6245), null);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeServiceGroupKey,
  deduplicateServicesForCatalog,
  computeHaversineKm,
  resolveNearestBranch,
  filterAndSortProviderRows,
} from '../src/utils/multiProviderHelpers.js';

test('deduplicateServicesForCatalog collapses duplicate tests across providers and picks lowest price', () => {
  const input = [
    { id: '1', name: 'H1N1 Panel', category_id: 'lab-tests', provider: 'Cadabams', selling_price: 4960 },
    { id: '2', name: 'H1N1 Panel', category_id: 'lab-tests', provider: 'Asian Health Meter', selling_price: 3332 },
    { id: '3', name: 'CBC Test', category_id: 'lab-tests', provider: 'Health Express', selling_price: 299 },
  ];

  const deduped = deduplicateServicesForCatalog(input);
  assert.equal(deduped.length, 2);

  const h1n1 = deduped.find((d) => normalizeServiceGroupKey(d).includes('h1n1'));
  assert.ok(h1n1);
  assert.equal(h1n1.selling_price, 3332);
  assert.equal(h1n1.provider_count, 2);
  assert.deepEqual(h1n1.available_providers.sort(), ['Asian Health Meter', 'Cadabams']);
});

test('resolveNearestBranch selects closest active branch across multiple addresses', () => {
  const branches = [
    { id: 'b1', branch_name: 'Whitefield', latitude: 12.9698, longitude: 77.7499, active: true },
    { id: 'b2', branch_name: 'TC Palya', latitude: 13.0285, longitude: 77.6765, active: true },
    { id: 'b3', branch_name: 'Closed Branch', latitude: 12.9784, longitude: 77.6408, active: false },
  ];

  // User in Indiranagar (12.9784, 77.6408) -> TC Palya (~6.8 km) is closer than Whitefield (~11.8 km)
  // and Closed Branch must be ignored
  const res = resolveNearestBranch(branches, { lat: 12.9784, lng: 77.6408 });
  assert.equal(res.branch.id, 'b2');
  assert.ok(res.distanceKm > 5 && res.distanceKm < 9);
  assert.equal(res.isApproximate, false);
});

test('resolveNearestBranch falls back gracefully on bad coordinates or missing location', () => {
  const branches = [
    { id: 'b1', branch_name: 'Primary Lab', pincode: '560016', latitude: 13.0285, longitude: 77.6765, is_primary: true, active: true },
  ];

  assert.equal(computeHaversineKm('bad', 77, 13, 77), null);
  const noLoc = resolveNearestBranch(branches, null);
  assert.equal(noLoc.branch.id, 'b1');
  assert.equal(noLoc.distanceKm, null);

  const pinOnly = resolveNearestBranch(branches, { pincode: '560038' });
  assert.equal(pinOnly.isApproximate, true);
  assert.ok(pinOnly.distanceKm > 0);
});

test('filterAndSortProviderRows filters by price range and sorts by distance or price', () => {
  const rows = [
    { provider_name: 'Lab A', selling_price: 5000, distanceKm: 2.1, turnaround_time: '24 Hours' },
    { provider_name: 'Lab B', selling_price: 3332, distanceKm: 8.5, turnaround_time: '12 Hours' },
    { provider_name: 'Lab C', selling_price: 4200, distanceKm: 4.0, turnaround_time: '6 Hours' },
  ];

  const byPrice = filterAndSortProviderRows(rows, { minPrice: 3000, maxPrice: 4500, sortBy: 'price_asc' });
  assert.deepEqual(byPrice.map((r) => r.provider_name), ['Lab B', 'Lab C']);

  const byDist = filterAndSortProviderRows(rows, { sortBy: 'distance_asc' });
  assert.deepEqual(byDist.map((r) => r.provider_name), ['Lab A', 'Lab C', 'Lab B']);

  const invalidFilter = filterAndSortProviderRows(rows, { minPrice: 'abc', maxPrice: '', sortBy: 'tat_asc' });
  assert.deepEqual(invalidFilter.map((r) => r.provider_name), ['Lab C', 'Lab B', 'Lab A']);
});

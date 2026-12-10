import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isLocationDependentCategory,
  formatServicePriceDisplay,
  getServiceAvailabilityState,
  getHighValueAttributeBadges,
  getConciseCardDescription,
  getCategoryPrimaryCta
} from '../src/utils/productCardHelpers.js';

test('isLocationDependentCategory distinguishes location-based vs location-independent services', () => {
  assert.equal(isLocationDependentCategory('Lab Tests'), true);
  assert.equal(isLocationDependentCategory('Radiology'), true);
  assert.equal(isLocationDependentCategory('Health Packages'), true);
  assert.equal(isLocationDependentCategory('Telemedicine'), false);
  assert.equal(isLocationDependentCategory('Surgery'), false);
  assert.equal(isLocationDependentCategory('Genomics'), false);
  assert.equal(isLocationDependentCategory('Home Care & Nursing'), false);
});

test('formatServicePriceDisplay shows From ₹X with discount or Price on request', () => {
  const priced = formatServicePriceDisplay({ price: 1799, discount_price: 1299 });
  assert.equal(priced.hasPrice, true);
  assert.equal(priced.displayPriceText, 'From ₹1,299');
  assert.equal(priced.mrpPrice, 1799);
  assert.equal(priced.discountPercent, '28% OFF');

  const unpriced = formatServicePriceDisplay({ price: 0, discount_price: 0 });
  assert.equal(unpriced.hasPrice, false);
  assert.equal(unpriced.displayPriceText, 'Price on request');
});

test('getHighValueAttributeBadges returns at most 2 conditional badges and skips No Fasting', () => {
  const badges1 = getHighValueAttributeBadges({ name: 'CBC', preparation_instructions: 'No fasting required' });
  assert.equal(badges1.length, 0);

  const badges2 = getHighValueAttributeBadges({
    name: 'Lipid Profile Fasting',
    category_name: 'Lab Tests',
    requires_fasting: true
  });
  assert.deepEqual(badges2.map((b) => b.label), ['Fasting Required']);

  const badges3 = getHighValueAttributeBadges({
    name: 'MRI Brain with Contrast',
    category_name: 'Radiology'
  });
  assert.deepEqual(badges3.map((b) => b.label), ['Centre Visit']);
});

test('getConciseCardDescription always ends with ellipsis', () => {
  const desc = getConciseCardDescription({ name: 'Lipid Profile', description: 'Checks cholesterol levels.' });
  assert.equal(desc, 'Checks cholesterol levels...');
});

test('getServiceAvailabilityState and getCategoryPrimaryCta follow rules', () => {
  assert.equal(getServiceAvailabilityState({ is_active: false }).status, 'unavailable');
  assert.equal(getServiceAvailabilityState({ category_name: 'Home Nursing Care' }).status, 'request-based');
  assert.equal(getCategoryPrimaryCta('Lab Tests', 'bookable'), 'Book Test');
  assert.equal(getCategoryPrimaryCta('Radiology', 'bookable'), 'Book Scan');
  assert.equal(getCategoryPrimaryCta('Health Packages', 'bookable'), 'Book Package');
});

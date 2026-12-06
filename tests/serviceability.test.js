import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isValidIndianPincode,
  isDefaultBengaluruPincode,
  computeSlotAvailability,
  formatSlotOptionLabel
} from '../src/utils/serviceabilityHelpers.js';

test('isValidIndianPincode and isDefaultBengaluruPincode validate 6-digit and 560xxx codes', () => {
  assert.equal(isValidIndianPincode('560038'), true);
  assert.equal(isValidIndianPincode('56003'), false);
  assert.equal(isDefaultBengaluruPincode('560038'), true);
  assert.equal(isDefaultBengaluruPincode('110001'), false);
});

test('computeSlotAvailability calculates remaining spots and marks full slots', () => {
  const slots = ['07:30 AM - 08:30 AM', '08:30 AM - 09:30 AM'];
  const result = computeSlotAvailability(slots, { '07:30 AM - 08:30 AM': 12, '08:30 AM - 09:30 AM': 10 }, 12);

  assert.equal(result[0].isFull, true);
  assert.equal(result[0].remaining, 0);
  assert.equal(result[1].isFull, false);
  assert.equal(result[1].remaining, 2);

  assert.equal(formatSlotOptionLabel(result[0]), '07:30 AM - 08:30 AM (Slot Full)');
  assert.equal(formatSlotOptionLabel(result[1]), '08:30 AM - 09:30 AM (2 left)');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COLLECTION_SLOT_OPTIONS,
  isValidFutureOrTodayIsoDate,
  getUpcomingCollectionDates,
  getOrderRescheduleEligibility
} from '../src/utils/rescheduleHelpers.js';

test('isValidFutureOrTodayIsoDate accepts today/future and rejects past/invalid dates', () => {
  assert.equal(isValidFutureOrTodayIsoDate('2026-12-06', '2026-12-06'), true);
  assert.equal(isValidFutureOrTodayIsoDate('2026-12-10', '2026-12-06'), true);
  assert.equal(isValidFutureOrTodayIsoDate('2026-12-05', '2026-12-06'), false);
  assert.equal(isValidFutureOrTodayIsoDate('2026-02-30', '2026-02-01'), false);
  assert.equal(isValidFutureOrTodayIsoDate('invalid', '2026-12-06'), false);
});

test('getUpcomingCollectionDates returns 7 formatted upcoming dates', () => {
  const dates = getUpcomingCollectionDates(7, new Date('2026-12-06T10:00:00Z'));
  assert.equal(dates.length, 7);
  assert.match(dates[0].label, /^Today/);
  assert.match(dates[1].label, /^Tomorrow/);
  assert.equal(COLLECTION_SLOT_OPTIONS.length, 7);
});

test('getOrderRescheduleEligibility allows active orders before EN_ROUTE and blocks later stages', () => {
  assert.equal(
    getOrderRescheduleEligibility({ id: '1', order_status: 'CONFIRMED' }, { status: 'ASSIGNED' }).canReschedule,
    true
  );
  assert.equal(
    getOrderRescheduleEligibility({ id: '2', order_status: 'CONFIRMED' }, { status: 'EN_ROUTE' }).canReschedule,
    false
  );
  assert.equal(
    getOrderRescheduleEligibility({ id: '3', order_status: 'CANCELLED' }).canReschedule,
    false
  );
  assert.equal(
    getOrderRescheduleEligibility({ id: '4', order_status: 'COMPLETED' }).canReschedule,
    false
  );
});

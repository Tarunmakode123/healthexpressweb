import test from 'node:test';
import assert from 'node:assert/strict';
import {
  summarizeCodReconciliation,
  groupPendingCodByPhlebotomist,
  formatCodMethodLabel
} from '../src/utils/codReconciliationHelpers.js';

test('summarizeCodReconciliation computes pending, settled, disputed, and total amounts', () => {
  const summary = summarizeCodReconciliation([
    { amount: 500, reconciliation_status: 'COLLECTED_BY_PHLEBOTOMIST' },
    { amount: 750, reconciliation_status: 'SETTLED_WITH_ADMIN' },
    { amount: 250, reconciliation_status: 'DISPUTED' }
  ]);
  assert.equal(summary.pendingAmount, 500);
  assert.equal(summary.settledAmount, 750);
  assert.equal(summary.disputedAmount, 250);
  assert.equal(summary.totalAmount, 1500);
});

test('groupPendingCodByPhlebotomist aggregates unsettled cash per phlebotomist', () => {
  const groups = groupPendingCodByPhlebotomist([
    { phlebotomist_id: 'p1', amount: 400, reconciliation_status: 'COLLECTED_BY_PHLEBOTOMIST', phlebotomists: { full_name: 'Ravi' } },
    { phlebotomist_id: 'p1', amount: 600, reconciliation_status: 'COLLECTED_BY_PHLEBOTOMIST', phlebotomists: { full_name: 'Ravi' } },
    { phlebotomist_id: 'p2', amount: 300, reconciliation_status: 'SETTLED_WITH_ADMIN', phlebotomists: { full_name: 'Suresh' } }
  ]);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].name, 'Ravi');
  assert.equal(groups[0].pendingAmount, 1000);
  assert.equal(groups[0].count, 2);
});

test('formatCodMethodLabel formats CASH and UPI_QR clearly', () => {
  assert.equal(formatCodMethodLabel('CASH'), 'Cash Collected');
  assert.equal(formatCodMethodLabel('UPI_QR'), 'UPI / QR at Doorstep');
});

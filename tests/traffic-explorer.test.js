import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatTrafficDateLabel,
  computeTrafficPeak,
  mergeVisitorHistoryStream,
} from '../src/utils/trafficExplorerHelpers.js';

test('formatTrafficDateLabel formats ISO date cleanly and computeTrafficPeak returns max count >= 1', () => {
  assert.ok(formatTrafficDateLabel('2026-12-05').length > 0);
  assert.equal(computeTrafficPeak([]), 1);
  assert.equal(
    computeTrafficPeak([
      { unique_sessions: 4, total_events: 12 },
      { unique_sessions: 8, total_events: 25 },
    ]),
    25
  );
});

test('mergeVisitorHistoryStream merges events, orders, payments, prescriptions, and audit logs newest-first', () => {
  const merged = mergeVisitorHistoryStream({
    events: [
      {
        id: 'e1',
        event_type: 'PAGE_VIEW',
        page_path: '/services',
        created_at: '2026-12-05T10:00:00Z',
      },
    ],
    orders: [
      {
        id: 'o1',
        order_code: 'HX-999',
        order_status: 'CONFIRMED',
        payment_status: 'PAID',
        payment_method: 'ONLINE',
        total_amount: 499,
        created_at: '2026-12-05T10:05:00Z',
      },
    ],
    payments: [
      {
        id: 'p1',
        amount: 499,
        payment_status: 'PAID',
        payment_method: 'upi',
        created_at: '2026-12-05T10:06:00Z',
      },
    ],
    prescriptions: [
      {
        id: 'rx1',
        file_name: 'rx.pdf',
        status: 'PENDING',
        created_at: '2026-12-05T10:02:00Z',
      },
    ],
    audit_logs: [
      {
        id: 'a1',
        entity_type: 'order',
        action: 'ORDER_CREATED',
        summary: 'Order HX-999 created',
        created_at: '2026-12-05T10:07:00Z',
      },
    ],
  });

  assert.equal(merged.length, 5);
  assert.equal(merged[0].id, 'aud-a1');
  assert.equal(merged[1].id, 'pay-p1');
  assert.equal(merged[2].id, 'ord-o1');
  assert.equal(merged[3].id, 'rx-rx1');
  assert.equal(merged[4].id, 'evt-e1');
  assert.equal(merged[4].category, 'website');
});

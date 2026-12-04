import test from 'node:test';
import assert from 'node:assert/strict';
import {
  NOTIFICATION_TABS,
  mergeAndSortNotifications,
  countUnreadNotifications,
  filterNotificationsByTab,
} from '../src/utils/notificationHelpers.js';

test('mergeAndSortNotifications merges personal and active broadcasts newest-first and tracks read state', () => {
  const personal = [
    {
      id: 'p1',
      type: 'order',
      category: 'orders_actions',
      title: 'Order Placed: HE1001',
      message: 'Booking received',
      action_url: '/dashboard?tab=orders',
      is_read: false,
      created_at: '2026-12-04T10:00:00Z',
    },
    {
      id: 'p2',
      type: 'refund',
      category: 'orders_actions',
      title: 'Refund Processed: HE1000',
      message: 'Refund initiated',
      is_read: true,
      created_at: '2026-12-03T10:00:00Z',
    },
  ];

  const broadcasts = [
    {
      id: 'b1',
      title: 'Flat 25% Off',
      message: 'Use code HEALTH25',
      promo_code: 'HEALTH25',
      cta_url: '/services',
      is_active: true,
      expires_at: null,
      created_at: '2026-12-04T12:00:00Z',
    },
    {
      id: 'b2',
      title: 'Expired Offer',
      message: 'Old promo',
      is_active: true,
      expires_at: '2020-01-01T00:00:00Z',
      created_at: '2026-12-04T13:00:00Z',
    },
    {
      id: 'b3',
      title: 'Paused Offer',
      message: 'Inactive promo',
      is_active: false,
      expires_at: null,
      created_at: '2026-12-04T14:00:00Z',
    },
  ];

  const merged = mergeAndSortNotifications(personal, broadcasts, []);
  assert.equal(merged.length, 3);
  assert.equal(merged[0].id, 'b1');
  assert.equal(merged[0].source, 'broadcast');
  assert.equal(merged[0].is_read, false);
  assert.equal(merged[1].id, 'p1');
  assert.equal(merged[2].id, 'p2');
  assert.equal(merged[2].is_read, true);

  const mergedWithBroadcastRead = mergeAndSortNotifications(personal, broadcasts, ['b1']);
  assert.equal(mergedWithBroadcastRead[0].is_read, true);
  assert.equal(countUnreadNotifications(mergedWithBroadcastRead), 1);
});

test('countUnreadNotifications counts unread items across personal and broadcast items', () => {
  const items = [
    { id: '1', is_read: false },
    { id: '2', is_read: true },
    { id: '3', is_read: false },
  ];
  assert.equal(countUnreadNotifications(items), 2);
  assert.equal(countUnreadNotifications([]), 0);
});

test('filterNotificationsByTab filters All, Orders & Actions, and Offers & Promos correctly', () => {
  const items = [
    { id: 'p1', source: 'personal', category: 'orders_actions' },
    { id: 'p2', source: 'personal', category: 'orders_actions' },
    { id: 'b1', source: 'broadcast', category: 'offers_promos' },
  ];

  assert.equal(filterNotificationsByTab(items, NOTIFICATION_TABS.ALL).length, 3);
  assert.deepEqual(
    filterNotificationsByTab(items, NOTIFICATION_TABS.ORDERS_ACTIONS).map((x) => x.id),
    ['p1', 'p2']
  );
  assert.deepEqual(
    filterNotificationsByTab(items, NOTIFICATION_TABS.OFFERS_PROMOS).map((x) => x.id),
    ['b1']
  );
});

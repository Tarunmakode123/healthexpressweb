/**
 * Pure helper functions for merging, filtering, and counting
 * Type 1 (personal action) and Type 2 (global promo broadcast) notifications.
 */

export const NOTIFICATION_TABS = {
  ALL: 'all',
  ORDERS_ACTIONS: 'orders_actions',
  OFFERS_PROMOS: 'offers_promos',
};

/**
 * Merges per-user notifications and active global broadcast notifications
 * into a single normalized, newest-first list.
 *
 * @param {Array} personalNotifications
 * @param {Array} broadcasts
 * @param {Array<string>} readBroadcastIds
 * @returns {Array}
 */
export function mergeAndSortNotifications(
  personalNotifications = [],
  broadcasts = [],
  readBroadcastIds = []
) {
  const readSet = new Set(Array.isArray(readBroadcastIds) ? readBroadcastIds : []);

  const normalizedPersonal = (Array.isArray(personalNotifications) ? personalNotifications : []).map(
    (item) => ({
      id: item.id,
      source: 'personal',
      type: item.type || 'action',
      category: item.category || 'orders_actions',
      title: item.title || '',
      message: item.message || '',
      action_url: item.action_url || null,
      promo_code: item.metadata?.promo_code || null,
      is_read: Boolean(item.is_read),
      created_at: item.created_at,
      metadata: item.metadata || {},
    })
  );

  const nowMs = Date.now();
  const normalizedBroadcasts = (Array.isArray(broadcasts) ? broadcasts : [])
    .filter((b) => {
      if (b.is_active === false) return false;
      if (b.expires_at && new Date(b.expires_at).getTime() <= nowMs) return false;
      return true;
    })
    .map((b) => ({
      id: b.id,
      source: 'broadcast',
      type: 'promo',
      category: 'offers_promos',
      title: b.title || '',
      message: b.message || '',
      action_url: b.cta_url || null,
      promo_code: b.promo_code || null,
      is_read: readSet.has(b.id),
      created_at: b.created_at,
      expires_at: b.expires_at || null,
    }));

  return [...normalizedPersonal, ...normalizedBroadcasts].sort((a, b) => {
    const timeA = new Date(a.created_at || 0).getTime();
    const timeB = new Date(b.created_at || 0).getTime();
    return timeB - timeA;
  });
}

/**
 * Counts unread notifications in a normalized list.
 *
 * @param {Array} notifications
 * @returns {number}
 */
export function countUnreadNotifications(notifications = []) {
  if (!Array.isArray(notifications)) return 0;
  return notifications.reduce((sum, item) => sum + (item && !item.is_read ? 1 : 0), 0);
}

/**
 * Filters normalized notifications by tab ('all' | 'orders_actions' | 'offers_promos').
 *
 * @param {Array} notifications
 * @param {string} tab
 * @returns {Array}
 */
export function filterNotificationsByTab(notifications = [], tab = NOTIFICATION_TABS.ALL) {
  if (!Array.isArray(notifications)) return [];
  if (!tab || tab === NOTIFICATION_TABS.ALL) return notifications;
  if (tab === NOTIFICATION_TABS.OFFERS_PROMOS) {
    return notifications.filter(
      (n) => n.source === 'broadcast' || n.category === NOTIFICATION_TABS.OFFERS_PROMOS
    );
  }
  if (tab === NOTIFICATION_TABS.ORDERS_ACTIONS) {
    return notifications.filter(
      (n) => n.source !== 'broadcast' && n.category !== NOTIFICATION_TABS.OFFERS_PROMOS
    );
  }
  return notifications;
}

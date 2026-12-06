import { supabase, isSupabaseConfigured } from '../lib/supabase.js';
import {
  NOTIFICATION_TABS,
  mergeAndSortNotifications,
  countUnreadNotifications,
  filterNotificationsByTab,
} from '../utils/notificationHelpers.js';

export {
  NOTIFICATION_TABS,
  mergeAndSortNotifications,
  countUnreadNotifications,
  filterNotificationsByTab,
};

const BROADCAST_CACHE_TTL_MS = 60_000;
let cachedBroadcasts = null;
let cachedBroadcastsAt = 0;

export function invalidateBroadcastCache() {
  cachedBroadcasts = null;
  cachedBroadcastsAt = 0;
}

async function getActiveBroadcastsCached() {
  const now = Date.now();
  if (cachedBroadcasts && now - cachedBroadcastsAt < BROADCAST_CACHE_TTL_MS) {
    return { data: cachedBroadcasts, error: null };
  }
  const res = await supabase
    .from('broadcast_notifications')
    .select('*')
    .eq('is_active', true)
    .order('created_at', { ascending: false })
    .limit(50);

  if (!res.error) {
    cachedBroadcasts = res.data || [];
    cachedBroadcastsAt = now;
  }
  return res;
}

/**
 * Fetches personal notifications + active broadcasts + broadcast reads for the signed-in user.
 * Returns normalized sorted notifications and unread count.
 */
export async function fetchUserNotifications(userId) {
  if (!isSupabaseConfigured || !userId) {
    return { notifications: [], unreadCount: 0 };
  }

  const [personalRes, broadcastsRes, readsRes] = await Promise.all([
    supabase
      .from('notifications')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(100),
    getActiveBroadcastsCached(),
    supabase
      .from('broadcast_notification_reads')
      .select('broadcast_id')
      .eq('user_id', userId),
  ]);

  if (personalRes.error) throw personalRes.error;
  if (broadcastsRes.error) throw broadcastsRes.error;
  if (readsRes.error) throw readsRes.error;

  const readBroadcastIds = (readsRes.data || []).map((r) => r.broadcast_id);
  const merged = mergeAndSortNotifications(
    personalRes.data || [],
    broadcastsRes.data || [],
    readBroadcastIds
  );

  return {
    notifications: merged,
    unreadCount: countUnreadNotifications(merged),
  };
}

/**
 * Marks a single personal or broadcast notification as read for the user.
 */
export async function markNotificationRead(userId, notification) {
  if (!isSupabaseConfigured || !userId || !notification) return;

  if (notification.source === 'broadcast') {
    const { error } = await supabase
      .from('broadcast_notification_reads')
      .upsert(
        { broadcast_id: notification.id, user_id: userId },
        { onConflict: 'broadcast_id,user_id' }
      );
    if (error) throw error;
    return;
  }

  const { error } = await supabase
    .from('notifications')
    .update({ is_read: true })
    .eq('id', notification.id)
    .eq('user_id', userId);
  if (error) throw error;
}

/**
 * Marks all personal and active broadcast notifications as read for the signed-in user.
 */
export async function markAllUserNotificationsRead() {
  if (!isSupabaseConfigured) return;
  const { error } = await supabase.rpc('mark_all_notifications_read');
  if (error) throw error;
}

/**
 * Subscribes to realtime updates on personal notifications and global broadcasts.
 * Returns the channel so the caller can unsubscribe on unmount.
 */
export function subscribeUserNotifications(userId, onUpdate) {
  if (!isSupabaseConfigured || !userId || typeof onUpdate !== 'function') {
    return null;
  }

  const channel = supabase
    .channel(`user-notifications-${userId}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'notifications',
        filter: `user_id=eq.${userId}`,
      },
      () => onUpdate()
    )
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'broadcast_notifications',
      },
      () => {
        invalidateBroadcastCache();
        onUpdate();
      }
    )
    .subscribe();

  return channel;
}

/**
 * Admin: fetches all broadcast notifications, recent direct notifications, and patient user list.
 */
export async function fetchAdminNotificationsData() {
  if (!isSupabaseConfigured) {
    return { broadcasts: [], directNotifications: [], users: [] };
  }

  const [broadcastsRes, directRes, patientsRes] = await Promise.all([
    supabase
      .from('broadcast_notifications')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100),
    supabase
      .from('notifications')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100),
    supabase
      .from('patients')
      .select('*')
      .not('user_id', 'is', null)
      .order('created_at', { ascending: false })
      .limit(200),
  ]);

  if (broadcastsRes.error) throw broadcastsRes.error;
  if (directRes.error) throw directRes.error;

  // Deduplicate users by user_id for the direct target selector
  const userMap = new Map();
  if (!patientsRes.error && Array.isArray(patientsRes.data)) {
    for (const row of patientsRes.data) {
      if (row.user_id && !userMap.has(row.user_id)) {
        userMap.set(row.user_id, {
          user_id: row.user_id,
          full_name: row.full_name || 'Customer',
          phone: row.phone || '',
          email: row.email || '',
        });
      }
    }
  }

  return {
    broadcasts: broadcastsRes.data || [],
    directNotifications: directRes.data || [],
    users: Array.from(userMap.values()),
  };
}

/**
 * Admin: creates a global marketing/promo broadcast notification.
 */
export async function createBroadcastNotification({
  title,
  message,
  promoCode,
  ctaUrl,
  expiresAt,
}) {
  if (!isSupabaseConfigured) throw new Error('Supabase not configured');
  const { data, error } = await supabase.rpc('admin_create_broadcast_notification', {
    p_title: title,
    p_message: message,
    p_promo_code: promoCode || null,
    p_cta_url: ctaUrl || null,
    p_expires_at: expiresAt || null,
  });
  if (error) throw error;
  supabase.functions.invoke('send-push-notification', {
    body: {
      is_broadcast: true,
      title,
      message,
      link_tab: 'notifications',
    },
  }).catch(() => {});
  return data;
}

/**
 * Admin: toggles active/inactive state of a broadcast notification.
 */
export async function toggleBroadcastStatus(broadcastId, nextActive) {
  if (!isSupabaseConfigured) throw new Error('Supabase not configured');
  const { error } = await supabase
    .from('broadcast_notifications')
    .update({ is_active: Boolean(nextActive) })
    .eq('id', broadcastId);
  if (error) throw error;
}

/**
 * Admin: sends a custom direct notification to a specific user.
 */
export async function sendDirectCustomNotification({
  userId,
  title,
  message,
  type = 'admin_custom',
  category = 'orders_actions',
  actionUrl = null,
}) {
  if (!isSupabaseConfigured) throw new Error('Supabase not configured');
  const { data, error } = await supabase.rpc('admin_send_custom_notification', {
    p_user_id: userId,
    p_title: title,
    p_message: message,
    p_type: type,
    p_category: category,
    p_action_url: actionUrl || null,
  });
  if (error) throw error;
  return data;
}

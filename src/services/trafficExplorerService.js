import { supabase, isSupabaseConfigured } from '../lib/supabase.js';
import {
  formatTrafficDateLabel,
  computeTrafficPeak,
  mergeVisitorHistoryStream,
} from '../utils/trafficExplorerHelpers.js';

export { formatTrafficDateLabel, computeTrafficPeak, mergeVisitorHistoryStream };

function toIstDateString(dateInput) {
  const d = dateInput ? new Date(dateInput) : new Date();
  return d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

/**
 * Fetches daily traffic summary for the last N days (via RPC with fallback).
 */
export async function fetchAdminDailyTraffic(days = 14) {
  if (!isSupabaseConfigured) return [];

  const { data, error } = await supabase.rpc('get_admin_daily_traffic', { p_days: days });
  if (!error && Array.isArray(data)) {
    return data;
  }

  // Graceful fallback if SQL migration hasn't been executed yet
  const start = new Date();
  start.setDate(start.getDate() - (days - 1));
  const { data: rawEvents, error: fallbackErr } = await supabase
    .from('analytics_events')
    .select('session_id, user_id, created_at')
    .gte('created_at', start.toISOString())
    .order('created_at', { ascending: false })
    .limit(1000);

  if (fallbackErr) throw fallbackErr;

  const dayMap = new Map();
  for (let i = days - 1; i >= 0; i -= 1) {
    const dt = new Date();
    dt.setDate(dt.getDate() - i);
    const key = toIstDateString(dt);
    dayMap.set(key, {
      day_date: key,
      sessions: new Set(),
      users: new Set(),
      total_events: 0,
    });
  }

  for (const evt of rawEvents || []) {
    const key = toIstDateString(evt.created_at);
    const bucket = dayMap.get(key);
    if (!bucket) continue;
    bucket.total_events += 1;
    bucket.sessions.add(evt.user_id || evt.session_id);
    if (evt.user_id) bucket.users.add(evt.user_id);
  }

  return Array.from(dayMap.values()).map((b) => ({
    day_date: b.day_date,
    unique_sessions: b.sessions.size,
    logged_in_users: b.users.size,
    total_events: b.total_events,
  }));
}

/**
 * Fetches distinct visitors (logged-in users + guest sessions) for a given IST date.
 */
export async function fetchAdminVisitorsByDate(dateStr) {
  if (!isSupabaseConfigured || !dateStr) return [];

  const { data, error } = await supabase.rpc('get_admin_visitors_by_date', { p_date: dateStr });
  if (!error && Array.isArray(data)) {
    return data;
  }

  // Graceful fallback if SQL migration hasn't been executed yet
  const startUtc = new Date(`${dateStr}T00:00:00+05:30`).toISOString();
  const endUtc = new Date(`${dateStr}T23:59:59+05:30`).toISOString();

  const { data: rawEvents, error: fallbackErr } = await supabase
    .from('analytics_events')
    .select('user_id, patient_id, session_id, created_at')
    .gte('created_at', startUtc)
    .lte('created_at', endUtc)
    .order('created_at', { ascending: false })
    .limit(1000);

  if (fallbackErr) throw fallbackErr;

  const grouped = new Map();
  for (const evt of rawEvents || []) {
    const vKey = evt.user_id || evt.session_id;
    const existing = grouped.get(vKey);
    if (!existing) {
      grouped.set(vKey, {
        visitor_key: vKey,
        user_id: evt.user_id || null,
        patient_id: evt.patient_id || null,
        full_name: null,
        phone: null,
        session_id: evt.session_id,
        event_count: 1,
        first_seen: evt.created_at,
        last_seen: evt.created_at,
      });
    } else {
      existing.event_count += 1;
      if (evt.created_at < existing.first_seen) existing.first_seen = evt.created_at;
      if (evt.created_at > existing.last_seen) existing.last_seen = evt.created_at;
    }
  }

  const list = Array.from(grouped.values());
  const userIds = list.map((x) => x.user_id).filter(Boolean);
  if (userIds.length > 0) {
    const { data: pts } = await supabase
      .from('patients')
      .select('id, user_id, full_name, phone, phone_e164')
      .in('user_id', userIds);
    const ptMap = new Map((pts || []).map((p) => [p.user_id, p]));
    for (const item of list) {
      const pt = item.user_id ? ptMap.get(item.user_id) : null;
      if (pt) {
        item.patient_id = item.patient_id || pt.id;
        item.full_name = pt.full_name;
        item.phone = pt.phone_e164 || pt.phone;
      }
    }
  }

  return list;
}

/**
 * Fetches full chronological activity history for a selected visitor.
 */
export async function fetchAdminVisitorTimeline({ userId = null, sessionId = null } = {}) {
  if (!isSupabaseConfigured || (!userId && !sessionId)) return [];

  const { data, error } = await supabase.rpc('get_admin_visitor_timeline', {
    p_user_id: userId || null,
    p_session_id: sessionId || null,
  });

  if (!error && data) {
    return mergeVisitorHistoryStream(data);
  }

  // Fallback if SQL migration hasn't been executed yet
  let evtQuery = supabase
    .from('analytics_events')
    .select('id, event_type, page_path, metadata, session_id, created_at')
    .order('created_at', { ascending: false })
    .limit(100);

  if (userId) {
    evtQuery = evtQuery.eq('user_id', userId);
  } else {
    evtQuery = evtQuery.eq('session_id', sessionId);
  }

  const [evtRes, ordRes] = await Promise.all([
    evtQuery,
    userId
      ? supabase
          .from('orders')
          .select('id, order_code, order_status, payment_status, payment_method, total_amount, created_at')
          .eq('user_id', userId)
          .order('created_at', { ascending: false })
          .limit(30)
      : Promise.resolve({ data: [] }),
  ]);

  return mergeVisitorHistoryStream({
    events: evtRes.data || [],
    orders: ordRes.data || [],
  });
}

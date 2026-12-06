export const COLLECTION_SLOT_OPTIONS = [
  '06:30 AM - 07:30 AM (Early Fasting)',
  '07:30 AM - 08:30 AM (Fasting Preferred)',
  '08:30 AM - 09:30 AM',
  '09:30 AM - 10:30 AM',
  '10:30 AM - 12:00 PM',
  '12:00 PM - 02:00 PM',
  '04:00 PM - 06:00 PM (Evening Collection)'
];

const BLOCKED_JOB_STATUSES = new Set([
  'EN_ROUTE',
  'ARRIVED',
  'IN_PROGRESS',
  'SAMPLE_COLLECTED',
  'HANDED_OVER_TO_LAB',
  'LAB_RECEIVED',
  'COMPLETED'
]);

export function formatIsoDateLocal(dateObj) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isValidFutureOrTodayIsoDate(dateStr, todayIso = formatIsoDateLocal(new Date())) {
  if (typeof dateStr !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr.trim())) {
    return false;
  }
  const clean = dateStr.trim();
  const parsed = new Date(`${clean}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== clean) {
    return false;
  }
  return clean >= todayIso;
}

export function getUpcomingCollectionDates(days = 7, baseDate = new Date()) {
  const list = [];
  for (let i = 0; i < days; i += 1) {
    const d = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate() + i);
    const iso = formatIsoDateLocal(d);
    const shortDate = d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
    let label;
    if (i === 0) label = `Today (${shortDate})`;
    else if (i === 1) label = `Tomorrow (${shortDate})`;
    else label = d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
    list.push({ iso, label });
  }
  return list;
}

export function getOrderRescheduleEligibility(order, latestJob = null) {
  if (!order) {
    return { canReschedule: false, blockedReason: 'Order details unavailable.' };
  }

  const orderStatus = String(order.order_status || '').toUpperCase();
  if (orderStatus === 'CANCELLED' || orderStatus === 'COMPLETED') {
    return {
      canReschedule: false,
      blockedReason: `Order is ${orderStatus.toLowerCase()} and cannot be rescheduled.`
    };
  }

  const jobStatus = String(latestJob?.status || '').toUpperCase();
  if (BLOCKED_JOB_STATUSES.has(jobStatus)) {
    return {
      canReschedule: false,
      blockedReason: 'Phlebotomist is already en route or collection has started. Please contact support.'
    };
  }

  return { canReschedule: true, blockedReason: null };
}

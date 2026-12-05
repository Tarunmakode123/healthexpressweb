/**
 * Pure helper functions for Admin Daily Traffic Graph & Visitor History Drill-Down.
 */

export function formatTrafficDateLabel(isoDate) {
  if (!isoDate) return '';
  const d = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(d.getTime())) return String(isoDate);
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

export function computeTrafficPeak(days = []) {
  if (!Array.isArray(days) || days.length === 0) return 1;
  return Math.max(
    1,
    ...days.map((d) => Math.max(Number(d.unique_sessions || 0), Number(d.total_events || 0)))
  );
}

/**
 * Merges visitor analytics events, orders, payments, prescriptions, and audit_logs
 * into a single newest-first chronological timeline.
 */
export function mergeVisitorHistoryStream(payload = {}) {
  const items = [];

  for (const evt of Array.isArray(payload.events) ? payload.events : []) {
    const type = evt.event_type || 'EVENT';
    const path = evt.page_path || '/';
    items.push({
      id: `evt-${evt.id}`,
      category: type === 'PAGE_VIEW' ? 'website' : 'account',
      title: type === 'PAGE_VIEW' ? `Visited ${path}` : type.replaceAll('_', ' '),
      description:
        type === 'PAGE_VIEW'
          ? `Viewed page ${path}`
          : `Session activity on ${path}`,
      timestamp: evt.created_at,
    });
  }

  for (const ord of Array.isArray(payload.orders) ? payload.orders : []) {
    items.push({
      id: `ord-${ord.id}`,
      category: 'orders',
      title: `Order ${ord.order_code || ord.id}`,
      description: `₹${Number(ord.total_amount || 0).toLocaleString('en-IN')} • ${ord.payment_method || 'ONLINE'} (${ord.payment_status || 'PENDING'}) • Status: ${ord.order_status || 'PENDING'}`,
      timestamp: ord.created_at,
    });
  }

  for (const pay of Array.isArray(payload.payments) ? payload.payments : []) {
    items.push({
      id: `pay-${pay.id}`,
      category: 'payments',
      title: `Payment (${pay.payment_status || 'PENDING'})`,
      description: `₹${Number(pay.amount || 0).toLocaleString('en-IN')} via ${pay.payment_method || 'ONLINE'}`,
      timestamp: pay.created_at,
    });
  }

  for (const rx of Array.isArray(payload.prescriptions) ? payload.prescriptions : []) {
    items.push({
      id: `rx-${rx.id}`,
      category: 'prescriptions',
      title: `Prescription Uploaded`,
      description: `${rx.file_name || 'Prescription file'} • Review: ${rx.status || 'PENDING'}`,
      timestamp: rx.created_at,
    });
  }

  for (const aud of Array.isArray(payload.audit_logs) ? payload.audit_logs : []) {
    items.push({
      id: `aud-${aud.id}`,
      category: aud.entity_type === 'prescription' ? 'prescriptions' : aud.entity_type === 'payment' ? 'payments' : 'orders',
      title: aud.action ? aud.action.replaceAll('_', ' ') : 'System Audit',
      description: aud.summary || '',
      timestamp: aud.created_at,
    });
  }

  return items.sort(
    (a, b) => new Date(b.timestamp || 0).getTime() - new Date(a.timestamp || 0).getTime()
  );
}

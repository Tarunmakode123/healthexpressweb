export function summarizeCodReconciliation(records = []) {
  const summary = {
    pendingAmount: 0,
    pendingCount: 0,
    settledAmount: 0,
    settledCount: 0,
    disputedAmount: 0,
    disputedCount: 0,
    totalAmount: 0
  };

  if (!Array.isArray(records)) return summary;

  for (const row of records) {
    const amt = Number(row?.amount || 0);
    summary.totalAmount += amt;
    if (row?.reconciliation_status === 'SETTLED_WITH_ADMIN') {
      summary.settledAmount += amt;
      summary.settledCount += 1;
    } else if (row?.reconciliation_status === 'DISPUTED') {
      summary.disputedAmount += amt;
      summary.disputedCount += 1;
    } else {
      summary.pendingAmount += amt;
      summary.pendingCount += 1;
    }
  }

  return summary;
}

export function groupPendingCodByPhlebotomist(records = []) {
  if (!Array.isArray(records)) return [];
  const map = new Map();

  for (const row of records) {
    if (row?.reconciliation_status !== 'COLLECTED_BY_PHLEBOTOMIST') continue;
    const key = row.phlebotomist_id || 'unassigned';
    const name = row.phlebotomists?.full_name || 'Phlebotomist';
    const phone = row.phlebotomists?.phone_e164 || '';
    const existing = map.get(key) || {
      phlebotomistId: key,
      name,
      phone,
      pendingAmount: 0,
      count: 0
    };
    existing.pendingAmount += Number(row.amount || 0);
    existing.count += 1;
    map.set(key, existing);
  }

  return Array.from(map.values()).sort((a, b) => b.pendingAmount - a.pendingAmount);
}

export function formatCodMethodLabel(method) {
  return String(method || '').toUpperCase() === 'UPI_QR' ? 'UPI / QR at Doorstep' : 'Cash Collected';
}

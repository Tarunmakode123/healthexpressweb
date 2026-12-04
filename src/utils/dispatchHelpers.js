/**
 * Pure helper functions for Admin Dispatch & Phlebotomist queue management.
 */

export const DISPATCH_TABS = {
  PENDING: 'pending',
  ACTIVE: 'active',
  COMPLETED: 'completed',
  ALL: 'all',
};

const ACTIVE_STATUSES = new Set([
  'ASSIGNED',
  'ACCEPTED',
  'EN_ROUTE',
  'ARRIVED',
  'IN_PROGRESS',
  'OTP_VERIFIED',
  'SAMPLE_COLLECTED',
  'HANDED_OVER',
]);

const COMPLETED_STATUSES = new Set([
  'LAB_RECEIVED',
  'COMPLETED',
  'CANCELLED',
  'FAILED',
]);

/**
 * Normalizes and categorizes a collection job status into 'pending' | 'active' | 'completed'.
 */
export function classifyDispatchJobBucket(status = '') {
  const upper = String(status || '').toUpperCase();
  if (!upper || upper === 'PENDING_ASSIGNMENT' || upper === 'REASSIGNMENT_REQUIRED') {
    return DISPATCH_TABS.PENDING;
  }
  if (COMPLETED_STATUSES.has(upper)) {
    return DISPATCH_TABS.COMPLETED;
  }
  if (ACTIVE_STATUSES.has(upper)) {
    return DISPATCH_TABS.ACTIVE;
  }
  return DISPATCH_TABS.PENDING;
}

/**
 * Filters collection jobs by dispatch tab and optional search query.
 */
export function filterDispatchJobs(jobs = [], tab = DISPATCH_TABS.PENDING, search = '') {
  if (!Array.isArray(jobs)) return [];
  const q = String(search || '').trim().toLowerCase();

  return jobs.filter((job) => {
    if (tab && tab !== DISPATCH_TABS.ALL) {
      if (classifyDispatchJobBucket(job.status) !== tab) return false;
    }
    if (!q) return true;
    const haystack = [
      job.job_code,
      job.order?.order_code,
      job.patient?.full_name,
      job.patient?.phone,
      job.phlebotomist?.full_name,
      job.city,
      job.special_instructions,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });
}

/**
 * Returns true if a phlebotomist is active and eligible for assignment.
 */
export function isPhlebotomistAssignable(phleb) {
  if (!phleb || phleb.is_active === false) return false;
  const status = String(phleb.availability_status || '').toUpperCase();
  return status === 'AVAILABLE' || status === 'BUSY';
}

/**
 * Computes summary counts for the Admin Dispatch header.
 */
export function summarizeDispatchState(jobs = [], phlebotomists = []) {
  const counts = {
    pending: 0,
    active: 0,
    completed: 0,
    onlinePhlebs: 0,
    totalPhlebs: Array.isArray(phlebotomists) ? phlebotomists.length : 0,
  };

  for (const job of Array.isArray(jobs) ? jobs : []) {
    const bucket = classifyDispatchJobBucket(job.status);
    if (bucket === DISPATCH_TABS.PENDING) counts.pending += 1;
    else if (bucket === DISPATCH_TABS.ACTIVE) counts.active += 1;
    else if (bucket === DISPATCH_TABS.COMPLETED) counts.completed += 1;
  }

  for (const p of Array.isArray(phlebotomists) ? phlebotomists : []) {
    if (isPhlebotomistAssignable(p)) counts.onlinePhlebs += 1;
  }

  return counts;
}

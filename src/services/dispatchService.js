import { supabase, isSupabaseConfigured } from '../lib/supabase.js';
import {
  DISPATCH_TABS,
  classifyDispatchJobBucket,
  filterDispatchJobs,
  isPhlebotomistAssignable,
  summarizeDispatchState,
} from '../utils/dispatchHelpers.js';

export {
  DISPATCH_TABS,
  classifyDispatchJobBucket,
  filterDispatchJobs,
  isPhlebotomistAssignable,
  summarizeDispatchState,
};

/**
 * Fetches all collection jobs (joined with order, patient, and phlebotomist),
 * all phlebotomists, and any eligible orders that do not yet have a collection_jobs row.
 */
export async function fetchAdminDispatchData() {
  if (!isSupabaseConfigured) {
    return { jobs: [], phlebotomists: [], unqueuedOrders: [] };
  }

  const [jobsRes, phlebsRes, ordersRes] = await Promise.all([
    supabase
      .from('collection_jobs')
      .select(`
        *,
        order:orders(id, order_code, order_status, payment_status, payment_method, total_amount, delivery_address, scheduled_date, scheduled_slot),
        patient:patients(id, full_name, phone, city),
        phlebotomist:phlebotomists(id, employee_code, full_name, phone, availability_status, city)
      `)
      .order('created_at', { ascending: false })
      .limit(200),
    supabase
      .from('phlebotomists')
      .select('id, employee_code, full_name, phone, city, availability_status, is_active, max_concurrent_jobs')
      .order('full_name', { ascending: true }),
    supabase
      .from('orders')
      .select('id, order_code, patient_id, order_status, payment_status, payment_method, total_amount, delivery_address, scheduled_date, scheduled_slot, created_at')
      .in('order_status', ['PENDING', 'CONFIRMED'])
      .order('created_at', { ascending: false })
      .limit(100),
  ]);

  if (jobsRes.error) throw jobsRes.error;
  if (phlebsRes.error) throw phlebsRes.error;

  const jobs = jobsRes.data || [];
  const jobOrderIds = new Set(jobs.map((j) => j.order_id));
  const unqueuedOrders = (ordersRes.data || []).filter((o) => !jobOrderIds.has(o.id));

  return {
    jobs,
    phlebotomists: phlebsRes.data || [],
    unqueuedOrders,
  };
}

/**
 * Syncs any orders missing a collection_jobs row into the dispatch queue.
 */
export async function syncMissingCollectionJobs() {
  if (!isSupabaseConfigured) return 0;
  const { data, error } = await supabase.rpc('admin_sync_missing_collection_jobs');
  if (error) throw error;
  return Number(data || 0);
}

/**
 * Creates a collection job for a single order (if not already created).
 */
export async function createJobForOrder(orderId, priority = 'NORMAL') {
  if (!isSupabaseConfigured) throw new Error('Supabase not configured');
  const { data, error } = await supabase.rpc('create_collection_job_for_order', {
    p_order_id: orderId,
    p_priority: priority,
  });
  if (error) throw error;
  return data;
}

/**
 * Assigns or reassigns a phlebotomist to a collection job via Phase 1 RPC.
 */
export async function assignPhlebotomistToJob({ jobId, phlebotomistId, reason = null }) {
  if (!isSupabaseConfigured) throw new Error('Supabase not configured');
  const { data, error } = await supabase.rpc('assign_phlebotomist_to_job', {
    p_job_id: jobId,
    p_phlebotomist_id: phlebotomistId,
    p_reason: reason,
  });
  if (error) throw error;
  return data;
}

/**
 * Subscribes to realtime updates on collection_jobs and phlebotomists for the Admin Dispatch tab.
 */
export function subscribeAdminDispatch(onUpdate) {
  if (!isSupabaseConfigured || typeof onUpdate !== 'function') return null;

  return supabase
    .channel('admin-dispatch-live')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'collection_jobs' },
      () => onUpdate()
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'phlebotomists' },
      () => onUpdate()
    )
    .subscribe();
}

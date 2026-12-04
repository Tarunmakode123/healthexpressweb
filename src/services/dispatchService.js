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

  const [jobsRes, phlebsRes, ordersRes, patientsRes] = await Promise.all([
    supabase
      .from('collection_jobs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(200),
    supabase
      .from('phlebotomists')
      .select('*')
      .order('full_name', { ascending: true }),
    supabase
      .from('orders')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(200),
    supabase
      .from('patients')
      .select('*')
      .limit(500),
  ]);

  if (jobsRes.error) throw jobsRes.error;
  if (phlebsRes.error) throw phlebsRes.error;

  const phlebs = phlebsRes.data || [];
  const orders = ordersRes.data || [];
  const patients = patientsRes.data || [];

  const phlebMap = new Map(phlebs.map((p) => [p.id, p]));
  const orderMap = new Map(orders.map((o) => [o.id, o]));
  const patientMap = new Map(patients.map((pt) => [pt.id, pt]));

  const jobs = (jobsRes.data || []).map((job) => ({
    ...job,
    order: job.order_id ? orderMap.get(job.order_id) || null : null,
    patient: job.patient_id ? patientMap.get(job.patient_id) || null : null,
    phlebotomist: job.phlebotomist_id ? phlebMap.get(job.phlebotomist_id) || null : null,
  }));

  const jobOrderIds = new Set(jobs.map((j) => j.order_id));
  const unqueuedOrders = orders.filter(
    (o) =>
      ['PENDING', 'CONFIRMED'].includes(String(o.order_status || '').toUpperCase()) &&
      !jobOrderIds.has(o.id)
  );

  return {
    jobs,
    phlebotomists: phlebs,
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

/**
 * Admin: creates a new phlebotomist login + profile via Supabase Edge Function.
 */
export async function createAdminPhlebotomist(payload) {
  if (!isSupabaseConfigured) throw new Error('Supabase not configured');
  const { data, error } = await supabase.functions.invoke('admin-create-phlebotomist', {
    body: payload,
  });

  if (error) {
    let detailedMessage = error.message || 'Could not reach admin-create-phlebotomist Edge Function.';
    try {
      if (error.context && typeof error.context.json === 'function') {
        const errBody = await error.context.json();
        if (errBody?.error) {
          detailedMessage = errBody.error;
        }
      }
    } catch {
      // Keep fallback message
    }
    throw new Error(detailedMessage);
  }
  if (data?.error) {
    throw new Error(data.error);
  }
  if (!data?.phlebotomist) {
    throw new Error('Unexpected response from server while creating phlebotomist.');
  }
  return data.phlebotomist;
}

/**
 * Admin: updates an existing phlebotomist's details.
 */
export async function updateAdminPhlebotomist(phlebotomistId, updates) {
  if (!isSupabaseConfigured) throw new Error('Supabase not configured');
  const { data, error } = await supabase
    .from('phlebotomists')
    .update({
      full_name: updates.fullName,
      phone: updates.phone,
      email: updates.email,
      active_city: updates.activeCity,
      vehicle_type: updates.vehicleType,
      vehicle_number: updates.vehicleNumber || null,
      max_active_jobs: Number(updates.maxActiveJobs) || 5,
      is_active: updates.isActive !== undefined ? Boolean(updates.isActive) : true,
      notes: updates.notes || null,
    })
    .eq('id', phlebotomistId)
    .select('*')
    .single();
  if (error) throw error;
  return data;
}

/**
 * Admin: toggles active/inactive status of a phlebotomist.
 */
export async function togglePhlebotomistActive(phlebotomistId, nextActive) {
  if (!isSupabaseConfigured) throw new Error('Supabase not configured');
  const { error } = await supabase
    .from('phlebotomists')
    .update({ is_active: Boolean(nextActive) })
    .eq('id', phlebotomistId);
  if (error) throw error;
}

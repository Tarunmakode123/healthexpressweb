import { supabase, isSupabaseConfigured } from '../lib/supabase.js';

export async function recordPhlebotomistCodCollection({
  jobId,
  collectionMethod = 'CASH',
  upiReference = '',
  notes = ''
}) {
  if (!isSupabaseConfigured || !supabase) {
    return { success: false, error: 'Database unavailable.' };
  }

  try {
    const { data, error } = await supabase.rpc('phlebotomist_record_cod_collection', {
      p_job_id: jobId,
      p_collection_method: collectionMethod,
      p_upi_reference: upiReference || null,
      p_notes: notes || null
    });
    if (error) return { success: false, error: error.message };
    return { success: true, ...(data || {}) };
  } catch (err) {
    return { success: false, error: err.message || 'Could not record COD collection.' };
  }
}

export async function fetchAdminCodCollections(statusFilter = 'ALL') {
  if (!isSupabaseConfigured || !supabase) {
    return { success: true, records: [] };
  }

  try {
    let query = supabase
      .from('cod_collections')
      .select(`
        *,
        phlebotomists:phlebotomist_id (id, full_name, phone_e164, employee_code),
        orders:order_id (id, order_code, customer_name, customer_phone)
      `)
      .order('collected_at', { ascending: false })
      .limit(250);

    if (statusFilter && statusFilter !== 'ALL') {
      query = query.eq('reconciliation_status', statusFilter);
    }

    const { data, error } = await query;
    if (error) return { success: false, error: error.message, records: [] };
    return { success: true, records: data || [] };
  } catch (err) {
    return { success: false, error: err.message, records: [] };
  }
}

export async function reconcileAdminCodCollection({
  collectionId,
  status,
  settlementReference = '',
  notes = ''
}) {
  if (!isSupabaseConfigured || !supabase) {
    return { success: false, error: 'Database unavailable.' };
  }

  try {
    const { data, error } = await supabase.rpc('admin_reconcile_cod_collection', {
      p_collection_id: collectionId,
      p_status: status,
      p_settlement_reference: settlementReference || null,
      p_notes: notes || null
    });
    if (error) return { success: false, error: error.message };
    return { success: true, ...(data || {}) };
  } catch (err) {
    return { success: false, error: err.message || 'Could not update reconciliation status.' };
  }
}

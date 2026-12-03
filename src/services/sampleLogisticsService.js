import { supabase, isSupabaseConfigured } from '../lib/supabase.js';

export const SAMPLE_TYPES = [
  { value: 'Blood', label: 'Whole Blood / Serum' },
  { value: 'Urine', label: 'Urine Sample' },
  { value: 'Swab', label: 'Nasopharyngeal / Swab' },
  { value: 'Stool', label: 'Stool Sample' },
  { value: 'Other', label: 'Other Specimen' }
];

export const SAMPLE_TUBE_TYPES = [
  { value: 'EDTA (Lavender)', label: 'EDTA (Lavender Top)' },
  { value: 'SST (Yellow/Gold)', label: 'SST Gel (Yellow/Gold)' },
  { value: 'Fluoride (Grey)', label: 'Sodium Fluoride (Grey)' },
  { value: 'Citrate (Blue)', label: 'Sodium Citrate (Blue)' },
  { value: 'Sterile Container', label: 'Sterile Container' }
];

export function normalizeSampleBarcode(rawBarcode) {
  const cleaned = String(rawBarcode || '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '');
  if (!/^[A-Z0-9-]{4,40}$/.test(cleaned)) {
    return { isValid: false, barcode: cleaned, error: 'Barcode must be 4-40 letters, numbers, or hyphens.' };
  }
  return { isValid: true, barcode: cleaned, error: null };
}

export function getSampleStatusMeta(status) {
  const map = {
    PENDING: { label: 'Pending', badge: 'bg-slate-100 text-slate-700' },
    COLLECTED: { label: 'Collected', badge: 'bg-teal-100 text-teal-800' },
    RECEIVED: { label: 'Received at Lab', badge: 'bg-blue-100 text-blue-800' },
    PROCESSED: { label: 'Processed', badge: 'bg-emerald-100 text-emerald-800' },
    REJECTED: { label: 'Rejected (Recollection)', badge: 'bg-rose-100 text-rose-800' }
  };
  return map[status] || { label: status || 'Unknown', badge: 'bg-slate-100 text-slate-700' };
}

export async function fetchJobSamples(collectionJobId) {
  if (!collectionJobId || !isSupabaseConfigured || !supabase) return [];
  const { data, error } = await supabase
    .from('samples')
    .select('id, collection_job_id, barcode, sample_type, tube_type, status, collected_at, rejection_reason')
    .eq('collection_job_id', collectionJobId)
    .order('created_at', { ascending: true });
  if (error) return [];
  return data || [];
}

export async function registerCollectedSample({ collectionJobId, barcode, sampleType, tubeType = null }) {
  const normalized = normalizeSampleBarcode(barcode);
  if (!normalized.isValid) {
    throw new Error(normalized.error);
  }
  const { data, error } = await supabase.rpc('register_collected_sample', {
    p_collection_job_id: collectionJobId,
    p_barcode: normalized.barcode,
    p_sample_type: sampleType,
    p_tube_type: tubeType || null
  });
  if (error) throw error;
  return data;
}

export async function fetchPatientOrderSamples(orderId) {
  if (!orderId || !isSupabaseConfigured || !supabase) return [];
  const { data, error } = await supabase.rpc('get_patient_order_samples', {
    p_order_id: orderId
  });
  if (error || !Array.isArray(data)) return [];
  return data;
}

export async function fetchAdminSampleAudit(searchTerm = '') {
  if (!isSupabaseConfigured || !supabase) return [];
  const { data, error } = await supabase.rpc('get_admin_sample_audit', {
    p_search: searchTerm || null
  });
  if (error) throw error;
  return Array.isArray(data) ? data : [];
}

export async function acknowledgeLabHandover({ sampleId, decision, rejectionReason = null }) {
  const { data, error } = await supabase.rpc('acknowledge_lab_handover', {
    p_sample_id: sampleId,
    p_decision: decision,
    p_rejection_reason: rejectionReason
  });
  if (error) throw error;
  return data;
}

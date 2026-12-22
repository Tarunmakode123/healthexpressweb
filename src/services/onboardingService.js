import { supabase, isSupabaseConfigured } from '../lib/supabase.js';

const PARTNER_DOCS_BUCKET = 'partner-documents';
const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);
const MAX_DOC_BYTES = 5 * 1024 * 1024; // 5 MB

export async function uploadPartnerDocument(file, userId, docKey = 'doc') {
  if (!file) return { success: false, error: 'No file selected.' };
  if (!userId) return { success: false, error: 'Please sign in before uploading verification documents.' };
  if (!isSupabaseConfigured || !supabase) return { success: false, error: 'Supabase is not configured.' };

  if (!ALLOWED_MIME_TYPES.has(file.type)) {
    return { success: false, error: 'Only PDF, JPG, PNG, or WEBP files are allowed.' };
  }
  if (file.size > MAX_DOC_BYTES) {
    return { success: false, error: 'File size must be under 5 MB.' };
  }

  const ext = (file.name.split('.').pop() || 'pdf').toLowerCase().replace(/[^a-z0-9]/g, '') || 'pdf';
  const safeKey = String(docKey).replace(/[^a-z0-9_-]/gi, '_');
  const path = `${userId}/${safeKey}_${Date.now()}.${ext}`;

  try {
    const { error } = await supabase.storage.from(PARTNER_DOCS_BUCKET).upload(path, file, {
      cacheControl: '3600',
      upsert: false,
      contentType: file.type,
    });
    if (error) return { success: false, error: error.message };
    return { success: true, path };
  } catch (err) {
    return { success: false, error: err.message || 'Document upload failed.' };
  }
}

export async function getPartnerDocumentSignedUrl(filePath) {
  if (!filePath || !isSupabaseConfigured || !supabase) {
    return { success: false, error: 'Document path unavailable.' };
  }
  try {
    const { data, error } = await supabase.storage
      .from(PARTNER_DOCS_BUCKET)
      .createSignedUrl(filePath, 600);
    if (error) return { success: false, error: error.message };
    return { success: true, url: data?.signedUrl || '' };
  } catch (err) {
    return { success: false, error: err.message || 'Could not generate signed URL.' };
  }
}

export async function submitDriverApplication(payload) {
  if (!isSupabaseConfigured || !supabase) {
    return { success: false, error: 'Supabase connection is not configured.' };
  }
  try {
    const pincodes = Array.isArray(payload.pincodes)
      ? payload.pincodes
      : String(payload.pincodes || '')
          .split(',')
          .map((p) => p.trim())
          .filter((p) => /^\d{6}$/.test(p));

    const row = {
      applicant_user_id: payload.applicant_user_id || null,
      full_name: String(payload.full_name || '').trim(),
      phone_e164: String(payload.phone_e164 || '').trim(),
      email: String(payload.email || '').trim().toLowerCase(),
      city: String(payload.city || '').trim(),
      pincodes,
      qualification: String(payload.qualification || 'DMLT').trim(),
      experience_years: Math.max(0, Number.parseInt(payload.experience_years || '0', 10) || 0),
      vehicle_type: payload.vehicle_type || 'TWO_WHEELER',
      vehicle_number: String(payload.vehicle_number || '').trim() || null,
      doc_paths: payload.doc_paths || {},
      notes: String(payload.notes || '').trim() || null,
      status: 'PENDING',
    };

    const { error } = await supabase.from('driver_applications').insert([row]);
    if (error) return { success: false, error: error.message };
    return { success: true };
  } catch (err) {
    return { success: false, error: err.message || 'Failed to submit driver application.' };
  }
}

export async function fetchMyDriverApplications(userId) {
  if (!userId || !isSupabaseConfigured || !supabase) return { success: true, applications: [] };
  try {
    const { data, error } = await supabase
      .from('driver_applications')
      .select('*')
      .eq('applicant_user_id', userId)
      .order('created_at', { ascending: false });
    if (error) return { success: false, error: error.message, applications: [] };
    return { success: true, applications: data || [] };
  } catch (err) {
    return { success: false, error: err.message, applications: [] };
  }
}

export async function submitVendorApplication(payload) {
  if (!isSupabaseConfigured || !supabase) {
    return { success: false, error: 'Supabase connection is not configured.' };
  }
  try {
    const row = {
      applicant_user_id: payload.applicant_user_id || null,
      business_name: String(payload.business_name || '').trim(),
      vendor_type: payload.vendor_type || 'DIAGNOSTIC_LAB',
      contact_name: String(payload.contact_name || '').trim(),
      phone_e164: String(payload.phone_e164 || '').trim(),
      email: String(payload.email || '').trim().toLowerCase(),
      city: String(payload.city || '').trim(),
      accreditation: String(payload.accreditation || 'NABL Accredited').trim(),
      collection_model: payload.collection_model || 'HYBRID',
      doc_paths: payload.doc_paths || {},
      notes: String(payload.notes || '').trim() || null,
      status: 'PENDING',
    };

    const { error } = await supabase.from('vendor_applications').insert([row]);
    if (error) return { success: false, error: error.message };
    return { success: true };
  } catch (err) {
    return { success: false, error: err.message || 'Failed to submit partner application.' };
  }
}

export async function fetchAdminDriverApplications(status = 'ALL') {
  if (!isSupabaseConfigured || !supabase) return { success: false, applications: [] };
  try {
    let query = supabase
      .from('driver_applications')
      .select('*')
      .order('created_at', { ascending: false });
    if (status && status !== 'ALL') {
      query = query.eq('status', status);
    }
    const { data, error } = await query;
    if (error) {
      const migrationPending = error.code === '42P01' || (error.message || '').includes('driver_applications');
      return {
        success: false,
        migrationPending,
        error: migrationPending
          ? 'Phase 2 SQL migration (20261219_phase2_onboarding_and_approvals.sql) has not been executed yet.'
          : error.message,
        applications: [],
      };
    }
    return { success: true, applications: data || [] };
  } catch (err) {
    return { success: false, error: err.message, applications: [] };
  }
}

export async function fetchAdminVendorApplications(status = 'ALL') {
  if (!isSupabaseConfigured || !supabase) return { success: false, applications: [] };
  try {
    let query = supabase
      .from('vendor_applications')
      .select('*')
      .order('created_at', { ascending: false });
    if (status && status !== 'ALL') {
      query = query.eq('status', status);
    }
    const { data, error } = await query;
    if (error) {
      const migrationPending = error.code === '42P01' || (error.message || '').includes('vendor_applications');
      return {
        success: false,
        migrationPending,
        error: migrationPending
          ? 'Phase 2 SQL migration (20261219_phase2_onboarding_and_approvals.sql) has not been executed yet.'
          : error.message,
        applications: [],
      };
    }
    return { success: true, applications: data || [] };
  } catch (err) {
    return { success: false, error: err.message, applications: [] };
  }
}

export async function reviewDriverApplication({ applicationId, decision, rejectionReason = null }) {
  if (!isSupabaseConfigured || !supabase) return { success: false, error: 'Supabase not configured.' };
  try {
    const { data, error } = await supabase.rpc('review_driver_application', {
      p_application_id: applicationId,
      p_decision: decision,
      p_rejection_reason: rejectionReason || null,
    });
    if (error) return { success: false, error: error.message };
    return { success: true, data };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

export async function reviewVendorApplication({ applicationId, decision, rejectionReason = null }) {
  if (!isSupabaseConfigured || !supabase) return { success: false, error: 'Supabase not configured.' };
  try {
    const { data, error } = await supabase.rpc('review_vendor_application', {
      p_application_id: applicationId,
      p_decision: decision,
      p_rejection_reason: rejectionReason || null,
    });
    if (error) return { success: false, error: error.message };
    return { success: true, data };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

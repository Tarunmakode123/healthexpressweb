import { supabase, isSupabaseConfigured } from '../lib/supabase.js';
import { calculateQuoteTotal } from '../utils/prescriptionQuoteHelpers.js';

export async function searchServicesForQuote(searchTerm = '') {
  if (!isSupabaseConfigured || !supabase) {
    return { success: true, services: [] };
  }

  try {
    let query = supabase
      .from('services')
      .select('id, service_code, slug, service_name, category_id, category_name, mrp, selling_price, active')
      .eq('active', true)
      .order('service_name', { ascending: true })
      .limit(25);

    const trimmed = String(searchTerm || '').trim();
    if (trimmed) {
      query = query.or(`service_name.ilike.%${trimmed}%,service_code.ilike.%${trimmed}%`);
    }

    const { data, error } = await query;
    if (error) return { success: false, error: error.message, services: [] };

    const mapped = (data || []).map((row) => ({
      id: row.id,
      code: row.service_code || '',
      slug: row.slug || '',
      name: row.service_name || 'Diagnostic Service',
      category: row.category_name || row.category_id || 'lab',
      price: Number(row.mrp ?? row.selling_price ?? 0),
      discount_price: Number(row.selling_price ?? row.mrp ?? 0),
      is_active: row.active
    }));
    return { success: true, services: mapped };
  } catch (err) {
    return { success: false, error: err.message, services: [] };
  }
}

export async function createPrescriptionQuote({ enquiryId, items, notes = '' }) {
  if (!isSupabaseConfigured || !supabase) {
    return { success: false, error: 'Database unavailable.' };
  }

  try {
    const totalAmount = calculateQuoteTotal(items);
    const { data, error } = await supabase.rpc('admin_create_prescription_quote', {
      p_enquiry_id: enquiryId,
      p_items: items,
      p_total_amount: totalAmount,
      p_notes: notes || null
    });

    if (error) return { success: false, error: error.message };
    return { success: true, ...(data || {}), total_amount: totalAmount };
  } catch (err) {
    return { success: false, error: err.message || 'Could not create quote.' };
  }
}

export async function fetchAdminPrescriptionQuotes() {
  if (!isSupabaseConfigured || !supabase) {
    return { success: true, quotes: [] };
  }

  try {
    const { data, error } = await supabase
      .from('prescription_quotes')
      .select('*')
      .in('status', ['SENT', 'OPENED', 'CONVERTED'])
      .order('created_at', { ascending: false })
      .limit(200);

    if (error) return { success: false, error: error.message, quotes: [] };
    return { success: true, quotes: data || [] };
  } catch (err) {
    return { success: false, error: err.message, quotes: [] };
  }
}

export async function fetchUserPrescriptionQuotes() {
  if (!isSupabaseConfigured || !supabase) {
    return { success: true, quotes: [] };
  }

  try {
    const { data, error } = await supabase
      .from('prescription_quotes')
      .select('*')
      .in('status', ['SENT', 'OPENED'])
      .order('created_at', { ascending: false });

    if (error) return { success: false, error: error.message, quotes: [] };
    return { success: true, quotes: data || [] };
  } catch (err) {
    return { success: false, error: err.message, quotes: [] };
  }
}

export async function markPrescriptionQuoteStatus(quoteId, status) {
  if (!isSupabaseConfigured || !supabase || !quoteId) return { success: false };
  try {
    const { error } = await supabase
      .from('prescription_quotes')
      .update({ status, updated_at: new Date().toISOString() })
      .eq('id', quoteId);
    return { success: !error, error: error?.message };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

export async function extractPrescriptionRecommendations({ enquiryId, filePath, fileType, fileName } = {}) {
  if (!isSupabaseConfigured || !supabase) {
    return { success: false, error: 'Database unavailable.' };
  }
  try {
    const { data, error } = await supabase.functions.invoke('extract-prescription-tests', {
      body: {
        enquiryId: enquiryId || null,
        filePath: filePath || null,
        fileType: fileType || null,
        fileName: fileName || null
      }
    });

    if (error) {
      return { success: false, error: error.message || 'Could not extract tests from prescription.' };
    }
    if (!data || data.success === false) {
      return { success: false, error: data?.error || 'Could not extract tests from prescription.' };
    }
    return data;
  } catch (err) {
    return { success: false, error: err.message || 'Prescription extraction failed.' };
  }
}

export async function getPrescriptionPreviewUrl(filePath) {
  if (!isSupabaseConfigured || !supabase || !filePath) return null;
  try {
    const { data, error } = await supabase.storage
      .from('prescriptions')
      .createSignedUrl(filePath, 600);
    if (error) return null;
    return data?.signedUrl || null;
  } catch {
    return null;
  }
}

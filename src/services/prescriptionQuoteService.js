import { supabase, isSupabaseConfigured } from '../lib/supabase.js';
import { calculateQuoteTotal } from '../utils/prescriptionQuoteHelpers.js';

export async function searchServicesForQuote(searchTerm = '') {
  if (!isSupabaseConfigured || !supabase) {
    return { success: true, services: [] };
  }

  try {
    let query = supabase
      .from('services')
      .select('id, code, slug, name, category, price, discount_price, is_active')
      .eq('is_active', true)
      .order('name', { ascending: true })
      .limit(20);

    const trimmed = String(searchTerm || '').trim();
    if (trimmed) {
      query = query.or(`name.ilike.%${trimmed}%,code.ilike.%${trimmed}%`);
    }

    const { data, error } = await query;
    if (error) return { success: false, error: error.message, services: [] };
    return { success: true, services: data || [] };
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

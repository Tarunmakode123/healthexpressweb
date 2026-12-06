import { supabase, isSupabaseConfigured } from '../lib/supabase.js';

export async function rescheduleOrderSlot({
  orderId,
  newDate,
  newSlot,
  reason = ''
}) {
  if (!isSupabaseConfigured || !supabase) {
    return { success: false, error: 'Database connection unavailable.' };
  }

  try {
    const { data, error } = await supabase.rpc('reschedule_order_slot', {
      p_order_id: orderId,
      p_new_date: newDate,
      p_new_slot: newSlot,
      p_reason: reason || null
    });

    if (error) {
      return { success: false, error: error.message };
    }
    return { success: true, ...(data || {}) };
  } catch (err) {
    return { success: false, error: err.message || 'Could not reschedule booking.' };
  }
}

import { supabase, isSupabaseConfigured } from '../lib/supabase.js';

export async function removeOrderItem({ orderId, itemIndex, reason = '' }) {
  if (!isSupabaseConfigured || !supabase) {
    return { success: false, error: 'Database unavailable.' };
  }
  try {
    const { data, error } = await supabase.rpc('adjust_order_items', {
      p_order_id: orderId,
      p_action: 'REMOVE_ITEM',
      p_item_index: itemIndex,
      p_new_item: null,
      p_reason: reason || null
    });
    if (error) return { success: false, error: error.message };
    return { success: true, ...(data || {}) };
  } catch (err) {
    return { success: false, error: err.message || 'Could not remove item.' };
  }
}

export async function addOrderItem({ orderId, newItem, reason = '' }) {
  if (!isSupabaseConfigured || !supabase) {
    return { success: false, error: 'Database unavailable.' };
  }
  try {
    const { data, error } = await supabase.rpc('adjust_order_items', {
      p_order_id: orderId,
      p_action: 'ADD_ITEM',
      p_item_index: null,
      p_new_item: newItem,
      p_reason: reason || null
    });
    if (error) return { success: false, error: error.message };
    return { success: true, ...(data || {}) };
  } catch (err) {
    return { success: false, error: err.message || 'Could not add test.' };
  }
}

import { supabase, isSupabaseConfigured } from '../lib/supabase.js';
import { isValidIndianPincode, isDefaultBengaluruPincode } from '../utils/serviceabilityHelpers.js';

export async function checkPincodeServiceability(pincode) {
  const cleanPin = String(pincode || '').trim();
  if (!isValidIndianPincode(cleanPin)) {
    return { serviceable: false, reason: 'Enter a valid 6-digit pincode.' };
  }

  if (!isSupabaseConfigured || !supabase) {
    return isDefaultBengaluruPincode(cleanPin)
      ? { serviceable: true, pincode: cleanPin, city: 'Bengaluru', area_name: 'Bengaluru Service Zone' }
      : { serviceable: false, pincode: cleanPin, reason: 'Currently serving Bengaluru (560xxx) pincodes.' };
  }

  try {
    const { data, error } = await supabase.rpc('check_pincode_serviceability', {
      p_pincode: cleanPin
    });
    if (error || !data) {
      return isDefaultBengaluruPincode(cleanPin)
        ? { serviceable: true, pincode: cleanPin, city: 'Bengaluru', area_name: 'Bengaluru Service Zone' }
        : { serviceable: false, pincode: cleanPin, reason: 'Could not verify pincode serviceability.' };
    }
    return data;
  } catch {
    return isDefaultBengaluruPincode(cleanPin)
      ? { serviceable: true, pincode: cleanPin, city: 'Bengaluru', area_name: 'Bengaluru Service Zone' }
      : { serviceable: false, pincode: cleanPin, reason: 'Could not verify pincode serviceability.' };
  }
}

export async function fetchSlotAvailability(scheduledDate) {
  const cleanDate = String(scheduledDate || '').trim();
  if (!cleanDate || !isSupabaseConfigured || !supabase) {
    return { scheduled_date: cleanDate, max_bookings_per_slot: 12, booked_counts: {} };
  }

  try {
    const { data, error } = await supabase.rpc('get_slot_availability', {
      p_scheduled_date: cleanDate
    });
    if (error || !data) {
      return { scheduled_date: cleanDate, max_bookings_per_slot: 12, booked_counts: {} };
    }
    return data;
  } catch {
    return { scheduled_date: cleanDate, max_bookings_per_slot: 12, booked_counts: {} };
  }
}

export async function fetchAdminServiceabilityConfig() {
  if (!isSupabaseConfigured || !supabase) {
    return {
      success: true,
      settings: { strict_pincode_check: false, max_bookings_per_slot: 12 },
      pincodes: []
    };
  }

  try {
    const [{ data: settingsData }, { data: pincodesData, error: pinError }] = await Promise.all([
      supabase.from('slot_capacity_settings').select('*').eq('id', 1).maybeSingle(),
      supabase.from('serviceable_pincodes').select('*').order('pincode', { ascending: true })
    ]);

    if (pinError) {
      return { success: false, error: pinError.message, settings: null, pincodes: [] };
    }

    return {
      success: true,
      settings: settingsData || { strict_pincode_check: false, max_bookings_per_slot: 12 },
      pincodes: pincodesData || []
    };
  } catch (err) {
    return { success: false, error: err.message, settings: null, pincodes: [] };
  }
}

export async function updateSlotCapacitySettings({ strictPincodeCheck, maxBookingsPerSlot }) {
  if (!isSupabaseConfigured || !supabase) {
    return { success: false, error: 'Database unavailable.' };
  }

  try {
    const { data, error } = await supabase
      .from('slot_capacity_settings')
      .upsert({
        id: 1,
        strict_pincode_check: Boolean(strictPincodeCheck),
        max_bookings_per_slot: Math.max(1, Number(maxBookingsPerSlot || 12)),
        updated_at: new Date().toISOString()
      })
      .select()
      .single();

    if (error) return { success: false, error: error.message };
    return { success: true, settings: data };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

export async function upsertServiceablePincode({ pincode, city = 'Bengaluru', areaName = '', isActive = true }) {
  if (!isSupabaseConfigured || !supabase) {
    return { success: false, error: 'Database unavailable.' };
  }

  const cleanPin = String(pincode || '').trim();
  if (!isValidIndianPincode(cleanPin)) {
    return { success: false, error: 'Please enter a valid 6-digit pincode.' };
  }

  try {
    const { data, error } = await supabase
      .from('serviceable_pincodes')
      .upsert({
        pincode: cleanPin,
        city: String(city || 'Bengaluru').trim(),
        area_name: areaName ? String(areaName).trim() : null,
        is_active: Boolean(isActive),
        updated_at: new Date().toISOString()
      })
      .select()
      .single();

    if (error) return { success: false, error: error.message };
    return { success: true, pincode: data };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

export async function deleteServiceablePincode(pincode) {
  if (!isSupabaseConfigured || !supabase) {
    return { success: false, error: 'Database unavailable.' };
  }
  try {
    const { error } = await supabase
      .from('serviceable_pincodes')
      .delete()
      .eq('pincode', pincode);
    if (error) return { success: false, error: error.message };
    return { success: true };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

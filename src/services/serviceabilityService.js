import { supabase, isSupabaseConfigured } from '../lib/supabase.js';
import { isValidIndianPincode, isDefaultBengaluruPincode } from '../utils/serviceabilityHelpers.js';

export function resolveCityFromPincode(pincode) {
  const cleanPin = String(pincode || '').trim();
  if (/^560\d{3}$/.test(cleanPin)) return 'Bengaluru';
  if (/^452\d{3}$/.test(cleanPin)) return 'Indore';
  if (/^(110|122|201)\d{3}$/.test(cleanPin)) return 'Delhi NCR';
  if (/^400\d{3}$/.test(cleanPin)) return 'Mumbai';
  if (/^500\d{3}$/.test(cleanPin)) return 'Hyderabad';
  if (/^600\d{3}$/.test(cleanPin)) return 'Chennai';
  if (/^700\d{3}$/.test(cleanPin)) return 'Kolkata';
  if (/^411\d{3}$/.test(cleanPin)) return 'Pune';
  return '';
}

function normalizeServiceabilityResult(raw, cleanPin) {
  const flag = Boolean(raw?.isServiceable ?? raw?.serviceable);
  const resolvedCity = raw?.city || resolveCityFromPincode(cleanPin) || '';
  const area = raw?.areaName || raw?.area_name || '';
  return {
    ...raw,
    pincode: cleanPin,
    serviceable: flag,
    isServiceable: flag,
    city: resolvedCity,
    area_name: area,
    areaName: area
  };
}

export async function checkPincodeServiceability(pincode) {
  const cleanPin = String(pincode || '').trim();
  if (!isValidIndianPincode(cleanPin)) {
    return { serviceable: false, isServiceable: false, pincode: cleanPin, city: '', reason: 'Enter a valid 6-digit pincode.' };
  }

  if (!isSupabaseConfigured || !supabase) {
    const ok = isDefaultBengaluruPincode(cleanPin);
    return normalizeServiceabilityResult(
      ok
        ? { serviceable: true, city: 'Bengaluru', area_name: 'Bengaluru Service Zone' }
        : { serviceable: false, reason: 'Currently serving Bengaluru (560xxx) pincodes.' },
      cleanPin
    );
  }

  try {
    const { data, error } = await supabase.rpc('check_pincode_serviceability', {
      p_pincode: cleanPin
    });
    if (error || !data) {
      const ok = isDefaultBengaluruPincode(cleanPin);
      return normalizeServiceabilityResult(
        ok
          ? { serviceable: true, city: 'Bengaluru', area_name: 'Bengaluru Service Zone' }
          : { serviceable: false, reason: 'Could not verify pincode serviceability.' },
        cleanPin
      );
    }
    return normalizeServiceabilityResult(data, cleanPin);
  } catch {
    const ok = isDefaultBengaluruPincode(cleanPin);
    return normalizeServiceabilityResult(
      ok
        ? { serviceable: true, city: 'Bengaluru', area_name: 'Bengaluru Service Zone' }
        : { serviceable: false, reason: 'Could not verify pincode serviceability.' },
      cleanPin
    );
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

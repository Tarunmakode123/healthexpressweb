import { supabase, isSupabaseConfigured } from '../lib/supabase.js';

export async function fetchSavedAddresses(userId) {
  if (!isSupabaseConfigured || !supabase || !userId) {
    return { success: true, addresses: [] };
  }
  try {
    const { data, error } = await supabase
      .from('patient_addresses')
      .select('*')
      .eq('user_id', userId)
      .order('is_default', { ascending: false })
      .order('created_at', { ascending: false });

    if (error) return { success: false, error: error.message, addresses: [] };
    return { success: true, addresses: data || [] };
  } catch (err) {
    return { success: false, error: err.message, addresses: [] };
  }
}

export async function savePatientAddress(userId, address) {
  if (!isSupabaseConfigured || !supabase || !userId) {
    return { success: false, error: 'Please sign in to save addresses.' };
  }

  try {
    if (address.is_default) {
      await supabase
        .from('patient_addresses')
        .update({ is_default: false })
        .eq('user_id', userId);
    }

    const payload = {
      user_id: userId,
      label: String(address.label || 'Home').trim(),
      flat_building: String(address.flat_building || '').trim(),
      street_area: String(address.street_area || '').trim(),
      landmark: address.landmark ? String(address.landmark).trim() : null,
      pincode: String(address.pincode || '').trim(),
      city: String(address.city || 'Bengaluru').trim(),
      state: address.state ? String(address.state).trim() : 'Karnataka',
      contact_person: address.contact_person ? String(address.contact_person).trim() : null,
      phone_number: address.phone_number ? String(address.phone_number).trim() : null,
      is_default: Boolean(address.is_default),
      updated_at: new Date().toISOString()
    };

    const runQuery = (row) => (
      address.id
        ? supabase.from('patient_addresses').update(row).eq('id', address.id).eq('user_id', userId).select().single()
        : supabase.from('patient_addresses').insert(row).select().single()
    );

    let { data, error } = await runQuery(payload);
    if (error && /column .* does not exist/i.test(error.message || '')) {
      const { state: _s, contact_person: _c, phone_number: _p, ...legacyPayload } = payload;
      ({ data, error } = await runQuery(legacyPayload));
    }
    if (error) return { success: false, error: error.message };
    return { success: true, address: data };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

export async function deletePatientAddress(userId, addressId) {
  if (!isSupabaseConfigured || !supabase || !userId) {
    return { success: false, error: 'Authentication required.' };
  }
  try {
    const { error } = await supabase
      .from('patient_addresses')
      .delete()
      .eq('id', addressId)
      .eq('user_id', userId);
    if (error) return { success: false, error: error.message };
    return { success: true };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

export async function fetchFamilyMembers(userId) {
  if (!isSupabaseConfigured || !supabase || !userId) {
    return { success: true, members: [] };
  }
  try {
    const { data, error } = await supabase
      .from('family_members')
      .select('*')
      .eq('user_id', userId)
      .order('is_default', { ascending: false })
      .order('created_at', { ascending: false });

    if (error) return { success: false, error: error.message, members: [] };
    return { success: true, members: data || [] };
  } catch (err) {
    return { success: false, error: err.message, members: [] };
  }
}

export async function saveFamilyMember(userId, member) {
  if (!isSupabaseConfigured || !supabase || !userId) {
    return { success: false, error: 'Please sign in to save family members.' };
  }

  try {
    if (member.is_default) {
      await supabase
        .from('family_members')
        .update({ is_default: false })
        .eq('user_id', userId);
    }

    const parsedAge = member.age !== '' && member.age !== null && member.age !== undefined
      ? Number(member.age)
      : null;

    const payload = {
      user_id: userId,
      full_name: String(member.full_name || '').trim(),
      relation: String(member.relation || 'Spouse').trim(),
      phone: member.phone ? String(member.phone).trim() : null,
      email: member.email ? String(member.email).trim() : null,
      age: Number.isFinite(parsedAge) ? parsedAge : null,
      date_of_birth: member.date_of_birth || null,
      gender: member.gender || null,
      blood_group: member.blood_group || null,
      abha_id: member.abha_id ? String(member.abha_id).trim() : null,
      emergency_contact: member.emergency_contact ? String(member.emergency_contact).trim() : null,
      can_book: member.can_book !== false,
      can_view_reports: Boolean(member.can_view_reports),
      can_manage_records: Boolean(member.can_manage_records),
      is_default: Boolean(member.is_default),
      updated_at: new Date().toISOString()
    };

    const runQuery = (row) => (
      member.id
        ? supabase.from('family_members').update(row).eq('id', member.id).eq('user_id', userId).select().single()
        : supabase.from('family_members').insert(row).select().single()
    );

    let { data, error } = await runQuery(payload);
    if (error && /column .* does not exist/i.test(error.message || '')) {
      const {
        date_of_birth: _d,
        blood_group: _b,
        abha_id: _a,
        emergency_contact: _e,
        can_book: _cb,
        can_view_reports: _cv,
        can_manage_records: _cm,
        ...legacyPayload
      } = payload;
      ({ data, error } = await runQuery(legacyPayload));
    }
    if (error) return { success: false, error: error.message };
    return { success: true, member: data };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

export async function deleteFamilyMember(userId, memberId) {
  if (!isSupabaseConfigured || !supabase || !userId) {
    return { success: false, error: 'Authentication required.' };
  }
  try {
    const { error } = await supabase
      .from('family_members')
      .delete()
      .eq('id', memberId)
      .eq('user_id', userId);
    if (error) return { success: false, error: error.message };
    return { success: true };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

import { supabase, isSupabaseConfigured } from '../lib/supabase.js';

const LOCAL_PROFILE_KEY = 'he_patient_profile_cache_v1';

function readLocalCache(userId) {
  try {
    const raw = localStorage.getItem(`${LOCAL_PROFILE_KEY}_${userId}`);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function writeLocalCache(userId, patch) {
  try {
    const prev = readLocalCache(userId);
    localStorage.setItem(`${LOCAL_PROFILE_KEY}_${userId}`, JSON.stringify({ ...prev, ...patch }));
  } catch {
    // ignore
  }
}

export function calculateAgeFromDob(dob) {
  if (!dob) return '';
  const birth = new Date(dob);
  if (Number.isNaN(birth.getTime())) return '';
  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  const m = today.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) {
    age -= 1;
  }
  return age >= 0 ? String(age) : '';
}

export const DEFAULT_PREFERENCES = {
  preferred_language: 'English',
  communication_channels: ['WhatsApp', 'SMS', 'Email'],
  notification_types: ['Booking', 'Reports', 'Reminders'],
  preferred_contact_time: 'Morning',
  report_delivery: 'Account',
  health_reminders: true,
  marketing_opt_in: false,
};

export const PURPOSE_CONSENTS = [
  {
    purpose: 'health_data_processing',
    title: 'Health Data Processing Consent',
    description: 'Allow Health Express to process diagnostic and health profile data to deliver lab services and reports.',
  },
  {
    purpose: 'document_access_permissions',
    title: 'Document Access Permissions',
    description: 'Allow authorized diagnostic partners and care managers to view uploaded prescriptions and reports when fulfilling an active booking.',
  },
  {
    purpose: 'connected_health_accounts',
    title: 'Connected Health Accounts (ABDM / ABHA)',
    description: 'Enable optional linking of ABHA ID for longitudinal medical record retrieval.',
  },
];

export async function fetchPatientProfileBundle(userId) {
  const local = readLocalCache(userId);
  const referralCode = local.referralCode || `HE${String(userId || 'USER').slice(0, 6).toUpperCase()}`;

  if (!isSupabaseConfigured || !supabase || !userId) {
    return {
      success: true,
      patient: local.patient || null,
      preferences: local.preferences || DEFAULT_PREFERENCES,
      consents: local.consents || {},
      deletionRequests: local.deletionRequests || [],
      referralInvites: local.referralInvites || [],
      referralCode,
      medicalRecords: local.medicalRecords || [],
    };
  }

  try {
    const [patientRes, consentsRes, delRes, refRes, recRes] = await Promise.all([
      supabase.from('patients').select('*').eq('user_id', userId).maybeSingle(),
      supabase.from('patient_consents').select('*').eq('user_id', userId),
      supabase.from('account_deletion_requests').select('*').eq('user_id', userId).order('created_at', { ascending: false }),
      supabase.from('referral_invites').select('*').eq('referrer_user_id', userId).order('created_at', { ascending: false }),
      supabase.from('medical_records').select('*').eq('user_id', userId).order('created_at', { ascending: false }),
    ]);

    const consentMap = {};
    if (Array.isArray(consentsRes.data)) {
      consentsRes.data.forEach((row) => {
        consentMap[row.purpose] = Boolean(row.granted);
      });
    } else if (local.consents) {
      Object.assign(consentMap, local.consents);
    }

    return {
      success: true,
      patient: patientRes.data || local.patient || null,
      preferences: { ...DEFAULT_PREFERENCES, ...(patientRes.data?.preferences || local.preferences || {}) },
      consents: consentMap,
      deletionRequests: delRes.data || local.deletionRequests || [],
      referralInvites: refRes.data || local.referralInvites || [],
      referralCode: patientRes.data?.referral_code || referralCode,
      medicalRecords: Array.isArray(recRes.data) ? recRes.data : (local.medicalRecords || []),
    };
  } catch {
    return {
      success: true,
      patient: local.patient || null,
      preferences: local.preferences || DEFAULT_PREFERENCES,
      consents: local.consents || {},
      deletionRequests: local.deletionRequests || [],
      referralInvites: local.referralInvites || [],
      referralCode,
      medicalRecords: local.medicalRecords || [],
    };
  }
}

export async function savePatientPersonalInfo(userId, payload) {
  const cleanPayload = {
    full_name: String(payload.full_name || '').trim(),
    email: String(payload.email || '').trim() || null,
    phone: String(payload.phone || '').trim() || null,
    date_of_birth: payload.date_of_birth || null,
    gender: payload.gender || null,
    gender_identity: String(payload.gender_identity || '').trim() || null,
    preferred_language: payload.preferred_language || 'English',
    blood_group: payload.blood_group || null,
    abha_id: String(payload.abha_id || '').trim() || null,
    emergency_contact: String(payload.emergency_contact || '').trim() || null,
    avatar_url: payload.avatar_url || null,
  };

  writeLocalCache(userId, { patient: { ...(readLocalCache(userId).patient || {}), ...cleanPayload } });

  if (!isSupabaseConfigured || !supabase || !userId) {
    return { success: true };
  }

  try {
    const { data: existing } = await supabase
      .from('patients')
      .select('id')
      .eq('user_id', userId)
      .maybeSingle();

    if (existing?.id) {
      const { error } = await supabase
        .from('patients')
        .update({ ...cleanPayload, updated_at: new Date().toISOString() })
        .eq('id', existing.id);
      if (error) return { success: false, error: error.message };
    } else {
      const { error } = await supabase
        .from('patients')
        .insert([{ user_id: userId, ...cleanPayload }]);
      if (error) return { success: false, error: error.message };
    }
    return { success: true };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

export async function saveMemberHealthProfile(userId, familyMemberId, healthProfile) {
  if (!familyMemberId) {
    const prev = readLocalCache(userId).patient || {};
    writeLocalCache(userId, { patient: { ...prev, health_profile: healthProfile } });
    if (!isSupabaseConfigured || !supabase || !userId) return { success: true };

    try {
      const { error } = await supabase
        .from('patients')
        .update({ health_profile: healthProfile, updated_at: new Date().toISOString() })
        .eq('user_id', userId);
      if (error) return { success: false, error: error.message };
      return { success: true };
    } catch (err) {
      return { success: false, error: err.message };
    }
  }

  if (!isSupabaseConfigured || !supabase || !userId) return { success: true };
  try {
    const { error } = await supabase
      .from('family_members')
      .update({ health_profile: healthProfile, updated_at: new Date().toISOString() })
      .eq('id', familyMemberId)
      .eq('user_id', userId);
    if (error) return { success: false, error: error.message };
    return { success: true };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

export async function savePatientPreferences(userId, preferences) {
  writeLocalCache(userId, { preferences });
  if (!isSupabaseConfigured || !supabase || !userId) return { success: true };
  try {
    const { error } = await supabase
      .from('patients')
      .update({ preferences, updated_at: new Date().toISOString() })
      .eq('user_id', userId);
    if (error) return { success: false, error: error.message };
    return { success: true };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

export async function savePatientConsent(userId, purpose, granted) {
  const prev = readLocalCache(userId).consents || {};
  writeLocalCache(userId, { consents: { ...prev, [purpose]: Boolean(granted) } });

  if (!isSupabaseConfigured || !supabase || !userId) return { success: true };
  try {
    const now = new Date().toISOString();
    const { error } = await supabase
      .from('patient_consents')
      .upsert(
        {
          user_id: userId,
          purpose,
          granted: Boolean(granted),
          granted_at: granted ? now : null,
          withdrawn_at: granted ? null : now,
          updated_at: now,
        },
        { onConflict: 'user_id,purpose' }
      );
    if (error) return { success: false, error: error.message };
    return { success: true };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

export async function submitAccountDeletionRequest(userId, reason) {
  const entry = {
    id: `del_${Date.now()}`,
    user_id: userId,
    reason: String(reason || '').trim() || 'User requested account deletion',
    status: 'REQUESTED',
    created_at: new Date().toISOString(),
  };
  const prev = readLocalCache(userId).deletionRequests || [];
  writeLocalCache(userId, { deletionRequests: [entry, ...prev] });

  if (!isSupabaseConfigured || !supabase || !userId) return { success: true, request: entry };
  try {
    const { data, error } = await supabase
      .from('account_deletion_requests')
      .insert([{ user_id: userId, reason: entry.reason, status: 'REQUESTED' }])
      .select()
      .single();
    if (error) return { success: true, request: entry };
    return { success: true, request: data };
  } catch {
    return { success: true, request: entry };
  }
}

export async function sendReferralInvite(userId, referralCode, contact) {
  const invite = {
    id: `ref_${Date.now()}`,
    referrer_user_id: userId,
    referral_code: referralCode,
    referred_phone_or_email: String(contact || '').trim(),
    coins_reward: 200,
    status: 'INVITED',
    created_at: new Date().toISOString(),
  };
  const prev = readLocalCache(userId).referralInvites || [];
  writeLocalCache(userId, { referralInvites: [invite, ...prev] });

  if (!isSupabaseConfigured || !supabase || !userId) return { success: true, invite };
  try {
    const { data, error } = await supabase
      .from('referral_invites')
      .insert([{
        referrer_user_id: userId,
        referral_code: referralCode,
        referred_phone_or_email: invite.referred_phone_or_email,
        coins_reward: 200,
        status: 'INVITED',
      }])
      .select()
      .single();
    if (error) return { success: true, invite };
    return { success: true, invite: data };
  } catch {
    return { success: true, invite };
  }
}

export async function saveMedicalRecordEntry(userId, record) {
  const entry = {
    id: record.id || `rec_${Date.now()}`,
    user_id: userId,
    family_member_id: record.family_member_id || null,
    booking_id: record.booking_id || null,
    title: String(record.title || 'Medical Document').trim(),
    folder_label: record.folder_label || 'Reports',
    document_category: record.document_category || 'Reports',
    uploaded_by_role: record.uploaded_by_role || 'PATIENT',
    test_date: record.test_date || null,
    provider_name: String(record.provider_name || '').trim() || null,
    file_url: record.file_url || null,
    file_name: record.file_name || null,
    file_type: record.file_type || null,
    notes: String(record.notes || '').trim() || null,
    created_at: record.created_at || new Date().toISOString(),
  };

  const prev = readLocalCache(userId).medicalRecords || [];
  const next = record.id ? prev.map((r) => (r.id === record.id ? { ...r, ...entry } : r)) : [entry, ...prev];
  writeLocalCache(userId, { medicalRecords: next });

  if (!isSupabaseConfigured || !supabase || !userId) return { success: true, record: entry };
  try {
    const dbPayload = {
      user_id: userId,
      family_member_id: entry.family_member_id,
      booking_id: entry.booking_id,
      title: entry.title,
      folder_label: entry.folder_label,
      document_category: entry.document_category,
      uploaded_by_role: entry.uploaded_by_role,
      test_date: entry.test_date,
      provider_name: entry.provider_name,
      file_url: entry.file_url,
      file_name: entry.file_name,
      file_type: entry.file_type,
      notes: entry.notes,
      updated_at: new Date().toISOString(),
    };
    const q = record.id && !String(record.id).startsWith('rec_')
      ? supabase.from('medical_records').update(dbPayload).eq('id', record.id).eq('user_id', userId).select().single()
      : supabase.from('medical_records').insert([dbPayload]).select().single();
    const { data, error } = await q;
    if (error) return { success: true, record: entry };
    return { success: true, record: data };
  } catch {
    return { success: true, record: entry };
  }
}

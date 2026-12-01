import { createClient } from '@supabase/supabase-js';
import { supabase, isSupabaseConfigured } from '../lib/supabase';

const privilegedRoles = new Set([
  'admin',
  'operations',
  'dispatcher',
  'ops_manager',
  'phlebotomist',
  'lab_staff',
  'lab_technician',
  'pathologist',
  'laboratory'
]);

const reviewerAuthClient = isSupabaseConfigured
  ? createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
    })
  : null;

export function isReviewerLoginAvailable() {
  return Boolean(isSupabaseConfigured && supabase);
}

export async function loginReviewer({ email, password }) {
  if (!reviewerAuthClient) {
    return { success: false, error: 'Supabase is not configured.' };
  }

  try {
    const { data, error } = await reviewerAuthClient.auth.signInWithPassword({
      email: email.trim(),
      password
    });

    if (error || !data.user || !data.session) {
      return { success: false, error: 'Invalid reviewer email or password.' };
    }

    const metadata = data.user.app_metadata || {};
    const role = String(metadata.role || '').toLowerCase();
    const staffRole = String(metadata.staff_role || '').toLowerCase();
    const isReviewerCustomer = metadata.is_reviewer === true &&
      role === 'authenticated' &&
      metadata.is_admin !== true &&
      !metadata.staff_role &&
      !privilegedRoles.has(role) &&
      !privilegedRoles.has(staffRole);

    if (!isReviewerCustomer) {
      await reviewerAuthClient.auth.signOut({ scope: 'local' });
      return { success: false, error: 'This account is not authorized for reviewer login.' };
    }

    const { data: patient, error: patientError } = await reviewerAuthClient
      .from('patients')
      .select('id, is_admin')
      .eq('user_id', data.user.id)
      .maybeSingle();

    if (patientError || !patient || patient.is_admin === true) {
      await reviewerAuthClient.auth.signOut({ scope: 'local' });
      return { success: false, error: 'Reviewer customer profile is not configured.' };
    }

    return { success: true, session: data.session };
  } catch (error) {
    return {
      success: false,
      error: error.message || 'Reviewer authentication is unavailable. Please try again later.'
    };
  }
}

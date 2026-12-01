import { supabase, isSupabaseConfigured } from '../lib/supabase';

async function readFunctionError(error) {
  const response = error?.context;
  if (response && typeof response.clone === 'function') {
    try {
      const body = await response.clone().json();
      if (typeof body?.error === 'string') return body.error;
    } catch {
      // Use the SDK error when the function response has no JSON error body.
    }
  }

  return error?.message || 'Reviewer authentication is unavailable. Please try again later.';
}

export async function checkReviewerLoginEnabled() {
  if (!isSupabaseConfigured || !supabase) return false;

  try {
    const { data, error } = await supabase.functions.invoke('reviewer-auth', {
      body: { action: 'status' }
    });
    if (error) return false;
    return data?.enabled === true;
  } catch (error) {
    console.error('Reviewer login status check failed:', error);
    return false;
  }
}

export async function loginReviewer({ email, password }) {
  if (!isSupabaseConfigured || !supabase) {
    return { success: false, error: 'Supabase is not configured.' };
  }

  try {
    const { data, error } = await supabase.functions.invoke('reviewer-auth', {
      body: { action: 'login', email, password }
    });

    if (error) {
      return { success: false, error: await readFunctionError(error) };
    }
    if (data?.success !== true || !data.session) {
      return { success: false, error: data?.error || 'Reviewer authentication failed.' };
    }

    return { success: true, session: data.session };
  } catch (error) {
    return {
      success: false,
      error: error.message || 'Reviewer authentication is unavailable. Please try again later.'
    };
  }
}

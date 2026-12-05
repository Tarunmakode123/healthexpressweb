import { supabase, isSupabaseConfigured } from '../lib/supabase.js';

export async function fetchUserRefundRequests() {
  if (!isSupabaseConfigured || !supabase) {
    return { success: true, requests: [] };
  }

  try {
    const { data, error } = await supabase
      .from('refund_requests')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      return { success: false, error: error.message, requests: [] };
    }
    return { success: true, requests: data || [] };
  } catch (err) {
    return { success: false, error: err.message, requests: [] };
  }
}

export async function requestOrderCancellationOrRefund({
  orderId,
  reason,
  customerNotes = '',
  refundPreference = 'ORIGINAL_SOURCE',
  payoutUpiId = '',
  payoutAccountName = ''
}) {
  if (!isSupabaseConfigured || !supabase) {
    return { success: false, error: 'Database connection unavailable.' };
  }

  try {
    const { data, error } = await supabase.rpc('request_order_cancellation_or_refund', {
      p_order_id: orderId,
      p_reason: reason,
      p_customer_notes: customerNotes || null,
      p_refund_preference: refundPreference,
      p_payout_upi_id: payoutUpiId || null,
      p_payout_account_name: payoutAccountName || null
    });

    if (error) {
      return { success: false, error: error.message };
    }
    return { success: true, ...(data || {}) };
  } catch (err) {
    return { success: false, error: err.message || 'Could not submit request.' };
  }
}

export async function fetchAdminRefundRequests(statusFilter = 'ALL') {
  if (!isSupabaseConfigured || !supabase) {
    return { success: true, requests: [] };
  }

  try {
    let query = supabase
      .from('refund_requests')
      .select(`
        *,
        orders:order_id (
          id,
          order_code,
          customer_name,
          customer_phone,
          total_amount,
          order_status,
          payment_status,
          scheduled_date,
          scheduled_slot
        )
      `)
      .order('created_at', { ascending: false })
      .limit(200);

    if (statusFilter && statusFilter !== 'ALL') {
      query = query.eq('status', statusFilter);
    }

    const { data, error } = await query;
    if (error) {
      return { success: false, error: error.message, requests: [] };
    }
    return { success: true, requests: data || [] };
  } catch (err) {
    return { success: false, error: err.message, requests: [] };
  }
}

export async function adminProcessManualRefund({
  refundId,
  action,
  approvedAmount = null,
  payoutUtr = '',
  adminNotes = ''
}) {
  if (!isSupabaseConfigured || !supabase) {
    return { success: false, error: 'Database connection unavailable.' };
  }

  try {
    const { data, error } = await supabase.rpc('admin_process_manual_refund', {
      p_refund_id: refundId,
      p_action: action,
      p_approved_amount: approvedAmount !== null && approvedAmount !== '' ? Number(approvedAmount) : null,
      p_payout_utr: payoutUtr || null,
      p_admin_notes: adminNotes || null
    });

    if (error) {
      return { success: false, error: error.message };
    }
    return { success: true, ...(data || {}) };
  } catch (err) {
    return { success: false, error: err.message || 'Failed to process refund action.' };
  }
}

export async function adminTriggerRazorpayRefund({
  refundId,
  approvedAmount = null,
  adminNotes = ''
}) {
  if (!isSupabaseConfigured || !supabase) {
    return { success: false, error: 'Supabase not configured.' };
  }

  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData?.session?.access_token;
    if (!token) {
      return { success: false, error: 'Admin session expired. Please sign in again.' };
    }

    const { data, error } = await supabase.functions.invoke('process-refund', {
      body: {
        refund_id: refundId,
        approved_amount: approvedAmount !== null && approvedAmount !== '' ? Number(approvedAmount) : undefined,
        admin_notes: adminNotes || undefined
      },
      headers: { Authorization: `Bearer ${token}` }
    });

    if (error) {
      let detailed = error.message;
      if (error.context?.clone) {
        try {
          const parsed = await error.context.clone().json();
          if (parsed?.error) detailed = parsed.error;
        } catch {
          // ignore parse error
        }
      }
      return { success: false, error: detailed || 'Razorpay refund failed.' };
    }

    if (data?.success === false) {
      return { success: false, error: data.error || 'Razorpay refund failed.' };
    }

    return { success: true, ...(data || {}) };
  } catch (err) {
    return { success: false, error: err.message || 'Could not reach refund service.' };
  }
}

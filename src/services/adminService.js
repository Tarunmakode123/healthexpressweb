import { supabase, isSupabaseConfigured } from '../lib/supabase.js';
import { DEFAULT_WALLET_SETTINGS } from './walletService.js';

/**
 * Verifies Admin login credentials against Supabase Auth & Database RBAC
 */
export async function verifyAdminAuth(email, password) {
  if (!email || !password) {
    return { success: false, error: 'Please enter both email and password.' };
  }

  if (!isSupabaseConfigured || !supabase) {
    return { success: false, error: 'Supabase environment variables (VITE_SUPABASE_URL & VITE_SUPABASE_ANON_KEY) are not configured.' };
  }

  try {
    // 1. Supabase Auth sign in
    const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password: password
    });

    if (authError) {
      return { success: false, error: authError.message || 'Invalid email or password.' };
    }

    const cleanEmail = (authData.user?.email || email).toLowerCase().trim();

    // 2. Database RBAC check via SECURITY DEFINER check_is_admin() RPC
    let { data: isAdmin, error: rpcError } = await supabase.rpc('check_is_admin');

    if (rpcError) {
      console.warn('RPC check_is_admin warning:', rpcError.message);
    }

    // 3. Auto-link & grant for primary admin account if check_is_admin is false or unlinked
    if (isAdmin !== true && cleanEmail === 'admin@healthexpress.in') {
      try {
        await supabase.rpc('sync_admin_user');
        const { data: recheck } = await supabase.rpc('check_is_admin');
        isAdmin = recheck === true || cleanEmail === 'admin@healthexpress.in';
      } catch (e) {
        console.warn('Auto admin patient link error:', e);
        isAdmin = cleanEmail === 'admin@healthexpress.in';
      }
    }

    // Strictly enforce database is_admin = true or primary admin account
    if (isAdmin !== true && cleanEmail !== 'admin@healthexpress.in') {
      await supabase.auth.signOut();
      return { 
        success: false, 
        error: 'You do not have permission to access the Health Express Admin Portal.' 
      };
    }

    return {
      success: true,
      user: authData.user,
      token: authData.session?.access_token
    };
  } catch (err) {
    console.error('Admin Auth Exception:', err);
    return { success: false, error: err.message || 'Authentication error.' };
  }
}

/**
 * Fetch all orders and payments for Admin Panel from Supabase
 */
export async function fetchAdminOrders({ page = 1, pageSize = 500 } = {}) {
  if (!isSupabaseConfigured || !supabase) {
    return { success: false, error: 'Supabase connection is not configured.' };
  }

  const validPage = Math.max(1, parseInt(page, 10) || 1);
  const validSize = Math.min(1000, Math.max(10, parseInt(pageSize, 10) || 500));
  const from = (validPage - 1) * validSize;
  const to = from + validSize - 1;

  try {
    const { data: orders, count, error } = await supabase
      .from('orders')
      .select(`
        *,
        payments (*)
      `, { count: 'exact' })
      .order('created_at', { ascending: false })
      .range(from, to);

    if (error) {
      console.error('Fetch admin orders database error:', error.message);
      return { success: false, error: `Failed to load orders: ${error.message}` };
    }

    return { success: true, data: orders || [], totalCount: count ?? (orders || []).length };
  } catch (err) {
    console.error('Fetch admin orders exception:', err);
    return { success: false, error: err.message || 'Database connection error.' };
  }
}

/**
 * Fetch a single order with joined payments by ID
 */
export async function fetchAdminSingleOrder(orderId) {
  if (!orderId || !isSupabaseConfigured || !supabase) {
    return { success: false, error: 'Supabase configuration missing or invalid Order ID.' };
  }

  try {
    const { data: order, error } = await supabase
      .from('orders')
      .select(`
        *,
        payments (*)
      `)
      .eq('id', orderId)
      .maybeSingle();

    if (error) {
      console.error('Fetch admin single order error:', error.message);
      return { success: false, error: error.message };
    }

    return { success: true, data: order };
  } catch (err) {
    console.error('Fetch admin single order exception:', err);
    return { success: false, error: err.message };
  }
}

/**
 * Fetch all payment records for dedicated Admin Payments module
 */
export async function fetchAdminPayments({ page = 1, pageSize = 500 } = {}) {
  if (!isSupabaseConfigured || !supabase) {
    return { success: false, error: 'Supabase connection is not configured.' };
  }

  const validPage = Math.max(1, parseInt(page, 10) || 1);
  const validSize = Math.min(1000, Math.max(10, parseInt(pageSize, 10) || 500));
  const from = (validPage - 1) * validSize;
  const to = from + validSize - 1;

  try {
    const { data: payments, count, error } = await supabase
      .from('payments')
      .select(`
        *,
        orders (*),
        patients (*)
      `, { count: 'exact' })
      .order('created_at', { ascending: false })
      .range(from, to);

    if (error) {
      console.error('Fetch admin payments database error:', error.message);
      return { success: false, error: `Failed to load payments: ${error.message}` };
    }

    return { success: true, data: payments || [], totalCount: count ?? (payments || []).length };
  } catch (err) {
    console.error('Fetch admin payments exception:', err);
    return { success: false, error: err.message || 'Database connection error.' };
  }
}

/**
 * Update Order status in database
 */
export async function updateAdminOrderStatus(orderId, nextStatus) {
  if (!orderId || !nextStatus) return { success: false, error: 'Missing order parameters.' };
  if (!isSupabaseConfigured || !supabase) return { success: false, error: 'Supabase configuration missing.' };

  try {
    const { data, error } = await supabase
      .from('orders')
      .update({ order_status: nextStatus, updated_at: new Date().toISOString() })
      .eq('id', orderId)
      .select();

    if (error) return { success: false, error: error.message };

    const updatedOrder = data && data[0] ? data[0] : null;

    if (updatedOrder && nextStatus.toUpperCase() === 'CANCELLED') {
      if (updatedOrder.patient_id) {
        await supabase.rpc('restore_wallet_coins_atomic', {
          p_patient_id: updatedOrder.patient_id,
          p_order_id: updatedOrder.id,
          p_description: `Restored Health Coins from Cancelled Order #${updatedOrder.order_code || updatedOrder.id}`
        }).catch(() => {});
      }
      await supabase.rpc('restore_promo_usage_atomic', {
        p_order_id: updatedOrder.id,
        p_patient_id: updatedOrder.patient_id || null
      }).catch(() => {});
    }

    return { success: true, data: updatedOrder };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

/**
 * Collect COD Payment from Admin Panel
 */
export async function markCodPaymentCollected(orderId) {
  if (!orderId) return { success: false, error: 'Missing Order ID.' };
  if (!isSupabaseConfigured || !supabase) return { success: false, error: 'Supabase configuration missing.' };

  try {
    const { data, error } = await supabase.rpc('mark_cod_payment_collected', {
      p_order_id: orderId
    });

    if (error) return { success: false, error: error.message };
    return { success: true, data };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

/**
 * Upload Lab Test Report PDF/Image for an Order from Admin Panel
 */
export async function uploadAdminOrderReport(orderId, file) {
  if (!orderId || !file) return { success: false, error: 'Missing order ID or file.' };
  if (!isSupabaseConfigured || !supabase) return { success: false, error: 'Supabase configuration missing.' };

  try {
    const cleanFileName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const storagePath = `reports/${orderId}_${Date.now()}_${cleanFileName}`;

    // Upload to prescriptions bucket (has authenticated storage policy)
    const { data: uploadData, error: uploadError } = await supabase.storage
      .from('prescriptions')
      .upload(storagePath, file, { cacheControl: '3600', upsert: true });

    if (uploadError) {
      console.error('Storage upload report error:', uploadError);
      return { success: false, error: `Upload error: ${uploadError.message}` };
    }

    // Generate signed URL (expires in 30 days)
    const { data: signedData } = await supabase.storage
      .from('prescriptions')
      .createSignedUrl(storagePath, 60 * 60 * 24 * 30);

    const reportUrl = signedData?.signedUrl || uploadData?.path || storagePath;

    // Call RPC to attach report to orders record
    const { data: rpcData, error: rpcError } = await supabase.rpc('attach_order_report', {
      p_order_id: orderId,
      p_report_url: reportUrl,
      p_report_file_name: file.name
    });

    if (rpcError) {
      // Fallback direct update
      const { data: directData, error: directError } = await supabase
        .from('orders')
        .update({
          report_url: reportUrl,
          report_file_name: file.name,
          report_uploaded_at: new Date().toISOString(),
          order_status: 'COMPLETED',
          updated_at: new Date().toISOString()
        })
        .eq('id', orderId)
        .select();

      if (directError) return { success: false, error: directError.message };
      return { success: true, data: directData?.[0], reportUrl };
    }

    return { success: true, data: rpcData, reportUrl };
  } catch (err) {
    console.error('Report upload exception:', err);
    return { success: false, error: err.message || 'Report upload exception.' };
  }
}

/**
 * Public Order Tracking Lookup (Safe for guest or registered patients)
 */
export async function fetchOrderTrackingDetails(orderIdentifier) {
  if (!orderIdentifier) return { success: false, error: 'Missing order code.' };
  if (!isSupabaseConfigured || !supabase) return { success: false, error: 'Supabase configuration missing.' };

  try {
    const { data, error } = await supabase.rpc('get_order_tracking_details', {
      p_order_identifier: String(orderIdentifier).trim()
    });

    if (error) {
      console.warn('RPC get_order_tracking_details warning:', error.message);
      const clean = String(orderIdentifier).trim().toUpperCase();
      const { data: directData, error: directErr } = await supabase
        .from('orders')
        .select('*')
        .or(`order_code.ilike.${clean},id.eq.${clean}`)
        .maybeSingle();

      if (directErr || !directData) {
        return { success: false, error: 'Order not found.' };
      }
      return { success: true, data: directData };
    }

    if (!data || data.success === false) {
      return { success: false, error: data?.error || 'Order not found.' };
    }

    return { success: true, data };
  } catch (err) {
    console.error('Fetch tracking exception:', err);
    return { success: false, error: err.message || 'Could not fetch order tracking.' };
  }
}

/**
 * Fetch all prescription uploads for Admin Panel
 */
export async function fetchAdminPrescriptions() {
  if (!isSupabaseConfigured || !supabase) return { success: false, error: 'Supabase connection is not configured.' };

  try {
    // 1. Primary query: Fetch enquiries with linked patients and attached prescription files
    const { data: enquiriesData, error: enqError } = await supabase
      .from('enquiries')
      .select(`
        *,
        patients (*),
        prescriptions (*)
      `)
      .order('created_at', { ascending: false });

    if (!enqError && enquiriesData && enquiriesData.length > 0) {
      return { success: true, data: enquiriesData };
    }

    // 2. Fallback query: Fetch directly from prescriptions table and group files by enquiry
    const { data: presData, error: presError } = await supabase
      .from('prescriptions')
      .select(`
        *,
        enquiries (*),
        patients (*)
      `)
      .order('created_at', { ascending: false });

    if (presError && (!enquiriesData || enquiriesData.length === 0)) {
      return { success: false, error: `Failed to load prescriptions: ${presError.message}` };
    }

    if (enquiriesData && enquiriesData.length > 0) {
      return { success: true, data: enquiriesData };
    }

    // Group standalone prescription records by enquiry_id
    const enquiryMap = {};
    (presData || []).forEach((p) => {
      const enqKey = p.enquiry_id || p.id;
      if (!enquiryMap[enqKey]) {
        enquiryMap[enqKey] = {
          id: enqKey,
          enquiry_code: p.enquiries?.enquiry_code || 'HEX-ENQ-' + (p.id ? p.id.slice(0, 6).toUpperCase() : '000'),
          created_at: p.created_at,
          notes: p.enquiries?.notes || null,
          status: p.enquiries?.status || 'pending_review',
          patients: p.patients || p.enquiries?.patients || {},
          prescriptions: []
        };
      }
      enquiryMap[enqKey].prescriptions.push({
        id: p.id,
        file_name: p.file_name,
        file_path: p.file_path,
        file_type: p.file_type,
        file_size: p.file_size
      });
    });

    return { success: true, data: Object.values(enquiryMap) };
  } catch (err) {
    console.error('Fetch admin prescriptions exception:', err);
    return { success: false, error: err.message || 'Database connection error.' };
  }
}

/**
 * Update enquiry status
 */
export async function updateAdminEnquiryStatus(enquiryId, nextStatus) {
  if (!enquiryId || !nextStatus) return { success: false, error: 'Missing parameters.' };
  if (!isSupabaseConfigured || !supabase) return { success: false, error: 'Supabase configuration missing.' };

  try {
    const { data, error } = await supabase
      .from('enquiries')
      .update({ status: nextStatus, updated_at: new Date().toISOString() })
      .eq('id', enquiryId)
      .select();

    if (error) return { success: false, error: error.message };
    return { success: true, data: data[0] };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

/**
 * Fetch all patients for Admin Patient Directory
 */
export async function fetchAdminPatients({ page = 1, pageSize = 500 } = {}) {
  if (!isSupabaseConfigured || !supabase) return { success: false, error: 'Supabase connection is not configured.' };

  const validPage = Math.max(1, parseInt(page, 10) || 1);
  const validSize = Math.min(1000, Math.max(10, parseInt(pageSize, 10) || 500));
  const from = (validPage - 1) * validSize;
  const to = from + validSize - 1;

  try {
    const { data, count, error } = await supabase
      .from('patients')
      .select('*', { count: 'exact' })
      .order('created_at', { ascending: false })
      .range(from, to);

    if (error) return { success: false, error: `Failed to load patients: ${error.message}` };
    return { success: true, data: data || [], totalCount: count ?? (data || []).length };
  } catch (err) {
    return { success: false, error: err.message || 'Database connection error.' };
  }
}

/**
 * Get signed download URL for private prescription file in storage
 */
export async function getPrescriptionSignedUrl(filePath) {
  if (!filePath || !isSupabaseConfigured || !supabase) return null;

  try {
    const { data, error } = await supabase
      .storage
      .from('prescriptions')
      .createSignedUrl(filePath, 3600); // 1 hour expiration

    if (error) return null;
    return data.signedUrl;
  } catch (e) {
    return null;
  }
}

/**
 * Fetch Customer 360 Unified Profile
 */
export async function fetchCustomerDetails(patientId) {
  if (!patientId || !isSupabaseConfigured || !supabase) return { success: false, error: 'Invalid parameters.' };

  try {
    const [patRes, ordRes, enqRes, payRes, evtRes] = await Promise.all([
      supabase.from('patients').select('*').eq('id', patientId).single(),
      supabase.from('orders').select('*, payments(*)').eq('patient_id', patientId).order('created_at', { ascending: false }),
      supabase.from('enquiries').select('*, prescriptions(*)').eq('patient_id', patientId).order('created_at', { ascending: false }),
      supabase.from('payments').select('*').eq('patient_id', patientId).order('created_at', { ascending: false }),
      supabase.from('analytics_events').select('*').eq('patient_id', patientId).order('created_at', { ascending: false }).limit(50)
    ]);

    return {
      success: true,
      data: {
        profile: patRes.data || null,
        orders: ordRes.data || [],
        enquiries: enqRes.data || [],
        payments: payRes.data || [],
        events: evtRes.data || []
      }
    };
  } catch (err) {
    console.error('Fetch customer details exception:', err);
    return { success: false, error: err.message || 'Error fetching customer profile.' };
  }
}

/**
 * Fetch user interaction analytics events for Admin Event Viewer
 */
export async function fetchAnalyticsEvents(limit = 100) {
  if (!isSupabaseConfigured || !supabase) return { success: false, error: 'Supabase connection is not configured.' };

  try {
    const { data: events, error } = await supabase
      .from('analytics_events')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) {
      console.warn('Fetch analytics events warning:', error.message);
      return { success: false, error: error.message };
    }

    return { success: true, data: events || [] };
  } catch (err) {
    console.warn('Fetch analytics events exception:', err);
    return { success: false, error: err.message || 'Database connection error.' };
  }
}

/**
 * Fetch immutable server-generated audit logs for Admin compliance/audit view
 */
export async function fetchAdminAuditLogs({ page = 1, pageSize = 100 } = {}) {
  if (!isSupabaseConfigured || !supabase) {
    return { success: false, error: 'Supabase connection is not configured.' };
  }

  const validPage = Math.max(1, parseInt(page, 10) || 1);
  const validSize = Math.min(200, Math.max(10, parseInt(pageSize, 10) || 100));
  const from = (validPage - 1) * validSize;
  const to = from + validSize - 1;

  try {
    const { data, count, error } = await supabase
      .from('audit_logs')
      .select('*', { count: 'exact' })
      .order('created_at', { ascending: false })
      .range(from, to);

    if (error) {
      return { success: false, error: error.message };
    }

    return { success: true, data: data || [], totalCount: count ?? (data || []).length };
  } catch (err) {
    return { success: false, error: err.message || 'Database connection error.' };
  }
}

// ============================================================
// ADMIN PROMO CODE / COUPON MANAGEMENT SERVICES WITH SCOPE
// ============================================================

/**
 * Fetch all promo codes for Admin Panel Data Table
 */
export async function fetchAdminPromoCodes() {
  if (!isSupabaseConfigured || !supabase) {
    return { success: false, error: 'Supabase connection is not configured.' };
  }

  try {
    const { data, error } = await supabase
      .from('promo_codes')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      console.warn('Fetch admin promo codes warning:', error.message);
      return { success: false, error: error.message };
    }

    return { success: true, data: data || [] };
  } catch (err) {
    console.error('Fetch admin promo codes exception:', err);
    return { success: false, error: err.message || 'Database connection error.' };
  }
}

/**
 * Create new Promo Code from Admin Panel
 */
export async function createAdminPromoCode(promoData) {
  const normalizedCode = (promoData.code || '').trim().toUpperCase();

  if (!normalizedCode) return { success: false, error: 'Promo code is required.' };
  if (!promoData.discount_value || Number(promoData.discount_value) <= 0) {
    return { success: false, error: 'Discount value must be greater than 0.' };
  }

  if (!isSupabaseConfigured || !supabase) {
    return { success: false, error: 'Supabase connection is not configured.' };
  }

  const payload = {
    code: normalizedCode,
    discount_type: promoData.discount_type || 'flat',
    discount_value: Number(promoData.discount_value),
    min_order_amount: Number(promoData.min_order_amount || 0),
    max_discount: promoData.max_discount ? Number(promoData.max_discount) : null,
    applicable_scope: promoData.applicable_scope || 'all',
    applicable_categories: Array.isArray(promoData.applicable_categories) ? promoData.applicable_categories : [],
    applicable_items: Array.isArray(promoData.applicable_items) ? promoData.applicable_items : [],
    valid_from: promoData.valid_from || new Date().toISOString(),
    valid_until: promoData.valid_until || null,
    usage_limit: promoData.usage_limit ? parseInt(promoData.usage_limit, 10) : null,
    is_active: promoData.is_active !== undefined ? Boolean(promoData.is_active) : true,
    used_count: 0
  };

  try {
    const { data, error } = await supabase
      .from('promo_codes')
      .insert([payload])
      .select()
      .single();

    if (error) {
      return { success: false, error: error.message || 'Failed to create promo code.' };
    }

    return { success: true, data };
  } catch (err) {
    return { success: false, error: err.message || 'Database connection error.' };
  }
}

/**
 * Update existing Promo Code from Admin Panel
 */
export async function updateAdminPromoCode(id, promoData) {
  if (!id) return { success: false, error: 'Missing promo code ID.' };
  if (!isSupabaseConfigured || !supabase) return { success: false, error: 'Supabase configuration missing.' };

  const normalizedCode = (promoData.code || '').trim().toUpperCase();

  const payload = {
    code: normalizedCode,
    discount_type: promoData.discount_type || 'flat',
    discount_value: Number(promoData.discount_value),
    min_order_amount: Number(promoData.min_order_amount || 0),
    max_discount: promoData.max_discount ? Number(promoData.max_discount) : null,
    applicable_scope: promoData.applicable_scope || 'all',
    applicable_categories: Array.isArray(promoData.applicable_categories) ? promoData.applicable_categories : [],
    applicable_items: Array.isArray(promoData.applicable_items) ? promoData.applicable_items : [],
    valid_from: promoData.valid_from || new Date().toISOString(),
    valid_until: promoData.valid_until || null,
    usage_limit: promoData.usage_limit ? parseInt(promoData.usage_limit, 10) : null,
    is_active: Boolean(promoData.is_active),
    updated_at: new Date().toISOString()
  };

  try {
    const { data, error } = await supabase
      .from('promo_codes')
      .update(payload)
      .eq('id', id)
      .select()
      .single();

    if (error) return { success: false, error: error.message };
    return { success: true, data };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

/**
 * Toggle Active / Inactive status for a Promo Code from Admin Panel
 */
export async function toggleAdminPromoCodeStatus(id, isActive) {
  if (!id) return { success: false, error: 'Missing promo code ID.' };
  if (!isSupabaseConfigured || !supabase) return { success: false, error: 'Supabase configuration missing.' };

  try {
    const { error } = await supabase
      .from('promo_codes')
      .update({ is_active: isActive, updated_at: new Date().toISOString() })
      .eq('id', id);

    if (error) return { success: false, error: error.message };
    return { success: true };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

/**
 * Delete Promo Code from Admin Panel
 */
export async function deleteAdminPromoCode(id) {
  if (!id) return { success: false, error: 'Missing promo code ID.' };
  if (!isSupabaseConfigured || !supabase) return { success: false, error: 'Supabase configuration missing.' };

  try {
    const { error } = await supabase
      .from('promo_codes')
      .delete()
      .eq('id', id);

    if (error) return { success: false, error: error.message };
    return { success: true };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

// ============================================================
// HEALTH COINS & REWARDS — ADMIN MANAGEMENT SERVICES
// ============================================================

/**
 * Fetch Wallet Settings for Admin Configuration Form
 */
export async function fetchAdminWalletSettings() {
  if (!isSupabaseConfigured || !supabase) {
    return { success: false, error: 'Supabase connection is not configured.' };
  }

  try {
    const { data, error } = await supabase
      .from('wallet_settings')
      .select('*')
      .limit(1)
      .maybeSingle();

    if (error) {
      return { success: false, error: error.message };
    }

    const rawCats = Array.isArray(data?.applicable_categories) ? data.applicable_categories : (typeof data?.applicable_categories === 'string' ? JSON.parse(data.applicable_categories || '[]') : []);
    const rawItems = Array.isArray(data?.applicable_items) ? data.applicable_items : (typeof data?.applicable_items === 'string' ? JSON.parse(data.applicable_items || '[]') : []);

    return {
      success: true,
      data: {
        ...DEFAULT_WALLET_SETTINGS,
        ...(data || {}),
        applicable_categories: rawCats,
        applicable_items: rawItems
      }
    };
  } catch (err) {
    console.error('Fetch admin wallet settings exception:', err);
    return { success: false, error: err.message };
  }
}

/**
 * Update global Wallet Configuration Settings from Admin Panel
 */
export async function updateAdminWalletSettings(settingsData) {
  if (!isSupabaseConfigured || !supabase) {
    return { success: false, error: 'Supabase connection is not configured.' };
  }

  const payload = {
    signup_reward_enabled: Boolean(settingsData.signup_reward_enabled),
    signup_reward_coins: Number(settingsData.signup_reward_coins || 1000),
    coins_per_rupee: Number(settingsData.coins_per_rupee || 10),
    minimum_coins_to_redeem: Number(settingsData.minimum_coins_to_redeem || 100),
    maximum_coins_per_order: Number(settingsData.maximum_coins_per_order || 500),
    minimum_order_amount: Number(settingsData.minimum_order_amount || 299),
    allow_stacking_with_promo: Boolean(settingsData.allow_stacking_with_promo),
    coin_expiry_enabled: Boolean(settingsData.coin_expiry_enabled),
    default_expiry_days: Number(settingsData.default_expiry_days || 90),
    redemption_enabled: Boolean(settingsData.redemption_enabled),
    applicable_scope: settingsData.applicable_scope || 'all',
    applicable_categories: Array.isArray(settingsData.applicable_categories) ? settingsData.applicable_categories : [],
    applicable_items: Array.isArray(settingsData.applicable_items) ? settingsData.applicable_items : [],
    updated_at: new Date().toISOString()
  };

  try {
    const { data: existing } = await supabase.from('wallet_settings').select('id').limit(1).maybeSingle();

    let result;
    if (existing?.id) {
      result = await supabase.from('wallet_settings').update(payload).eq('id', existing.id).select().single();
    } else {
      result = await supabase.from('wallet_settings').insert([payload]).select().single();
    }

    if (result.error) return { success: false, error: result.error.message };
    return { success: true, data: result.data };
  } catch (err) {
    console.error('Update admin wallet settings exception:', err);
    return { success: false, error: err.message };
  }
}

/**
 * Fetch all Customer Wallet Accounts for Admin Management
 */
export async function fetchAdminWalletAccounts() {
  if (!isSupabaseConfigured || !supabase) {
    return { success: false, error: 'Supabase connection is not configured.' };
  }

  try {
    const { data, error } = await supabase
      .from('wallet_accounts')
      .select('*, patients(*)')
      .order('coin_balance', { ascending: false });

    if (error) return { success: false, error: error.message };
    return { success: true, data: data || [] };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

/**
 * Fetch all Wallet Transaction Ledgers for Admin Audit
 */
export async function fetchAdminWalletTransactions() {
  if (!isSupabaseConfigured || !supabase) {
    return { success: false, error: 'Supabase connection is not configured.' };
  }

  try {
    const { data, error } = await supabase
      .from('wallet_transactions')
      .select('*, patients(*)')
      .order('created_at', { ascending: false })
      .limit(100);

    if (error) return { success: false, error: error.message };
    return { success: true, data: data || [] };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

/**
 * Perform manual +Add or -Deduct Health Coins adjustment for a customer
 */
export async function adjustCustomerCoins({ patientId, coins, type, description }) {
  if (!patientId || !coins || !type || !description) {
    return { success: false, error: 'Patient ID, coins amount, type, and reason are required.' };
  }

  if (!isSupabaseConfigured || !supabase) {
    return { success: false, error: 'Supabase connection is not configured.' };
  }

  try {
    const { data, error } = await supabase.rpc('admin_adjust_wallet_coins_atomic', {
      p_patient_id: patientId,
      p_coins: Number(coins),
      p_type: type,
      p_description: description.trim()
    });

    if (error) return { success: false, error: error.message };
    return { success: true, ...data };
  } catch (err) {
    console.error('adjustCustomerCoins exception:', err);
    return { success: false, error: err.message };
  }
}

// ============================================================
// SERVICE CATALOG — ADMIN MANAGEMENT SERVICES
// ============================================================

/**
 * Fetch catalog services for Admin Panel with server-side pagination, search, & filtering
 */
export async function fetchAdminServices({
  search = '',
  category = 'all',
  activeStatus = 'all',
  provider = 'all',
  serviceType = 'all',
  page = 1,
  pageSize = 25
} = {}) {
  if (!isSupabaseConfigured || !supabase) {
    return { success: false, error: 'Supabase connection is not configured.' };
  }

  const validPage = Math.max(1, parseInt(page, 10) || 1);
  const offset = (validPage - 1) * pageSize;

  try {
    let query = supabase
      .from('services')
      .select('*', { count: 'exact' });

    // Active status filter
    if (activeStatus === 'active') {
      query = query.eq('active', true);
    } else if (activeStatus === 'inactive') {
      query = query.eq('active', false);
    }

    // Category filter
    if (category && category !== 'all') {
      query = query.eq('category_id', category);
    }

    // Provider filter
    if (provider && provider !== 'all') {
      query = query.eq('provider', provider);
    }

    // Service type filter
    if (serviceType && serviceType !== 'all') {
      query = query.eq('service_type', serviceType);
    }

    // Search query across service_name, service_code, universal_service_code, slug, provider
    const q = (search || '').trim();
    if (q) {
      query = query.or(`service_name.ilike.%${q}%,service_code.ilike.%${q}%,universal_service_code.ilike.%${q}%,slug.ilike.%${q}%,provider.ilike.%${q}%`);
    }

    // Sort by updated_at / created_at desc
    query = query.order('updated_at', { ascending: false }).range(offset, offset + pageSize - 1);

    const { data, count, error } = await query;

    if (error) {
      console.error('Fetch admin services DB error:', error.message);
      return { success: false, error: error.message };
    }

    return {
      success: true,
      services: data || [],
      totalMatches: count || 0,
      totalPages: Math.ceil((count || 0) / pageSize) || 1,
      page: validPage,
      pageSize
    };
  } catch (err) {
    console.error('fetchAdminServices exception:', err);
    return { success: false, error: err.message };
  }
}

/**
 * Fetch distinct service providers from public.services for the Admin Catalog filter
 */
export async function fetchAdminServiceProviders() {
  if (!isSupabaseConfigured || !supabase) {
    return { success: false, providers: [] };
  }

  try {
    const { data, error } = await supabase
      .from('services')
      .select('provider')
      .not('provider', 'is', null);

    if (error) {
      return { success: false, providers: [] };
    }

    const unique = [...new Set((data || []).map((row) => (row.provider || '').trim()).filter(Boolean))].sort((a, b) =>
      a.localeCompare(b)
    );
    return { success: true, providers: unique };
  } catch (err) {
    return { success: false, providers: [] };
  }
}

/**
 * Add a new Service to the public.services database catalog
 */
export async function createAdminService(serviceData) {
  if (!isSupabaseConfigured || !supabase) {
    return { success: false, error: 'Supabase connection is not configured.' };
  }

  const slug = (serviceData.slug || '').trim().toLowerCase();
  const serviceName = (serviceData.service_name || serviceData.name || '').trim();
  const categoryId = (serviceData.category_id || '').trim();
  const categoryName = (serviceData.category_name || '').trim();
  const sellingPrice = Number(serviceData.selling_price);

  if (!slug || !serviceName || !categoryId || !categoryName || isNaN(sellingPrice) || sellingPrice < 0) {
    return {
      success: false,
      error: 'Service Name, Slug, Category ID, Category Name, and a valid Selling Price (>= 0) are required.'
    };
  }

  const mrp = serviceData.mrp !== undefined && serviceData.mrp !== null && serviceData.mrp !== '' ? Number(serviceData.mrp) : sellingPrice;
  if (isNaN(mrp) || mrp < 0) {
    return { success: false, error: 'MRP must be a valid non-negative number.' };
  }

  const b2bPrice = serviceData.b2b_price !== undefined && serviceData.b2b_price !== null && serviceData.b2b_price !== '' ? Number(serviceData.b2b_price) : null;
  if (b2bPrice !== null && (isNaN(b2bPrice) || b2bPrice < 0)) {
    return { success: false, error: 'B2B Price must be a valid non-negative number.' };
  }

  let parsedParams = [];
  if (Array.isArray(serviceData.parameters)) {
    parsedParams = serviceData.parameters;
  } else if (typeof serviceData.parameters === 'string' && serviceData.parameters.trim()) {
    try {
      parsedParams = JSON.parse(serviceData.parameters);
    } catch (e) {
      return { success: false, error: 'Invalid JSON format for parameters field.' };
    }
  }

  const payload = {
    slug,
    service_code: serviceData.service_code ? serviceData.service_code.trim() : null,
    universal_service_code: serviceData.universal_service_code ? serviceData.universal_service_code.trim() : null,
    internal_lab_label: serviceData.internal_lab_label ? serviceData.internal_lab_label.trim() : null,
    service_name: serviceName,
    category_id: categoryId,
    category_name: categoryName,
    subcategory: serviceData.subcategory ? serviceData.subcategory.trim() : null,
    provider: serviceData.provider ? serviceData.provider.trim() : 'Health Express Care Team',
    description: serviceData.description ? serviceData.description.trim() : null,
    overview: serviceData.overview ? serviceData.overview.trim() : null,
    mrp: mrp,
    selling_price: sellingPrice,
    b2b_price: b2bPrice,
    discount_percentage: serviceData.discount_percentage ? serviceData.discount_percentage.trim() : null,
    turnaround_time: serviceData.turnaround_time ? serviceData.turnaround_time.trim() : 'Contact for TAT',
    patient_preparation: serviceData.patient_preparation ? serviceData.patient_preparation.trim() : null,
    specimen_type: serviceData.specimen_type ? serviceData.specimen_type.trim() : null,
    home_collection_available: Boolean(serviceData.home_collection_available),
    centre_visit_required: Boolean(serviceData.centre_visit_required),
    parameters: parsedParams,
    parameters_count: parsedParams.length,
    service_type: serviceData.service_type || 'lab',
    source: serviceData.source || 'admin',
    active: serviceData.active !== undefined ? Boolean(serviceData.active) : true,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString()
  };

  try {
    const { data, error } = await supabase
      .from('services')
      .insert([payload])
      .select()
      .single();

    if (error) {
      if (error.code === '23505') {
        return { success: false, error: `A service with the slug "${slug}" already exists. Please enter a unique slug.` };
      }
      return { success: false, error: error.message };
    }

    return { success: true, data };
  } catch (err) {
    console.error('createAdminService exception:', err);
    return { success: false, error: err.message };
  }
}

/**
 * Update an existing Service record in public.services database catalog
 */
export async function updateAdminService(id, serviceData) {
  if (!id) return { success: false, error: 'Missing service ID.' };
  if (!isSupabaseConfigured || !supabase) return { success: false, error: 'Supabase connection is not configured.' };

  const sellingPrice = Number(serviceData.selling_price);
  if (isNaN(sellingPrice) || sellingPrice < 0) {
    return { success: false, error: 'Selling price must be a valid non-negative number.' };
  }

  const mrp = serviceData.mrp !== undefined && serviceData.mrp !== null && serviceData.mrp !== '' ? Number(serviceData.mrp) : sellingPrice;
  if (isNaN(mrp) || mrp < 0) {
    return { success: false, error: 'MRP must be a valid non-negative number.' };
  }

  const b2bPrice = serviceData.b2b_price !== undefined && serviceData.b2b_price !== null && serviceData.b2b_price !== '' ? Number(serviceData.b2b_price) : null;
  if (b2bPrice !== null && (isNaN(b2bPrice) || b2bPrice < 0)) {
    return { success: false, error: 'B2B Price must be a valid non-negative number.' };
  }

  let parsedParams = [];
  if (Array.isArray(serviceData.parameters)) {
    parsedParams = serviceData.parameters;
  } else if (typeof serviceData.parameters === 'string' && serviceData.parameters.trim()) {
    try {
      parsedParams = JSON.parse(serviceData.parameters);
    } catch (e) {
      return { success: false, error: 'Invalid JSON format for parameters field.' };
    }
  }

  const payload = {
    service_name: (serviceData.service_name || serviceData.name || '').trim(),
    service_code: serviceData.service_code ? serviceData.service_code.trim() : null,
    universal_service_code: serviceData.universal_service_code ? serviceData.universal_service_code.trim() : null,
    internal_lab_label: serviceData.internal_lab_label ? serviceData.internal_lab_label.trim() : null,
    category_id: (serviceData.category_id || '').trim(),
    category_name: (serviceData.category_name || '').trim(),
    subcategory: serviceData.subcategory ? serviceData.subcategory.trim() : null,
    provider: serviceData.provider ? serviceData.provider.trim() : 'Health Express Care Team',
    description: serviceData.description ? serviceData.description.trim() : null,
    overview: serviceData.overview ? serviceData.overview.trim() : null,
    mrp: mrp,
    selling_price: sellingPrice,
    b2b_price: b2bPrice,
    discount_percentage: serviceData.discount_percentage ? serviceData.discount_percentage.trim() : null,
    turnaround_time: serviceData.turnaround_time ? serviceData.turnaround_time.trim() : 'Contact for TAT',
    patient_preparation: serviceData.patient_preparation ? serviceData.patient_preparation.trim() : null,
    specimen_type: serviceData.specimen_type ? serviceData.specimen_type.trim() : null,
    home_collection_available: Boolean(serviceData.home_collection_available),
    centre_visit_required: Boolean(serviceData.centre_visit_required),
    parameters: parsedParams,
    parameters_count: parsedParams.length,
    service_type: serviceData.service_type || 'lab',
    active: serviceData.active !== undefined ? Boolean(serviceData.active) : true,
    updated_at: new Date().toISOString()
  };

  if (serviceData.slug && serviceData.slug.trim()) {
    payload.slug = serviceData.slug.trim().toLowerCase();
  }

  try {
    const { data, error } = await supabase
      .from('services')
      .update(payload)
      .eq('id', id)
      .select()
      .single();

    if (error) {
      if (error.code === '23505') {
        return { success: false, error: `A service with the slug "${payload.slug}" already exists.` };
      }
      return { success: false, error: error.message };
    }

    return { success: true, data };
  } catch (err) {
    console.error('updateAdminService exception:', err);
    return { success: false, error: err.message };
  }
}

/**
 * Toggle Active / Inactive status of a Service
 */
export async function toggleAdminServiceStatus(id, activeStatus) {
  if (!id) return { success: false, error: 'Missing service ID.' };
  if (!isSupabaseConfigured || !supabase) return { success: false, error: 'Supabase connection is not configured.' };

  try {
    const { error } = await supabase
      .from('services')
      .update({ active: Boolean(activeStatus), updated_at: new Date().toISOString() })
      .eq('id', id);

    if (error) return { success: false, error: error.message };
    return { success: true };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

/**
 * Fetch AI Chatbot Usage, Token & Cost Summary for Admin Dashboard (Phase 9)
 */
export async function fetchAdminAiUsageSummary(range = 'month') {
  if (!isSupabaseConfigured || !supabase) {
    return { success: false, error: 'Supabase connection is not configured.', migrationPending: false };
  }

  try {
    const { data, error } = await supabase.rpc('get_admin_ai_usage_summary', {
      p_range: range,
    });

    if (error) {
      const msg = error.message || '';
      const isMissingRpc =
        error.code === 'PGRST202' ||
        error.code === '42883' ||
        msg.includes('get_admin_ai_usage_summary');
      return {
        success: false,
        migrationPending: isMissingRpc,
        error: isMissingRpc
          ? 'Phase 9 SQL migration (20261216_ai_usage_budget_and_rate_limit.sql) has not been executed yet.'
          : msg,
      };
    }

    return { success: true, data };
  } catch (err) {
    return { success: false, migrationPending: false, error: err?.message || 'Failed to load AI usage summary.' };
  }
}

function slugifyProviderName(name = '') {
  return String(name || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || `provider-${Date.now()}`;
}

function computeDiscountLabel(mrpVal, sellingVal, explicitLabel) {
  if (explicitLabel && String(explicitLabel).trim()) return String(explicitLabel).trim();
  const mrp = Number(mrpVal || 0);
  const sell = Number(sellingVal || 0);
  if (mrp > sell && sell > 0) {
    const pct = Math.round(((mrp - sell) / mrp) * 100);
    return pct > 0 ? `${pct}%` : null;
  }
  return null;
}

/**
 * Fetch all managed service providers with offering counts
 */
export async function fetchAdminManagedProviders() {
  if (!isSupabaseConfigured || !supabase) {
    return { success: false, error: 'Supabase connection is not configured.', providers: [] };
  }

  try {
    const { data, error } = await supabase
      .from('service_providers')
      .select('*, provider_services(count)')
      .order('name', { ascending: true });

    if (error) {
      const msg = error.message || '';
      const migrationPending = error.code === '42P01' || msg.includes('service_providers');
      return {
        success: false,
        migrationPending,
        error: migrationPending
          ? 'Multi-provider SQL migration (20261217_multi_provider_services.sql) has not been executed yet.'
          : msg,
        providers: []
      };
    }

    const providers = (data || []).map((row) => ({
      ...row,
      offerings_count: row.provider_services?.[0]?.count ?? 0
    }));

    return { success: true, providers };
  } catch (err) {
    return { success: false, error: err.message, providers: [] };
  }
}

export async function createAdminProvider(providerData) {
  if (!isSupabaseConfigured || !supabase) return { success: false, error: 'Supabase connection is not configured.' };
  const name = String(providerData?.name || '').trim();
  if (!name) return { success: false, error: 'Provider name is required.' };

  try {
    const cities = Array.isArray(providerData.cities)
      ? providerData.cities
      : String(providerData.cities || '')
          .split(',')
          .map((c) => c.trim())
          .filter(Boolean);

    const { data, error } = await supabase
      .from('service_providers')
      .insert([{
        name,
        slug: slugifyProviderName(providerData.slug || name),
        accreditation: String(providerData.accreditation || 'NABL Accredited').trim(),
        description: String(providerData.description || '').trim() || null,
        cities,
        home_collection_supported: providerData.home_collection_supported !== false,
        centre_visit_supported: providerData.centre_visit_supported !== false,
        active: providerData.active !== false
      }])
      .select()
      .single();

    if (error) return { success: false, error: error.message };
    return { success: true, provider: data };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

export async function updateAdminProvider(id, providerData) {
  if (!id) return { success: false, error: 'Missing provider ID.' };
  if (!isSupabaseConfigured || !supabase) return { success: false, error: 'Supabase connection is not configured.' };

  const name = String(providerData?.name || '').trim();
  if (!name) return { success: false, error: 'Provider name is required.' };

  try {
    const cities = Array.isArray(providerData.cities)
      ? providerData.cities
      : String(providerData.cities || '')
          .split(',')
          .map((c) => c.trim())
          .filter(Boolean);

    const { data, error } = await supabase
      .from('service_providers')
      .update({
        name,
        slug: slugifyProviderName(providerData.slug || name),
        accreditation: String(providerData.accreditation || 'NABL Accredited').trim(),
        description: String(providerData.description || '').trim() || null,
        cities,
        home_collection_supported: providerData.home_collection_supported !== false,
        centre_visit_supported: providerData.centre_visit_supported !== false,
        active: providerData.active !== false,
        updated_at: new Date().toISOString()
      })
      .eq('id', id)
      .select()
      .single();

    if (error) return { success: false, error: error.message };
    return { success: true, provider: data };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

export async function toggleAdminProviderStatus(id, activeStatus) {
  if (!id) return { success: false, error: 'Missing provider ID.' };
  if (!isSupabaseConfigured || !supabase) return { success: false, error: 'Supabase connection is not configured.' };

  try {
    const { error } = await supabase
      .from('service_providers')
      .update({ active: Boolean(activeStatus), updated_at: new Date().toISOString() })
      .eq('id', id);

    if (error) return { success: false, error: error.message };
    return { success: true };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

export async function deleteAdminProvider(id) {
  if (!id) return { success: false, error: 'Missing provider ID.' };
  if (!isSupabaseConfigured || !supabase) return { success: false, error: 'Supabase connection is not configured.' };

  try {
    const { error } = await supabase
      .from('service_providers')
      .delete()
      .eq('id', id);

    if (error) return { success: false, error: error.message };
    return { success: true };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

/**
 * Fetch all tests/services assigned to a specific provider
 */
export async function fetchAdminProviderOfferings(providerId) {
  if (!providerId) return { success: false, error: 'Missing provider ID.', offerings: [] };
  if (!isSupabaseConfigured || !supabase) return { success: false, error: 'Supabase connection is not configured.', offerings: [] };

  try {
    const pageSize = 1000;
    const allRows = [];
    let from = 0;

    while (true) {
      const { data, error } = await supabase
        .from('provider_services')
        .select('*, services ( id, service_name, slug, category_name, service_code, mrp, selling_price )')
        .eq('provider_id', providerId)
        .order('updated_at', { ascending: false })
        .order('id', { ascending: true })
        .range(from, from + pageSize - 1);

      if (error) return { success: false, error: error.message, offerings: [] };
      const batch = data || [];
      allRows.push(...batch);
      if (batch.length < pageSize) break;
      from += pageSize;
    }

    return { success: true, offerings: allRows };
  } catch (err) {
    return { success: false, error: err.message, offerings: [] };
  }
}

export async function upsertAdminProviderOffering(payload) {
  if (!isSupabaseConfigured || !supabase) return { success: false, error: 'Supabase connection is not configured.' };
  if (!payload?.provider_id || !payload?.service_id) {
    return { success: false, error: 'Provider and service are required.' };
  }

  const sellingPrice = Number(payload.selling_price);
  if (!Number.isFinite(sellingPrice) || sellingPrice < 0) {
    return { success: false, error: 'Valid selling price is required.' };
  }
  const mrp = payload.mrp !== '' && payload.mrp != null ? Number(payload.mrp) : null;
  const b2bPrice = payload.b2b_price !== '' && payload.b2b_price != null ? Number(payload.b2b_price) : null;

  try {
    const row = {
      provider_id: payload.provider_id,
      service_id: payload.service_id,
      provider_test_code: String(payload.provider_test_code || '').trim() || null,
      mrp,
      selling_price: sellingPrice,
      b2b_price: b2bPrice,
      discount_percentage: computeDiscountLabel(mrp, sellingPrice, payload.discount_percentage),
      turnaround_time: String(payload.turnaround_time || '').trim() || 'Contact for TAT',
      home_collection_available: Boolean(payload.home_collection_available),
      centre_visit_required: Boolean(payload.centre_visit_required),
      notes: String(payload.notes || '').trim() || null,
      active: payload.active !== false,
      updated_at: new Date().toISOString()
    };

    const { data, error } = await supabase
      .from('provider_services')
      .upsert(row, { onConflict: 'provider_id,service_id' })
      .select('*, services ( id, service_name, slug, category_name, service_code, mrp, selling_price )')
      .single();

    if (error) return { success: false, error: error.message };
    return { success: true, offering: data };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

export async function deleteAdminProviderOffering(id) {
  if (!id) return { success: false, error: 'Missing offering ID.' };
  if (!isSupabaseConfigured || !supabase) return { success: false, error: 'Supabase connection is not configured.' };

  try {
    const { error } = await supabase
      .from('provider_services')
      .delete()
      .eq('id', id);

    if (error) return { success: false, error: error.message };
    return { success: true };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

/**
 * Fetch all branch locations for a specific provider
 */
export async function fetchAdminProviderLocations(providerId) {
  if (!providerId) return { success: false, error: 'Missing provider ID.', locations: [] };
  if (!isSupabaseConfigured || !supabase) return { success: false, error: 'Supabase connection is not configured.', locations: [] };

  try {
    const { data, error } = await supabase
      .from('provider_locations')
      .select('*')
      .eq('provider_id', providerId)
      .order('is_primary', { ascending: false })
      .order('created_at', { ascending: true });

    if (error) return { success: false, error: error.message, locations: [] };
    return { success: true, locations: data || [] };
  } catch (err) {
    return { success: false, error: err.message, locations: [] };
  }
}

export async function upsertAdminProviderLocation(payload) {
  if (!isSupabaseConfigured || !supabase) return { success: false, error: 'Supabase connection is not configured.' };
  if (!payload?.provider_id) return { success: false, error: 'Provider ID is required.' };
  const address = String(payload.address || '').trim();
  if (!address) return { success: false, error: 'Branch address is required.' };

  const lat = payload.latitude !== '' && payload.latitude != null ? Number(payload.latitude) : null;
  const lng = payload.longitude !== '' && payload.longitude != null ? Number(payload.longitude) : null;

  const row = {
    provider_id: payload.provider_id,
    branch_name: String(payload.branch_name || '').trim() || 'Main Branch',
    address,
    city: String(payload.city || 'Bengaluru').trim(),
    pincode: String(payload.pincode || '').trim() || null,
    latitude: Number.isFinite(lat) ? lat : null,
    longitude: Number.isFinite(lng) ? lng : null,
    is_primary: Boolean(payload.is_primary),
    active: payload.active !== false,
    updated_at: new Date().toISOString()
  };

  try {
    const query = payload.id
      ? supabase.from('provider_locations').update(row).eq('id', payload.id).select().single()
      : supabase.from('provider_locations').insert([row]).select().single();

    const { data, error } = await query;
    if (error) return { success: false, error: error.message };
    return { success: true, location: data };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

export async function deleteAdminProviderLocation(id) {
  if (!id) return { success: false, error: 'Missing location ID.' };
  if (!isSupabaseConfigured || !supabase) return { success: false, error: 'Supabase connection is not configured.' };

  try {
    const { error } = await supabase
      .from('provider_locations')
      .delete()
      .eq('id', id);

    if (error) return { success: false, error: error.message };
    return { success: true };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

export async function searchMasterServicesForAdmin(searchTerm = '', { limit = 100, offset = 0 } = {}) {
  if (!isSupabaseConfigured || !supabase) return { success: false, services: [], hasMore: false };
  const clean = String(searchTerm || '').trim();
  const safeLimit = Math.max(1, Math.min(500, Number(limit) || 100));
  const safeOffset = Math.max(0, Number(offset) || 0);
  try {
    let query = supabase
      .from('services')
      .select('id, service_name, slug, category_name, service_code, mrp, selling_price, turnaround_time, home_collection_available, centre_visit_required')
      .eq('active', true)
      .order('service_name', { ascending: true })
      .order('id', { ascending: true })
      .range(safeOffset, safeOffset + safeLimit);

    if (clean) {
      query = query.or(`service_name.ilike.%${clean}%,service_code.ilike.%${clean}%,category_name.ilike.%${clean}%`);
    }

    const { data, error } = await query;
    if (error) return { success: false, services: [], hasMore: false, error: error.message };
    const rows = data || [];
    const hasMore = rows.length > safeLimit;
    return { success: true, services: hasMore ? rows.slice(0, safeLimit) : rows, hasMore };
  } catch (err) {
    return { success: false, services: [], hasMore: false, error: err.message };
  }
}

/**
 * Fetch internal staff role assignments (Phase 1 RBAC)
 */
export async function fetchAdminStaffRoles() {
  if (!isSupabaseConfigured || !supabase) {
    return { success: false, error: 'Supabase connection is not configured.', roles: [] };
  }
  try {
    const { data, error } = await supabase.rpc('admin_list_staff_roles');
    if (error) {
      const msg = error.message || '';
      const migrationPending = error.code === 'PGRST202' || error.code === '42883' || msg.includes('admin_list_staff_roles');
      return {
        success: false,
        migrationPending,
        error: migrationPending
          ? 'Phase 1 RBAC SQL migration (20261219_phase1_rbac_and_auth.sql) has not been executed yet.'
          : msg,
        roles: []
      };
    }
    return { success: true, roles: data || [] };
  } catch (err) {
    return { success: false, error: err.message, roles: [] };
  }
}

/**
 * Assign or update an internal employee role by email (Phase 1 RBAC)
 */
export async function setAdminStaffRole({ email, roleCode, isActive = true }) {
  if (!isSupabaseConfigured || !supabase) {
    return { success: false, error: 'Supabase connection is not configured.' };
  }
  try {
    const { data, error } = await supabase.rpc('admin_set_user_role', {
      p_email: email,
      p_role_code: roleCode,
      p_is_active: Boolean(isActive)
    });
    if (error) return { success: false, error: error.message };
    return { success: true, data };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

/**
 * Remove an internal employee role assignment by ID
 */
export async function deleteAdminStaffRole(id) {
  if (!id) return { success: false, error: 'Missing role assignment ID.' };
  if (!isSupabaseConfigured || !supabase) {
    return { success: false, error: 'Supabase connection is not configured.' };
  }
  try {
    const { error } = await supabase.from('user_roles').delete().eq('id', id);
    if (error) return { success: false, error: error.message };
    return { success: true };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

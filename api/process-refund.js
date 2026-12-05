import { Buffer } from 'node:buffer';
import {
  applyPaymentCors,
  createServiceRoleClient,
  getAuthenticatedUser,
  getRazorpayCredentials
} from '../src/server/payment-utils.js';

export async function handleProcessRefund(req, res) {
  if (!applyPaymentCors(req, res)) return;
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  let supabase;
  try {
    supabase = createServiceRoleClient();
  } catch (error) {
    console.error('Process refund client error:', error.message);
    return res.status(503).json({ error: 'Server configuration error.' });
  }

  const user = await getAuthenticatedUser(req, supabase);
  if (!user) {
    return res.status(401).json({ error: 'Authentication required.' });
  }

  let isAdmin =
    user.app_metadata?.role === 'admin' ||
    user.user_metadata?.role === 'admin';
  if (!isAdmin) {
    const { data: patientRow } = await supabase
      .from('patients')
      .select('is_admin')
      .eq('user_id', user.id)
      .maybeSingle();
    if (patientRow?.is_admin === true) isAdmin = true;
  }
  if (!isAdmin) {
    return res.status(403).json({ error: 'Admin privileges required.' });
  }

  const {
    refund_id: refundId,
    approved_amount: rawApprovedAmount,
    admin_notes: adminNotes
  } = req.body || {};

  if (typeof refundId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(refundId)) {
    return res.status(400).json({ error: 'Valid refund_id is required.' });
  }

  const { data: refundReq, error: reqLookupError } = await supabase
    .from('refund_requests')
    .select('*')
    .eq('id', refundId)
    .maybeSingle();

  if (reqLookupError || !refundReq) {
    return res.status(404).json({ error: 'Refund request not found.' });
  }

  if (['PROCESSED', 'REJECTED', 'CANCELLED_ONLY'].includes(refundReq.status)) {
    return res.status(409).json({ error: `Refund request is already finalized (${refundReq.status}).` });
  }

  if (refundReq.refund_type !== 'RAZORPAY_ONLINE') {
    return res.status(400).json({ error: 'Only RAZORPAY_ONLINE refund requests can be processed via Razorpay.' });
  }

  const { data: order, error: orderError } = await supabase
    .from('orders')
    .select('id, order_code, patient_id, total_amount, order_status, payment_status')
    .eq('id', refundReq.order_id)
    .maybeSingle();

  if (orderError || !order) {
    return res.status(404).json({ error: 'Linked order not found.' });
  }

  const refundRupees = Number(rawApprovedAmount ?? refundReq.requested_amount ?? order.total_amount);
  if (!Number.isFinite(refundRupees) || refundRupees <= 0 || refundRupees > Number(order.total_amount)) {
    return res.status(400).json({ error: `Approved amount must be between ₹1 and ₹${order.total_amount}.` });
  }

  // Ensure order and active collection jobs are cancelled
  await supabase
    .from('orders')
    .update({ order_status: 'CANCELLED', updated_at: new Date().toISOString() })
    .eq('id', order.id);

  await supabase.rpc('cancel_order_collection_jobs_internal', {
    p_order_id: order.id,
    p_actor_id: user.id,
    p_reason: refundReq.reason || 'Order refunded by admin'
  });

  // Restore any redeemed wallet coins if not yet restored
  let coinsRestored = Boolean(refundReq.coins_restored);
  if (Number(refundReq.coins_to_restore) > 0 && !coinsRestored) {
    const { data: restoreData } = await supabase.rpc('restore_wallet_coins_atomic', {
      p_patient_id: refundReq.patient_id,
      p_order_id: order.id,
      p_description: `Restored Health Coins from refunded order ${order.order_code}`
    });
    if (restoreData?.success) coinsRestored = true;
  }

  // Locate Razorpay payment ID
  let razorpayPaymentId = refundReq.razorpay_payment_id;
  if (!razorpayPaymentId) {
    const { data: paymentRow } = await supabase
      .from('payments')
      .select('razorpay_payment_id, payment_mode')
      .eq('order_id', order.id)
      .eq('payment_status', 'PAID')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    razorpayPaymentId = paymentRow?.razorpay_payment_id || null;
  }

  const isDemoMode = refundReq.payment_mode === 'DEMO' || !razorpayPaymentId || razorpayPaymentId.startsWith('demo_');

  let razorpayRefundId = null;
  let finalStatus = 'PROCESSING';

  if (isDemoMode) {
    razorpayRefundId = `demo_rfnd_${refundId.slice(0, 12)}`;
    finalStatus = 'PROCESSED';
  } else {
    let credentials;
    try {
      credentials = getRazorpayCredentials();
    } catch (err) {
      return res.status(503).json({ error: err.message });
    }

    try {
      const rzpRes = await fetch(
        `https://api.razorpay.com/v1/payments/${encodeURIComponent(razorpayPaymentId)}/refund`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Basic ${Buffer.from(`${credentials.keyId}:${credentials.keySecret}`).toString('base64')}`
          },
          body: JSON.stringify({
            amount: Math.round(refundRupees * 100),
            speed: 'normal',
            notes: {
              order_code: order.order_code,
              refund_request_id: refundId,
              reason: String(refundReq.reason || '').slice(0, 120)
            }
          })
        }
      );

      const rzpBody = await rzpRes.json();
      if (!rzpRes.ok) {
        const errMsg = rzpBody?.error?.description || 'Razorpay refund API rejected the request.';
        await supabase
          .from('refund_requests')
          .update({
            status: 'FAILED',
            admin_notes: errMsg,
            processed_by: user.id,
            processed_at: new Date().toISOString()
          })
          .eq('id', refundId);
        return res.status(502).json({ error: errMsg });
      }

      razorpayRefundId = rzpBody.id || null;
      finalStatus = rzpBody.status === 'processed' ? 'PROCESSED' : 'PROCESSING';
    } catch (err) {
      console.error('Razorpay refund request failed:', err);
      return res.status(502).json({ error: 'Could not reach Razorpay refund API.' });
    }
  }

  const nowIso = new Date().toISOString();
  const { error: updateReqError } = await supabase
    .from('refund_requests')
    .update({
      status: finalStatus,
      approved_amount: refundRupees,
      razorpay_payment_id: razorpayPaymentId,
      razorpay_refund_id: razorpayRefundId,
      coins_restored: coinsRestored,
      admin_notes: adminNotes ? String(adminNotes).trim() : refundReq.admin_notes,
      processed_by: user.id,
      processed_at: nowIso
    })
    .eq('id', refundId);

  if (updateReqError) {
    return res.status(500).json({ error: 'Razorpay refund initiated, but failed to update refund record.' });
  }

  if (finalStatus === 'PROCESSED') {
    await Promise.all([
      supabase.from('orders').update({ payment_status: 'REFUNDED', updated_at: nowIso }).eq('id', order.id),
      supabase.from('payments').update({ payment_status: 'REFUNDED', updated_at: nowIso }).eq('order_id', order.id).eq('payment_status', 'PAID')
    ]);
  }

  return res.status(200).json({
    success: true,
    refund_id: refundId,
    status: finalStatus,
    razorpay_refund_id: razorpayRefundId,
    approved_amount: refundRupees
  });
}

export default handleProcessRefund;

import crypto from 'node:crypto';
import { Buffer } from 'node:buffer';
import {
  constantTimeHexEquals,
  createServiceRoleClient,
  ensureRazorpayPaymentCaptured,
  getServerEnv,
  getRazorpayCredentials,
  isMatchingCapturedPayment
} from '../src/server/payment-utils.js';

export const config = { api: { bodyParser: false } };

async function readRawBody(req) {
  if (Buffer.isBuffer(req.rawBody)) return req.rawBody;

  const chunks = [];
  let length = 0;
  for await (const chunk of req) {
    length += chunk.length;
    if (length > 1024 * 1024) throw new Error('Webhook payload exceeds the allowed size.');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function recordPromoUsage(supabase, order) {
  if (!order.promo_code || Number(order.promo_discount) <= 0) return null;

  const { data: promo, error: promoLookupError } = await supabase
    .from('promo_codes')
    .select('id')
    .eq('code', order.promo_code)
    .maybeSingle();
  if (promoLookupError || !promo?.id) {
    throw new Error(promoLookupError?.message || 'Applied promotion was not found.');
  }

  const { data: promoRecorded, error } = await supabase.rpc('record_promo_code_usage_atomic', {
    p_code_id: promo.id,
    p_order_id: order.id,
    p_patient_id: order.patient_id,
    p_discount_applied: order.promo_discount
  });
  if (error || promoRecorded !== true) throw error || new Error('Applied promotion usage was not recorded.');
}

export async function handleRazorpayWebhook(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const webhookSecret = getServerEnv('RAZORPAY_WEBHOOK_SECRET')?.trim() || null;
  if (!webhookSecret) {
    console.error('Razorpay webhook secret is not configured.');
    return res.status(503).json({ error: 'Webhook processing is not configured.' });
  }

  let rawBody;
  try {
    rawBody = await readRawBody(req);
  } catch (error) {
    return res.status(413).json({ error: error.message });
  }

  const signature = req.headers['x-razorpay-signature'];
  const expectedSignature = crypto.createHmac('sha256', webhookSecret).update(rawBody).digest('hex');
  if (!constantTimeHexEquals(expectedSignature, signature)) {
    return res.status(400).json({ error: 'Invalid webhook signature.' });
  }

  let payload;
  try {
    payload = JSON.parse(rawBody.toString('utf8'));
  } catch {
    return res.status(400).json({ error: 'Invalid JSON payload.' });
  }

  const event = payload.event;
  if (!['payment.captured', 'order.paid', 'payment.failed', 'refund.created', 'refund.processed', 'refund.failed'].includes(event)) {
    return res.status(200).json({ status: 'ignored', event });
  }

  let supabase;
  let credentials;
  try {
    supabase = createServiceRoleClient();
    credentials = getRazorpayCredentials();
  } catch (error) {
    console.error('Webhook configuration error:', error.message);
    return res.status(503).json({ error: 'Webhook processing is not configured.' });
  }

  if (event.startsWith('refund.')) {
    const refundEntity = payload.payload?.refund?.entity;
    const razorpayRefundId = refundEntity?.id;
    const razorpayPaymentId = refundEntity?.payment_id;
    if (!razorpayRefundId && !razorpayPaymentId) {
      return res.status(200).json({ status: 'ignored', reason: 'Missing refund identifiers.' });
    }

    let refundQuery = supabase.from('refund_requests').select('id, order_id, status');
    refundQuery = razorpayRefundId
      ? refundQuery.eq('razorpay_refund_id', razorpayRefundId)
      : refundQuery.eq('razorpay_payment_id', razorpayPaymentId);
    const { data: refundRow, error: refundLookupErr } = await refundQuery.order('created_at', { ascending: false }).limit(1).maybeSingle();

    if (refundLookupErr || !refundRow) {
      return res.status(200).json({ status: 'ignored', reason: 'Refund request not found.' });
    }

    const nowIso = new Date().toISOString();
    if (event === 'refund.processed') {
      await Promise.all([
        supabase.from('refund_requests').update({
          status: 'PROCESSED',
          razorpay_refund_id: razorpayRefundId || undefined,
          processed_at: nowIso
        }).eq('id', refundRow.id),
        supabase.from('orders').update({ payment_status: 'REFUNDED', updated_at: nowIso }).eq('id', refundRow.order_id),
        supabase.from('payments').update({ payment_status: 'REFUNDED', updated_at: nowIso }).eq('order_id', refundRow.order_id).eq('payment_status', 'PAID')
      ]);
    } else if (event === 'refund.failed') {
      const failMsg = refundEntity?.failure_reason || 'Razorpay refund failed.';
      await supabase.from('refund_requests').update({
        status: 'FAILED',
        admin_notes: String(failMsg).slice(0, 500)
      }).eq('id', refundRow.id);
    } else if (event === 'refund.created' && refundRow.status === 'REQUESTED') {
      await supabase.from('refund_requests').update({
        status: 'PROCESSING',
        razorpay_refund_id: razorpayRefundId || undefined
      }).eq('id', refundRow.id);
    }

    return res.status(200).json({ status: 'processed', event });
  }

  const paymentEntity = payload.payload?.payment?.entity;
  const orderEntity = payload.payload?.order?.entity;
  const razorpayOrderId = paymentEntity?.order_id || orderEntity?.id;
  const razorpayPaymentId = paymentEntity?.id || orderEntity?.payment_id;
  if (!razorpayOrderId || !razorpayPaymentId) {
    return res.status(200).json({ status: 'ignored', reason: 'Missing payment identifiers.' });
  }

  const { data: payments, error: paymentLookupError } = await supabase
    .from('payments')
    .select('order_id, amount, payment_status, payment_mode, payment_method, razorpay_payment_id')
    .eq('razorpay_order_id', razorpayOrderId)
    .limit(2);
  if (paymentLookupError) {
    console.error('Webhook payment lookup failed:', paymentLookupError.message);
    return res.status(500).json({ error: 'Could not load the payment record.' });
  }
  if (!payments?.length) return res.status(200).json({ status: 'ignored', reason: 'Unknown Razorpay order.' });
  if (payments.length !== 1) return res.status(409).json({ error: 'Razorpay order is linked to multiple payment records.' });

  const storedPayment = payments[0];
  if (storedPayment.payment_mode !== 'LIVE' || String(storedPayment.payment_method || '').toUpperCase() === 'COD') {
    return res.status(200).json({ status: 'ignored', reason: 'Not a live online payment.' });
  }

  const { data: order, error: orderLookupError } = await supabase
    .from('orders')
    .select('id, patient_id, customer_name, customer_phone, total_amount, payment_status, order_code, promo_code, promo_discount')
    .eq('id', storedPayment.order_id)
    .maybeSingle();
  if (orderLookupError || !order) {
    console.error('Webhook order lookup failed:', orderLookupError?.message || 'Order missing');
    return res.status(500).json({ error: 'Could not load the order record.' });
  }
  if (Number(storedPayment.amount) !== Number(order.total_amount)) {
    console.error('Webhook amount does not match stored order.');
    return res.status(409).json({ error: 'Payment amount does not match the order.' });
  }

  if (event === 'payment.failed') {
    if (storedPayment.payment_status === 'PAID' || order.payment_status === 'PAID') {
      return res.status(200).json({ status: 'ignored', reason: 'Order is already paid.' });
    }

    const failureReason = typeof paymentEntity?.error_description === 'string'
      ? paymentEntity.error_description.slice(0, 500)
      : 'Payment failed.';
    const [{ error: paymentUpdateError }, { error: orderUpdateError }] = await Promise.all([
      supabase.from('payments')
        .update({ payment_status: 'FAILED', error_message: failureReason, updated_at: new Date().toISOString() })
        .eq('order_id', order.id)
        .eq('razorpay_order_id', razorpayOrderId)
        .neq('payment_status', 'PAID'),
      supabase.from('orders')
        .update({ payment_status: 'FAILED', updated_at: new Date().toISOString() })
        .eq('id', order.id)
        .neq('payment_status', 'PAID')
    ]);
    if (paymentUpdateError || orderUpdateError) {
      console.error('Webhook failure update failed:', paymentUpdateError?.message || orderUpdateError?.message);
      return res.status(500).json({ error: 'Could not update the failed payment.' });
    }
    return res.status(200).json({ status: 'processed', event });
  }

  let razorpayPayment;
  try {
    razorpayPayment = await ensureRazorpayPaymentCaptured(
      razorpayPaymentId,
      razorpayOrderId,
      order.total_amount,
      credentials.keyId,
      credentials.keySecret
    );
  } catch (error) {
    console.error('Webhook Razorpay payment lookup failed:', error.message);
    return res.status(502).json({ error: 'Could not confirm payment status with Razorpay.' });
  }
  if (!isMatchingCapturedPayment(razorpayPayment, razorpayOrderId, order.total_amount)) {
    return res.status(409).json({ error: 'Captured payment does not match the order.' });
  }
  if (storedPayment.payment_status === 'PAID' && storedPayment.razorpay_payment_id !== razorpayPaymentId) {
    return res.status(409).json({ error: 'A different payment is already recorded for this order.' });
  }

  const { error: confirmationError } = await supabase.rpc('verify_and_confirm_order_payment', {
    p_order_id: order.id,
    p_razorpay_order_id: razorpayOrderId,
    p_razorpay_payment_id: razorpayPaymentId,
    p_razorpay_signature: 'webhook_verified',
    p_payment_method: razorpayPayment.method || 'unknown',
    p_payment_mode: 'LIVE'
  });
  if (confirmationError) {
    console.error('Webhook payment confirmation failed:', confirmationError.message);
    return res.status(500).json({ error: 'Could not confirm the paid order.' });
  }

  try {
    await recordPromoUsage(supabase, order);
  } catch (error) {
    console.error('Webhook promo recording failed:', error.message);
    return res.status(500).json({ error: 'Payment is complete, but promotion recording failed.' });
  }

  return res.status(200).json({ status: 'processed', event });
}

export default handleRazorpayWebhook;

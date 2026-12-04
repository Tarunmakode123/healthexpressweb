import {
  applyPaymentCors,
  constantTimeHexEquals,
  createRazorpaySignature,
  createServiceRoleClient,
  ensureRazorpayPaymentCaptured,
  getAuthenticatedUser,
  getRazorpayCredentials,
  isMatchingCapturedPayment
} from '../src/server/payment-utils.js';

export async function handleVerifyRazorpayPayment(req, res) {
  if (!applyPaymentCors(req, res)) return;
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  let supabase;
  let credentials;
  try {
    supabase = createServiceRoleClient();
    credentials = getRazorpayCredentials();
  } catch (error) {
    console.error('Payment verification configuration error:', error.message);
    return res.status(503).json({ error: 'Secure payment verification is not configured.' });
  }

  let user;
  try {
    user = await getAuthenticatedUser(req, supabase);
  } catch (error) {
    console.error('Payment verification authentication lookup failed:', error.message);
    return res.status(503).json({ error: 'Could not verify your session. Please try again.' });
  }
  if (!user) return res.status(401).json({ error: 'Please sign in with mobile OTP.' });

  const {
    order_id: orderId,
    razorpay_order_id: razorpayOrderId,
    razorpay_payment_id: razorpayPaymentId,
    razorpay_signature: razorpaySignature
  } = req.body || {};
  if (typeof orderId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(orderId)
    || typeof razorpayOrderId !== 'string' || !/^order_[\w-]{1,60}$/.test(razorpayOrderId)
    || typeof razorpayPaymentId !== 'string' || !/^pay_[\w-]{1,60}$/.test(razorpayPaymentId)
    || typeof razorpaySignature !== 'string' || !/^[\da-f]{64}$/i.test(razorpaySignature)) {
    return res.status(400).json({ error: 'Missing required payment verification details.' });
  }

  const expectedSignature = createRazorpaySignature(razorpayOrderId, razorpayPaymentId, credentials.keySecret);
  if (!constantTimeHexEquals(expectedSignature, razorpaySignature)) {
    return res.status(400).json({ error: 'Payment signature verification failed.' });
  }

  const { data: payments, error: paymentLookupError } = await supabase
    .from('payments')
    .select('order_id, amount, payment_status, payment_method, payment_mode, razorpay_payment_id')
    .eq('razorpay_order_id', razorpayOrderId)
    .limit(2);
  if (paymentLookupError) {
    console.error('Payment record lookup failed:', paymentLookupError.message);
    return res.status(500).json({ error: 'Could not verify the payment record.' });
  }
  if (!payments || payments.length !== 1 || payments[0].order_id !== orderId) {
    return res.status(403).json({ error: 'Payment does not match this order.' });
  }

  const storedPayment = payments[0];
  if (storedPayment.payment_mode !== 'LIVE' || String(storedPayment.payment_method || '').toUpperCase() === 'COD') {
    return res.status(400).json({ error: 'This order is not a live online payment.' });
  }

  const { data: order, error: orderLookupError } = await supabase
    .from('orders')
    .select('id, user_id, patient_id, customer_name, customer_phone, total_amount, payment_status, order_code, promo_code, promo_discount')
    .eq('id', orderId)
    .maybeSingle();
  if (orderLookupError) {
    console.error('Order lookup failed:', orderLookupError.message);
    return res.status(500).json({ error: 'Could not verify the order record.' });
  }
  if (!order || order.user_id !== user.id) {
    return res.status(403).json({ error: 'Order does not belong to this account.' });
  }

  if (Number(storedPayment.amount) !== Number(order.total_amount)) {
    return res.status(400).json({ error: 'Stored payment amount does not match the order.' });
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
    console.error('Razorpay payment lookup failed:', error.message);
    return res.status(502).json({ error: 'Could not confirm payment status with Razorpay.' });
  }
  if (!isMatchingCapturedPayment(razorpayPayment, razorpayOrderId, order.total_amount)) {
    return res.status(400).json({ error: 'Razorpay has not captured the expected amount for this order.' });
  }
  if (storedPayment.payment_status === 'PAID' && storedPayment.razorpay_payment_id !== razorpayPaymentId) {
    return res.status(409).json({ error: 'A different payment is already recorded for this order.' });
  }

  const { data: confirmation, error: confirmationError } = await supabase.rpc('verify_and_confirm_order_payment', {
    p_order_id: orderId,
    p_razorpay_order_id: razorpayOrderId,
    p_razorpay_payment_id: razorpayPaymentId,
    p_razorpay_signature: razorpaySignature,
    p_payment_method: razorpayPayment.method || 'unknown',
    p_payment_mode: 'LIVE'
  });
  if (confirmationError) {
    console.error('Payment confirmation failed:', confirmationError.message);
    return res.status(500).json({ error: 'Payment was verified but the order could not be updated. Please contact support.' });
  }

  if (order.promo_code && Number(order.promo_discount) > 0) {
    const { data: promo, error: promoLookupError } = await supabase
      .from('promo_codes')
      .select('id')
      .eq('code', order.promo_code)
      .maybeSingle();
    if (promoLookupError || !promo?.id) {
      console.error('Applied promo could not be resolved:', promoLookupError?.message || 'Promo missing');
      return res.status(500).json({ error: 'Payment is complete, but the promotion could not be recorded. Please contact support.' });
    }

    const { data: promoRecorded, error: promoError } = await supabase.rpc('record_promo_code_usage_atomic', {
      p_code_id: promo.id,
      p_order_id: orderId,
      p_patient_id: order.patient_id,
      p_discount_applied: order.promo_discount
    });
    if (promoError || promoRecorded !== true) {
      console.error('Applied promo usage recording failed:', promoError.message);
      return res.status(500).json({ error: 'Payment is complete, but the promotion could not be recorded. Please contact support.' });
    }
  }

  return res.status(200).json({
    success: true,
    isValid: true,
    already_verified: confirmation?.already_verified || false,
    order_id: orderId,
    order_code: order.order_code,
    customer_name: order.customer_name,
    customer_phone: order.customer_phone,
    total_amount: order.total_amount,
    payment_status: 'PAID',
    order_status: 'CONFIRMED',
    payment_mode: 'LIVE'
  });
}

export default handleVerifyRazorpayPayment;

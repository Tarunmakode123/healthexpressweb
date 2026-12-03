import { Buffer } from 'node:buffer';
import { validateCartTotal } from '../src/services/catalogPriceValidator.js';
import { validateAndNormalizeInternationalPhone } from '../src/utils/phone.js';
import {
  applyPaymentCors,
  canLinkPatientToVerifiedAccount,
  createServiceRoleClient,
  findOwnedPatientProfilesForPhone,
  getAuthenticatedUser,
  getRazorpayCredentials
} from '../src/server/payment-utils.js';

async function createRazorpayOrder({ amount, itemCount, promoCode, promoDiscount, coinsUsed, coinDiscount }) {
  const { keyId, keySecret } = getRazorpayCredentials();
  const response = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      amount: Math.round(amount * 100),
      currency: 'INR',
      receipt: `hex_${Date.now()}`,
      notes: {
        item_count: itemCount,
        promo_code: promoCode || 'NONE',
        promo_discount: promoDiscount,
        coins_used: coinsUsed,
        coin_discount: coinDiscount
      }
    })
  });
  const result = await response.json().catch(() => null);

  if (!response.ok || !result?.id?.startsWith('order_')) {
    const errorDetails = [
      `HTTP ${response.status}`,
      result?.error?.code,
      result?.error?.reason,
      result?.error?.field,
      result?.error?.description
    ].filter((value) => typeof value === 'string' && value).join(', ');
    throw new Error(`Razorpay order request failed (${errorDetails || 'invalid response'}).`);
  }
  return { orderId: result.id, keyId };
}

export async function handleCreateRazorpayOrder(req, res) {
  if (!applyPaymentCors(req, res)) return;
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  let supabase;
  try {
    supabase = createServiceRoleClient();
  } catch (error) {
    console.error('Checkout configuration error:', error.message);
    return res.status(503).json({ error: 'Secure checkout is not configured.' });
  }

  let user;
  try {
    user = await getAuthenticatedUser(req, supabase);
  } catch (error) {
    console.error('Checkout authentication lookup failed:', error.message);
    return res.status(503).json({ error: 'Could not verify your session. Please try again.' });
  }
  if (!user) return res.status(401).json({ error: 'Please sign in with mobile OTP before checkout.' });

  const body = req.body || {};
  const paymentMethod = String(body.paymentMethod || '').toUpperCase();
  if (!['COD', 'ONLINE'].includes(paymentMethod)) {
    return res.status(400).json({ error: 'Unsupported payment method.' });
  }

  const customerName = typeof body.customerName === 'string' ? body.customerName.trim() : '';
  const phoneValidation = validateAndNormalizeInternationalPhone(body.customerPhone);
  if (customerName.length < 2 || customerName.length > 200 || !phoneValidation.isValid) {
    return res.status(400).json({ error: 'Enter a valid patient name and phone number.' });
  }
  if (body.promoCode !== undefined && body.promoCode !== null
    && (typeof body.promoCode !== 'string' || body.promoCode.trim().length > 64)) {
    return res.status(400).json({ error: 'Invalid promo code.' });
  }
  if (!Array.isArray(body.items)) {
    return res.status(400).json({ error: 'Invalid basket.' });
  }
  if (body.customerEmail !== undefined && body.customerEmail !== null && typeof body.customerEmail !== 'string') {
    return res.status(400).json({ error: 'Invalid email address.' });
  }

  const deliveryAddress = typeof body.deliveryAddress === 'string' ? body.deliveryAddress.trim() : '';
  const landmark = typeof body.landmark === 'string' ? body.landmark.trim() : '';
  const pincode = typeof body.pincode === 'string' ? body.pincode.trim() : '';
  if (!deliveryAddress || deliveryAddress.length > 1000 || landmark.length > 200 || !/^\d{6}$/.test(pincode)) {
    return res.status(400).json({ error: 'Enter a valid Bengaluru address and 6-digit pincode.' });
  }

  const { data: ownedPatientProfiles, error: ownedPatientProfilesError } = await supabase
    .from('patients')
    .select('id, user_id, phone_e164')
    .eq('user_id', user.id);
  if (ownedPatientProfilesError) {
    console.error('Checkout patient lookup failed:', ownedPatientProfilesError.message);
    return res.status(500).json({ error: 'Could not validate the patient profile.' });
  }

  const matchingOwnedProfiles = findOwnedPatientProfilesForPhone(
    ownedPatientProfiles,
    user.id,
    phoneValidation.phone_e164
  );
  if (matchingOwnedProfiles.length > 1) {
    return res.status(409).json({ error: 'Multiple patient profiles match this account and phone. Please contact support.' });
  }

  let patient = matchingOwnedProfiles[0] || null;
  if (!patient) {
    const { data: matchingPhonePatient, error: patientError } = await supabase
      .from('patients')
      .select('id, user_id, phone_e164')
      .eq('phone_e164', phoneValidation.phone_e164)
      .maybeSingle();
    if (patientError) {
      console.error('Checkout patient lookup failed:', patientError.message);
      return res.status(500).json({ error: 'Could not validate the patient profile.' });
    }
    patient = matchingPhonePatient;
  }

  if (patient?.user_id && patient.user_id !== user.id) {
    return res.status(403).json({ error: 'This patient profile belongs to another account.' });
  }
  const canLinkPatient = canLinkPatientToVerifiedAccount(user, phoneValidation.phone_e164);

  const coinsRequested = Number(body.coinsToUse || 0);
  if (!Number.isSafeInteger(coinsRequested) || coinsRequested < 0) {
    return res.status(400).json({ error: 'Invalid Health Coins amount.' });
  }

  let walletBalance = 0;
  let walletSettings = null;
  if (coinsRequested > 0) {
    if (!patient) return res.status(400).json({ error: 'A patient profile is required to redeem Health Coins.' });
    if (patient.user_id !== user.id && !canLinkPatient) {
      return res.status(403).json({ error: 'Verify the patient phone with OTP before redeeming their Health Coins.' });
    }

    const [{ data: wallet, error: walletError }, { data: settings, error: settingsError }] = await Promise.all([
      supabase.from('wallet_accounts').select('coin_balance').eq('patient_id', patient.id).maybeSingle(),
      supabase.from('wallet_settings').select('*').limit(1).maybeSingle()
    ]);
    if (walletError || settingsError || !settings) {
      console.error('Checkout wallet lookup failed:', walletError?.message || settingsError?.message || 'Settings missing');
      return res.status(503).json({ error: 'Health Coins could not be verified. Please try again or remove them.' });
    }

    walletBalance = Number(wallet?.coin_balance || 0);
    if (!Number.isFinite(walletBalance) || walletBalance < 0) {
      return res.status(503).json({ error: 'Health Coins balance is invalid. Please try again.' });
    }
    walletSettings = settings;
    if (!walletSettings.redemption_enabled) {
      return res.status(400).json({ error: 'Health Coins redemption is currently disabled.' });
    }
  }

  let cartValidation;
  try {
    cartValidation = await validateCartTotal(
      body.items,
      body.promoCode || null,
      coinsRequested,
      walletBalance,
      walletSettings || undefined,
      { supabaseClient: supabase, strictCatalog: true }
    );
  } catch (error) {
    console.error('Checkout price validation failed:', error.message);
    return res.status(503).json({ error: 'Could not securely validate basket prices. Please try again.' });
  }
  if (!cartValidation.isValid || cartValidation.error) {
    return res.status(400).json({ error: cartValidation.error || 'Invalid basket.' });
  }
  if (paymentMethod === 'ONLINE' && cartValidation.verifiedTotal <= 0) {
    return res.status(400).json({ error: 'Online payment requires a positive amount. Choose COD or remove discounts.' });
  }

  const {
    verifiedTotal,
    verifiedSubtotal,
    promoDiscount,
    coinDiscount,
    coinsUsed,
    promoCodeApplied,
    validatedItems
  } = cartValidation;

  let razorpayOrderId = null;
  let keyId = null;
  if (paymentMethod === 'ONLINE') {
    try {
      const razorpayOrder = await createRazorpayOrder({
        amount: verifiedTotal,
        itemCount: validatedItems.length,
        promoCode: promoCodeApplied?.code,
        promoDiscount,
        coinsUsed,
        coinDiscount
      });
      razorpayOrderId = razorpayOrder.orderId;
      keyId = razorpayOrder.keyId;
    } catch (error) {
      console.error('Razorpay order creation failed:', error.message);
      return res.status(502).json({ error: 'Could not start Razorpay checkout. Please try again.' });
    }
  }

  const { data: createdOrder, error: orderError } = await supabase.rpc('create_checkout_order', {
    p_customer_name: customerName,
    p_customer_phone: patient?.phone_e164 || phoneValidation.phone_e164,
    p_customer_email: typeof body.customerEmail === 'string' ? body.customerEmail.trim() || null : null,
    p_city: 'Bengaluru',
    p_items: validatedItems,
    p_total_amount: verifiedTotal,
    p_razorpay_order_id: razorpayOrderId,
    p_payment_mode: paymentMethod === 'COD' ? 'COD' : 'LIVE',
    p_user_id: canLinkPatient ? user.id : null,
    p_payment_method: paymentMethod,
    p_coins_used: coinsUsed,
    p_coin_discount: coinDiscount,
    p_promo_code: promoCodeApplied?.code || null,
    p_promo_discount: promoDiscount,
    p_delivery_address: deliveryAddress || 'Bengaluru',
    p_landmark: landmark || null,
    p_pincode: pincode,
    p_scheduled_date: typeof body.scheduledDate === 'string' ? body.scheduledDate || null : null,
    p_scheduled_slot: typeof body.scheduledSlot === 'string' ? body.scheduledSlot || null : null
  });
  if (orderError || !createdOrder?.order_id) {
    console.error('Checkout order creation failed:', orderError?.message || 'Missing order ID');
    return res.status(500).json({ error: 'Could not create your order. Please try again.' });
  }

  if (!canLinkPatient) {
    const { data: linkedOrder, error: linkError } = await supabase
      .from('orders')
      .update({ user_id: user.id })
      .eq('id', createdOrder.order_id)
      .is('user_id', null)
      .select('id')
      .maybeSingle();
    if (linkError || !linkedOrder) {
      console.error('Checkout account association failed:', linkError?.code || 'Order was not updated');
      return res.status(500).json({ error: 'Could not securely associate your order with this account.' });
    }
  }

  return res.status(200).json({
    success: true,
    mode: paymentMethod === 'COD' ? 'COD' : 'LIVE',
    key_id: keyId,
    order: {
      order_id: createdOrder.order_id,
      order_code: createdOrder.order_code,
      patient_id: createdOrder.patient_id,
      razorpay_order_id: createdOrder.razorpay_order_id,
      subtotal: verifiedSubtotal,
      promo_discount: promoDiscount,
      promo_code: promoCodeApplied?.code || null,
      coin_discount: coinDiscount,
      coins_used: coinsUsed,
      total_amount: verifiedTotal,
      currency: 'INR',
      payment_method: paymentMethod,
      payment_mode: paymentMethod === 'COD' ? 'COD' : 'LIVE',
      payment_status: 'PENDING',
      order_status: paymentMethod === 'COD' ? 'CONFIRMED' : 'PENDING',
      items: validatedItems,
      customer_name: customerName,
      customer_phone: phoneValidation.phone_e164,
      delivery_address: deliveryAddress || 'Bengaluru',
      landmark: landmark || null,
      pincode,
      scheduled_date: body.scheduledDate || null,
      scheduled_slot: body.scheduledSlot || null
    }
  });
}

export default handleCreateRazorpayOrder;

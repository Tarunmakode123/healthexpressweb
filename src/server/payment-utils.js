import crypto from 'node:crypto';
import { Buffer } from 'node:buffer';
import { createClient } from '@supabase/supabase-js';
import { validateAndNormalizeInternationalPhone } from '../utils/phone.js';

export function getServerEnv(name) {
  if (typeof process !== 'undefined' && process.env?.[name]) return process.env[name];
  if (globalThis.Deno?.env?.get) return globalThis.Deno.env.get(name) || null;
  return null;
}

export function createServiceRoleClient() {
  const url = getServerEnv('SUPABASE_URL');
  const serviceRoleKey = getServerEnv('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !serviceRoleKey) {
    throw new Error('Server-side Supabase credentials are not configured.');
  }

  return createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
}

export async function getAuthenticatedUser(req, supabase) {
  const authorization = req.headers.authorization || req.headers.Authorization || '';
  const match = /^Bearer\s+(.+)$/i.exec(authorization);
  if (!match) return null;

  const { data, error } = await supabase.auth.getUser(match[1]);
  if (error || !data?.user?.id) return null;
  return data.user;
}

export function canLinkPatientToVerifiedAccount(user, patientPhone) {
  if (!user?.phone_confirmed_at || typeof user.phone !== 'string') return false;
  const verifiedPhone = validateAndNormalizeInternationalPhone(user.phone);
  return verifiedPhone.isValid && verifiedPhone.phone_e164 === patientPhone;
}

export function findOwnedPatientProfilesForPhone(patients, userId, phoneE164) {
  if (!Array.isArray(patients) || !userId || !phoneE164) return [];

  return patients.filter((patient) => {
    if (patient?.user_id !== userId || typeof patient.phone_e164 !== 'string') return false;
    const patientPhone = validateAndNormalizeInternationalPhone(patient.phone_e164);
    return patientPhone.isValid && patientPhone.phone_e164 === phoneE164;
  });
}

export function applyPaymentCors(req, res) {
  const origin = req.headers.origin;
  const allowedOrigins = (getServerEnv('PAYMENT_ALLOWED_ORIGINS') || '')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);

  const host = req.headers.host;
  const protocol = req.headers['x-forwarded-proto'] || (req.socket?.encrypted ? 'https' : 'http');
  const isSameOrigin = origin && host && origin === `${protocol}://${host}`;
  res.setHeader('Vary', 'Origin');
  if (origin && !isSameOrigin && !allowedOrigins.includes(origin)) {
    res.status(403).json({ error: 'Origin is not allowed.' });
    return false;
  }

  if (origin) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, apikey, x-client-info');
    res.setHeader('Access-Control-Max-Age', '600');
  }

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return false;
  }
  return true;
}

export function getRazorpayCredentials() {
  const keyId = getServerEnv('RAZORPAY_KEY_ID')?.trim() || null;
  const keySecret = getServerEnv('RAZORPAY_KEY_SECRET')?.trim() || null;
  if (!keyId || !keySecret || !/^rzp_(test|live)_/.test(keyId)) {
    throw new Error('Razorpay server credentials are not configured.');
  }
  return { keyId, keySecret };
}

export function constantTimeHexEquals(expectedHex, receivedHex) {
  if (typeof expectedHex !== 'string' || typeof receivedHex !== 'string') return false;
  if (!/^[\da-f]+$/i.test(expectedHex) || !/^[\da-f]+$/i.test(receivedHex)) return false;

  const expected = Buffer.from(expectedHex, 'hex');
  const received = Buffer.from(receivedHex, 'hex');
  return expected.length === received.length && crypto.timingSafeEqual(expected, received);
}

export function createRazorpaySignature(orderId, paymentId, keySecret) {
  return crypto
    .createHmac('sha256', keySecret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');
}

export async function fetchRazorpayPayment(paymentId, keyId, keySecret) {
  const response = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}`, {
    headers: {
      Authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}`
    }
  });
  const payment = await response.json();

  if (!response.ok) {
    throw new Error('Razorpay payment lookup failed.');
  }
  return payment;
}

export async function ensureRazorpayPaymentCaptured(paymentId, orderId, expectedAmount, keyId, keySecret) {
  let payment = await fetchRazorpayPayment(paymentId, keyId, keySecret);
  const expectedPaise = Math.round(Number(expectedAmount) * 100);
  const matchesOrder = payment?.order_id === orderId
    && payment?.currency === 'INR'
    && Number(payment?.amount) === expectedPaise;

  if (!matchesOrder) return payment;
  if (payment.status === 'captured') return payment;
  if (payment.status !== 'authorized') return payment;

  const response = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}/capture`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ amount: expectedPaise, currency: 'INR' })
  });
  const capturedPayment = await response.json();

  if (response.ok && isMatchingCapturedPayment(capturedPayment, orderId, expectedAmount)) {
    return capturedPayment;
  }

  payment = await fetchRazorpayPayment(paymentId, keyId, keySecret);
  return payment;
}

export function isMatchingCapturedPayment(payment, orderId, expectedAmount) {
  return payment?.order_id === orderId
    && payment?.status === 'captured'
    && payment?.currency === 'INR'
    && Number(payment?.amount) === Math.round(Number(expectedAmount) * 100);
}

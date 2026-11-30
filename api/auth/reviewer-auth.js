import crypto from 'crypto';
import { createClient } from '@supabase/supabase-js';
import { isAllowedReviewerOrigin } from './reviewer-http.js';

const RATE_LIMIT_WINDOW_MINUTES = 15;

function getReviewerConfig() {
  const config = {
    enabled: process.env.ENABLE_RAZORPAY_REVIEWER_LOGIN === 'true',
    email: process.env.RAZORPAY_REVIEWER_EMAIL,
    password: process.env.RAZORPAY_REVIEWER_PASSWORD,
    authPassword: process.env.RAZORPAY_REVIEWER_AUTH_PASSWORD,
    supabaseUrl: process.env.SUPABASE_URL,
    anonKey: process.env.SUPABASE_ANON_KEY,
    serviceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY,
    allowedOrigins: process.env.REVIEWER_ALLOWED_ORIGIN
  };

  config.ready = Boolean(
    config.enabled &&
    config.email &&
    config.password &&
    config.authPassword &&
    config.password !== config.authPassword &&
    config.email === config.email.trim() &&
    config.supabaseUrl &&
    config.anonKey &&
    config.serviceRoleKey &&
    config.allowedOrigins?.trim() &&
    config.email.toLowerCase() !== 'admin@healthexpress.in'
  );
  return config;
}

function timingSafeEqual(actual, expected) {
  if (typeof actual !== 'string' || typeof expected !== 'string') return false;
  const actualBuffer = Buffer.from(actual, 'utf8');
  const expectedBuffer = Buffer.from(expected, 'utf8');
  if (actualBuffer.length !== expectedBuffer.length) {
    crypto.timingSafeEqual(expectedBuffer, expectedBuffer);
    return false;
  }
  return crypto.timingSafeEqual(actualBuffer, expectedBuffer);
}

function getClientIp(headers = {}) {
  const trustedProxyIp = headers['x-real-ip'];
  if (typeof trustedProxyIp === 'string' && trustedProxyIp.trim()) {
    return trustedProxyIp.trim();
  }

  const forwardedFor = headers['x-forwarded-for'];
  if (typeof forwardedFor === 'string' && forwardedFor.trim()) {
    return forwardedFor.split(',').pop().trim();
  }

  return 'unknown';
}

async function consumeLoginAttempt(headers, serviceRoleKey, supabaseUrl) {
  const ipHash = crypto
    .createHmac('sha256', serviceRoleKey)
    .update(getClientIp(headers))
    .digest('hex');
  const serviceClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });

  const { data: allowed, error } = await serviceClient.rpc('consume_reviewer_login_attempt', {
    p_ip_hash: ipHash
  });
  if (error) {
    console.error('[REVIEWER AUTH] Rate limiter unavailable.');
    return { allowed: false, unavailable: true };
  }
  return { allowed: allowed === true, unavailable: false };
}

function hasStaffRole(appMetadata = {}) {
  const role = String(appMetadata.role || '').toLowerCase();
  const staffRole = String(appMetadata.staff_role || '').toLowerCase();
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
  return privilegedRoles.has(role) || privilegedRoles.has(staffRole);
}

async function isRestrictedCustomerAccount(adminClient, user) {
  const appMetadata = user.app_metadata || {};
  if (
    appMetadata.is_reviewer !== true ||
    appMetadata.role !== 'authenticated' ||
    appMetadata.is_admin === true ||
    appMetadata.staff_role ||
    hasStaffRole(appMetadata)
  ) {
    return false;
  }

  const { data: patient, error: patientError } = await adminClient
    .from('patients')
    .select('id, is_admin')
    .eq('user_id', user.id)
    .maybeSingle();

  if (patientError || !patient || patient.is_admin === true) return false;

  for (const table of ['phlebotomists', 'lab_staff']) {
    const { data, error } = await adminClient
      .from(table)
      .select('id')
      .eq('user_id', user.id)
      .maybeSingle();
    if (error || data) return false;
  }

  return true;
}

/**
 * GET /api/auth/reviewer-status
 * Only reports enabled when the server flag and required backend configuration exist.
 */
export async function handleReviewerStatus() {
  const config = getReviewerConfig();
  let enabled = false;

  if (config.ready) {
    const serviceClient = createClient(config.supabaseUrl, config.serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false }
    });
    const { error } = await serviceClient
      .from('reviewer_login_rate_limits')
      .select('ip_hash')
      .limit(0);
    enabled = !error;
  }

  return {
    status: 200,
    headers: {
      'Cache-Control': 'no-store, no-cache, must-revalidate',
      'Content-Type': 'application/json'
    },
    body: { enabled }
  };
}

/**
 * POST /api/auth/reviewer-login
 * Verifies the one configured credential pair, then signs in the pre-provisioned
 * least-privilege customer through Supabase Auth.
 */
export async function handleReviewerLogin(reqBody, headers = {}) {
  if (!isAllowedReviewerOrigin(headers.origin)) {
    return {
      status: 403,
      headers: { 'Content-Type': 'application/json' },
      body: { error: 'Reviewer authentication request is not allowed.' }
    };
  }

  const config = getReviewerConfig();
  if (!config.ready) {
    return {
      status: 404,
      headers: { 'Content-Type': 'application/json' },
      body: { error: 'Reviewer login is not available.' }
    };
  }

  const rateLimit = await consumeLoginAttempt(headers, config.serviceRoleKey, config.supabaseUrl);
  if (rateLimit.unavailable) {
    return {
      status: 503,
      headers: { 'Content-Type': 'application/json' },
      body: { error: 'Reviewer authentication is temporarily unavailable.' }
    };
  }
  if (!rateLimit.allowed) {
    return {
      status: 429,
      headers: { 'Content-Type': 'application/json' },
      body: { error: `Too many attempts. Try again in ${RATE_LIMIT_WINDOW_MINUTES} minutes.` }
    };
  }

  const { email, password } = reqBody || {};
  const emailMatches = timingSafeEqual(email, config.email);
  const passwordMatches = timingSafeEqual(password, config.password);
  if (!emailMatches || !passwordMatches) {
    return {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
      body: { error: 'Invalid reviewer credentials.' }
    };
  }

  const client = createClient(config.supabaseUrl, config.anonKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
  const { data, error } = await client.auth.signInWithPassword({
    email: config.email,
    password: config.authPassword
  });

  if (error || !data.session || !data.user) {
    console.error('[REVIEWER AUTH] Supabase sign-in failed.');
    return {
      status: 503,
      headers: { 'Content-Type': 'application/json' },
      body: { error: 'Reviewer authentication is temporarily unavailable.' }
    };
  }

  const adminClient = createClient(config.supabaseUrl, config.serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
  const isRestricted = await isRestrictedCustomerAccount(adminClient, data.user);
  if (!isRestricted) {
    console.error('[REVIEWER AUTH] Reviewer account authorization check failed.');
    return {
      status: 403,
      headers: { 'Content-Type': 'application/json' },
      body: { error: 'Reviewer access is not configured for this account.' }
    };
  }

  const { session, user } = data;
  return {
    status: 200,
    headers: {
      'Cache-Control': 'no-store, no-cache, must-revalidate',
      'Content-Type': 'application/json'
    },
    body: {
      success: true,
      session: {
        access_token: session.access_token,
        refresh_token: session.refresh_token,
        expires_in: session.expires_in,
        expires_at: session.expires_at,
        token_type: session.token_type,
        user: {
          id: user.id,
          email: user.email,
          app_metadata: user.app_metadata,
          user_metadata: user.user_metadata
        }
      }
    }
  };
}

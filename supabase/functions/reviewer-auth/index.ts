import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.116.0';

const encoder = new TextEncoder();
const RATE_LIMIT_WINDOW_MINUTES = 15;
const PRIVILEGED_ROLES = new Set([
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

type ReviewerConfig = {
  enabled: boolean;
  ready: boolean;
  email: string;
  reviewerPassword: string;
  authPassword: string;
  supabaseUrl: string;
  anonKey: string;
  serviceRoleKey: string;
  allowedOrigins: string[];
};

function parseAllowedOrigins(value: string | undefined) {
  return (value || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => {
      try {
        const parsed = new URL(origin);
        return parsed.origin === origin && ['http:', 'https:'].includes(parsed.protocol);
      } catch {
        return false;
      }
    });
}

function getConfig(): ReviewerConfig {
  const rawEmail = Deno.env.get('RAZORPAY_REVIEWER_EMAIL') || '';
  const email = rawEmail.trim().toLowerCase();
  const reviewerPassword = Deno.env.get('RAZORPAY_REVIEWER_PASSWORD') || '';
  const authPassword = Deno.env.get('RAZORPAY_REVIEWER_AUTH_PASSWORD') || '';
  const supabaseUrl = Deno.env.get('SUPABASE_URL') || '';
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY') || '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
  const allowedOrigins = parseAllowedOrigins(Deno.env.get('REVIEWER_ALLOWED_ORIGIN'));
  const enabled = Deno.env.get('ENABLE_RAZORPAY_REVIEWER_LOGIN') === 'true';
  const validSupabaseUrl = (() => {
    try {
      return new URL(supabaseUrl).protocol === 'https:';
    } catch {
      return false;
    }
  })();

  return {
    enabled,
    ready: Boolean(
      rawEmail &&
      rawEmail === email &&
      email !== 'admin@healthexpress.in' &&
      reviewerPassword &&
      authPassword &&
      reviewerPassword !== authPassword &&
      validSupabaseUrl &&
      anonKey &&
      serviceRoleKey &&
      allowedOrigins.length
    ),
    email,
    reviewerPassword,
    authPassword,
    supabaseUrl,
    anonKey,
    serviceRoleKey,
    allowedOrigins
  };
}

function hasReviewerRole(user: { email?: string; app_metadata?: Record<string, unknown> }, email: string) {
  const metadata = user.app_metadata || {};
  const role = String(metadata.role || '').toLowerCase();
  const staffRole = String(metadata.staff_role || '').toLowerCase();

  return user.email?.toLowerCase() === email &&
    metadata.is_reviewer === true &&
    role === 'authenticated' &&
    metadata.is_admin !== true &&
    !metadata.staff_role &&
    !PRIVILEGED_ROLES.has(role) &&
    !PRIVILEGED_ROLES.has(staffRole);
}

type ReviewerAdminClient = ReturnType<typeof createAdminClient>;

async function getRestrictedReviewerAccount(adminClient: ReviewerAdminClient, email: string) {
  const { data: patient, error: patientError } = await adminClient
    .from('patients')
    .select('id, user_id, is_admin')
    .eq('email', email)
    .maybeSingle();

  if (patientError || !patient?.user_id || patient.is_admin === true) return null;

  const { data: userResult, error: userError } = await adminClient.auth.admin.getUserById(patient.user_id);
  const user = userResult?.user;
  if (userError || !user || !hasReviewerRole(user, email)) return null;

  for (const table of ['phlebotomists', 'lab_staff']) {
    const { data, error } = await adminClient
      .from(table)
      .select('id')
      .eq('user_id', user.id)
      .maybeSingle();

    if (error || data) return null;
  }

  return { user, patientId: patient.id };
}

async function constantTimeEqual(left: string, right: string) {
  const [leftDigest, rightDigest] = await Promise.all([
    crypto.subtle.digest('SHA-256', encoder.encode(left)),
    crypto.subtle.digest('SHA-256', encoder.encode(right))
  ]);
  const leftBytes = new Uint8Array(leftDigest);
  const rightBytes = new Uint8Array(rightDigest);
  let difference = 0;

  for (let index = 0; index < leftBytes.length; index += 1) {
    difference |= leftBytes[index] ^ rightBytes[index];
  }

  return difference === 0;
}

function getClientIp(request: Request) {
  return request.headers.get('x-real-ip')?.trim() ||
    request.headers.get('cf-connecting-ip')?.trim() ||
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    'unknown';
}

async function hashIp(ip: string, serviceRoleKey: string) {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(serviceRoleKey),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const digest = await crypto.subtle.sign('HMAC', key, encoder.encode(ip));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function createAdminClient(config: ReviewerConfig) {
  return createClient(config.supabaseUrl, config.serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
  });
}

async function consumeLoginAttempt(request: Request, config: ReviewerConfig) {
  const adminClient = createAdminClient(config);
  const ipHash = await hashIp(getClientIp(request), config.serviceRoleKey);
  const { data, error } = await adminClient.rpc('consume_reviewer_login_attempt', {
    p_ip_hash: ipHash
  });

  if (error) {
    console.error('[REVIEWER AUTH] Rate limiter unavailable.');
    return { allowed: false, unavailable: true };
  }

  return { allowed: data === true, unavailable: false };
}

function corsHeaders(origin: string) {
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Max-Age': '86400',
    'Cache-Control': 'no-store, no-cache, must-revalidate',
    'Vary': 'Origin'
  };
}

function jsonResponse(body: unknown, status: number, headers: HeadersInit = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...headers, 'Content-Type': 'application/json' }
  });
}

async function isReviewerLoginReady(config: ReviewerConfig) {
  if (!config.enabled || !config.ready) return false;

  try {
    const adminClient = createAdminClient(config);
    const [{ error: rateLimitError }, account] = await Promise.all([
      adminClient.from('reviewer_login_rate_limits').select('ip_hash').limit(0),
      getRestrictedReviewerAccount(adminClient, config.email)
    ]);
    return !rateLimitError && Boolean(account);
  } catch {
    return false;
  }
}

async function handleLogin(request: Request, body: Record<string, unknown>, config: ReviewerConfig, headers: HeadersInit) {
  if (!config.enabled || !config.ready) {
    return jsonResponse({ error: 'Reviewer login is not available.' }, 404, headers);
  }

  const rateLimit = await consumeLoginAttempt(request, config);
  if (rateLimit.unavailable) {
    return jsonResponse({ error: 'Reviewer authentication is temporarily unavailable.' }, 503, headers);
  }
  if (!rateLimit.allowed) {
    return jsonResponse({
      error: `Too many attempts. Try again in ${RATE_LIMIT_WINDOW_MINUTES} minutes.`
    }, 429, headers);
  }

  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  const [emailMatches, passwordMatches] = await Promise.all([
    constantTimeEqual(email, config.email),
    constantTimeEqual(password, config.reviewerPassword)
  ]);

  if (!emailMatches || !passwordMatches || !password || password.length > 1024) {
    return jsonResponse({ error: 'Invalid reviewer credentials.' }, 401, headers);
  }

  const adminClient = createAdminClient(config);
  const reviewerAccount = await getRestrictedReviewerAccount(adminClient, config.email);
  if (!reviewerAccount) {
    console.error('[REVIEWER AUTH] Reviewer account authorization check failed.');
    return jsonResponse({ error: 'Reviewer access is not configured for this account.' }, 403, headers);
  }

  const authClient = createClient(config.supabaseUrl, config.anonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
  });
  const { data, error } = await authClient.auth.signInWithPassword({
    email: config.email,
    password: config.authPassword
  });

  if (error || !data.session || !data.user) {
    console.error('[REVIEWER AUTH] Supabase sign-in failed.');
    return jsonResponse({ error: 'Reviewer authentication is temporarily unavailable.' }, 503, headers);
  }

  if (data.user.id !== reviewerAccount.user.id || !hasReviewerRole(data.user, config.email)) {
    await authClient.auth.signOut({ scope: 'global' });
    console.error('[REVIEWER AUTH] Supabase account changed during sign-in.');
    return jsonResponse({ error: 'Reviewer access is not configured for this account.' }, 403, headers);
  }

  return jsonResponse({
    success: true,
    session: {
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token,
      expires_in: data.session.expires_in,
      expires_at: data.session.expires_at,
      token_type: data.session.token_type,
      user: {
        id: data.user.id,
        email: data.user.email,
        app_metadata: data.user.app_metadata,
        user_metadata: data.user.user_metadata
      }
    }
  }, 200, headers);
}

Deno.serve(async (request: Request) => {
  const config = getConfig();
  const origin = request.headers.get('origin') || '';
  const originAllowed = config.allowedOrigins.includes(origin);
  const headers = originAllowed ? corsHeaders(origin) : {};

  if (request.method === 'OPTIONS') {
    return originAllowed
      ? new Response('ok', { status: 200, headers })
      : new Response(null, { status: 403 });
  }

  if (!originAllowed) {
    return jsonResponse({ error: 'Reviewer authentication request is not allowed.' }, 403);
  }
  if (request.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed.' }, 405, headers);
  }
  if (!request.headers.get('content-type')?.toLowerCase().includes('application/json')) {
    return jsonResponse({ error: 'Content-Type must be application/json.' }, 415, headers);
  }

  try {
    const rawBody = await request.text();
    if (rawBody.length > 8192) {
      return jsonResponse({ error: 'Request body is too large.' }, 413, headers);
    }

    const body = JSON.parse(rawBody) as Record<string, unknown>;
    if (body.action === 'status') {
      return jsonResponse(
        { enabled: await isReviewerLoginReady(config) },
        200,
        headers
      );
    }
    if (body.action !== 'login') {
      return jsonResponse({ error: 'Invalid reviewer authentication action.' }, 400, headers);
    }

    return await handleLogin(request, body, config, headers);
  } catch {
    console.error('[REVIEWER AUTH] Request processing failed.');
    return jsonResponse({ error: 'Reviewer authentication is temporarily unavailable.' }, 500, headers);
  }
});

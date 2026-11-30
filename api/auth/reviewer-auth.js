import crypto from 'crypto';
import { createClient } from '@supabase/supabase-js';

// In-memory rate limiting store for serverless environment
// Map of IP -> array of timestamp (ms)
const loginAttempts = new Map();
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const MAX_ATTEMPTS_PER_WINDOW = 5; // Max 5 failed attempts per 15 min

function checkRateLimit(ip) {
  const now = Date.now();
  const windowStart = now - RATE_LIMIT_WINDOW_MS;
  const attempts = loginAttempts.get(ip) || [];
  
  // Filter out attempts older than window
  const recentAttempts = attempts.filter(ts => ts > windowStart);
  loginAttempts.set(ip, recentAttempts);
  
  if (recentAttempts.length >= MAX_ATTEMPTS_PER_WINDOW) {
    return false;
  }
  return true;
}

function recordFailedAttempt(ip) {
  const now = Date.now();
  const attempts = loginAttempts.get(ip) || [];
  attempts.push(now);
  loginAttempts.set(ip, attempts);
}

function clearRateLimit(ip) {
  loginAttempts.delete(ip);
}

function getClientIp(headers = {}) {
  return headers['x-forwarded-for']?.split(',')[0]?.trim() ||
         headers['x-real-ip'] ||
         'unknown-ip';
}

function getServiceRoleSupabase() {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_SERVICE_ROLE_KEY;

  if (url && serviceKey) {
    return createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false }
    });
  }
  return null;
}

/**
 * Constant-time string equality check to mitigate timing attacks
 */
function timingSafeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) {
    // Perform dummy comparison to keep constant timing
    crypto.timingSafeEqual(bufA, bufA);
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * GET /api/auth/reviewer-status
 * Returns { enabled: boolean }
 * Publicly exposes ONLY whether the feature flag is on/off, without exposing credentials.
 */
export async function handleReviewerStatus() {
  const isEnabled = process.env.ENABLE_RAZORPAY_REVIEWER_LOGIN === 'true';
  return {
    status: 200,
    headers: {
      'Cache-Control': 'no-store, no-cache, must-revalidate',
      'Content-Type': 'application/json'
    },
    body: {
      enabled: isEnabled
    }
  };
}

/**
 * POST /api/auth/reviewer-login
 * 
 * Strict requirements:
 * 1. Controlled by ENABLE_RAZORPAY_REVIEWER_LOGIN === 'true'
 * 2. Compares only with RAZORPAY_REVIEWER_EMAIL and RAZORPAY_REVIEWER_PASSWORD
 * 3. Constant-time comparison
 * 4. Rate-limited by IP
 * 5. Uses service-role client to generate a secure magic link / session or signs in cleanly via GoTrue
 * 6. Ensures reviewer customer account is properly restricted (not admin/ops/phleb/lab)
 * 7. Returns Supabase Auth session tokens so frontend supabase client can initialize session
 */
export async function handleReviewerLogin(reqBody, headers = {}) {
  const ip = getClientIp(headers);

  // 1. Feature Flag Check
  const isEnabled = process.env.ENABLE_RAZORPAY_REVIEWER_LOGIN === 'true';
  if (!isEnabled) {
    return {
      status: 404,
      headers: { 'Content-Type': 'application/json' },
      body: { error: 'Reviewer login option is not available.' }
    };
  }

  // 2. Rate Limiting Check
  if (!checkRateLimit(ip)) {
    return {
      status: 429,
      headers: { 'Content-Type': 'application/json' },
      body: { error: 'Too many login attempts. Please try again in 15 minutes.' }
    };
  }

  // 3. Extract credentials
  const { email, password } = reqBody || {};
  if (!email || !password || typeof email !== 'string' || typeof password !== 'string') {
    recordFailedAttempt(ip);
    return {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
      body: { error: 'Invalid email or password format.' }
    };
  }

  // 4. Validate against configured server-side environment variables
  const expectedEmail = process.env.RAZORPAY_REVIEWER_EMAIL?.trim();
  const expectedPassword = process.env.RAZORPAY_REVIEWER_PASSWORD;

  if (!expectedEmail || !expectedPassword) {
    console.error('[REVIEWER AUTH] Missing server environment variables RAZORPAY_REVIEWER_EMAIL or RAZORPAY_REVIEWER_PASSWORD');
    return {
      status: 503,
      headers: { 'Content-Type': 'application/json' },
      body: { error: 'Reviewer authentication service configuration error.' }
    };
  }

  const isEmailMatch = timingSafeEqual(email.trim().toLowerCase(), expectedEmail.toLowerCase());
  const isPasswordMatch = timingSafeEqual(password, expectedPassword);

  if (!isEmailMatch || !isPasswordMatch) {
    recordFailedAttempt(ip);
    return {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
      body: { error: 'Invalid reviewer credentials.' }
    };
  }

  // Credentials match! Clear rate limit for this IP
  clearRateLimit(ip);

  // 5. Authenticate or provision the user cleanly through Supabase Auth
  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const anonKey = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY;
  const adminSupabase = getServiceRoleSupabase();

  if (!supabaseUrl || !anonKey) {
    return {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
      body: { error: 'Supabase configuration missing on server.' }
    };
  }

  // Attempt standard password sign-in first using anon client
  const clientSupabase = createClient(supabaseUrl, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });

  let authResult = await clientSupabase.auth.signInWithPassword({
    email: expectedEmail,
    password: expectedPassword
  });

  // If user does not exist or password doesn't match in Supabase yet, and we have admin client:
  if (authResult.error && adminSupabase) {
    console.info('[REVIEWER AUTH] Provisioning/Updating reviewer auth user via admin API...');
    try {
      // Find if user exists
      const { data: usersList } = await adminSupabase.auth.admin.listUsers();
      const existingUser = usersList?.users?.find(u => u.email?.toLowerCase() === expectedEmail.toLowerCase());

      if (existingUser) {
        // Update user password and ensure email is confirmed
        await adminSupabase.auth.admin.updateUserById(existingUser.id, {
          password: expectedPassword,
          email_confirm: true,
          user_metadata: {
            full_name: 'Razorpay Compliance Reviewer',
            is_reviewer: true
          },
          app_metadata: {
            role: 'authenticated',
            is_admin: false,
            staff_role: null
          }
        });
      } else {
        // Create the reviewer user
        await adminSupabase.auth.admin.createUser({
          email: expectedEmail,
          password: expectedPassword,
          email_confirm: true,
          user_metadata: {
            full_name: 'Razorpay Compliance Reviewer',
            is_reviewer: true
          },
          app_metadata: {
            role: 'authenticated',
            is_admin: false,
            staff_role: null
          }
        });
      }

      // Retry sign in after provision/sync
      authResult = await clientSupabase.auth.signInWithPassword({
        email: expectedEmail,
        password: expectedPassword
      });
    } catch (adminErr) {
      console.error('[REVIEWER AUTH] Error provisioning reviewer account:', adminErr);
    }
  }

  if (authResult.error || !authResult.data?.session) {
    console.error('[REVIEWER AUTH] Supabase sign-in failed:', authResult.error?.message);
    return {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
      body: { error: 'Unable to establish reviewer session: ' + (authResult.error?.message || 'Authentication error') }
    };
  }

  const { session, user } = authResult.data;

  // 6. Security Enforcement: Ensure patient profile exists and is restricted
  if (adminSupabase && user?.id) {
    try {
      // Ensure this user has no admin or staff flags in patients table
      const reviewerPhone = process.env.RAZORPAY_REVIEWER_PHONE || '+919999999999';
      
      const { data: existingPatient } = await adminSupabase
        .from('patients')
        .select('id, user_id, is_admin')
        .eq('user_id', user.id)
        .maybeSingle();

      if (existingPatient) {
        if (existingPatient.is_admin) {
          await adminSupabase
            .from('patients')
            .update({ is_admin: false })
            .eq('id', existingPatient.id);
        }
      } else {
        // Create dedicated test patient profile
        await adminSupabase
          .from('patients')
          .insert({
            user_id: user.id,
            full_name: 'Razorpay Compliance Reviewer',
            email: expectedEmail,
            phone_e164: reviewerPhone,
            city: 'Bengaluru',
            is_verified: true,
            is_admin: false
          });
      }
    } catch (patErr) {
      console.warn('[REVIEWER AUTH] Patient check warning:', patErr.message);
    }
  }

  // 7. Return verified session tokens and user metadata
  return {
    status: 200,
    headers: {
      'Cache-Control': 'no-store, no-cache, must-revalidate',
      'Content-Type': 'application/json'
    },
    body: {
      success: true,
      message: 'Razorpay reviewer authenticated successfully.',
      session: {
        access_token: session.access_token,
        refresh_token: session.refresh_token,
        expires_in: session.expires_in,
        expires_at: session.expires_at,
        token_type: session.token_type,
        user: {
          id: user.id,
          email: user.email,
          user_metadata: user.user_metadata
        }
      }
    }
  };
}

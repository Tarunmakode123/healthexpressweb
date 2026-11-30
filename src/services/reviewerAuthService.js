/**
 * Client service for Razorpay Reviewer Authentication
 * Talks to the backend serverless endpoints:
 *   GET  /api/auth/reviewer-status
 *   POST /api/auth/reviewer-login
 */

const API_BASE_URL = (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.VITE_API_BASE_URL) || '';

/**
 * Check if reviewer mode is requested via URL (?reviewer=true or ?reviewer=1)
 */
export function isReviewerUrlRequested() {
  if (typeof window === 'undefined') return false;
  try {
    const params = new URLSearchParams(window.location.search);
    return params.get('reviewer') === 'true' || params.get('reviewer') === '1';
  } catch (e) {
    return false;
  }
}

/**
 * Check if the server-side ENABLE_RAZORPAY_REVIEWER_LOGIN feature flag is active
 * Also checks client-side VITE_ENABLE_RAZORPAY_REVIEWER_LOGIN or URL query parameter
 */
export async function checkReviewerLoginEnabled() {
  // 1. Direct URL override (e.g. healthexpress.care/auth?reviewer=true)
  if (isReviewerUrlRequested()) {
    return true;
  }

  // 2. Client build flag override for static hosting (Hostinger)
  if (typeof import.meta !== 'undefined' && import.meta.env) {
    const viteFlag = import.meta.env.VITE_ENABLE_RAZORPAY_REVIEWER_LOGIN;
    if (viteFlag === 'true' || viteFlag === true) {
      return true;
    }
  }

  // 3. Probe backend API status
  try {
    const res = await fetch(`${API_BASE_URL}/api/auth/reviewer-status`, {
      method: 'GET',
      headers: {
        'Accept': 'application/json'
      }
    });

    if (!res.ok) {
      return false;
    }

    const data = await res.json();
    return Boolean(data.enabled);
  } catch (err) {
    return false;
  }
}

/**
 * Perform server-side reviewer credential validation and session token retrieval
 */
export async function loginReviewer({ email, password }) {
  try {
    const res = await fetch(`${API_BASE_URL}/api/auth/reviewer-login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      },
      body: JSON.stringify({ email, password })
    });

    const data = await res.json();

    if (!res.ok) {
      return {
        success: false,
        error: data.error || `Authentication failed (${res.status})`
      };
    }

    return {
      success: true,
      session: data.session
    };
  } catch (err) {
    console.error('Reviewer login request failed:', err);
    return {
      success: false,
      error: err.message || 'Network error while attempting reviewer login.'
    };
  }
}

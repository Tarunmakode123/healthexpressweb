/**
 * Client service for Razorpay Reviewer Authentication
 * Talks to the backend serverless endpoints:
 *   GET  /api/auth/reviewer-status
 *   POST /api/auth/reviewer-login
 */

const API_BASE_URL = (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.VITE_API_BASE_URL) || '';

/**
 * Check if the server-side ENABLE_RAZORPAY_REVIEWER_LOGIN feature flag is active
 */
export async function checkReviewerLoginEnabled() {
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
    // Graceful fallback to disabled if API is unreachable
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

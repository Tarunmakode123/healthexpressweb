/**
 * Client service for the server-hosted Razorpay reviewer authentication endpoints.
 */
const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');

export async function checkReviewerLoginEnabled() {
  try {
    const response = await fetch(`${API_BASE_URL}/api/auth/reviewer-status`, {
      headers: { Accept: 'application/json' },
      cache: 'no-store'
    });

    if (!response.ok) return false;

    const result = await response.json();
    return result.enabled === true;
  } catch {
    return false;
  }
}

export async function loginReviewer({ email, password }) {
  try {
    const response = await fetch(`${API_BASE_URL}/api/auth/reviewer-login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json'
      },
      body: JSON.stringify({ email, password })
    });

    const result = await response.json();
    if (!response.ok) {
      return {
        success: false,
        error: result.error || `Authentication failed (${response.status})`
      };
    }

    return { success: true, session: result.session };
  } catch {
    return {
      success: false,
      error: 'Reviewer authentication is unavailable. Please try again later.'
    };
  }
}

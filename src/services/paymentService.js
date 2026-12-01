const API_BASE_URL = ((typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.VITE_API_BASE_URL) || '').replace(/\/$/, '');

async function postAuthenticatedJson(path, accessToken, body) {
  if (!accessToken) {
    return { success: false, error: 'Please sign in with mobile OTP before checkout.' };
  }

  try {
    const response = await fetch(`${API_BASE_URL}${path}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(body)
    });
    const data = await response.json().catch(() => ({}));

    if (!response.ok || data.success === false) {
      return { success: false, error: data.error || `Server API error (${response.status})` };
    }
    return { success: true, ...data };
  } catch (error) {
    console.error(`Request to ${path} failed:`, error);
    return { success: false, error: 'Could not reach secure checkout. Please try again.' };
  }
}

export function createCheckoutOrderServer({ session, paymentMethod, ...checkoutDetails }) {
  return postAuthenticatedJson(
    '/api/create-razorpay-order',
    session?.access_token,
    { ...checkoutDetails, paymentMethod }
  );
}

export function loadRazorpaySDK() {
  return new Promise((resolve) => {
    if (window.Razorpay) {
      resolve(true);
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => {
      console.error('Failed to load Razorpay Checkout SDK');
      resolve(false);
    };
    document.body.appendChild(script);
  });
}

export function verifyAndConfirmPayment({ session, orderId, razorpayOrderId, razorpayPaymentId, razorpaySignature }) {
  return postAuthenticatedJson('/api/verify-razorpay-payment', session?.access_token, {
    order_id: orderId,
    razorpay_order_id: razorpayOrderId,
    razorpay_payment_id: razorpayPaymentId,
    razorpay_signature: razorpaySignature
  });
}

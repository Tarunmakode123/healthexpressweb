import { supabase } from '../lib/supabase.js';

async function postAuthenticatedJson(functionName, accessToken, body) {
  if (!accessToken) {
    return { success: false, error: 'Please sign in with mobile OTP before checkout.' };
  }
  if (!supabase) {
    return { success: false, error: 'Secure checkout is not configured.' };
  }

  try {
    const { data, error } = await supabase.functions.invoke(functionName, {
      body,
      headers: { Authorization: `Bearer ${accessToken}` }
    });

    if (error) {
      let responseData = null;
      if (error.context?.clone) {
        try {
          responseData = await error.context.clone().json();
        } catch {
          responseData = null;
        }
      }
      return { success: false, error: responseData?.error || error.message || 'Secure checkout failed.' };
    }
    if (data?.success === false) {
      return { success: false, error: data.error || 'Secure checkout failed.' };
    }
    return { success: true, ...data };
  } catch (error) {
    console.error(`Supabase function ${functionName} failed:`, error);
    return { success: false, error: 'Could not reach secure checkout. Please try again.' };
  }
}

export function createCheckoutOrderServer({ session, paymentMethod, ...checkoutDetails }) {
  return postAuthenticatedJson(
    'create-razorpay-order',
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
  return postAuthenticatedJson('verify-razorpay-payment', session?.access_token, {
    order_id: orderId,
    razorpay_order_id: razorpayOrderId,
    razorpay_payment_id: razorpayPaymentId,
    razorpay_signature: razorpaySignature
  });
}

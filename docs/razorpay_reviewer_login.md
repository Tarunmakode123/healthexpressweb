# HealthExpress — Razorpay Reviewer Access Configuration & Deployment Guide

This guide details the temporary Razorpay Reviewer Login feature implemented on HealthExpress for payment gateway onboarding and compliance review.

---

## 1. Architecture & Security Overview

- **Existing Mobile OTP Login Unchanged:** Normal customers continue to log in seamlessly via SMS OTP.
- **Server-Side Feature Flag (`ENABLE_RAZORPAY_REVIEWER_LOGIN`):** The reviewer option only displays on `/auth` and `AuthModal` when this flag evaluates to `'true'` on the server. When set to `'false'` or removed, the reviewer UI and endpoints are completely disabled.
- **Dedicated Single-Credential Verification:** The server endpoint `/api/auth/reviewer-login` strictly verifies the exact reviewer email and password configured in server-side environment variables using constant-time string comparison (`crypto.timingSafeEqual`) to prevent timing attacks.
- **No Password or Service Role Key in Frontend:** The frontend bundle contains zero reviewer passwords or service role credentials.
- **Secure Supabase Session:** The server authenticates or provisions the reviewer via Supabase Auth and returns an authentic Supabase session token (`access_token`, `refresh_token`), which is mounted by `supabase.auth.setSession()`.
- **Restricted Customer Role:** The reviewer user is explicitly assigned customer-only privileges (`is_admin: false`, `staff_role: null`), prohibiting access to Admin, Operations, Phlebotomist, or Laboratory modules.
- **Rate Limiting:** Built-in IP rate limiter restricts login attempts to 5 per 15-minute window.
- **Safe Teardown:** Setting `ENABLE_RAZORPAY_REVIEWER_LOGIN=false` instantly deactivates the feature without modifying any core customer or checkout logic.

---

## 2. Server Environment Variables

Configure the following environment variables in your serverless hosting platform (Vercel / Hostinger / Node.js backend):

| Variable Name | Required | Description | Example / Note |
|---|---|---|---|
| `ENABLE_RAZORPAY_REVIEWER_LOGIN` | Yes | Controls whether the reviewer login feature is enabled. | Set to `true` during review, `false` once approved. |
| `RAZORPAY_REVIEWER_EMAIL` | Yes | The dedicated reviewer email address. | e.g. `reviewer@healthexpress.in` |
| `RAZORPAY_REVIEWER_PASSWORD` | Yes | The dedicated reviewer password. | Strong unique secret string. |
| `RAZORPAY_REVIEWER_PHONE` | Optional | Phone number associated with reviewer patient record. | Defaults to `+919999999999` |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes | Supabase Service Role Key for secure server-side provisioning. | Keep strictly server-side. |
| `SUPABASE_URL` | Yes | Supabase Project URL. | `https://<project-ref>.supabase.co` |
| `SUPABASE_ANON_KEY` | Yes | Supabase Anon Key. | Standard public/anon key. |

---

## 3. Dedicated Test Patient Setup (Supabase)

The backend auto-provisions the reviewer user in Supabase Auth and synchronizes a customer patient record upon the first valid login.

If you prefer to pre-provision the test patient record in Supabase SQL Editor manually, you can run:

```sql
-- 1. Ensure any existing record for reviewer phone is not admin
UPDATE public.patients
SET is_admin = false,
    full_name = 'Razorpay Compliance Reviewer',
    city = 'Bengaluru',
    is_verified = true
WHERE phone_e164 = '+919999999999';

-- 2. Ensure RLS policies remain strictly enforced (Reviewer has standard customer access)
```

---

## 4. End-to-End Verification Checklist

1. **Feature Flag Check:**
   - When `ENABLE_RAZORPAY_REVIEWER_LOGIN=false`: visiting `/auth` shows only the standard Mobile OTP form.
   - When `ENABLE_RAZORPAY_REVIEWER_LOGIN=true`: visiting `/auth` shows the pill option **"Razorpay Reviewer Login"**.
2. **Credential Validation:**
   - Entering incorrect credentials returns `401: Invalid reviewer credentials.`
   - Entering correct credentials signs in the user and redirects to `/dashboard`.
3. **Customer Booking & Checkout Flow:**
   - Reviewer can browse tests on `/services`.
   - Add tests/packages to the cart.
   - Open cart drawer -> proceed to checkout.
   - Contact and address details populate from the reviewer profile.
   - Proceed to payment -> Razorpay payment modal opens with canonical calculated order total.
4. **Authorization Isolation:**
   - Attempting to access `/admin` or `/admin/dispatch` correctly redirects or rejects with access denied.
   - Reviewer cannot view or tamper with other customers' orders or data.
5. **Teardown After Razorpay Approval:**
   - Set `ENABLE_RAZORPAY_REVIEWER_LOGIN=false` in deployment settings and redeploy/restart.
   - Reviewer login is immediately disabled.

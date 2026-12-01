# HealthExpress Razorpay Reviewer Login

This is a temporary reviewer-only login for Razorpay compliance review. It does not replace or change customer mobile OTP authentication, and it does not add public email/password registration.

## Architecture

- The login UI is shown only when the Supabase Edge Function reports that the server-side `ENABLE_RAZORPAY_REVIEWER_LOGIN` flag is enabled and the reviewer account is ready.
- The Edge Function compares the submitted email and reviewer-facing password with its secrets, rate-limits attempts, and verifies the pre-created Auth user and customer patient profile.
- The Edge Function signs that dedicated user in through `supabase.auth.signInWithPassword()` using a separate, server-only Supabase Auth password. It returns a genuine Supabase Auth session, which the client installs with `supabase.auth.setSession()`.
- The reviewer-facing password is not the Supabase Auth password. This separation prevents the reviewer from bypassing the server-side flag by calling the Supabase Auth endpoint directly.
- The reviewer account has the ordinary `authenticated` role and a non-admin patient profile. The function rejects admin/staff roles and staff profiles. Existing RLS remains responsible for restricting customer data.
- Login attempts are limited to five per IP hash per 15-minute window using `20261201_reviewer_login_rate_limit.sql`.
- No second phone-OTP verification occurs during the current booking or checkout flow. The test patient's phone is profile/contact data only.
- No payment, checkout, wallet, COD, or Razorpay payment logic is changed.

## Edge Function secrets

Set these as Supabase Edge Function secrets (not GitHub Actions secrets or frontend `VITE_` variables):

| Secret | Purpose |
|---|---|
| `ENABLE_RAZORPAY_REVIEWER_LOGIN` | Set to `true` while review access is needed; set to `false` to disable new logins. |
| `RAZORPAY_REVIEWER_EMAIL` | Dedicated lowercase email for the pre-created reviewer Auth user. |
| `RAZORPAY_REVIEWER_PASSWORD` | Temporary password entered by the reviewer on the website. |
| `RAZORPAY_REVIEWER_AUTH_PASSWORD` | Different random password used only by the Edge Function to sign in to Supabase Auth. Never share it. |
| `RAZORPAY_REVIEWER_PHONE` | Dedicated E.164 phone stored on the test patient profile; not a login factor. |
| `REVIEWER_ALLOWED_ORIGIN` | Exact website origin, e.g. `https://healthexpress.care`; comma-separate additional approved origins. Do not include paths or trailing slashes. |

Supabase provides `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` to Edge Functions. Do not expose the service-role key in the frontend or GitHub build variables. The service-role key is used only by this function and the trusted one-time provisioning script.

## Provision and deploy

1. Apply the existing customer, phlebotomist, and lab-staff migrations, followed by `supabase/migrations/20261201_reviewer_login_rate_limit.sql`.
2. Create a dedicated email/password Auth user and test patient profile using the provisioning script. On a trusted machine, put `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `RAZORPAY_REVIEWER_EMAIL`, `RAZORPAY_REVIEWER_PASSWORD`, `RAZORPAY_REVIEWER_AUTH_PASSWORD`, and `RAZORPAY_REVIEWER_PHONE` in a gitignored `.env.reviewer` file, then run:

   ```sh
   node --env-file=.env.reviewer scripts/provision-reviewer-user.js
   ```

   Do not reuse a real customer, administrator, or staff account. The script sets the Auth user's reviewer metadata and ordinary `authenticated` role, creates a non-admin test patient, and refuses accounts with privileged roles or staff profiles. Remove the temporary file when provisioning is complete.
3. Create a gitignored `.env.reviewer-edge` file containing the six Edge Function secrets listed above. Link the Supabase CLI to the correct project, then run:

   ```sh
   supabase secrets set --env-file .env.reviewer-edge
   supabase functions deploy reviewer-auth --no-verify-jwt
   ```

   The function is callable before a user session exists, so it performs its own origin, feature-flag, credential, rate-limit, and account checks. Do not remove those checks or expose server secrets to the frontend.
4. Remove any obsolete reviewer secrets from GitHub Actions after moving them to Supabase. The reviewer login no longer uses `/api/auth/reviewer-login`, `/api/auth/reviewer-status`, or `VITE_API_BASE_URL`; other site APIs may still use that URL.

## Verify before sharing credentials

- With the flag `false`, the reviewer option is hidden and the Edge Function rejects login attempts.
- With the flag `true`, the reviewer option appears only when the function, rate-limit migration, and restricted account are ready.
- Incorrect reviewer credentials fail; the correct pair creates a genuine Supabase session for the dedicated customer account.
- The reviewer can browse tests, create a test booking, and reach the existing checkout.
- Existing phone OTP still works unchanged. The reviewer cannot read unrelated customer data or access admin, operations, phlebotomist, or laboratory permissions.

## Disable after Razorpay approval

Set `ENABLE_RAZORPAY_REVIEWER_LOGIN=false` in Supabase Edge Function secrets, disable the dedicated Supabase Auth user, and revoke its sessions. The feature flag blocks new reviewer logins; disabling the Auth user/revoking sessions also addresses already-issued sessions.

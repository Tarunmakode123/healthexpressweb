# Live Razorpay and reviewer retirement

The Hostinger deployment serves the Vite frontend. The authenticated checkout and webhook endpoints must run as Vercel serverless functions; the frontend must never receive Razorpay secrets or a Supabase service-role key. Confirm the Vercel project is deployed and reachable before enabling online payments.

## Retire the temporary reviewer account

1. In GitHub repository **Settings → Secrets and variables → Actions**, remove these secrets if present:
   - `RAZORPAY_REVIEWER_EMAIL`
   - `RAZORPAY_REVIEWER_PASSWORD`
   - `RAZORPAY_REVIEWER_PHONE`
   - `ENABLE_RAZORPAY_REVIEWER_LOGIN` (if added separately)
2. Remove the local, gitignored `.env.reviewer` file without copying its values elsewhere.
3. In Supabase **Authentication → Users**, locate the dedicated reviewer-only account by its reviewer email. Verify it is not your normal customer/admin account, then delete that reviewer Auth user to release its login/phone. Do not delete the related `public.patients` row or any orders; the patient row and history are retained, and normal phone OTP can link the existing patient by its verified phone.
4. Apply `supabase/migrations/20261202_retire_reviewer_and_secure_checkout.sql` to the intended Supabase project. This removes the reviewer rate-limit table/function, blocks client-side order/payment writes, and limits checkout/payment confirmation RPC execution to `service_role`.
5. If any service-role key was ever configured as a `VITE_*` variable or included in a frontend build, rotate it in Supabase immediately. Never place it in GitHub Actions frontend-build secrets.

## Server-side API environment (Vercel)

Set the following in the Vercel project that deploys this repository's `api/` functions. Configure them separately for Preview and Production as appropriate, and redeploy after changes:

| Variable | Value |
| --- | --- |
| `SUPABASE_URL` | Supabase project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase service-role key; server-side only |
| `RAZORPAY_KEY_ID` | Razorpay test key for Preview/staging; live key for Production |
| `RAZORPAY_KEY_SECRET` | Matching Razorpay key secret; server-side only |
| `RAZORPAY_WEBHOOK_SECRET` | The webhook secret configured in the Razorpay Dashboard |
| `PAYMENT_ALLOWED_ORIGINS` | Comma-separated exact HTTPS origins of the Hostinger site; no paths or trailing slashes |

For example, the origin variable has the form `https://your-domain.example,https://www.your-domain.example`; replace these with the actual production origins. Add only origins that you control. The API fails closed when Razorpay/Supabase server credentials are missing or an origin is not allowed.

Do not configure `VITE_SUPABASE_SERVICE_ROLE_KEY`, `VITE_RAZORPAY_KEY_SECRET`, or any reviewer credentials. The API returns the public Razorpay key ID to the browser only after it creates a real order.

## GitHub Actions / Hostinger frontend build

Keep the existing frontend secrets:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY` (public anon key only)
- `VITE_API_BASE_URL` (the Vercel production origin, such as `https://your-project.vercel.app`, with no trailing slash)

`VITE_API_BASE_URL` must point to the deployed API, not the Hostinger static site. Remove `VITE_RAZORPAY_KEY_ID` if present; the frontend no longer needs it. Do not add Razorpay secrets or `SUPABASE_SERVICE_ROLE_KEY` to the Hostinger build. The GitHub workflow deploys static files to Hostinger and does not deploy Vercel API functions.

## Razorpay webhook configuration

In the Razorpay Dashboard, create a webhook pointing to:

`https://<your-vercel-domain>/api/payments/webhook`

Subscribe to `payment.captured`, `payment.failed`, and `order.paid`. Set the webhook secret to the same value as Vercel's `RAZORPAY_WEBHOOK_SECRET`. The webhook verifies the original request bytes and checks the captured payment against the stored order amount before confirming it. Checkout captures an authorized payment server-side when needed, using only the amount saved for that order.

## Supabase and end-to-end rollout

1. Back up the target Supabase project and apply pending migrations, including `20261202_retire_reviewer_and_secure_checkout.sql`, using your normal Supabase migration workflow.
2. Confirm the deployed schema has the 19-argument `create_checkout_order` RPC from the existing checkout migration. Only the server API should call it; COD and online checkouts both use this authenticated server route.
3. Ensure the services catalog and promo/wallet tables contain the production values. The server rejects unknown catalog items, invalid prices, unverifiable promos, and unverified wallet balances rather than falling back to browser-supplied values. A booking contact is linked to a customer profile only when its phone matches that customer's verified OTP number; family bookings remain associated with the signed-in order owner without exposing a guest patient's prior records.
4. Start with Razorpay test credentials in a non-production environment. Test mobile OTP login, customer-specific patient ownership, lab-test browsing, cart totals, promo codes, Health Coins, COD, a successful captured payment, a failed/cancelled payment, and webhook retries.
5. Verify another customer cannot verify or read the order by changing an order ID. Confirm payment is marked paid only after Razorpay reports the matching payment as captured.
6. Only after these checks pass, configure the live Razorpay keys/webhook in Production and deploy the frontend with the correct Vercel API base URL.

The checkout no longer contains a demo-success mode: if live Razorpay or secure API configuration is missing, online checkout returns an error instead of recording a successful payment. COD continues to create a confirmed order with payment pending; wallet deductions and payment confirmation remain handled by the existing database procedures.

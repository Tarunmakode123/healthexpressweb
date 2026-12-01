# Live Razorpay and reviewer retirement

The Hostinger deployment serves the Vite frontend. Authenticated checkout and Razorpay webhooks run as Supabase Edge Functions.

## Retire the temporary reviewer account

1. In GitHub repository **Settings → Secrets and variables → Actions**, remove these secrets if present:
   - `RAZORPAY_REVIEWER_EMAIL`
   - `RAZORPAY_REVIEWER_PASSWORD`
   - `RAZORPAY_REVIEWER_PHONE`
   - `ENABLE_RAZORPAY_REVIEWER_LOGIN`
   - `VITE_API_BASE_URL` (the frontend now calls Supabase Edge Functions directly)
2. In Supabase **Edge Functions → Secrets**, remove the reviewer-only secrets if they remain:
   - `ENABLE_RAZORPAY_REVIEWER_LOGIN`
   - `RAZORPAY_REVIEWER_EMAIL`
   - `RAZORPAY_REVIEWER_PASSWORD`
   - `RAZORPAY_REVIEWER_AUTH_PASSWORD`
   - `RAZORPAY_REVIEWER_PHONE`
   - `REVIEWER_ALLOWED_ORIGIN`
3. In Supabase **Authentication → Users**, delete only the dedicated reviewer Auth account after verifying its email. Do not delete the related patient row or any orders.
4. Apply `supabase/migrations/20261202_retire_reviewer_and_secure_checkout.sql` after the updated frontend and Edge Functions are deployed. It removes reviewer rate-limit artifacts, blocks direct client order/payment writes, and limits checkout/payment RPC execution to `service_role`.
5. If a service-role key was ever configured as a `VITE_*` variable or included in a frontend build, rotate it in Supabase immediately.

## Supabase Edge Function secrets

Add these custom secrets in **Supabase Dashboard → Edge Functions → Secrets**. Use Razorpay test credentials first:

| Secret | Value |
| --- | --- |
| `RAZORPAY_KEY_ID` | Razorpay test key for testing; live key for production |
| `RAZORPAY_KEY_SECRET` | Matching Razorpay key secret |
| `RAZORPAY_WEBHOOK_SECRET` | Webhook secret configured in Razorpay |
| `PAYMENT_ALLOWED_ORIGINS` | Comma-separated exact HTTPS origins of the Hostinger site; no paths or trailing slashes |

Supabase provides `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` to Edge Functions. Do not add these as frontend variables or GitHub Actions secrets. Never configure a `VITE_RAZORPAY_KEY_SECRET` or `VITE_SUPABASE_SERVICE_ROLE_KEY`.

## Deploy the Edge Functions

Deploy these functions from the repository using the Supabase CLI, linked to the intended Supabase project:

```powershell
npx --yes supabase@latest login
npx --yes supabase@latest functions deploy create-razorpay-order --remote=<your-project-ref> --no-verify-jwt --use-api --import-map supabase/functions/deno.json
npx --yes supabase@latest functions deploy verify-razorpay-payment --remote=<your-project-ref> --no-verify-jwt --use-api --import-map supabase/functions/deno.json
npx --yes supabase@latest functions deploy validate-promo --remote=<your-project-ref> --no-verify-jwt --use-api --import-map supabase/functions/deno.json
npx --yes supabase@latest functions deploy razorpay-webhook --remote=<your-project-ref> --no-verify-jwt --use-api --import-map supabase/functions/deno.json
```

These commands run the CLI through `npx` without a global installation and explicitly pass the Deno import map needed for remote bundling. The payment functions verify the caller's Supabase access token themselves. The webhook verifies Razorpay's signature against the raw request body. Set the custom function secrets before deployment.

## GitHub Actions and Hostinger frontend

Keep the existing frontend secrets:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY` (public anon key only)

The workflow builds and deploys static files to Hostinger. Remove `VITE_API_BASE_URL`; checkout and promo validation use the Supabase URL already configured in `VITE_SUPABASE_URL`.

## Razorpay webhook configuration

In the Razorpay Dashboard, create a webhook pointing to:

`https://<your-project-ref>.supabase.co/functions/v1/razorpay-webhook`

Subscribe to `payment.captured`, `payment.failed`, and `order.paid`. Set the webhook secret to the same value as Supabase's `RAZORPAY_WEBHOOK_SECRET`. The webhook verifies the original request bytes and checks the captured payment against the stored order amount before confirming it.

## Supabase and end-to-end rollout

1. Back up the target Supabase project. Confirm the deployed schema has the 19-argument `create_checkout_order` RPC from the existing checkout migration.
2. Deploy all four Edge Functions and the updated Hostinger frontend. Keep Razorpay in test mode.
3. Apply pending SQL migrations in order, including `20261202_retire_reviewer_and_secure_checkout.sql` and `20261202_fix_cod_payment_mode_constraint.sql`. Only the server Edge Functions should call the checkout and payment RPCs after these migrations.
4. Ensure the services catalog and promo/wallet tables contain production values. The server rejects unknown catalog items, invalid prices, unverifiable promos, and unverified wallet balances rather than falling back to browser-supplied values. A patient profile is linked to a customer only when its phone matches that customer's verified OTP number; family bookings remain associated with the signed-in order owner without exposing a guest patient's prior records.
5. Test mobile OTP login, patient ownership, lab-test browsing, cart totals, promo codes, Health Coins, COD, a successful captured payment, a failed/cancelled payment, and webhook retries. Confirm another customer cannot verify or read an order by changing its ID.
6. Only after these checks pass, configure the live Razorpay keys and webhook secret in Supabase Edge Function secrets.

If a Supabase or Razorpay server secret is missing, online checkout fails rather than recording a demo success. COD continues to create a confirmed order with payment pending; wallet deductions and payment confirmation remain handled by the existing database procedures.

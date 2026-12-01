# HealthExpress Razorpay Reviewer Login

The temporary reviewer login uses one pre-created Supabase Auth account. It does not change customer mobile OTP or add public email/password registration.

## How it works

- The reviewer form signs in through Supabase Auth with `signInWithPassword`.
- The client uses a temporary, non-persisting Supabase client to authenticate, then accepts only a user with server-managed `app_metadata.is_reviewer: true`, the ordinary `authenticated` role, and a non-admin customer patient profile. Only after these checks does it install the genuine session in the main client.
- The password is not embedded in frontend code or saved in browser storage. The normal Supabase Auth session is persisted by the existing client.
- There is no separate server-side feature flag or custom reviewer rate limiter. Supabase Auth's built-in protections apply. To turn access off after approval, disable the dedicated Supabase Auth user and revoke its sessions.
- The reviewer has only normal customer permissions. Existing RLS protects other customers' data. No payment, checkout, wallet, COD, or Razorpay payment logic is changed.
- The current booking flow has no second phone OTP challenge. The test patient's phone is contact data, not a login factor.

## Provision the reviewer

1. Make sure the existing migrations for customer, phlebotomist, and lab-staff tables are applied. Do not reuse a real customer, administrator, or staff account.
2. Enable Supabase Auth email/password sign-in. Do not add a public registration UI.
3. On a trusted machine, create a temporary, gitignored `.env.reviewer` file:

   ```env
   SUPABASE_URL=https://<your-project>.supabase.co
   SUPABASE_SERVICE_ROLE_KEY=<service-role-key>
   RAZORPAY_REVIEWER_EMAIL=<dedicated-lowercase-reviewer-email>
   RAZORPAY_REVIEWER_PASSWORD=<temporary-strong-password>
   RAZORPAY_REVIEWER_PHONE=<dedicated-test-phone-in-E.164-format>
   ```

   The password is set on the pre-created Supabase Auth account by the script. It is not a frontend environment variable. Never expose the service-role key or share it with the reviewer.
4. Run:

   ```sh
   node --env-file=.env.reviewer scripts/provision-reviewer-user.js
   ```

   The script refuses privileged accounts, assigns the reviewer marker in server-controlled app metadata, sets the ordinary `authenticated` role, and creates a non-admin patient profile. Remove `.env.reviewer` after provisioning.
5. Test reviewer sign-in, lab test browsing, booking, checkout, customer data isolation, and normal phone OTP before sharing the credentials.
6. After approval, disable the dedicated Auth user and revoke its sessions. Remove the reviewer UI in a frontend deployment if desired.

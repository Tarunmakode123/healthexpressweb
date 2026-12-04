# HealthExpress Changelog

Organized summary of major features, fixes, and scalability improvements shipped to `main`.

---

## Scalability (Phase 1 & Phase 2)
- **Phase 2 (`87189ec`):**
  - Added **City Filter** and **city-sharded Supabase Realtime** (`city=eq.<city>`) in `AdminDispatchPanel.jsx` and `dispatchService.js`.
  - Bounded `fetchAdminOrders`, `fetchAdminPayments`, and `fetchAdminPatients` in `adminService.js` with `.range()` limits instead of unbounded full-table scans.
  - Added **60-second TTL caching** for active `broadcast_notifications` (`notificationService.js`) and catalog counts/categories (`catalogService.js`).
- **Phase 1 (`a968898`):**
  - Added `React.lazy()` + `Suspense` route-level code splitting in `src/App.jsx`, reducing initial main JS bundle from ~529 KB gzipped to ~318 KB gzipped.
  - Added server-side `.range()` pagination (`25` per page) and targeted `.in('id', ...)` joins in `AdminDispatchPanel.jsx` and `dispatchService.js`.
  - Replaced the 1,000-user `listUsers()` cap in `admin-create-phlebotomist` with O(1) duplicate/patient lookup and paginated fallback.
  - Added composite database indexes migration (`supabase/migrations/20261204_phase1_scalability_indexes.sql`).

---

## Admin Portal, Dispatch & Phlebotomist Interconnection
- **Dedicated Phlebotomists Tab & Onboarding (`aea9814`, `0d11ed7`, `fffef17`, `91d47bc`):**
  - Separated **Dispatch** and **Phlebotomists** into dedicated sidebar tabs in `AdminDashboardPage.jsx`.
  - Built `AdminPhlebotomistsPanel.jsx` with KPIs, directory, Edit/Enable/Disable controls, Copy `/phlebotomist` Link, and inline duplicate phone/email validation.
  - Deployed `admin-create-phlebotomist` Supabase Edge Function.
  - Updated `AuthPage.jsx` to respect `?redirect=/phlebotomist` and auto-route signed-in phlebotomists to `/phlebotomist`.
- **Order → Dispatch → Phlebotomist Flow (`5e82860`, `020fdc2`, `8e25aad`, `054cb74`):**
  - Added `20261204_auto_collection_jobs_trigger.sql` to auto-create `collection_jobs` on order insert.
  - Built `AdminDispatchPanel.jsx` and `dispatchService.js` with live assignment (`assign_phlebotomist_to_job`) and dark-slate Admin UI styling.

---

## Notifications System (`ad6505e`)
- Added `20261204_notifications_system.sql` for **Type 1** automated/custom action alerts (`notifications`) and **Type 2** global marketing broadcasts (`broadcast_notifications` + per-user read tracking).
- Built `NotificationCenter.jsx` in Customer Dashboard (`/dashboard?tab=notifications`) + unread Bell badge in `Navbar.jsx` (and moved `Orders` / `Health Records` into the Account dropdown in `cec8239`).
- Built `AdminNotificationsPanel.jsx` in `/admin` for publishing promo broadcasts and sending direct customer notifications.

---

## Bug Fixes & UX Improvements
- **Patient-Specific WhatsApp Contact (`fd6a29f`):** Fixed **Contact Patient** in `/admin` → Prescriptions to open WhatsApp directly to the patient's phone number (`openWhatsAppToNumber`) with their reference ID.
- **Email-Only Admin RPC Guard (`dcf50ab`):** Skipped `link_guest_records_on_otp_login` when `auth.users.phone` is empty (prevents `400` in Network tab for email-only admins).
- **Razorpay UPI Webhook Race Fix (`a179280`):** Allowed `verify-razorpay-payment` and `razorpay-webhook` to accept any non-`COD` live payment method when webhook capture arrives before browser verification.
- **System Settings AI Logos (`f1bef55`):** Added Google Gemini, Anthropic Claude, and OpenAI ChatGPT brand SVG logos in Admin System Settings.

# HealthExpress Project Index

Quick architectural map for navigating the HealthExpress codebase without digging through commit history.

## Branching Model
- **`main`** — Live production branch.
- **`develop`** — Integration / staging branch for testing changes before merging into `main`.

---

## 1. Frontend Modules (`src/`)

| Area | Route / Feature | Key Files |
| :--- | :--- | :--- |
| **App Routing & Code Splitting** | Lazy-loaded portals & public routes | `src/App.jsx` |
| **Public Website** | Home, Services Catalog, Service Details | `src/pages/HomePage.jsx`, `src/pages/ServicesPage.jsx`, `src/pages/ServiceDetailPage.jsx`, `src/services/catalogService.js` |
| **Navbar & Cart Checkout** | Header, Account Menu, Cart Drawer, Razorpay/COD | `src/components/layout/Navbar.jsx`, `src/components/cart/CartDrawer.jsx`, `src/services/paymentService.js`, `src/utils/whatsapp.js` |
| **Auth & Customer Dashboard** | OTP Login, Health Vault, Orders, Notifications | `src/pages/AuthPage.jsx`, `src/pages/GenericDashboardPage.jsx`, `src/context/AuthContext.jsx`, `src/components/notifications/NotificationCenter.jsx` |
| **Order Tracking** | 5-step milestone tracker & live phlebotomist ETA | `src/pages/OrderTrackingPage.jsx`, `src/services/patientTrackingService.js` |
| **Phlebotomist Partner Portal** | Active queue, OTP verify, field status updates | `src/pages/PhlebotomistPortalPage.jsx`, `src/services/phlebotomistService.js` |
| **Admin Portal** | Orders, Dispatch, Phlebotomists, Notifications, Prescriptions, Settings | `src/pages/AdminDashboardPage.jsx`, `src/services/adminService.js`, `src/services/dispatchService.js`, `src/components/admin/AdminDispatchPanel.jsx`, `src/components/admin/AdminPhlebotomistsPanel.jsx`, `src/components/admin/AdminNotificationsPanel.jsx` |

---

## 2. Backend: Supabase Edge Functions (`supabase/functions/`)

| Edge Function | Purpose |
| :--- | :--- |
| `create-razorpay-order` | Validates cart prices/promos/coins server-side and creates a Razorpay order + DB `orders` row |
| `verify-razorpay-payment` | Verifies Razorpay signature/capture and confirms order payment |
| `razorpay-webhook` | Handles async Razorpay `payment.captured` / payment webhooks |
| `validate-promo` | Server-side promo code validation |
| `send-sms-hook` | Verifies Standard Webhooks signature and sends OTP SMS via Fast2SMS DLT |
| `admin-create-phlebotomist` | Admin-only endpoint to create/link a phlebotomist `auth.users` account and `public.phlebotomists` profile |
| `reviewer-auth` | Reviewer authentication helper |

---

## 3. Database Migrations (`supabase/migrations/`)

| Migration | Purpose |
| :--- | :--- |
| `20261201_phase1_corrected_foundation.sql` | Phlebotomists, collection jobs, logistics RPCs, and RLS |
| `20261204_notifications_system.sql` | Type 1 (`notifications`) & Type 2 (`broadcast_notifications`), RLS, RPCs, automated order/collection triggers |
| `20261204_auto_collection_jobs_trigger.sql` | Auto-creates `collection_jobs` on order insert + `admin_sync_missing_collection_jobs()` + backfill |
| `20261204_phase1_scalability_indexes.sql` | Composite & lookup indexes for `collection_jobs`, `orders`, `patients`, `phlebotomists`, `services` |

---

## 4. Unit Tests & Build Commands

- **Run all unit tests (Node test runner):**
  ```bash
  node --test tests/*.test.js
  ```
  Test files: `dispatch.test.js`, `gps-tracking.test.js`, `notifications.test.js`, `patient-tracking.test.js`, `payment-utils.test.js`, `phase8-hardening.test.js`, `phlebotomist-portal.test.js`, `sample-logistics.test.js`, `send-sms-hook.test.js`.

- **Build production bundle + SEO prerender:**
  ```bash
  npm run build
  ```

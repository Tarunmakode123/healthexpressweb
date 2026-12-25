# Health Express — Codebase Architecture Guide

This guide explains how **Frontend**, **Backend/API**, **Database**, **AI**, **Mobile**, and **SEO/Deployment** are organized in this repository so any developer can navigate and extend the platform cleanly.

---

## 1. High-Level System Architecture

```mermaid
flowchart LR
  User["Web / Mobile User"] --> React["Frontend (React + Vite in src/)"]
  React --> SupabaseDB["Database (PostgreSQL + RLS in supabase/)"]
  React --> EdgeFn["Backend API (Supabase Edge Functions in supabase/functions/)"]
  EdgeFn --> Razorpay["Razorpay Payments & Webhooks"]
  EdgeFn --> AI["AI Services (ai-chat / ai-voice / RiskDetector)"]
  EdgeFn --> PushSMS["Firebase FCM Push & SMS Hooks"]
```

---

## 2. Frontend (`src/`)

| Folder | Purpose | Key Files |
|---|---|---|
| `src/pages/public/` | Public landing & informational pages | `HomePage.jsx`, `AboutPage.jsx`, `ContactPage.jsx`, `HowItWorksPage.jsx`, `ProvidersPage.jsx`, `LegalPage.jsx`, `ImportantInfoBeforeBookingPage.jsx` |
| `src/pages/catalog/` | Diagnostic tests, scans, packages, surgeries, genomics, nursing | `ServicesPage.jsx`, `ServiceDetailPage.jsx`, `SurgeriesPage.jsx`, `SurgeryDetailPage.jsx`, `GenomicsPage.jsx`, `HomeNursingCarePage.jsx` |
| `src/pages/telemedicine/` | Online doctor directory & profiles | `TelemedicinePage.jsx`, `DoctorDetailPage.jsx` |
| `src/pages/library/` | 288 SEO Health Library guides & calculators | `HealthLibraryPage.jsx`, `ArticleDetailPage.jsx`, `HealthCalculatorsPage.jsx`, `CalculatorDetailPage.jsx` |
| `src/pages/portals/` | Authenticated Patient, Admin & Phlebotomist portals | `GenericDashboardPage.jsx`, `AdminDashboardPage.jsx`, `PhlebotomistPortalPage.jsx`, `PhlebotomistOnboardingPage.jsx`, `OrderTrackingPage.jsx`, `AuthPage.jsx` |
| `src/pages/admin/` | Dispatch operations console | `Dispatch.jsx` |
| `src/components/sections/` | Homepage modular sections | `HeroSection.jsx`, `RunningMarqueeStrip.jsx`, `HealthiansTrustStrip.jsx`, `HomeCategoryTiles.jsx`, `NewServicesSection.jsx`, `HealthCheckupJourney.jsx`, `HealthExpressAdvantage.jsx`, `HealthRecordsSection.jsx`, `Newreviewsection.jsx`, `Newfaqsection.jsx`, `HealthLibrarySection.jsx` |
| `src/components/layout/` | Global navigation, footer & sticky strips | `Navbar.jsx`, `Footer.jsx`, `CallbackBottomStrip.jsx`, `StickyMobileCTA.jsx` |
| `src/components/cart/` | Slide-over Health Basket & checkout | `CartDrawer.jsx` |
| `src/components/common/` | Shared modals, icons & banners | `PrescriptionModal.jsx`, `CallbackModal.jsx`, `AuthModal.jsx`, `LibraryIcons.jsx`, `TelemedicineIcons.jsx` |
| `src/context/` | Global React state | `AuthContext.jsx`, `CartContext.jsx` |
| `src/data/` | Static catalog & content datasets | `services.js`, `articles.js`, `importedArticles.js`, `doctors.js`, `surgeries.js`, `calculators.js`, `genomics.js` |
| `src/services/` | Frontend API & Supabase query modules | `catalogService.js`, `adminService.js`, `walletService.js`, `onboardingService.js`, `sampleLogisticsService.js`, `serviceabilityService.js` |
| `src/utils/` | Pure utility helpers | `productCardHelpers.js`, `articleContentHelpers.js`, `catalogPriceValidator.js`, `invoiceGenerator.js`, `whatsapp.js` |
| `src/seo/` | Route SEO titles, descriptions & canonical URLs | `metadata.js` |

---

## 3. Backend / Serverless API (`supabase/functions/`, `api/`, `src/server/`)

- **`supabase/functions/`** (Deno Edge Functions deployed to Supabase):
  - **Payments & Promos:** `create-razorpay-order/`, `verify-razorpay-payment/`, `razorpay-webhook/`, `process-refund/`, `validate-promo/`
  - **Auth & Notifications:** `send-sms-hook/`, `send-push-notification/`, `admin-create-phlebotomist/`
  - **Shared Adapter:** `_shared/node-handler-adapter.ts`
- **`api/` & `src/server/payment-utils.js`**: Node/serverless endpoint handlers and shared Razorpay/signature verification helpers.

---

## 4. Database (`supabase/`)

- **`supabase/schema.sql`**: Base PostgreSQL schema.
- **`supabase/migrations/`**: Chronological SQL migrations (`YYYYMMDD_*.sql`) covering:
  - Orders, payments, COD reconciliation & wallets
  - RBAC, Admin & Phlebotomist onboarding/approvals
  - Multi-provider pricing & catalog updates (`lab_test_batches/`, `radiology_batches/`, `genomics_batches/`)
  - Patient profiles, family members & consent logs
  - AI usage budget & rate limiting

---

## 5. AI Modules (`src/components/chat/` + `supabase/functions/ai-*`)

- **Frontend AI Assistant:** `src/components/chat/HealthExpressAssistant.jsx`, `ChatMarkdown.jsx`
- **Backend AI Endpoints:**
  - `supabase/functions/ai-chat/` (`index.ts`, `usageControl.ts`) — Gemini-backed assistant with rate limiting
  - `supabase/functions/ai-voice/` — Voice assistant endpoint
- **Planned RiskDetector AI Integration:**
  - Frontend route: `src/pages/library/RiskReportPage.jsx` (`/risk-report`)
  - Backend proxy: `supabase/functions/risk-report/` (holds `X-Partner-Key` and handles ECDH P-256 + AES-256-GCM encryption)

---

## 6. Mobile App & CI/CD

- **Android App:** `android/` + `capacitor.config.json` (built automatically by `.github/workflows/android-apk.yml`)
- **SEO Prerenderer:** `scripts/prerender-seo.js` (generates static SEO HTML for 4,400+ routes and `dist/sitemap.xml` during `npm run build`)
- **Production Deploy:** `.github/workflows/deploy-main.yml` (runs on every push to `main` and deploys `dist/` batches to Hostinger via FTP)

---

## Where to Put Future Changes

1. **New consumer/portal page** → Put in the matching `src/pages/<domain>/` folder and register its lazy route in `src/App.jsx`.
2. **New backend API** → Create `supabase/functions/<feature-name>/index.ts`.
3. **New DB table or column** → Add `supabase/migrations/YYYYMMDD_<description>.sql`.
4. **New AI tool** → Put UI in `src/components/chat/` (or `src/pages/library/`) and server logic in `supabase/functions/ai-*/`.

---

<!-- AUTO-GENERATED-INVENTORY:START -->
## Live Repository Inventory *(Auto-generated by `npm run docs:sync`)*

### Frontend Pages (`src/pages/`)
- `src/pages/admin/` (1): Dispatch.tsx
- `src/pages/catalog/` (6): GenomicsPage.jsx, HomeNursingCarePage.jsx, ServiceDetailPage.jsx, ServicesPage.jsx, SurgeriesPage.jsx, SurgeryDetailPage.jsx
- `src/pages/library/` (4): ArticleDetailPage.jsx, CalculatorDetailPage.jsx, HealthCalculatorsPage.jsx, HealthLibraryPage.jsx
- `src/pages/portals/` (8): AdminDashboardPage.jsx, AuthPage.jsx, CustomerDashboardPage.jsx, GenericDashboardPage.jsx, OrderTrackingPage.jsx, PhlebotomistOnboardingPage.jsx, PhlebotomistPortalPage.jsx, UserDashboardPage.jsx
- `src/pages/public/` (7): AboutPage.jsx, ContactPage.jsx, HomePage.jsx, HowItWorksPage.jsx, ImportantInfoBeforeBookingPage.jsx, LegalPage.jsx, ProvidersPage.jsx
- `src/pages/telemedicine/` (2): DoctorDetailPage.jsx, TelemedicinePage.jsx

### Backend Edge Functions (`supabase/functions/`)
- `supabase/functions/_shared/` (1): node-handler-adapter.ts
- `supabase/functions/admin-create-phlebotomist/` (1): index.ts
- `supabase/functions/ai-chat/` (2): index.ts, usageControl.ts
- `supabase/functions/ai-voice/` (1): index.ts
- `supabase/functions/create-razorpay-order/` (1): index.ts
- `supabase/functions/deno.json`
- `supabase/functions/deno.lock`
- `supabase/functions/process-refund/` (2): deno.json, index.ts
- `supabase/functions/razorpay-webhook/` (2): deno.json, index.ts
- `supabase/functions/reviewer-auth/` (0): 
- `supabase/functions/send-push-notification/` (2): deno.json, index.ts
- `supabase/functions/send-sms-hook/` (1): index.ts
- `supabase/functions/validate-promo/` (1): index.ts
- `supabase/functions/verify-razorpay-payment/` (1): index.ts

### Database Migrations (`supabase/migrations/` — 66 SQL files, latest 10)
- `20261216_restrict_anon_services_columns.sql`
- `20261217_multi_provider_services.sql`
- `20261219_phase1_rbac_and_auth.sql`
- `20261219_phase2_onboarding_and_approvals.sql`
- `20261222_replace_health_packages_catalog.sql`
- `20261223_patient_profile_consent_and_fixes.sql`
- `20261225_harden_patients_and_order_tracking.sql`
- `20261225_provider_locations_and_branches.sql`
- `20261225_restrict_order_items_insert_rls.sql`
- `20261225_revoke_internal_rpc_access.sql`
<!-- AUTO-GENERATED-INVENTORY:END -->

# Health Express — Official Public Website

> **Your personal health manager, for you and your family.**  
> Official repository for the Health Express public website.

---

## 🏥 Overview

**Health Express** helps you find, coordinate, and manage healthcare for yourself and your family — starting with diagnostics and home nursing, and growing toward a more connected healthcare experience.

This repository contains the public website, built with a focus on clear positioning, family health management, high-end commercial healthcare photography, dynamic interactive widgets, AI Healthcare Assistant with 3D Avatar, patient authentication, and a zero-friction WhatsApp prescription coordination workflow.

---

## ✨ Key Features & AI Healthcare Assistant

- **Health Express AI Healthcare Service Assistant (`HealthExpressAssistant.jsx`)**:
  - **Interactive 3D Avatar & Live Glow Ring**: Features a friendly, professional 3D Healthcare Care Manager avatar portrait (`assistant_avatar.jpg`) with an ambient pulse glow ring and online indicator.
  - **Dynamic Speech Teaser Tooltips**: Automatically rotates floating message prompt tips next to the widget button (*"💬 Need help with prescriptions?"*, *"🧪 Find lab tests in Bengaluru"*, *"🏡 Ask about Home Nursing Care"*).
  - **Conversational Service Assistant**: Context-aware AI navigation assistant built for healthcare discovery, test guidance, and Bengaluru locality availability.
  - **Natural Language & Hinglish NLP**: Understands English and Hinglish queries (*"blood test karwana hai"*, *"prescription WhatsApp pe bhejni hai"*, *"CBC test price"*, *"home collection"*).
  - **Medical Safety & Emergency Disclaimers**: Includes strict medical safety guardrails (does not diagnose symptoms or prescribe drugs; attaches clear medical disclaimers and emergency notices).
  - **Contextual WhatsApp Prefilled Message Generator**: Dynamically formats customized WhatsApp messages based on the exact test, service, or prescription intent.
  - **Quick Action Chips**: Includes 1-click interactive action buttons (`[📄 Send / Upload Prescription]`, `[🧪 Find a Test]`, `[🏡 Home Healthcare Nursing]`, `[📍 Bengaluru Locality Coverage]`).
  - **Responsive Floating Widget**: Positioned cleanly at the bottom-right of desktop screens and bottom sheet drawer on mobile viewports.
- **High-End Commercial Photography Assets**:
  - `assistant_avatar.jpg`: Friendly 3D healthcare care manager avatar portrait for the AI Assistant.
  - `hero_home_care.jpg`: Warm, professional editorial photography depicting home nursing care coordination in an Indian home.
  - `family_care.jpg`: Multi-generational Indian family portrait representing family health management with trust and care.
- **Primary Conversion CTA**: *"Send Prescription on WhatsApp"* visually prioritized across Hero, Services, and sticky mobile views.
- **Sticky Mobile WhatsApp CTA Bar (`StickyMobileCTA.jsx`)**: Floating non-intrusive mobile conversion bar for 1-tap WhatsApp prescription uploads on smartphones.
- **Official Brand Identity & Favicon**: Includes the official Health Express logo (*Everything Health - Fast Tracked*) and brand favicon (`public/favicon.png`).
- **Core Positioning**: *"Your personal health manager, for you and your family."*
- **Launch Scope**: Focused on **Diagnostics & Preventive Health Packages** and **Home Nursing** in **Bengaluru**.
- **Patient Authentication Page (`/auth`, `/login`, `/signup`)**:
  - Dual modes for **Sign In** and **Sign Up**.
  - **Indian Mobile OTP** login with 10-digit number validation, 4-digit code verification, countdown timer, and resend OTP support.
  - **Email & Password** alternative authentication with show/hide password toggle.
  - **AuthContext & Local Storage State**: Persisted patient session with user profile menu in Navbar.
- **Interactive Bengaluru Locality Checker**: Live search and quick selector tags for Koramangala, Indiranagar, HSR Layout, Whitefield, Bellandur, Jayanagar, Electronic City, Sarjapur Road, Hebbal, and JP Nagar with instant coverage status & direct locality booking.
- **Interactive Test Package Estimator**: Multi-test selector (CBC, Thyroid Profile, Vitamin D, HbA1c, Lipid Profile, Full Body Checkup) with real-time package estimation and 1-click WhatsApp order generation.
- **Dynamic Category Filter Tabs**: Filter services dynamically across Diagnostics, Care at Home, and Specialized Care with custom feature badges.
- **Glassmorphism, Mesh Gradients & Micro-Animations**:
  - **Radial Mesh Gradients (`.bg-mesh-purple`, `.bg-mesh-dark`)**: Soft purple and deep dark radial light overlays across section backgrounds.
  - **Animated Gradient Headers (`.gradient-text-purple`, `.gradient-text-light`)**: Gradient typography shifts for section titles.
  - **Glowing Card Hover Effects (`.hover-glow`, `.card-interactive`)**: Smooth 3D tilt, subtle vertical translation, and soft purple glow shadow elevation on hover.
- **Secure Guest Prescription Upload System & System of Record**:
  - **Zero-Friction Guest Flow**: Visitors can upload prescriptions without mandatory login or account creation.
  - **3-Step Interactive Wizard (`PrescriptionModal.jsx`)**: File Upload (drag & drop, MIME validation, max 10MB check) → Patient Details (Name, E.164 Mobile Normalization, Locality) → Confirmation & System of Record Registration.
  - **Human-Readable Enquiry ID Generator (`src/utils/enquiryCode.js`)**: Generates collision-safe enquiry codes (e.g. `HE-2026-89421`).
  - **Private Storage Security**: Uploaded files are stored in a Private Supabase Storage Bucket (`public = false`) and accessible only via short-lived signed URLs.
  - **Indian E.164 Phone Normalization (`src/utils/phone.js`)**: Converts 10-digit Indian numbers starting with 6,7,8,9 to standard `+91XXXXXXXXXX`.
  - **Post-OTP Account Linking Trigger**: Hardened PostgreSQL function `link_guest_records_on_otp_login` links past guest prescriptions to authenticated users upon SMS OTP verification.

---

## 🔒 Supabase Architecture & Production SQL Setup

### 1. Database Schema & RLS Setup
Run the production SQL migration script located at `supabase/schema.sql` in your Supabase SQL Editor:
- **`patients` table**: Stores patient profiles with `phone_e164` unique identifier and nullable `user_id`.
- **`enquiries` table**: System of record for patient service enquiries with human-readable `enquiry_code`.
- **`prescriptions` table**: Stores document metadata (`file_path`, `file_name`, `file_size`, `file_type`).
- **Private Storage Bucket `prescriptions`**: Configured with `public = false` and 10MB file limit.

### 2. Environment Variables Configuration

Create a `.env` file in the project root:

```env
# Public Supabase Frontend Credentials (Anon Key ONLY - NEVER Service Role)
VITE_SUPABASE_URL=https://your-supabase-project-id.supabase.co
VITE_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...

# Configurable WhatsApp Coordination Number
VITE_HEALTH_EXPRESS_WHATSAPP_NUMBER=918123414120
```

> ⚠️ **SECURITY WARNING**: `SUPABASE_SERVICE_ROLE_KEY` must **NEVER** be placed in frontend `.env` files or exposed to client-side code.

### Temporary Razorpay Reviewer Login

The reviewer login is a temporary, server-flagged option and is not a replacement for mobile OTP. Normal customer login continues to use the existing Supabase phone OTP flow. The reviewer login calls a Supabase Edge Function; it does not require a separate Hostinger Node.js app or use `VITE_API_BASE_URL`.

The Edge Function checks the server-side feature flag and exact reviewer credential pair, applies the persistent login rate limit, verifies the pre-provisioned reviewer account is an ordinary customer, then signs that account into Supabase Auth. The reviewer-facing password is different from the account's Supabase Auth password. The latter is stored only as an Edge Function secret so the reviewer cannot bypass the feature flag by signing in directly to Supabase Auth.

Set these secrets for the Supabase project:

```env
ENABLE_RAZORPAY_REVIEWER_LOGIN=true
RAZORPAY_REVIEWER_EMAIL=<dedicated-lowercase-reviewer-email>
RAZORPAY_REVIEWER_PASSWORD=<temporary-strong-password>
RAZORPAY_REVIEWER_AUTH_PASSWORD=<different-random-supabase-auth-password>
RAZORPAY_REVIEWER_PHONE=<dedicated-test-phone-in-E.164-format>
REVIEWER_ALLOWED_ORIGIN=https://healthexpress.care
```

Set the values as Supabase Edge Function secrets, not GitHub Actions secrets or `VITE_` variables. `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` are provided to the Edge Function by Supabase. The service-role key is used only inside the function and by the one-time provisioning script; never expose or add it to a frontend variable. Add production `www` or other website origins to `REVIEWER_ALLOWED_ORIGIN` as a comma-separated list of exact origins (no paths or trailing slash).

The function accepts only the configured website origins and uses Supabase's rate-limit migration. It returns a genuine Supabase Auth session, which the frontend installs with `supabase.auth.setSession()`. The reviewer password is sent to the Edge Function over HTTPS for validation and is never logged, bundled, or saved in browser storage. The hidden Supabase Auth password and service-role key never leave the Edge Function.

#### Supabase reviewer account setup

1. Apply the existing migrations that create the customer, phlebotomist, and lab-staff tables (including `20261201_phase1_corrected_foundation.sql` and `20261201_phase2_logistics_extension.sql`), followed by `supabase/migrations/20261201_reviewer_login_rate_limit.sql`.
2. Keep the existing phone OTP flow and do not add email/password registration. Enable Supabase Auth email/password sign-in for the pre-created reviewer user. Do not reuse an administrator, operations, phlebotomist, laboratory, or real customer account.
3. On a trusted machine, create a temporary, gitignored `.env.reviewer` file containing `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `RAZORPAY_REVIEWER_EMAIL`, `RAZORPAY_REVIEWER_PASSWORD`, `RAZORPAY_REVIEWER_AUTH_PASSWORD`, and `RAZORPAY_REVIEWER_PHONE`. Provision the Supabase Auth user and customer test-patient profile by running:

   ```sh
   node --env-file=.env.reviewer scripts/provision-reviewer-user.js
   ```

   The provisioning script sets the Auth user's **app metadata** to reviewer with the ordinary `authenticated` role, creates a non-admin patient profile, uses the hidden Supabase Auth password, and refuses accounts with admin/staff roles. The reviewer receives only `RAZORPAY_REVIEWER_EMAIL` and `RAZORPAY_REVIEWER_PASSWORD`. Delete the temporary env file after provisioning.
4. Create a separate gitignored `.env.reviewer-edge` file containing the six variables in the Edge secrets block above, then upload them and deploy the function:

   ```sh
   supabase secrets set --env-file .env.reviewer-edge
   supabase functions deploy reviewer-auth --no-verify-jwt
   ```

   Link the Supabase CLI to the correct project first. The function validates its own origin, feature flag, rate limit, reviewer account, and credentials; the no-JWT deployment setting is required because the reviewer has not signed in yet when invoking it. Remove the old reviewer-only variables from GitHub Actions secrets after moving them to Supabase. Keep any unrelated `VITE_API_BASE_URL` setting used by other APIs unchanged.
5. In staging, confirm the reviewer login option appears only when the Edge Function reports enabled. Sign in, browse tests, create a test booking, and reach checkout. Verify normal phone OTP still works, the reviewer cannot read another customer's records, and the reviewer cannot access admin, operations, phlebotomist, or laboratory areas. The current booking/checkout flow does not request a second phone OTP; the test patient phone is profile/contact data, not a login factor. Do not share reviewer credentials until these checks pass.
6. After approval, set `ENABLE_RAZORPAY_REVIEWER_LOGIN=false` as an Edge Function secret. Also disable the dedicated Supabase Auth user and revoke its sessions; the flag blocks new reviewer logins but does not instantly invalidate an already-issued Supabase access token.

---

## 🌐 Official Social Links & Contact

- **Phone / WhatsApp**: [+91 81234 14120](https://wa.me/918123414120)
- **Provider Contact Email**: `hello@healthexpress.care`
- **Instagram**: [https://www.instagram.com/healthexpress_india](https://www.instagram.com/healthexpress_india)
- **Facebook**: [https://www.facebook.com/HealthExpressIndia/](https://www.facebook.com/HealthExpressIndia/)
- **LinkedIn**: [https://www.linkedin.com/company/healthexpressindia](https://www.linkedin.com/company/healthexpressindia)
- **X (Twitter)**: [https://x.com/HealthExpressIN](https://x.com/HealthExpressIN)

---

## 🛠️ Technology Stack

- **Frontend**: React (Vite)
- **Database & Storage**: Supabase PostgreSQL & Private Supabase Storage
- **State Management**: React Context (`AuthContext`)
- **AI & NLP Engine**: Client-side Chatbot Engine (`chatbotEngine.js` & `chatbotKnowledge.js`)
- **Styling**: Tailwind CSS, Glassmorphism, Custom Keyframes
- **Iconography**: Lucide Icons
- **Routing**: React Router

---

## 🚀 Getting Started

### Local Setup Instructions

1. **Clone the repository**:
   ```bash
   git clone https://github.com/Tarunmakode123/healthexpressweb.git
   cd healthexpressweb
   ```

2. **Install dependencies**:
   ```bash
   npm install
   ```

3. **Configure Environment Variables**:
   Create a `.env` file in the root directory:
   ```env
   VITE_SUPABASE_URL=https://your-project.supabase.co
   VITE_SUPABASE_ANON_KEY=your-anon-key
   VITE_HEALTH_EXPRESS_WHATSAPP_NUMBER=918123414120
   ```

4. **Run the development server**:
   ```bash
   npm run dev
   ```

5. **Build for production**:
   ```bash
   npm run build
   ```

---

## 🔒 Privacy & Compliance Notice

This public website serves as a discovery and customer engagement interface. No sensitive patient health records, uploaded prescriptions, or private medical data are exposed or stored publicly. All uploaded healthcare documents are secured in a private storage bucket behind Row Level Security.

---

© 2025–2026 Health Express. All rights reserved.  
*Your personal health manager, for you and your family.*


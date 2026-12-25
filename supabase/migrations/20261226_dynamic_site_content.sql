-- ============================================================================
-- HealthExpress — Phase 1 CMS: Dynamic Site Content, Banners & Legal Policies
-- Migration: 20261226_dynamic_site_content.sql
--
-- Features:
--   1. `public.site_content` JSONB CMS table for Homepage Hero, 5 Revolving
--      Health Package Banners, Contact Info, About Page, and Legal Policies.
--   2. Strict RLS: Public can read active entries; Admin (`check_is_admin()`)
--      can manage all entries.
--   3. Idempotent initial seed for `hero_config`, `hero_package_banners`, and
--      `contact_info`.
-- ============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS public.site_content (
  key text PRIMARY KEY,
  label text NOT NULL,
  category text NOT NULL DEFAULT 'general',
  content jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_active boolean NOT NULL DEFAULT true,
  updated_by uuid NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_site_content_category ON public.site_content(category);

ALTER TABLE public.site_content ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can view active site content" ON public.site_content;
CREATE POLICY "Public can view active site content"
  ON public.site_content
  FOR SELECT
  TO anon, authenticated
  USING (is_active = true);

DROP POLICY IF EXISTS "Admin can manage site content" ON public.site_content;
CREATE POLICY "Admin can manage site content"
  ON public.site_content
  FOR ALL
  TO authenticated
  USING (public.check_is_admin() = true)
  WITH CHECK (public.check_is_admin() = true);

GRANT SELECT ON public.site_content TO anon, authenticated;
GRANT ALL ON public.site_content TO authenticated, service_role;

INSERT INTO public.site_content (key, label, category, content, is_active)
VALUES
  (
    'hero_config',
    'Homepage Hero Headline & Search',
    'homepage',
    '{
      "headline_prefix": "Your Personal",
      "headline_highlight": "Health Manager,",
      "headline_suffix": "for You and Your Family",
      "subtitle": "Quality care at home. Trusted partners. Transparent pricing.",
      "search_placeholder": "Search tests, services or health packages"
    }'::jsonb,
    true
  ),
  (
    'hero_package_banners',
    'Homepage Revolving 5 Health Package Banners',
    'banners',
    '{
      "items": [
        {
          "name": "Annual Preventive Health Assessment",
          "slug": "annual-preventive-health-assessment",
          "params": 76,
          "sellingPrice": 4500,
          "mrp": 13000,
          "discount": "65% OFF",
          "tag": "BEST VALUE",
          "gradient": "from-[#f5eeff] via-white to-[#e9d8ff]",
          "accent": "bg-purple-700"
        },
        {
          "name": "Comprehensive Preventive Assessment",
          "slug": "comprehensive-preventive-assessment",
          "params": 87,
          "sellingPrice": 12000,
          "mrp": 24000,
          "discount": "50% OFF",
          "tag": "MOST COMPREHENSIVE",
          "gradient": "from-[#eef8ff] via-white to-[#e0f2fe]",
          "accent": "bg-purple-700"
        },
        {
          "name": "Symptom-Led Fever Assessment",
          "slug": "symptom-led-fever-assessment",
          "params": 37,
          "sellingPrice": 1400,
          "mrp": 2800,
          "discount": "50% OFF",
          "tag": "FAST SCREENING",
          "gradient": "from-[#ecfdf5] via-white to-[#d1fae5]",
          "accent": "bg-emerald-700"
        },
        {
          "name": "Routine Diabetic Checkup",
          "slug": "routine-diabetic-checkup",
          "params": 70,
          "sellingPrice": 5000,
          "mrp": 9000,
          "discount": "44% OFF",
          "tag": "DIABETES CARE",
          "gradient": "from-[#fff7ed] via-white to-[#ffedd5]",
          "accent": "bg-purple-700"
        },
        {
          "name": "Weight Management & Metabolic Health",
          "slug": "weight-management-metabolic-health",
          "params": 39,
          "sellingPrice": 5000,
          "mrp": 10500,
          "discount": "52% OFF",
          "tag": "METABOLIC PANEL",
          "gradient": "from-[#fdf2f8] via-white to-[#fce7f3]",
          "accent": "bg-purple-700"
        }
      ]
    }'::jsonb,
    true
  ),
  (
    'contact_info',
    'Support Phone, WhatsApp, Email & Office Address',
    'contact',
    '{
      "brand": "Health Express",
      "phone": "+91 76765 58809",
      "whatsapp": "+917676558809",
      "email": "hello@healthexpress.care",
      "leadership_email": "neha@healthexpress.care",
      "address": "No 9 VMS Tower, Thambu Chetty Palya Main Rd, Opposite Amma\u0027s Pastry, Bengaluru, Karnataka - 560016, India",
      "hours": "7:00 AM - 9:00 PM (Monday - Sunday)",
      "pilot_city": "Bengaluru"
    }'::jsonb,
    true
  )
ON CONFLICT (key) DO NOTHING;

COMMIT;

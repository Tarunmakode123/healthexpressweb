-- ============================================================================
-- HealthExpress — Dynamic Custom Fields Registry & Bulk Import Support
-- Migration: 20261226_custom_fields_and_registry.sql
--
-- Features:
--   1. Adds `custom_fields jsonb NOT NULL DEFAULT '{}'::jsonb` to `services`,
--      `doctors`, `surgeries`, `articles`, and `service_providers`.
--   2. Creates `public.custom_field_definitions` to auto-register new columns
--      detected during CSV Bulk Import or created manually in Admin.
--   3. Strict RLS: Public can read field definitions; Admin (`check_is_admin()`)
--      can manage all definitions.
-- ============================================================================

BEGIN;

ALTER TABLE IF EXISTS public.services
  ADD COLUMN IF NOT EXISTS custom_fields jsonb NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE IF EXISTS public.doctors
  ADD COLUMN IF NOT EXISTS custom_fields jsonb NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE IF EXISTS public.surgeries
  ADD COLUMN IF NOT EXISTS custom_fields jsonb NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE IF EXISTS public.articles
  ADD COLUMN IF NOT EXISTS custom_fields jsonb NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE IF EXISTS public.service_providers
  ADD COLUMN IF NOT EXISTS custom_fields jsonb NOT NULL DEFAULT '{}'::jsonb;

CREATE TABLE IF NOT EXISTS public.custom_field_definitions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_type text NOT NULL CHECK (entity_type IN ('services', 'doctors', 'surgeries', 'articles', 'service_providers')),
  field_key text NOT NULL,
  field_label text NOT NULL,
  field_type text NOT NULL DEFAULT 'text',
  show_on_website boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (entity_type, field_key)
);

CREATE INDEX IF NOT EXISTS idx_custom_field_defs_entity ON public.custom_field_definitions(entity_type);

ALTER TABLE public.custom_field_definitions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can view custom field definitions" ON public.custom_field_definitions;
CREATE POLICY "Public can view custom field definitions"
  ON public.custom_field_definitions
  FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Admin can manage custom field definitions" ON public.custom_field_definitions;
CREATE POLICY "Admin can manage custom field definitions"
  ON public.custom_field_definitions
  FOR ALL
  TO authenticated
  USING (public.check_is_admin() = true)
  WITH CHECK (public.check_is_admin() = true);

GRANT SELECT ON public.custom_field_definitions TO anon, authenticated;
GRANT ALL ON public.custom_field_definitions TO authenticated, service_role;

COMMIT;

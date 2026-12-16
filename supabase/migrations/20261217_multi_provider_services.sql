-- ============================================================================
-- HealthExpress — Multi-Provider Services & Dynamic Lowest-Price System
-- Migration: 20261217_multi_provider_services.sql
--
-- Features:
--   1. public.service_providers: Master directory of diagnostic labs & partners.
--   2. public.provider_services: Per-provider pricing, B2B cost, TAT & fulfillment.
--   3. Automatic lowest-price sync back to public.services so catalog cards
--      always show the lowest active discounted price ("From ₹...") without
--      duplicate service cards.
--   4. Idempotent backfill from existing public.services rows.
--   5. Strict RLS + column-level anon grants (hiding b2b_price & provider_test_code).
-- ============================================================================

BEGIN;

-- 1. Service Providers Table
CREATE TABLE IF NOT EXISTS public.service_providers (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  slug TEXT NOT NULL UNIQUE,
  accreditation TEXT DEFAULT 'NABL Accredited',
  description TEXT NULL,
  cities JSONB DEFAULT '[]'::jsonb,
  home_collection_supported BOOLEAN DEFAULT true,
  centre_visit_supported BOOLEAN DEFAULT true,
  active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_service_providers_active ON public.service_providers(active);
CREATE INDEX IF NOT EXISTS idx_service_providers_slug ON public.service_providers(slug);

ALTER TABLE public.service_providers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can view active service providers" ON public.service_providers;
CREATE POLICY "Public can view active service providers"
  ON public.service_providers
  FOR SELECT
  USING (active = true);

DROP POLICY IF EXISTS "Admin can manage service providers" ON public.service_providers;
CREATE POLICY "Admin can manage service providers"
  ON public.service_providers
  FOR ALL
  USING (public.check_is_admin() = true)
  WITH CHECK (public.check_is_admin() = true);

-- 2. Provider Services Bridge Table
CREATE TABLE IF NOT EXISTS public.provider_services (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  provider_id UUID NOT NULL REFERENCES public.service_providers(id) ON DELETE CASCADE,
  service_id UUID NOT NULL REFERENCES public.services(id) ON DELETE CASCADE,
  provider_test_code TEXT NULL,
  mrp NUMERIC(10,2) NULL,
  selling_price NUMERIC(10,2) NOT NULL CHECK (selling_price >= 0),
  b2b_price NUMERIC(10,2) NULL,
  discount_percentage TEXT NULL,
  turnaround_time TEXT NULL,
  home_collection_available BOOLEAN DEFAULT false,
  centre_visit_required BOOLEAN DEFAULT false,
  notes TEXT NULL,
  active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  UNIQUE (provider_id, service_id)
);

CREATE INDEX IF NOT EXISTS idx_provider_services_service ON public.provider_services(service_id);
CREATE INDEX IF NOT EXISTS idx_provider_services_provider ON public.provider_services(provider_id);
CREATE INDEX IF NOT EXISTS idx_provider_services_active_price ON public.provider_services(service_id, active, selling_price);

ALTER TABLE public.provider_services ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can view active provider services" ON public.provider_services;
CREATE POLICY "Public can view active provider services"
  ON public.provider_services
  FOR SELECT
  USING (
    active = true
    AND EXISTS (
      SELECT 1 FROM public.service_providers sp
      WHERE sp.id = provider_id AND sp.active = true
    )
  );

DROP POLICY IF EXISTS "Admin can manage provider services" ON public.provider_services;
CREATE POLICY "Admin can manage provider services"
  ON public.provider_services
  FOR ALL
  USING (public.check_is_admin() = true)
  WITH CHECK (public.check_is_admin() = true);

-- Restrict anon from reading b2b_price / provider_test_code
REVOKE SELECT ON TABLE public.provider_services FROM anon;
GRANT SELECT (
  id,
  provider_id,
  service_id,
  mrp,
  selling_price,
  discount_percentage,
  turnaround_time,
  home_collection_available,
  centre_visit_required,
  notes,
  active,
  created_at,
  updated_at
) ON TABLE public.provider_services TO anon;

-- 3. Trigger Function: Sync Lowest Active Provider Price onto public.services
CREATE OR REPLACE FUNCTION public.recompute_service_lowest_price(target_service_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  best_row RECORD;
BEGIN
  IF target_service_id IS NULL THEN
    RETURN;
  END IF;

  SELECT
    ps.selling_price,
    ps.mrp,
    ps.discount_percentage,
    ps.turnaround_time,
    ps.home_collection_available,
    ps.centre_visit_required,
    sp.name AS provider_name
  INTO best_row
  FROM public.provider_services ps
  INNER JOIN public.service_providers sp ON sp.id = ps.provider_id
  WHERE ps.service_id = target_service_id
    AND ps.active = true
    AND sp.active = true
  ORDER BY ps.selling_price ASC, ps.updated_at DESC
  LIMIT 1;

  IF FOUND THEN
    UPDATE public.services
    SET
      selling_price = best_row.selling_price,
      mrp = COALESCE(best_row.mrp, mrp),
      discount_percentage = COALESCE(best_row.discount_percentage, discount_percentage),
      provider = best_row.provider_name,
      updated_at = now()
    WHERE id = target_service_id;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.trg_provider_services_sync_lowest()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    PERFORM public.recompute_service_lowest_price(OLD.service_id);
    RETURN OLD;
  ELSE
    PERFORM public.recompute_service_lowest_price(NEW.service_id);
    IF TG_OP = 'UPDATE' AND OLD.service_id IS DISTINCT FROM NEW.service_id THEN
      PERFORM public.recompute_service_lowest_price(OLD.service_id);
    END IF;
    RETURN NEW;
  END IF;
END;
$$;

DROP TRIGGER IF EXISTS trg_provider_services_after_change ON public.provider_services;
CREATE TRIGGER trg_provider_services_after_change
  AFTER INSERT OR UPDATE OR DELETE ON public.provider_services
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_provider_services_sync_lowest();

CREATE OR REPLACE FUNCTION public.trg_service_providers_sync_lowest()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  svc_rec RECORD;
BEGIN
  IF OLD.active IS DISTINCT FROM NEW.active OR OLD.name IS DISTINCT FROM NEW.name THEN
    FOR svc_rec IN
      SELECT DISTINCT service_id
      FROM public.provider_services
      WHERE provider_id = NEW.id
    LOOP
      PERFORM public.recompute_service_lowest_price(svc_rec.service_id);
    END LOOP;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_service_providers_after_update ON public.service_providers;
CREATE TRIGGER trg_service_providers_after_update
  AFTER UPDATE ON public.service_providers
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_service_providers_sync_lowest();

-- 4. Idempotent Backfill from Existing public.services
INSERT INTO public.service_providers (name, slug, accreditation, active)
SELECT DISTINCT
  TRIM(s.provider) AS name,
  REGEXP_REPLACE(LOWER(TRIM(s.provider)), '[^a-z0-9]+', '-', 'g') AS slug,
  'NABL Accredited',
  true
FROM public.services s
WHERE s.provider IS NOT NULL
  AND TRIM(s.provider) <> ''
ON CONFLICT (name) DO NOTHING;

INSERT INTO public.provider_services (
  provider_id,
  service_id,
  provider_test_code,
  mrp,
  selling_price,
  b2b_price,
  discount_percentage,
  turnaround_time,
  home_collection_available,
  centre_visit_required,
  active
)
SELECT
  sp.id,
  s.id,
  s.service_code,
  s.mrp,
  s.selling_price,
  s.b2b_price,
  s.discount_percentage,
  s.turnaround_time,
  COALESCE(s.home_collection_available, false),
  COALESCE(s.centre_visit_required, false),
  COALESCE(s.active, true)
FROM public.services s
INNER JOIN public.service_providers sp ON sp.name = TRIM(s.provider)
WHERE s.provider IS NOT NULL
  AND TRIM(s.provider) <> ''
ON CONFLICT (provider_id, service_id) DO NOTHING;

COMMIT;

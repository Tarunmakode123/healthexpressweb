-- ============================================================================
-- HealthExpress — Multi-Branch Provider Locations & Distance Support
-- Migration: 20261225_provider_locations_and_branches.sql
--
-- Adds:
--   1. public.provider_locations: Multiple branch addresses & coordinates per
--      service provider (for exact user-to-lab distance calculation).
--   2. Strict RLS: Public can view active branches of active providers; Admins
--      (public.check_is_admin() = true) have full CRUD.
--   3. Idempotent seed for Asian Health Meter (TC Palya, Bengaluru 560016).
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.provider_locations (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  provider_id UUID NOT NULL REFERENCES public.service_providers(id) ON DELETE CASCADE,
  branch_name TEXT NOT NULL,
  address TEXT NOT NULL,
  city TEXT DEFAULT 'Bengaluru' NOT NULL,
  pincode TEXT NULL,
  latitude DOUBLE PRECISION NULL,
  longitude DOUBLE PRECISION NULL,
  is_primary BOOLEAN DEFAULT false,
  active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_provider_locations_provider ON public.provider_locations(provider_id);
CREATE INDEX IF NOT EXISTS idx_provider_locations_city ON public.provider_locations(city);
CREATE INDEX IF NOT EXISTS idx_provider_locations_active ON public.provider_locations(active);

ALTER TABLE public.provider_locations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can view active provider locations" ON public.provider_locations;
CREATE POLICY "Public can view active provider locations"
  ON public.provider_locations
  FOR SELECT
  USING (
    active = true
    AND EXISTS (
      SELECT 1 FROM public.service_providers sp
      WHERE sp.id = provider_id AND sp.active = true
    )
  );

DROP POLICY IF EXISTS "Admin can manage provider locations" ON public.provider_locations;
CREATE POLICY "Admin can manage provider locations"
  ON public.provider_locations
  FOR ALL
  USING (coalesce(public.check_is_admin(), false) = true)
  WITH CHECK (coalesce(public.check_is_admin(), false) = true);

GRANT SELECT ON public.provider_locations TO anon, authenticated;
GRANT ALL ON public.provider_locations TO authenticated, service_role;

-- Seed initial Bengaluru branch for Asian Health Meter (idempotent)
INSERT INTO public.provider_locations (
  provider_id,
  branch_name,
  address,
  city,
  pincode,
  latitude,
  longitude,
  is_primary,
  active
)
SELECT
  sp.id,
  'TC Palya Main Rd (Raghavendra Circle)',
  'No 9 VMS Tower, TC Palya Main Rd (Raghavendra Circle), opposite Amma''s Pastry, Bengaluru, Karnataka 560016',
  'Bengaluru',
  '560016',
  13.0285,
  77.6765,
  true,
  true
FROM public.service_providers sp
WHERE lower(sp.name) = 'asian health meter'
  AND NOT EXISTS (
    SELECT 1 FROM public.provider_locations pl
    WHERE pl.provider_id = sp.id AND pl.pincode = '560016'
  );

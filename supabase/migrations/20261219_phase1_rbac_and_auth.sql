-- ============================================================================
-- HealthExpress — Phase 1: Granular RBAC, Roles, Permissions & Vendor Members
-- Migration: 20261219_phase1_rbac_and_auth.sql
--
-- Goals:
--   1. Introduce normalized user_roles, role_permissions, and vendor_members.
--   2. Preserve 100% backward compatibility with legacy patients.is_admin = true
--      and phlebotomists.user_id = auth.uid().
--   3. Provide non-recursive SECURITY DEFINER helpers (has_permission,
--      get_my_access_profile) with safe search_path & least-privilege grants.
--   4. Provide Admin RPCs for assigning/revoking internal employee roles.
-- ============================================================================

BEGIN;

-- 1. Role Permissions Catalog
CREATE TABLE IF NOT EXISTS public.role_permissions (
  role_code TEXT NOT NULL,
  permission_code TEXT NOT NULL,
  description TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (role_code, permission_code)
);

ALTER TABLE public.role_permissions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users can read role permissions" ON public.role_permissions;
CREATE POLICY "Authenticated users can read role permissions"
  ON public.role_permissions
  FOR SELECT
  TO authenticated
  USING (true);

-- Seed permission matrix idempotently
INSERT INTO public.role_permissions (role_code, permission_code, description) VALUES
  -- SUPER_ADMIN
  ('SUPER_ADMIN', 'rbac.manage', 'Manage employee roles and permissions'),
  ('SUPER_ADMIN', 'onboarding.review', 'Approve or reject driver and vendor applications'),
  ('SUPER_ADMIN', 'dispatch.manage', 'Manage collection dispatch and fleet assignments'),
  ('SUPER_ADMIN', 'finance.payouts', 'Manage payments, COD reconciliation, refunds, and payouts'),
  ('SUPER_ADMIN', 'orders.support', 'View and manage customer orders, prescriptions, and tracking'),
  ('SUPER_ADMIN', 'catalog.manage', 'Manage services, categories, and service providers'),
  ('SUPER_ADMIN', 'analytics.view', 'View revenue, traffic, and AI usage analytics'),
  ('SUPER_ADMIN', 'notifications.manage', 'Send and manage broadcast and custom notifications'),
  ('SUPER_ADMIN', 'settings.manage', 'Manage system and dispatch configuration'),

  -- OPS_DISPATCHER
  ('OPS_DISPATCHER', 'dispatch.manage', 'Manage collection dispatch and fleet assignments'),
  ('OPS_DISPATCHER', 'orders.support', 'View customer orders for dispatch coordination'),
  ('OPS_DISPATCHER', 'catalog.manage', 'Manage pincodes and slot serviceability'),

  -- ONBOARDING_REVIEWER
  ('ONBOARDING_REVIEWER', 'onboarding.review', 'Review, approve, or reject driver and vendor applications'),
  ('ONBOARDING_REVIEWER', 'catalog.manage', 'View service providers during onboarding'),

  -- FINANCE_MANAGER
  ('FINANCE_MANAGER', 'finance.payouts', 'Manage payments, COD ledger, refunds, and settlements'),
  ('FINANCE_MANAGER', 'orders.support', 'View customer orders for billing reconciliation'),
  ('FINANCE_MANAGER', 'analytics.view', 'View revenue analytics'),

  -- SUPPORT_AGENT
  ('SUPPORT_AGENT', 'orders.support', 'Assist customers with orders, prescriptions, and tracking'),
  ('SUPPORT_AGENT', 'notifications.manage', 'Send customer support notifications'),

  -- PHLEBOTOMIST
  ('PHLEBOTOMIST', 'driver.offers.respond', 'Accept or decline timed collection job offers'),
  ('PHLEBOTOMIST', 'driver.jobs.execute', 'Execute assigned home sample collections and GPS updates'),

  -- VENDOR ROLES
  ('VENDOR_OWNER', 'vendor.orders.read', 'View orders assigned to own vendor'),
  ('VENDOR_OWNER', 'vendor.orders.manage', 'Confirm or reject bookings for own vendor'),
  ('VENDOR_OWNER', 'vendor.reports.upload', 'Upload diagnostic reports for own vendor orders'),
  ('VENDOR_OWNER', 'vendor.catalog.manage', 'Manage services and pricing for own vendor'),
  ('VENDOR_OWNER', 'vendor.team.manage', 'Manage staff members for own vendor'),
  ('VENDOR_OWNER', 'vendor.payouts.read', 'View settlements and payout history for own vendor'),

  ('VENDOR_MANAGER', 'vendor.orders.read', 'View orders assigned to own vendor'),
  ('VENDOR_MANAGER', 'vendor.orders.manage', 'Confirm or reject bookings for own vendor'),
  ('VENDOR_MANAGER', 'vendor.reports.upload', 'Upload diagnostic reports for own vendor orders'),
  ('VENDOR_MANAGER', 'vendor.catalog.manage', 'Manage services and pricing for own vendor'),

  ('VENDOR_LAB_TECH', 'vendor.orders.read', 'View lab orders assigned to own vendor'),
  ('VENDOR_LAB_TECH', 'vendor.reports.upload', 'Upload diagnostic reports for own vendor orders'),

  ('VENDOR_STAFF', 'vendor.orders.read', 'View bookings and schedules for own vendor')
ON CONFLICT (role_code, permission_code) DO NOTHING;

-- 2. User Roles Table
CREATE TABLE IF NOT EXISTS public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role_code TEXT NOT NULL CHECK (
    role_code IN (
      'SUPER_ADMIN',
      'OPS_DISPATCHER',
      'ONBOARDING_REVIEWER',
      'FINANCE_MANAGER',
      'SUPPORT_AGENT',
      'PHLEBOTOMIST',
      'VENDOR_OWNER',
      'VENDOR_MANAGER',
      'VENDOR_LAB_TECH',
      'VENDOR_STAFF'
    )
  ),
  is_active BOOLEAN NOT NULL DEFAULT true,
  granted_by UUID NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, role_code)
);

CREATE INDEX IF NOT EXISTS idx_user_roles_user_active ON public.user_roles(user_id, is_active);
CREATE INDEX IF NOT EXISTS idx_user_roles_role_active ON public.user_roles(role_code, is_active);

ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

-- 3. Vendor Members Table (Multi-Staff Vendor Isolation)
CREATE TABLE IF NOT EXISTS public.vendor_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vendor_id UUID NOT NULL REFERENCES public.service_providers(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  vendor_role TEXT NOT NULL DEFAULT 'VENDOR_STAFF' CHECK (
    vendor_role IN ('VENDOR_OWNER', 'VENDOR_MANAGER', 'VENDOR_LAB_TECH', 'VENDOR_STAFF')
  ),
  is_active BOOLEAN NOT NULL DEFAULT true,
  invited_by UUID NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (vendor_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_vendor_members_user_active ON public.vendor_members(user_id, is_active);
CREATE INDEX IF NOT EXISTS idx_vendor_members_vendor_active ON public.vendor_members(vendor_id, is_active);

ALTER TABLE public.vendor_members ENABLE ROW LEVEL SECURITY;

-- 4. Update check_is_admin() to support BOTH legacy patients.is_admin AND SUPER_ADMIN in user_roles
CREATE OR REPLACE FUNCTION public.check_is_admin()
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_is_admin BOOLEAN := false;
BEGIN
  IF auth.role() = 'service_role' THEN
    RETURN true;
  END IF;

  IF auth.uid() IS NULL THEN
    RETURN false;
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.patients
    WHERE user_id = auth.uid() AND is_admin = true
  ) OR EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = auth.uid() AND role_code = 'SUPER_ADMIN' AND is_active = true
  )
  INTO v_is_admin;

  RETURN COALESCE(v_is_admin, false);
END;
$$;

REVOKE ALL ON FUNCTION public.check_is_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.check_is_admin() TO authenticated, anon, service_role;

-- Update check_is_operations_staff() to also recognize OPS_DISPATCHER in user_roles
CREATE OR REPLACE FUNCTION public.check_is_operations_staff()
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_is_ops BOOLEAN := false;
BEGIN
  IF auth.role() = 'service_role' THEN
    RETURN true;
  END IF;

  IF auth.uid() IS NULL THEN
    RETURN false;
  END IF;

  IF public.check_is_admin() IS true THEN
    RETURN true;
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = auth.uid()
      AND role_code IN ('SUPER_ADMIN', 'OPS_DISPATCHER')
      AND is_active = true
  ) OR EXISTS (
    SELECT 1 FROM auth.users
    WHERE id = auth.uid()
      AND (
        coalesce(raw_app_meta_data->>'role', '') IN ('operations', 'dispatcher', 'ops_manager')
        OR coalesce(raw_app_meta_data->>'staff_role', '') IN ('OPERATIONS', 'DISPATCHER', 'OPS_MANAGER')
      )
  )
  INTO v_is_ops;

  RETURN COALESCE(v_is_ops, false);
END;
$$;

REVOKE ALL ON FUNCTION public.check_is_operations_staff() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.check_is_operations_staff() TO authenticated, service_role;

-- 5. Non-Recursive Safe Permission Helper
CREATE OR REPLACE FUNCTION public.has_permission(p_permission TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_allowed BOOLEAN := false;
BEGIN
  IF auth.role() = 'service_role' THEN
    RETURN true;
  END IF;

  IF auth.uid() IS NULL OR NULLIF(trim(coalesce(p_permission, '')), '') IS NULL THEN
    RETURN false;
  END IF;

  IF public.check_is_admin() IS true THEN
    RETURN true;
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles ur
    INNER JOIN public.role_permissions rp ON rp.role_code = ur.role_code
    WHERE ur.user_id = auth.uid()
      AND ur.is_active = true
      AND rp.permission_code = trim(p_permission)
  ) OR EXISTS (
    SELECT 1
    FROM public.vendor_members vm
    INNER JOIN public.role_permissions rp ON rp.role_code = vm.vendor_role
    WHERE vm.user_id = auth.uid()
      AND vm.is_active = true
      AND rp.permission_code = trim(p_permission)
  )
  INTO v_allowed;

  RETURN COALESCE(v_allowed, false);
END;
$$;

REVOKE ALL ON FUNCTION public.has_permission(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.has_permission(TEXT) TO authenticated, service_role;

-- 6. Non-Recursive RLS Policies on user_roles & vendor_members
-- IMPORTANT: Policies on user_roles only call auth.uid() and check_is_admin() (never has_permission) to avoid recursion.
DROP POLICY IF EXISTS "Users can view own roles" ON public.user_roles;
CREATE POLICY "Users can view own roles"
  ON public.user_roles
  FOR SELECT
  TO authenticated
  USING (user_id = auth.uid() OR public.check_is_admin() IS true);

DROP POLICY IF EXISTS "Super admin manages user roles" ON public.user_roles;
CREATE POLICY "Super admin manages user roles"
  ON public.user_roles
  FOR ALL
  TO authenticated
  USING (public.check_is_admin() IS true)
  WITH CHECK (public.check_is_admin() IS true);

DROP POLICY IF EXISTS "Users can view own vendor memberships" ON public.vendor_members;
CREATE POLICY "Users can view own vendor memberships"
  ON public.vendor_members
  FOR SELECT
  TO authenticated
  USING (user_id = auth.uid() OR public.check_is_admin() IS true);

DROP POLICY IF EXISTS "Admins and vendor owners manage vendor members" ON public.vendor_members;
CREATE POLICY "Admins and vendor owners manage vendor members"
  ON public.vendor_members
  FOR ALL
  TO authenticated
  USING (
    public.check_is_admin() IS true
    OR EXISTS (
      SELECT 1 FROM public.vendor_members owner_vm
      WHERE owner_vm.vendor_id = vendor_members.vendor_id
        AND owner_vm.user_id = auth.uid()
        AND owner_vm.vendor_role = 'VENDOR_OWNER'
        AND owner_vm.is_active = true
    )
  )
  WITH CHECK (
    public.check_is_admin() IS true
    OR EXISTS (
      SELECT 1 FROM public.vendor_members owner_vm
      WHERE owner_vm.vendor_id = vendor_members.vendor_id
        AND owner_vm.user_id = auth.uid()
        AND owner_vm.vendor_role = 'VENDOR_OWNER'
        AND owner_vm.is_active = true
    )
  );

-- 7. Unified Access Profile RPC for Frontend AuthContext
CREATE OR REPLACE FUNCTION public.get_my_access_profile()
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_is_admin BOOLEAN := false;
  v_is_ops BOOLEAN := false;
  v_phleb_id UUID := null;
  v_roles TEXT[] := '{}';
  v_permissions TEXT[] := '{}';
  v_vendors JSONB := '[]'::jsonb;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object(
      'authenticated', false,
      'is_admin', false,
      'is_operations_staff', false,
      'is_phlebotomist', false,
      'phlebotomist_id', null,
      'roles', '[]'::jsonb,
      'permissions', '[]'::jsonb,
      'vendor_memberships', '[]'::jsonb
    );
  END IF;

  v_is_admin := public.check_is_admin();
  v_is_ops := public.check_is_operations_staff();
  v_phleb_id := public.get_current_phlebotomist_id();

  SELECT COALESCE(array_agg(DISTINCT ur.role_code), '{}')
  INTO v_roles
  FROM public.user_roles ur
  WHERE ur.user_id = v_uid AND ur.is_active = true;

  IF v_is_admin AND NOT ('SUPER_ADMIN' = ANY(v_roles)) THEN
    v_roles := array_append(v_roles, 'SUPER_ADMIN');
  END IF;

  IF v_phleb_id IS NOT NULL AND NOT ('PHLEBOTOMIST' = ANY(v_roles)) THEN
    v_roles := array_append(v_roles, 'PHLEBOTOMIST');
  END IF;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'vendor_id', vm.vendor_id,
        'vendor_role', vm.vendor_role,
        'vendor_name', sp.name,
        'vendor_slug', sp.slug
      )
    ),
    '[]'::jsonb
  )
  INTO v_vendors
  FROM public.vendor_members vm
  INNER JOIN public.service_providers sp ON sp.id = vm.vendor_id
  WHERE vm.user_id = v_uid AND vm.is_active = true AND sp.active = true;

  SELECT COALESCE(array_agg(DISTINCT rp.permission_code), '{}')
  INTO v_permissions
  FROM public.role_permissions rp
  WHERE rp.role_code = ANY(v_roles)
     OR rp.role_code IN (
       SELECT vm.vendor_role FROM public.vendor_members vm
       WHERE vm.user_id = v_uid AND vm.is_active = true
     );

  RETURN jsonb_build_object(
    'authenticated', true,
    'user_id', v_uid,
    'is_admin', v_is_admin,
    'is_operations_staff', v_is_ops,
    'is_phlebotomist', (v_phleb_id IS NOT NULL),
    'phlebotomist_id', v_phleb_id,
    'roles', to_jsonb(v_roles),
    'permissions', to_jsonb(v_permissions),
    'vendor_memberships', v_vendors
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_my_access_profile() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_my_access_profile() TO authenticated, service_role;

-- 8. Admin RBAC Management RPCs
CREATE OR REPLACE FUNCTION public.admin_list_staff_roles()
RETURNS TABLE (
  id UUID,
  user_id UUID,
  email TEXT,
  full_name TEXT,
  role_code TEXT,
  is_active BOOLEAN,
  created_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF public.has_permission('rbac.manage') IS NOT true THEN
    RAISE EXCEPTION 'Unauthorized: rbac.manage permission required.';
  END IF;

  RETURN QUERY
  SELECT
    ur.id,
    ur.user_id,
    au.email::TEXT,
    COALESCE(p.full_name, au.raw_user_meta_data->>'full_name', au.email::TEXT)::TEXT AS full_name,
    ur.role_code,
    ur.is_active,
    ur.created_at,
    ur.updated_at
  FROM public.user_roles ur
  INNER JOIN auth.users au ON au.id = ur.user_id
  LEFT JOIN public.patients p ON p.user_id = ur.user_id
  WHERE ur.role_code IN ('SUPER_ADMIN', 'OPS_DISPATCHER', 'ONBOARDING_REVIEWER', 'FINANCE_MANAGER', 'SUPPORT_AGENT')
  ORDER BY ur.created_at DESC;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_list_staff_roles() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_list_staff_roles() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.admin_set_user_role(
  p_email TEXT,
  p_role_code TEXT,
  p_is_active BOOLEAN DEFAULT true
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_target_user_id UUID;
  v_clean_email TEXT := lower(trim(coalesce(p_email, '')));
  v_clean_role TEXT := upper(trim(coalesce(p_role_code, '')));
BEGIN
  IF public.has_permission('rbac.manage') IS NOT true THEN
    RAISE EXCEPTION 'Unauthorized: rbac.manage permission required.';
  END IF;

  IF v_clean_email = '' THEN
    RAISE EXCEPTION 'User email is required.';
  END IF;

  IF v_clean_role NOT IN ('SUPER_ADMIN', 'OPS_DISPATCHER', 'ONBOARDING_REVIEWER', 'FINANCE_MANAGER', 'SUPPORT_AGENT') THEN
    RAISE EXCEPTION 'Invalid internal staff role: %', v_clean_role;
  END IF;

  SELECT id INTO v_target_user_id
  FROM auth.users
  WHERE lower(email) = v_clean_email
  LIMIT 1;

  IF v_target_user_id IS NULL THEN
    RAISE EXCEPTION 'No registered auth user found with email: %', v_clean_email;
  END IF;

  INSERT INTO public.user_roles (user_id, role_code, is_active, granted_by)
  VALUES (v_target_user_id, v_clean_role, COALESCE(p_is_active, true), auth.uid())
  ON CONFLICT (user_id, role_code) DO UPDATE SET
    is_active = COALESCE(p_is_active, true),
    granted_by = auth.uid(),
    updated_at = now();

  RETURN jsonb_build_object(
    'success', true,
    'user_id', v_target_user_id,
    'email', v_clean_email,
    'role_code', v_clean_role,
    'is_active', COALESCE(p_is_active, true)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_set_user_role(TEXT, TEXT, BOOLEAN) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_set_user_role(TEXT, TEXT, BOOLEAN) TO authenticated, service_role;

-- 9. Idempotent Backfill of Existing Admins & Phlebotomists
INSERT INTO public.user_roles (user_id, role_code, is_active)
SELECT DISTINCT p.user_id, 'SUPER_ADMIN', true
FROM public.patients p
WHERE p.user_id IS NOT NULL AND p.is_admin = true
ON CONFLICT (user_id, role_code) DO NOTHING;

INSERT INTO public.user_roles (user_id, role_code, is_active)
SELECT DISTINCT ph.user_id, 'PHLEBOTOMIST', ph.is_active
FROM public.phlebotomists ph
WHERE ph.user_id IS NOT NULL
ON CONFLICT (user_id, role_code) DO NOTHING;

COMMIT;

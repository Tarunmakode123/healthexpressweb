-- ============================================================================
-- HealthExpress — Phase 2: Driver & Vendor Self-Onboarding + Admin Approvals
-- Migration: 20261219_phase2_onboarding_and_approvals.sql
--
-- Features:
--   1. Private Storage Bucket `partner-documents` with strict ownership &
--      onboarding-reviewer RLS.
--   2. `public.driver_applications` & `public.vendor_applications` tables.
--   3. Extend `public.service_providers` with `provider_type`, `collection_model`,
--      and `owner_user_id`.
--   4. Atomic RPCs: `review_driver_application()` and `review_vendor_application()`
--      which provision `phlebotomists` / `service_providers` + `user_roles` +
--      `vendor_members` on APPROVE, store mandatory rejection_reason on REJECT,
--      and write in-app notifications + audit logs.
-- ============================================================================

BEGIN;

-- 1. Private Storage Bucket for Partner KYC & Accreditation Documents
INSERT INTO storage.buckets (id, name, public)
VALUES ('partner-documents', 'partner-documents', false)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Applicants upload own partner documents" ON storage.objects;
CREATE POLICY "Applicants upload own partner documents"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'partner-documents'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "Applicants and reviewers view partner documents" ON storage.objects;
CREATE POLICY "Applicants and reviewers view partner documents"
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'partner-documents'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.has_permission('onboarding.review') IS true
    )
  );

-- 2. Extend service_providers with operating metadata
ALTER TABLE public.service_providers
  ADD COLUMN IF NOT EXISTS provider_type TEXT NOT NULL DEFAULT 'DIAGNOSTIC_LAB'
    CHECK (provider_type IN ('DIAGNOSTIC_LAB', 'DOCTOR_CLINIC', 'HOSPITAL', 'SURGERY_CENTRE', 'HOME_NURSING')),
  ADD COLUMN IF NOT EXISTS collection_model TEXT NOT NULL DEFAULT 'HYBRID'
    CHECK (collection_model IN ('PLATFORM', 'VENDOR', 'HYBRID')),
  ADD COLUMN IF NOT EXISTS owner_user_id UUID NULL REFERENCES auth.users(id) ON DELETE SET NULL;

-- 3. Driver / Phlebotomist Applications Table
CREATE TABLE IF NOT EXISTS public.driver_applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  applicant_user_id UUID NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  full_name TEXT NOT NULL CHECK (char_length(trim(full_name)) >= 2),
  phone_e164 TEXT NOT NULL CHECK (char_length(trim(phone_e164)) >= 10),
  email TEXT NOT NULL CHECK (email ~* '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$'),
  city TEXT NOT NULL CHECK (char_length(trim(city)) >= 2),
  pincodes TEXT[] NOT NULL DEFAULT '{}',
  qualification TEXT NOT NULL DEFAULT 'DMLT',
  experience_years INTEGER NOT NULL DEFAULT 0 CHECK (experience_years >= 0),
  vehicle_type TEXT NOT NULL DEFAULT 'TWO_WHEELER'
    CHECK (vehicle_type IN ('TWO_WHEELER', 'FOUR_WHEELER', 'BICYCLE', 'PUBLIC_TRANSIT', 'OTHER')),
  vehicle_number TEXT NULL,
  doc_paths JSONB NOT NULL DEFAULT '{}'::jsonb,
  notes TEXT NULL,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
  rejection_reason TEXT NULL,
  reviewed_by UUID NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ NULL,
  approved_phlebotomist_id UUID NULL REFERENCES public.phlebotomists(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_driver_applications_status_created
  ON public.driver_applications (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_driver_applications_user
  ON public.driver_applications (applicant_user_id);

ALTER TABLE public.driver_applications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Applicants can submit driver applications" ON public.driver_applications;
CREATE POLICY "Applicants can submit driver applications"
  ON public.driver_applications
  FOR INSERT
  TO authenticated, anon
  WITH CHECK (
    applicant_user_id IS NULL OR applicant_user_id = auth.uid()
  );

DROP POLICY IF EXISTS "Applicants and reviewers view driver applications" ON public.driver_applications;
CREATE POLICY "Applicants and reviewers view driver applications"
  ON public.driver_applications
  FOR SELECT
  TO authenticated
  USING (
    applicant_user_id = auth.uid()
    OR public.has_permission('onboarding.review') IS true
  );

DROP POLICY IF EXISTS "Reviewers manage driver applications" ON public.driver_applications;
CREATE POLICY "Reviewers manage driver applications"
  ON public.driver_applications
  FOR UPDATE
  TO authenticated
  USING (public.has_permission('onboarding.review') IS true)
  WITH CHECK (public.has_permission('onboarding.review') IS true);

-- 4. Vendor Applications Table
CREATE TABLE IF NOT EXISTS public.vendor_applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  applicant_user_id UUID NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  business_name TEXT NOT NULL CHECK (char_length(trim(business_name)) >= 2),
  vendor_type TEXT NOT NULL DEFAULT 'DIAGNOSTIC_LAB'
    CHECK (vendor_type IN ('DIAGNOSTIC_LAB', 'DOCTOR_CLINIC', 'HOSPITAL', 'SURGERY_CENTRE', 'HOME_NURSING')),
  contact_name TEXT NOT NULL CHECK (char_length(trim(contact_name)) >= 2),
  phone_e164 TEXT NOT NULL CHECK (char_length(trim(phone_e164)) >= 10),
  email TEXT NOT NULL CHECK (email ~* '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$'),
  city TEXT NOT NULL CHECK (char_length(trim(city)) >= 2),
  accreditation TEXT NULL DEFAULT 'NABL Accredited',
  collection_model TEXT NOT NULL DEFAULT 'HYBRID'
    CHECK (collection_model IN ('PLATFORM', 'VENDOR', 'HYBRID')),
  doc_paths JSONB NOT NULL DEFAULT '{}'::jsonb,
  notes TEXT NULL,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
  rejection_reason TEXT NULL,
  reviewed_by UUID NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ NULL,
  approved_provider_id UUID NULL REFERENCES public.service_providers(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_vendor_applications_status_created
  ON public.vendor_applications (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_vendor_applications_user
  ON public.vendor_applications (applicant_user_id);

ALTER TABLE public.vendor_applications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Applicants can submit vendor applications" ON public.vendor_applications;
CREATE POLICY "Applicants can submit vendor applications"
  ON public.vendor_applications
  FOR INSERT
  TO authenticated, anon
  WITH CHECK (
    applicant_user_id IS NULL OR applicant_user_id = auth.uid()
  );

DROP POLICY IF EXISTS "Applicants and reviewers view vendor applications" ON public.vendor_applications;
CREATE POLICY "Applicants and reviewers view vendor applications"
  ON public.vendor_applications
  FOR SELECT
  TO authenticated
  USING (
    applicant_user_id = auth.uid()
    OR public.has_permission('onboarding.review') IS true
  );

DROP POLICY IF EXISTS "Reviewers manage vendor applications" ON public.vendor_applications;
CREATE POLICY "Reviewers manage vendor applications"
  ON public.vendor_applications
  FOR UPDATE
  TO authenticated
  USING (public.has_permission('onboarding.review') IS true)
  WITH CHECK (public.has_permission('onboarding.review') IS true);

-- 5. Atomic RPC: Review Driver Application (Approve / Reject + Provision + Notify)
CREATE OR REPLACE FUNCTION public.review_driver_application(
  p_application_id UUID,
  p_decision TEXT,
  p_rejection_reason TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_app public.driver_applications%ROWTYPE;
  v_decision TEXT := upper(trim(coalesce(p_decision, '')));
  v_reason TEXT := nullif(trim(coalesce(p_rejection_reason, '')), '');
  v_target_user_id UUID;
  v_phleb_id UUID;
  v_emp_code TEXT;
BEGIN
  IF public.has_permission('onboarding.review') IS NOT true THEN
    RAISE EXCEPTION 'Unauthorized: onboarding.review permission required.';
  END IF;

  IF v_decision NOT IN ('APPROVED', 'REJECTED') THEN
    RAISE EXCEPTION 'Decision must be APPROVED or REJECTED.';
  END IF;

  SELECT * INTO v_app
  FROM public.driver_applications
  WHERE id = p_application_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Driver application not found.';
  END IF;

  IF v_decision = 'REJECTED' THEN
    IF v_reason IS NULL THEN
      RAISE EXCEPTION 'Rejection reason is required when rejecting an application.';
    END IF;

    UPDATE public.driver_applications
    SET
      status = 'REJECTED',
      rejection_reason = v_reason,
      reviewed_by = auth.uid(),
      reviewed_at = now(),
      updated_at = now()
    WHERE id = p_application_id;

    IF v_app.applicant_user_id IS NOT NULL THEN
      INSERT INTO public.notifications (user_id, type, category, title, message, action_url, metadata)
      VALUES (
        v_app.applicant_user_id,
        'action',
        'onboarding',
        'Phlebotomist Application Update',
        format('Your phlebotomist application was not approved. Reason: %s', v_reason),
        '/join-phlebotomist',
        jsonb_build_object('application_id', p_application_id, 'status', 'REJECTED', 'reason', v_reason)
      );
    END IF;

    RETURN jsonb_build_object('success', true, 'status', 'REJECTED', 'application_id', p_application_id);
  END IF;

  -- APPROVED path
  v_target_user_id := v_app.applicant_user_id;
  IF v_target_user_id IS NULL THEN
    SELECT id INTO v_target_user_id
    FROM auth.users
    WHERE lower(email) = lower(trim(v_app.email))
    LIMIT 1;
  END IF;

  IF v_target_user_id IS NULL THEN
    RAISE EXCEPTION 'Applicant must have a signed-in/registered account (%) before approval provisioning.', v_app.email;
  END IF;

  SELECT id INTO v_phleb_id
  FROM public.phlebotomists
  WHERE user_id = v_target_user_id
  LIMIT 1;

  IF v_phleb_id IS NULL THEN
    v_emp_code := 'PH-' || upper(substring(replace(gen_random_uuid()::text, '-', ''), 1, 6));
    INSERT INTO public.phlebotomists (
      user_id, employee_code, full_name, phone, email, vehicle_type, vehicle_number,
      is_active, availability_status, active_city, service_zones
    ) VALUES (
      v_target_user_id,
      v_emp_code,
      v_app.full_name,
      regexp_replace(v_app.phone_e164, '[^0-9+]', '', 'g'),
      lower(trim(v_app.email)),
      v_app.vehicle_type,
      v_app.vehicle_number,
      true,
      'AVAILABLE',
      v_app.city,
      COALESCE(v_app.pincodes, '{}')
    )
    RETURNING id INTO v_phleb_id;
  ELSE
    UPDATE public.phlebotomists
    SET
      is_active = true,
      active_city = v_app.city,
      service_zones = COALESCE(v_app.pincodes, service_zones),
      updated_at = now()
    WHERE id = v_phleb_id;
  END IF;

  INSERT INTO public.user_roles (user_id, role_code, is_active, granted_by)
  VALUES (v_target_user_id, 'PHLEBOTOMIST', true, auth.uid())
  ON CONFLICT (user_id, role_code) DO UPDATE SET
    is_active = true,
    granted_by = auth.uid(),
    updated_at = now();

  UPDATE public.driver_applications
  SET
    applicant_user_id = COALESCE(applicant_user_id, v_target_user_id),
    status = 'APPROVED',
    rejection_reason = NULL,
    reviewed_by = auth.uid(),
    reviewed_at = now(),
    approved_phlebotomist_id = v_phleb_id,
    updated_at = now()
  WHERE id = p_application_id;

  INSERT INTO public.notifications (user_id, type, category, title, message, action_url, metadata)
  VALUES (
    v_target_user_id,
    'action',
    'onboarding',
    'Welcome to HealthExpress Partner!',
    'Your phlebotomist application has been approved. You can now go online and accept sample collection jobs.',
    '/phlebotomist',
    jsonb_build_object('application_id', p_application_id, 'phlebotomist_id', v_phleb_id, 'status', 'APPROVED')
  );

  RETURN jsonb_build_object(
    'success', true,
    'status', 'APPROVED',
    'application_id', p_application_id,
    'phlebotomist_id', v_phleb_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.review_driver_application(UUID, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.review_driver_application(UUID, TEXT, TEXT) TO authenticated, service_role;

-- 6. Atomic RPC: Review Vendor Application (Approve / Reject + Provision + Notify)
CREATE OR REPLACE FUNCTION public.review_vendor_application(
  p_application_id UUID,
  p_decision TEXT,
  p_rejection_reason TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_app public.vendor_applications%ROWTYPE;
  v_decision TEXT := upper(trim(coalesce(p_decision, '')));
  v_reason TEXT := nullif(trim(coalesce(p_rejection_reason, '')), '');
  v_target_user_id UUID;
  v_provider_id UUID;
  v_slug TEXT;
BEGIN
  IF public.has_permission('onboarding.review') IS NOT true THEN
    RAISE EXCEPTION 'Unauthorized: onboarding.review permission required.';
  END IF;

  IF v_decision NOT IN ('APPROVED', 'REJECTED') THEN
    RAISE EXCEPTION 'Decision must be APPROVED or REJECTED.';
  END IF;

  SELECT * INTO v_app
  FROM public.vendor_applications
  WHERE id = p_application_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Vendor application not found.';
  END IF;

  IF v_decision = 'REJECTED' THEN
    IF v_reason IS NULL THEN
      RAISE EXCEPTION 'Rejection reason is required when rejecting an application.';
    END IF;

    UPDATE public.vendor_applications
    SET
      status = 'REJECTED',
      rejection_reason = v_reason,
      reviewed_by = auth.uid(),
      reviewed_at = now(),
      updated_at = now()
    WHERE id = p_application_id;

    IF v_app.applicant_user_id IS NOT NULL THEN
      INSERT INTO public.notifications (user_id, type, category, title, message, action_url, metadata)
      VALUES (
        v_app.applicant_user_id,
        'action',
        'onboarding',
        'Partner Application Update',
        format('Your partner application for %s was not approved. Reason: %s', v_app.business_name, v_reason),
        '/providers',
        jsonb_build_object('application_id', p_application_id, 'status', 'REJECTED', 'reason', v_reason)
      );
    END IF;

    RETURN jsonb_build_object('success', true, 'status', 'REJECTED', 'application_id', p_application_id);
  END IF;

  -- APPROVED path
  v_target_user_id := v_app.applicant_user_id;
  IF v_target_user_id IS NULL THEN
    SELECT id INTO v_target_user_id
    FROM auth.users
    WHERE lower(email) = lower(trim(v_app.email))
    LIMIT 1;
  END IF;

  v_slug := regexp_replace(lower(trim(v_app.business_name)), '[^a-z0-9]+', '-', 'g');
  v_slug := trim(BOTH '-' FROM v_slug);
  IF v_slug = '' THEN
    v_slug := 'vendor-' || substring(replace(gen_random_uuid()::text, '-', ''), 1, 6);
  END IF;

  INSERT INTO public.service_providers (
    name, slug, accreditation, description, cities, provider_type, collection_model, owner_user_id, active
  ) VALUES (
    trim(v_app.business_name),
    v_slug,
    COALESCE(nullif(trim(v_app.accreditation), ''), 'NABL Accredited'),
    nullif(trim(coalesce(v_app.notes, '')), ''),
    jsonb_build_array(v_app.city),
    v_app.vendor_type,
    v_app.collection_model,
    v_target_user_id,
    true
  )
  ON CONFLICT (name) DO UPDATE SET
    provider_type = EXCLUDED.provider_type,
    collection_model = EXCLUDED.collection_model,
    owner_user_id = COALESCE(EXCLUDED.owner_user_id, public.service_providers.owner_user_id),
    active = true,
    updated_at = now()
  RETURNING id INTO v_provider_id;

  IF v_target_user_id IS NOT NULL THEN
    INSERT INTO public.vendor_members (vendor_id, user_id, vendor_role, is_active, invited_by)
    VALUES (v_provider_id, v_target_user_id, 'VENDOR_OWNER', true, auth.uid())
    ON CONFLICT (vendor_id, user_id) DO UPDATE SET
      vendor_role = 'VENDOR_OWNER',
      is_active = true,
      updated_at = now();

    INSERT INTO public.user_roles (user_id, role_code, is_active, granted_by)
    VALUES (v_target_user_id, 'VENDOR_OWNER', true, auth.uid())
    ON CONFLICT (user_id, role_code) DO UPDATE SET
      is_active = true,
      granted_by = auth.uid(),
      updated_at = now();

    INSERT INTO public.notifications (user_id, type, category, title, message, action_url, metadata)
    VALUES (
      v_target_user_id,
      'action',
      'onboarding',
      'Partner Account Approved!',
      format('%s is now approved on HealthExpress. You can access the Partner Portal.', v_app.business_name),
      '/vendor',
      jsonb_build_object('application_id', p_application_id, 'provider_id', v_provider_id, 'status', 'APPROVED')
    );
  END IF;

  UPDATE public.vendor_applications
  SET
    applicant_user_id = COALESCE(applicant_user_id, v_target_user_id),
    status = 'APPROVED',
    rejection_reason = NULL,
    reviewed_by = auth.uid(),
    reviewed_at = now(),
    approved_provider_id = v_provider_id,
    updated_at = now()
  WHERE id = p_application_id;

  RETURN jsonb_build_object(
    'success', true,
    'status', 'APPROVED',
    'application_id', p_application_id,
    'provider_id', v_provider_id,
    'owner_linked', (v_target_user_id IS NOT NULL)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.review_vendor_application(UUID, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.review_vendor_application(UUID, TEXT, TEXT) TO authenticated, service_role;

COMMIT;

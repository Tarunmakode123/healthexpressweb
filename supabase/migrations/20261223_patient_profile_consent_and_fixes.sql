-- ============================================================================
-- HealthExpress: Patient Profile, Family Access Separation, Medical Records,
-- Consent, Notifications & Cancellation Fixes (2026-12-23)
-- Idempotent migration (safe to run multiple times)
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. FIX #6: Prevent NULL coins_to_restore in refund_requests & cancellation RPC
-- ----------------------------------------------------------------------------
ALTER TABLE IF EXISTS public.refund_requests
  ALTER COLUMN coins_to_restore SET DEFAULT 0;

UPDATE public.refund_requests
SET coins_to_restore = 0
WHERE coins_to_restore IS NULL;

CREATE OR REPLACE FUNCTION public.request_order_cancellation_or_refund(
  p_order_id uuid,
  p_reason text,
  p_customer_notes text DEFAULT null,
  p_refund_preference text DEFAULT 'ORIGINAL_SOURCE',
  p_payout_upi_id text DEFAULT null,
  p_payout_account_name text DEFAULT null
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_is_admin boolean := coalesce(public.check_is_admin(), false);
  v_order public.orders%rowtype;
  v_payment public.payments%rowtype;
  v_job_status text;
  v_payment_mode text;
  v_refund_type text;
  v_initial_status text;
  v_requested_amount numeric(10,2) := 0;
  v_coins_redeemed integer := 0;
  v_coins_restored boolean := false;
  v_restore_res jsonb;
  v_requires_admin_dispatch_review boolean := false;
  v_req_id uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  IF coalesce(trim(p_reason), '') = '' THEN
    RAISE EXCEPTION 'Please select a reason for cancellation or refund.';
  END IF;

  SELECT * INTO v_order
  FROM public.orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found.';
  END IF;

  IF NOT v_is_admin AND v_order.user_id IS DISTINCT FROM v_uid THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.patients p
      WHERE p.id = v_order.patient_id AND p.user_id = v_uid
    ) THEN
      RAISE EXCEPTION 'You are not authorized to cancel this order.';
    END IF;
  END IF;

  IF v_order.order_status IN ('CANCELLED', 'REFUNDED', 'COMPLETED') THEN
    RAISE EXCEPTION 'Order is already % and cannot be cancelled.', v_order.order_status;
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.refund_requests
    WHERE order_id = p_order_id
      AND status NOT IN ('REJECTED', 'FAILED')
  ) THEN
    RAISE EXCEPTION 'A cancellation or refund request already exists for this order.';
  END IF;

  SELECT status INTO v_job_status
  FROM public.collection_jobs
  WHERE order_id = p_order_id
  ORDER BY created_at DESC
  LIMIT 1;

  IF v_job_status IN ('IN_PROGRESS', 'SAMPLE_COLLECTED', 'HANDED_OVER_TO_LAB', 'LAB_RECEIVED', 'COMPLETED') THEN
    RAISE EXCEPTION 'Sample collection has already started or completed (%). Please contact support.', v_job_status;
  END IF;

  IF v_job_status IN ('EN_ROUTE', 'ARRIVED') AND NOT v_is_admin THEN
    v_requires_admin_dispatch_review := true;
  END IF;

  SELECT * INTO v_payment
  FROM public.payments
  WHERE order_id = p_order_id
  ORDER BY created_at DESC
  LIMIT 1;

  v_payment_mode := coalesce(v_payment.payment_mode, 'COD');

  -- Safely default to 0 when no wallet_transactions row exists
  SELECT coalesce(abs(coins), 0) INTO v_coins_redeemed
  FROM public.wallet_transactions
  WHERE reference_id = p_order_id::text AND transaction_type = 'redeemed'
  LIMIT 1;
  v_coins_redeemed := coalesce(v_coins_redeemed, 0);

  IF v_order.payment_status <> 'PAID' THEN
    v_refund_type := 'CANCELLATION_NO_PAYMENT';
    v_requested_amount := 0;
    v_initial_status := CASE WHEN v_requires_admin_dispatch_review THEN 'REQUESTED' ELSE 'CANCELLED_ONLY' END;
  ELSIF v_payment_mode = 'COD' THEN
    IF p_refund_preference = 'WALLET_COINS' THEN
      v_refund_type := 'WALLET_COINS';
    ELSE
      IF coalesce(trim(p_payout_upi_id), '') = '' THEN
        RAISE EXCEPTION 'Please enter a valid UPI ID for your COD refund payout.';
      END IF;
      v_refund_type := 'COD_UPI_PAYOUT';
    END IF;
    v_requested_amount := coalesce(v_order.total_amount, 0);
    v_initial_status := 'REQUESTED';
  ELSE
    IF p_refund_preference = 'WALLET_COINS' THEN
      v_refund_type := 'WALLET_COINS';
    ELSE
      v_refund_type := 'RAZORPAY_ONLINE';
    END IF;
    v_requested_amount := coalesce(v_order.total_amount, 0);
    v_initial_status := 'REQUESTED';
  END IF;

  IF NOT v_requires_admin_dispatch_review THEN
    UPDATE public.orders
    SET order_status = 'CANCELLED', updated_at = now()
    WHERE id = p_order_id;

    PERFORM public.cancel_order_collection_jobs_internal(p_order_id, v_uid, trim(p_reason));

    IF v_coins_redeemed > 0 THEN
      v_restore_res := public.restore_wallet_coins_atomic(
        v_order.patient_id,
        p_order_id,
        'Restored Health Coins from cancelled order ' || v_order.order_code
      );
      v_coins_restored := coalesce((v_restore_res->>'success')::boolean, false);
    END IF;
  END IF;

  INSERT INTO public.refund_requests (
    order_id, order_code, patient_id, user_id, payment_mode,
    payment_status_at_request, refund_type, requested_amount,
    coins_to_restore, coins_restored, reason, customer_notes,
    payout_upi_id, payout_account_name, razorpay_payment_id, status
  ) VALUES (
    v_order.id, v_order.order_code, v_order.patient_id,
    coalesce(v_order.user_id, v_uid), v_payment_mode, v_order.payment_status,
    v_refund_type, v_requested_amount, coalesce(v_coins_redeemed, 0),
    v_coins_restored, trim(p_reason),
    nullif(trim(coalesce(p_customer_notes, '')), ''),
    nullif(trim(coalesce(p_payout_upi_id, '')), ''),
    nullif(trim(coalesce(p_payout_account_name, '')), ''),
    v_payment.razorpay_payment_id, v_initial_status
  )
  RETURNING id INTO v_req_id;

  RETURN jsonb_build_object(
    'success', true,
    'request_id', v_req_id,
    'status', v_initial_status,
    'refund_type', v_refund_type,
    'requested_amount', v_requested_amount,
    'coins_restored', v_coins_restored,
    'requires_admin_review', v_requires_admin_dispatch_review
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 2. FIX #7: Notifications (Continue Booking for Pending, Reschedule,
--    only 2 Provider Status alerts, and deep-link to My Orders)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.notify_on_order_event()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order_label text;
  v_status text;
  v_pay_status text;
  v_order_url text;
BEGIN
  IF NEW.user_id IS NULL THEN
    RETURN NEW;
  END IF;

  v_order_label := COALESCE(NULLIF(NEW.order_code, ''), LEFT(NEW.id::text, 8));
  v_order_url := '/dashboard?tab=orders&order=' || v_order_label;
  v_status := LOWER(COALESCE(NEW.order_status, 'pending'));
  v_pay_status := LOWER(COALESCE(NEW.payment_status, 'pending'));

  IF TG_OP = 'INSERT' THEN
    IF v_status = 'pending' AND v_pay_status <> 'paid' THEN
      INSERT INTO public.notifications (user_id, patient_id, type, category, title, message, action_url, metadata)
      VALUES (
        NEW.user_id, NEW.patient_id, 'order', 'orders_actions',
        'Continue Booking: ' || v_order_label,
        'Your booking ' || v_order_label || ' is pending. Tap to continue and confirm your booking.',
        v_order_url,
        jsonb_build_object('order_id', NEW.id, 'order_code', NEW.order_code, 'event', 'order_pending')
      );
    ELSE
      INSERT INTO public.notifications (user_id, patient_id, type, category, title, message, action_url, metadata)
      VALUES (
        NEW.user_id, NEW.patient_id, 'order', 'orders_actions',
        'Booking Confirmed: ' || v_order_label,
        'Your booking ' || v_order_label || ' is confirmed.',
        v_order_url,
        jsonb_build_object('order_id', NEW.id, 'order_code', NEW.order_code, 'event', 'order_confirmed')
      );
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF NEW.order_status IS DISTINCT FROM OLD.order_status THEN
      IF v_status IN ('cancelled', 'canceled') THEN
        INSERT INTO public.notifications (user_id, patient_id, type, category, title, message, action_url, metadata)
        VALUES (
          NEW.user_id, NEW.patient_id, 'cancellation', 'orders_actions',
          'Booking Cancelled: ' || v_order_label,
          'Your booking ' || v_order_label || ' has been cancelled.',
          v_order_url,
          jsonb_build_object('order_id', NEW.id, 'order_code', NEW.order_code, 'event', 'order_cancelled')
        );
      ELSIF v_status = 'refunded' THEN
        INSERT INTO public.notifications (user_id, patient_id, type, category, title, message, action_url, metadata)
        VALUES (
          NEW.user_id, NEW.patient_id, 'refund', 'orders_actions',
          'Refund Processed: ' || v_order_label,
          'Your refund for booking ' || v_order_label || ' has been initiated.',
          v_order_url,
          jsonb_build_object('order_id', NEW.id, 'order_code', NEW.order_code, 'event', 'order_refunded')
        );
      ELSIF v_status = 'confirmed' THEN
        INSERT INTO public.notifications (user_id, patient_id, type, category, title, message, action_url, metadata)
        VALUES (
          NEW.user_id, NEW.patient_id, 'order', 'orders_actions',
          'Booking Confirmed: ' || v_order_label,
          'Your booking ' || v_order_label || ' is confirmed.',
          v_order_url,
          jsonb_build_object('order_id', NEW.id, 'order_code', NEW.order_code, 'event', 'order_confirmed')
        );
      END IF;
    END IF;

    IF (NEW.scheduled_date IS DISTINCT FROM OLD.scheduled_date)
       OR (NEW.scheduled_slot IS DISTINCT FROM OLD.scheduled_slot) THEN
      INSERT INTO public.notifications (user_id, patient_id, type, category, title, message, action_url, metadata)
      VALUES (
        NEW.user_id, NEW.patient_id, 'reschedule', 'orders_actions',
        'Booking Rescheduled: ' || v_order_label,
        'Your booking ' || v_order_label || ' has been rescheduled to ' ||
          COALESCE(NEW.scheduled_date::text, 'new date') || ' (' || COALESCE(NEW.scheduled_slot, 'selected slot') || ').',
        v_order_url,
        jsonb_build_object('order_id', NEW.id, 'order_code', NEW.order_code, 'event', 'order_rescheduled')
      );
    END IF;

    IF NEW.payment_status IS DISTINCT FROM OLD.payment_status THEN
      IF v_pay_status IN ('paid', 'captured') THEN
        INSERT INTO public.notifications (user_id, patient_id, type, category, title, message, action_url, metadata)
        VALUES (
          NEW.user_id, NEW.patient_id, 'payment', 'orders_actions',
          'Payment Confirmed: ' || v_order_label,
          'Payment for booking ' || v_order_label || ' was successfully confirmed.',
          v_order_url,
          jsonb_build_object('order_id', NEW.id, 'order_code', NEW.order_code, 'event', 'payment_confirmed')
        );
      ELSIF v_pay_status = 'refunded' AND v_status <> 'refunded' THEN
        INSERT INTO public.notifications (user_id, patient_id, type, category, title, message, action_url, metadata)
        VALUES (
          NEW.user_id, NEW.patient_id, 'refund', 'orders_actions',
          'Refund Processed: ' || v_order_label,
          'Your payment for booking ' || v_order_label || ' has been refunded.',
          v_order_url,
          jsonb_build_object('order_id', NEW.id, 'order_code', NEW.order_code, 'event', 'payment_refunded')
        );
      END IF;
    END IF;

    IF NEW.report_url IS DISTINCT FROM OLD.report_url AND NULLIF(trim(COALESCE(NEW.report_url, '')), '') IS NOT NULL THEN
      INSERT INTO public.notifications (user_id, patient_id, type, category, title, message, action_url, metadata)
      VALUES (
        NEW.user_id, NEW.patient_id, 'report', 'orders_actions',
        'Diagnostic Report Uploaded: ' || v_order_label,
        'Your diagnostic report for ' || v_order_label || ' has been uploaded. View or download it now.',
        v_order_url,
        jsonb_build_object('order_id', NEW.id, 'order_code', NEW.order_code, 'event', 'report_ready')
      );
    END IF;
  END IF;

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.notify_on_collection_job_event()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid;
  v_order_code text;
  v_status text;
  v_title text;
  v_msg text;
  v_order_url text;
BEGIN
  IF NEW.status IS NOT DISTINCT FROM OLD.status OR NEW.order_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT o.user_id, o.order_code
  INTO v_user_id, v_order_code
  FROM public.orders o
  WHERE o.id = NEW.order_id;

  IF v_user_id IS NULL THEN
    RETURN NEW;
  END IF;

  v_status := LOWER(COALESCE(NEW.status, ''));
  v_order_code := COALESCE(NULLIF(v_order_code, ''), LEFT(NEW.order_id::text, 8));
  v_order_url := '/dashboard?tab=orders&order=' || v_order_code;

  -- Strictly only 2 Healthcare Provider status notifications:
  -- 1. Driver arriving
  -- 2. Sample processing at lab
  IF v_status = 'en_route' THEN
    v_title := 'Phlebotomist Arriving Soon: ' || v_order_code;
    v_msg := 'Your phlebotomist is on the way and arriving shortly for booking ' || v_order_code || '.';
  ELSIF v_status IN ('handed_over', 'handed_over_to_lab', 'lab_received') THEN
    v_title := 'Sample Processing at Lab: ' || v_order_code;
    v_msg := 'Your sample for booking ' || v_order_code || ' is now processing at the laboratory.';
  ELSE
    RETURN NEW;
  END IF;

  INSERT INTO public.notifications (user_id, patient_id, type, category, title, message, action_url, metadata)
  VALUES (
    v_user_id, NEW.patient_id, 'collection', 'orders_actions',
    v_title, v_msg, v_order_url,
    jsonb_build_object('order_id', NEW.order_id, 'order_code', v_order_code, 'job_id', NEW.id, 'status', NEW.status)
  );

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RETURN NEW;
END;
$$;

-- ----------------------------------------------------------------------------
-- 3. PROFILE, FAMILY ACCESS SEPARATION, HEALTH PROFILE, ADDRESSES, CONSENT
-- ----------------------------------------------------------------------------
ALTER TABLE IF EXISTS public.patients
  ADD COLUMN IF NOT EXISTS date_of_birth date,
  ADD COLUMN IF NOT EXISTS gender text,
  ADD COLUMN IF NOT EXISTS gender_identity text,
  ADD COLUMN IF NOT EXISTS preferred_language text DEFAULT 'English',
  ADD COLUMN IF NOT EXISTS blood_group text,
  ADD COLUMN IF NOT EXISTS abha_id text,
  ADD COLUMN IF NOT EXISTS emergency_contact text,
  ADD COLUMN IF NOT EXISTS avatar_url text,
  ADD COLUMN IF NOT EXISTS email_verified boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS health_profile jsonb DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS preferences jsonb DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS referral_code text;

ALTER TABLE IF EXISTS public.family_members
  ADD COLUMN IF NOT EXISTS date_of_birth date,
  ADD COLUMN IF NOT EXISTS gender_identity text,
  ADD COLUMN IF NOT EXISTS blood_group text,
  ADD COLUMN IF NOT EXISTS abha_id text,
  ADD COLUMN IF NOT EXISTS emergency_contact text,
  ADD COLUMN IF NOT EXISTS avatar_url text,
  ADD COLUMN IF NOT EXISTS address_id uuid,
  ADD COLUMN IF NOT EXISTS health_profile jsonb DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS can_book boolean DEFAULT true,
  ADD COLUMN IF NOT EXISTS can_view_reports boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS can_manage_records boolean DEFAULT false;

ALTER TABLE IF EXISTS public.patient_addresses
  ADD COLUMN IF NOT EXISTS state text DEFAULT 'Karnataka',
  ADD COLUMN IF NOT EXISTS contact_person text,
  ADD COLUMN IF NOT EXISTS phone_number text;

CREATE TABLE IF NOT EXISTS public.medical_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  patient_id uuid,
  family_member_id uuid,
  booking_id uuid,
  title text NOT NULL,
  folder_label text NOT NULL DEFAULT 'Reports',
  document_category text NOT NULL DEFAULT 'Reports',
  uploaded_by_role text NOT NULL DEFAULT 'PATIENT',
  test_date date,
  provider_name text,
  file_url text,
  file_name text,
  file_type text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE IF EXISTS public.medical_records
  ADD COLUMN IF NOT EXISTS family_member_id uuid,
  ADD COLUMN IF NOT EXISTS booking_id uuid,
  ADD COLUMN IF NOT EXISTS folder_label text DEFAULT 'Reports',
  ADD COLUMN IF NOT EXISTS document_category text DEFAULT 'Reports',
  ADD COLUMN IF NOT EXISTS uploaded_by_role text DEFAULT 'PATIENT',
  ADD COLUMN IF NOT EXISTS test_date date,
  ADD COLUMN IF NOT EXISTS provider_name text,
  ADD COLUMN IF NOT EXISTS file_name text,
  ADD COLUMN IF NOT EXISTS file_type text,
  ADD COLUMN IF NOT EXISTS notes text,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz DEFAULT now();

ALTER TABLE public.medical_records ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own medical records" ON public.medical_records;
CREATE POLICY "Users manage own medical records"
  ON public.medical_records FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE TABLE IF NOT EXISTS public.patient_consents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  patient_id uuid,
  purpose text NOT NULL,
  granted boolean NOT NULL DEFAULT false,
  granted_at timestamptz,
  withdrawn_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, purpose)
);

ALTER TABLE public.patient_consents ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own consents" ON public.patient_consents;
CREATE POLICY "Users manage own consents"
  ON public.patient_consents FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE TABLE IF NOT EXISTS public.account_deletion_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  reason text,
  status text NOT NULL DEFAULT 'REQUESTED',
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.account_deletion_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own deletion requests" ON public.account_deletion_requests;
CREATE POLICY "Users manage own deletion requests"
  ON public.account_deletion_requests FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE TABLE IF NOT EXISTS public.referral_invites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  referrer_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  referral_code text NOT NULL,
  referred_phone_or_email text,
  coins_reward integer NOT NULL DEFAULT 200,
  status text NOT NULL DEFAULT 'INVITED',
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.referral_invites ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own referral invites" ON public.referral_invites;
CREATE POLICY "Users manage own referral invites"
  ON public.referral_invites FOR ALL
  USING (auth.uid() = referrer_user_id)
  WITH CHECK (auth.uid() = referrer_user_id);

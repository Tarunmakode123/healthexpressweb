-- ============================================================================
-- Hybrid Audit System (Approach 2): Immutable Server-Side Audit Triggers
-- Client telemetry stays in analytics_events (PII-free); critical medical/order
-- actions are written exclusively by SECURITY DEFINER Postgres triggers.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  patient_id uuid,
  entity_type text NOT NULL, -- 'order' | 'payment' | 'prescription' | 'collection_job'
  entity_id uuid NOT NULL,
  action text NOT NULL,
  summary text NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_actor_created
  ON public.audit_logs (actor_user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_audit_logs_patient_created
  ON public.audit_logs (patient_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_audit_logs_entity
  ON public.audit_logs (entity_type, entity_id, created_at DESC);

-- ============================================================================
-- Strict Read-Only RLS (No client INSERT, UPDATE, or DELETE allowed)
-- ============================================================================

ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own audit logs" ON public.audit_logs;
CREATE POLICY "Users can view own audit logs"
  ON public.audit_logs
  FOR SELECT
  TO authenticated
  USING (
    actor_user_id = auth.uid()
    OR patient_id IN (
      SELECT p.id FROM public.patients p WHERE p.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Admins can view all audit logs" ON public.audit_logs;
CREATE POLICY "Admins can view all audit logs"
  ON public.audit_logs
  FOR SELECT
  TO authenticated
  USING (public.check_is_admin());

-- ============================================================================
-- Trigger 1: public.orders
-- ============================================================================

CREATE OR REPLACE FUNCTION public.audit_on_order_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_label text;
BEGIN
  v_label := COALESCE(NULLIF(NEW.order_code, ''), LEFT(NEW.id::text, 8));

  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.audit_logs (actor_user_id, patient_id, entity_type, entity_id, action, summary, metadata)
    VALUES (
      COALESCE(NEW.user_id, auth.uid()),
      NEW.patient_id,
      'order',
      NEW.id,
      'ORDER_CREATED',
      'Order ' || v_label || ' created (' || COALESCE(NEW.payment_method, 'ONLINE') || ')',
      jsonb_build_object('order_code', NEW.order_code, 'order_status', NEW.order_status, 'payment_status', NEW.payment_status)
    );
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF NEW.order_status IS DISTINCT FROM OLD.order_status THEN
      INSERT INTO public.audit_logs (actor_user_id, patient_id, entity_type, entity_id, action, summary, metadata)
      VALUES (
        COALESCE(NEW.user_id, auth.uid()),
        NEW.patient_id,
        'order',
        NEW.id,
        'ORDER_STATUS_CHANGED',
        'Order ' || v_label || ' status changed from ' || COALESCE(OLD.order_status, 'UNKNOWN') || ' to ' || COALESCE(NEW.order_status, 'UNKNOWN'),
        jsonb_build_object('order_code', NEW.order_code, 'from', OLD.order_status, 'to', NEW.order_status)
      );
    END IF;

    IF NEW.payment_status IS DISTINCT FROM OLD.payment_status THEN
      INSERT INTO public.audit_logs (actor_user_id, patient_id, entity_type, entity_id, action, summary, metadata)
      VALUES (
        COALESCE(NEW.user_id, auth.uid()),
        NEW.patient_id,
        'order',
        NEW.id,
        'ORDER_PAYMENT_STATUS_CHANGED',
        'Order ' || v_label || ' payment changed from ' || COALESCE(OLD.payment_status, 'UNKNOWN') || ' to ' || COALESCE(NEW.payment_status, 'UNKNOWN'),
        jsonb_build_object('order_code', NEW.order_code, 'from', OLD.payment_status, 'to', NEW.payment_status)
      );
    END IF;

    IF NEW.report_url IS DISTINCT FROM OLD.report_url AND NULLIF(trim(COALESCE(NEW.report_url, '')), '') IS NOT NULL THEN
      INSERT INTO public.audit_logs (actor_user_id, patient_id, entity_type, entity_id, action, summary, metadata)
      VALUES (
        COALESCE(NEW.user_id, auth.uid()),
        NEW.patient_id,
        'order',
        NEW.id,
        'REPORT_ATTACHED',
        'Diagnostic report attached to order ' || v_label,
        jsonb_build_object('order_code', NEW.order_code)
      );
    END IF;
  END IF;

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_on_order_change ON public.orders;
CREATE TRIGGER trg_audit_on_order_change
  AFTER INSERT OR UPDATE ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.audit_on_order_change();

-- ============================================================================
-- Trigger 2: public.payments
-- ============================================================================

CREATE OR REPLACE FUNCTION public.audit_on_payment_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid;
BEGIN
  SELECT o.user_id INTO v_user_id FROM public.orders o WHERE o.id = NEW.order_id;

  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.audit_logs (actor_user_id, patient_id, entity_type, entity_id, action, summary, metadata)
    VALUES (
      COALESCE(v_user_id, auth.uid()),
      NEW.patient_id,
      'payment',
      NEW.id,
      'PAYMENT_RECORDED',
      'Payment record created (' || COALESCE(NEW.payment_method, 'ONLINE') || ' • ' || COALESCE(NEW.payment_status, 'PENDING') || ')',
      jsonb_build_object('order_id', NEW.order_id, 'payment_status', NEW.payment_status, 'payment_method', NEW.payment_method, 'amount', NEW.amount)
    );
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' AND NEW.payment_status IS DISTINCT FROM OLD.payment_status THEN
    INSERT INTO public.audit_logs (actor_user_id, patient_id, entity_type, entity_id, action, summary, metadata)
    VALUES (
      COALESCE(v_user_id, auth.uid()),
      NEW.patient_id,
      'payment',
      NEW.id,
      'PAYMENT_STATUS_' || UPPER(COALESCE(NEW.payment_status, 'UPDATED')),
      'Payment status updated from ' || COALESCE(OLD.payment_status, 'UNKNOWN') || ' to ' || COALESCE(NEW.payment_status, 'UNKNOWN'),
      jsonb_build_object('order_id', NEW.order_id, 'from', OLD.payment_status, 'to', NEW.payment_status, 'amount', NEW.amount)
    );
  END IF;

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_on_payment_change ON public.payments;
CREATE TRIGGER trg_audit_on_payment_change
  AFTER INSERT OR UPDATE ON public.payments
  FOR EACH ROW
  EXECUTE FUNCTION public.audit_on_payment_change();

-- ============================================================================
-- Trigger 3: public.prescriptions
-- ============================================================================

CREATE OR REPLACE FUNCTION public.audit_on_prescription_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid;
BEGIN
  SELECT p.user_id INTO v_user_id FROM public.patients p WHERE p.id = NEW.patient_id;

  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.audit_logs (actor_user_id, patient_id, entity_type, entity_id, action, summary, metadata)
    VALUES (
      COALESCE(v_user_id, auth.uid()),
      NEW.patient_id,
      'prescription',
      NEW.id,
      'PRESCRIPTION_UPLOADED',
      'Prescription uploaded for review',
      jsonb_build_object('status', NEW.status)
    );
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' AND NEW.status IS DISTINCT FROM OLD.status THEN
    INSERT INTO public.audit_logs (actor_user_id, patient_id, entity_type, entity_id, action, summary, metadata)
    VALUES (
      COALESCE(v_user_id, auth.uid()),
      NEW.patient_id,
      'prescription',
      NEW.id,
      'PRESCRIPTION_STATUS_CHANGED',
      'Prescription review status changed to ' || COALESCE(NEW.status, 'UPDATED'),
      jsonb_build_object('from', OLD.status, 'to', NEW.status)
    );
  END IF;

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_on_prescription_change ON public.prescriptions;
CREATE TRIGGER trg_audit_on_prescription_change
  AFTER INSERT OR UPDATE ON public.prescriptions
  FOR EACH ROW
  EXECUTE FUNCTION public.audit_on_prescription_change();

-- ============================================================================
-- Trigger 4: public.collection_jobs
-- ============================================================================

CREATE OR REPLACE FUNCTION public.audit_on_collection_job_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid;
BEGIN
  SELECT o.user_id INTO v_user_id FROM public.orders o WHERE o.id = NEW.order_id;

  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.audit_logs (actor_user_id, patient_id, entity_type, entity_id, action, summary, metadata)
    VALUES (
      COALESCE(v_user_id, auth.uid()),
      NEW.patient_id,
      'collection_job',
      NEW.id,
      'COLLECTION_JOB_CREATED',
      'Collection job ' || COALESCE(NEW.job_code, LEFT(NEW.id::text, 8)) || ' queued for dispatch',
      jsonb_build_object('job_code', NEW.job_code, 'order_id', NEW.order_id, 'status', NEW.status, 'city', NEW.city)
    );
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF NEW.phlebotomist_id IS DISTINCT FROM OLD.phlebotomist_id AND NEW.phlebotomist_id IS NOT NULL THEN
      INSERT INTO public.audit_logs (actor_user_id, patient_id, entity_type, entity_id, action, summary, metadata)
      VALUES (
        COALESCE(v_user_id, auth.uid()),
        NEW.patient_id,
        'collection_job',
        NEW.id,
        'COLLECTION_PHLEBOTOMIST_ASSIGNED',
        'Phlebotomist assigned to job ' || COALESCE(NEW.job_code, LEFT(NEW.id::text, 8)),
        jsonb_build_object('job_code', NEW.job_code, 'order_id', NEW.order_id, 'phlebotomist_id', NEW.phlebotomist_id)
      );
    END IF;

    IF NEW.status IS DISTINCT FROM OLD.status THEN
      INSERT INTO public.audit_logs (actor_user_id, patient_id, entity_type, entity_id, action, summary, metadata)
      VALUES (
        COALESCE(v_user_id, auth.uid()),
        NEW.patient_id,
        'collection_job',
        NEW.id,
        'COLLECTION_STATUS_CHANGED',
        'Collection job ' || COALESCE(NEW.job_code, LEFT(NEW.id::text, 8)) || ' status changed to ' || COALESCE(NEW.status, 'UPDATED'),
        jsonb_build_object('job_code', NEW.job_code, 'order_id', NEW.order_id, 'from', OLD.status, 'to', NEW.status)
      );
    END IF;
  END IF;

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_on_collection_job_change ON public.collection_jobs;
CREATE TRIGGER trg_audit_on_collection_job_change
  AFTER INSERT OR UPDATE ON public.collection_jobs
  FOR EACH ROW
  EXECUTE FUNCTION public.audit_on_collection_job_change();

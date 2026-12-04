-- ============================================================================
-- HealthExpress Notification System Migration
-- Type 1: Action / Transactional Notifications (per-user, automated + custom)
-- Type 2: Marketing / Promo Broadcast Notifications (global, per-user read)
-- ============================================================================

-- 1. Per-User Action & Custom Notifications
CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  patient_id uuid,
  type text NOT NULL DEFAULT 'action',
  category text NOT NULL DEFAULT 'orders_actions',
  title text NOT NULL,
  message text NOT NULL,
  action_url text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_created
  ON public.notifications (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_notifications_user_unread
  ON public.notifications (user_id, is_read)
  WHERE is_read = false;

-- 2. Global Marketing / Promo Broadcast Notifications
CREATE TABLE IF NOT EXISTS public.broadcast_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  message text NOT NULL,
  promo_code text,
  cta_url text,
  is_active boolean NOT NULL DEFAULT true,
  expires_at timestamptz,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_broadcast_notifications_active_created
  ON public.broadcast_notifications (is_active, created_at DESC);

-- 3. Per-User Read Tracking for Broadcasts
CREATE TABLE IF NOT EXISTS public.broadcast_notification_reads (
  broadcast_id uuid NOT NULL REFERENCES public.broadcast_notifications(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  read_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (broadcast_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_broadcast_reads_user
  ON public.broadcast_notification_reads (user_id);

-- ============================================================================
-- Row Level Security (RLS)
-- ============================================================================

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.broadcast_notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.broadcast_notification_reads ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own notifications" ON public.notifications;
CREATE POLICY "Users can view own notifications"
  ON public.notifications
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own notifications" ON public.notifications;
CREATE POLICY "Users can update own notifications"
  ON public.notifications
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Admins can manage all notifications" ON public.notifications;
CREATE POLICY "Admins can manage all notifications"
  ON public.notifications
  FOR ALL
  TO authenticated
  USING (public.check_is_admin())
  WITH CHECK (public.check_is_admin());

DROP POLICY IF EXISTS "Authenticated users can view active broadcasts" ON public.broadcast_notifications;
CREATE POLICY "Authenticated users can view active broadcasts"
  ON public.broadcast_notifications
  FOR SELECT
  TO authenticated
  USING (is_active = true AND (expires_at IS NULL OR expires_at > now()));

DROP POLICY IF EXISTS "Admins can manage all broadcasts" ON public.broadcast_notifications;
CREATE POLICY "Admins can manage all broadcasts"
  ON public.broadcast_notifications
  FOR ALL
  TO authenticated
  USING (public.check_is_admin())
  WITH CHECK (public.check_is_admin());

DROP POLICY IF EXISTS "Users can view own broadcast reads" ON public.broadcast_notification_reads;
CREATE POLICY "Users can view own broadcast reads"
  ON public.broadcast_notification_reads
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own broadcast reads" ON public.broadcast_notification_reads;
CREATE POLICY "Users can insert own broadcast reads"
  ON public.broadcast_notification_reads
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

-- ============================================================================
-- RPC Functions
-- ============================================================================

CREATE OR REPLACE FUNCTION public.mark_all_notifications_read()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  UPDATE public.notifications
  SET is_read = true
  WHERE user_id = v_user_id
    AND is_read = false;

  INSERT INTO public.broadcast_notification_reads (broadcast_id, user_id)
  SELECT b.id, v_user_id
  FROM public.broadcast_notifications b
  WHERE b.is_active = true
    AND (b.expires_at IS NULL OR b.expires_at > now())
  ON CONFLICT (broadcast_id, user_id) DO NOTHING;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_create_broadcast_notification(
  p_title text,
  p_message text,
  p_promo_code text DEFAULT NULL,
  p_cta_url text DEFAULT NULL,
  p_expires_at timestamptz DEFAULT NULL
)
RETURNS public.broadcast_notifications
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.broadcast_notifications;
BEGIN
  IF NOT public.check_is_admin() THEN
    RAISE EXCEPTION 'Admin privileges required';
  END IF;

  INSERT INTO public.broadcast_notifications (
    title,
    message,
    promo_code,
    cta_url,
    is_active,
    expires_at,
    created_by
  )
  VALUES (
    trim(p_title),
    trim(p_message),
    NULLIF(trim(COALESCE(p_promo_code, '')), ''),
    NULLIF(trim(COALESCE(p_cta_url, '')), ''),
    true,
    p_expires_at,
    auth.uid()
  )
  RETURNING * INTO v_row;

  RETURN v_row;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_send_custom_notification(
  p_user_id uuid,
  p_title text,
  p_message text,
  p_type text DEFAULT 'admin_custom',
  p_category text DEFAULT 'orders_actions',
  p_action_url text DEFAULT NULL
)
RETURNS public.notifications
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.notifications;
BEGIN
  IF NOT public.check_is_admin() THEN
    RAISE EXCEPTION 'Admin privileges required';
  END IF;

  INSERT INTO public.notifications (
    user_id,
    type,
    category,
    title,
    message,
    action_url,
    metadata
  )
  VALUES (
    p_user_id,
    COALESCE(NULLIF(trim(p_type), ''), 'admin_custom'),
    COALESCE(NULLIF(trim(p_category), ''), 'orders_actions'),
    trim(p_title),
    trim(p_message),
    NULLIF(trim(COALESCE(p_action_url, '')), ''),
    jsonb_build_object('sent_by_admin', auth.uid())
  )
  RETURNING * INTO v_row;

  RETURN v_row;
END;
$$;

-- ============================================================================
-- Defensive Automated Triggers on Platform Actions
-- ============================================================================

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
BEGIN
  IF NEW.user_id IS NULL THEN
    RETURN NEW;
  END IF;

  v_order_label := COALESCE(NULLIF(NEW.order_code, ''), LEFT(NEW.id::text, 8));

  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.notifications (user_id, patient_id, type, category, title, message, action_url, metadata)
    VALUES (
      NEW.user_id,
      NEW.patient_id,
      'order',
      'orders_actions',
      'Order Placed: ' || v_order_label,
      'Your booking ' || v_order_label || ' has been received and is being processed.',
      '/dashboard?tab=orders',
      jsonb_build_object('order_id', NEW.id, 'order_code', NEW.order_code, 'event', 'order_placed')
    );
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    v_status := LOWER(COALESCE(NEW.order_status, ''));
    v_pay_status := LOWER(COALESCE(NEW.payment_status, ''));

    IF NEW.order_status IS DISTINCT FROM OLD.order_status THEN
      IF v_status IN ('cancelled', 'canceled') THEN
        INSERT INTO public.notifications (user_id, patient_id, type, category, title, message, action_url, metadata)
        VALUES (
          NEW.user_id, NEW.patient_id, 'cancellation', 'orders_actions',
          'Order Cancelled: ' || v_order_label,
          'Your order ' || v_order_label || ' has been cancelled.',
          '/dashboard?tab=orders',
          jsonb_build_object('order_id', NEW.id, 'order_code', NEW.order_code, 'event', 'order_cancelled')
        );
      ELSIF v_status = 'refunded' THEN
        INSERT INTO public.notifications (user_id, patient_id, type, category, title, message, action_url, metadata)
        VALUES (
          NEW.user_id, NEW.patient_id, 'refund', 'orders_actions',
          'Refund Processed: ' || v_order_label,
          'Your refund for order ' || v_order_label || ' has been initiated.',
          '/dashboard?tab=orders',
          jsonb_build_object('order_id', NEW.id, 'order_code', NEW.order_code, 'event', 'order_refunded')
        );
      ELSIF v_status = 'completed' THEN
        INSERT INTO public.notifications (user_id, patient_id, type, category, title, message, action_url, metadata)
        VALUES (
          NEW.user_id, NEW.patient_id, 'order', 'orders_actions',
          'Order Completed: ' || v_order_label,
          'Your order ' || v_order_label || ' has been completed.',
          '/dashboard?tab=orders',
          jsonb_build_object('order_id', NEW.id, 'order_code', NEW.order_code, 'event', 'order_completed')
        );
      END IF;
    END IF;

    IF NEW.payment_status IS DISTINCT FROM OLD.payment_status THEN
      IF v_pay_status IN ('paid', 'captured') THEN
        INSERT INTO public.notifications (user_id, patient_id, type, category, title, message, action_url, metadata)
        VALUES (
          NEW.user_id, NEW.patient_id, 'payment', 'orders_actions',
          'Payment Confirmed: ' || v_order_label,
          'Payment for order ' || v_order_label || ' was successfully confirmed.',
          '/dashboard?tab=orders',
          jsonb_build_object('order_id', NEW.id, 'order_code', NEW.order_code, 'event', 'payment_confirmed')
        );
      ELSIF v_pay_status = 'failed' THEN
        INSERT INTO public.notifications (user_id, patient_id, type, category, title, message, action_url, metadata)
        VALUES (
          NEW.user_id, NEW.patient_id, 'payment', 'orders_actions',
          'Payment Failed: ' || v_order_label,
          'Payment for order ' || v_order_label || ' could not be completed. Please retry.',
          '/dashboard?tab=orders',
          jsonb_build_object('order_id', NEW.id, 'order_code', NEW.order_code, 'event', 'payment_failed')
        );
      ELSIF v_pay_status = 'refunded' AND v_status <> 'refunded' THEN
        INSERT INTO public.notifications (user_id, patient_id, type, category, title, message, action_url, metadata)
        VALUES (
          NEW.user_id, NEW.patient_id, 'refund', 'orders_actions',
          'Payment Refunded: ' || v_order_label,
          'Your payment for order ' || v_order_label || ' has been refunded.',
          '/dashboard?tab=orders',
          jsonb_build_object('order_id', NEW.id, 'order_code', NEW.order_code, 'event', 'payment_refunded')
        );
      END IF;
    END IF;

    IF NEW.report_url IS DISTINCT FROM OLD.report_url AND NULLIF(trim(COALESCE(NEW.report_url, '')), '') IS NOT NULL THEN
      INSERT INTO public.notifications (user_id, patient_id, type, category, title, message, action_url, metadata)
      VALUES (
        NEW.user_id, NEW.patient_id, 'report', 'orders_actions',
        'Diagnostic Report Ready: ' || v_order_label,
        'Your diagnostic report for order ' || v_order_label || ' is now available in your Health Vault.',
        '/dashboard?tab=vault',
        jsonb_build_object('order_id', NEW.id, 'order_code', NEW.order_code, 'event', 'report_ready')
      );
    END IF;
  END IF;

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_on_order_event ON public.orders;
CREATE TRIGGER trg_notify_on_order_event
  AFTER INSERT OR UPDATE ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_on_order_event();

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

  IF v_status = 'assigned' THEN
    v_title := 'Phlebotomist Assigned';
    v_msg := 'A sample collection specialist has been assigned to order ' || v_order_code || '.';
  ELSIF v_status = 'en_route' THEN
    v_title := 'Phlebotomist On The Way';
    v_msg := 'Your phlebotomist is on the way for order ' || v_order_code || '.';
  ELSIF v_status = 'arrived' THEN
    v_title := 'Phlebotomist Arrived';
    v_msg := 'Your phlebotomist has arrived for sample collection (' || v_order_code || ').';
  ELSIF v_status IN ('collected', 'sample_collected') THEN
    v_title := 'Sample Collected';
    v_msg := 'Your sample for order ' || v_order_code || ' has been safely collected.';
  ELSIF v_status IN ('handed_over', 'lab_received') THEN
    v_title := 'Sample Delivered to Lab';
    v_msg := 'Your sample for order ' || v_order_code || ' has reached the laboratory for processing.';
  ELSE
    RETURN NEW;
  END IF;

  INSERT INTO public.notifications (user_id, patient_id, type, category, title, message, action_url, metadata)
  VALUES (
    v_user_id,
    NEW.patient_id,
    'collection',
    'orders_actions',
    v_title,
    v_msg,
    '/dashboard?tab=orders',
    jsonb_build_object('order_id', NEW.order_id, 'job_id', NEW.id, 'status', NEW.status)
  );

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_on_collection_job_event ON public.collection_jobs;
CREATE TRIGGER trg_notify_on_collection_job_event
  AFTER UPDATE ON public.collection_jobs
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_on_collection_job_event();

-- ============================================================================
-- Enable Realtime Replication
-- ============================================================================

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
EXCEPTION WHEN duplicate_object THEN
  NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.broadcast_notifications;
EXCEPTION WHEN duplicate_object THEN
  NULL;
END $$;

-- ============================================================================
-- Auto-Create Collection Jobs on Order Placement + Backfill Existing Orders
-- Connects Checkout (orders) -> Admin Dispatch -> Phlebotomist Portal
-- ============================================================================

CREATE OR REPLACE FUNCTION public.auto_create_collection_job_on_order()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_city text;
  v_sched_date text;
  v_sched_slot text;
  v_job_id uuid := gen_random_uuid();
  v_job_code text;
BEGIN
  -- Skip cancelled/completed/refunded orders or explicit walk-in centre visits
  IF UPPER(COALESCE(NEW.order_status, 'PENDING')) NOT IN ('PENDING', 'CONFIRMED') THEN
    RETURN NEW;
  END IF;

  IF NEW.patient_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT COALESCE(NULLIF(trim(p.city), ''), 'Bengaluru')
  INTO v_city
  FROM public.patients p
  WHERE p.id = NEW.patient_id;

  v_city := COALESCE(v_city, 'Bengaluru');
  v_sched_date := COALESCE(NULLIF(trim(NEW.scheduled_date), ''), to_char(now(), 'YYYY-MM-DD'));
  v_sched_slot := COALESCE(NULLIF(trim(NEW.scheduled_slot), ''), '08:00 AM - 10:00 AM');
  v_job_code := 'JOB-' || to_char(now(), 'YYYYMMDD') || '-' || upper(substring(replace(v_job_id::text, '-', ''), 1, 6));

  INSERT INTO public.collection_jobs (
    id,
    job_code,
    order_id,
    patient_id,
    phlebotomist_id,
    status,
    priority,
    city,
    scheduled_date,
    scheduled_slot,
    visit_number,
    is_recollection,
    special_instructions
  )
  VALUES (
    v_job_id,
    v_job_code,
    NEW.id,
    NEW.patient_id,
    NULL,
    'PENDING_ASSIGNMENT',
    'NORMAL',
    v_city,
    v_sched_date,
    v_sched_slot,
    1,
    false,
    COALESCE(NEW.delivery_address, '')
  )
  ON CONFLICT (order_id, visit_number) DO NOTHING;

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  -- Never block order checkout if collection job auto-creation encounters an unexpected error
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_auto_create_collection_job_on_order ON public.orders;
CREATE TRIGGER trg_auto_create_collection_job_on_order
  AFTER INSERT ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.auto_create_collection_job_on_order();

-- RPC for Admin Portal: sync any orders missing a collection_jobs row
CREATE OR REPLACE FUNCTION public.admin_sync_missing_collection_jobs()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_inserted integer := 0;
  v_rec record;
  v_job_id uuid;
  v_job_code text;
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role'
     AND public.check_is_admin() IS NOT TRUE
     AND public.check_is_operations_staff() IS NOT TRUE THEN
    RAISE EXCEPTION 'Unauthorized: Admin or operations privileges required.';
  END IF;

  FOR v_rec IN
    SELECT
      o.id AS order_id,
      o.patient_id,
      COALESCE(NULLIF(trim(p.city), ''), 'Bengaluru') AS city,
      COALESCE(NULLIF(trim(o.scheduled_date), ''), to_char(o.created_at, 'YYYY-MM-DD')) AS scheduled_date,
      COALESCE(NULLIF(trim(o.scheduled_slot), ''), '08:00 AM - 10:00 AM') AS scheduled_slot,
      COALESCE(o.delivery_address, '') AS delivery_address
    FROM public.orders o
    LEFT JOIN public.patients p ON p.id = o.patient_id
    LEFT JOIN public.collection_jobs cj ON cj.order_id = o.id AND cj.visit_number = 1
    WHERE cj.id IS NULL
      AND o.patient_id IS NOT NULL
      AND UPPER(COALESCE(o.order_status, 'PENDING')) IN ('PENDING', 'CONFIRMED')
  LOOP
    v_job_id := gen_random_uuid();
    v_job_code := 'JOB-' || to_char(now(), 'YYYYMMDD') || '-' || upper(substring(replace(v_job_id::text, '-', ''), 1, 6));

    INSERT INTO public.collection_jobs (
      id, job_code, order_id, patient_id, phlebotomist_id,
      status, priority, city, scheduled_date, scheduled_slot,
      visit_number, is_recollection, special_instructions
    )
    VALUES (
      v_job_id, v_job_code, v_rec.order_id, v_rec.patient_id, NULL,
      'PENDING_ASSIGNMENT', 'NORMAL', v_rec.city, v_rec.scheduled_date, v_rec.scheduled_slot,
      1, false, v_rec.delivery_address
    )
    ON CONFLICT (order_id, visit_number) DO NOTHING;

    v_inserted := v_inserted + 1;
  END LOOP;

  RETURN v_inserted;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.admin_sync_missing_collection_jobs() FROM public;
GRANT EXECUTE ON FUNCTION public.admin_sync_missing_collection_jobs() TO authenticated, service_role;

-- One-time backfill for existing eligible orders (e.g. HX-204956)
DO $$
DECLARE
  v_rec record;
  v_job_id uuid;
  v_job_code text;
BEGIN
  FOR v_rec IN
    SELECT
      o.id AS order_id,
      o.patient_id,
      COALESCE(NULLIF(trim(p.city), ''), 'Bengaluru') AS city,
      COALESCE(NULLIF(trim(o.scheduled_date), ''), to_char(o.created_at, 'YYYY-MM-DD')) AS scheduled_date,
      COALESCE(NULLIF(trim(o.scheduled_slot), ''), '08:00 AM - 10:00 AM') AS scheduled_slot,
      COALESCE(o.delivery_address, '') AS delivery_address
    FROM public.orders o
    LEFT JOIN public.patients p ON p.id = o.patient_id
    LEFT JOIN public.collection_jobs cj ON cj.order_id = o.id AND cj.visit_number = 1
    WHERE cj.id IS NULL
      AND o.patient_id IS NOT NULL
      AND UPPER(COALESCE(o.order_status, 'PENDING')) IN ('PENDING', 'CONFIRMED')
  LOOP
    v_job_id := gen_random_uuid();
    v_job_code := 'JOB-' || to_char(now(), 'YYYYMMDD') || '-' || upper(substring(replace(v_job_id::text, '-', ''), 1, 6));

    INSERT INTO public.collection_jobs (
      id, job_code, order_id, patient_id, phlebotomist_id,
      status, priority, city, scheduled_date, scheduled_slot,
      visit_number, is_recollection, special_instructions
    )
    VALUES (
      v_job_id, v_job_code, v_rec.order_id, v_rec.patient_id, NULL,
      'PENDING_ASSIGNMENT', 'NORMAL', v_rec.city, v_rec.scheduled_date, v_rec.scheduled_slot,
      1, false, v_rec.delivery_address
    )
    ON CONFLICT (order_id, visit_number) DO NOTHING;
  END LOOP;
END $$;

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

  v_city := COALESCE(NULLIF(trim(v_city), ''), 'Bengaluru');
  IF char_length(v_city) < 2 THEN
    v_city := 'Bengaluru';
  END IF;

  v_sched_date := trim(COALESCE(NEW.scheduled_date, ''));
  IF v_sched_date !~ '^[0-9]{4}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$' THEN
    v_sched_date := to_char(now(), 'YYYY-MM-DD');
  END IF;

  v_sched_slot := trim(COALESCE(NEW.scheduled_slot, ''));
  IF char_length(v_sched_slot) < 3 THEN
    v_sched_slot := '08:00 AM - 10:00 AM';
  END IF;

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
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_auto_create_collection_job_on_order ON public.orders;
CREATE TRIGGER trg_auto_create_collection_job_on_order
  AFTER INSERT ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.auto_create_collection_job_on_order();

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
  v_city text;
  v_sched_date text;
  v_sched_slot text;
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
      o.created_at,
      p.city AS patient_city,
      o.scheduled_date,
      o.scheduled_slot,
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

    v_city := COALESCE(NULLIF(trim(v_rec.patient_city), ''), 'Bengaluru');
    IF char_length(v_city) < 2 THEN
      v_city := 'Bengaluru';
    END IF;

    v_sched_date := trim(COALESCE(v_rec.scheduled_date, ''));
    IF v_sched_date !~ '^[0-9]{4}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$' THEN
      v_sched_date := to_char(COALESCE(v_rec.created_at, now()), 'YYYY-MM-DD');
    END IF;

    v_sched_slot := trim(COALESCE(v_rec.scheduled_slot, ''));
    IF char_length(v_sched_slot) < 3 THEN
      v_sched_slot := '08:00 AM - 10:00 AM';
    END IF;

    INSERT INTO public.collection_jobs (
      id, job_code, order_id, patient_id, phlebotomist_id,
      status, priority, city, scheduled_date, scheduled_slot,
      visit_number, is_recollection, special_instructions
    )
    VALUES (
      v_job_id, v_job_code, v_rec.order_id, v_rec.patient_id, NULL,
      'PENDING_ASSIGNMENT', 'NORMAL', v_city, v_sched_date, v_sched_slot,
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

DO $$
DECLARE
  v_rec record;
  v_job_id uuid;
  v_job_code text;
  v_city text;
  v_sched_date text;
  v_sched_slot text;
BEGIN
  FOR v_rec IN
    SELECT
      o.id AS order_id,
      o.patient_id,
      o.created_at,
      p.city AS patient_city,
      o.scheduled_date,
      o.scheduled_slot,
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

    v_city := COALESCE(NULLIF(trim(v_rec.patient_city), ''), 'Bengaluru');
    IF char_length(v_city) < 2 THEN
      v_city := 'Bengaluru';
    END IF;

    v_sched_date := trim(COALESCE(v_rec.scheduled_date, ''));
    IF v_sched_date !~ '^[0-9]{4}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$' THEN
      v_sched_date := to_char(COALESCE(v_rec.created_at, now()), 'YYYY-MM-DD');
    END IF;

    v_sched_slot := trim(COALESCE(v_rec.scheduled_slot, ''));
    IF char_length(v_sched_slot) < 3 THEN
      v_sched_slot := '08:00 AM - 10:00 AM';
    END IF;

    INSERT INTO public.collection_jobs (
      id, job_code, order_id, patient_id, phlebotomist_id,
      status, priority, city, scheduled_date, scheduled_slot,
      visit_number, is_recollection, special_instructions
    )
    VALUES (
      v_job_id, v_job_code, v_rec.order_id, v_rec.patient_id, NULL,
      'PENDING_ASSIGNMENT', 'NORMAL', v_city, v_sched_date, v_sched_slot,
      1, false, v_rec.delivery_address
    )
    ON CONFLICT (order_id, visit_number) DO NOTHING;
  END LOOP;
END $$;

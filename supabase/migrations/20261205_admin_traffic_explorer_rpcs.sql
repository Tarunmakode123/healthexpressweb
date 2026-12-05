-- ============================================================================
-- Admin Daily Traffic Graph, Visitors-by-Date & User Activity History RPCs
-- Protected by public.check_is_admin()
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_analytics_events_created_desc
  ON public.analytics_events (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_analytics_events_user_created
  ON public.analytics_events (user_id, created_at DESC)
  WHERE user_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_analytics_events_session_created
  ON public.analytics_events (session_id, created_at DESC);

-- 1. Daily aggregated traffic for the last N days (IST timezone)
CREATE OR REPLACE FUNCTION public.get_admin_daily_traffic(p_days integer DEFAULT 14)
RETURNS TABLE (
  day_date date,
  unique_sessions bigint,
  logged_in_users bigint,
  total_events bigint
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_days integer := LEAST(90, GREATEST(1, COALESCE(p_days, 14)));
  v_start_date date := ((now() AT TIME ZONE 'Asia/Kolkata')::date - (v_days - 1));
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' AND public.check_is_admin() IS NOT TRUE THEN
    RAISE EXCEPTION 'Admin privileges required.';
  END IF;

  RETURN QUERY
  WITH series AS (
    SELECT generate_series(v_start_date, (now() AT TIME ZONE 'Asia/Kolkata')::date, interval '1 day')::date AS d
  ),
  agg AS (
    SELECT
      (ae.created_at AT TIME ZONE 'Asia/Kolkata')::date AS d,
      COUNT(DISTINCT COALESCE(ae.user_id::text, ae.session_id))::bigint AS unique_sessions,
      COUNT(DISTINCT ae.user_id)::bigint AS logged_in_users,
      COUNT(*)::bigint AS total_events
    FROM public.analytics_events ae
    WHERE (ae.created_at AT TIME ZONE 'Asia/Kolkata')::date >= v_start_date
    GROUP BY 1
  )
  SELECT
    s.d AS day_date,
    COALESCE(a.unique_sessions, 0)::bigint AS unique_sessions,
    COALESCE(a.logged_in_users, 0)::bigint AS logged_in_users,
    COALESCE(a.total_events, 0)::bigint AS total_events
  FROM series s
  LEFT JOIN agg a ON a.d = s.d
  ORDER BY s.d ASC;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.get_admin_daily_traffic(integer) FROM public;
GRANT EXECUTE ON FUNCTION public.get_admin_daily_traffic(integer) TO authenticated, service_role;

-- 2. Distinct visitors (logged-in users + guest sessions) on a specific IST date
CREATE OR REPLACE FUNCTION public.get_admin_visitors_by_date(p_date date)
RETURNS TABLE (
  visitor_key text,
  user_id uuid,
  patient_id uuid,
  full_name text,
  phone text,
  session_id text,
  event_count bigint,
  first_seen timestamptz,
  last_seen timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' AND public.check_is_admin() IS NOT TRUE THEN
    RAISE EXCEPTION 'Admin privileges required.';
  END IF;

  RETURN QUERY
  WITH day_events AS (
    SELECT
      COALESCE(ae.user_id::text, ae.session_id) AS v_key,
      ae.user_id,
      ae.patient_id,
      ae.session_id,
      ae.created_at
    FROM public.analytics_events ae
    WHERE (ae.created_at AT TIME ZONE 'Asia/Kolkata')::date = p_date
  ),
  grouped AS (
    SELECT
      de.v_key,
      MAX(de.user_id::text)::uuid AS g_user_id,
      MAX(de.patient_id::text)::uuid AS g_patient_id,
      MAX(de.session_id) AS g_session_id,
      COUNT(*)::bigint AS g_event_count,
      MIN(de.created_at) AS g_first_seen,
      MAX(de.created_at) AS g_last_seen
    FROM day_events de
    GROUP BY de.v_key
  )
  SELECT
    g.v_key AS visitor_key,
    g.g_user_id AS user_id,
    COALESCE(g.g_patient_id, p.id) AS patient_id,
    p.full_name,
    COALESCE(p.phone_e164, p.phone) AS phone,
    g.g_session_id AS session_id,
    g.g_event_count AS event_count,
    g.g_first_seen AS first_seen,
    g.g_last_seen AS last_seen
  FROM grouped g
  LEFT JOIN LATERAL (
    SELECT pt.id, pt.full_name, pt.phone_e164, pt.phone
    FROM public.patients pt
    WHERE (g.g_patient_id IS NOT NULL AND pt.id = g.g_patient_id)
       OR (g.g_user_id IS NOT NULL AND pt.user_id = g.g_user_id)
    ORDER BY pt.created_at ASC
    LIMIT 1
  ) p ON true
  ORDER BY g.g_last_seen DESC
  LIMIT 300;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.get_admin_visitors_by_date(date) FROM public;
GRANT EXECUTE ON FUNCTION public.get_admin_visitors_by_date(date) TO authenticated, service_role;

-- 3. Full activity history for a selected user or guest session
CREATE OR REPLACE FUNCTION public.get_admin_visitor_timeline(
  p_user_id uuid DEFAULT NULL,
  p_session_id text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_events jsonb := '[]'::jsonb;
  v_orders jsonb := '[]'::jsonb;
  v_payments jsonb := '[]'::jsonb;
  v_prescriptions jsonb := '[]'::jsonb;
  v_audit jsonb := '[]'::jsonb;
  v_patient_ids uuid[];
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' AND public.check_is_admin() IS NOT TRUE THEN
    RAISE EXCEPTION 'Admin privileges required.';
  END IF;

  IF p_user_id IS NOT NULL THEN
    SELECT ARRAY_AGG(pt.id) INTO v_patient_ids
    FROM public.patients pt
    WHERE pt.user_id = p_user_id;

    SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb) INTO v_events
    FROM (
      SELECT id, event_type, page_path, metadata, session_id, created_at
      FROM public.analytics_events
      WHERE user_id = p_user_id
         OR (p_session_id IS NOT NULL AND session_id = p_session_id)
      ORDER BY created_at DESC
      LIMIT 150
    ) t;

    SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb) INTO v_orders
    FROM (
      SELECT id, order_code, order_status, payment_status, payment_method, total_amount, created_at
      FROM public.orders
      WHERE user_id = p_user_id
         OR (v_patient_ids IS NOT NULL AND patient_id = ANY(v_patient_ids))
      ORDER BY created_at DESC
      LIMIT 50
    ) t;

    SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb) INTO v_payments
    FROM (
      SELECT id, order_id, amount, payment_status, payment_method, created_at
      FROM public.payments
      WHERE v_patient_ids IS NOT NULL AND patient_id = ANY(v_patient_ids)
      ORDER BY created_at DESC
      LIMIT 50
    ) t;

    SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb) INTO v_prescriptions
    FROM (
      SELECT id, file_name, status, created_at
      FROM public.prescriptions
      WHERE v_patient_ids IS NOT NULL AND patient_id = ANY(v_patient_ids)
      ORDER BY created_at DESC
      LIMIT 50
    ) t;

    IF to_regclass('public.audit_logs') IS NOT NULL THEN
      SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb) INTO v_audit
      FROM (
        SELECT id, entity_type, action, summary, metadata, created_at
        FROM public.audit_logs
        WHERE actor_user_id = p_user_id
           OR (v_patient_ids IS NOT NULL AND patient_id = ANY(v_patient_ids))
        ORDER BY created_at DESC
        LIMIT 100
      ) t;
    END IF;
  ELSIF p_session_id IS NOT NULL THEN
    SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb) INTO v_events
    FROM (
      SELECT id, event_type, page_path, metadata, session_id, created_at
      FROM public.analytics_events
      WHERE session_id = p_session_id
      ORDER BY created_at DESC
      LIMIT 150
    ) t;
  END IF;

  RETURN jsonb_build_object(
    'events', v_events,
    'orders', v_orders,
    'payments', v_payments,
    'prescriptions', v_prescriptions,
    'audit_logs', v_audit
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.get_admin_visitor_timeline(uuid, text) FROM public;
GRANT EXECUTE ON FUNCTION public.get_admin_visitor_timeline(uuid, text) TO authenticated, service_role;

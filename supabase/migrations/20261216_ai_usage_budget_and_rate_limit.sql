-- ============================================================================
-- HealthExpress AI Chatbot — Phase 9: Token Usage, Cost Control, Budget,
-- Shared Rate Limiting & FAQ Cache Migration (NOT EXECUTED)
-- ============================================================================
-- Privacy & Security Guarantees:
-- - Zero raw API keys, patient names, phone numbers, or full conversations stored.
-- - All tables have RLS enabled; public (anon) has zero direct table access.
-- - Edge Function accesses rate limit, budget, cache, and logging exclusively
--   through tightly scoped SECURITY DEFINER RPCs.
-- - Admin analytics are protected by public.check_is_admin() is true.
-- ============================================================================

BEGIN;

-- 1. Configurable AI Budget & Rate-Limit Settings (Singleton)
CREATE TABLE IF NOT EXISTS public.ai_budget_config (
  id text PRIMARY KEY DEFAULT 'default',
  monthly_budget_usd numeric(10,4) NOT NULL DEFAULT 25.0000,
  daily_budget_usd numeric(10,4) NOT NULL DEFAULT 2.5000,
  warning_threshold_pct numeric(5,2) NOT NULL DEFAULT 70.00,
  high_alert_threshold_pct numeric(5,2) NOT NULL DEFAULT 85.00,
  safety_reserve_usd numeric(10,4) NOT NULL DEFAULT 0.0500,
  ip_window_seconds integer NOT NULL DEFAULT 600,
  ip_max_requests integer NOT NULL DEFAULT 10,
  session_daily_max_requests integer NOT NULL DEFAULT 40,
  faq_cache_ttl_seconds integer NOT NULL DEFAULT 1200,
  timezone text NOT NULL DEFAULT 'Asia/Kolkata',
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.ai_budget_config (id)
VALUES ('default')
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.ai_budget_config ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins manage ai_budget_config" ON public.ai_budget_config;
CREATE POLICY "Admins manage ai_budget_config"
  ON public.ai_budget_config
  FOR ALL
  TO authenticated
  USING (public.check_is_admin() IS true)
  WITH CHECK (public.check_is_admin() IS true);

-- 2. Atomic Daily & Monthly Budget Periods
CREATE TABLE IF NOT EXISTS public.ai_budget_periods (
  period_key text PRIMARY KEY,
  period_type text NOT NULL CHECK (period_type IN ('day', 'month')),
  spent_usd numeric(12,6) NOT NULL DEFAULT 0,
  reserved_usd numeric(12,6) NOT NULL DEFAULT 0,
  request_count integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.ai_budget_periods ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins read ai_budget_periods" ON public.ai_budget_periods;
CREATE POLICY "Admins read ai_budget_periods"
  ON public.ai_budget_periods
  FOR SELECT
  TO authenticated
  USING (public.check_is_admin() IS true);

-- 2b. Per-Request Budget Reservations (enables expired-reservation recovery & idempotency)
CREATE TABLE IF NOT EXISTS public.ai_budget_reservations (
  request_id text PRIMARY KEY,
  day_key text NOT NULL,
  month_key text NOT NULL,
  reserved_usd numeric(12,6) NOT NULL,
  expires_at timestamptz NOT NULL,
  finalized_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ai_budget_reservations_active
  ON public.ai_budget_reservations (expires_at)
  WHERE finalized_at IS NULL;

ALTER TABLE public.ai_budget_reservations ENABLE ROW LEVEL SECURITY;

-- 3. Privacy-Conscious AI Usage Logs (No PII, no raw prompts/responses)
CREATE TABLE IF NOT EXISTS public.ai_usage_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  usage_date date NOT NULL,
  usage_month text NOT NULL,
  session_hash text,
  provider text NOT NULL,
  model text,
  input_tokens integer,
  output_tokens integer,
  cached_tokens integer,
  total_tokens integer,
  estimated_cost_usd numeric(12,6) NOT NULL DEFAULT 0,
  tool_round_count integer NOT NULL DEFAULT 0,
  cache_hit boolean NOT NULL DEFAULT false,
  status text NOT NULL CHECK (status IN ('success', 'rate_limited', 'budget_blocked', 'provider_error', 'safety_blocked')),
  latency_ms integer,
  error_category text
);

CREATE INDEX IF NOT EXISTS idx_ai_usage_logs_month ON public.ai_usage_logs (usage_month, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ai_usage_logs_date ON public.ai_usage_logs (usage_date, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ai_usage_logs_status ON public.ai_usage_logs (status, created_at DESC);

ALTER TABLE public.ai_usage_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins read ai_usage_logs" ON public.ai_usage_logs;
CREATE POLICY "Admins read ai_usage_logs"
  ON public.ai_usage_logs
  FOR SELECT
  TO authenticated
  USING (public.check_is_admin() IS true);

-- 4. Shared Atomic Rate-Limit Buckets
CREATE TABLE IF NOT EXISTS public.ai_rate_limit_buckets (
  bucket_key text PRIMARY KEY,
  request_count integer NOT NULL DEFAULT 0,
  expires_at timestamptz NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_ai_rate_limit_expires ON public.ai_rate_limit_buckets (expires_at);

ALTER TABLE public.ai_rate_limit_buckets ENABLE ROW LEVEL SECURITY;

-- 5. Versioned FAQ & Website Knowledge Cache
CREATE TABLE IF NOT EXISTS public.ai_faq_cache (
  cache_key text PRIMARY KEY,
  content_version text NOT NULL,
  language_tag text NOT NULL DEFAULT 'en',
  response_payload jsonb NOT NULL,
  hit_count integer NOT NULL DEFAULT 0,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ai_faq_cache_expires ON public.ai_faq_cache (expires_at);

ALTER TABLE public.ai_faq_cache ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- SECURITY DEFINER RPCs FOR ATOMIC EDGE FUNCTION ENFORCEMENT
-- ============================================================================

-- A. Atomic Shared Rate Limiter (IP window + Daily Session cap)
CREATE OR REPLACE FUNCTION public.ai_check_and_consume_rate_limit(
  p_ip_hash text,
  p_session_hash text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_cfg public.ai_budget_config%ROWTYPE;
  v_now timestamptz := now();
  v_window_epoch bigint;
  v_ip_bucket text;
  v_ip_count integer := 0;
  v_ist_date text;
  v_sess_bucket text;
  v_sess_count integer := 0;
BEGIN
  SELECT * INTO v_cfg FROM public.ai_budget_config WHERE id = 'default';
  IF NOT FOUND THEN
    v_cfg.ip_window_seconds := 600;
    v_cfg.ip_max_requests := 10;
    v_cfg.session_daily_max_requests := 40;
    v_cfg.timezone := 'Asia/Kolkata';
  END IF;

  -- Periodic cleanup of expired buckets (bounded)
  DELETE FROM public.ai_rate_limit_buckets
  WHERE ctid IN (
    SELECT ctid FROM public.ai_rate_limit_buckets WHERE expires_at < v_now LIMIT 50
  );

  IF p_ip_hash IS NOT NULL AND length(trim(p_ip_hash)) > 0 THEN
    v_window_epoch := floor(extract(epoch FROM v_now) / GREATEST(60, v_cfg.ip_window_seconds))::bigint;
    v_ip_bucket := 'ip:' || p_ip_hash || ':' || v_window_epoch::text;

    INSERT INTO public.ai_rate_limit_buckets (bucket_key, request_count, expires_at)
    VALUES (v_ip_bucket, 1, v_now + make_interval(secs => v_cfg.ip_window_seconds + 60))
    ON CONFLICT (bucket_key) DO UPDATE
      SET request_count = public.ai_rate_limit_buckets.request_count + 1
    RETURNING request_count INTO v_ip_count;

    IF v_ip_count > v_cfg.ip_max_requests THEN
      RETURN jsonb_build_object(
        'allowed', false,
        'reason', 'IP_RATE_LIMIT',
        'ip_count', v_ip_count,
        'retry_after_seconds', v_cfg.ip_window_seconds
      );
    END IF;
  END IF;

  IF p_session_hash IS NOT NULL AND length(trim(p_session_hash)) > 0 THEN
    v_ist_date := to_char(v_now AT TIME ZONE COALESCE(v_cfg.timezone, 'Asia/Kolkata'), 'YYYY-MM-DD');
    v_sess_bucket := 'sess:' || p_session_hash || ':' || v_ist_date;

    INSERT INTO public.ai_rate_limit_buckets (bucket_key, request_count, expires_at)
    VALUES (v_sess_bucket, 1, v_now + interval '26 hours')
    ON CONFLICT (bucket_key) DO UPDATE
      SET request_count = public.ai_rate_limit_buckets.request_count + 1
    RETURNING request_count INTO v_sess_count;

    IF v_sess_count > v_cfg.session_daily_max_requests THEN
      RETURN jsonb_build_object(
        'allowed', false,
        'reason', 'SESSION_DAILY_LIMIT',
        'session_count', v_sess_count,
        'retry_after_seconds', 3600
      );
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'allowed', true,
    'ip_count', v_ip_count,
    'session_count', v_sess_count
  );
END;
$$;

REVOKE ALL ON FUNCTION public.ai_check_and_consume_rate_limit(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.ai_check_and_consume_rate_limit(text, text) TO service_role;

-- B. Atomic Budget Check & Reservation (with expired-reservation recovery)
CREATE OR REPLACE FUNCTION public.ai_reserve_budget(
  p_day_key text,
  p_month_key text,
  p_reserve_usd numeric DEFAULT NULL,
  p_request_id text DEFAULT NULL,
  p_ttl_seconds integer DEFAULT 90
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_cfg public.ai_budget_config%ROWTYPE;
  v_reserve numeric(12,6);
  v_day public.ai_budget_periods%ROWTYPE;
  v_month public.ai_budget_periods%ROWTYPE;
  v_month_projected numeric(12,6);
  v_day_projected numeric(12,6);
  v_util_pct numeric(7,2);
  v_alert text := 'normal';
  v_expired_rec record;
BEGIN
  SELECT * INTO v_cfg FROM public.ai_budget_config WHERE id = 'default';
  IF NOT FOUND THEN
    v_cfg.monthly_budget_usd := 25.0000;
    v_cfg.daily_budget_usd := 2.5000;
    v_cfg.warning_threshold_pct := 70.00;
    v_cfg.high_alert_threshold_pct := 85.00;
    v_cfg.safety_reserve_usd := 0.0500;
  END IF;

  v_reserve := COALESCE(p_reserve_usd, v_cfg.safety_reserve_usd, 0.0500);
  IF v_reserve < 0 THEN
    RAISE EXCEPTION 'Invalid negative reserve amount';
  END IF;

  -- Reclaim only expired, unfinalized reservations (TTL > max request runtime)
  FOR v_expired_rec IN
    UPDATE public.ai_budget_reservations
    SET finalized_at = now()
    WHERE finalized_at IS NULL
      AND expires_at < now()
    RETURNING day_key, month_key, reserved_usd
  LOOP
    UPDATE public.ai_budget_periods
    SET reserved_usd = GREATEST(0, reserved_usd - v_expired_rec.reserved_usd),
        updated_at = now()
    WHERE period_key IN (v_expired_rec.day_key, v_expired_rec.month_key);
  END LOOP;

  INSERT INTO public.ai_budget_periods (period_key, period_type)
  VALUES (p_day_key, 'day')
  ON CONFLICT (period_key) DO NOTHING;

  INSERT INTO public.ai_budget_periods (period_key, period_type)
  VALUES (p_month_key, 'month')
  ON CONFLICT (period_key) DO NOTHING;

  SELECT * INTO v_day FROM public.ai_budget_periods WHERE period_key = p_day_key FOR UPDATE;
  SELECT * INTO v_month FROM public.ai_budget_periods WHERE period_key = p_month_key FOR UPDATE;

  v_month_projected := v_month.spent_usd + v_month.reserved_usd + v_reserve;
  v_day_projected := v_day.spent_usd + v_day.reserved_usd + v_reserve;

  v_util_pct := CASE
    WHEN v_cfg.monthly_budget_usd > 0 THEN round(((v_month.spent_usd + v_month.reserved_usd) / v_cfg.monthly_budget_usd) * 100.0, 2)
    ELSE 100.00
  END;

  IF v_util_pct >= 100 OR v_month_projected > v_cfg.monthly_budget_usd OR v_day_projected > v_cfg.daily_budget_usd THEN
    RETURN jsonb_build_object(
      'allowed', false,
      'reason', CASE WHEN v_day_projected > v_cfg.daily_budget_usd THEN 'DAILY_BUDGET_REACHED' ELSE 'MONTHLY_BUDGET_REACHED' END,
      'monthly_spent_usd', v_month.spent_usd,
      'monthly_budget_usd', v_cfg.monthly_budget_usd,
      'daily_spent_usd', v_day.spent_usd,
      'daily_budget_usd', v_cfg.daily_budget_usd,
      'utilization_pct', LEAST(100.00, v_util_pct),
      'alert_level', 'reached'
    );
  END IF;

  UPDATE public.ai_budget_periods
  SET reserved_usd = reserved_usd + v_reserve, updated_at = now()
  WHERE period_key IN (p_day_key, p_month_key);

  IF p_request_id IS NOT NULL AND length(trim(p_request_id)) > 0 THEN
    INSERT INTO public.ai_budget_reservations (request_id, day_key, month_key, reserved_usd, expires_at)
    VALUES (
      p_request_id,
      p_day_key,
      p_month_key,
      v_reserve,
      now() + make_interval(secs => GREATEST(30, COALESCE(p_ttl_seconds, 90)))
    )
    ON CONFLICT (request_id) DO NOTHING;
  END IF;

  IF v_util_pct >= v_cfg.high_alert_threshold_pct THEN
    v_alert := 'high';
  ELSIF v_util_pct >= v_cfg.warning_threshold_pct THEN
    v_alert := 'warning';
  END IF;

  RETURN jsonb_build_object(
    'allowed', true,
    'reserved_usd', v_reserve,
    'monthly_spent_usd', v_month.spent_usd,
    'monthly_budget_usd', v_cfg.monthly_budget_usd,
    'daily_spent_usd', v_day.spent_usd,
    'daily_budget_usd', v_cfg.daily_budget_usd,
    'utilization_pct', v_util_pct,
    'alert_level', v_alert
  );
END;
$$;

REVOKE ALL ON FUNCTION public.ai_reserve_budget(text, text, numeric, text, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.ai_reserve_budget(text, text, numeric, text, integer) TO service_role;

-- C. Finalize Usage & Release Reservation (Idempotent by request_id)
CREATE OR REPLACE FUNCTION public.ai_finalize_usage(
  p_request_id text,
  p_usage_date date,
  p_usage_month text,
  p_day_key text,
  p_month_key text,
  p_reserved_usd numeric,
  p_estimated_cost_usd numeric,
  p_session_hash text,
  p_provider text,
  p_model text,
  p_input_tokens integer,
  p_output_tokens integer,
  p_cached_tokens integer,
  p_total_tokens integer,
  p_tool_round_count integer,
  p_cache_hit boolean,
  p_status text,
  p_latency_ms integer,
  p_error_category text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_release_usd numeric(12,6) := 0;
  v_has_reservation boolean := false;
BEGIN
  IF p_reserved_usd > 0 THEN
    UPDATE public.ai_budget_reservations
    SET finalized_at = now()
    WHERE request_id = p_request_id
      AND finalized_at IS NULL
    RETURNING reserved_usd INTO v_release_usd;

    v_has_reservation := FOUND;
    -- If already finalized (duplicate/expired), do not double-release or double-charge
    IF NOT v_has_reservation AND EXISTS (SELECT 1 FROM public.ai_budget_reservations WHERE request_id = p_request_id) THEN
      RETURN;
    END IF;
  END IF;

  IF v_release_usd > 0 OR p_estimated_cost_usd > 0 THEN
    UPDATE public.ai_budget_periods
    SET
      reserved_usd = GREATEST(0, reserved_usd - COALESCE(v_release_usd, 0)),
      spent_usd = spent_usd + GREATEST(0, COALESCE(p_estimated_cost_usd, 0)),
      request_count = request_count + 1,
      updated_at = now()
    WHERE period_key IN (p_day_key, p_month_key);
  END IF;

  INSERT INTO public.ai_usage_logs (
    request_id, usage_date, usage_month, session_hash, provider, model,
    input_tokens, output_tokens, cached_tokens, total_tokens,
    estimated_cost_usd, tool_round_count, cache_hit, status, latency_ms, error_category
  ) VALUES (
    p_request_id, p_usage_date, p_usage_month, p_session_hash, p_provider, p_model,
    p_input_tokens, p_output_tokens, p_cached_tokens, p_total_tokens,
    GREATEST(0, COALESCE(p_estimated_cost_usd, 0)), COALESCE(p_tool_round_count, 0),
    COALESCE(p_cache_hit, false), p_status, p_latency_ms, p_error_category
  );
END;
$$;

REVOKE ALL ON FUNCTION public.ai_finalize_usage(text, date, text, text, text, numeric, numeric, text, text, text, integer, integer, integer, integer, integer, boolean, text, integer, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.ai_finalize_usage(text, date, text, text, text, numeric, numeric, text, text, text, integer, integer, integer, integer, integer, boolean, text, integer, text) TO service_role;

-- D. FAQ Cache Read / Write RPCs
CREATE OR REPLACE FUNCTION public.ai_get_faq_cache(
  p_cache_key text,
  p_content_version text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_payload jsonb;
BEGIN
  UPDATE public.ai_faq_cache
  SET hit_count = hit_count + 1
  WHERE cache_key = p_cache_key
    AND content_version = p_content_version
    AND expires_at > now()
  RETURNING response_payload INTO v_payload;

  RETURN v_payload;
END;
$$;

REVOKE ALL ON FUNCTION public.ai_get_faq_cache(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.ai_get_faq_cache(text, text) TO service_role;

CREATE OR REPLACE FUNCTION public.ai_set_faq_cache(
  p_cache_key text,
  p_content_version text,
  p_language_tag text,
  p_response_payload jsonb,
  p_ttl_seconds integer DEFAULT 1200
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.ai_faq_cache (cache_key, content_version, language_tag, response_payload, expires_at)
  VALUES (
    p_cache_key,
    p_content_version,
    COALESCE(p_language_tag, 'en'),
    p_response_payload,
    now() + make_interval(secs => GREATEST(60, COALESCE(p_ttl_seconds, 1200)))
  )
  ON CONFLICT (cache_key) DO UPDATE
    SET content_version = EXCLUDED.content_version,
        language_tag = EXCLUDED.language_tag,
        response_payload = EXCLUDED.response_payload,
        expires_at = EXCLUDED.expires_at,
        hit_count = 0,
        created_at = now();
END;
$$;

REVOKE ALL ON FUNCTION public.ai_set_faq_cache(text, text, text, jsonb, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.ai_set_faq_cache(text, text, text, jsonb, integer) TO service_role;

-- E. Admin AI Usage & Cost Summary RPC (Protected by check_is_admin())
CREATE OR REPLACE FUNCTION public.get_admin_ai_usage_summary(
  p_range text DEFAULT 'month'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_cfg public.ai_budget_config%ROWTYPE;
  v_ist_now timestamp;
  v_today date;
  v_month text;
  v_start_date date;
  v_requests_today integer := 0;
  v_requests_month integer := 0;
  v_monthly_cost numeric(12,6) := 0;
  v_range_requests integer := 0;
  v_range_cost numeric(12,6) := 0;
  v_gemini_requests integer := 0;
  v_gemini_cost numeric(12,6) := 0;
  v_openai_requests integer := 0;
  v_openai_cost numeric(12,6) := 0;
  v_input_tokens bigint := 0;
  v_output_tokens bigint := 0;
  v_cached_tokens bigint := 0;
  v_cache_hits integer := 0;
  v_rate_limited integer := 0;
  v_failed integer := 0;
  v_budget_blocked integer := 0;
  v_distinct_sessions integer := 0;
  v_budget_pct numeric(7,2) := 0;
  v_budget_status text := 'normal';
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' AND public.check_is_admin() IS NOT TRUE THEN
    RAISE EXCEPTION 'Unauthorized: admin privileges required';
  END IF;

  SELECT * INTO v_cfg FROM public.ai_budget_config WHERE id = 'default';
  v_ist_now := now() AT TIME ZONE COALESCE(v_cfg.timezone, 'Asia/Kolkata');
  v_today := v_ist_now::date;
  v_month := to_char(v_ist_now, 'YYYY-MM');

  v_start_date := CASE p_range
    WHEN 'today' THEN v_today
    WHEN '7d' THEN v_today - interval '6 days'
    WHEN '30d' THEN v_today - interval '29 days'
    ELSE date_trunc('month', v_today)::date
  END;

  SELECT
    COUNT(*) FILTER (WHERE usage_date = v_today),
    COUNT(*) FILTER (WHERE usage_month = v_month),
    COALESCE(SUM(estimated_cost_usd) FILTER (WHERE usage_month = v_month), 0)
  INTO v_requests_today, v_requests_month, v_monthly_cost
  FROM public.ai_usage_logs;

  SELECT
    COUNT(*),
    COALESCE(SUM(estimated_cost_usd), 0),
    COUNT(*) FILTER (WHERE provider = 'gemini'),
    COALESCE(SUM(estimated_cost_usd) FILTER (WHERE provider = 'gemini'), 0),
    COUNT(*) FILTER (WHERE provider = 'openai'),
    COALESCE(SUM(estimated_cost_usd) FILTER (WHERE provider = 'openai'), 0),
    COALESCE(SUM(input_tokens), 0),
    COALESCE(SUM(output_tokens), 0),
    COALESCE(SUM(cached_tokens), 0),
    COUNT(*) FILTER (WHERE cache_hit IS true),
    COUNT(*) FILTER (WHERE status = 'rate_limited'),
    COUNT(*) FILTER (WHERE status = 'provider_error'),
    COUNT(*) FILTER (WHERE status = 'budget_blocked'),
    COUNT(DISTINCT session_hash) FILTER (WHERE session_hash IS NOT NULL)
  INTO
    v_range_requests, v_range_cost,
    v_gemini_requests, v_gemini_cost,
    v_openai_requests, v_openai_cost,
    v_input_tokens, v_output_tokens, v_cached_tokens,
    v_cache_hits, v_rate_limited, v_failed, v_budget_blocked, v_distinct_sessions
  FROM public.ai_usage_logs
  WHERE usage_date >= v_start_date;

  IF COALESCE(v_cfg.monthly_budget_usd, 25) > 0 THEN
    v_budget_pct := round((v_monthly_cost / v_cfg.monthly_budget_usd) * 100.0, 2);
  END IF;

  IF v_budget_pct >= 100 THEN
    v_budget_status := 'reached';
  ELSIF v_budget_pct >= COALESCE(v_cfg.high_alert_threshold_pct, 85) THEN
    v_budget_status := 'high';
  ELSIF v_budget_pct >= COALESCE(v_cfg.warning_threshold_pct, 70) THEN
    v_budget_status := 'warning';
  END IF;

  RETURN jsonb_build_object(
    'range', p_range,
    'requests_today', v_requests_today,
    'requests_month', v_requests_month,
    'estimated_monthly_cost_usd', v_monthly_cost,
    'monthly_budget_usd', COALESCE(v_cfg.monthly_budget_usd, 25),
    'monthly_budget_consumed_pct', v_budget_pct,
    'budget_status', v_budget_status,
    'range_requests', v_range_requests,
    'range_cost_usd', v_range_cost,
    'gemini_requests', v_gemini_requests,
    'gemini_cost_usd', v_gemini_cost,
    'openai_requests', v_openai_requests,
    'openai_cost_usd', v_openai_cost,
    'input_tokens', v_input_tokens,
    'output_tokens', v_output_tokens,
    'cached_tokens', v_cached_tokens,
    'avg_cost_per_conversation_usd', CASE WHEN v_distinct_sessions > 0 THEN round(v_range_cost / v_distinct_sessions, 6) ELSE 0 END,
    'cache_hit_rate_pct', CASE WHEN v_range_requests > 0 THEN round((v_cache_hits::numeric / v_range_requests) * 100.0, 2) ELSE 0 END,
    'rate_limited_requests', v_rate_limited,
    'failed_requests', v_failed,
    'budget_blocked_requests', v_budget_blocked
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_admin_ai_usage_summary(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_admin_ai_usage_summary(text) TO authenticated, service_role;

COMMIT;

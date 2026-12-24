-- ============================================================================
-- Security Hardening (2026-12-25):
-- Revoke PUBLIC / anon / authenticated execute privileges on internal
-- SECURITY DEFINER helper functions so only service_role (and internal SQL
-- callers) can execute them.
-- ============================================================================

-- 1. Linked collection job cancellation helper (used by process-refund & SQL triggers)
REVOKE ALL ON FUNCTION public.cancel_order_collection_jobs_internal(uuid, uuid, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_order_collection_jobs_internal(uuid, uuid, text)
  TO service_role;

-- 2. Legacy guest patient phone lookup/create RPC (unused by client)
REVOKE ALL ON FUNCTION public.get_or_create_guest_patient(text, text, text, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_or_create_guest_patient(text, text, text, text)
  TO service_role;

-- 3. AI rate limit, budget & FAQ cache RPCs (Edge Function service_role only)
REVOKE ALL ON FUNCTION public.ai_check_and_consume_rate_limit(text, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ai_check_and_consume_rate_limit(text, text)
  TO service_role;

REVOKE ALL ON FUNCTION public.ai_reserve_budget(text, text, numeric, text, integer)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ai_reserve_budget(text, text, numeric, text, integer)
  TO service_role;

REVOKE ALL ON FUNCTION public.ai_finalize_usage(
  text, date, text, text, text, numeric, numeric, text, text, text,
  integer, integer, integer, integer, integer, boolean, text, integer, text
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ai_finalize_usage(
  text, date, text, text, text, numeric, numeric, text, text, text,
  integer, integer, integer, integer, integer, boolean, text, integer, text
) TO service_role;

REVOKE ALL ON FUNCTION public.ai_get_faq_cache(text, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ai_get_faq_cache(text, text)
  TO service_role;

REVOKE ALL ON FUNCTION public.ai_set_faq_cache(text, text, text, jsonb, integer)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ai_set_faq_cache(text, text, text, jsonb, integer)
  TO service_role;

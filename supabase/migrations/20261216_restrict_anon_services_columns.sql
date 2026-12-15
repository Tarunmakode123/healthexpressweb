-- ============================================================================
-- HealthExpress — Phase 2B Database Security Hardening Migration (NOT EXECUTED)
-- Migration: 20261216_restrict_anon_services_columns.sql
--
-- Purpose:
--   Prevent public (anon) REST API callers from reading internal service columns:
--     - b2b_price
--     - universal_service_code
--     - internal_lab_label
--
-- Impact on Existing Functionality:
--   - Public catalog (src/services/catalogService.js) explicitly selects only
--     PUBLIC_SERVICE_COLUMNS, so it continues working with zero changes.
--   - AI Chatbot Edge Function (supabase/functions/ai-chat/index.ts) uses anon
--     with PUBLIC_SERVICE_COLUMNS, so it continues working with zero changes.
--   - Admin Panel (src/services/adminService.js) runs as an authenticated admin
--     user (check_is_admin() = true); authenticated privileges are preserved.
-- ============================================================================

BEGIN;

REVOKE SELECT ON TABLE public.services FROM anon;

GRANT SELECT (
  id,
  slug,
  service_code,
  service_name,
  category_id,
  category_name,
  subcategory,
  provider,
  description,
  overview,
  what_does_it_check,
  why_it_is_done,
  what_results_tell,
  important_info,
  mrp,
  selling_price,
  discount_percentage,
  turnaround_time,
  patient_preparation,
  specimen_type,
  home_collection_available,
  home_collection_note,
  centre_visit_required,
  parameters,
  parameters_count,
  service_type,
  source,
  active,
  created_at,
  updated_at
) ON TABLE public.services TO anon;

COMMIT;

-- ============================================================================
-- Verification Query (Run after executing migration)
-- ============================================================================
-- SELECT
--   col.column_name,
--   has_column_privilege('anon', 'public.services', col.column_name, 'SELECT') AS anon_can_select,
--   has_column_privilege('authenticated', 'public.services', col.column_name, 'SELECT') AS auth_can_select
-- FROM (
--   VALUES ('service_name'), ('selling_price'), ('b2b_price'), ('universal_service_code'), ('internal_lab_label')
-- ) AS col(column_name);
--
-- Rollback (if needed):
-- GRANT SELECT ON TABLE public.services TO anon;

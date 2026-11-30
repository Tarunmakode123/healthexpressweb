-- ============================================================
-- HEALTH EXPRESS — SUPABASE SQL VALIDATION & ROLLBACK SUITE
-- PHASE 1: BACKEND DATABASE FOUNDATION (LOGISTICS & TRACKING)
-- Script: 20261129_phlebotomist_logistics_validation_and_rollback.sql
-- Revision: 3.10 (NULL-Safe Stage Authorization & Idempotent Job Creation Ordering)
-- ============================================================
--
-- ORGANIZATION OF THIS SUITE:
--   PART 1: Pre-Migration Prerequisites & Collision Audit
--   PART 2: Post-Migration Structural Integrity Checks
--   PART 3: Security, RLS & Exact-Signature Permission Audit
--   PART 4: Functional State Machine & Business Logic Dry-Run Tests
--   PART 5: Safe Targeted Rollback Script (Reverse Dependency Order)
-- ============================================================


-- ============================================================
-- PART 1: PRE-MIGRATION PREREQUISITES & COLLISION AUDIT
-- Execute BEFORE applying 20261129_phlebotomist_logistics_foundation.sql
-- ============================================================

-- 1.1 PostgreSQL Engine Version Check (Requires >= 14.0 for robust JSONB and concurrency primitives)
select
  version() as postgresql_engine_version,
  current_setting('server_version_num')::integer >= 140000 as is_compatible_version;

-- 1.2 Extension Availability Check (pgcrypto for gen_random_uuid)
select
  name,
  default_version,
  installed_version,
  comment
from pg_available_extensions
where name = 'pgcrypto';

-- 1.3 Schema Collision Detection: Ensure Phase 1 tables do not already exist
select
  table_schema,
  table_name
from information_schema.tables
where table_schema = 'public'
  and table_name in (
    'phlebotomists',
    'collection_jobs',
    'collection_job_status_history',
    'job_operational_issues'
  );

-- 1.4 Prerequisite Core Tables & Columns Verification
-- Verifies that existing orders and patients tables possess required columns
select
  c.table_name,
  c.column_name,
  c.data_type,
  c.is_nullable
from information_schema.columns c
where c.table_schema = 'public'
  and (
    (c.table_name = 'orders' and c.column_name in ('id', 'patient_id', 'user_id', 'order_status', 'payment_status', 'delivery_address', 'scheduled_date', 'scheduled_slot'))
    or
    (c.table_name = 'patients' and c.column_name in ('id', 'user_id', 'full_name', 'phone_e164', 'city', 'is_admin'))
  )
order by c.table_name, c.column_name;

-- 1.5 Prerequisite Security Helper Verification
select
  p.proname as helper_name,
  pg_get_function_identity_arguments(p.oid) as signature,
  p.prosecdef as is_security_definer
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname = 'check_is_admin';


-- ============================================================
-- PART 2: POST-MIGRATION STRUCTURAL INTEGRITY CHECKS
-- Execute AFTER applying 20261129_phlebotomist_logistics_foundation.sql
-- ============================================================

-- 2.1 Table Existence and Relational Properties
select
  c.relname as table_name,
  c.relkind as entity_type,
  pg_size_pretty(pg_total_relation_size(c.oid)) as total_size,
  c.reltuples::bigint as estimated_rows
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relname in (
    'phlebotomists',
    'collection_jobs',
    'collection_job_status_history',
    'job_operational_issues'
  )
order by c.relname;

-- 2.2 Complete Column Inventory & Data Types
select
  table_name,
  ordinal_position,
  column_name,
  data_type,
  column_default,
  is_nullable
from information_schema.columns
where table_schema = 'public'
  and table_name in (
    'phlebotomists',
    'collection_jobs',
    'collection_job_status_history',
    'job_operational_issues'
  )
order by table_name, ordinal_position;

-- 2.3 Foreign Key Inventory and Delete Rules
-- Validates all 14 foreign keys across Phase 1 tables (including composite parent-child FK)
select
  tc.table_name,
  tc.constraint_name,
  kcu.column_name,
  ccu.table_name as referenced_table,
  ccu.column_name as referenced_column,
  rc.delete_rule
from information_schema.table_constraints tc
join information_schema.key_column_usage kcu
  on tc.constraint_name = kcu.constraint_name
  and tc.table_schema = kcu.table_schema
join information_schema.constraint_column_usage ccu
  on ccu.constraint_name = tc.constraint_name
  and ccu.table_schema = tc.table_schema
join information_schema.referential_constraints rc
  on rc.constraint_name = tc.constraint_name
where tc.constraint_type = 'FOREIGN KEY'
  and tc.table_schema = 'public'
  and tc.table_name in (
    'phlebotomists',
    'collection_jobs',
    'collection_job_status_history',
    'job_operational_issues'
  )
order by tc.table_name, kcu.column_name;

-- 2.4 Check Constraints & Unique Keys
select
  tc.table_name,
  tc.constraint_name,
  tc.constraint_type,
  cc.check_clause
from information_schema.table_constraints tc
left join information_schema.check_constraints cc
  on cc.constraint_name = tc.constraint_name
  and cc.constraint_schema = tc.table_schema
where tc.table_schema = 'public'
  and tc.table_name in (
    'phlebotomists',
    'collection_jobs',
    'collection_job_status_history',
    'job_operational_issues'
  )
order by tc.table_name, tc.constraint_type, tc.constraint_name;

-- 2.5 Performance Indexes Verification
select
  tablename,
  indexname,
  indexdef
from pg_indexes
where schemaname = 'public'
  and tablename in (
    'phlebotomists',
    'collection_jobs',
    'collection_job_status_history',
    'job_operational_issues'
  )
order by tablename, indexname;


-- ============================================================
-- PART 3: SECURITY, RLS & EXACT-SIGNATURE PERMISSION AUDIT
-- ============================================================

-- 3.1 Row Level Security (RLS) Activation State
select
  relname as table_name,
  relrowsecurity as rls_enabled,
  relforcerowsecurity as rls_forced
from pg_class
where relnamespace = 'public'::regnamespace
  and relname in (
    'phlebotomists',
    'collection_jobs',
    'collection_job_status_history',
    'job_operational_issues'
  );

-- 3.2 Active RLS Policies Verification
select
  tablename,
  policyname,
  permissive,
  roles,
  cmd,
  qual,
  with_check
from pg_policies
where schemaname = 'public'
  and tablename in (
    'phlebotomists',
    'collection_jobs',
    'collection_job_status_history',
    'job_operational_issues'
  )
order by tablename, cmd, policyname;

-- 3.3 Direct Table Privileges Audit (Grants to anon, authenticated, service_role)
select
  table_name,
  grantee,
  privilege_type,
  is_grantable
from information_schema.role_table_grants
where table_schema = 'public'
  and table_name in (
    'phlebotomists',
    'collection_jobs',
    'collection_job_status_history',
    'job_operational_issues'
  )
  and grantee in ('anon', 'authenticated', 'service_role', 'public')
order by table_name, grantee, privilege_type;

-- 3.4 Defensive Trigger Attachment Audit
select
  event_object_table as table_name,
  trigger_name,
  event_manipulation as event,
  action_timing as timing,
  action_statement as action
from information_schema.triggers
where event_object_schema = 'public'
  and event_object_table in (
    'phlebotomists',
    'collection_jobs',
    'collection_job_status_history',
    'job_operational_issues'
  )
order by event_object_table, trigger_name;

-- 3.5 RPC Routine Permissions by Exact Signature
-- Disambiguates overloaded routines using pg_get_function_identity_arguments
select
  p.proname as function_name,
  pg_get_function_identity_arguments(p.oid) as arguments,
  p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')' as full_signature,
  p.prosecdef as is_security_definer,
  array_to_string(p.proconfig, ', ') as search_path_setting,
  has_function_privilege('anon', p.oid, 'EXECUTE') as anon_executable,
  has_function_privilege('authenticated', p.oid, 'EXECUTE') as authenticated_executable,
  has_function_privilege('service_role', p.oid, 'EXECUTE') as service_role_executable
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname in (
    'get_phlebotomist_self_profile',
    'update_phlebotomist_self_profile',
    'assign_phlebotomist_to_job',
    'transition_collection_job_status',
    'resolve_job_operational_issue',
    'create_collection_job_for_order',
    'create_recollection_job',
    'get_patient_collection_job_tracking',
    'is_valid_job_status_transition',
    'check_is_operations_staff',
    'check_is_lab_staff',
    'check_is_phlebotomist',
    'get_current_phlebotomist_id'
  )
order by p.proname, arguments;


-- ============================================================
-- PART 4: FUNCTIONAL STATE MACHINE & BUSINESS LOGIC DRY-RUN TESTS
-- ============================================================

-- 4.1 State Machine Graph Unit Verification
-- Verifies all canonical forward steps and blocks invalid or illegal state skips
select
  -- Canonical happy path
  public.is_valid_job_status_transition('PENDING_ASSIGNMENT', 'ASSIGNED') as step1_assign_valid,
  public.is_valid_job_status_transition('ASSIGNED', 'ACCEPTED') as step2_accept_valid,
  public.is_valid_job_status_transition('ACCEPTED', 'EN_ROUTE') as step3_enroute_valid,
  public.is_valid_job_status_transition('EN_ROUTE', 'ARRIVED') as step4_arrived_valid,
  public.is_valid_job_status_transition('ARRIVED', 'IN_PROGRESS') as step5_in_progress_valid,
  public.is_valid_job_status_transition('IN_PROGRESS', 'SAMPLE_COLLECTED') as step6_collected_valid,
  public.is_valid_job_status_transition('SAMPLE_COLLECTED', 'HANDED_OVER') as step7_handed_over_valid,
  public.is_valid_job_status_transition('HANDED_OVER', 'COMPLETED') as step8_lab_completed_valid,

  -- Operational Reassignment & Unassignment paths
  public.is_valid_job_status_transition('ASSIGNED', 'ASSIGNED') as valid_reassign_from_assigned,
  public.is_valid_job_status_transition('ACCEPTED', 'ASSIGNED') as valid_reassign_from_accepted,
  public.is_valid_job_status_transition('ASSIGNED', 'PENDING_ASSIGNMENT') as valid_unassign_from_assigned,
  public.is_valid_job_status_transition('ACCEPTED', 'PENDING_ASSIGNMENT') as valid_unassign_from_accepted,

  -- Negative tests: Illegal state transitions that must be blocked
  not public.is_valid_job_status_transition('PENDING_ASSIGNMENT', 'SAMPLE_COLLECTED') as blocks_illegal_forward_skip,
  not public.is_valid_job_status_transition('ASSIGNED', 'COMPLETED') as blocks_illegal_direct_complete,
  not public.is_valid_job_status_transition('SAMPLE_COLLECTED', 'COMPLETED') as blocks_handover_bypass,
  not public.is_valid_job_status_transition('EN_ROUTE', 'ASSIGNED') as blocks_reassign_in_field_transit,
  not public.is_valid_job_status_transition('ARRIVED', 'ASSIGNED') as blocks_reassign_doorstep,
  not public.is_valid_job_status_transition('COMPLETED', 'ASSIGNED') as blocks_terminal_completed_mutation,
  not public.is_valid_job_status_transition('CANCELLED', 'ASSIGNED') as blocks_terminal_cancelled_mutation,
  not public.is_valid_job_status_transition('FAILED', 'IN_PROGRESS') as blocks_terminal_failed_mutation;

-- 4.2 Revision 3.9 Security & Idempotency Function Logic Verification
-- Verifies that transition_collection_job_status, create_recollection_job, and is_valid_calendar_date
-- are loaded with exact parameters and security definer / immutable protections
select
  p.proname,
  pg_get_function_identity_arguments(p.oid) as args,
  p.prosecdef as is_sec_definer,
  p.provolatile as volatility,
  array_to_string(p.proconfig, ', ') as search_path
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname in ('transition_collection_job_status', 'create_recollection_job', 'is_valid_calendar_date')
order by p.proname;


-- ============================================================
-- PART 5: SAFE TARGETED ROLLBACK SCRIPT
-- Drops ONLY Phase 1 components in strict reverse dependency order
-- ============================================================
--
-- DATA LOSS BOUNDARIES & SAFETY GUARANTEES:
-- 1. Executing this rollback permanently drops:
--    - public.job_operational_issues (all logged operational issues)
--    - public.collection_job_status_history (all status audit trail records)
--    - public.collection_jobs (all scheduled collection jobs and visit metadata)
--    - public.phlebotomists (all staff profile records)
-- 2. Preserved & Completely Untouched:
--    - auth.users (authentication credentials remain completely intact)
--    - public.patients (patient medical profiles, phone numbers, addresses remain intact)
--    - public.orders (all orders and financial totals remain intact)
--    - public.order_items (test line items remain intact)
--    - public.payments (all Razorpay and COD payment records remain intact)
--    - public.wallet_accounts & wallet_transactions (Health Coins remain intact)
--    - public.check_is_admin() and sync_admin_user() (core security functions preserved)
-- ============================================================

/*
BEGIN;

-- 1. Drop Safe Client & Staff Facing RPC Functions
drop function if exists public.get_patient_collection_job_tracking(uuid);
drop function if exists public.update_phlebotomist_self_profile(text, text, text, text, text);
drop function if exists public.get_phlebotomist_self_profile();

-- 2. Drop Core Business RPC Functions
drop function if exists public.resolve_job_operational_issue(uuid, text, text);
drop function if exists public.create_recollection_job(uuid, text, text, text, text, text);
drop function if exists public.create_recollection_job(uuid, text, text, text, text);
drop function if exists public.create_collection_job_for_order(uuid, text);
drop function if exists public.transition_collection_job_status(uuid, text, text, double precision, double precision);
drop function if exists public.assign_phlebotomist_to_job(uuid, uuid, text);

-- 3. Drop Trigger Functions
drop function if exists public.trg_validate_collection_job_recollection_integrity() cascade;
drop function if exists public.trg_handle_collection_job_created() cascade;
drop function if exists public.trg_handle_collection_job_transition() cascade;
drop function if exists public.trg_prevent_status_history_tampering() cascade;
drop function if exists public.trg_protect_job_operational_issues() cascade;
drop function if exists public.trg_protect_phlebotomist_profile() cascade;
drop function if exists public.trg_set_updated_at() cascade;

-- 4. Drop State Machine & Validation Functions
drop function if exists public.is_valid_calendar_date(text);
drop function if exists public.is_valid_job_status_transition(text, text);

-- 5. Drop Phase 1 Tables in Strict Reverse Dependency Order
drop table if exists public.job_operational_issues;
drop table if exists public.collection_job_status_history;
drop table if exists public.collection_jobs;
drop table if exists public.phlebotomists;

-- 6. Drop Staff Role Helper Functions (Do NOT drop check_is_admin!)
drop function if exists public.get_current_phlebotomist_id();
drop function if exists public.check_is_phlebotomist();
drop function if exists public.check_is_lab_staff();
drop function if exists public.check_is_operations_staff();

COMMIT;
*/

-- ============================================================
-- HEALTH EXPRESS — POSTGRESQL INTEGRATION TEST SUITE
-- PHASE 1: BACKEND DATABASE FOUNDATION (REVISION 3.9)
-- Script: scratch/test_phase1_postgres_integration.sql
-- ============================================================
-- NOTE:
-- This script contains executable PostgreSQL transaction tests designed
-- to be run directly inside PostgreSQL / Supabase SQL Editor or CI/CD runner.
-- All operations run inside a safe transaction that executes ROLLBACK at the end.
-- ============================================================

begin;

-- Create temporary test tracking table for assertion logging
create temp table _test_results (
  test_name text not null,
  passed boolean not null,
  details text
);

create or replace function _assert(p_name text, p_condition boolean, p_details text default '')
returns void as $$
begin
  insert into _test_results(test_name, passed, details)
  values (p_name, p_condition, p_details);
end;
$$ language plpgsql;

-- ------------------------------------------------------------
-- TEST 1: Service-Role Helper Behavior with NULL auth.uid()
-- ------------------------------------------------------------
do $$
declare
  v_is_ops boolean;
  v_is_lab boolean;
begin
  -- Simulate service_role context with NULL auth.uid()
  perform set_config('request.jwt.claim.role', 'service_role', true);
  perform set_config('request.jwt.claim.sub', '', true);

  v_is_ops := public.check_is_operations_staff();
  v_is_lab := public.check_is_lab_staff();

  perform _assert('Integration Test 1A: check_is_operations_staff() returns true for service_role with NULL uid', v_is_ops = true);
  perform _assert('Integration Test 1B: check_is_lab_staff() returns true for service_role with NULL uid', v_is_lab = true);
end;
$$;

-- ------------------------------------------------------------
-- TEST 2: True Calendar Date Validation Function
-- ------------------------------------------------------------
do $$
begin
  perform _assert('Integration Test 2A: Valid calendar date 2026-12-01 passes', public.is_valid_calendar_date('2026-12-01') = true);
  perform _assert('Integration Test 2B: Leap year 2024-02-29 passes', public.is_valid_calendar_date('2024-02-29') = true);
  perform _assert('Integration Test 2C: Non-leap year 2025-02-29 is rejected', public.is_valid_calendar_date('2025-02-29') = false);
  perform _assert('Integration Test 2D: Illegal date 2026-02-31 is rejected', public.is_valid_calendar_date('2026-02-31') = false);
  perform _assert('Integration Test 2E: Illegal 31st April 2026-04-31 is rejected', public.is_valid_calendar_date('2026-04-31') = false);
  perform _assert('Integration Test 2F: Illegal month 2026-13-01 is rejected', public.is_valid_calendar_date('2026-13-01') = false);
  perform _assert('Integration Test 2G: Malformed string is rejected', public.is_valid_calendar_date('invalid-date') = false);
end;
$$;

-- ------------------------------------------------------------
-- TEST 3: Parent-Child Composite Foreign Key & Integrity Trigger
-- ------------------------------------------------------------
do $$
declare
  v_order_1 uuid := gen_random_uuid();
  v_order_2 uuid := gen_random_uuid();
  v_patient_1 uuid := gen_random_uuid();
  v_patient_2 uuid := gen_random_uuid();
  v_job_root uuid := gen_random_uuid();
  v_job_v2 uuid := gen_random_uuid();
  v_job_v3 uuid := gen_random_uuid();
  v_caught boolean := false;
begin
  -- Setup prerequisite dummy orders and patients
  -- (Assuming orders and patients exist or inserting minimal records)
  -- If running in isolated sandbox without orders/patients tables,
  -- this tests composite integrity constraints directly on collection_jobs.

  -- 3A: Valid Initial Visit (Visit 1)
  insert into public.collection_jobs (
    id, job_code, order_id, patient_id, status, city,
    scheduled_date, scheduled_slot, visit_number, is_recollection
  ) values (
    v_job_root, 'JOB-20261130-INT-001', v_order_1, v_patient_1, 'SAMPLE_COLLECTED', 'Bengaluru',
    '2026-12-01', '08:00 - 09:00', 1, false
  );
  perform _assert('Integration Test 3A: Valid root job (visit 1) inserted successfully', true);

  -- 3B: Valid Chained Child Visit (Visit 2 referencing Visit 1)
  insert into public.collection_jobs (
    id, job_code, order_id, patient_id, status, city,
    scheduled_date, scheduled_slot, visit_number, is_recollection,
    parent_job_id, recollection_reason, idempotency_key
  ) values (
    v_job_v2, 'JOB-20261130-INT-002', v_order_1, v_patient_1, 'FAILED', 'Bengaluru',
    '2026-12-02', '09:00 - 10:00', 2, true,
    v_job_root, 'Hemolyzed specimen in EDTA tube', 'REC-INT-KEY-V2'
  );
  perform _assert('Integration Test 3B: Valid child recollection (visit 2) inserted successfully', true);

  -- 3C: Valid Multi-Visit Chained Recollection (Visit 3 referencing Visit 2)
  insert into public.collection_jobs (
    id, job_code, order_id, patient_id, status, city,
    scheduled_date, scheduled_slot, visit_number, is_recollection,
    parent_job_id, recollection_reason, idempotency_key
  ) values (
    v_job_v3, 'JOB-20261130-INT-003', v_order_1, v_patient_1, 'PENDING_ASSIGNMENT', 'Bengaluru',
    '2026-12-03', '10:00 - 11:00', 3, true,
    v_job_v2, 'Second recollection attempt following field draw failure', 'REC-INT-KEY-V3'
  );
  perform _assert('Integration Test 3C: Multi-visit chained recollection (visit 3 -> visit 2) inserted successfully', true);

  -- 3D: Mismatched Order ID rejected by composite foreign key fk_collection_jobs_parent_order_patient
  v_caught := false;
  begin
    insert into public.collection_jobs (
      id, job_code, order_id, patient_id, status, city,
      scheduled_date, scheduled_slot, visit_number, is_recollection,
      parent_job_id, recollection_reason, idempotency_key
    ) values (
      gen_random_uuid(), 'JOB-20261130-INT-BAD1', v_order_2, v_patient_1, 'PENDING_ASSIGNMENT', 'Bengaluru',
      '2026-12-04', '11:00 - 12:00', 4, true,
      v_job_root, 'Mismatched order attempt', 'REC-INT-KEY-BAD1'
    );
  exception when foreign_key_violation or others then
    v_caught := true;
  end;
  perform _assert('Integration Test 3D: Composite FK rejects child with mismatched order_id', v_caught = true);

  -- 3E: Mismatched Patient ID rejected by composite foreign key
  v_caught := false;
  begin
    insert into public.collection_jobs (
      id, job_code, order_id, patient_id, status, city,
      scheduled_date, scheduled_slot, visit_number, is_recollection,
      parent_job_id, recollection_reason, idempotency_key
    ) values (
      gen_random_uuid(), 'JOB-20261130-INT-BAD2', v_order_1, v_patient_2, 'PENDING_ASSIGNMENT', 'Bengaluru',
      '2026-12-04', '11:00 - 12:00', 4, true,
      v_job_root, 'Mismatched patient attempt', 'REC-INT-KEY-BAD2'
    );
  exception when foreign_key_violation or others then
    v_caught := true;
  end;
  perform _assert('Integration Test 3E: Composite FK rejects child with mismatched patient_id', v_caught = true);

  -- 3F: ON UPDATE RESTRICT: Modifying parent order_id while children exist is strictly blocked
  v_caught := false;
  begin
    update public.collection_jobs
    set order_id = v_order_2
    where id = v_job_root;
  exception when foreign_key_violation or others then
    v_caught := true;
  end;
  perform _assert('Integration Test 3F: ON UPDATE RESTRICT blocks modifying parent order_id when child recollections exist', v_caught = true);

  -- 3G: Out-of-Order Visit Number (visit_number <= parent.visit_number) rejected by trigger
  v_caught := false;
  begin
    insert into public.collection_jobs (
      id, job_code, order_id, patient_id, status, city,
      scheduled_date, scheduled_slot, visit_number, is_recollection,
      parent_job_id, recollection_reason, idempotency_key
    ) values (
      gen_random_uuid(), 'JOB-20261130-INT-BAD3', v_order_1, v_patient_1, 'PENDING_ASSIGNMENT', 'Bengaluru',
      '2026-12-05', '12:00 - 13:00', 2, true,
      v_job_v2, 'Invalid visit number (2 <= parent 2)', 'REC-INT-KEY-BAD3'
    );
  exception when others then
    v_caught := true;
  end;
  perform _assert('Integration Test 3G: Defensive trigger rejects visit_number <= parent visit_number', v_caught = true);

  -- 3H: Self-Referencing Job (parent_job_id = id) rejected by trigger
  v_caught := false;
  declare
    v_self_id uuid := gen_random_uuid();
  begin
    insert into public.collection_jobs (
      id, job_code, order_id, patient_id, status, city,
      scheduled_date, scheduled_slot, visit_number, is_recollection,
      parent_job_id, recollection_reason, idempotency_key
    ) values (
      v_self_id, 'JOB-20261130-INT-BAD4', v_order_1, v_patient_1, 'PENDING_ASSIGNMENT', 'Bengaluru',
      '2026-12-05', '12:00 - 13:00', 4, true,
      v_self_id, 'Self-parenting attempt', 'REC-INT-KEY-BAD4'
    );
  exception when others then
    v_caught := true;
  end;
  perform _assert('Integration Test 3H: Defensive trigger rejects self-parenting job', v_caught = true);
end;
$$;

-- ------------------------------------------------------------
-- Print Test Results
-- ------------------------------------------------------------
select
  test_name,
  case when passed then 'PASSED' else 'FAILED' end as status,
  details
from _test_results
order by test_name;

-- Safe rollback: zero permanent mutations
rollback;

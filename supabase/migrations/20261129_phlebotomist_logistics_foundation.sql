-- ============================================================
-- HEALTH EXPRESS — SUPABASE SQL MIGRATION
-- PHASE 1: BACKEND DATABASE FOUNDATION (LOGISTICS & TRACKING)
-- Migration: 20261129_phlebotomist_logistics_foundation.sql
-- Revision: 3.10 (NULL-Safe Stage Authorization & Idempotent Job Creation Ordering)
--
-- Description:
--   1. Parent-Child Concurrency Integrity (Composite Foreign Key & Unique Constraint):
--      - Adds composite UNIQUE constraint uq_collection_jobs_id_order_patient on (id, order_id, patient_id)
--      - Adds composite foreign key fk_collection_jobs_parent_order_patient from
--        child (parent_job_id, order_id, patient_id) to parent (id, order_id, patient_id)
--        with ON DELETE RESTRICT ON UPDATE RESTRICT
--      - Enforces database-engine level referential consistency and prevents concurrent parent alteration
--   2. Explicit Recollection Chain Policy:
--      - Formally supports sequential multi-visit recollection chains (e.g. Visit 1 -> Visit 2 -> Visit 3)
--      - Child visit_number must be strictly greater than parent visit_number (monotonic DAG, zero cycles)
--      - Defensive trigger trg_validate_collection_job_recollection_integrity acquires FOR KEY SHARE on parent
--   3. Patient Data Isolation & Elimination of Column-Level Exposure:
--      - Revokes direct table SELECT on collection_jobs, collection_job_status_history,
--        and job_operational_issues from patient roles
--      - Patient tracking is routed strictly through curated SECURITY DEFINER RPC get_patient_collection_job_tracking()
--   4. Phlebotomist RLS Policy Independence:
--      - Uses public.get_current_phlebotomist_id() SECURITY DEFINER helper across all phlebotomist policies
--   5. Calendar-Valid Scheduled Date Enforcement:
--      - Immutable helper public.is_valid_calendar_date(text) validates genuine Gregorian calendar days
--   6. Service-Role Null-Safety in Staff Helper Functions:
--      - Evaluates auth.role() = 'service_role' before checking auth.uid() is null in staff helpers
--   7. Preserves All Prior Hardening:
--      - Retains Revision 3.7 NULL-safe IS DISTINCT FROM role authorization checks
--      - Retains Revision 3.6 idempotency evaluation ordering and payload consistency
-- ============================================================

-- ============================================================
-- 1. EXTENSIONS & ROLE-CHECK HELPER FUNCTIONS
-- ============================================================

create extension if not exists pgcrypto;

-- Helper: Check if caller is Operations Staff
create or replace function public.check_is_operations_staff()
returns boolean as $$
declare
  v_is_ops boolean := false;
begin
  -- Trusted service role context can always execute operations actions
  if auth.role() = 'service_role' then
    return true;
  end if;

  if auth.uid() is null then
    return false;
  end if;

  if public.check_is_admin() is true then
    return true;
  end if;

  select exists (
    select 1
    from auth.users
    where id = auth.uid()
      and (
        coalesce(raw_app_meta_data->>'role', '') in ('operations', 'dispatcher', 'ops_manager')
        or coalesce(raw_app_meta_data->>'staff_role', '') in ('OPERATIONS', 'DISPATCHER', 'OPS_MANAGER')
      )
  ) into v_is_ops;

  return coalesce(v_is_ops, false);
end;
$$ language plpgsql security definer set search_path = public, pg_temp;

revoke execute on function public.check_is_operations_staff() from public;
grant execute on function public.check_is_operations_staff() to authenticated, service_role;


-- Helper: Check if caller is an active Phlebotomist
create or replace function public.check_is_phlebotomist()
returns boolean as $$
declare
  v_is_phleb boolean := false;
begin
  if auth.uid() is null then
    return false;
  end if;

  select exists (
    select 1
    from public.phlebotomists
    where user_id = auth.uid()
      and is_active = true
  ) into v_is_phleb;

  return coalesce(v_is_phleb, false);
end;
$$ language plpgsql security definer set search_path = public, pg_temp;

revoke execute on function public.check_is_phlebotomist() from public;
grant execute on function public.check_is_phlebotomist() to authenticated, service_role;


-- Helper: Retrieve current phlebotomist ID for authenticated caller
create or replace function public.get_current_phlebotomist_id()
returns uuid as $$
declare
  v_phleb_id uuid;
begin
  if auth.uid() is null then
    return null;
  end if;

  select id into v_phleb_id
  from public.phlebotomists
  where user_id = auth.uid()
    and is_active = true
  limit 1;

  return v_phleb_id;
end;
$$ language plpgsql stable security definer set search_path = public, pg_temp;

revoke execute on function public.get_current_phlebotomist_id() from public;
grant execute on function public.get_current_phlebotomist_id() to authenticated, service_role;


-- Helper: Check if caller is Laboratory Staff
create or replace function public.check_is_lab_staff()
returns boolean as $$
declare
  v_is_lab boolean := false;
begin
  -- Trusted service role context can always execute laboratory actions
  if auth.role() = 'service_role' then
    return true;
  end if;

  if auth.uid() is null then
    return false;
  end if;

  select exists (
    select 1
    from auth.users
    where id = auth.uid()
      and (
        coalesce(raw_app_meta_data->>'role', '') in ('lab_staff', 'lab_technician', 'pathologist', 'laboratory')
        or coalesce(raw_app_meta_data->>'staff_role', '') in ('LAB_STAFF', 'LAB_TECHNICIAN', 'PATHOLOGIST', 'LABORATORY')
      )
  ) into v_is_lab;

  return coalesce(v_is_lab, false);
end;
$$ language plpgsql security definer set search_path = public, pg_temp;

revoke execute on function public.check_is_lab_staff() from public;
grant execute on function public.check_is_lab_staff() to authenticated, service_role;


-- Helper: Validate calendar date in ISO 8601 YYYY-MM-DD format
-- Validates genuine Gregorian calendar days (rejecting invalid dates like 2026-02-31)
create or replace function public.is_valid_calendar_date(p_date text)
returns boolean as $$
declare
  v_date date;
begin
  if p_date is null or p_date !~ '^[0-9]{4}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$' then
    return false;
  end if;

  begin
    v_date := p_date::date;
    return true;
  exception when others then
    return false;
  end;
end;
$$ language plpgsql immutable set search_path = public, pg_temp;

revoke execute on function public.is_valid_calendar_date(text) from public;
grant execute on function public.is_valid_calendar_date(text) to authenticated, anon, service_role;


-- ============================================================
-- 2. STATUS TRANSITION GRAPH VALIDATOR
-- Enforces allowed transitions across the collection job lifecycle
-- ============================================================

create or replace function public.is_valid_job_status_transition(
  p_current_status text,
  p_new_status text
) returns boolean as $$
begin
  if p_current_status = p_new_status then
    return true;
  end if;

  case p_current_status
    when 'PENDING_ASSIGNMENT' then
      return p_new_status in ('ASSIGNED', 'CANCELLED');

    when 'ASSIGNED' then
      -- Allows acceptance, unassignment back to pending, direct reassignment, reschedule, or cancel
      return p_new_status in ('ACCEPTED', 'PENDING_ASSIGNMENT', 'ASSIGNED', 'RESCHEDULED', 'CANCELLED');

    when 'ACCEPTED' then
      -- Allows journey start, operational reassignment, unassignment back to pending, reschedule, or cancel
      return p_new_status in ('EN_ROUTE', 'ASSIGNED', 'PENDING_ASSIGNMENT', 'RESCHEDULED', 'CANCELLED');

    when 'EN_ROUTE' then
      return p_new_status in ('ARRIVED', 'FAILED', 'CANCELLED');

    when 'ARRIVED' then
      return p_new_status in ('IN_PROGRESS', 'FAILED', 'CANCELLED');

    when 'IN_PROGRESS' then
      return p_new_status in ('SAMPLE_COLLECTED', 'FAILED');

    when 'SAMPLE_COLLECTED' then
      return p_new_status in ('HANDED_OVER', 'FAILED');

    when 'HANDED_OVER' then
      return p_new_status in ('COMPLETED', 'FAILED');

    -- Terminal states: No forward transitions permitted
    when 'COMPLETED' then
      return false;

    when 'CANCELLED' then
      return false;

    when 'FAILED' then
      return false;

    when 'RESCHEDULED' then
      return p_new_status in ('PENDING_ASSIGNMENT', 'ASSIGNED', 'CANCELLED');

    else
      return false;
  end case;
end;
$$ language plpgsql immutable set search_path = public, pg_temp;

revoke execute on function public.is_valid_job_status_transition(text, text) from public;
grant execute on function public.is_valid_job_status_transition(text, text) to authenticated, anon, service_role;


-- ============================================================
-- 3. TABLE: public.phlebotomists
-- Phlebotomist profiles with defensive field-level escalation protection
-- ============================================================

create table if not exists public.phlebotomists (
  id uuid default gen_random_uuid() primary key,
  user_id uuid not null unique references auth.users(id) on delete restrict,
  employee_code text not null unique check (employee_code ~ '^PH-[A-Z0-9]{3,10}$'),
  full_name text not null check (char_length(trim(full_name)) >= 2),
  phone text not null check (phone ~ '^\+?[0-9]{10,15}$'),
  email text not null check (email ~* '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$'),
  vehicle_type text not null default 'TWO_WHEELER' check (vehicle_type in ('TWO_WHEELER', 'FOUR_WHEELER', 'BICYCLE', 'PUBLIC_TRANSIT', 'OTHER')),
  vehicle_number text null,
  is_active boolean not null default true,
  availability_status text not null default 'AVAILABLE' check (availability_status in ('AVAILABLE', 'BUSY', 'ON_BREAK', 'OFF_DUTY', 'ON_LEAVE')),
  max_active_jobs integer not null default 5 check (max_active_jobs between 1 and 20),
  active_city text not null check (char_length(trim(active_city)) >= 2),
  service_zones text[] not null default '{}',
  notes text null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_phlebotomists_user_id on public.phlebotomists(user_id);
create index if not exists idx_phlebotomists_employee_code on public.phlebotomists(employee_code);
create index if not exists idx_phlebotomists_city_status on public.phlebotomists(active_city, is_active, availability_status);

comment on table public.phlebotomists is 'Verified phlebotomist staff profiles with strict field-level escalation protection.';
comment on column public.phlebotomists.notes is 'Internal administrative notes restricted to Admins and Operations staff.';


-- ============================================================
-- 4. TABLE: public.collection_jobs
-- Collection jobs representing individual home sample collection visits
-- ============================================================

create table if not exists public.collection_jobs (
  id uuid default gen_random_uuid() primary key,
  job_code text not null unique check (job_code ~ '^JOB-[0-9]{8}-[A-Z0-9-]+$'),
  order_id uuid not null references public.orders(id) on delete restrict,
  patient_id uuid not null references public.patients(id) on delete restrict,
  phlebotomist_id uuid null references public.phlebotomists(id) on delete set null,
  status text not null default 'PENDING_ASSIGNMENT' check (
    status in (
      'PENDING_ASSIGNMENT',
      'ASSIGNED',
      'ACCEPTED',
      'EN_ROUTE',
      'ARRIVED',
      'IN_PROGRESS',
      'SAMPLE_COLLECTED',
      'HANDED_OVER',
      'COMPLETED',
      'FAILED',
      'CANCELLED',
      'RESCHEDULED'
    )
  ),
  priority text not null default 'NORMAL' check (
    priority in ('LOW', 'NORMAL', 'HIGH', 'URGENT', 'VIP', 'RECOLLECTION')
  ),
  city text not null check (char_length(trim(city)) >= 2),
  scheduled_date text not null check (public.is_valid_calendar_date(scheduled_date)),
  scheduled_slot text not null check (char_length(trim(scheduled_slot)) >= 3),
  visit_number integer not null default 1 check (visit_number >= 1),
  is_recollection boolean not null default false,
  parent_job_id uuid null references public.collection_jobs(id) on delete restrict,
  recollection_reason text null,
  idempotency_key text null unique,
  reassigned_from_id uuid null references public.phlebotomists(id) on delete set null,
  reassignment_count integer not null default 0 check (reassignment_count >= 0),

  -- State Milestone Timestamps
  assigned_at timestamptz null,
  assigned_by uuid null references auth.users(id) on delete set null,
  accepted_at timestamptz null,
  en_route_at timestamptz null,
  arrived_at timestamptz null,
  collected_at timestamptz null,
  handed_over_at timestamptz null,
  completed_at timestamptz null,
  cancelled_at timestamptz null,
  cancellation_reason text null,
  cancelled_by uuid null references auth.users(id) on delete set null,

  special_instructions text null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint uq_collection_job_order_visit unique (order_id, visit_number),
  constraint uq_collection_jobs_id_order_patient unique (id, order_id, patient_id),
  constraint fk_collection_jobs_parent_order_patient foreign key (parent_job_id, order_id, patient_id)
    references public.collection_jobs(id, order_id, patient_id)
    on delete restrict
    on update restrict,
  constraint chk_recollection_integrity check (
    (is_recollection is false and parent_job_id is null) or
    (is_recollection is true and parent_job_id is not null and visit_number > 1)
  )
);

create index if not exists idx_collection_jobs_order_id on public.collection_jobs(order_id);
create index if not exists idx_collection_jobs_patient_id on public.collection_jobs(patient_id);
create index if not exists idx_collection_jobs_phlebotomist_id on public.collection_jobs(phlebotomist_id);
create index if not exists idx_collection_jobs_status_sched on public.collection_jobs(status, scheduled_date);
create index if not exists idx_collection_jobs_parent_job on public.collection_jobs(parent_job_id);
create index if not exists idx_collection_jobs_city on public.collection_jobs(city);

comment on table public.collection_jobs is 'Scheduled collection jobs supporting multi-visit recollections and field tracking.';
comment on column public.collection_jobs.idempotency_key is 'Client-supplied unique idempotency key with database-level UNIQUE constraint for safely retrying recollection dispatches.';
comment on column public.collection_jobs.handed_over_at is 'Milestone timestamp recorded when phlebotomist hands samples over to laboratory/courier.';
comment on column public.collection_jobs.completed_at is 'Terminal business milestone recorded when laboratory accessioning confirms sample receipt.';


-- ============================================================
-- 5. TABLE: public.collection_job_status_history
-- Append-only, tamper-proof audit trail for all collection job status changes
-- ============================================================

create table if not exists public.collection_job_status_history (
  id uuid default gen_random_uuid() primary key,
  job_id uuid not null references public.collection_jobs(id) on delete restrict,
  previous_status text null,
  new_status text not null,
  actor_id uuid null references auth.users(id) on delete set null,
  actor_role text not null check (
    actor_role in ('ADMIN', 'OPERATIONS', 'PHLEBOTOMIST', 'PATIENT', 'LAB_STAFF', 'SYSTEM')
  ),
  latitude double precision null check (latitude between -90 and 90),
  longitude double precision null check (longitude between -180 and 180),
  remarks text null,
  created_at timestamptz not null default now()
);

create index if not exists idx_job_status_history_job_id on public.collection_job_status_history(job_id);
create index if not exists idx_job_status_history_actor on public.collection_job_status_history(actor_id);
create index if not exists idx_job_status_history_created_at on public.collection_job_status_history(created_at desc);

comment on table public.collection_job_status_history is 'Append-only immutable audit trail for collection job state transitions.';


-- ============================================================
-- 6. TABLE: public.job_operational_issues
-- Field and clinical exceptions reported during the collection lifecycle
-- ============================================================

create table if not exists public.job_operational_issues (
  id uuid default gen_random_uuid() primary key,
  job_id uuid not null references public.collection_jobs(id) on delete restrict,
  issue_type text not null check (
    issue_type in (
      'PATIENT_UNAVAILABLE',
      'INCORRECT_ADDRESS',
      'PATIENT_REFUSED',
      'DIFFICULT_VEIN',
      'SAMPLE_HEMOLYZED',
      'EQUIPMENT_MALFUNCTION',
      'TRAFFIC_DELAY',
      'WEATHER_DELAY',
      'PAYMENT_DISPUTE',
      'SAFETY_CONCERN',
      'OTHER'
    )
  ),
  description text not null check (char_length(trim(description)) >= 5),
  reported_by uuid not null references auth.users(id) on delete restrict,
  reported_role text not null check (
    reported_role in ('PHLEBOTOMIST', 'OPERATIONS', 'LAB_STAFF', 'ADMIN')
  ),
  resolution_status text not null default 'OPEN' check (
    resolution_status in ('OPEN', 'INVESTIGATING', 'RESOLVED', 'DISMISSED')
  ),
  resolution_notes text null,
  resolved_by uuid null references auth.users(id) on delete set null,
  resolved_at timestamptz null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_job_issues_job_id on public.job_operational_issues(job_id);
create index if not exists idx_job_issues_status on public.job_operational_issues(resolution_status);
create index if not exists idx_job_issues_reported_by on public.job_operational_issues(reported_by);

comment on table public.job_operational_issues is 'Operational exceptions and clinical issues logged against collection jobs.';


-- ============================================================
-- 7. DEFENSIVE DATABASE TRIGGERS
-- ============================================================

-- A. Generic updated_at timestamp synchronizer
create or replace function public.trg_set_updated_at()
returns trigger as $$
begin
  new.updated_at := now();
  return new;
end;
$$ language plpgsql set search_path = public, pg_temp;

drop trigger if exists trg_phlebotomists_updated_at on public.phlebotomists;
create trigger trg_phlebotomists_updated_at
  before update on public.phlebotomists
  for each row execute function public.trg_set_updated_at();

drop trigger if exists trg_collection_jobs_updated_at on public.collection_jobs;
create trigger trg_collection_jobs_updated_at
  before update on public.collection_jobs
  for each row execute function public.trg_set_updated_at();

drop trigger if exists trg_job_operational_issues_updated_at on public.job_operational_issues;
create trigger trg_job_operational_issues_updated_at
  before update on public.job_operational_issues
  for each row execute function public.trg_set_updated_at();

revoke execute on function public.trg_set_updated_at() from public;
grant execute on function public.trg_set_updated_at() to authenticated, service_role;


-- B. Defensive trigger: Protect phlebotomist profile fields against unauthorized escalation
create or replace function public.trg_protect_phlebotomist_profile()
returns trigger as $$
declare
  v_is_admin boolean := false;
  v_is_ops boolean := false;
begin
  v_is_admin := public.check_is_admin();
  v_is_ops := public.check_is_operations_staff();

  if v_is_admin is true or v_is_ops is true or auth.role() = 'service_role' then
    return new;
  end if;

  -- Caller is a phlebotomist updating their own profile
  -- Block any modification to protected administrative fields
  if (old.id is distinct from new.id) or
     (old.user_id is distinct from new.user_id) or
     (old.employee_code is distinct from new.employee_code) or
     (old.full_name is distinct from new.full_name) or
     (old.is_active is distinct from new.is_active) or
     (old.max_active_jobs is distinct from new.max_active_jobs) or
     (old.active_city is distinct from new.active_city) or
     (old.service_zones is distinct from new.service_zones) or
     (old.notes is distinct from new.notes) or
     (old.created_at is distinct from new.created_at) then
    raise exception 'Unauthorized: Phlebotomists may only update contact information (phone, email), vehicle details, and availability status.';
  end if;

  return new;
end;
$$ language plpgsql security definer set search_path = public, pg_temp;

drop trigger if exists trg_protect_phlebotomist_profile on public.phlebotomists;
create trigger trg_protect_phlebotomist_profile
  before update on public.phlebotomists
  for each row execute function public.trg_protect_phlebotomist_profile();

revoke execute on function public.trg_protect_phlebotomist_profile() from public;
grant execute on function public.trg_protect_phlebotomist_profile() to authenticated, service_role;


-- C. Defensive trigger: Protect operational issue resolution fields
-- Guarantees that ordinary patients and phlebotomists cannot modify resolution metadata
create or replace function public.trg_protect_job_operational_issues()
returns trigger as $$
declare
  v_is_admin boolean := false;
  v_is_ops boolean := false;
begin
  v_is_admin := public.check_is_admin();
  v_is_ops := public.check_is_operations_staff();

  if v_is_admin is true or v_is_ops is true or auth.role() = 'service_role' then
    return new;
  end if;

  -- Non-privileged users (patients/phlebotomists) cannot alter resolution fields or existing reports
  raise exception 'Unauthorized: Operational issues can only be resolved by Operations staff or Administrators.';
end;
$$ language plpgsql security definer set search_path = public, pg_temp;

drop trigger if exists trg_protect_job_operational_issues on public.job_operational_issues;
create trigger trg_protect_job_operational_issues
  before update on public.job_operational_issues
  for each row execute function public.trg_protect_job_operational_issues();

revoke execute on function public.trg_protect_job_operational_issues() from public;
grant execute on function public.trg_protect_job_operational_issues() to authenticated, service_role;


-- D. Defensive trigger: Absolute immutability on collection_job_status_history
create or replace function public.trg_prevent_status_history_tampering()
returns trigger as $$
begin
  raise exception 'collection_job_status_history is an immutable audit log and cannot be updated or deleted.';
end;
$$ language plpgsql set search_path = public, pg_temp;

drop trigger if exists trg_no_update_status_history on public.collection_job_status_history;
create trigger trg_no_update_status_history
  before update or delete on public.collection_job_status_history
  for each row execute function public.trg_prevent_status_history_tampering();

revoke execute on function public.trg_prevent_status_history_tampering() from public;
grant execute on function public.trg_prevent_status_history_tampering() to authenticated, service_role;


-- E. Automate milestone timestamps and reassignment tracking on collection jobs
create or replace function public.trg_handle_collection_job_transition()
returns trigger as $$
begin
  -- 1. Validate status transition against the state graph
  if old.status is distinct from new.status then
    if not public.is_valid_job_status_transition(old.status, new.status) then
      raise exception 'Illegal status transition from % to %.', old.status, new.status;
    end if;

    -- 2. Synchronize state milestone timestamps
    if new.status = 'ASSIGNED' and new.assigned_at is null then
      new.assigned_at := now();
    elsif new.status = 'ACCEPTED' and new.accepted_at is null then
      new.accepted_at := now();
    elsif new.status = 'EN_ROUTE' and new.en_route_at is null then
      new.en_route_at := now();
    elsif new.status = 'ARRIVED' and new.arrived_at is null then
      new.arrived_at := now();
    elsif new.status = 'SAMPLE_COLLECTED' and new.collected_at is null then
      new.collected_at := now();
    elsif new.status = 'HANDED_OVER' and new.handed_over_at is null then
      new.handed_over_at := now();
    elsif new.status = 'COMPLETED' and new.completed_at is null then
      new.completed_at := now();
    elsif new.status = 'CANCELLED' and new.cancelled_at is null then
      new.cancelled_at := now();
    end if;
  end if;

  -- 3. Detect and audit phlebotomist reassignment
  if old.phlebotomist_id is distinct from new.phlebotomist_id and old.phlebotomist_id is not null then
    new.reassigned_from_id := old.phlebotomist_id;
    new.reassignment_count := coalesce(old.reassignment_count, 0) + 1;
    new.assigned_at := now();
    new.assigned_by := coalesce(auth.uid(), new.assigned_by);

    -- Reset acceptance timestamp on reassignment so the new phlebotomist must formally accept
    if new.status = 'ASSIGNED' then
      new.accepted_at := null;
    end if;
  end if;

  return new;
end;
$$ language plpgsql set search_path = public, pg_temp;

drop trigger if exists trg_collection_job_transition on public.collection_jobs;
create trigger trg_collection_job_transition
  before update on public.collection_jobs
  for each row execute function public.trg_handle_collection_job_transition();

revoke execute on function public.trg_handle_collection_job_transition() from public;
grant execute on function public.trg_handle_collection_job_transition() to authenticated, service_role;


-- F. Automatically record initial history row upon job creation
create or replace function public.trg_handle_collection_job_created()
returns trigger as $$
declare
  v_actor_role text := 'SYSTEM';
begin
  if auth.uid() is not null then
    if public.check_is_admin() is true then
      v_actor_role := 'ADMIN';
    elsif public.check_is_operations_staff() is true then
      v_actor_role := 'OPERATIONS';
    elsif public.check_is_phlebotomist() is true then
      v_actor_role := 'PHLEBOTOMIST';
    else
      v_actor_role := 'PATIENT';
    end if;
  end if;

  insert into public.collection_job_status_history (
    job_id,
    previous_status,
    new_status,
    actor_id,
    actor_role,
    remarks,
    created_at
  ) values (
    new.id,
    null,
    new.status,
    auth.uid(),
    v_actor_role,
    case
      when new.is_recollection is true then
        'Recollection visit initialized (Visit #' || new.visit_number || ', Reason: ' || coalesce(new.recollection_reason, 'Clinical requirement') || ')'
      else
        'Collection job initialized (' || new.priority || ' priority)'
    end,
    now()
  );

  return new;
end;
$$ language plpgsql security definer set search_path = public, pg_temp;

drop trigger if exists trg_collection_job_created on public.collection_jobs;
create trigger trg_collection_job_created
  after insert on public.collection_jobs
  for each row execute function public.trg_handle_collection_job_created();

revoke execute on function public.trg_handle_collection_job_created() from public;
grant execute on function public.trg_handle_collection_job_created() to authenticated, service_role;


-- G. Defensive trigger: Enforce strict recollection parent/child integrity
-- Guarantees that parent and child jobs belong to the same order and patient,
-- prevents self-referencing relationships, locks parent row FOR KEY SHARE against concurrent alteration,
-- and enforces the Recollection Chain Policy (monotonic DAG, supporting both root and multi-visit chains).
create or replace function public.trg_validate_collection_job_recollection_integrity()
returns trigger as $$
declare
  v_parent public.collection_jobs%rowtype;
begin
  if new.is_recollection is true then
    if new.parent_job_id is null then
      raise exception 'Recollection job must reference a valid parent_job_id.';
    end if;

    if new.parent_job_id = new.id then
      raise exception 'Collection job cannot be its own parent.';
    end if;

    if new.visit_number <= 1 then
      raise exception 'Recollection visit_number must be strictly greater than 1.';
    end if;

    -- Concurrency Safety: Lock parent row FOR KEY SHARE to block concurrent DELETE or key mutation
    select * into v_parent
    from public.collection_jobs
    where id = new.parent_job_id
    for key share;

    if not found then
      raise exception 'Parent collection job % does not exist.', new.parent_job_id;
    end if;

    if v_parent.order_id is distinct from new.order_id then
      raise exception 'Recollection job order_id (%) does not match parent job order_id (%).', new.order_id, v_parent.order_id;
    end if;

    if v_parent.patient_id is distinct from new.patient_id then
      raise exception 'Recollection job patient_id (%) does not match parent job patient_id (%).', new.patient_id, v_parent.patient_id;
    end if;

    -- Recollection Chain Policy:
    -- Permits chaining to either the initial job (visit 1) or an earlier recollection (visit N - 1).
    -- Enforces that visit numbering is strictly monotonic, preventing cycles and self-reference.
    if new.visit_number <= v_parent.visit_number then
      raise exception 'Recollection visit_number (%) must be strictly greater than parent visit_number (%).', new.visit_number, v_parent.visit_number;
    end if;
  else
    if new.parent_job_id is not null then
      raise exception 'Standard collection job (is_recollection = false) cannot have a parent_job_id.';
    end if;
  end if;

  return new;
end;
$$ language plpgsql set search_path = public, pg_temp;

drop trigger if exists trg_validate_collection_job_recollection_integrity on public.collection_jobs;
create trigger trg_validate_collection_job_recollection_integrity
  before insert or update of is_recollection, parent_job_id, order_id, patient_id, visit_number on public.collection_jobs
  for each row execute function public.trg_validate_collection_job_recollection_integrity();

revoke execute on function public.trg_validate_collection_job_recollection_integrity() from public;
grant execute on function public.trg_validate_collection_job_recollection_integrity() to authenticated, service_role;


-- ============================================================
-- 8. ROW LEVEL SECURITY (RLS) POLICIES
-- ============================================================

alter table public.phlebotomists enable row level security;
alter table public.collection_jobs enable row level security;
alter table public.collection_job_status_history enable row level security;
alter table public.job_operational_issues enable row level security;

-- Table Grants: Revoke unsafe public privileges; grant explicit authenticated/service_role access
revoke all on public.phlebotomists from public, anon;
grant select, update on public.phlebotomists to authenticated;
grant all on public.phlebotomists to service_role;

revoke all on public.collection_jobs from public, anon;
grant select on public.collection_jobs to authenticated;
grant all on public.collection_jobs to service_role;

revoke all on public.collection_job_status_history from public, anon;
grant select on public.collection_job_status_history to authenticated;
grant all on public.collection_job_status_history to service_role;

revoke all on public.job_operational_issues from public, anon;
grant select, insert on public.job_operational_issues to authenticated;
grant all on public.job_operational_issues to service_role;


-- ------------------------------------------------------------
-- RLS: public.phlebotomists
-- ------------------------------------------------------------
-- Direct table access is restricted strictly to Admins and Operations.
-- Phlebotomists access their own profile strictly through get_phlebotomist_self_profile()
-- and update permitted fields through update_phlebotomist_self_profile().
-- This guarantees internal notes, capacity limits, and employee codes cannot be leaked via SELECT *.

drop policy if exists "Admins and ops have full access to phlebotomists" on public.phlebotomists;
create policy "Admins and ops have full access to phlebotomists" on public.phlebotomists
  for all using (
    public.check_is_admin() = true or public.check_is_operations_staff() = true
  ) with check (
    public.check_is_admin() = true or public.check_is_operations_staff() = true
  );

drop policy if exists "Phlebotomist can view own profile" on public.phlebotomists;
drop policy if exists "Phlebotomist can update permitted profile fields" on public.phlebotomists;


-- ------------------------------------------------------------
-- RLS: public.collection_jobs
-- ------------------------------------------------------------
-- Direct table updates are restricted to Admins/Operations.
-- Phlebotomists update job status exclusively via transition_collection_job_status().

drop policy if exists "Admins and ops have full access to collection jobs" on public.collection_jobs;
create policy "Admins and ops have full access to collection jobs" on public.collection_jobs
  for all using (
    public.check_is_admin() = true or public.check_is_operations_staff() = true
  ) with check (
    public.check_is_admin() = true or public.check_is_operations_staff() = true
  );

drop policy if exists "Phlebotomists can view assigned jobs" on public.collection_jobs;
create policy "Phlebotomists can view assigned jobs" on public.collection_jobs
  for select using (
    phlebotomist_id is not null and phlebotomist_id = public.get_current_phlebotomist_id()
  );

drop policy if exists "Lab staff can view active collection jobs" on public.collection_jobs;
create policy "Lab staff can view active collection jobs" on public.collection_jobs
  for select using (
    public.check_is_lab_staff() = true
  );

-- Direct patient SELECT on collection_jobs table is strictly revoked.
-- Patients access their collection job tracking exclusively via get_patient_collection_job_tracking()
-- which protects phlebotomist PII, vehicle numbers, administrative notes, and internal dispatch timestamps.
drop policy if exists "Patients can view collection jobs for their orders" on public.collection_jobs;


-- ------------------------------------------------------------
-- RLS: public.collection_job_status_history
-- ------------------------------------------------------------
-- Strictly append-only: writes are permitted ONLY via SECURITY DEFINER triggers and RPCs.
revoke insert, update, delete on public.collection_job_status_history from public, anon, authenticated;

drop policy if exists "Admins and ops have full select on status history" on public.collection_job_status_history;
create policy "Admins and ops have full select on status history" on public.collection_job_status_history
  for select using (
    public.check_is_admin() = true or public.check_is_operations_staff() = true
  );

drop policy if exists "Phlebotomists can view status history of assigned jobs" on public.collection_job_status_history;
create policy "Phlebotomists can view status history of assigned jobs" on public.collection_job_status_history
  for select using (
    exists (
      select 1
      from public.collection_jobs cj
      where cj.id = collection_job_status_history.job_id
        and cj.phlebotomist_id is not null
        and cj.phlebotomist_id = public.get_current_phlebotomist_id()
    )
  );

-- Direct patient SELECT on status history table is strictly revoked.
-- Status history contains internal staff user IDs and GPS coordinates.
-- Patients view sanitized tracking history through get_patient_collection_job_tracking().
drop policy if exists "Patients can view status history of own jobs" on public.collection_job_status_history;


-- ------------------------------------------------------------
-- RLS: public.job_operational_issues
-- ------------------------------------------------------------
-- Operational issues are internal clinical and dispatch triage records for staff only.
-- Ordinary patient access is strictly prohibited (no SELECT or INSERT).
-- Direct UPDATE/DELETE is revoked; issue resolution is governed by resolve_job_operational_issue().

drop policy if exists "Admins and ops have full access to issues" on public.job_operational_issues;
create policy "Admins and ops have full access to issues" on public.job_operational_issues
  for all using (
    public.check_is_admin() = true or public.check_is_operations_staff() = true
  ) with check (
    public.check_is_admin() = true or public.check_is_operations_staff() = true
  );

drop policy if exists "Phlebotomists can view issues for assigned jobs" on public.job_operational_issues;
create policy "Phlebotomists can view issues for assigned jobs" on public.job_operational_issues
  for select using (
    exists (
      select 1
      from public.collection_jobs cj
      where cj.id = job_operational_issues.job_id
        and cj.phlebotomist_id is not null
        and cj.phlebotomist_id = public.get_current_phlebotomist_id()
    )
  );

drop policy if exists "Phlebotomists can report issues for assigned jobs" on public.job_operational_issues;
create policy "Phlebotomists can report issues for assigned jobs" on public.job_operational_issues
  for insert with check (
    reported_by = auth.uid()
    and reported_role = 'PHLEBOTOMIST'
    and exists (
      select 1
      from public.collection_jobs cj
      where cj.id = job_operational_issues.job_id
        and cj.phlebotomist_id is not null
        and cj.phlebotomist_id = public.get_current_phlebotomist_id()
    )
  );

-- Direct patient SELECT/INSERT on operational issues is strictly revoked.
-- Internal clinical notes, hemolysis reports, and resolution notes must never be exposed to patients.
drop policy if exists "Patients can view issues for own jobs" on public.job_operational_issues;


-- ============================================================
-- 9. SECURE RPC FUNCTIONS
-- ============================================================

-- RPC 1: get_phlebotomist_self_profile
-- Safe self-profile view excluding internal notes, max active jobs limit, and employee code
create or replace function public.get_phlebotomist_self_profile()
returns jsonb as $$
declare
  v_phleb public.phlebotomists%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Authentication required to view phlebotomist profile.';
  end if;

  select * into v_phleb
  from public.phlebotomists
  where user_id = auth.uid()
    and is_active = true;

  if not found then
    raise exception 'No active phlebotomist profile associated with current account.';
  end if;

  return jsonb_build_object(
    'id', v_phleb.id,
    'full_name', v_phleb.full_name,
    'phone', v_phleb.phone,
    'email', v_phleb.email,
    'vehicle_type', v_phleb.vehicle_type,
    'vehicle_number', v_phleb.vehicle_number,
    'availability_status', v_phleb.availability_status,
    'active_city', v_phleb.active_city,
    'service_zones', v_phleb.service_zones,
    'is_active', v_phleb.is_active
  );
end;
$$ language plpgsql security definer set search_path = public, pg_temp;

revoke execute on function public.get_phlebotomist_self_profile() from public;
grant execute on function public.get_phlebotomist_self_profile() to authenticated, service_role;


-- RPC 2: update_phlebotomist_self_profile
-- Safe self-service profile update strictly restricted to permitted operational fields
create or replace function public.update_phlebotomist_self_profile(
  p_phone text default null,
  p_email text default null,
  p_vehicle_type text default null,
  p_vehicle_number text default null,
  p_availability_status text default null
) returns jsonb as $$
declare
  v_phleb_id uuid;
  v_updated public.phlebotomists%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Authentication required to update profile.';
  end if;

  select id into v_phleb_id
  from public.phlebotomists
  where user_id = auth.uid()
    and is_active = true;

  if not found then
    raise exception 'No active phlebotomist profile associated with current account.';
  end if;

  if p_availability_status is not null and
     p_availability_status not in ('AVAILABLE', 'BUSY', 'ON_BREAK', 'OFF_DUTY', 'ON_LEAVE') then
    raise exception 'Invalid availability status: %', p_availability_status;
  end if;

  if p_vehicle_type is not null and
     p_vehicle_type not in ('TWO_WHEELER', 'FOUR_WHEELER', 'BICYCLE', 'PUBLIC_TRANSIT', 'OTHER') then
    raise exception 'Invalid vehicle type: %', p_vehicle_type;
  end if;

  if p_phone is not null and p_phone !~ '^\+?[0-9]{10,15}$' then
    raise exception 'Invalid phone format.';
  end if;

  if p_email is not null and p_email !~* '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$' then
    raise exception 'Invalid email format.';
  end if;

  update public.phlebotomists
  set phone = coalesce(trim(p_phone), phone),
      email = coalesce(lower(trim(p_email)), email),
      vehicle_type = coalesce(p_vehicle_type, vehicle_type),
      vehicle_number = coalesce(trim(p_vehicle_number), vehicle_number),
      availability_status = coalesce(p_availability_status, availability_status),
      updated_at = now()
  where id = v_phleb_id
  returning * into v_updated;

  return jsonb_build_object(
    'success', true,
    'id', v_updated.id,
    'full_name', v_updated.full_name,
    'phone', v_updated.phone,
    'email', v_updated.email,
    'vehicle_type', v_updated.vehicle_type,
    'vehicle_number', v_updated.vehicle_number,
    'availability_status', v_updated.availability_status,
    'active_city', v_updated.active_city,
    'service_zones', v_updated.service_zones
  );
end;
$$ language plpgsql security definer set search_path = public, pg_temp;

revoke execute on function public.update_phlebotomist_self_profile(text, text, text, text, text) from public;
grant execute on function public.update_phlebotomist_self_profile(text, text, text, text, text) to authenticated, service_role;


-- RPC 3: assign_phlebotomist_to_job
-- Concurrency-safe job assignment & reassignment with phlebotomist row-lock and capacity validation
create or replace function public.assign_phlebotomist_to_job(
  p_job_id uuid,
  p_phlebotomist_id uuid,
  p_reason text default null
) returns jsonb as $$
declare
  v_job public.collection_jobs%rowtype;
  v_phleb public.phlebotomists%rowtype;
  v_active_jobs_count integer;
  v_actor_role text := 'OPERATIONS';
  v_is_reassignment boolean := false;
begin
  -- 1. Security Check: Admin or Operations staff authorization
  if auth.role() is distinct from 'service_role' and
     public.check_is_admin() is not true and
     public.check_is_operations_staff() is not true then
    raise exception 'Unauthorized: Only operations staff or administrators can assign collection jobs.';
  end if;

  if auth.role() = 'service_role' then
    v_actor_role := 'SYSTEM';
  elsif public.check_is_admin() is true then
    v_actor_role := 'ADMIN';
  else
    v_actor_role := 'OPERATIONS';
  end if;

  -- 2. Concurrency Lock: Lock the phlebotomist row to serialize concurrent assignments
  perform pg_advisory_xact_lock(hashtext('phleb_capacity_' || p_phlebotomist_id::text));

  select * into v_phleb
  from public.phlebotomists
  where id = p_phlebotomist_id
  for update;

  if not found then
    raise exception 'Phlebotomist % was not found.', p_phlebotomist_id;
  end if;

  if v_phleb.is_active is not true then
    raise exception 'Phlebotomist % (%) is marked inactive.', v_phleb.full_name, v_phleb.employee_code;
  end if;

  if v_phleb.availability_status not in ('AVAILABLE', 'BUSY') then
    raise exception 'Phlebotomist % is currently %, and cannot be assigned jobs.',
      v_phleb.employee_code, v_phleb.availability_status;
  end if;

  -- 3. Lock and retrieve collection job
  select * into v_job
  from public.collection_jobs
  where id = p_job_id
  for update;

  if not found then
    raise exception 'Collection job % was not found.', p_job_id;
  end if;

  -- Validate allowed status for assignment / reassignment
  if v_job.status not in ('PENDING_ASSIGNMENT', 'ASSIGNED', 'ACCEPTED') then
    raise exception 'Cannot assign or reassign collection job % currently in % status. Jobs in field progress beyond ACCEPTED cannot be reassigned.',
      p_job_id, v_job.status;
  end if;

  -- Check if job is already assigned to this exact phlebotomist in ASSIGNED status
  if v_job.phlebotomist_id = p_phlebotomist_id and v_job.status = 'ASSIGNED' then
    raise exception 'Collection job % is already assigned to phlebotomist %.', p_job_id, v_phleb.employee_code;
  end if;

  if v_job.phlebotomist_id is not null and v_job.phlebotomist_id <> p_phlebotomist_id then
    v_is_reassignment := true;
  end if;

  -- 4. Location/City verification (NULL-safe: reject NULL or blank city values)
  if v_phleb.active_city is null or trim(v_phleb.active_city) = '' then
    raise exception 'Phlebotomist % has no active service city configured.', v_phleb.employee_code;
  end if;

  if v_job.city is null or trim(v_job.city) = '' then
    raise exception 'Collection job % has no service city assigned.', p_job_id;
  end if;

  if lower(trim(v_phleb.active_city)) is distinct from lower(trim(v_job.city)) and v_phleb.active_city is distinct from 'ALL_CITIES' then
    raise exception 'City mismatch: Phlebotomist % operates in %; job is located in %.',
      v_phleb.employee_code, v_phleb.active_city, v_job.city;
  end if;

  -- 5. Check active job capacity under phlebotomist row lock
  select count(*) into v_active_jobs_count
  from public.collection_jobs
  where phlebotomist_id = p_phlebotomist_id
    and status in ('ASSIGNED', 'ACCEPTED', 'EN_ROUTE', 'ARRIVED', 'IN_PROGRESS')
    and id <> p_job_id;

  if v_active_jobs_count >= v_phleb.max_active_jobs then
    raise exception 'Phlebotomist % has reached maximum active capacity (% of % active jobs).',
      v_phleb.employee_code, v_active_jobs_count, v_phleb.max_active_jobs;
  end if;

  -- 6. Execute atomic assignment / reassignment
  update public.collection_jobs
  set phlebotomist_id = p_phlebotomist_id,
      status = 'ASSIGNED',
      assigned_at = now(),
      assigned_by = auth.uid(),
      updated_at = now()
  where id = p_job_id;

  -- 7. Insert audit record into immutable status history
  insert into public.collection_job_status_history (
    job_id,
    previous_status,
    new_status,
    actor_id,
    actor_role,
    remarks,
    created_at
  ) values (
    p_job_id,
    v_job.status,
    'ASSIGNED',
    auth.uid(),
    v_actor_role,
    case
      when v_is_reassignment is true then
        'Reassigned to phlebotomist ' || v_phleb.full_name || ' (' || v_phleb.employee_code || '). Reason: ' || coalesce(p_reason, 'Operational reassignment')
      else
        coalesce(p_reason, 'Assigned to phlebotomist ' || v_phleb.full_name || ' (' || v_phleb.employee_code || ')')
    end,
    now()
  );

  return jsonb_build_object(
    'success', true,
    'job_id', p_job_id,
    'phlebotomist_id', p_phlebotomist_id,
    'phlebotomist_name', v_phleb.full_name,
    'is_reassignment', v_is_reassignment,
    'previous_status', v_job.status,
    'new_status', 'ASSIGNED'
  );
end;
$$ language plpgsql security definer set search_path = public, pg_temp;

revoke execute on function public.assign_phlebotomist_to_job(uuid, uuid, text) from public;
grant execute on function public.assign_phlebotomist_to_job(uuid, uuid, text) to authenticated, service_role;


-- RPC 4: transition_collection_job_status
-- Enforces allowed transitions, actor-role permissions per stage, and prevents duplicate no-op audit records
create or replace function public.transition_collection_job_status(
  p_job_id uuid,
  p_new_status text,
  p_remarks text default null,
  p_latitude double precision default null,
  p_longitude double precision default null
) returns jsonb as $$
declare
  v_job public.collection_jobs%rowtype;
  v_current_phleb_id uuid;
  v_is_ops boolean := false;
  v_is_admin boolean := false;
  v_is_lab boolean := false;
  v_is_assigned_phleb boolean := false;
  v_actor_role text;
  v_normalized_status text := upper(trim(p_new_status));
begin
  if auth.uid() is null and auth.role() is distinct from 'service_role' then
    raise exception 'Authentication required to transition collection job status.';
  end if;

  -- 1. Determine caller global roles
  v_is_admin := public.check_is_admin();
  v_is_ops := public.check_is_operations_staff();
  v_is_lab := public.check_is_lab_staff();
  v_current_phleb_id := public.get_current_phlebotomist_id();

  -- 2. Lock and retrieve collection job
  select * into v_job
  from public.collection_jobs
  where id = p_job_id
  for update;

  if not found then
    raise exception 'Unauthorized or collection job % was not found.', p_job_id;
  end if;

  -- 3. Immediate Job-Specific Authorization & Actor Role Determination
  -- Evaluated BEFORE evaluating no-op or state machine transitions.
  -- Unauthorized callers receive the exact same generic error message as non-existent jobs
  -- to eliminate UUID enumeration or unauthorized state probing.
  if v_current_phleb_id is not null and v_job.phlebotomist_id = v_current_phleb_id then
    v_is_assigned_phleb := true;
  end if;

  if auth.role() = 'service_role' then
    v_actor_role := 'SYSTEM';
  elsif v_is_admin then
    v_actor_role := 'ADMIN';
  elsif v_is_ops then
    v_actor_role := 'OPERATIONS';
  elsif v_is_assigned_phleb then
    v_actor_role := 'PHLEBOTOMIST';
  elsif v_is_lab and v_job.status in ('HANDED_OVER', 'COMPLETED') then
    v_actor_role := 'LAB_STAFF';
  else
    raise exception 'Unauthorized or collection job % was not found.', p_job_id;
  end if;

  -- 4. Granular Stage-Specific Authorization Check for Target Status
  -- Enforces strict role and stage permissions for v_normalized_status BEFORE evaluating No-Op.
  -- Unauthorized roles (e.g. phlebotomist attempting COMPLETED or lab staff attempting field stages)
  -- are blocked immediately from using no-op requests to probe status.
  case
    -- Field progress transitions: Phlebotomists only
    when v_normalized_status = 'ACCEPTED' then
      if not v_is_assigned_phleb and not v_is_admin and not v_is_ops and auth.role() is distinct from 'service_role' then
        raise exception 'Only the assigned phlebotomist can accept this job.';
      end if;

    when v_normalized_status = 'PENDING_ASSIGNMENT' then
      -- Rejection by phlebotomist or unassignment by operations
      if not v_is_assigned_phleb and not v_is_admin and not v_is_ops and auth.role() is distinct from 'service_role' then
        raise exception 'Only the assigned phlebotomist or operations staff can unassign/reject this job.';
      end if;

    when v_normalized_status = 'EN_ROUTE' then
      if not v_is_assigned_phleb and auth.role() is distinct from 'service_role' then
        raise exception 'Only the assigned phlebotomist can mark the job EN_ROUTE.';
      end if;

    when v_normalized_status = 'ARRIVED' then
      if not v_is_assigned_phleb and auth.role() is distinct from 'service_role' then
        raise exception 'Only the assigned phlebotomist can mark arrival at the patient address.';
      end if;

    when v_normalized_status = 'IN_PROGRESS' then
      if not v_is_assigned_phleb and auth.role() is distinct from 'service_role' then
        raise exception 'Only the assigned phlebotomist can initiate sample collection.';
      end if;

    when v_normalized_status = 'SAMPLE_COLLECTED' then
      if not v_is_assigned_phleb and auth.role() is distinct from 'service_role' then
        raise exception 'Only the assigned phlebotomist can confirm sample collection.';
      end if;

    when v_normalized_status = 'HANDED_OVER' then
      if not v_is_assigned_phleb and not v_is_admin and not v_is_ops and auth.role() is distinct from 'service_role' then
        raise exception 'Only the assigned phlebotomist or operations staff can record sample handover.';
      end if;

    -- Laboratory completion: Lab Staff or Operations/Admin ONLY (Phlebotomists strictly forbidden!)
    when v_normalized_status = 'COMPLETED' then
      if not v_is_lab and not v_is_admin and not v_is_ops and auth.role() is distinct from 'service_role' then
        raise exception 'Only laboratory staff or operations can mark collection job COMPLETED upon accessioning.';
      end if;

    -- Operational cancellation / rescheduling: Admin and Operations only
    when v_normalized_status in ('CANCELLED', 'RESCHEDULED') then
      if not v_is_admin and not v_is_ops and auth.role() is distinct from 'service_role' then
        raise exception 'Only administrators or operations staff can cancel or reschedule collection jobs.';
      end if;

    -- Granular Stage-Specific Failure Transitions
    when v_normalized_status = 'FAILED' then
      case v_job.status
        when 'EN_ROUTE', 'ARRIVED', 'IN_PROGRESS' then
          -- Field failures: Phlebotomist or Operations/Admin
          if not v_is_assigned_phleb and not v_is_ops and not v_is_admin and auth.role() is distinct from 'service_role' then
            raise exception 'Unauthorized: Only the assigned phlebotomist or operations can report field collection failure.';
          end if;

        when 'SAMPLE_COLLECTED' then
          -- Transit failure (e.g. cold-chain breach, specimen damaged in transit): Operations/Admin
          if not v_is_ops and not v_is_admin and auth.role() is distinct from 'service_role' then
            raise exception 'Unauthorized: Transit sample failure can only be recorded by Operations or Administrators.';
          end if;

        when 'HANDED_OVER' then
          -- Lab accessioning rejection (hemolysis, clotted, insufficient volume): Lab Staff or Operations/Admin
          if not v_is_lab and not v_is_ops and not v_is_admin and auth.role() is distinct from 'service_role' then
            raise exception 'Unauthorized: Accessioning failure can only be recorded by Laboratory Staff or Operations.';
          end if;

        when 'FAILED' then
          if not v_is_admin and not v_is_ops and not v_is_lab and not v_is_assigned_phleb and auth.role() is distinct from 'service_role' then
            raise exception 'Unauthorized to verify FAILED status.';
          end if;

        else
          raise exception 'Cannot mark job as FAILED from status %.', v_job.status;
      end case;

    else
      if not v_is_admin and not v_is_ops and auth.role() is distinct from 'service_role' then
        raise exception 'Unauthorized to execute transition from % to %.', v_job.status, v_normalized_status;
      end if;
  end case;

  -- 5. NO-OP Check: Evaluated ONLY AFTER both general AND stage-specific caller authorization are confirmed.
  -- Unauthorized callers never reach this block, preventing information leakage via no-op probing.
  if v_job.status = v_normalized_status then
    return jsonb_build_object(
      'success', true,
      'no_op', true,
      'job_id', p_job_id,
      'job_code', v_job.job_code,
      'current_status', v_job.status,
      'message', 'Job is already in ' || v_normalized_status || ' status. No transition executed.'
    );
  end if;

  -- 6. Validate transition against state machine graph
  if not public.is_valid_job_status_transition(v_job.status, v_normalized_status) then
    raise exception 'Illegal status transition from % to %.', v_job.status, v_normalized_status;
  end if;

  -- 7. Execute atomic status update
  update public.collection_jobs
  set status = v_normalized_status,
      updated_at = now()
  where id = p_job_id;

  -- 8. Insert audit record into immutable status history (single trusted record per transition)
  insert into public.collection_job_status_history (
    job_id,
    previous_status,
    new_status,
    actor_id,
    actor_role,
    latitude,
    longitude,
    remarks,
    created_at
  ) values (
    p_job_id,
    v_job.status,
    v_normalized_status,
    auth.uid(),
    v_actor_role,
    p_latitude,
    p_longitude,
    p_remarks,
    now()
  );

  return jsonb_build_object(
    'success', true,
    'no_op', false,
    'job_id', p_job_id,
    'job_code', v_job.job_code,
    'previous_status', v_job.status,
    'new_status', v_normalized_status,
    'actor_role', v_actor_role
  );
end;
$$ language plpgsql security definer set search_path = public, pg_temp;

revoke execute on function public.transition_collection_job_status(uuid, text, text, double precision, double precision) from public;
grant execute on function public.transition_collection_job_status(uuid, text, text, double precision, double precision) to authenticated, service_role;


-- RPC 5: resolve_job_operational_issue
-- Secure operational issue resolution restricted to authorized Operations Staff and Administrators
create or replace function public.resolve_job_operational_issue(
  p_issue_id uuid,
  p_resolution_status text,
  p_resolution_notes text
) returns jsonb as $$
declare
  v_issue public.job_operational_issues%rowtype;
  v_status text := upper(trim(p_resolution_status));
begin
  if auth.role() is distinct from 'service_role' and
     public.check_is_admin() is not true and
     public.check_is_operations_staff() is not true then
    raise exception 'Unauthorized: Only operations staff or administrators can resolve operational issues.';
  end if;

  if v_status not in ('INVESTIGATING', 'RESOLVED', 'DISMISSED') then
    raise exception 'Invalid resolution status: %. Must be INVESTIGATING, RESOLVED, or DISMISSED.', p_resolution_status;
  end if;

  if p_resolution_notes is null or char_length(trim(p_resolution_notes)) < 5 then
    raise exception 'A valid resolution note is required (minimum 5 characters).';
  end if;

  select * into v_issue
  from public.job_operational_issues
  where id = p_issue_id
  for update;

  if not found then
    raise exception 'Operational issue % was not found.', p_issue_id;
  end if;

  update public.job_operational_issues
  set resolution_status = v_status,
      resolution_notes = trim(p_resolution_notes),
      resolved_by = auth.uid(),
      resolved_at = case when v_status in ('RESOLVED', 'DISMISSED') then now() else resolved_at end,
      updated_at = now()
  where id = p_issue_id;

  return jsonb_build_object(
    'success', true,
    'issue_id', p_issue_id,
    'resolution_status', v_status,
    'resolved_by', auth.uid()
  );
end;
$$ language plpgsql security definer set search_path = public, pg_temp;

revoke execute on function public.resolve_job_operational_issue(uuid, text, text) from public;
grant execute on function public.resolve_job_operational_issue(uuid, text, text) to authenticated, service_role;


-- RPC 6: create_collection_job_for_order
-- Strictly validated, idempotent creation returning actual existing row on conflict
-- Zero hardcoded Bengaluru fallbacks; enforces delivery address, scheduled date, slot and city.
-- Revision 3.10: Check existing job BEFORE order/payment/scheduling validations for idempotent retry safety.
create or replace function public.create_collection_job_for_order(
  p_order_id uuid,
  p_priority text default 'NORMAL'
) returns jsonb as $$
declare
  v_order public.orders%rowtype;
  v_patient public.patients%rowtype;
  v_existing_id uuid;
  v_existing_code text;
  v_existing_status text;
  v_existing_date text;
  v_existing_slot text;
  v_job_id uuid := gen_random_uuid();
  v_job_code text;
  v_is_auth boolean := false;
begin
  -- 1. Authentication Check: Ensure valid authenticated session or trusted service-role context
  if auth.uid() is null and auth.role() is distinct from 'service_role' then
    raise exception 'Authentication required to create collection job.';
  end if;

  -- 2. Advisory Lock to serialize concurrent creation requests for the same order
  perform pg_advisory_xact_lock(hashtext('create_collection_job_' || p_order_id::text));

  -- 3. Retrieve order
  select * into v_order
  from public.orders
  where id = p_order_id;

  if not found then
    raise exception 'Unauthorized or order % was not found.', p_order_id;
  end if;

  -- 4. Authorization Check (Anti-Enumeration: generic rejection if unauthorized)
  if auth.role() = 'service_role' or
     public.check_is_admin() is true or
     public.check_is_operations_staff() is true then
    v_is_auth := true;
  elsif auth.uid() is not null and (
    v_order.user_id = auth.uid() or
    v_order.patient_id in (select p.id from public.patients p where p.user_id = auth.uid())
  ) then
    v_is_auth := true;
  end if;

  if not v_is_auth then
    raise exception 'Unauthorized or order % was not found.', p_order_id;
  end if;

  -- 5. IDEMPOTENCY CHECK: Return existing initial collection job BEFORE validating order state.
  -- This guarantees legitimate retries succeed even if order/payment status changed after initial creation.
  select id, job_code, status, scheduled_date, scheduled_slot
    into v_existing_id, v_existing_code, v_existing_status, v_existing_date, v_existing_slot
  from public.collection_jobs
  where order_id = p_order_id
    and visit_number = 1
    and is_recollection = false;

  if v_existing_id is not null then
    return jsonb_build_object(
      'success', true,
      'already_exists', true,
      'job_id', v_existing_id,
      'job_code', v_existing_code,
      'status', v_existing_status,
      'scheduled_date', v_existing_date,
      'scheduled_slot', v_existing_slot
    );
  end if;

  -- 6. Order Business State Validation (only for NEW job creation)
  if v_order.order_status = 'CANCELLED' then
    raise exception 'Cannot create collection job for a CANCELLED order.';
  end if;

  if v_order.payment_status in ('FAILED', 'REFUNDED') then
    raise exception 'Cannot create collection job for order % with payment status %.', p_order_id, v_order.payment_status;
  end if;

  -- Verify order eligibility: Must be confirmed, or paid, or COD confirmed
  -- NOTE (Revision 3.10): The orders table does not carry payment_method or payment_mode;
  -- those fields exist only on public.payments. This means a PENDING/PENDING order could be
  -- either an unpaid online order (not yet verified by Razorpay) or a legitimate COD order
  -- (CONFIRMED/PENDING). Currently, COD orders are created as CONFIRMED/PENDING, so the
  -- check below allows them correctly. However, an unpaid online order in PENDING/PENDING
  -- status is also technically allowed until the caller or checkout flow invokes this function.
  -- In practice, the checkout flow calls this only after payment verification or COD confirmation.
  -- A stricter rule would require joining public.payments to check payment_mode, but that
  -- would couple this function to payment infrastructure and is deferred to Phase 2 if needed.
  if v_order.order_status not in ('PENDING', 'CONFIRMED') then
    raise exception 'Order % is in state % and is not eligible for collection job dispatch.', p_order_id, v_order.order_status;
  end if;

  -- 7. Validate Required Scheduling and Delivery Details (No silent placeholders)
  if v_order.delivery_address is null or trim(v_order.delivery_address) = '' then
    raise exception 'Order % is missing a valid delivery address. A physical collection address is required.', p_order_id;
  end if;

  if v_order.scheduled_date is null or not public.is_valid_calendar_date(v_order.scheduled_date) then
    raise exception 'Order % is missing a valid scheduled collection date.', p_order_id;
  end if;

  if v_order.scheduled_slot is null or trim(v_order.scheduled_slot) = '' then
    raise exception 'Order % is missing a scheduled collection time slot.', p_order_id;
  end if;

  -- 8. Verify Patient and Inherit City (No Bengaluru hardcoded fallback)
  select * into v_patient
  from public.patients
  where id = v_order.patient_id;

  if not found then
    raise exception 'Patient record % associated with order % was not found.', v_order.patient_id, p_order_id;
  end if;

  if v_patient.city is null or trim(v_patient.city) = '' then
    raise exception 'Patient % has no designated service city on file. Cannot assign collection region.', v_patient.id;
  end if;

  -- 9. Format Job Code
  v_job_code := 'JOB-' || to_char(now(), 'YYYYMMDD') || '-' || upper(substring(replace(v_job_id::text, '-', ''), 1, 6));

  -- 10. Insert new job with ON CONFLICT safety net for concurrent race conditions
  insert into public.collection_jobs (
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
  ) values (
    v_job_id,
    v_job_code,
    v_order.id,
    v_order.patient_id,
    null,
    'PENDING_ASSIGNMENT',
    upper(coalesce(p_priority, 'NORMAL')),
    trim(v_patient.city),
    trim(v_order.scheduled_date),
    trim(v_order.scheduled_slot),
    1,
    false,
    coalesce(v_order.delivery_address, '')
  )
  on conflict (order_id, visit_number) do update
    set updated_at = public.collection_jobs.updated_at
  returning id, job_code, status, scheduled_date, scheduled_slot
    into v_existing_id, v_existing_code, v_existing_status, v_existing_date, v_existing_slot;

  -- If conflict occurred, v_existing_id will be the existing job ID (different from newly generated v_job_id)
  if v_existing_id <> v_job_id then
    return jsonb_build_object(
      'success', true,
      'already_exists', true,
      'job_id', v_existing_id,
      'job_code', v_existing_code,
      'status', v_existing_status,
      'scheduled_date', v_existing_date,
      'scheduled_slot', v_existing_slot
    );
  end if;

  return jsonb_build_object(
    'success', true,
    'already_exists', false,
    'job_id', v_job_id,
    'job_code', v_job_code,
    'status', 'PENDING_ASSIGNMENT',
    'scheduled_date', trim(v_order.scheduled_date),
    'scheduled_slot', trim(v_order.scheduled_slot)
  );
end;
$$ language plpgsql security definer set search_path = public, pg_temp;

revoke execute on function public.create_collection_job_for_order(uuid, text) from public;
grant execute on function public.create_collection_job_for_order(uuid, text) to authenticated, service_role;


-- RPC 7: create_recollection_job
-- Concurrency-safe recollection creation with explicit idempotency key and ORDER-LEVEL ADVISORY LOCK
create or replace function public.create_recollection_job(
  p_parent_job_id uuid,
  p_reason text,
  p_scheduled_date text,
  p_scheduled_slot text,
  p_priority text default 'RECOLLECTION',
  p_idempotency_key text default null
) returns jsonb as $$
declare
  v_parent_order_id uuid;
  v_parent_job public.collection_jobs%rowtype;
  v_existing_recollection public.collection_jobs%rowtype;
  v_next_visit integer;
  v_new_job_id uuid := gen_random_uuid();
  v_new_job_code text;
  v_normalized_key text;
  v_normalized_reason text;
  v_normalized_date text;
  v_normalized_slot text;
  v_normalized_priority text;
begin
  -- 1. Security Check: Admin, Operations, or Lab Staff authorization
  if auth.role() is distinct from 'service_role' and
     public.check_is_admin() is not true and
     public.check_is_operations_staff() is not true and
     public.check_is_lab_staff() is not true then
    raise exception 'Unauthorized: Only operations or laboratory staff can schedule sample recollections.';
  end if;

  -- 2. Validate Inputs & Normalize Values
  if p_idempotency_key is null or char_length(trim(p_idempotency_key)) < 8 then
    raise exception 'A valid client-provided idempotency key is required for recollection requests (minimum 8 characters).';
  end if;
  v_normalized_key := trim(p_idempotency_key);

  if p_reason is null or char_length(trim(p_reason)) < 5 then
    raise exception 'A valid clinical or operational recollection reason is required (minimum 5 characters).';
  end if;
  v_normalized_reason := trim(p_reason);

  if p_scheduled_date is null or not public.is_valid_calendar_date(p_scheduled_date) then
    raise exception 'A valid scheduled recollection date in YYYY-MM-DD format is required.';
  end if;
  v_normalized_date := trim(p_scheduled_date);

  if p_scheduled_slot is null or trim(p_scheduled_slot) = '' then
    raise exception 'A valid scheduled recollection time slot is required.';
  end if;
  v_normalized_slot := trim(p_scheduled_slot);

  v_normalized_priority := upper(coalesce(trim(p_priority), 'RECOLLECTION'));
  if v_normalized_priority not in ('LOW', 'NORMAL', 'HIGH', 'URGENT', 'VIP', 'RECOLLECTION') then
    raise exception 'Invalid priority: %. Allowed values: LOW, NORMAL, HIGH, URGENT, VIP, RECOLLECTION.', p_priority;
  end if;

  -- 3. Resolve parent order ID
  select order_id into v_parent_order_id
  from public.collection_jobs
  where id = p_parent_job_id;

  if not found then
    raise exception 'Parent collection job % was not found.', p_parent_job_id;
  end if;

  -- 4. CRITICAL: Acquire Order-Level Advisory Lock FIRST to serialize all visits for this order
  -- Acquiring this lock first guarantees consistent lock ordering across all concurrent requests
  perform pg_advisory_xact_lock(hashtext('recollection_' || v_parent_order_id::text));

  -- 5. Lock parent job row under the advisory lock
  select * into v_parent_job
  from public.collection_jobs
  where id = p_parent_job_id
  for update;

  -- 6. RECOLLECTION IDEMPOTENCY CHECK (EXPLICIT IDEMPOTENCY KEY & PAYLOAD CONSISTENCY):
  -- Check whether the idempotency key already exists BEFORE validating the parent job's current status.
  -- This guarantees that legitimate retries of an already-scheduled recollection succeed even if the
  -- parent job transitions to an otherwise ineligible status later.
  select * into v_existing_recollection
  from public.collection_jobs
  where idempotency_key = v_normalized_key;

  if found then
    -- Ownership validation: Verify existing record belongs to the requested parent job and order
    if v_existing_recollection.parent_job_id is distinct from p_parent_job_id or
       v_existing_recollection.order_id is distinct from v_parent_job.order_id or
       v_existing_recollection.is_recollection is not true then
      raise exception 'Idempotency key % has already been used for a different parent job or order.', v_normalized_key;
    end if;

    -- Request payload consistency validation:
    -- Verify recollection_reason, scheduled_date, scheduled_slot, and priority match the original request
    if v_existing_recollection.recollection_reason is distinct from v_normalized_reason or
       v_existing_recollection.scheduled_date is distinct from v_normalized_date or
       v_existing_recollection.scheduled_slot is distinct from v_normalized_slot or
       v_existing_recollection.priority is distinct from v_normalized_priority then
      raise exception 'Idempotency key % has already been used with different request parameters (reason, date, slot, or priority).', v_normalized_key;
    end if;

    return jsonb_build_object(
      'success', true,
      'already_exists', true,
      'job_id', v_existing_recollection.id,
      'job_code', v_existing_recollection.job_code,
      'parent_job_id', v_existing_recollection.parent_job_id,
      'order_id', v_existing_recollection.order_id,
      'visit_number', v_existing_recollection.visit_number,
      'status', v_existing_recollection.status,
      'scheduled_date', v_existing_recollection.scheduled_date,
      'scheduled_slot', v_existing_recollection.scheduled_slot,
      'priority', v_existing_recollection.priority,
      'recollection_reason', v_existing_recollection.recollection_reason,
      'idempotency_key', v_existing_recollection.idempotency_key,
      'message', 'Recollection job already exists for this idempotency key.'
    );
  end if;

  -- 7. Validate Parent Job Status for New Recollection Creation
  -- Evaluated ONLY when the idempotency key does not already exist.
  -- Recollections are clinically and operationally valid only after a collection attempt or failure.
  if v_parent_job.status not in ('SAMPLE_COLLECTED', 'HANDED_OVER', 'COMPLETED', 'FAILED') then
    raise exception 'Cannot create recollection for parent job in status %. A recollection requires a prior collected, handed-over, completed or failed visit.',
      v_parent_job.status;
  end if;

  -- 8. Deterministically calculate next visit number for the order under lock
  select coalesce(max(visit_number), 1) + 1 into v_next_visit
  from public.collection_jobs
  where order_id = v_parent_order_id;

  v_new_job_code := 'JOB-' || to_char(now(), 'YYYYMMDD') || '-REC-' || upper(substring(replace(v_new_job_id::text, '-', ''), 1, 4));

  -- 9. Insert child recollection job with explicit idempotency key
  insert into public.collection_jobs (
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
    parent_job_id,
    recollection_reason,
    idempotency_key,
    special_instructions
  ) values (
    v_new_job_id,
    v_new_job_code,
    v_parent_job.order_id,
    v_parent_job.patient_id,
    null,
    'PENDING_ASSIGNMENT',
    v_normalized_priority,
    v_parent_job.city,
    v_normalized_date,
    v_normalized_slot,
    v_next_visit,
    true,
    v_parent_job.id,
    v_normalized_reason,
    v_normalized_key,
    'Recollection for Visit #' || v_parent_job.visit_number || ' (Parent Job: ' || v_parent_job.job_code || '). Reason: ' || v_normalized_reason
  )
  on conflict (idempotency_key) do nothing
  returning * into v_existing_recollection;

  if not found then
    select * into v_existing_recollection
    from public.collection_jobs
    where idempotency_key = v_normalized_key;

    -- Ownership validation on concurrent conflict resolution
    if v_existing_recollection.parent_job_id is distinct from p_parent_job_id or
       v_existing_recollection.order_id is distinct from v_parent_job.order_id or
       v_existing_recollection.is_recollection is not true then
      raise exception 'Idempotency key % has already been used for a different parent job or order.', v_normalized_key;
    end if;

    -- Request payload consistency validation on concurrent conflict resolution
    if v_existing_recollection.recollection_reason is distinct from v_normalized_reason or
       v_existing_recollection.scheduled_date is distinct from v_normalized_date or
       v_existing_recollection.scheduled_slot is distinct from v_normalized_slot or
       v_existing_recollection.priority is distinct from v_normalized_priority then
      raise exception 'Idempotency key % has already been used with different request parameters (reason, date, slot, or priority).', v_normalized_key;
    end if;

    return jsonb_build_object(
      'success', true,
      'already_exists', true,
      'job_id', v_existing_recollection.id,
      'job_code', v_existing_recollection.job_code,
      'parent_job_id', v_existing_recollection.parent_job_id,
      'order_id', v_existing_recollection.order_id,
      'visit_number', v_existing_recollection.visit_number,
      'status', v_existing_recollection.status,
      'scheduled_date', v_existing_recollection.scheduled_date,
      'scheduled_slot', v_existing_recollection.scheduled_slot,
      'priority', v_existing_recollection.priority,
      'recollection_reason', v_existing_recollection.recollection_reason,
      'idempotency_key', v_existing_recollection.idempotency_key,
      'message', 'Recollection job already exists for this idempotency key.'
    );
  end if;

  return jsonb_build_object(
    'success', true,
    'already_exists', false,
    'job_id', v_new_job_id,
    'job_code', v_new_job_code,
    'parent_job_id', v_parent_job.id,
    'order_id', v_parent_job.order_id,
    'visit_number', v_next_visit,
    'status', 'PENDING_ASSIGNMENT',
    'scheduled_date', v_normalized_date,
    'scheduled_slot', v_normalized_slot,
    'priority', v_normalized_priority,
    'recollection_reason', v_normalized_reason,
    'idempotency_key', v_normalized_key
  );
end;
$$ language plpgsql security definer set search_path = public, pg_temp;

revoke execute on function public.create_recollection_job(uuid, text, text, text, text, text) from public;
grant execute on function public.create_recollection_job(uuid, text, text, text, text, text) to authenticated, service_role;


-- RPC 8: get_patient_collection_job_tracking
-- Safe patient-facing tracking RPC with strict staff privacy protection & lifecycle-based field visibility
create or replace function public.get_patient_collection_job_tracking(
  p_order_id uuid
) returns jsonb as $$
declare
  v_order public.orders%rowtype;
  v_is_auth boolean := false;
  v_jobs jsonb;
begin
  if auth.uid() is null and auth.role() is distinct from 'service_role' then
    raise exception 'Authentication required to access order tracking.';
  end if;

  select * into v_order
  from public.orders
  where id = p_order_id;

  if not found then
    raise exception 'Unauthorized or order % was not found.', p_order_id;
  end if;

  -- Authorization: User must own the order or patient account, or be Admin/Ops
  if auth.role() = 'service_role' or
     public.check_is_admin() is true or
     public.check_is_operations_staff() is true then
    v_is_auth := true;
  elsif auth.uid() is not null and (
    v_order.user_id = auth.uid() or
    v_order.patient_id in (select p.id from public.patients p where p.user_id = auth.uid())
  ) then
    v_is_auth := true;
  end if;

  if not v_is_auth then
    raise exception 'Unauthorized or order % was not found.', p_order_id;
  end if;

  -- Build curated tracking payload:
  -- Staff phone and vehicle numbers are exposed ONLY while job is actively accepted/en route/in progress.
  -- Once handed over or completed, direct staff contact details are redacted to protect employee privacy.
  -- Internal administrative notes, employee codes, and capacity limits are NEVER exposed.
  select jsonb_agg(
    jsonb_build_object(
      'job_id', cj.id,
      'job_code', cj.job_code,
      'status', cj.status,
      'priority', cj.priority,
      'scheduled_date', cj.scheduled_date,
      'scheduled_slot', cj.scheduled_slot,
      'visit_number', cj.visit_number,
      'is_recollection', cj.is_recollection,
      'assigned_at', cj.assigned_at,
      'accepted_at', cj.accepted_at,
      'en_route_at', cj.en_route_at,
      'arrived_at', cj.arrived_at,
      'collected_at', cj.collected_at,
      'handed_over_at', cj.handed_over_at,
      'completed_at', cj.completed_at,
      'phlebotomist', case
        -- Not yet accepted by phlebotomist: Hide staff identity to prevent confusion on re-dispatch
        when cj.phlebotomist_id is null or cj.status in ('PENDING_ASSIGNMENT', 'ASSIGNED', 'CANCELLED') then null
        -- Actively executing in field: Expose display name, direct phone, and vehicle for patient coordination
        when cj.status in ('ACCEPTED', 'EN_ROUTE', 'ARRIVED', 'IN_PROGRESS', 'SAMPLE_COLLECTED') then
          jsonb_build_object(
            'display_name', ph.full_name,
            'phone', ph.phone,
            'vehicle_type', ph.vehicle_type,
            'vehicle_number', ph.vehicle_number
          )
        -- Field collection completed (handed over to lab or completed): Redact phone and vehicle
        else
          jsonb_build_object(
            'display_name', ph.full_name,
            'phone', null,
            'vehicle_type', ph.vehicle_type,
            'vehicle_number', null
          )
      end
    ) order by cj.visit_number asc
  ) into v_jobs
  from public.collection_jobs cj
  left join public.phlebotomists ph on ph.id = cj.phlebotomist_id
  where cj.order_id = p_order_id;

  return jsonb_build_object(
    'order_id', p_order_id,
    'order_code', v_order.order_code,
    'order_status', v_order.order_status,
    'scheduled_date', v_order.scheduled_date,
    'scheduled_slot', v_order.scheduled_slot,
    'collection_jobs', coalesce(v_jobs, '[]'::jsonb)
  );
end;
$$ language plpgsql security definer set search_path = public, pg_temp;

revoke execute on function public.get_patient_collection_job_tracking(uuid) from public;
grant execute on function public.get_patient_collection_job_tracking(uuid) to authenticated, service_role;

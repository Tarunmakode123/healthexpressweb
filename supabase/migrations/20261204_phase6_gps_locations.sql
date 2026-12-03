-- Phase 6: GPS & Maps — Active-Journey Location Sharing, Patient Trip View & Operations Fleet View
-- Privacy-by-default:
--   - Phlebotomists share location only while assigned to an active EN_ROUTE job and not OFF_DUTY.
--   - Patients can view location ONLY via get_patient_active_trip_location(order_id) while status = 'EN_ROUTE'.
--   - Admins & Operations can monitor authorized active locations via get_operations_fleet_locations().

create table if not exists public.phlebotomist_locations (
  phlebotomist_id uuid primary key references public.phlebotomists(id) on delete cascade,
  active_job_id uuid null references public.collection_jobs(id) on delete set null,
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  accuracy_meters double precision null check (accuracy_meters >= 0),
  is_sharing boolean not null default false,
  recorded_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_phlebotomist_locations_active_job
  on public.phlebotomist_locations(active_job_id)
  where is_sharing = true;

revoke all on public.phlebotomist_locations from public, anon;
grant select on public.phlebotomist_locations to authenticated, service_role;

alter table public.phlebotomist_locations enable row level security;

drop policy if exists "Admins and ops can view phlebotomist locations" on public.phlebotomist_locations;
create policy "Admins and ops can view phlebotomist locations" on public.phlebotomist_locations
  for select using (
    public.check_is_admin() = true or public.check_is_operations_staff() = true
  );

drop policy if exists "Phlebotomists can view own location" on public.phlebotomist_locations;
create policy "Phlebotomists can view own location" on public.phlebotomist_locations
  for select using (
    phlebotomist_id = public.get_current_phlebotomist_id()
  );

-- RPC 1: Upsert active-journey location (phlebotomist only, EN_ROUTE job only)
create or replace function public.upsert_phlebotomist_location(
  p_job_id uuid,
  p_latitude double precision,
  p_longitude double precision,
  p_accuracy_meters double precision default null
) returns jsonb as $$
declare
  v_phleb public.phlebotomists%rowtype;
  v_job public.collection_jobs%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Authentication required.';
  end if;

  if p_latitude is null or p_longitude is null
     or p_latitude < -90 or p_latitude > 90
     or p_longitude < -180 or p_longitude > 180 then
    raise exception 'Invalid GPS coordinates.';
  end if;

  select * into v_phleb
  from public.phlebotomists
  where user_id = auth.uid()
    and is_active = true;

  if not found then
    raise exception 'No active phlebotomist profile associated with current account.';
  end if;

  if v_phleb.availability_status = 'OFF_DUTY' then
    raise exception 'Cannot share location while OFF_DUTY.';
  end if;

  select * into v_job
  from public.collection_jobs
  where id = p_job_id
    and phlebotomist_id = v_phleb.id;

  if not found then
    raise exception 'Assigned collection job not found.';
  end if;

  if v_job.status <> 'EN_ROUTE' then
    raise exception 'Location sharing is only permitted while job status is EN_ROUTE.';
  end if;

  insert into public.phlebotomist_locations (
    phlebotomist_id,
    active_job_id,
    latitude,
    longitude,
    accuracy_meters,
    is_sharing,
    recorded_at,
    updated_at
  ) values (
    v_phleb.id,
    v_job.id,
    p_latitude,
    p_longitude,
    case when p_accuracy_meters is not null and p_accuracy_meters >= 0 then p_accuracy_meters else null end,
    true,
    now(),
    now()
  )
  on conflict (phlebotomist_id) do update set
    active_job_id = excluded.active_job_id,
    latitude = excluded.latitude,
    longitude = excluded.longitude,
    accuracy_meters = excluded.accuracy_meters,
    is_sharing = true,
    recorded_at = now(),
    updated_at = now();

  return jsonb_build_object(
    'success', true,
    'phlebotomist_id', v_phleb.id,
    'active_job_id', v_job.id,
    'recorded_at', now()
  );
end;
$$ language plpgsql security definer set search_path = public, pg_temp;

revoke execute on function public.upsert_phlebotomist_location(uuid, double precision, double precision, double precision) from public;
grant execute on function public.upsert_phlebotomist_location(uuid, double precision, double precision, double precision) to authenticated, service_role;

-- RPC 2: Stop active-journey location sharing
create or replace function public.stop_phlebotomist_location_sharing()
returns jsonb as $$
declare
  v_phleb_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Authentication required.';
  end if;

  v_phleb_id := public.get_current_phlebotomist_id();
  if v_phleb_id is null then
    raise exception 'No active phlebotomist profile associated with current account.';
  end if;

  update public.phlebotomist_locations
  set is_sharing = false,
      active_job_id = null,
      updated_at = now()
  where phlebotomist_id = v_phleb_id;

  return jsonb_build_object('success', true);
end;
$$ language plpgsql security definer set search_path = public, pg_temp;

revoke execute on function public.stop_phlebotomist_location_sharing() from public;
grant execute on function public.stop_phlebotomist_location_sharing() to authenticated, service_role;

-- RPC 3: Patient-scoped active trip location (ONLY when EN_ROUTE & sharing)
create or replace function public.get_patient_active_trip_location(
  p_order_id uuid
) returns jsonb as $$
declare
  v_order public.orders%rowtype;
  v_job public.collection_jobs%rowtype;
  v_loc public.phlebotomist_locations%rowtype;
  v_age_seconds integer;
begin
  if auth.uid() is null then
    raise exception 'Authentication required.';
  end if;

  select * into v_order
  from public.orders
  where id = p_order_id;

  if not found then
    raise exception 'Unauthorized or order not found.';
  end if;

  if not (
    v_order.user_id = auth.uid()
    or v_order.patient_id in (select p.id from public.patients p where p.user_id = auth.uid())
    or public.check_is_admin() is true
    or public.check_is_operations_staff() is true
  ) then
    raise exception 'Unauthorized or order not found.';
  end if;

  select * into v_job
  from public.collection_jobs
  where order_id = p_order_id
    and status = 'EN_ROUTE'
  order by visit_number desc
  limit 1;

  if not found or v_job.phlebotomist_id is null then
    return jsonb_build_object('active', false);
  end if;

  select * into v_loc
  from public.phlebotomist_locations
  where phlebotomist_id = v_job.phlebotomist_id
    and active_job_id = v_job.id
    and is_sharing = true;

  if not found then
    return jsonb_build_object(
      'active', true,
      'job_id', v_job.id,
      'job_code', v_job.job_code,
      'status', v_job.status,
      'location_available', false
    );
  end if;

  v_age_seconds := greatest(0, floor(extract(epoch from (now() - v_loc.recorded_at)))::integer);

  return jsonb_build_object(
    'active', true,
    'location_available', true,
    'job_id', v_job.id,
    'job_code', v_job.job_code,
    'status', v_job.status,
    'latitude', v_loc.latitude,
    'longitude', v_loc.longitude,
    'accuracy_meters', v_loc.accuracy_meters,
    'recorded_at', v_loc.recorded_at,
    'age_seconds', v_age_seconds,
    'is_stale', v_age_seconds > 120
  );
end;
$$ language plpgsql security definer set search_path = public, pg_temp;

revoke execute on function public.get_patient_active_trip_location(uuid) from public;
grant execute on function public.get_patient_active_trip_location(uuid) to authenticated, service_role;

-- RPC 4: Operations Fleet View (admin & operations staff only)
create or replace function public.get_operations_fleet_locations()
returns table (
  phlebotomist_id uuid,
  employee_code text,
  full_name text,
  active_city text,
  availability_status text,
  active_job_id uuid,
  active_job_code text,
  active_job_status text,
  is_sharing boolean,
  latitude double precision,
  longitude double precision,
  accuracy_meters double precision,
  recorded_at timestamptz,
  age_seconds integer,
  is_stale boolean
) as $$
begin
  if not (public.check_is_admin() is true or public.check_is_operations_staff() is true) then
    raise exception 'Unauthorized: Operations or Admin access required.';
  end if;

  return query
  select
    ph.id as phlebotomist_id,
    ph.employee_code,
    ph.full_name,
    ph.active_city,
    ph.availability_status,
    cj.id as active_job_id,
    cj.job_code as active_job_code,
    cj.status as active_job_status,
    coalesce(pl.is_sharing, false) as is_sharing,
    case when coalesce(pl.is_sharing, false) then pl.latitude else null end as latitude,
    case when coalesce(pl.is_sharing, false) then pl.longitude else null end as longitude,
    case when coalesce(pl.is_sharing, false) then pl.accuracy_meters else null end as accuracy_meters,
    pl.recorded_at,
    case
      when pl.recorded_at is not null
        then greatest(0, floor(extract(epoch from (now() - pl.recorded_at)))::integer)
      else null
    end as age_seconds,
    case
      when pl.recorded_at is not null
        then extract(epoch from (now() - pl.recorded_at)) > 120
      else true
    end as is_stale
  from public.phlebotomists ph
  left join public.phlebotomist_locations pl on pl.phlebotomist_id = ph.id
  left join public.collection_jobs cj on cj.id = pl.active_job_id
  where ph.is_active = true
  order by coalesce(pl.is_sharing, false) desc, ph.full_name asc;
end;
$$ language plpgsql security definer set search_path = public, pg_temp;

revoke execute on function public.get_operations_fleet_locations() from public;
grant execute on function public.get_operations_fleet_locations() to authenticated, service_role;

do $$
begin
  alter publication supabase_realtime add table public.phlebotomist_locations;
exception
  when others then null;
end $$;

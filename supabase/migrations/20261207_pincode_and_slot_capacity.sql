-- ============================================================
-- HEALTH EXPRESS — PINCODE SERVICEABILITY & SLOT CAPACITY LIMITS
-- Date: 2026-12-07
-- ============================================================

-- 1. TABLE: public.slot_capacity_settings (singleton config row id=1)
create table if not exists public.slot_capacity_settings (
  id integer primary key default 1 check (id = 1),
  strict_pincode_check boolean not null default false,
  max_bookings_per_slot integer not null default 12 check (max_bookings_per_slot >= 1 and max_bookings_per_slot <= 500),
  updated_at timestamptz not null default now()
);

insert into public.slot_capacity_settings (id, strict_pincode_check, max_bookings_per_slot)
values (1, false, 12)
on conflict (id) do nothing;

alter table public.slot_capacity_settings enable row level security;

drop policy if exists "Public can read slot capacity settings" on public.slot_capacity_settings;
create policy "Public can read slot capacity settings"
  on public.slot_capacity_settings
  for select
  to anon, authenticated
  using (true);

drop policy if exists "Admins update slot capacity settings" on public.slot_capacity_settings;
create policy "Admins update slot capacity settings"
  on public.slot_capacity_settings
  for all
  to authenticated
  using (public.check_is_admin() is true)
  with check (public.check_is_admin() is true);

-- 2. TABLE: public.serviceable_pincodes
create table if not exists public.serviceable_pincodes (
  pincode text primary key check (pincode ~ '^\d{6}$'),
  city text not null default 'Bengaluru',
  area_name text null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_serviceable_pincodes_active on public.serviceable_pincodes(is_active, city);

alter table public.serviceable_pincodes enable row level security;

drop policy if exists "Public can read serviceable pincodes" on public.serviceable_pincodes;
create policy "Public can read serviceable pincodes"
  on public.serviceable_pincodes
  for select
  to anon, authenticated
  using (true);

drop policy if exists "Admins manage serviceable pincodes" on public.serviceable_pincodes;
create policy "Admins manage serviceable pincodes"
  on public.serviceable_pincodes
  for all
  to authenticated
  using (public.check_is_admin() is true)
  with check (public.check_is_admin() is true);

-- Seed core Bengaluru pincodes
insert into public.serviceable_pincodes (pincode, city, area_name, is_active) values
  ('560001', 'Bengaluru', 'MG Road / Shivajinagar', true),
  ('560008', 'Bengaluru', 'Ulsoor / Halasuru', true),
  ('560016', 'Bengaluru', 'KR Puram / Ramamurthy Nagar', true),
  ('560034', 'Bengaluru', 'Koramangala', true),
  ('560037', 'Bengaluru', 'Marathahalli / Kundalahalli', true),
  ('560038', 'Bengaluru', 'Indiranagar', true),
  ('560043', 'Bengaluru', 'Kalyan Nagar / Banaswadi', true),
  ('560048', 'Bengaluru', 'Mahadevapura / Whitefield', true),
  ('560066', 'Bengaluru', 'Whitefield', true),
  ('560076', 'Bengaluru', 'Bannerghatta Road / BTM', true),
  ('560078', 'Bengaluru', 'JP Nagar', true),
  ('560102', 'Bengaluru', 'HSR Layout', true),
  ('560103', 'Bengaluru', 'Bellandur / Sarjapur', true)
on conflict (pincode) do nothing;

-- 3. RPC: Check pincode serviceability
create or replace function public.check_pincode_serviceability(p_pincode text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_pin text := trim(coalesce(p_pincode, ''));
  v_cfg public.slot_capacity_settings%rowtype;
  v_row public.serviceable_pincodes%rowtype;
begin
  if v_pin !~ '^\d{6}$' then
    return jsonb_build_object('serviceable', false, 'reason', 'Enter a valid 6-digit pincode.');
  end if;

  select * into v_cfg from public.slot_capacity_settings where id = 1;
  select * into v_row from public.serviceable_pincodes where pincode = v_pin;

  if found then
    if v_row.is_active then
      return jsonb_build_object(
        'serviceable', true,
        'pincode', v_row.pincode,
        'city', v_row.city,
        'area_name', coalesce(v_row.area_name, v_row.city)
      );
    else
      return jsonb_build_object(
        'serviceable', false,
        'pincode', v_row.pincode,
        'reason', 'Home collection is temporarily paused for pincode ' || v_pin || '.'
      );
    end if;
  end if;

  if coalesce(v_cfg.strict_pincode_check, false) then
    return jsonb_build_object(
      'serviceable', false,
      'pincode', v_pin,
      'reason', 'Home collection is not yet available in pincode ' || v_pin || '.'
    );
  end if;

  -- Default non-strict mode: allow Bengaluru 560xxx pincodes
  if v_pin like '560%' then
    return jsonb_build_object(
      'serviceable', true,
      'pincode', v_pin,
      'city', 'Bengaluru',
      'area_name', 'Bengaluru Service Zone'
    );
  end if;

  return jsonb_build_object(
    'serviceable', false,
    'pincode', v_pin,
    'reason', 'Currently serving Bengaluru (560xxx) pincodes for doorstep collection.'
  );
end;
$$;

grant execute on function public.check_pincode_serviceability(text) to anon, authenticated, service_role;

-- 4. RPC: Get slot booking counts for a calendar date
create or replace function public.get_slot_availability(p_scheduled_date text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_date text := trim(coalesce(p_scheduled_date, ''));
  v_max integer := 12;
  v_counts jsonb;
begin
  select coalesce(max_bookings_per_slot, 12) into v_max
  from public.slot_capacity_settings
  where id = 1;

  select coalesce(jsonb_object_agg(slot_name, cnt), '{}'::jsonb) into v_counts
  from (
    select scheduled_slot as slot_name, count(*)::integer as cnt
    from public.orders
    where scheduled_date = v_date
      and order_status <> 'CANCELLED'
      and scheduled_slot is not null
    group by scheduled_slot
  ) t;

  return jsonb_build_object(
    'scheduled_date', v_date,
    'max_bookings_per_slot', coalesce(v_max, 12),
    'booked_counts', coalesce(v_counts, '{}'::jsonb)
  );
end;
$$;

grant execute on function public.get_slot_availability(text) to anon, authenticated, service_role;

-- ============================================================
-- HEALTH EXPRESS — SAVED ADDRESSES & FAMILY MEMBER PROFILES
-- Date: 2026-12-06
-- ============================================================

-- 1. TABLE: public.patient_addresses
create table if not exists public.patient_addresses (
  id uuid default gen_random_uuid() primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  label text not null default 'Home',
  flat_building text not null,
  street_area text not null,
  landmark text null,
  pincode text not null,
  city text not null default 'Bengaluru',
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_patient_addresses_user_id on public.patient_addresses(user_id, is_default desc, created_at desc);

alter table public.patient_addresses enable row level security;

drop policy if exists "Users manage own saved addresses" on public.patient_addresses;
create policy "Users manage own saved addresses"
  on public.patient_addresses
  for all
  to authenticated
  using (user_id = auth.uid() or public.check_is_admin() is true)
  with check (user_id = auth.uid());

-- 2. TABLE: public.family_members
create table if not exists public.family_members (
  id uuid default gen_random_uuid() primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  full_name text not null,
  relation text not null default 'Self',
  phone text null,
  email text null,
  age integer null check (age >= 0 and age <= 120),
  gender text null check (gender in ('Male', 'Female', 'Other')),
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_family_members_user_id on public.family_members(user_id, is_default desc, created_at desc);

alter table public.family_members enable row level security;

drop policy if exists "Users manage own family members" on public.family_members;
create policy "Users manage own family members"
  on public.family_members
  for all
  to authenticated
  using (user_id = auth.uid() or public.check_is_admin() is true)
  with check (user_id = auth.uid());

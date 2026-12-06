-- ============================================================
-- HEALTH EXPRESS — COD CASH RECONCILIATION (PHLEBOTOMIST -> ADMIN)
-- Date: 2026-12-06
-- ============================================================

create table if not exists public.cod_collections (
  id uuid default gen_random_uuid() primary key,
  order_id uuid not null unique references public.orders(id) on delete cascade,
  order_code text not null,
  collection_job_id uuid null references public.collection_jobs(id) on delete set null,
  phlebotomist_id uuid null references public.phlebotomists(id) on delete set null,
  collected_by_user_id uuid null references auth.users(id) on delete set null,
  amount numeric(10,2) not null check (amount >= 0),
  collection_method text not null default 'CASH' check (collection_method in ('CASH', 'UPI_QR')),
  upi_reference text null,
  notes text null,
  reconciliation_status text not null default 'COLLECTED_BY_PHLEBOTOMIST' check (
    reconciliation_status in ('COLLECTED_BY_PHLEBOTOMIST', 'SETTLED_WITH_ADMIN', 'DISPUTED')
  ),
  collected_at timestamptz not null default now(),
  settled_at timestamptz null,
  settled_by uuid null references auth.users(id) on delete set null,
  settlement_reference text null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_cod_collections_status_date on public.cod_collections(reconciliation_status, collected_at desc);
create index if not exists idx_cod_collections_phlebotomist on public.cod_collections(phlebotomist_id, reconciliation_status);

alter table public.cod_collections enable row level security;

drop policy if exists "Phlebotomists and admins view cod collections" on public.cod_collections;
create policy "Phlebotomists and admins view cod collections"
  on public.cod_collections
  for select
  to authenticated
  using (
    collected_by_user_id = auth.uid()
    or exists (
      select 1 from public.phlebotomists ph
      where ph.id = cod_collections.phlebotomist_id and ph.user_id = auth.uid()
    )
    or public.check_is_admin() is true
  );

drop policy if exists "Admins manage cod collections" on public.cod_collections;
create policy "Admins manage cod collections"
  on public.cod_collections
  for all
  to authenticated
  using (public.check_is_admin() is true)
  with check (public.check_is_admin() is true);

create or replace function public.phlebotomist_record_cod_collection(
  p_job_id uuid,
  p_collection_method text default 'CASH',
  p_upi_reference text default null,
  p_notes text default null
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_is_admin boolean := coalesce(public.check_is_admin(), false);
  v_job public.collection_jobs%rowtype;
  v_order public.orders%rowtype;
  v_phleb public.phlebotomists%rowtype;
  v_method text := upper(trim(coalesce(p_collection_method, 'CASH')));
  v_cod_id uuid;
begin
  if v_uid is null and not v_is_admin then
    raise exception 'Authentication required.';
  end if;

  if v_method not in ('CASH', 'UPI_QR') then
    raise exception 'Invalid COD collection method. Use CASH or UPI_QR.';
  end if;

  if v_method = 'UPI_QR' and coalesce(trim(p_upi_reference), '') = '' then
    raise exception 'Please enter the UPI transaction reference for UPI QR collection.';
  end if;

  select * into v_job from public.collection_jobs where id = p_job_id;
  if not found then
    raise exception 'Collection job not found.';
  end if;

  select * into v_phleb from public.phlebotomists where id = v_job.phlebotomist_id;
  if not v_is_admin and (v_phleb.user_id is distinct from v_uid) then
    raise exception 'Access denied: This collection job is not assigned to you.';
  end if;

  select * into v_order from public.orders where id = v_job.order_id for update;
  if not found then
    raise exception 'Linked order not found.';
  end if;

  if exists (select 1 from public.cod_collections where order_id = v_order.id) then
    return jsonb_build_object('success', true, 'already_recorded', true, 'order_id', v_order.id);
  end if;

  insert into public.cod_collections (
    order_id,
    order_code,
    collection_job_id,
    phlebotomist_id,
    collected_by_user_id,
    amount,
    collection_method,
    upi_reference,
    notes,
    reconciliation_status
  ) values (
    v_order.id,
    v_order.order_code,
    v_job.id,
    v_job.phlebotomist_id,
    v_uid,
    coalesce(v_order.total_amount, 0),
    v_method,
    nullif(trim(coalesce(p_upi_reference, '')), ''),
    nullif(trim(coalesce(p_notes, '')), ''),
    'COLLECTED_BY_PHLEBOTOMIST'
  )
  returning id into v_cod_id;

  update public.orders
  set payment_status = 'PAID', updated_at = now()
  where id = v_order.id and payment_status <> 'PAID';

  update public.payments
  set
    payment_status = 'PAID',
    payment_method = case when v_method = 'UPI_QR' then 'COD_UPI' else 'COD_CASH' end,
    updated_at = now()
  where order_id = v_order.id and payment_status <> 'PAID';

  return jsonb_build_object(
    'success', true,
    'already_recorded', false,
    'cod_collection_id', v_cod_id,
    'order_id', v_order.id,
    'amount', coalesce(v_order.total_amount, 0),
    'collection_method', v_method
  );
end;
$$;

revoke execute on function public.phlebotomist_record_cod_collection(uuid, text, text, text) from public, anon;
grant execute on function public.phlebotomist_record_cod_collection(uuid, text, text, text) to authenticated, service_role;

create or replace function public.admin_reconcile_cod_collection(
  p_collection_id uuid,
  p_status text,
  p_settlement_reference text default null,
  p_notes text default null
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin_id uuid := auth.uid();
  v_status text := upper(trim(coalesce(p_status, '')));
begin
  if coalesce(public.check_is_admin(), false) is not true then
    raise exception 'Unauthorized: Admin access required.';
  end if;

  if v_status not in ('SETTLED_WITH_ADMIN', 'DISPUTED', 'COLLECTED_BY_PHLEBOTOMIST') then
    raise exception 'Invalid reconciliation status: %', p_status;
  end if;

  update public.cod_collections
  set
    reconciliation_status = v_status,
    settled_at = case when v_status = 'SETTLED_WITH_ADMIN' then now() else null end,
    settled_by = case when v_status = 'SETTLED_WITH_ADMIN' then v_admin_id else null end,
    settlement_reference = coalesce(nullif(trim(coalesce(p_settlement_reference, '')), ''), settlement_reference),
    notes = coalesce(nullif(trim(coalesce(p_notes, '')), ''), notes),
    updated_at = now()
  where id = p_collection_id;

  if not found then
    raise exception 'COD collection record not found.';
  end if;

  return jsonb_build_object('success', true, 'reconciliation_status', v_status);
end;
$$;

revoke execute on function public.admin_reconcile_cod_collection(uuid, text, text, text) from public, anon;
grant execute on function public.admin_reconcile_cod_collection(uuid, text, text, text) to authenticated, service_role;

-- ============================================================
-- HEALTH EXPRESS — PRESCRIPTION-TO-CART 1-CLICK QUOTES
-- Date: 2026-12-06
-- ============================================================

create table if not exists public.prescription_quotes (
  id uuid default gen_random_uuid() primary key,
  enquiry_id uuid not null references public.enquiries(id) on delete cascade,
  enquiry_code text null,
  patient_id uuid not null references public.patients(id) on delete cascade,
  user_id uuid null references auth.users(id) on delete set null,
  items jsonb not null default '[]'::jsonb,
  total_amount numeric(10,2) not null default 0 check (total_amount >= 0),
  notes text null,
  status text not null default 'SENT' check (status in ('SENT', 'OPENED', 'CONVERTED', 'CANCELLED')),
  created_by uuid null references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_prescription_quotes_enquiry_id on public.prescription_quotes(enquiry_id);
create index if not exists idx_prescription_quotes_user_id on public.prescription_quotes(user_id);
create index if not exists idx_prescription_quotes_patient_id on public.prescription_quotes(patient_id);

alter table public.prescription_quotes enable row level security;

drop policy if exists "Users view own prescription quotes" on public.prescription_quotes;
create policy "Users view own prescription quotes"
  on public.prescription_quotes
  for select
  to authenticated
  using (
    user_id = auth.uid()
    or exists (
      select 1 from public.patients p
      where p.id = prescription_quotes.patient_id and p.user_id = auth.uid()
    )
    or public.check_is_admin() is true
  );

drop policy if exists "Users update own prescription quote status" on public.prescription_quotes;
create policy "Users update own prescription quote status"
  on public.prescription_quotes
  for update
  to authenticated
  using (
    user_id = auth.uid()
    or exists (
      select 1 from public.patients p
      where p.id = prescription_quotes.patient_id and p.user_id = auth.uid()
    )
    or public.check_is_admin() is true
  )
  with check (
    user_id = auth.uid()
    or exists (
      select 1 from public.patients p
      where p.id = prescription_quotes.patient_id and p.user_id = auth.uid()
    )
    or public.check_is_admin() is true
  );

drop policy if exists "Admins full access prescription quotes" on public.prescription_quotes;
create policy "Admins full access prescription quotes"
  on public.prescription_quotes
  for all
  to authenticated
  using (public.check_is_admin() is true)
  with check (public.check_is_admin() is true);

create or replace function public.admin_create_prescription_quote(
  p_enquiry_id uuid,
  p_items jsonb,
  p_total_amount numeric,
  p_notes text default null
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin_id uuid := auth.uid();
  v_enq public.enquiries%rowtype;
  v_patient_user_id uuid;
  v_quote_id uuid;
begin
  if coalesce(public.check_is_admin(), false) is not true then
    raise exception 'Unauthorized: Admin access required.';
  end if;

  if jsonb_typeof(coalesce(p_items, '[]'::jsonb)) <> 'array' or jsonb_array_length(coalesce(p_items, '[]'::jsonb)) = 0 then
    raise exception 'Please select at least one diagnostic test or service.';
  end if;

  select * into v_enq from public.enquiries where id = p_enquiry_id;
  if not found then
    raise exception 'Prescription enquiry not found.';
  end if;

  select user_id into v_patient_user_id from public.patients where id = v_enq.patient_id;

  -- Mark previous active quotes for this enquiry as superseded/cancelled
  update public.prescription_quotes
  set status = 'CANCELLED', updated_at = now()
  where enquiry_id = p_enquiry_id and status in ('SENT', 'OPENED');

  insert into public.prescription_quotes (
    enquiry_id,
    enquiry_code,
    patient_id,
    user_id,
    items,
    total_amount,
    notes,
    status,
    created_by
  ) values (
    v_enq.id,
    v_enq.enquiry_code,
    v_enq.patient_id,
    v_patient_user_id,
    p_items,
    greatest(0, coalesce(p_total_amount, 0)),
    nullif(trim(coalesce(p_notes, '')), ''),
    'SENT',
    v_admin_id
  )
  returning id into v_quote_id;

  update public.enquiries
  set status = case when status = 'pending_review' then 'contacted' else status end,
      updated_at = now()
  where id = p_enquiry_id;

  -- Notify patient in Notification Center
  if v_patient_user_id is not null or v_enq.patient_id is not null then
    insert into public.notifications (
      user_id,
      patient_id,
      type,
      category,
      title,
      message,
      link_tab,
      metadata
    ) values (
      v_patient_user_id,
      v_enq.patient_id,
      'order_update',
      'orders_actions',
      'Prescription Ready to Book: ' || coalesce(v_enq.enquiry_code, 'Rx'),
      'Our care team prepared your recommended tests (Total: ₹' || greatest(0, coalesce(p_total_amount, 0)) || '). Open Prescriptions to pay in 1 click.',
      'prescriptions',
      jsonb_build_object('enquiry_id', v_enq.id, 'quote_id', v_quote_id)
    );
  end if;

  return jsonb_build_object(
    'success', true,
    'quote_id', v_quote_id,
    'enquiry_id', v_enq.id,
    'enquiry_code', v_enq.enquiry_code
  );
end;
$$;

revoke execute on function public.admin_create_prescription_quote(uuid, jsonb, numeric, text) from public, anon;
grant execute on function public.admin_create_prescription_quote(uuid, jsonb, numeric, text) to authenticated, service_role;

-- ============================================================
-- HEALTH EXPRESS — REFUNDS & CANCELLATIONS SYSTEM (COD + ONLINE + WALLET)
-- Date: 2026-12-05
-- ============================================================

-- 1. TABLE: public.refund_requests
create table if not exists public.refund_requests (
  id uuid default gen_random_uuid() primary key,
  order_id uuid not null references public.orders(id) on delete cascade,
  order_code text not null,
  patient_id uuid not null references public.patients(id) on delete cascade,
  user_id uuid null references auth.users(id) on delete set null,
  payment_mode text not null default 'COD' check (payment_mode in ('LIVE', 'DEMO', 'COD')),
  payment_status_at_request text not null default 'PENDING' check (payment_status_at_request in ('PENDING', 'PAID', 'FAILED', 'REFUNDED')),
  refund_type text not null check (refund_type in ('CANCELLATION_NO_PAYMENT', 'RAZORPAY_ONLINE', 'COD_UPI_PAYOUT', 'WALLET_COINS')),
  requested_amount numeric(10,2) not null default 0 check (requested_amount >= 0),
  approved_amount numeric(10,2) null check (approved_amount >= 0),
  coins_to_restore numeric not null default 0,
  coins_restored boolean not null default false,
  reason text not null,
  customer_notes text null,
  payout_upi_id text null,
  payout_account_name text null,
  payout_utr text null,
  razorpay_payment_id text null,
  razorpay_refund_id text null,
  status text not null default 'REQUESTED' check (
    status in ('REQUESTED', 'APPROVED', 'PROCESSING', 'PROCESSED', 'REJECTED', 'FAILED', 'CANCELLED_ONLY')
  ),
  admin_notes text null,
  processed_by uuid null references auth.users(id) on delete set null,
  processed_at timestamptz null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_refund_requests_order_id on public.refund_requests(order_id);
create index if not exists idx_refund_requests_patient_id on public.refund_requests(patient_id);
create index if not exists idx_refund_requests_user_id on public.refund_requests(user_id);
create index if not exists idx_refund_requests_status_created on public.refund_requests(status, created_at desc);
create unique index if not exists idx_refund_requests_active_order
  on public.refund_requests(order_id)
  where (status not in ('REJECTED', 'FAILED'));

alter table public.refund_requests enable row level security;

drop policy if exists "Users can view own refund requests" on public.refund_requests;
create policy "Users can view own refund requests"
  on public.refund_requests
  for select
  to authenticated
  using (
    user_id = auth.uid()
    or exists (
      select 1 from public.patients p
      where p.id = refund_requests.patient_id and p.user_id = auth.uid()
    )
    or public.check_is_admin() is true
  );

drop policy if exists "Admins have full access to refund requests" on public.refund_requests;
create policy "Admins have full access to refund requests"
  on public.refund_requests
  for all
  to authenticated
  using (public.check_is_admin() is true)
  with check (public.check_is_admin() is true);

-- Keep updated_at fresh
create or replace function public.touch_refund_requests_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_refund_requests_updated_at on public.refund_requests;
create trigger trg_refund_requests_updated_at
  before update on public.refund_requests
  for each row execute function public.touch_refund_requests_updated_at();

-- 2. HELPER: Cancel linked active collection jobs safely when order cancels
create or replace function public.cancel_order_collection_jobs_internal(
  p_order_id uuid,
  p_actor_id uuid default null,
  p_reason text default 'Order cancelled by customer/admin'
) returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.collection_jobs
  set
    status = 'CANCELLED',
    cancelled_at = coalesce(cancelled_at, now()),
    cancelled_by = coalesce(cancelled_by, p_actor_id),
    cancellation_reason = coalesce(cancellation_reason, p_reason),
    updated_at = now()
  where order_id = p_order_id
    and status in ('PENDING_ASSIGNMENT', 'ASSIGNED', 'ACCEPTED', 'EN_ROUTE', 'ARRIVED', 'RESCHEDULED');
end;
$$;

-- 3. RPC: User / Admin requests cancellation or refund (COD + Online + Wallet)
create or replace function public.request_order_cancellation_or_refund(
  p_order_id uuid,
  p_reason text,
  p_customer_notes text default null,
  p_refund_preference text default 'ORIGINAL_SOURCE',
  p_payout_upi_id text default null,
  p_payout_account_name text default null
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_is_admin boolean := coalesce(public.check_is_admin(), false);
  v_order public.orders%rowtype;
  v_payment public.payments%rowtype;
  v_job_status text;
  v_payment_mode text;
  v_refund_type text;
  v_initial_status text;
  v_requested_amount numeric(10,2);
  v_requires_admin_dispatch_review boolean := false;
  v_coins_redeemed numeric := 0;
  v_coins_restored boolean := false;
  v_restore_res jsonb;
  v_refund_id uuid;
begin
  if v_uid is null and not v_is_admin then
    raise exception 'Authentication required to cancel or request a refund.';
  end if;

  if coalesce(trim(p_reason), '') = '' then
    raise exception 'Please provide a reason for cancellation or refund.';
  end if;

  select * into v_order
  from public.orders
  where id = p_order_id
  for update;

  if not found then
    raise exception 'Order not found.';
  end if;

  if not v_is_admin then
    if v_order.user_id is distinct from v_uid
       and not exists (
         select 1 from public.patients p
         where p.id = v_order.patient_id and p.user_id = v_uid
       ) then
      raise exception 'Access denied: This order does not belong to your account.';
    end if;
  end if;

  if v_order.order_status = 'CANCELLED' then
    raise exception 'This order is already cancelled.';
  end if;

  if v_order.order_status = 'COMPLETED' then
    raise exception 'Completed orders cannot be cancelled online. Please contact support.';
  end if;

  if exists (
    select 1 from public.refund_requests
    where order_id = p_order_id and status not in ('REJECTED', 'FAILED')
  ) then
    raise exception 'A cancellation or refund request already exists for this order.';
  end if;

  -- Check collection job state
  select status into v_job_status
  from public.collection_jobs
  where order_id = p_order_id
  order by created_at desc
  limit 1;

  if v_job_status in ('IN_PROGRESS', 'SAMPLE_COLLECTED', 'HANDED_OVER_TO_LAB', 'LAB_RECEIVED', 'COMPLETED') then
    raise exception 'Sample collection has already started or completed (%). Please contact support.', v_job_status;
  end if;

  if v_job_status in ('EN_ROUTE', 'ARRIVED') and not v_is_admin then
    v_requires_admin_dispatch_review := true;
  end if;

  -- Load latest payment row if present
  select * into v_payment
  from public.payments
  where order_id = p_order_id
  order by created_at desc
  limit 1;

  v_payment_mode := coalesce(v_payment.payment_mode, 'COD');

  -- Check redeemed wallet coins for this order
  select coalesce(abs(coins), 0) into v_coins_redeemed
  from public.wallet_transactions
  where reference_id = p_order_id::text and transaction_type = 'redeemed'
  limit 1;

  -- Determine refund path
  if v_order.payment_status <> 'PAID' then
    -- COD pending or unpaid online order: no money to refund
    v_refund_type := 'CANCELLATION_NO_PAYMENT';
    v_requested_amount := 0;
    v_initial_status := case when v_requires_admin_dispatch_review then 'REQUESTED' else 'CANCELLED_ONLY' end;
  elsif v_payment_mode = 'COD' then
    -- COD already collected/paid by customer
    if p_refund_preference = 'WALLET_COINS' then
      v_refund_type := 'WALLET_COINS';
    else
      if coalesce(trim(p_payout_upi_id), '') = '' then
        raise exception 'Please enter a valid UPI ID for your COD refund payout.';
      end if;
      v_refund_type := 'COD_UPI_PAYOUT';
    end if;
    v_requested_amount := coalesce(v_order.total_amount, 0);
    v_initial_status := 'REQUESTED';
  else
    -- Online Razorpay (LIVE or DEMO)
    if p_refund_preference = 'WALLET_COINS' then
      v_refund_type := 'WALLET_COINS';
    else
      v_refund_type := 'RAZORPAY_ONLINE';
    end if;
    v_requested_amount := coalesce(v_order.total_amount, 0);
    v_initial_status := 'REQUESTED';
  end if;

  -- If dispatch review is not blocking, cancel the order & collection job immediately
  if not v_requires_admin_dispatch_review then
    update public.orders
    set order_status = 'CANCELLED', updated_at = now()
    where id = p_order_id;

    perform public.cancel_order_collection_jobs_internal(p_order_id, v_uid, trim(p_reason));

    if v_coins_redeemed > 0 then
      v_restore_res := public.restore_wallet_coins_atomic(
        v_order.patient_id,
        p_order_id,
        'Restored Health Coins from cancelled order ' || v_order.order_code
      );
      v_coins_restored := coalesce((v_restore_res->>'success')::boolean, false);
    end if;
  end if;

  insert into public.refund_requests (
    order_id,
    order_code,
    patient_id,
    user_id,
    payment_mode,
    payment_status_at_request,
    refund_type,
    requested_amount,
    coins_to_restore,
    coins_restored,
    reason,
    customer_notes,
    payout_upi_id,
    payout_account_name,
    razorpay_payment_id,
    status
  ) values (
    v_order.id,
    v_order.order_code,
    v_order.patient_id,
    coalesce(v_order.user_id, v_uid),
    v_payment_mode,
    v_order.payment_status,
    v_refund_type,
    v_requested_amount,
    v_coins_redeemed,
    v_coins_restored,
    trim(p_reason),
    nullif(trim(coalesce(p_customer_notes, '')), ''),
    nullif(trim(coalesce(p_payout_upi_id, '')), ''),
    nullif(trim(coalesce(p_payout_account_name, '')), ''),
    v_payment.razorpay_payment_id,
    v_initial_status
  )
  returning id into v_refund_id;

  return jsonb_build_object(
    'success', true,
    'refund_id', v_refund_id,
    'status', v_initial_status,
    'refund_type', v_refund_type,
    'requested_amount', v_requested_amount,
    'coins_restored', v_coins_restored,
    'requires_dispatch_review', v_requires_admin_dispatch_review
  );
end;
$$;

revoke execute on function public.request_order_cancellation_or_refund(uuid, text, text, text, text, text) from public, anon;
grant execute on function public.request_order_cancellation_or_refund(uuid, text, text, text, text, text) to authenticated, service_role;

-- 4. RPC: Admin processes manual refunds (Reject, Wallet Coins credit, COD UPI payout, Cancel-only)
create or replace function public.admin_process_manual_refund(
  p_refund_id uuid,
  p_action text,
  p_approved_amount numeric default null,
  p_payout_utr text default null,
  p_admin_notes text default null
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin_id uuid := auth.uid();
  v_req public.refund_requests%rowtype;
  v_order public.orders%rowtype;
  v_coins_per_rupee numeric := 10;
  v_refund_rupees numeric(10,2);
  v_coins_credit numeric;
  v_restore_res jsonb;
  v_wallet_res jsonb;
begin
  if coalesce(public.check_is_admin(), false) is not true then
    raise exception 'Unauthorized: Admin access required.';
  end if;

  select * into v_req
  from public.refund_requests
  where id = p_refund_id
  for update;

  if not found then
    raise exception 'Refund request not found.';
  end if;

  if v_req.status in ('PROCESSED', 'REJECTED', 'CANCELLED_ONLY') then
    raise exception 'Refund request is already finalized with status %.', v_req.status;
  end if;

  select * into v_order from public.orders where id = v_req.order_id for update;

  if p_action = 'REJECT' then
    update public.refund_requests
    set
      status = 'REJECTED',
      admin_notes = nullif(trim(coalesce(p_admin_notes, '')), ''),
      processed_by = v_admin_id,
      processed_at = now()
    where id = p_refund_id;

    return jsonb_build_object('success', true, 'status', 'REJECTED');
  end if;

  -- Ensure order and collection job are cancelled for any approval action
  update public.orders
  set order_status = 'CANCELLED', updated_at = now()
  where id = v_req.order_id;

  perform public.cancel_order_collection_jobs_internal(v_req.order_id, v_admin_id, v_req.reason);

  -- Restore redeemed coins if not already restored
  if v_req.coins_to_restore > 0 and not v_req.coins_restored then
    v_restore_res := public.restore_wallet_coins_atomic(
      v_req.patient_id,
      v_req.order_id,
      'Restored Health Coins from refunded order ' || v_req.order_code
    );
  end if;

  if p_action = 'CANCEL_ONLY' then
    update public.refund_requests
    set
      status = 'CANCELLED_ONLY',
      approved_amount = 0,
      coins_restored = case when v_req.coins_to_restore > 0 then true else v_req.coins_restored end,
      admin_notes = nullif(trim(coalesce(p_admin_notes, '')), ''),
      processed_by = v_admin_id,
      processed_at = now()
    where id = p_refund_id;

    return jsonb_build_object('success', true, 'status', 'CANCELLED_ONLY');
  end if;

  v_refund_rupees := coalesce(p_approved_amount, v_req.requested_amount, v_order.total_amount, 0);
  if v_refund_rupees <= 0 or v_refund_rupees > v_order.total_amount then
    raise exception 'Approved refund amount must be between 1 and %.', v_order.total_amount;
  end if;

  if p_action = 'APPROVE_WALLET_COINS' then
    select coalesce(coins_per_rupee, 10) into v_coins_per_rupee
    from public.wallet_settings
    limit 1;

    v_coins_credit := round(v_refund_rupees * coalesce(v_coins_per_rupee, 10));

    v_wallet_res := public.admin_adjust_wallet_coins_atomic(
      v_req.patient_id,
      v_coins_credit,
      'admin_credit',
      'Refund credit for Order ' || v_req.order_code || ' (₹' || v_refund_rupees || ')'
    );

    update public.orders
    set payment_status = 'REFUNDED', updated_at = now()
    where id = v_req.order_id;

    update public.payments
    set payment_status = 'REFUNDED', updated_at = now()
    where order_id = v_req.order_id and payment_status = 'PAID';

    update public.refund_requests
    set
      status = 'PROCESSED',
      refund_type = 'WALLET_COINS',
      approved_amount = v_refund_rupees,
      coins_restored = case when v_req.coins_to_restore > 0 then true else v_req.coins_restored end,
      admin_notes = nullif(trim(coalesce(p_admin_notes, '')), ''),
      processed_by = v_admin_id,
      processed_at = now()
    where id = p_refund_id;

    return jsonb_build_object(
      'success', true,
      'status', 'PROCESSED',
      'coins_credited', v_coins_credit,
      'approved_amount', v_refund_rupees
    );
  elsif p_action = 'MARK_COD_UPI_PAID' then
    if coalesce(trim(p_payout_utr), '') = '' then
      raise exception 'Please enter the UPI / Bank UTR reference number.';
    end if;

    update public.orders
    set payment_status = 'REFUNDED', updated_at = now()
    where id = v_req.order_id;

    update public.payments
    set payment_status = 'REFUNDED', updated_at = now()
    where order_id = v_req.order_id and payment_status = 'PAID';

    update public.refund_requests
    set
      status = 'PROCESSED',
      approved_amount = v_refund_rupees,
      payout_utr = trim(p_payout_utr),
      coins_restored = case when v_req.coins_to_restore > 0 then true else v_req.coins_restored end,
      admin_notes = nullif(trim(coalesce(p_admin_notes, '')), ''),
      processed_by = v_admin_id,
      processed_at = now()
    where id = p_refund_id;

    return jsonb_build_object(
      'success', true,
      'status', 'PROCESSED',
      'payout_utr', trim(p_payout_utr),
      'approved_amount', v_refund_rupees
    );
  else
    raise exception 'Unsupported refund action: %', p_action;
  end if;
end;
$$;

revoke execute on function public.admin_process_manual_refund(uuid, text, numeric, text, text) from public, anon;
grant execute on function public.admin_process_manual_refund(uuid, text, numeric, text, text) to authenticated, service_role;

-- ============================================================
-- HEALTH EXPRESS — PARTIAL ITEM CANCELLATION & DOORSTEP ADD-ONS
-- Date: 2026-12-07
-- ============================================================

create table if not exists public.order_item_adjustments (
  id uuid default gen_random_uuid() primary key,
  order_id uuid not null references public.orders(id) on delete cascade,
  order_code text not null,
  adjustment_type text not null check (adjustment_type in ('REMOVE_ITEM', 'ADD_ITEM')),
  item_snapshot jsonb not null,
  delta_amount numeric(10,2) not null,
  reason text null,
  actor_id uuid null references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_order_item_adjustments_order_id on public.order_item_adjustments(order_id, created_at desc);

alter table public.order_item_adjustments enable row level security;

drop policy if exists "Users and admins view order item adjustments" on public.order_item_adjustments;
create policy "Users and admins view order item adjustments"
  on public.order_item_adjustments
  for select
  to authenticated
  using (
    public.check_is_admin() is true
    or exists (
      select 1 from public.orders o
      where o.id = order_item_adjustments.order_id and o.user_id = auth.uid()
    )
  );

create or replace function public.adjust_order_items(
  p_order_id uuid,
  p_action text,
  p_item_index integer default null,
  p_new_item jsonb default null,
  p_reason text default null
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_is_admin boolean := coalesce(public.check_is_admin(), false);
  v_is_assigned_phleb boolean := false;
  v_order public.orders%rowtype;
  v_items jsonb;
  v_len integer;
  v_target_item jsonb;
  v_unit_price numeric(10,2);
  v_qty integer;
  v_line_total numeric(10,2);
  v_new_items jsonb := '[]'::jsonb;
  v_i integer;
  v_new_total numeric(10,2);
  v_payment public.payments%rowtype;
  v_partial_refund_id uuid;
  v_action text := upper(trim(coalesce(p_action, '')));
begin
  if v_uid is null then
    raise exception 'Authentication required.';
  end if;

  if not v_is_admin then
    select exists (
      select 1
      from public.collection_jobs cj
      join public.phlebotomists ph on ph.id = cj.phlebotomist_id
      where cj.order_id = p_order_id
        and ph.user_id = v_uid
        and cj.status not in ('CANCELLED', 'COMPLETED', 'LAB_RECEIVED')
    ) into v_is_assigned_phleb;

    if not v_is_assigned_phleb then
      raise exception 'Unauthorized: Admin or assigned phlebotomist access required.';
    end if;
  end if;

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'Order not found.';
  end if;

  if v_order.order_status in ('CANCELLED', 'COMPLETED') then
    raise exception 'Cannot modify items on a % order.', v_order.order_status;
  end if;

  v_items := case when jsonb_typeof(v_order.items) = 'array' then v_order.items else '[]'::jsonb end;
  v_len := jsonb_array_length(v_items);

  if v_action = 'REMOVE_ITEM' then
    if v_len <= 1 then
      raise exception 'Cannot remove the only remaining test. Use full Order Cancellation instead.';
    end if;

    if p_item_index is null or p_item_index < 0 or p_item_index >= v_len then
      raise exception 'Invalid item index.';
    end if;

    v_target_item := v_items->p_item_index;
    v_qty := greatest(1, coalesce((v_target_item->>'quantity')::integer, 1));
    v_unit_price := coalesce(
      nullif((v_target_item->>'discount_price')::numeric, 0),
      (v_target_item->>'unit_price')::numeric,
      (v_target_item->>'price')::numeric,
      0
    );
    v_line_total := round(v_unit_price * v_qty, 2);

    for v_i in 0 .. (v_len - 1) loop
      if v_i <> p_item_index then
        v_new_items := v_new_items || jsonb_build_array(v_items->v_i);
      end if;
    end loop;

    v_new_total := greatest(0, round(v_order.total_amount - v_line_total, 2));

    update public.orders
    set items = v_new_items, total_amount = v_new_total, updated_at = now()
    where id = p_order_id;

    insert into public.order_item_adjustments (
      order_id, order_code, adjustment_type, item_snapshot, delta_amount, reason, actor_id
    ) values (
      v_order.id, v_order.order_code, 'REMOVE_ITEM', v_target_item, -v_line_total,
      coalesce(nullif(trim(coalesce(p_reason, '')), ''), 'Partial test removed from booking'), v_uid
    );

    -- Queue partial refund request if order is already PAID and no active refund exists
    if v_order.payment_status = 'PAID' and v_line_total > 0 then
      if not exists (
        select 1 from public.refund_requests
        where order_id = p_order_id and status not in ('REJECTED', 'FAILED')
      ) then
        select * into v_payment from public.payments where order_id = p_order_id order by created_at desc limit 1;
        insert into public.refund_requests (
          order_id, order_code, patient_id, user_id, payment_mode, payment_status_at_request,
          refund_type, requested_amount, reason, razorpay_payment_id, status
        ) values (
          v_order.id,
          v_order.order_code,
          v_order.patient_id,
          v_order.user_id,
          coalesce(v_payment.payment_mode, 'COD'),
          v_order.payment_status,
          case when coalesce(v_payment.payment_mode, 'COD') = 'COD' then 'WALLET_COINS' else 'RAZORPAY_ONLINE' end,
          v_line_total,
          'Partial item removed: ' || coalesce(v_target_item->>'name', 'Test'),
          v_payment.razorpay_payment_id,
          'REQUESTED'
        )
        returning id into v_partial_refund_id;
      end if;
    end if;

    return jsonb_build_object(
      'success', true,
      'action', 'REMOVE_ITEM',
      'new_total', v_new_total,
      'items', v_new_items,
      'partial_refund_id', v_partial_refund_id
    );

  elsif v_action = 'ADD_ITEM' then
    if p_new_item is null or coalesce(trim(p_new_item->>'name'), '') = '' then
      raise exception 'Please provide valid test details to add.';
    end if;

    v_qty := greatest(1, coalesce((p_new_item->>'quantity')::integer, 1));
    v_unit_price := coalesce(
      nullif((p_new_item->>'discount_price')::numeric, 0),
      (p_new_item->>'unit_price')::numeric,
      (p_new_item->>'price')::numeric,
      0
    );
    v_line_total := round(v_unit_price * v_qty, 2);
    v_new_items := v_items || jsonb_build_array(p_new_item);
    v_new_total := round(v_order.total_amount + v_line_total, 2);

    update public.orders
    set items = v_new_items, total_amount = v_new_total, updated_at = now()
    where id = p_order_id;

    insert into public.order_item_adjustments (
      order_id, order_code, adjustment_type, item_snapshot, delta_amount, reason, actor_id
    ) values (
      v_order.id, v_order.order_code, 'ADD_ITEM', p_new_item, v_line_total,
      coalesce(nullif(trim(coalesce(p_reason, '')), ''), 'Additional test added to booking'), v_uid
    );

    return jsonb_build_object(
      'success', true,
      'action', 'ADD_ITEM',
      'new_total', v_new_total,
      'items', v_new_items
    );
  else
    raise exception 'Unsupported adjustment action: %', p_action;
  end if;
end;
$$;

revoke execute on function public.adjust_order_items(uuid, text, integer, jsonb, text) from public, anon;
grant execute on function public.adjust_order_items(uuid, text, integer, jsonb, text) to authenticated, service_role;

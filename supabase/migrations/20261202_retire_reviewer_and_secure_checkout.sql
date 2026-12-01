drop function if exists public.consume_reviewer_login_attempt(text);
drop table if exists public.reviewer_login_rate_limits;

drop policy if exists "Allow insert for orders" on public.orders;
drop policy if exists "Allow insert for payments" on public.payments;
drop policy if exists "Allow update for order verification" on public.orders;
drop policy if exists "Allow update for payments" on public.payments;

drop function if exists public.create_checkout_order(
  text, text, text, text, jsonb, numeric, text, text, uuid, text
);
drop function if exists public.create_checkout_order(
  text, text, text, text, jsonb, numeric, text, text, uuid, text,
  numeric, numeric, text, numeric
);

revoke execute on function public.create_checkout_order(
  text, text, text, text, jsonb, numeric, text, text, uuid, text,
  numeric, numeric, text, numeric, text, text, text, text, text
) from public, anon, authenticated;
grant execute on function public.create_checkout_order(
  text, text, text, text, jsonb, numeric, text, text, uuid, text,
  numeric, numeric, text, numeric, text, text, text, text, text
) to service_role;

revoke execute on function public.verify_and_confirm_order_payment(
  uuid, text, text, text, text, text
) from public, anon, authenticated;
grant execute on function public.verify_and_confirm_order_payment(
  uuid, text, text, text, text, text
) to service_role;

create or replace function public.record_promo_code_usage_atomic(
  p_code_id uuid,
  p_order_id uuid default null,
  p_patient_id uuid default null,
  p_discount_applied numeric default 0
) returns boolean as $$
declare
  v_order public.orders%rowtype;
  v_promo public.promo_codes%rowtype;
  v_existing public.promo_code_usage%rowtype;
begin
  if auth.role() is distinct from 'service_role' or p_order_id is null then
    raise exception 'Unauthorized or missing order for promo usage.';
  end if;

  select * into v_order
  from public.orders
  where id = p_order_id
  for update;

  if not found
    or v_order.patient_id is distinct from p_patient_id
    or v_order.promo_code is null
    or v_order.promo_discount is distinct from p_discount_applied then
    return false;
  end if;

  select * into v_existing
  from public.promo_code_usage
  where order_id = p_order_id
  limit 1
  for update;

  if found then
    return v_existing.promo_code_id = p_code_id
      and v_existing.discount_applied = p_discount_applied;
  end if;

  select * into v_promo
  from public.promo_codes
  where id = p_code_id
  for update;

  if not found
    or upper(v_promo.code) <> upper(v_order.promo_code)
    or not v_promo.is_active
    or (v_promo.valid_from is not null and v_promo.valid_from > now())
    or (v_promo.valid_until is not null and v_promo.valid_until < now())
    or (v_promo.usage_limit is not null and v_promo.used_count >= v_promo.usage_limit) then
    return false;
  end if;

  update public.promo_codes
  set used_count = used_count + 1,
      updated_at = now()
  where id = p_code_id;

  insert into public.promo_code_usage (promo_code_id, order_id, patient_id, discount_applied)
  values (p_code_id, p_order_id, p_patient_id, p_discount_applied);

  return true;
end;
$$ language plpgsql security definer set search_path = public;

revoke execute on function public.record_promo_code_usage_atomic(uuid, uuid, uuid, numeric)
  from public, anon, authenticated;
grant execute on function public.record_promo_code_usage_atomic(uuid, uuid, uuid, numeric)
  to service_role;

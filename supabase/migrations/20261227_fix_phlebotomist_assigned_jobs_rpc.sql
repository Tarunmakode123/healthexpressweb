-- Fix Phase 4 Phlebotomist Portal Read RPC
-- public.orders does not have a payment_method column; payment_method/payment_mode
-- live on public.payments. Joining the latest payment row fixes the RPC so assigned
-- jobs return patient name, phone, address, order_code, items, and payment details.
-- Also masks patient name & phone until the phlebotomist accepts the visit.

create or replace function public.get_phlebotomist_assigned_jobs()
returns table (
  id uuid,
  job_code text,
  order_id uuid,
  order_code text,
  status text,
  priority text,
  city text,
  scheduled_date text,
  scheduled_slot text,
  visit_number integer,
  is_recollection boolean,
  recollection_reason text,
  special_instructions text,
  customer_name text,
  customer_phone text,
  delivery_address text,
  landmark text,
  pincode text,
  items jsonb,
  payment_method text,
  payment_status text,
  total_amount numeric,
  assigned_at timestamptz,
  accepted_at timestamptz,
  en_route_at timestamptz,
  arrived_at timestamptz,
  collected_at timestamptz,
  handed_over_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz
) as $$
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

  return query
  select
    cj.id,
    cj.job_code,
    cj.order_id,
    o.order_code,
    cj.status,
    cj.priority,
    cj.city,
    cj.scheduled_date,
    cj.scheduled_slot,
    cj.visit_number,
    cj.is_recollection,
    cj.recollection_reason,
    cj.special_instructions,
    case when cj.status = 'ASSIGNED' then null else o.customer_name end as customer_name,
    case when cj.status = 'ASSIGNED' then null else o.customer_phone end as customer_phone,
    coalesce(nullif(trim(o.delivery_address), ''), nullif(trim(cj.special_instructions), '')) as delivery_address,
    o.landmark,
    o.pincode,
    o.items,
    coalesce(
      case
        when upper(coalesce(pay.payment_mode, '')) = 'COD' or upper(coalesce(pay.payment_method, '')) like 'COD%' then 'COD'
        when nullif(trim(coalesce(pay.payment_method, '')), '') is not null and lower(pay.payment_method) <> 'unknown' then upper(pay.payment_method)
        when nullif(trim(coalesce(pay.payment_mode, '')), '') is not null then upper(pay.payment_mode)
        else null
      end,
      'ONLINE'
    ) as payment_method,
    o.payment_status,
    o.total_amount,
    cj.assigned_at,
    cj.accepted_at,
    cj.en_route_at,
    cj.arrived_at,
    cj.collected_at,
    cj.handed_over_at,
    cj.completed_at,
    cj.created_at
  from public.collection_jobs cj
  join public.orders o on o.id = cj.order_id
  left join lateral (
    select p.payment_method, p.payment_mode
    from public.payments p
    where p.order_id = o.id
    order by p.created_at desc
    limit 1
  ) pay on true
  where cj.phlebotomist_id = v_phleb_id
  order by cj.scheduled_date asc, cj.scheduled_slot asc, cj.created_at desc;
end;
$$ language plpgsql security definer set search_path = public, pg_temp;

revoke execute on function public.get_phlebotomist_assigned_jobs() from public;
grant execute on function public.get_phlebotomist_assigned_jobs() to authenticated, service_role;

-- ============================================================
-- HEALTH EXPRESS — SELF-SERVICE & ADMIN SLOT RESCHEDULING
-- Date: 2026-12-06
-- ============================================================

create or replace function public.reschedule_order_slot(
  p_order_id uuid,
  p_new_date text,
  p_new_slot text,
  p_reason text default null
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_is_admin boolean := coalesce(public.check_is_admin(), false);
  v_order public.orders%rowtype;
  v_job_status text;
  v_clean_date text := trim(coalesce(p_new_date, ''));
  v_clean_slot text := trim(coalesce(p_new_slot, ''));
begin
  if v_uid is null and not v_is_admin then
    raise exception 'Authentication required to reschedule a booking.';
  end if;

  if not public.is_valid_calendar_date(v_clean_date) then
    raise exception 'Please select a valid collection date (YYYY-MM-DD).';
  end if;

  if v_clean_date::date < current_date then
    raise exception 'Cannot reschedule a booking to a past date.';
  end if;

  if char_length(v_clean_slot) < 3 then
    raise exception 'Please select a valid collection time slot.';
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
      raise exception 'Access denied: This booking does not belong to your account.';
    end if;
  end if;

  if v_order.order_status in ('CANCELLED', 'COMPLETED') then
    raise exception 'This booking is % and cannot be rescheduled.', v_order.order_status;
  end if;

  if v_order.scheduled_date = v_clean_date and v_order.scheduled_slot = v_clean_slot then
    return jsonb_build_object(
      'success', true,
      'unchanged', true,
      'order_id', v_order.id,
      'order_code', v_order.order_code,
      'scheduled_date', v_clean_date,
      'scheduled_slot', v_clean_slot
    );
  end if;

  select status into v_job_status
  from public.collection_jobs
  where order_id = p_order_id
  order by created_at desc
  limit 1;

  if v_job_status in ('IN_PROGRESS', 'SAMPLE_COLLECTED', 'HANDED_OVER_TO_LAB', 'LAB_RECEIVED', 'COMPLETED') then
    raise exception 'Sample collection has already started or completed (%). Please contact support.', v_job_status;
  end if;

  if v_job_status in ('EN_ROUTE', 'ARRIVED') and not v_is_admin then
    raise exception 'Phlebotomist is already en route or at your doorstep. Please contact support to reschedule.';
  end if;

  update public.orders
  set
    scheduled_date = v_clean_date,
    scheduled_slot = v_clean_slot,
    updated_at = now()
  where id = p_order_id;

  update public.collection_jobs
  set
    scheduled_date = v_clean_date,
    scheduled_slot = v_clean_slot,
    updated_at = now()
  where order_id = p_order_id
    and status in ('PENDING_ASSIGNMENT', 'ASSIGNED', 'ACCEPTED', 'RESCHEDULED');

  return jsonb_build_object(
    'success', true,
    'unchanged', false,
    'order_id', v_order.id,
    'order_code', v_order.order_code,
    'scheduled_date', v_clean_date,
    'scheduled_slot', v_clean_slot
  );
end;
$$;

revoke execute on function public.reschedule_order_slot(uuid, text, text, text) from public, anon;
grant execute on function public.reschedule_order_slot(uuid, text, text, text) to authenticated, service_role;

-- Allow authenticated customers to view their order tracking, live collection visit,
-- and 6-digit Collection Verification OTP when their verified auth.users phone (last 10 digits)
-- matches orders.customer_phone (last 10 digits), in addition to user_id / patient_id ownership.
-- Fixes cross-device tracking (e.g., booked via Guest or Google/Email on laptop, tracked via Phone OTP on mobile).

create or replace function public.get_order_tracking_details(p_order_identifier text)
returns jsonb as $$
declare
  v_clean text := upper(trim(coalesce(p_order_identifier, '')));
  v_order public.orders%rowtype;
  v_uid uuid := auth.uid();
  v_is_admin boolean := false;
  v_owns_patient boolean := false;
  v_user_phone_10 text := '';
  v_order_phone_10 text := '';
begin
  if v_clean = '' then
    return jsonb_build_object('success', false, 'error', 'Order code is required.');
  end if;

  if v_uid is null then
    return jsonb_build_object(
      'success', false,
      'error', 'Please sign in to track your order details.'
    );
  end if;

  select * into v_order
  from public.orders
  where upper(order_code) = v_clean or id::text = v_clean
  limit 1;

  if not found then
    return jsonb_build_object(
      'success', false,
      'error', 'No booking found for order code "' || v_clean || '". Please verify your order ID.'
    );
  end if;

  v_is_admin := coalesce(public.check_is_admin(), false) or coalesce(public.check_is_operations_staff(), false);

  if v_order.patient_id is not null then
    select exists (
      select 1 from public.patients p
      where p.id = v_order.patient_id and p.user_id = v_uid
    ) into v_owns_patient;
  end if;

  select right(regexp_replace(coalesce(u.phone, u.raw_user_meta_data->>'phone', u.raw_user_meta_data->>'phone_e164', ''), '\D', '', 'g'), 10)
  into v_user_phone_10
  from auth.users u
  where u.id = v_uid;

  v_order_phone_10 := right(regexp_replace(coalesce(v_order.customer_phone, ''), '\D', '', 'g'), 10);

  if not v_is_admin
     and v_order.user_id is distinct from v_uid
     and not v_owns_patient
     and not (length(v_user_phone_10) = 10 and v_user_phone_10 = v_order_phone_10) then
    return jsonb_build_object(
      'success', false,
      'error', 'You do not have permission to view this order.'
    );
  end if;

  return jsonb_build_object(
    'success', true,
    'order_id', v_order.id,
    'order_code', v_order.order_code,
    'order_status', v_order.order_status,
    'payment_status', v_order.payment_status,
    'total_amount', v_order.total_amount,
    'currency', v_order.currency,
    'customer_name', v_order.customer_name,
    'delivery_address', coalesce(v_order.delivery_address, 'Bengaluru'),
    'landmark', v_order.landmark,
    'pincode', v_order.pincode,
    'scheduled_date', v_order.scheduled_date,
    'scheduled_slot', v_order.scheduled_slot,
    'items', v_order.items,
    'report_url', v_order.report_url,
    'report_file_name', v_order.report_file_name,
    'report_uploaded_at', v_order.report_uploaded_at,
    'created_at', v_order.created_at,
    'updated_at', v_order.updated_at
  );
end;
$$ language plpgsql security definer set search_path = public, pg_temp;

revoke execute on function public.get_order_tracking_details(text) from public, anon;
grant execute on function public.get_order_tracking_details(text) to authenticated, service_role;


create or replace function public.get_patient_collection_job_tracking(
  p_order_id uuid
) returns jsonb as $$
declare
  v_order public.orders%rowtype;
  v_is_auth boolean := false;
  v_user_phone_10 text := '';
  v_order_phone_10 text := '';
  v_jobs jsonb;
begin
  if auth.uid() is null and auth.role() is distinct from 'service_role' then
    raise exception 'Authentication required to access order tracking.';
  end if;

  select * into v_order
  from public.orders
  where id = p_order_id;

  if not found then
    raise exception 'Unauthorized or order % was not found.', p_order_id;
  end if;

  if auth.role() = 'service_role'
     or public.check_is_admin() is true
     or public.check_is_operations_staff() is true then
    v_is_auth := true;
  elsif auth.uid() is not null then
    select right(regexp_replace(coalesce(u.phone, u.raw_user_meta_data->>'phone', u.raw_user_meta_data->>'phone_e164', ''), '\D', '', 'g'), 10)
    into v_user_phone_10
    from auth.users u
    where u.id = auth.uid();

    v_order_phone_10 := right(regexp_replace(coalesce(v_order.customer_phone, ''), '\D', '', 'g'), 10);

    if v_order.user_id = auth.uid()
       or v_order.patient_id in (select p.id from public.patients p where p.user_id = auth.uid())
       or (length(v_user_phone_10) = 10 and v_user_phone_10 = v_order_phone_10) then
      v_is_auth := true;
    end if;
  end if;

  if not v_is_auth then
    raise exception 'Unauthorized or order % was not found.', p_order_id;
  end if;

  select jsonb_agg(
    jsonb_build_object(
      'job_id', cj.id,
      'job_code', cj.job_code,
      'status', cj.status,
      'priority', cj.priority,
      'scheduled_date', cj.scheduled_date,
      'scheduled_slot', cj.scheduled_slot,
      'visit_number', cj.visit_number,
      'is_recollection', cj.is_recollection,
      'assigned_at', cj.assigned_at,
      'accepted_at', cj.accepted_at,
      'en_route_at', cj.en_route_at,
      'arrived_at', cj.arrived_at,
      'collected_at', cj.collected_at,
      'handed_over_at', cj.handed_over_at,
      'completed_at', cj.completed_at,
      'phlebotomist', case
        when cj.phlebotomist_id is null or cj.status in ('PENDING_ASSIGNMENT', 'ASSIGNED', 'CANCELLED') then null
        when cj.status in ('ACCEPTED', 'EN_ROUTE', 'ARRIVED', 'IN_PROGRESS', 'SAMPLE_COLLECTED') then
          jsonb_build_object(
            'display_name', ph.full_name,
            'phone', ph.phone,
            'vehicle_type', ph.vehicle_type,
            'vehicle_number', ph.vehicle_number
          )
        else
          jsonb_build_object(
            'display_name', ph.full_name,
            'phone', null,
            'vehicle_type', ph.vehicle_type,
            'vehicle_number', null
          )
      end
    ) order by cj.visit_number asc
  ) into v_jobs
  from public.collection_jobs cj
  left join public.phlebotomists ph on ph.id = cj.phlebotomist_id
  where cj.order_id = p_order_id;

  return jsonb_build_object(
    'order_id', p_order_id,
    'order_code', v_order.order_code,
    'order_status', v_order.order_status,
    'scheduled_date', v_order.scheduled_date,
    'scheduled_slot', v_order.scheduled_slot,
    'collection_jobs', coalesce(v_jobs, '[]'::jsonb)
  );
end;
$$ language plpgsql security definer set search_path = public, pg_temp;

revoke execute on function public.get_patient_collection_job_tracking(uuid) from public;
grant execute on function public.get_patient_collection_job_tracking(uuid) to authenticated, service_role;


create or replace function public.get_patient_collection_otp(
  p_order_id uuid
) returns jsonb as $$
declare
  v_order public.orders%rowtype;
  v_job public.collection_jobs%rowtype;
  v_otp record;
  v_new_otp text;
  v_exp timestamptz;
  v_user_phone_10 text := '';
  v_order_phone_10 text := '';
begin
  if auth.uid() is null then
    raise exception 'Authentication required to view collection OTP.';
  end if;

  select * into v_order
  from public.orders
  where id = p_order_id;

  if not found then
    raise exception 'Unauthorized or order not found.';
  end if;

  select right(regexp_replace(coalesce(u.phone, u.raw_user_meta_data->>'phone', u.raw_user_meta_data->>'phone_e164', ''), '\D', '', 'g'), 10)
  into v_user_phone_10
  from auth.users u
  where u.id = auth.uid();

  v_order_phone_10 := right(regexp_replace(coalesce(v_order.customer_phone, ''), '\D', '', 'g'), 10);

  if not (
    v_order.user_id = auth.uid()
    or v_order.patient_id in (select p.id from public.patients p where p.user_id = auth.uid())
    or (length(v_user_phone_10) = 10 and v_user_phone_10 = v_order_phone_10)
    or public.check_is_admin() is true
    or public.check_is_operations_staff() is true
  ) then
    raise exception 'Unauthorized or order not found.';
  end if;

  select * into v_job
  from public.collection_jobs
  where order_id = p_order_id
    and status in ('ACCEPTED', 'EN_ROUTE', 'ARRIVED')
  order by visit_number desc
  limit 1;

  if not found then
    return jsonb_build_object('available', false);
  end if;

  select otp_code, expires_at into v_otp
  from public.collection_otps
  where collection_job_id = v_job.id
    and used = false
    and expires_at > now()
  order by created_at desc
  limit 1;

  if not found then
    delete from public.collection_otps
    where collection_job_id = v_job.id
      and used = false
      and expires_at <= now();

    v_new_otp := lpad((floor(random() * 900000) + 100000)::int::text, 6, '0');
    v_exp := now() + interval '30 minutes';

    insert into public.collection_otps (collection_job_id, otp_code, expires_at, used)
    values (v_job.id, v_new_otp, v_exp, false);

    return jsonb_build_object(
      'available', true,
      'job_id', v_job.id,
      'job_code', v_job.job_code,
      'otp_code', v_new_otp,
      'expires_at', v_exp
    );
  end if;

  return jsonb_build_object(
    'available', true,
    'job_id', v_job.id,
    'job_code', v_job.job_code,
    'otp_code', v_otp.otp_code,
    'expires_at', v_otp.expires_at
  );
end;
$$ language plpgsql security definer set search_path = public, pg_temp;

revoke execute on function public.get_patient_collection_otp(uuid) from public;
grant execute on function public.get_patient_collection_otp(uuid) to authenticated, service_role;

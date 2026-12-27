-- Fix Phase 5 Patient Collection OTP lookup & verification
-- 1. Ensure collection_otps has updated_at so trg_otps_updated_at never fails on UPDATE.
-- 2. In get_patient_collection_otp, delete expired unused OTP rows for the job before
--    inserting a fresh 6-digit OTP so uq_otps_active_per_job never blocks regeneration.

alter table public.collection_otps
  add column if not exists updated_at timestamptz not null default now();

create or replace function public.get_patient_collection_otp(
  p_order_id uuid
) returns jsonb as $$
declare
  v_order public.orders%rowtype;
  v_job public.collection_jobs%rowtype;
  v_otp record;
  v_new_otp text;
  v_exp timestamptz;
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

  if not (
    v_order.user_id = auth.uid()
    or v_order.patient_id in (select p.id from public.patients p where p.user_id = auth.uid())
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
    -- Clear expired unused OTP rows so unique index uq_otps_active_per_job allows a fresh code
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

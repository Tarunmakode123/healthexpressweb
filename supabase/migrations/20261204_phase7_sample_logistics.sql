-- Phase 7: Sample Logistics — Barcode Capture, Multi-Sample Tracking, and Lab Handover Acknowledgement

alter table public.samples
  add column if not exists barcode text null,
  add column if not exists tube_type text null,
  add column if not exists rejection_reason text null;

create unique index if not exists uq_samples_barcode
  on public.samples(upper(barcode))
  where barcode is not null;

alter table public.lab_handover_records
  add column if not exists receiving_lab_name text null,
  add column if not exists handover_notes text null;

-- RPC 1: Register a barcoded sample for an active collection job (assigned phlebotomist or admin/ops)
create or replace function public.register_collected_sample(
  p_collection_job_id uuid,
  p_barcode text,
  p_sample_type text,
  p_tube_type text default null
) returns jsonb as $$
declare
  v_job public.collection_jobs%rowtype;
  v_phleb_id uuid;
  v_clean_barcode text := upper(trim(coalesce(p_barcode, '')));
  v_clean_type text := trim(coalesce(p_sample_type, ''));
  v_sample_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Authentication required.';
  end if;

  if v_clean_barcode !~ '^[A-Z0-9-]{4,40}$' then
    raise exception 'Enter a valid sample barcode (4-40 alphanumeric/hyphen characters).';
  end if;

  if char_length(v_clean_type) < 2 then
    raise exception 'Sample type is required.';
  end if;

  select * into v_job
  from public.collection_jobs
  where id = p_collection_job_id;

  if not found then
    raise exception 'Collection job not found.';
  end if;

  v_phleb_id := public.get_current_phlebotomist_id();
  if not (
    public.check_is_admin() is true
    or public.check_is_operations_staff() is true
    or (v_phleb_id is not null and v_job.phlebotomist_id = v_phleb_id)
  ) then
    raise exception 'Unauthorized: Only the assigned phlebotomist or operations can register samples.';
  end if;

  if v_job.status not in ('IN_PROGRESS', 'SAMPLE_COLLECTED') then
    raise exception 'Samples can only be registered while job status is IN_PROGRESS or SAMPLE_COLLECTED.';
  end if;

  insert into public.samples (
    collection_job_id,
    patient_id,
    order_id,
    sample_type,
    tube_type,
    barcode,
    collected_at,
    status,
    created_at,
    updated_at
  ) values (
    v_job.id,
    v_job.patient_id,
    v_job.order_id,
    v_clean_type,
    nullif(trim(coalesce(p_tube_type, '')), ''),
    v_clean_barcode,
    now(),
    'COLLECTED',
    now(),
    now()
  )
  returning id into v_sample_id;

  return jsonb_build_object(
    'success', true,
    'id', v_sample_id,
    'collection_job_id', v_job.id,
    'barcode', v_clean_barcode,
    'sample_type', v_clean_type,
    'tube_type', nullif(trim(coalesce(p_tube_type, '')), ''),
    'status', 'COLLECTED',
    'collected_at', now()
  );
end;
$$ language plpgsql security definer set search_path = public, pg_temp;

revoke execute on function public.register_collected_sample(uuid, text, text, text) from public;
grant execute on function public.register_collected_sample(uuid, text, text, text) to authenticated, service_role;

-- RPC 2: Acknowledge or reject sample at lab handover
create or replace function public.acknowledge_lab_handover(
  p_sample_id uuid,
  p_decision text,
  p_rejection_reason text default null
) returns jsonb as $$
declare
  v_decision text := upper(trim(coalesce(p_decision, '')));
  v_sample public.samples%rowtype;
  v_lab_staff_id uuid;
begin
  if not (
    public.check_is_lab_staff() is true
    or public.check_is_admin() is true
    or public.check_is_operations_staff() is true
  ) then
    raise exception 'Unauthorized: Lab staff or operations access required.';
  end if;

  if v_decision not in ('RECEIVED', 'REJECTED') then
    raise exception 'Decision must be RECEIVED or REJECTED.';
  end if;

  if v_decision = 'REJECTED' and char_length(trim(coalesce(p_rejection_reason, ''))) < 4 then
    raise exception 'Please provide a rejection reason (at least 4 characters).';
  end if;

  select * into v_sample
  from public.samples
  where id = p_sample_id
  for update;

  if not found then
    raise exception 'Sample not found.';
  end if;

  update public.samples
  set status = v_decision,
      rejection_reason = case
        when v_decision = 'REJECTED' then trim(p_rejection_reason)
        else null
      end,
      updated_at = now()
  where id = p_sample_id;

  select id into v_lab_staff_id
  from public.lab_staff
  where user_id = auth.uid()
    and is_active = true
  limit 1;

  update public.lab_handover_records
  set status = v_decision,
      received_at = now(),
      handover_notes = case
        when v_decision = 'REJECTED' then trim(p_rejection_reason)
        else handover_notes
      end,
      updated_at = now()
  where sample_id = p_sample_id;

  if not found and v_lab_staff_id is not null then
    insert into public.lab_handover_records (
      sample_id,
      lab_staff_id,
      handed_over_at,
      received_at,
      status,
      handover_notes,
      created_at,
      updated_at
    ) values (
      p_sample_id,
      v_lab_staff_id,
      now(),
      now(),
      v_decision,
      case when v_decision = 'REJECTED' then trim(p_rejection_reason) else null end,
      now(),
      now()
    );
  end if;

  return jsonb_build_object(
    'success', true,
    'sample_id', p_sample_id,
    'status', v_decision
  );
end;
$$ language plpgsql security definer set search_path = public, pg_temp;

revoke execute on function public.acknowledge_lab_handover(uuid, text, text) from public;
grant execute on function public.acknowledge_lab_handover(uuid, text, text) to authenticated, service_role;

-- RPC 3: Patient-scoped multi-sample tracking for /track/:orderCode
create or replace function public.get_patient_order_samples(
  p_order_id uuid
) returns jsonb as $$
declare
  v_order public.orders%rowtype;
  v_samples jsonb;
begin
  if auth.uid() is null then
    raise exception 'Authentication required.';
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

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', s.id,
        'barcode', s.barcode,
        'sample_type', s.sample_type,
        'tube_type', s.tube_type,
        'status', s.status,
        'collected_at', s.collected_at,
        'rejection_reason', s.rejection_reason
      ) order by s.created_at asc
    ),
    '[]'::jsonb
  ) into v_samples
  from public.samples s
  where s.order_id = p_order_id;

  return v_samples;
end;
$$ language plpgsql security definer set search_path = public, pg_temp;

revoke execute on function public.get_patient_order_samples(uuid) from public;
grant execute on function public.get_patient_order_samples(uuid) to authenticated, service_role;

-- RPC 4: Admin / Lab Sample Audit search
create or replace function public.get_admin_sample_audit(
  p_search text default null
) returns table (
  sample_id uuid,
  barcode text,
  sample_type text,
  tube_type text,
  status text,
  rejection_reason text,
  collected_at timestamptz,
  job_id uuid,
  job_code text,
  order_id uuid,
  order_code text,
  phlebotomist_name text
) as $$
declare
  v_term text := nullif(upper(trim(coalesce(p_search, ''))), '');
begin
  if not (
    public.check_is_admin() is true
    or public.check_is_operations_staff() is true
    or public.check_is_lab_staff() is true
  ) then
    raise exception 'Unauthorized: Staff access required.';
  end if;

  return query
  select
    s.id as sample_id,
    s.barcode,
    s.sample_type,
    s.tube_type,
    s.status,
    s.rejection_reason,
    s.collected_at,
    cj.id as job_id,
    cj.job_code,
    o.id as order_id,
    o.order_code,
    ph.full_name as phlebotomist_name
  from public.samples s
  join public.collection_jobs cj on cj.id = s.collection_job_id
  join public.orders o on o.id = s.order_id
  left join public.phlebotomists ph on ph.id = cj.phlebotomist_id
  where v_term is null
     or upper(coalesce(s.barcode, '')) like '%' || v_term || '%'
     or upper(cj.job_code) like '%' || v_term || '%'
     or upper(o.order_code) like '%' || v_term || '%'
  order by s.created_at desc
  limit 50;
end;
$$ language plpgsql security definer set search_path = public, pg_temp;

revoke execute on function public.get_admin_sample_audit(text) from public;
grant execute on function public.get_admin_sample_audit(text) to authenticated, service_role;

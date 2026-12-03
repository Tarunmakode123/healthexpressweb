-- Phase 8: Hardening & Rollout — Exceptions/SLA Alerts & Operational Reporting RPCs

create or replace function public.get_operations_exceptions_and_sla(
  p_delay_minutes integer default 30
) returns jsonb as $$
declare
  v_open_issues jsonb;
  v_delayed_jobs jsonb;
  v_threshold interval := make_interval(mins => greatest(5, coalesce(p_delay_minutes, 30)));
begin
  if not (public.check_is_admin() is true or public.check_is_operations_staff() is true) then
    raise exception 'Unauthorized: Admin or Operations access required.';
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'issue_id', joi.id,
        'job_id', joi.job_id,
        'job_code', cj.job_code,
        'issue_type', joi.issue_type,
        'description', joi.description,
        'reported_role', joi.reported_role,
        'resolution_status', joi.resolution_status,
        'created_at', joi.created_at
      ) order by joi.created_at desc
    ),
    '[]'::jsonb
  ) into v_open_issues
  from public.job_operational_issues joi
  join public.collection_jobs cj on cj.id = joi.job_id
  where joi.resolution_status in ('OPEN', 'INVESTIGATING');

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'job_id', cj.id,
        'job_code', cj.job_code,
        'status', cj.status,
        'city', cj.city,
        'scheduled_date', cj.scheduled_date,
        'scheduled_slot', cj.scheduled_slot,
        'phlebotomist_name', ph.full_name,
        'minutes_since_update', greatest(0, floor(extract(epoch from (now() - cj.updated_at)) / 60)::integer)
      ) order by cj.updated_at asc
    ),
    '[]'::jsonb
  ) into v_delayed_jobs
  from public.collection_jobs cj
  left join public.phlebotomists ph on ph.id = cj.phlebotomist_id
  where cj.status in ('PENDING_ASSIGNMENT', 'ASSIGNED', 'ACCEPTED', 'EN_ROUTE', 'ARRIVED')
    and (now() - cj.updated_at) > v_threshold;

  return jsonb_build_object(
    'open_issues', v_open_issues,
    'delayed_jobs', v_delayed_jobs,
    'sla_threshold_minutes', greatest(5, coalesce(p_delay_minutes, 30))
  );
end;
$$ language plpgsql security definer set search_path = public, pg_temp;

revoke execute on function public.get_operations_exceptions_and_sla(integer) from public;
grant execute on function public.get_operations_exceptions_and_sla(integer) to authenticated, service_role;

create or replace function public.get_operations_performance_report(
  p_days integer default 7
) returns jsonb as $$
declare
  v_days integer := greatest(1, least(90, coalesce(p_days, 7)));
  v_since timestamptz := now() - make_interval(days => v_days);
  v_total_jobs integer := 0;
  v_completed_jobs integer := 0;
  v_failed_jobs integer := 0;
  v_reassigned_jobs integer := 0;
  v_total_samples integer := 0;
  v_rejected_samples integer := 0;
  v_open_issues integer := 0;
begin
  if not (public.check_is_admin() is true or public.check_is_operations_staff() is true) then
    raise exception 'Unauthorized: Admin or Operations access required.';
  end if;

  select
    count(*)::integer,
    count(*) filter (where status in ('SAMPLE_COLLECTED', 'HANDED_OVER', 'COMPLETED'))::integer,
    count(*) filter (where status in ('FAILED', 'CANCELLED'))::integer,
    coalesce(sum(reassignment_count), 0)::integer
  into v_total_jobs, v_completed_jobs, v_failed_jobs, v_reassigned_jobs
  from public.collection_jobs
  where created_at >= v_since;

  select
    count(*)::integer,
    count(*) filter (where status = 'REJECTED')::integer
  into v_total_samples, v_rejected_samples
  from public.samples
  where created_at >= v_since;

  select count(*)::integer
  into v_open_issues
  from public.job_operational_issues
  where resolution_status in ('OPEN', 'INVESTIGATING');

  return jsonb_build_object(
    'window_days', v_days,
    'total_jobs', v_total_jobs,
    'completed_jobs', v_completed_jobs,
    'failed_jobs', v_failed_jobs,
    'reassigned_jobs', v_reassigned_jobs,
    'total_samples', v_total_samples,
    'rejected_samples', v_rejected_samples,
    'open_issues', v_open_issues
  );
end;
$$ language plpgsql security definer set search_path = public, pg_temp;

revoke execute on function public.get_operations_performance_report(integer) from public;
grant execute on function public.get_operations_performance_report(integer) to authenticated, service_role;

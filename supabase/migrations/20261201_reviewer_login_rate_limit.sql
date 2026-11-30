create table if not exists public.reviewer_login_rate_limits (
  ip_hash text primary key check (ip_hash ~ '^[0-9a-f]{64}$'),
  window_started_at timestamptz not null default now(),
  attempts integer not null default 0 check (attempts >= 0)
);

alter table public.reviewer_login_rate_limits enable row level security;
revoke all on public.reviewer_login_rate_limits from public, anon, authenticated;
grant all on public.reviewer_login_rate_limits to service_role;

create or replace function public.consume_reviewer_login_attempt(p_ip_hash text)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_attempts integer;
begin
  if p_ip_hash is null or p_ip_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'Invalid rate-limit key.';
  end if;

  delete from public.reviewer_login_rate_limits
  where window_started_at < now() - interval '1 day';

  insert into public.reviewer_login_rate_limits (ip_hash, window_started_at, attempts)
  values (p_ip_hash, now(), 1)
  on conflict (ip_hash) do update
  set window_started_at = case
        when reviewer_login_rate_limits.window_started_at <= now() - interval '15 minutes' then now()
        else reviewer_login_rate_limits.window_started_at
      end,
      attempts = case
        when reviewer_login_rate_limits.window_started_at <= now() - interval '15 minutes' then 1
        else reviewer_login_rate_limits.attempts + 1
      end
  returning attempts into v_attempts;

  return v_attempts <= 5;
end;
$$;

revoke all on function public.consume_reviewer_login_attempt(text) from public, anon, authenticated;
grant execute on function public.consume_reviewer_login_attempt(text) to service_role;

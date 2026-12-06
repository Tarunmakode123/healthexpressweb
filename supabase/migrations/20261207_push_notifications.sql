-- ============================================================
-- HEALTH EXPRESS — MOBILE & WEB PUSH NOTIFICATIONS (FCM)
-- Date: 2026-12-07
-- ============================================================

create table if not exists public.device_push_tokens (
  id uuid default gen_random_uuid() primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  token text not null,
  platform text not null check (platform in ('android', 'ios', 'web')),
  device_label text null,
  is_active boolean not null default true,
  last_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, token)
);

create index if not exists idx_device_push_tokens_user_active
  on public.device_push_tokens(user_id, is_active)
  where (is_active = true);

alter table public.device_push_tokens enable row level security;

drop policy if exists "Users manage own device push tokens" on public.device_push_tokens;
create policy "Users manage own device push tokens"
  on public.device_push_tokens
  for all
  to authenticated
  using (user_id = auth.uid() or public.check_is_admin() is true)
  with check (user_id = auth.uid());

create or replace function public.upsert_device_push_token(
  p_token text,
  p_platform text default 'web',
  p_device_label text default null
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_clean_token text := trim(coalesce(p_token, ''));
  v_platform text := lower(trim(coalesce(p_platform, 'web')));
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'Authentication required to register push token.';
  end if;

  if char_length(v_clean_token) < 10 then
    raise exception 'Invalid push token.';
  end if;

  if v_platform not in ('android', 'ios', 'web') then
    v_platform := 'web';
  end if;

  insert into public.device_push_tokens (
    user_id,
    token,
    platform,
    device_label,
    is_active,
    last_seen_at,
    updated_at
  ) values (
    v_uid,
    v_clean_token,
    v_platform,
    nullif(trim(coalesce(p_device_label, '')), ''),
    true,
    now(),
    now()
  )
  on conflict (user_id, token) do update set
    platform = excluded.platform,
    device_label = coalesce(excluded.device_label, device_push_tokens.device_label),
    is_active = true,
    last_seen_at = now(),
    updated_at = now()
  returning id into v_id;

  return jsonb_build_object('success', true, 'token_id', v_id, 'platform', v_platform);
end;
$$;

revoke execute on function public.upsert_device_push_token(text, text, text) from public, anon;
grant execute on function public.upsert_device_push_token(text, text, text) to authenticated, service_role;

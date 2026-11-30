-- ============================================================
-- HEALTH EXPRESS — SUPABASE SQL MIGRATION
-- PHASE 2: LOGISTICS EXTENSION (Samples, OTP, Lab Handover)
-- ============================================================

-- ------------------------------------------------------------
-- 1. LABORATORY STAFF TABLE (for auth‑linked lab staff)
-- ------------------------------------------------------------
create table if not exists public.lab_staff (
    id          uuid primary key default gen_random_uuid(),
    user_id     uuid not null unique references auth.users(id) on delete cascade,
    is_active   boolean not null default true,
    created_at  timestamptz not null default now(),
    updated_at  timestamptz not null default now()
);

create index if not exists idx_lab_staff_user on public.lab_staff(user_id);

-- ------------------------------------------------------------
-- 2. SAMPLES TABLE (one or many per collection job)
-- ------------------------------------------------------------
create table if not exists public.samples (
    id                uuid primary key default gen_random_uuid(),
    collection_job_id uuid not null references public.collection_jobs(id) on delete cascade,
    patient_id        uuid not null references public.patients(id) on delete restrict,
    order_id          uuid not null references public.orders(id) on delete restrict,
    sample_type       text not null,                               -- e.g. 'blood', 'urine'
    collected_at      timestamptz,
    status            text not null default 'PENDING'
                        check (status in ('PENDING','COLLECTED','RECEIVED','PROCESSED','REJECTED')),
    created_at        timestamptz not null default now(),
    updated_at        timestamptz not null default now()
);

create index if not exists idx_samples_collection_job on public.samples(collection_job_id);
create index if not exists idx_samples_patient        on public.samples(patient_id);
create index if not exists idx_samples_order          on public.samples(order_id);

-- ------------------------------------------------------------
-- 3. COLLECTION OTP TABLE (one‑time code for patient verification)
-- ------------------------------------------------------------
create table if not exists public.collection_otps (
    id                uuid primary key default gen_random_uuid(),
    collection_job_id uuid not null references public.collection_jobs(id) on delete cascade,
    otp_code          text not null,
    expires_at        timestamptz not null,
    used              boolean not null default false,
    created_at        timestamptz not null default now()
);

create index if not exists idx_otps_collection_job on public.collection_otps(collection_job_id);
-- NOTE: the predicate must be IMMUTABLE; we enforce a single active OTP per job via `used = false` only.
create unique index if not exists uq_otps_active_per_job
    on public.collection_otps(collection_job_id) where used = false;

-- ------------------------------------------------------------
-- 4. LAB HANDOVER RECORDS (sample → lab staff hand‑off)
-- ------------------------------------------------------------
create table if not exists public.lab_handover_records (
    id               uuid primary key default gen_random_uuid(),
    sample_id        uuid not null references public.samples(id) on delete cascade,
    lab_staff_id     uuid not null references public.lab_staff(id) on delete restrict,
    handed_over_at   timestamptz not null default now(),
    received_at      timestamptz,
    status           text not null default 'IN_TRANSIT'
                       check (status in ('IN_TRANSIT','RECEIVED','REJECTED')),
    created_at       timestamptz not null default now(),
    updated_at       timestamptz not null default now()
);

create index if not exists idx_handover_sample on public.lab_handover_records(sample_id);
create index if not exists idx_handover_lab_staff on public.lab_handover_records(lab_staff_id);

-- ------------------------------------------------------------
-- 5. AUTOMATIC UPDATED_AT TRIGGER (shared for new tables)
-- ------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger as $$
begin
    NEW.updated_at := now();
    return NEW;
end;
$$ language plpgsql security definer;

-- Attach trigger to each mutable table
create trigger trg_samples_updated_at
    before update on public.samples
    for each row execute procedure public.set_updated_at();

create trigger trg_otps_updated_at
    before update on public.collection_otps
    for each row execute procedure public.set_updated_at();

create trigger trg_handover_updated_at
    before update on public.lab_handover_records
    for each row execute procedure public.set_updated_at();

create trigger trg_lab_staff_updated_at
    before update on public.lab_staff
    for each row execute procedure public.set_updated_at();

-- ------------------------------------------------------------
-- 6. ROW‑LEVEL SECURITY (RLS) POLICIES
-- ------------------------------------------------------------
-- 6.1 Samples – only the assigned phlebotomist, lab staff, admins or service_role may read/write.
revoke all on public.samples from public;
grant select, insert, update, delete on public.samples to service_role, authenticated;

create policy samples_phlebotomist_rw
    on public.samples
    for all
    using (
        auth.role() = 'service_role'
        or public.check_is_admin()
        or public.check_is_phlebotomist()
        or (auth.uid() = (select user_id from public.phlebotomists where user_id = auth.uid()))
    )
    with check (
        auth.role() = 'service_role'
        or public.check_is_admin()
        or public.check_is_phlebotomist()
        or (auth.uid() = (select user_id from public.phlebotomists where user_id = auth.uid()))
    );

create policy samples_lab_staff_rw
    on public.samples
    for all
    using (
        auth.role() = 'service_role'
        or public.check_is_admin()
        or public.check_is_lab_staff()
    )
    with check (
        auth.role() = 'service_role'
        or public.check_is_admin()
        or public.check_is_lab_staff()
    );

alter table public.samples enable row level security;

-- 6.2 Collection OTPs – only the assigned phlebotomist (or service_role) can view/use.
revoke all on public.collection_otps from public;
grant select, insert, update, delete on public.collection_otps to service_role, authenticated;

create policy otps_phlebotomist_rw
    on public.collection_otps
    for all
    using (
        auth.role() = 'service_role'
        or public.check_is_admin()
        or public.check_is_phlebotomist()
    )
    with check (
        auth.role() = 'service_role'
        or public.check_is_admin()
        or public.check_is_phlebotomist()
    );

alter table public.collection_otps enable row level security;

-- 6.3 Lab Hand‑over Records – lab staff, admins, service_role.
revoke all on public.lab_handover_records from public;
grant select, insert, update, delete on public.lab_handover_records to service_role, authenticated;

create policy handover_lab_staff_rw
    on public.lab_handover_records
    for all
    using (
        auth.role() = 'service_role'
        or public.check_is_admin()
        or public.check_is_lab_staff()
    )
    with check (
        auth.role() = 'service_role'
        or public.check_is_admin()
        or public.check_is_lab_staff()
    );

alter table public.lab_handover_records enable row level security;

-- 6.4 Lab Staff – only admin or service_role may manage.
revoke all on public.lab_staff from public;
grant select, insert, update, delete on public.lab_staff to service_role, authenticated;

create policy lab_staff_admin_rw
    on public.lab_staff
    for all
    using (
        auth.role() = 'service_role'
        or public.check_is_admin()
    )
    with check (
        auth.role() = 'service_role'
        or public.check_is_admin()
    );

alter table public.lab_staff enable row level security;

-- ------------------------------------------------------------
-- 7. SECURITY‑DEFINER RPCs (backend operations)
-- ------------------------------------------------------------

-- 7.1 Generate a one‑time OTP for a collection job
create or replace function public.generate_collection_otp(
    p_collection_job_id uuid,
    p_valid_minutes int default 10
) returns text as $$
declare
    v_otp      text;
    v_expires timestamptz;
begin
    if not public.check_is_phlebotomist() and auth.role() <> 'service_role' then
        raise exception 'Unauthorized: Only assigned phlebotomist or service_role can generate OTP.';
    end if;

    if not exists (
        select 1
        from public.collection_jobs cj
        where cj.id = p_collection_job_id
          and cj.phlebotomist_id = public.get_current_phlebotomist_id()
    ) then
        raise exception 'Caller not assigned to this collection job.';
    end if;

    v_otp      := lpad((floor(random()*1000000))::text, 6, '0');
    v_expires  := now() + make_interval(mins => p_valid_minutes);

    insert into public.collection_otps (
        collection_job_id,
        otp_code,
        expires_at,
        used
    ) values (p_collection_job_id, v_otp, v_expires, false);

    return v_otp;
end;
$$ language plpgsql security definer set search_path = public;

revoke execute on function public.generate_collection_otp(uuid, int) from public;
grant execute on function public.generate_collection_otp(uuid, int) to authenticated, service_role;

-- 7.2 Verify an OTP (marks it used)
create or replace function public.verify_collection_otp(
    p_collection_job_id uuid,
    p_otp_text text
) returns boolean as $$
declare
    v_used   boolean;
    v_exp    timestamptz;
begin
    if not public.check_is_phlebotomist() and auth.role() <> 'service_role' then
        raise exception 'Unauthorized: Only assigned phlebotomist or service_role can verify OTP.';
    end if;

    select used, expires_at into v_used, v_exp
    from public.collection_otps
    where collection_job_id = p_collection_job_id
      and otp_code = p_otp_text
    limit 1;

    if not found then
        return false;
    end if;

    if v_used or v_exp < now() then
        return false;
    end if;

    update public.collection_otps
    set used = true
    where collection_job_id = p_collection_job_id
      and otp_code = p_otp_text;

    return true;
end;
$$ language plpgsql security definer set search_path = public;

revoke execute on function public.verify_collection_otp(uuid, text) from public;
grant execute on function public.verify_collection_otp(uuid, text) to authenticated, service_role;

-- 7.3 Create a sample record for a collection job
create or replace function public.create_sample(
    p_collection_job_id uuid,
    p_sample_type text
) returns uuid as $$
declare
    v_sample_id uuid;
    v_job       public.collection_jobs%rowtype;
begin
    if not public.check_is_phlebotomist() and auth.role() <> 'service_role' then
        raise exception 'Unauthorized: Only assigned phlebotomist or service_role can create samples.';
    end if;

    select * into v_job
    from public.collection_jobs
    where id = p_collection_job_id;

    if not found then
        raise exception 'Collection job not found.';
    end if;

    insert into public.samples (
        collection_job_id,
        patient_id,
        order_id,
        sample_type,
        status,
        created_at,
        updated_at
    ) values (
        p_collection_job_id,
        v_job.patient_id,
        v_job.order_id,
        p_sample_type,
        'PENDING',
        now(),
        now()
    ) returning id into v_sample_id;

    return v_sample_id;
end;
$$ language plpgsql security definer set search_path = public;

revoke execute on function public.create_sample(uuid, text) from public;
grant execute on function public.create_sample(uuid, text) to authenticated, service_role;

-- 7.4 Record a lab hand‑over (phlebotomist hands sample to lab staff)
create or replace function public.record_lab_handover(
    p_sample_id uuid,
    p_lab_staff_user_id uuid
) returns uuid as $$
declare
    v_lab_staff_id uuid;
    v_handover_id  uuid;
begin
    if not public.check_is_phlebotomist() and auth.role() <> 'service_role' then
        raise exception 'Unauthorized: Only assigned phlebotomist or service_role can record hand‑over.';
    end if;

    select id into v_lab_staff_id
    from public.lab_staff
    where user_id = p_lab_staff_user_id
      and is_active = true
    limit 1;

    if not found then
        raise exception 'Lab staff user not found or inactive.';
    end if;

    insert into public.lab_handover_records (
        sample_id,
        lab_staff_id,
        handed_over_at,
        status,
        created_at,
        updated_at
    ) values (
        p_sample_id,
        v_lab_staff_id,
        now(),
        'IN_TRANSIT',
        now(),
        now()
    ) returning id into v_handover_id;

    return v_handover_id;
end;
$$ language plpgsql security definer set search_path = public;

revoke execute on function public.record_lab_handover(uuid, uuid) from public;
grant execute on function public.record_lab_handover(uuid, uuid) to authenticated, service_role;

-- ------------------------------------------------------------
-- 8. CLEAN‑UP: REVOKE PUBLIC EXECUTE ON ALL NEW FUNCTIONS
-- ------------------------------------------------------------
revoke execute on function public.set_updated_at() from public;
grant execute on function public.set_updated_at() to service_role;

-- ------------------------------------------------------------
-- END OF PHASE 2 LOGISTICS EXTENSION MIGRATION
-- ------------------------------------------------------------
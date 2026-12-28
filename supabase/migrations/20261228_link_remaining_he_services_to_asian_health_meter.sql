-- Link all remaining 38 active services previously labeled under
-- "Health Express Network" (17 Health Packages), "Health Express" (11 Genomics),
-- and "Health Express Care Team" (10 Home Nursing) to Asian Health Meter.

do $$
declare
  v_ahm_id uuid;
  v_linked_count int := 0;
begin
  select id into v_ahm_id
  from public.service_providers
  where lower(trim(name)) = 'asian health meter'
  limit 1;

  if v_ahm_id is null then
    raise exception 'Service provider "Asian Health Meter" was not found in public.service_providers.';
  end if;

  -- 1. Link all Health Express-labeled active services into provider_services for Asian Health Meter
  insert into public.provider_services (
    provider_id,
    service_id,
    provider_test_code,
    mrp,
    selling_price,
    b2b_price,
    discount_percentage,
    turnaround_time,
    home_collection_available,
    centre_visit_required,
    active
  )
  select
    v_ahm_id,
    s.id,
    s.service_code,
    coalesce(s.mrp, s.selling_price, 0),
    coalesce(s.selling_price, s.mrp, 0),
    s.b2b_price,
    s.discount_percentage,
    s.turnaround_time,
    coalesce(s.home_collection_available, true),
    coalesce(s.centre_visit_required, false),
    true
  from public.services s
  where s.active = true
    and s.provider ilike 'Health Express%'
  on conflict (provider_id, service_id) do update
    set active = true,
        updated_at = now();

  get diagnostics v_linked_count = row_count;

  -- 2. Update services.provider label so fallback displays Asian Health Meter everywhere
  update public.services
  set provider = 'Asian Health Meter',
      updated_at = now()
  where active = true
    and provider ilike 'Health Express%';

  raise notice 'Linked % Health Express services to Asian Health Meter.', v_linked_count;
end $$;

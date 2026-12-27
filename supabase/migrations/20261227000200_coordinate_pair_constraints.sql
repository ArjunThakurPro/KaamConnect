-- Keep optional coordinates absent as a pair, and within geographic bounds.
-- This migration intentionally stops without modifying rows if legacy data
-- needs cleanup; inspect and correct those rows through an approved process.
do $$
begin
  if exists (
    select 1
    from public.addresses
    where (latitude is null) <> (longitude is null)
       or (latitude is not null and (
         latitude not between -90 and 90
         or longitude not between -180 and 180
       ))
  ) then
    raise exception 'addresses contains partial or out-of-range coordinates; review existing rows before applying this migration';
  end if;

  if exists (
    select 1
    from public.worker_service_areas
    where (latitude is null) <> (longitude is null)
       or (latitude is not null and (
         latitude not between -90 and 90
         or longitude not between -180 and 180
       ))
  ) then
    raise exception 'worker_service_areas contains partial or out-of-range coordinates; review existing rows before applying this migration';
  end if;
end;
$$;

alter table public.addresses
  add constraint addresses_coordinate_pair_check
  check (
    (latitude is null and longitude is null)
    or (
      latitude is not null
      and longitude is not null
      and latitude between -90 and 90
      and longitude between -180 and 180
    )
  );

alter table public.worker_service_areas
  add constraint worker_service_areas_coordinate_pair_check
  check (
    (latitude is null and longitude is null)
    or (
      latitude is not null
      and longitude is not null
      and latitude between -90 and 90
      and longitude between -180 and 180
    )
  );

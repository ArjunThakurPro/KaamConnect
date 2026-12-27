-- Proposed Phase 7 migration. Review and apply manually; this file is not executed by the frontend.
-- Requires PostgreSQL/PostGIS support if PostGIS indexes/RPC functions are enabled.

-- Example public worker search RPC shape:
-- create or replace function public.search_nearby_workers(
--   customer_lat numeric,
--   customer_lng numeric,
--   customer_radius_km integer,
--   category_id uuid default null
-- ) returns table (...) language sql security definer stable as $$ ... $$;

create index if not exists worker_service_areas_coordinates_idx
  on public.worker_service_areas (worker_id, city, pincode)
  where latitude is not null and longitude is not null;

create index if not exists addresses_coordinates_idx
  on public.addresses (user_id, is_default)
  where latitude is not null and longitude is not null;

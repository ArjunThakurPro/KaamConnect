create or replace view public.worker_public_discovery
with (security_invoker=true)
as
select
  wp.id,
  wp.display_name,
  wp.bio,
  wp.experience_years,
  wp.hourly_rate,
  wp.visiting_charge,
  wp.service_radius_km,
  wp.availability_status,
  wp.verification_status,
  coalesce(round(avg(r.rating),2),0)::numeric(3,2) as average_rating,
  count(r.id) as review_count
from public.worker_profiles wp
left join public.reviews r on r.worker_id = wp.id
where wp.verification_status = 'approved'
group by wp.id;

grant select on public.worker_public_discovery to anon, authenticated;

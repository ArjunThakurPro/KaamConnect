-- Kaam Connect integration stabilization fixes.
-- Apply manually after migrations 20261226000100 through 20261226001100.

alter table public.profiles
  add column if not exists account_status text not null default 'active'
  constraint profiles_account_status_check check (account_status in ('active','suspended'));

-- Audit history is append-only for dashboard users.
drop policy if exists admin_audit_logs_admin_all on public.admin_audit_logs;
drop policy if exists admin_audit_logs_admin_select on public.admin_audit_logs;
create policy admin_audit_logs_admin_select on public.admin_audit_logs
  for select to authenticated
  using (public.is_admin());

revoke insert, update, delete on public.admin_audit_logs from authenticated, anon;
grant select on public.admin_audit_logs to authenticated;

-- Keep the public discovery view compatible with nested worker queries.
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

create index if not exists worker_profiles_verification_idx
  on public.worker_profiles(verification_status);
create index if not exists worker_profiles_availability_idx
  on public.worker_profiles(availability_status);
create index if not exists worker_services_worker_category_idx
  on public.worker_services(worker_id, category_id);
create index if not exists worker_service_areas_worker_idx
  on public.worker_service_areas(worker_id);
create index if not exists bookings_customer_status_idx
  on public.bookings(customer_id, booking_status);
create index if not exists bookings_worker_status_idx
  on public.bookings(worker_id, booking_status);
create index if not exists notifications_user_read_idx
  on public.notifications(user_id, is_read);

-- Notify participants when a booking status changes.
create or replace function public.notify_booking_status_change()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_worker_user uuid;
begin
  if tg_op <> 'UPDATE'
     or new.booking_status is not distinct from old.booking_status then
    return new;
  end;

  select user_id into v_worker_user
  from public.worker_profiles
  where id = new.worker_id;

  if v_worker_user is not null then
    insert into public.notifications(user_id,title,message,type)
    values (
      v_worker_user,
      'Booking status updated',
      'Booking ' || new.booking_number || ' changed to ' || replace(new.booking_status,'_',' '),
      'booking'
    );
  end;

  insert into public.notifications(user_id,title,message,type)
  values (
    new.customer_id,
    'Booking status updated',
    'Booking ' || new.booking_number || ' changed to ' || replace(new.booking_status,'_',' '),
    'booking'
  );
  return new;
end;
$$;

drop trigger if exists notify_booking_status_change on public.bookings;
create trigger notify_booking_status_change
after update of booking_status on public.bookings
for each row execute function public.notify_booking_status_change();

-- Notify the worker when a completed booking receives a review.
create or replace function public.notify_review_submitted()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_worker_user uuid;
begin
  select user_id into v_worker_user
  from public.worker_profiles
  where id = new.worker_id;

  if v_worker_user is not null then
    insert into public.notifications(user_id,title,message,type)
    values (
      v_worker_user,
      'New customer review',
      'A customer submitted a ' || new.rating || '-star review.',
      'review'
    );
  end;
  return new;
end;
$$;

drop trigger if exists notify_review_submitted on public.reviews;
create trigger notify_review_submitted
after insert on public.reviews
for each row execute function public.notify_review_submitted();

-- Enable realtime only for tables not already included in the publication.
do $$
declare
  v_table text;
begin
  foreach v_table in array array[
    'public.bookings',
    'public.notifications',
    'public.messages',
    'public.worker_profiles',
    'public.reviews'
  ]
  loop
    if not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = split_part(v_table,'.',1)
        and tablename = split_part(v_table,'.',2)
    ) then
      execute format('alter publication supabase_realtime add table %s', v_table);
    end;
  end loop;
end;
$$;

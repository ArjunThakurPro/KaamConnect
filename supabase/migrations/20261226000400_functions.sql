create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.user_roles
    where user_id = auth.uid() and role = 'admin'
  );
$$;

create or replace function public.is_worker_owner(p_worker_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.worker_profiles
    where id = p_worker_id and user_id = auth.uid()
  );
$$;

create or replace function public.register_worker(p_display_name text, p_bio text default null)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_worker_id uuid;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end;
  if coalesce(btrim(p_display_name),'') = '' then
    raise exception 'Display name is required';
  end;

  insert into public.user_roles(user_id, role)
  values (auth.uid(), 'worker')
  on conflict do nothing;

  insert into public.worker_profiles(user_id, display_name, bio)
  values (auth.uid(), btrim(p_display_name), p_bio)
  on conflict (user_id) do update
    set display_name = excluded.display_name,
        bio = excluded.bio,
        updated_at = now()
  returning id into v_worker_id;
  return v_worker_id;
end;
$$;

create or replace function public.create_booking(
  p_worker_id uuid,
  p_service_id uuid,
  p_address_id uuid,
  p_problem_description text,
  p_scheduled_start timestamptz,
  p_scheduled_end timestamptz
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_customer_id uuid := auth.uid();
  v_worker_user_id uuid;
  v_booking_id uuid;
  v_booking_number text;
  v_address_user_id uuid;
  v_service_worker_id uuid;
  v_price numeric(12,2);
begin
  if v_customer_id is null then raise exception 'Authentication required'; end;
  if p_scheduled_start <= now() then raise exception 'Scheduled start must be in the future'; end;
  if p_scheduled_start >= p_scheduled_end then raise exception 'Invalid booking schedule'; end;

  select user_id into v_worker_user_id
  from public.worker_profiles where id = p_worker_id;
  if v_worker_user_id is null then raise exception 'Worker not found'; end;
  if v_worker_user_id = v_customer_id then raise exception 'Customers cannot book themselves'; end;

  select user_id into v_address_user_id
  from public.addresses where id = p_address_id;
  if v_address_user_id is distinct from v_customer_id then
    raise exception 'Address does not belong to the customer';
  end;

  select ws.worker_id, ws.price
  into v_service_worker_id, v_price
  from public.worker_services ws where ws.id = p_service_id;
  if v_service_worker_id is distinct from p_worker_id then
    raise exception 'Selected service does not belong to the worker';
  end;

  if exists (
    select 1 from public.bookings b
    where b.worker_id = p_worker_id
      and b.booking_status in ('pending','accepted','in_progress')
      and tstzrange(b.scheduled_start, b.scheduled_end, '[)') &&
          tstzrange(p_scheduled_start, p_scheduled_end, '[)')
  ) then raise exception 'Worker already has a confirmed or pending overlapping booking'; end;

  v_booking_number := 'KC-' || to_char(now(), 'YYYYMMDD') || '-' ||
                      upper(substr(replace(gen_random_uuid()::text,'-',''),1,8));

  insert into public.bookings(
    booking_number, customer_id, worker_id, service_id, address_id,
    problem_description, scheduled_start, scheduled_end, estimated_price
  ) values (
    v_booking_number, v_customer_id, p_worker_id, p_service_id, p_address_id,
    p_problem_description, p_scheduled_start, p_scheduled_end, v_price
  ) returning id into v_booking_id;

  insert into public.conversations(booking_id, customer_id, worker_id)
  values (v_booking_id, v_customer_id, p_worker_id);

  return v_booking_id;
end;
$$;

create or replace function public.change_booking_status(
  p_booking_id uuid,
  p_new_status text,
  p_cancellation_reason text default null
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_booking public.bookings%rowtype;
  v_worker_user_id uuid;
begin
  select * into v_booking from public.bookings where id = p_booking_id;
  if v_booking.id is null then raise exception 'Booking not found'; end;

  select user_id into v_worker_user_id
  from public.worker_profiles where id = v_booking.worker_id;

  if p_new_status not in ('accepted','rejected','in_progress','completed','cancelled') then
    raise exception 'Invalid target status';
  end;

  if public.is_admin() then
    null;
  elsif v_booking.customer_id = auth.uid() then
    if p_new_status <> 'cancelled'
       or v_booking.booking_status not in ('pending','accepted') then
      raise exception 'Customer cannot make this status change';
    end;
  elsif v_worker_user_id = auth.uid() then
    if not (
      (v_booking.booking_status = 'pending' and p_new_status in ('accepted','rejected'))
      or (v_booking.booking_status = 'accepted' and p_new_status = 'in_progress')
      or (v_booking.booking_status = 'in_progress' and p_new_status = 'completed')
    ) then raise exception 'Worker cannot make this status change'; end;
  else
    raise exception 'Not authorized to change this booking';
  end;

  update public.bookings
  set booking_status = p_new_status,
      cancellation_reason = case when p_new_status = 'cancelled' then p_cancellation_reason else cancellation_reason end,
      updated_at = now()
  where id = p_booking_id;
end;
$$;

create or replace function public.submit_review(
  p_booking_id uuid,
  p_rating smallint,
  p_review_text text default null
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_booking public.bookings%rowtype;
  v_review_id uuid;
begin
  select * into v_booking from public.bookings where id = p_booking_id;
  if v_booking.id is null then raise exception 'Booking not found'; end;
  if v_booking.customer_id <> auth.uid() then raise exception 'Only the customer can review'; end;
  if v_booking.booking_status <> 'completed' then raise exception 'Booking must be completed'; end;
  if p_rating not between 1 and 5 then raise exception 'Rating must be between 1 and 5'; end;

  insert into public.reviews(booking_id, customer_id, worker_id, rating, review_text)
  values (p_booking_id, v_booking.customer_id, v_booking.worker_id, p_rating, p_review_text)
  returning id into v_review_id;
  return v_review_id;
end;
$$;

revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;
revoke execute on function public.is_worker_owner(uuid) from public, anon;
grant execute on function public.is_worker_owner(uuid) to authenticated;
grant execute on function public.register_worker(text,text) to authenticated;
grant execute on function public.create_booking(uuid,uuid,uuid,text,timestamptz,timestamptz) to authenticated;
grant execute on function public.change_booking_status(uuid,text,text) to authenticated;
grant execute on function public.submit_review(uuid,smallint,text) to authenticated;

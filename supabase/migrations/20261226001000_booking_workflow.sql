create extension if not exists btree_gist;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'bookings_no_overlap'
      and conrelid = 'public.bookings'::regclass
  ) then
    alter table public.bookings
      add constraint bookings_no_overlap
      exclude using gist (
        worker_id with =,
        tstzrange(scheduled_start, scheduled_end, '[)') with &&
      )
      where (booking_status in ('pending','accepted','in_progress'));
  end;
end $$;

create or replace function public.get_available_slots(
  p_worker_id uuid,
  p_date date,
  p_duration_minutes integer default 60
)
returns table(slot_start timestamptz, slot_end timestamptz, is_available boolean)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_day integer;
  v_slot_start timestamptz;
  v_slot_end timestamptz;
  v_availability record;
begin
  if p_duration_minutes is null or p_duration_minutes <= 0 then
    p_duration_minutes := 60;
  end;
  if p_date is null or p_date < (now() at time zone 'Asia/Kolkata')::date then
    return;
  end;

  v_day := extract(dow from p_date)::integer;
  for v_availability in
    select a.start_time, a.end_time
    from public.worker_availability a
    where a.worker_id = p_worker_id
      and a.day_of_week = v_day
      and a.is_available = true
    order by a.start_time
  loop
    v_slot_start := make_timestamptz(
      extract(year from p_date)::integer,
      extract(month from p_date)::integer,
      extract(day from p_date)::integer,
      extract(hour from v_availability.start_time)::integer,
      extract(minute from v_availability.start_time)::integer,
      0,
      'Asia/Kolkata'
    );
    while v_slot_start + (p_duration_minutes || ' minutes')::interval <=
          make_timestamptz(
            extract(year from p_date)::integer,
            extract(month from p_date)::integer,
            extract(day from p_date)::integer,
            extract(hour from v_availability.end_time)::integer,
            extract(minute from v_availability.end_time)::integer,
            0,
            'Asia/Kolkata'
          )
    loop
      v_slot_end := v_slot_start + (p_duration_minutes || ' minutes')::interval;
      slot_start := v_slot_start;
      slot_end := v_slot_end;
      is_available :=
        v_slot_start > now()
        and not exists (
          select 1
          from public.bookings b
          where b.worker_id = p_worker_id
            and b.booking_status in ('pending','accepted','in_progress')
            and tstzrange(b.scheduled_start, b.scheduled_end, '[)') &&
                tstzrange(v_slot_start, v_slot_end, '[)')
        );
      return next;
      v_slot_start := v_slot_start + interval '60 minutes';
    end loop;
  end loop;
end;
$$;

revoke all on function public.get_available_slots(uuid, date, integer) from public;
grant execute on function public.get_available_slots(uuid, date, integer) to anon, authenticated;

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
  v_worker_status text;
  v_booking_id uuid;
  v_booking_number text;
  v_address_user_id uuid;
  v_address_city text;
  v_address_pincode text;
  v_service_worker_id uuid;
  v_price numeric(12,2);
  v_slot_available boolean;
begin
  if v_customer_id is null then raise exception 'Authentication required'; end;
  if p_scheduled_start is null or p_scheduled_end is null then raise exception 'Invalid booking schedule'; end;
  if p_scheduled_start <= now() then raise exception 'Scheduled start must be in the future'; end;
  if p_scheduled_start >= p_scheduled_end then raise exception 'Invalid booking schedule'; end;
  if p_problem_description is null or char_length(trim(p_problem_description)) < 10 then
    raise exception 'Problem description must contain at least 10 characters';
  end;

  select user_id, verification_status
  into v_worker_user_id, v_worker_status
  from public.worker_profiles
  where id = p_worker_id;
  if v_worker_user_id is null then raise exception 'Worker not found'; end;
  if v_worker_status <> 'approved' then raise exception 'Worker is not approved'; end;
  if v_worker_user_id = v_customer_id then raise exception 'Customers cannot book themselves'; end;

  select user_id, city, pincode
  into v_address_user_id, v_address_city, v_address_pincode
  from public.addresses
  where id = p_address_id;
  if v_address_user_id is distinct from v_customer_id then
    raise exception 'Address does not belong to the customer';
  end;
  if not exists (
    select 1
    from public.worker_service_areas a
    where a.worker_id = p_worker_id
      and (a.city is not distinct from v_address_city or a.pincode is not distinct from v_address_pincode)
  ) then raise exception 'Worker does not serve the selected address'; end;

  select ws.worker_id, ws.price
  into v_service_worker_id, v_price
  from public.worker_services ws
  where ws.id = p_service_id;
  if v_service_worker_id is distinct from p_worker_id then
    raise exception 'Selected service does not belong to the worker';
  end;

  select exists (
    select 1
    from public.get_available_slots(
      p_worker_id,
      (p_scheduled_start at time zone 'Asia/Kolkata')::date,
      ceil(extract(epoch from (p_scheduled_end - p_scheduled_start)) / 60)::integer
    ) s
    where s.slot_start = p_scheduled_start
      and s.slot_end = p_scheduled_end
      and s.is_available
  ) into v_slot_available;
  if not coalesce(v_slot_available, false) then
    raise exception 'Selected time slot is unavailable';
  end;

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

revoke all on function public.create_booking(uuid,uuid,uuid,text,timestamptz,timestamptz) from public;
grant execute on function public.create_booking(uuid,uuid,uuid,text,timestamptz,timestamptz) to authenticated;

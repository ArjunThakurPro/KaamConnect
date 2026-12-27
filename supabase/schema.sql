-- Kaam Connect | Supabase, PostgreSQL 15+
-- Run the whole file in SQL Editor. Seed categories separately.
-- Replaces the named policies and triggers in this file. No table or user data is dropped.
-- This consolidated baseline includes migrations through 20261226001500.
-- Apply later migrations separately in filename order, including
-- 20261226001600_cash_payments.sql and
-- 20261227000100_worker_payment_confirmation.sql.
begin;
-- Migration: 20261226000100_extensions.sql
create extension if not exists "pgcrypto";
create extension if not exists "pg_trgm";
create extension if not exists btree_gist;



-- Migration: 20261226000200_tables.sql
-- Core identity
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  phone text,
  profile_image text,
  city text,
  state text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_phone_india_check
    check (phone is null or phone ~ '^([+]91[- ]?)?[6-9][0-9]{9}$')
);

create table if not exists public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('customer','worker','admin')),
  created_at timestamptz not null default now(),
  unique (user_id, role)
);

create table if not exists public.worker_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  display_name text not null,
  bio text,
  experience_years integer not null default 0 check (experience_years >= 0),
  hourly_rate numeric(12,2) check (hourly_rate is null or hourly_rate >= 0),
  visiting_charge numeric(12,2) not null default 0 check (visiting_charge >= 0),
  service_radius_km integer not null default 10 check (service_radius_km >= 1),
  availability_status text not null default 'offline'
    check (availability_status in ('available','busy','offline')),
  verification_status text not null default 'pending'
    check (verification_status in ('pending','submitted','approved','rejected')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.service_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  description text,
  icon text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.worker_services (
  id uuid primary key default gen_random_uuid(),
  worker_id uuid not null references public.worker_profiles(id) on delete cascade,
  category_id uuid not null references public.service_categories(id) on delete restrict,
  price numeric(12,2) not null check (price >= 0),
  description text,
  created_at timestamptz not null default now(),
  unique (worker_id, category_id)
);

create table if not exists public.addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  address_line text not null,
  landmark text,
  city text not null,
  state text not null,
  pincode text not null
    constraint addresses_pincode_check check (pincode ~ '^[1-9][0-9]{5}$'),
  latitude numeric(9,6),
  longitude numeric(9,6),
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  constraint addresses_latitude_check check (latitude is null or latitude between -90 and 90),
  constraint addresses_longitude_check check (longitude is null or longitude between -180 and 180)
);

create table if not exists public.worker_service_areas (
  id uuid primary key default gen_random_uuid(),
  worker_id uuid not null references public.worker_profiles(id) on delete cascade,
  city text not null,
  locality text,
  pincode text constraint worker_service_areas_pincode_check
    check (pincode is null or pincode ~ '^[1-9][0-9]{5}$'),
  latitude numeric(9,6),
  longitude numeric(9,6)
);

create table if not exists public.worker_availability (
  id uuid primary key default gen_random_uuid(),
  worker_id uuid not null references public.worker_profiles(id) on delete cascade,
  day_of_week smallint not null check (day_of_week between 0 and 6),
  start_time time not null,
  end_time time not null,
  is_available boolean not null default true,
  constraint worker_availability_time_check check (start_time <> end_time),
  unique (worker_id, day_of_week, start_time, end_time)
);

create table if not exists public.worker_holidays (
  id uuid primary key default gen_random_uuid(),
  worker_id uuid not null references public.worker_profiles(id) on delete cascade,
  holiday_date date not null,
  created_at timestamptz not null default now(),
  unique (worker_id, holiday_date)
);

create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),
  booking_number text not null unique,
  customer_id uuid not null references auth.users(id) on delete restrict,
  worker_id uuid not null references public.worker_profiles(id) on delete restrict,
  service_id uuid not null references public.worker_services(id) on delete restrict,
  address_id uuid not null references public.addresses(id) on delete restrict,
  problem_description text,
  scheduled_start timestamptz not null,
  scheduled_end timestamptz not null,
  estimated_price numeric(12,2) check (estimated_price is null or estimated_price >= 0),
  final_price numeric(12,2) check (final_price is null or final_price >= 0),
  booking_status text not null default 'pending'
    check (booking_status in ('pending','accepted','rejected','in_progress','completed','cancelled')),
  cancellation_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint bookings_schedule_check check (scheduled_start < scheduled_end),
  constraint bookings_no_overlap exclude using gist (
    worker_id with =,
    tstzrange(scheduled_start, scheduled_end, '[)') with &&
  ) where (booking_status in ('pending','accepted','in_progress'))
);

create table if not exists public.booking_status_history (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete cascade,
  previous_status text,
  new_status text not null,
  changed_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null unique references public.bookings(id) on delete cascade,
  customer_id uuid not null references auth.users(id) on delete cascade,
  worker_id uuid not null references public.worker_profiles(id) on delete cascade,
  rating smallint not null check (rating between 1 and 5),
  review_text text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.favourites (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references auth.users(id) on delete cascade,
  worker_id uuid not null references public.worker_profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (customer_id, worker_id)
);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete restrict,
  amount numeric(12,2) not null check (amount >= 0),
  currency text not null default 'INR',
  payment_method text,
  payment_status text not null default 'pending'
    check (payment_status in ('pending','authorized','paid','failed','refunded','cancelled')),
  transaction_reference text,
  created_at timestamptz not null default now(),
  unique (booking_id, transaction_reference)
);

create table if not exists public.worker_earnings (
  id uuid primary key default gen_random_uuid(),
  worker_id uuid not null references public.worker_profiles(id) on delete restrict,
  booking_id uuid not null unique references public.bookings(id) on delete restrict,
  total_amount numeric(12,2) not null check (total_amount >= 0),
  platform_commission numeric(12,2) not null check (platform_commission >= 0),
  net_amount numeric(12,2) not null check (net_amount >= 0),
  payout_status text not null default 'pending'
    check (payout_status in ('pending','processing','paid','on_hold','cancelled')),
  created_at timestamptz not null default now()
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  message text not null,
  type text not null default 'system',
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null unique references public.bookings(id) on delete cascade,
  customer_id uuid not null references auth.users(id) on delete cascade,
  worker_id uuid not null references public.worker_profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  message text not null,
  created_at timestamptz not null default now(),
  read_at timestamptz
);

create table if not exists public.complaints (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid references public.bookings(id) on delete set null,
  raised_by uuid not null references auth.users(id) on delete cascade,
  subject text not null,
  description text not null,
  status text not null default 'open'
    check (status in ('open','investigating','resolved','closed')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

create table if not exists public.worker_verifications (
  id uuid primary key default gen_random_uuid(),
  worker_id uuid not null references public.worker_profiles(id) on delete cascade,
  document_type text not null,
  private_storage_path text not null,
  verification_status text not null default 'pending'
    check (verification_status in ('pending','submitted','approved','rejected')),
  rejection_reason text,
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.admin_audit_logs (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid not null references auth.users(id) on delete restrict,
  action text not null,
  target_type text not null,
  target_id uuid,
  created_at timestamptz not null default now()
);


-- Migration: 20261226000300_indexes.sql
create index if not exists profiles_phone_idx on public.profiles(phone);
create index if not exists user_roles_user_id_idx on public.user_roles(user_id);
create index if not exists worker_profiles_user_id_idx on public.worker_profiles(user_id);
create index if not exists worker_profiles_verification_idx on public.worker_profiles(verification_status);
create index if not exists worker_services_worker_idx on public.worker_services(worker_id);
create index if not exists worker_services_category_idx on public.worker_services(category_id);
create index if not exists addresses_user_idx on public.addresses(user_id);
create index if not exists worker_service_areas_worker_idx on public.worker_service_areas(worker_id);
create index if not exists worker_availability_worker_idx on public.worker_availability(worker_id);
create index if not exists bookings_customer_idx on public.bookings(customer_id);
create index if not exists bookings_worker_idx on public.bookings(worker_id);
create index if not exists bookings_status_idx on public.bookings(booking_status);
create index if not exists bookings_schedule_idx on public.bookings(worker_id, scheduled_start, scheduled_end);
create index if not exists booking_status_history_booking_idx on public.booking_status_history(booking_id);
create index if not exists reviews_worker_idx on public.reviews(worker_id);
create index if not exists favourites_customer_idx on public.favourites(customer_id);
create index if not exists payments_booking_idx on public.payments(booking_id);
create index if not exists worker_earnings_worker_idx on public.worker_earnings(worker_id);
create index if not exists notifications_user_unread_idx on public.notifications(user_id, is_read);
create index if not exists messages_conversation_created_idx on public.messages(conversation_id, created_at);
create index if not exists complaints_status_idx on public.complaints(status);
create index if not exists worker_verifications_worker_idx on public.worker_verifications(worker_id);



-- Migration: 20261226000400_functions.sql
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
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;
  if coalesce(btrim(p_display_name),'') = '' then
    raise exception 'Display name is required';
  end if;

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

create or replace function public.get_available_slots(
  p_worker_id uuid,
  p_date date,
  p_duration_minutes integer default 60
)
returns table(
  slot_start timestamptz,
  slot_end timestamptz,
  is_available boolean,
  availability_status text
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_day integer;
  v_date_start timestamptz;
  v_date_end timestamptz;
  v_window_start timestamptz;
  v_window_end timestamptz;
  v_window_date date;
  v_slot_start timestamptz;
  v_slot_end timestamptz;
  v_availability record;
  v_candidate_count integer := 0;
  v_worker_status text;
begin
  if p_duration_minutes is null or p_duration_minutes <= 0 then
    p_duration_minutes := 60;
  end if;

  if p_worker_id is null or p_date is null then
    slot_start := null;
    slot_end := null;
    is_available := false;
    availability_status := 'no_date';
    return next;
    return;
  end if;

  if p_date < (now() at time zone 'Asia/Kolkata')::date then
    slot_start := null;
    slot_end := null;
    is_available := false;
    availability_status := 'past_date';
    return next;
    return;
  end if;

  select wp.availability_status
  into v_worker_status
  from public.worker_profiles wp
  where wp.id = p_worker_id
    and wp.verification_status = 'approved';

  if not found or v_worker_status is distinct from 'available' then
    slot_start := null;
    slot_end := null;
    is_available := false;
    availability_status := 'worker_unavailable';
    return next;
    return;
  end if;

  if exists (
    select 1
    from public.worker_holidays h
    where h.worker_id = p_worker_id
      and h.holiday_date = p_date
  ) then
    slot_start := null;
    slot_end := null;
    is_available := false;
    availability_status := 'holiday';
    return next;
    return;
  end if;

  v_day := extract(dow from p_date)::integer;
  if exists (
    select 1
    from public.worker_availability a
    where a.worker_id = p_worker_id
      and a.day_of_week = v_day
      and a.is_available = false
      and a.start_time = time '00:00'
      and a.end_time = time '23:59'
  ) then
    slot_start := null;
    slot_end := null;
    is_available := false;
    availability_status := 'no_working_hours';
    return next;
    return;
  end if;

  if not exists (
    select 1
    from public.worker_availability a
    where a.worker_id = p_worker_id
      and a.is_available = true
      and (
        a.day_of_week = v_day
        or (
          a.day_of_week = ((v_day + 6) % 7)
          and a.end_time < a.start_time
          and a.end_time > time '00:00'
        )
      )
  ) then
    slot_start := null;
    slot_end := null;
    is_available := false;
    availability_status := 'no_working_hours';
    return next;
    return;
  end if;

  v_date_start := (p_date + time '00:00') at time zone 'Asia/Kolkata';
  v_date_end := v_date_start + interval '1 day';

  for v_availability in
    select
      a.start_time,
      a.end_time,
      (a.day_of_week <> v_day) as previous_day
    from public.worker_availability a
    where a.worker_id = p_worker_id
      and a.is_available = true
      and (
        a.day_of_week = v_day
        or (
          a.day_of_week = ((v_day + 6) % 7)
          and a.end_time < a.start_time
          and a.end_time > time '00:00'
        )
      )
    order by (a.day_of_week = v_day), a.start_time
  loop
    v_window_date := case when v_availability.previous_day then p_date - 1 else p_date end;
    v_window_start := (v_window_date + v_availability.start_time) at time zone 'Asia/Kolkata';
    v_window_end := (v_window_date + v_availability.end_time) at time zone 'Asia/Kolkata';
    if v_availability.end_time <= v_availability.start_time then
      v_window_end := v_window_end + interval '1 day';
    end if;

    v_slot_start := v_window_start;
    while v_slot_start + make_interval(mins => p_duration_minutes) <= v_window_end
      and v_slot_start < v_date_end
    loop
      v_slot_end := v_slot_start + make_interval(mins => p_duration_minutes);
      if v_slot_start >= v_date_start then
        slot_start := v_slot_start;
        slot_end := v_slot_end;
        is_available :=
          slot_start > now()
          and not exists (
            select 1
            from public.bookings b
            where b.worker_id = p_worker_id
              and b.booking_status in ('pending','accepted','in_progress')
              and tstzrange(b.scheduled_start, b.scheduled_end, '[)') &&
                  tstzrange(slot_start, slot_end, '[)')
          )
          and not exists (
            select 1
            from public.worker_holidays h
            where h.worker_id = p_worker_id
              and h.holiday_date between
                (slot_start at time zone 'Asia/Kolkata')::date
                and ((slot_end - interval '1 microsecond') at time zone 'Asia/Kolkata')::date
          )
          and not exists (
            select 1
            from public.worker_availability closed_day
            where closed_day.worker_id = p_worker_id
              and closed_day.is_available = false
              and closed_day.start_time = time '00:00'
              and closed_day.end_time = time '23:59'
              and closed_day.day_of_week in (
                extract(dow from (slot_start at time zone 'Asia/Kolkata'))::integer,
                extract(dow from ((slot_end - interval '1 microsecond') at time zone 'Asia/Kolkata'))::integer
              )
          );
        availability_status := 'working_hours';
        v_candidate_count := v_candidate_count + 1;
        return next;
      end if;
      v_slot_start := v_slot_start + make_interval(mins => p_duration_minutes);
    end loop;
  end loop;

  if v_candidate_count = 0 then
    slot_start := null;
    slot_end := null;
    is_available := false;
    availability_status := 'no_matching_slot_duration';
    return next;
  end if;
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
  if v_customer_id is null then raise exception 'Authentication required'; end if;
  if p_scheduled_start is null or p_scheduled_end is null then raise exception 'Invalid booking schedule'; end if;
  if p_scheduled_start <= now() then raise exception 'Scheduled start must be in the future'; end if;
  if p_scheduled_start >= p_scheduled_end then raise exception 'Invalid booking schedule'; end if;
  if p_problem_description is null or char_length(trim(p_problem_description)) < 10 then
    raise exception 'Problem description must contain at least 10 characters';
  end if;

  select user_id, verification_status into v_worker_user_id, v_worker_status
  from public.worker_profiles where id = p_worker_id;
  if v_worker_user_id is null then raise exception 'Worker not found'; end if;
  if v_worker_status <> 'approved' then raise exception 'Worker is not approved'; end if;
  if v_worker_user_id = v_customer_id then raise exception 'Customers cannot book themselves'; end if;

  select user_id, city, pincode into v_address_user_id, v_address_city, v_address_pincode
  from public.addresses where id = p_address_id;
  if v_address_user_id is distinct from v_customer_id then
    raise exception 'Address does not belong to the customer';
  end if;
  if not exists (
    select 1 from public.worker_service_areas a
    where a.worker_id = p_worker_id
      and (a.city is not distinct from v_address_city or a.pincode is not distinct from v_address_pincode)
  ) then raise exception 'Worker does not serve the selected address'; end if;

  select ws.worker_id, ws.price
  into v_service_worker_id, v_price
  from public.worker_services ws where ws.id = p_service_id;
  if v_service_worker_id is distinct from p_worker_id then
    raise exception 'Selected service does not belong to the worker';
  end if;

  select exists (
    select 1
    from public.get_available_slots(
      p_worker_id,
      (p_scheduled_start at time zone 'Asia/Kolkata')::date,
      ceil(extract(epoch from (p_scheduled_end - p_scheduled_start)) / 60)::integer
    ) s
    where s.slot_start = p_scheduled_start and s.slot_end = p_scheduled_end and s.is_available
  ) into v_slot_available;
  if not coalesce(v_slot_available, false) then raise exception 'Selected time slot is unavailable'; end if;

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
  select * into v_booking from public.bookings where id = p_booking_id for update;
  if v_booking.id is null then raise exception 'Booking not found'; end if;

  select user_id into v_worker_user_id
  from public.worker_profiles where id = v_booking.worker_id;

  if p_new_status not in ('accepted','rejected','in_progress','completed','cancelled') then
    raise exception 'Invalid target status';
  end if;

  if public.is_admin() then
    null;
  elsif v_booking.customer_id = auth.uid() then
    if p_new_status <> 'cancelled'
       or v_booking.booking_status not in ('pending','accepted') then
      raise exception 'Customer cannot make this status change';
    end if;
  elsif v_worker_user_id = auth.uid() then
    if not (
      (v_booking.booking_status = 'pending' and p_new_status in ('accepted','rejected'))
      or (v_booking.booking_status = 'accepted' and p_new_status = 'in_progress')
      or (v_booking.booking_status = 'in_progress' and p_new_status = 'completed')
    ) then raise exception 'Worker cannot make this status change'; end if;
  else
    raise exception 'Not authorized to change this booking';
  end if;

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
  if v_booking.id is null then raise exception 'Booking not found'; end if;
  if v_booking.customer_id is distinct from auth.uid() then raise exception 'Only the customer can review'; end if;
  if v_booking.booking_status <> 'completed' then raise exception 'Booking must be completed'; end if;
  if p_rating not between 1 and 5 then raise exception 'Rating must be between 1 and 5'; end if;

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
revoke execute on function public.register_worker(text,text),
  public.create_booking(uuid,uuid,uuid,text,timestamptz,timestamptz),
  public.change_booking_status(uuid,text,text),
  public.submit_review(uuid,smallint,text) from public, anon;
grant execute on function public.register_worker(text,text) to authenticated;
grant execute on function public.create_booking(uuid,uuid,uuid,text,timestamptz,timestamptz) to authenticated;
grant execute on function public.change_booking_status(uuid,text,text) to authenticated;
grant execute on function public.submit_review(uuid,smallint,text) to authenticated;


-- Migration: 20261226000500_triggers.sql
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists set_profiles_updated_at on public.profiles;
create trigger set_profiles_updated_at before update on public.profiles
for each row execute function public.set_updated_at();
drop trigger if exists set_worker_profiles_updated_at on public.worker_profiles;
create trigger set_worker_profiles_updated_at before update on public.worker_profiles
for each row execute function public.set_updated_at();
drop trigger if exists set_bookings_updated_at on public.bookings;
create trigger set_bookings_updated_at before update on public.bookings
for each row execute function public.set_updated_at();
drop trigger if exists set_reviews_updated_at on public.reviews;
create trigger set_reviews_updated_at before update on public.reviews
for each row execute function public.set_updated_at();

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.profiles(id, full_name)
  values (
    new.id,
    nullif(btrim(coalesce(new.raw_user_meta_data->>'full_name','')),'')
  )
  on conflict (id) do nothing;

  insert into public.user_roles(user_id, role)
  values (new.id, 'customer')
  on conflict (user_id, role) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_auth_user();

create or replace function public.validate_booking_before_write()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_worker_user_id uuid;
  v_service_worker_id uuid;
  v_address_user_id uuid;
begin
  if new.scheduled_start >= new.scheduled_end then
    raise exception 'Invalid booking schedule';
  end if;
  select user_id into v_worker_user_id
  from public.worker_profiles where id = new.worker_id;
  if v_worker_user_id = new.customer_id then
    raise exception 'Customers cannot book themselves';
  end if;
  select worker_id into v_service_worker_id
  from public.worker_services where id = new.service_id;
  if v_service_worker_id is distinct from new.worker_id then
    raise exception 'Selected service does not belong to the worker';
  end if;
  select user_id into v_address_user_id
  from public.addresses where id = new.address_id;
  if v_address_user_id is distinct from new.customer_id then
    raise exception 'Address does not belong to the customer';
  end if;
  if exists (
    select 1 from public.bookings b
    where b.id is distinct from new.id
      and b.worker_id = new.worker_id
      and b.booking_status in ('pending','accepted','in_progress')
      and tstzrange(b.scheduled_start,b.scheduled_end,'[)') &&
          tstzrange(new.scheduled_start,new.scheduled_end,'[)')
  ) then raise exception 'Worker already has an overlapping booking'; end if;

  if tg_op = 'UPDATE' and new.booking_status is distinct from old.booking_status then
    if public.is_admin() then
      null;
    elsif old.customer_id = auth.uid() then
      if new.booking_status <> 'cancelled'
         or old.booking_status not in ('pending','accepted') then
        raise exception 'Customer cannot make this status change';
      end if;
    elsif v_worker_user_id = auth.uid() then
      if not (
        (old.booking_status='pending' and new.booking_status in ('accepted','rejected'))
        or (old.booking_status='accepted' and new.booking_status='in_progress')
        or (old.booking_status='in_progress' and new.booking_status='completed')
      ) then raise exception 'Worker cannot make this status change'; end if;
    else
      raise exception 'Not authorized to change booking status';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists validate_booking_before_write on public.bookings;
create trigger validate_booking_before_write
before insert or update on public.bookings
for each row execute function public.validate_booking_before_write();

create or replace function public.record_booking_status_history()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'UPDATE' and new.booking_status is distinct from old.booking_status then
    insert into public.booking_status_history(
      booking_id, previous_status, new_status, changed_by
    ) values (new.id, old.booking_status, new.booking_status, auth.uid());
  end if;
  return new;
end;
$$;

drop trigger if exists record_booking_status_history on public.bookings;
create trigger record_booking_status_history
after update of booking_status on public.bookings
for each row execute function public.record_booking_status_history();

create or replace function public.validate_review()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_booking public.bookings%rowtype;
begin
  select * into v_booking from public.bookings where id = new.booking_id;
  if not found or v_booking.booking_status <> 'completed' then
    raise exception 'Review requires a completed booking';
  end if;
  if v_booking.customer_id <> new.customer_id
     or v_booking.worker_id <> new.worker_id then
    raise exception 'Review identities must match the booking';
  end if;
  if new.rating not between 1 and 5 then
    raise exception 'Rating must be between 1 and 5';
  end if;
  return new;
end;
$$;

drop trigger if exists validate_review on public.reviews;
create trigger validate_review
before insert or update on public.reviews
for each row execute function public.validate_review();

create or replace function public.validate_message_participant()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_conversation public.conversations%rowtype;
  v_worker_user_id uuid;
begin
  select * into v_conversation
  from public.conversations where id = new.conversation_id;
  select user_id into v_worker_user_id
  from public.worker_profiles where id = v_conversation.worker_id;
  if new.sender_id <> auth.uid()
     or auth.uid() not in (v_conversation.customer_id, v_worker_user_id) then
    raise exception 'Sender is not a conversation participant';
  end if;
  return new;
end;
$$;

drop trigger if exists validate_message_participant on public.messages;
create trigger validate_message_participant
before insert or update on public.messages
for each row execute function public.validate_message_participant();

create or replace function public.protect_sensitive_worker_columns()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if public.is_admin() then
    return new;
  end if;
  if new.verification_status is distinct from old.verification_status then
    raise exception 'Workers cannot change verification status';
  end if;
  return new;
end;
$$;

drop trigger if exists protect_sensitive_worker_columns on public.worker_profiles;
create trigger protect_sensitive_worker_columns
before update on public.worker_profiles
for each row execute function public.protect_sensitive_worker_columns();

create or replace function public.ensure_one_default_address()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'UPDATE' and new.is_default = true and new.is_default is distinct from old.is_default then
    update public.addresses
    set is_default = false
    where user_id = new.user_id
      and id is distinct from new.id
      and is_default = true;
  elsif tg_op = 'INSERT' and new.is_default = true then
    update public.addresses
    set is_default = false
    where user_id = new.user_id
      and id is distinct from new.id
      and is_default = true;
  end if;
  return new;
end;
$$;

drop trigger if exists ensure_one_default_address on public.addresses;
create trigger ensure_one_default_address
after insert or update of is_default on public.addresses
for each row execute function public.ensure_one_default_address();


-- Migration: 20261226000600_rls_policies.sql
alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.worker_profiles enable row level security;
alter table public.service_categories enable row level security;
alter table public.worker_services enable row level security;
alter table public.addresses enable row level security;
alter table public.worker_service_areas enable row level security;
alter table public.worker_availability enable row level security;
alter table public.worker_holidays enable row level security;
alter table public.bookings enable row level security;
alter table public.booking_status_history enable row level security;
alter table public.reviews enable row level security;
alter table public.favourites enable row level security;
alter table public.payments enable row level security;
alter table public.worker_earnings enable row level security;
alter table public.notifications enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.complaints enable row level security;
alter table public.worker_verifications enable row level security;
alter table public.admin_audit_logs enable row level security;

-- Profiles
drop policy if exists profiles_select_own on public.profiles;
create policy profiles_select_own on public.profiles for select
to authenticated using (id = auth.uid());
drop policy if exists profiles_insert_own on public.profiles;
create policy profiles_insert_own on public.profiles for insert
to authenticated with check (id = auth.uid());
drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles for update
to authenticated using (id = auth.uid()) with check (id = auth.uid());
drop policy if exists profiles_admin_all on public.profiles;
create policy profiles_admin_all on public.profiles for all
to authenticated using (public.is_admin()) with check (public.is_admin());

-- Roles are visible only to the holder or an admin; public signup cannot change them.
drop policy if exists user_roles_select_own on public.user_roles;
create policy user_roles_select_own on public.user_roles for select
to authenticated using (user_id = auth.uid() or public.is_admin());

-- Public worker discovery
drop policy if exists service_categories_public_read on public.service_categories;
create policy service_categories_public_read on public.service_categories for select
to anon, authenticated using (is_active);
drop policy if exists service_categories_admin_all on public.service_categories;
create policy service_categories_admin_all on public.service_categories for all
to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists worker_profiles_public_read on public.worker_profiles;
create policy worker_profiles_public_read on public.worker_profiles for select
to anon, authenticated using (verification_status = 'approved');
drop policy if exists worker_services_public_read on public.worker_services;
create policy worker_services_public_read on public.worker_services for select
to anon, authenticated using (
  exists (select 1 from public.worker_profiles wp
          where wp.id = worker_services.worker_id
            and wp.verification_status = 'approved')
);
drop policy if exists worker_areas_public_read on public.worker_service_areas;
create policy worker_areas_public_read on public.worker_service_areas for select
to anon, authenticated using (
  exists (select 1 from public.worker_profiles wp
          where wp.id = worker_service_areas.worker_id
            and wp.verification_status = 'approved')
);
drop policy if exists worker_availability_public_read on public.worker_availability;
create policy worker_availability_public_read on public.worker_availability for select
to anon, authenticated using (
  exists (select 1 from public.worker_profiles wp
          where wp.id = worker_availability.worker_id
            and wp.verification_status = 'approved')
);

-- Worker-owned discovery records
drop policy if exists worker_profiles_owner_select on public.worker_profiles;
create policy worker_profiles_owner_select on public.worker_profiles for select
to authenticated using (user_id = auth.uid() or public.is_admin());
drop policy if exists worker_profiles_owner_insert on public.worker_profiles;
create policy worker_profiles_owner_insert on public.worker_profiles for insert
to authenticated with check (user_id = auth.uid() and verification_status = 'pending');
drop policy if exists worker_profiles_owner_update on public.worker_profiles;
create policy worker_profiles_owner_update on public.worker_profiles for update
to authenticated using (user_id = auth.uid()) with check (
  user_id = auth.uid()
);
drop policy if exists worker_services_owner_all on public.worker_services;
create policy worker_services_owner_all on public.worker_services for all
to authenticated using (public.is_worker_owner(worker_id))
with check (public.is_worker_owner(worker_id));
drop policy if exists worker_areas_owner_all on public.worker_service_areas;
create policy worker_areas_owner_all on public.worker_service_areas for all
to authenticated using (public.is_worker_owner(worker_id))
with check (public.is_worker_owner(worker_id));
drop policy if exists worker_availability_owner_all on public.worker_availability;
create policy worker_availability_owner_all on public.worker_availability for all
to authenticated using (public.is_worker_owner(worker_id))
with check (public.is_worker_owner(worker_id));
drop policy if exists worker_holidays_owner_all on public.worker_holidays;
create policy worker_holidays_owner_all on public.worker_holidays for all
to authenticated using (public.is_worker_owner(worker_id))
with check (public.is_worker_owner(worker_id));

-- Customer addresses
drop policy if exists addresses_own_all on public.addresses;
create policy addresses_own_all on public.addresses for all
to authenticated using (user_id = auth.uid())
with check (user_id = auth.uid());
drop policy if exists addresses_assigned_worker_select on public.addresses;
create policy addresses_assigned_worker_select on public.addresses for select
to authenticated using (
  exists (
    select 1 from public.bookings b
    join public.worker_profiles wp on wp.id = b.worker_id
    where b.address_id = addresses.id
      and wp.user_id = auth.uid()
  )
);

-- Bookings
drop policy if exists bookings_customer_all on public.bookings;
create policy bookings_customer_all on public.bookings for all
to authenticated using (customer_id = auth.uid())
with check (customer_id = auth.uid());
drop policy if exists bookings_worker_select on public.bookings;
create policy bookings_worker_select on public.bookings for select
to authenticated using (
  exists (select 1 from public.worker_profiles wp
          where wp.id = bookings.worker_id and wp.user_id = auth.uid())
);
drop policy if exists bookings_worker_update on public.bookings;
create policy bookings_worker_update on public.bookings for update
to authenticated using (
  exists (select 1 from public.worker_profiles wp
          where wp.id = bookings.worker_id and wp.user_id = auth.uid())
)
with check (
  exists (select 1 from public.worker_profiles wp
          where wp.id = bookings.worker_id and wp.user_id = auth.uid())
);
drop policy if exists bookings_admin_all on public.bookings;
create policy bookings_admin_all on public.bookings for all
to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists booking_history_customer_worker_select on public.booking_status_history;
create policy booking_history_customer_worker_select on public.booking_status_history for select
to authenticated using (
  exists (
    select 1 from public.bookings b
    left join public.worker_profiles wp on wp.id = b.worker_id
    where b.id = booking_status_history.booking_id
      and (b.customer_id = auth.uid() or wp.user_id = auth.uid())
  ) or public.is_admin()
);

-- Reviews and favourites
drop policy if exists reviews_public_read on public.reviews;
create policy reviews_public_read on public.reviews for select
to anon, authenticated using (true);
drop policy if exists reviews_customer_insert on public.reviews;
create policy reviews_customer_insert on public.reviews for insert
to authenticated with check (customer_id = auth.uid());
drop policy if exists reviews_customer_update on public.reviews;
create policy reviews_customer_update on public.reviews for update
to authenticated using (customer_id = auth.uid())
with check (customer_id = auth.uid());
drop policy if exists reviews_customer_delete on public.reviews;
create policy reviews_customer_delete on public.reviews for delete
to authenticated using (customer_id = auth.uid());

drop policy if exists favourites_customer_all on public.favourites;
create policy favourites_customer_all on public.favourites for all
to authenticated using (customer_id = auth.uid())
with check (customer_id = auth.uid());

-- Payments and earnings
drop policy if exists payments_participant_select on public.payments;
create policy payments_participant_select on public.payments for select
to authenticated using (
  exists (
    select 1 from public.bookings b
    left join public.worker_profiles wp on wp.id = b.worker_id
    where b.id = payments.booking_id
      and (b.customer_id = auth.uid() or wp.user_id = auth.uid() or public.is_admin())
  )
);
drop policy if exists payments_admin_all on public.payments;
create policy payments_admin_all on public.payments for all
to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists earnings_worker_select on public.worker_earnings;
create policy earnings_worker_select on public.worker_earnings for select
to authenticated using (
  public.is_worker_owner(worker_id) or public.is_admin()
);
drop policy if exists earnings_admin_all on public.worker_earnings;
create policy earnings_admin_all on public.worker_earnings for all
to authenticated using (public.is_admin()) with check (public.is_admin());

-- Notifications
drop policy if exists notifications_owner_all on public.notifications;
create policy notifications_owner_all on public.notifications for all
to authenticated using (user_id = auth.uid())
with check (user_id = auth.uid());

-- Conversations and messages
drop policy if exists conversations_participant_select on public.conversations;
create policy conversations_participant_select on public.conversations for select
to authenticated using (
  customer_id = auth.uid()
  or public.is_worker_owner(worker_id)
  or public.is_admin()
);
drop policy if exists messages_participant_select on public.messages;
create policy messages_participant_select on public.messages for select
to authenticated using (
  exists (
    select 1 from public.conversations c
    where c.id = messages.conversation_id
      and (c.customer_id = auth.uid() or public.is_worker_owner(c.worker_id))
  ) or public.is_admin()
);
drop policy if exists messages_participant_insert on public.messages;
create policy messages_participant_insert on public.messages for insert
to authenticated with check (
  sender_id = auth.uid()
  and exists (
    select 1 from public.conversations c
    left join public.worker_profiles wp on wp.id = c.worker_id
    where c.id = messages.conversation_id
      and (c.customer_id = auth.uid() or wp.user_id = auth.uid())
  )
);
drop policy if exists messages_participant_update on public.messages;
create policy messages_participant_update on public.messages for update
to authenticated using (
  exists (
    select 1 from public.conversations c
    left join public.worker_profiles wp on wp.id = c.worker_id
    where c.id = messages.conversation_id
      and (c.customer_id = auth.uid() or wp.user_id = auth.uid())
  )
)
with check (
  exists (
    select 1 from public.conversations c
    left join public.worker_profiles wp on wp.id = c.worker_id
    where c.id = messages.conversation_id
      and (c.customer_id = auth.uid() or wp.user_id = auth.uid())
  )
);

-- Complaints and worker verification
drop policy if exists complaints_raiser_select on public.complaints;
create policy complaints_raiser_select on public.complaints for select
to authenticated using (raised_by = auth.uid() or public.is_admin());
drop policy if exists complaints_raiser_insert on public.complaints;
create policy complaints_raiser_insert on public.complaints for insert
to authenticated with check (raised_by = auth.uid());
drop policy if exists complaints_admin_update on public.complaints;
create policy complaints_admin_update on public.complaints for update
to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists worker_verifications_owner_all on public.worker_verifications;
create policy worker_verifications_owner_all on public.worker_verifications for all
to authenticated using (public.is_worker_owner(worker_id))
with check (public.is_worker_owner(worker_id) and verification_status in ('pending','submitted'));
drop policy if exists worker_verifications_admin_all on public.worker_verifications;
create policy worker_verifications_admin_all on public.worker_verifications for all
to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists admin_audit_logs_admin_all on public.admin_audit_logs;
create policy admin_audit_logs_admin_all on public.admin_audit_logs for all
to authenticated using (public.is_admin()) with check (public.is_admin());

-- Explicit privileges: client operations are granted by table/policy, not by broad table ownership.
grant usage on schema public to anon, authenticated;
grant select on public.service_categories, public.worker_profiles,
  public.worker_services, public.worker_service_areas,
  public.worker_availability, public.reviews to anon, authenticated;

grant select, insert, update on public.profiles to authenticated;
grant select on public.user_roles to authenticated;
grant select, insert, update on public.worker_profiles,
  public.worker_services, public.worker_service_areas,
  public.worker_availability, public.addresses,
  public.bookings, public.booking_status_history,
  public.favourites, public.reviews, public.notifications,
  public.conversations, public.messages, public.complaints,
  public.worker_verifications to authenticated;
grant delete on public.worker_availability to authenticated;
grant select, insert, delete on public.worker_holidays to authenticated;

-- Payments, earnings, and audit records are backend/admin controlled.
grant select on public.payments, public.worker_earnings to authenticated;
grant select on public.admin_audit_logs to authenticated;
grant insert, update, delete on public.payments,
  public.worker_earnings, public.admin_audit_logs to authenticated;
revoke insert, update, delete on public.user_roles from authenticated;


-- Migration: 20261226000700_storage.sql
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('avatars','avatars',true,2097152,array['image/jpeg','image/png','image/webp']),
  ('worker-portfolio','worker-portfolio',true,5242880,array['image/jpeg','image/png','image/webp']),
  ('verification-documents','verification-documents',false,10485760,
   array['application/pdf','image/jpeg','image/png','image/webp']),
  ('booking-images','booking-images',false,5242880,array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Public avatar reads
drop policy if exists storage_avatars_public_read on storage.objects;
create policy storage_avatars_public_read on storage.objects for select
to anon, authenticated
using (bucket_id = 'avatars');

-- Avatar owner writes: objects must be under <auth.uid()>/...
drop policy if exists storage_avatars_owner_insert on storage.objects;
create policy storage_avatars_owner_insert on storage.objects for insert
to authenticated
with check (
  bucket_id = 'avatars'
  and (storage.foldername(name))[1] = auth.uid()::text
);
drop policy if exists storage_avatars_owner_update on storage.objects;
create policy storage_avatars_owner_update on storage.objects for update
to authenticated
using (
  bucket_id = 'avatars'
  and (storage.foldername(name))[1] = auth.uid()::text
)
with check (
  bucket_id = 'avatars'
  and (storage.foldername(name))[1] = auth.uid()::text
);
drop policy if exists storage_avatars_owner_delete on storage.objects;
create policy storage_avatars_owner_delete on storage.objects for delete
to authenticated
using (
  bucket_id = 'avatars'
  and (storage.foldername(name))[1] = auth.uid()::text
);

-- Public worker portfolio reads
drop policy if exists storage_portfolio_public_read on storage.objects;
create policy storage_portfolio_public_read on storage.objects for select
to anon, authenticated
using (bucket_id = 'worker-portfolio');
drop policy if exists storage_portfolio_worker_insert on storage.objects;
create policy storage_portfolio_worker_insert on storage.objects for insert
to authenticated
with check (
  bucket_id = 'worker-portfolio'
  and (storage.foldername(name))[1] = auth.uid()::text
  and exists (
    select 1 from public.worker_profiles wp
    where wp.user_id = auth.uid()
  )
);
drop policy if exists storage_portfolio_worker_update on storage.objects;
create policy storage_portfolio_worker_update on storage.objects for update
to authenticated
using (
  bucket_id = 'worker-portfolio'
  and (storage.foldername(name))[1] = auth.uid()::text
)
with check (
  bucket_id = 'worker-portfolio'
  and (storage.foldername(name))[1] = auth.uid()::text
);
drop policy if exists storage_portfolio_worker_delete on storage.objects;
create policy storage_portfolio_worker_delete on storage.objects for delete
to authenticated
using (
  bucket_id = 'worker-portfolio'
  and (storage.foldername(name))[1] = auth.uid()::text
);

-- Verification documents: owner upload/read, admin read
drop policy if exists storage_verification_owner_insert on storage.objects;
create policy storage_verification_owner_insert on storage.objects for insert
to authenticated
with check (
  bucket_id = 'verification-documents'
  and (storage.foldername(name))[1] = auth.uid()::text
);
drop policy if exists storage_verification_owner_select on storage.objects;
create policy storage_verification_owner_select on storage.objects for select
to authenticated
using (
  bucket_id = 'verification-documents'
  and (
    (storage.foldername(name))[1] = auth.uid()::text
    or public.is_admin()
  )
);
drop policy if exists storage_verification_owner_update on storage.objects;
create policy storage_verification_owner_update on storage.objects for update
to authenticated
using (
  bucket_id = 'verification-documents'
  and (
    (storage.foldername(name))[1] = auth.uid()::text
    or public.is_admin()
  )
)
with check (
  bucket_id = 'verification-documents'
  and (
    (storage.foldername(name))[1] = auth.uid()::text
    or public.is_admin()
  )
);
drop policy if exists storage_verification_owner_delete on storage.objects;
create policy storage_verification_owner_delete on storage.objects for delete
to authenticated
using (
  bucket_id = 'verification-documents'
  and (storage.foldername(name))[1] = auth.uid()::text
);

-- Booking images: customer/assigned worker/admin reads
drop policy if exists storage_booking_images_participant_select on storage.objects;
create policy storage_booking_images_participant_select on storage.objects for select
to authenticated
using (
  bucket_id = 'booking-images'
  and exists (
    select 1
    from public.bookings b
    join public.worker_profiles wp on wp.id = b.worker_id
    where b.id::text = (storage.foldername(name))[1]
      and (b.customer_id = auth.uid() or wp.user_id = auth.uid() or public.is_admin())
  )
);
drop policy if exists storage_booking_images_customer_insert on storage.objects;
create policy storage_booking_images_customer_insert on storage.objects for insert
to authenticated
with check (
  bucket_id = 'booking-images'
  and exists (
    select 1 from public.bookings b
    where b.id::text = (storage.foldername(name))[1]
      and b.customer_id = auth.uid()
  )
);
drop policy if exists storage_booking_images_worker_insert on storage.objects;
create policy storage_booking_images_worker_insert on storage.objects for insert
to authenticated
with check (
  bucket_id = 'booking-images'
  and exists (
    select 1
    from public.bookings b
    join public.worker_profiles wp on wp.id = b.worker_id
    where b.id::text = (storage.foldername(name))[1]
      and wp.user_id = auth.uid()
  )
);
drop policy if exists storage_booking_images_delete on storage.objects;
create policy storage_booking_images_delete on storage.objects for delete
to authenticated
using (
  bucket_id = 'booking-images'
  and exists (
    select 1
    from public.bookings b
    join public.worker_profiles wp on wp.id = b.worker_id
    where b.id::text = (storage.foldername(name))[1]
      and (b.customer_id = auth.uid() or wp.user_id = auth.uid() or public.is_admin())
  )
);


-- Migration: 20261226000800_views.sql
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
commit;

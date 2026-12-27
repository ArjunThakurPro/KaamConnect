create table if not exists public.worker_holidays (
  id uuid primary key default gen_random_uuid(),
  worker_id uuid not null references public.worker_profiles(id) on delete cascade,
  holiday_date date not null,
  created_at timestamptz not null default now(),
  unique (worker_id, holiday_date)
);

alter table public.worker_holidays enable row level security;

drop policy if exists worker_holidays_owner_all on public.worker_holidays;
create policy worker_holidays_owner_all on public.worker_holidays for all
to authenticated using (public.is_worker_owner(worker_id))
with check (public.is_worker_owner(worker_id));

grant select, insert, delete on public.worker_holidays to authenticated;

drop function if exists public.get_available_slots(uuid, date, integer);

create function public.get_available_slots(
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
  if not exists (
    select 1
    from public.worker_availability a
    where a.worker_id = p_worker_id
      and a.day_of_week = v_day
      and a.is_available = true
  ) then
    slot_start := null;
    slot_end := null;
    is_available := false;
    availability_status := 'no_working_hours';
    return next;
    return;
  end if;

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
      extract(second from v_availability.start_time)::double precision,
      'Asia/Kolkata'
    );
    v_slot_end := make_timestamptz(
      extract(year from p_date)::integer,
      extract(month from p_date)::integer,
      extract(day from p_date)::integer,
      extract(hour from v_availability.end_time)::integer,
      extract(minute from v_availability.end_time)::integer,
      extract(second from v_availability.end_time)::double precision,
      'Asia/Kolkata'
    );

    while v_slot_start + make_interval(mins => p_duration_minutes) <= v_slot_end
    loop
      slot_start := v_slot_start;
      slot_end := v_slot_start + make_interval(mins => p_duration_minutes);
      is_available :=
        slot_start > now()
        and not exists (
          select 1
          from public.bookings b
          where b.worker_id = p_worker_id
            and b.booking_status in ('pending','accepted','in_progress')
            and tstzrange(b.scheduled_start, b.scheduled_end, '[)') &&
                tstzrange(slot_start, slot_end, '[)')
        );
      availability_status := 'working_hours';
      v_candidate_count := v_candidate_count + 1;
      return next;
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

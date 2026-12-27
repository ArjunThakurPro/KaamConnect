alter table public.worker_availability
  drop constraint if exists worker_availability_time_check;

alter table public.worker_availability
  add constraint worker_availability_time_check check (start_time <> end_time);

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

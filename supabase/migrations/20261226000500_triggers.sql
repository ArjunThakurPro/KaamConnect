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
  end;
  select user_id into v_worker_user_id
  from public.worker_profiles where id = new.worker_id;
  if v_worker_user_id = new.customer_id then
    raise exception 'Customers cannot book themselves';
  end;
  select worker_id into v_service_worker_id
  from public.worker_services where id = new.service_id;
  if v_service_worker_id is distinct from new.worker_id then
    raise exception 'Selected service does not belong to the worker';
  end;
  select user_id into v_address_user_id
  from public.addresses where id = new.address_id;
  if v_address_user_id is distinct from new.customer_id then
    raise exception 'Address does not belong to the customer';
  end;
  if exists (
    select 1 from public.bookings b
    where b.id is distinct from new.id
      and b.worker_id = new.worker_id
      and b.booking_status in ('pending','accepted','in_progress')
      and tstzrange(b.scheduled_start,b.scheduled_end,'[)') &&
          tstzrange(new.scheduled_start,new.scheduled_end,'[)')
  ) then raise exception 'Worker already has an overlapping booking'; end;

  if tg_op = 'UPDATE' and new.booking_status is distinct from old.booking_status then
    if public.is_admin() then
      null;
    elsif old.customer_id = auth.uid() then
      if new.booking_status <> 'cancelled'
         or old.booking_status not in ('pending','accepted') then
        raise exception 'Customer cannot make this status change';
      end;
    elsif v_worker_user_id = auth.uid() then
      if not (
        (old.booking_status='pending' and new.booking_status in ('accepted','rejected'))
        or (old.booking_status='accepted' and new.booking_status='in_progress')
        or (old.booking_status='in_progress' and new.booking_status='completed')
      ) then raise exception 'Worker cannot make this status change'; end;
    else
      raise exception 'Not authorized to change booking status';
    end;
  end;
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
  end;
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
  if v_booking.booking_status <> 'completed' then
    raise exception 'Review requires a completed booking';
  end;
  if v_booking.customer_id <> new.customer_id
     or v_booking.worker_id <> new.worker_id then
    raise exception 'Review identities must match the booking';
  end;
  if new.rating not between 1 and 5 then
    raise exception 'Rating must be between 1 and 5';
  end;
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
  end;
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
  end;
  if new.verification_status is distinct from old.verification_status then
    raise exception 'Workers cannot change verification status';
  end;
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
  end;
  return new;
end;
$$;

drop trigger if exists ensure_one_default_address on public.addresses;
create trigger ensure_one_default_address
after insert or update of is_default on public.addresses
for each row execute function public.ensure_one_default_address();

-- Apply after the existing Kaam Connect migrations in the Supabase SQL Editor.
-- Account status is managed by this RPC; no account or auth user is deleted.

alter table public.profiles
  add column if not exists account_status text not null default 'active';

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.profiles'::regclass
      and conname = 'profiles_account_status_check'
  ) then
    alter table public.profiles
      add constraint profiles_account_status_check
      check (account_status in ('active','suspended'));
  end if;
end;
$$;

create or replace function public.kc_is_account_active(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select p_user_id is not null and exists (
    select 1
    from public.profiles p
    where p.id = p_user_id and p.account_status = 'active'
  );
$$;

revoke all on function public.kc_is_account_active(uuid) from public, anon, authenticated;

create or replace function public.kc_is_active_worker(p_worker_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.worker_profiles wp
    join public.profiles p on p.id = wp.user_id
    where wp.id = p_worker_id
      and wp.verification_status = 'approved'
      and p.account_status = 'active'
  );
$$;

revoke all on function public.kc_is_active_worker(uuid) from public, anon, authenticated;
grant execute on function public.kc_is_active_worker(uuid) to anon, authenticated;

create or replace function public.is_account_active()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select auth.uid() is not null
    and (
      public.is_admin()
      or public.kc_is_account_active(auth.uid())
    );
$$;

revoke all on function public.is_account_active() from public, anon, authenticated;
grant execute on function public.is_account_active() to authenticated;

create or replace function public.kc_guard_account_status_change()
returns trigger
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_rpc_authorized boolean :=
    current_setting('kc.account_status_rpc', true) = 'on'
    and auth.uid() is not null
    and public.is_admin();
begin
  if tg_op = 'INSERT' then
    if new.account_status is distinct from 'active'
       and not coalesce(v_rpc_authorized, false) then
      raise exception 'Only the account-status RPC may change account status';
    end if;
  elsif new.account_status is distinct from old.account_status
        and not coalesce(v_rpc_authorized, false) then
    raise exception 'Only the account-status RPC may change account status';
  end if;
  return new;
end;
$$;

revoke all on function public.kc_guard_account_status_change() from public, anon, authenticated;

drop trigger if exists kc_guard_account_status on public.profiles;
create trigger kc_guard_account_status
before insert or update of account_status on public.profiles
for each row execute function public.kc_guard_account_status_change();

create or replace function public.kc_admin_set_account_status(
  p_target_user_id uuid,
  p_account_status text
)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_admin_id uuid := auth.uid();
  v_current_status text;
begin
  if v_admin_id is null or not public.is_admin() then
    raise exception 'Only authenticated administrators may change account status'
      using errcode = '42501';
  end if;
  if p_target_user_id is null then
    raise exception 'Account not found' using errcode = 'P0002';
  end if;
  if p_account_status is null or p_account_status not in ('active','suspended') then
    raise exception 'Account status must be active or suspended'
      using errcode = '22023';
  end if;
  if p_target_user_id = v_admin_id then
    raise exception 'Administrators cannot change their own account status'
      using errcode = '42501';
  end if;

  select p.account_status
  into v_current_status
  from public.profiles p
  where p.id = p_target_user_id
  for update;
  if not found then
    raise exception 'Account not found' using errcode = 'P0002';
  end if;
  if exists (
    select 1
    from public.user_roles ur
    where ur.user_id = p_target_user_id and ur.role = 'admin'
  ) then
    raise exception 'Administrator accounts are protected'
      using errcode = '42501';
  end if;

  if v_current_status is distinct from p_account_status then
    perform set_config('kc.account_status_rpc', 'on', true);
    update public.profiles
    set account_status = p_account_status,
        updated_at = now()
    where id = p_target_user_id;
    perform set_config('kc.account_status_rpc', 'off', true);

    insert into public.admin_audit_logs(admin_id, action, target_type, target_id)
    values (
      v_admin_id,
      case when p_account_status = 'suspended'
        then 'account_suspended'
        else 'account_reactivated'
      end,
      'account',
      p_target_user_id
    );
  end if;

  return p_account_status;
end;
$$;

revoke all on function public.kc_admin_set_account_status(uuid, text) from public, anon, authenticated;
grant execute on function public.kc_admin_set_account_status(uuid, text) to authenticated;

-- Suspended workers must not be visible through any public discovery relation.
drop policy if exists worker_profiles_public_read on public.worker_profiles;
create policy worker_profiles_public_read on public.worker_profiles for select
to anon, authenticated using (
  verification_status = 'approved'
  and public.kc_is_active_worker(id)
);

drop policy if exists worker_services_public_read on public.worker_services;
create policy worker_services_public_read on public.worker_services for select
to anon, authenticated using (
  public.kc_is_active_worker(worker_services.worker_id)
);

drop policy if exists worker_areas_public_read on public.worker_service_areas;
create policy worker_areas_public_read on public.worker_service_areas for select
to anon, authenticated using (
  public.kc_is_active_worker(worker_service_areas.worker_id)
);

drop policy if exists worker_availability_public_read on public.worker_availability;
create policy worker_availability_public_read on public.worker_availability for select
to anon, authenticated using (
  public.kc_is_active_worker(worker_availability.worker_id)
);

-- Restrictive policies and write triggers also stop requests made by sessions
-- that were already issued before an account was suspended.
do $$
declare
  v_table text;
  v_tables text[] := array[
    'profiles','worker_profiles','worker_services','addresses',
    'worker_service_areas','worker_availability','worker_holidays',
    'bookings','booking_status_history','reviews','favourites',
    'notifications','conversations','messages','complaints',
    'worker_verifications','payments','worker_earnings',
    'booking_bills','payment_disputes'
  ];
begin
  foreach v_table in array v_tables loop
    if to_regclass('public.' || quote_ident(v_table)) is null then
      continue;
    end if;
    execute format('alter table public.%I enable row level security', v_table);
    execute format('drop policy if exists suspended_accounts_block on public.%I', v_table);
    execute format(
      'create policy suspended_accounts_block on public.%I as restrictive for all to authenticated using (public.is_account_active() or public.is_admin()) with check (public.is_account_active() or public.is_admin())',
      v_table
    );
    execute format('drop trigger if exists suspended_account_write_guard on public.%I', v_table);
    execute format(
      'create trigger suspended_account_write_guard before insert or update or delete on public.%I for each row execute function public.block_suspended_account_write()',
      v_table
    );
  end loop;
end;
$$;

create or replace function public.kc_guard_booking_participants()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_worker_user_id uuid;
begin
  if auth.uid() is null or public.is_admin() then
    return new;
  end if;

  if tg_op = 'INSERT' or (
    new.booking_status = 'accepted'
    and old.booking_status is distinct from 'accepted'
  ) then
    select wp.user_id
    into v_worker_user_id
    from public.worker_profiles wp
    where wp.id = new.worker_id;

    if not public.kc_is_account_active(new.customer_id)
       or not public.kc_is_account_active(v_worker_user_id) then
      raise exception 'The customer or worker account is suspended'
        using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;

revoke all on function public.kc_guard_booking_participants() from public, anon, authenticated;

drop trigger if exists kc_guard_booking_participants on public.bookings;
create trigger kc_guard_booking_participants
before insert or update of booking_status on public.bookings
for each row execute function public.kc_guard_booking_participants();

do $$
begin
  if to_regclass('storage.objects') is not null then
    execute 'drop policy if exists storage_suspended_account_block on storage.objects';
    execute 'create policy storage_suspended_account_block on storage.objects as restrictive for all to authenticated using (public.is_account_active() or public.is_admin()) with check (public.is_account_active() or public.is_admin())';
  end if;
end;
$$;

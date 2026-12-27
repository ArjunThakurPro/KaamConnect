-- Admin account/review RPCs and settings schema compatibility.
-- Apply manually in Supabase SQL Editor; this migration is not run by the app.

alter table public.profiles
  add column if not exists account_status text not null default 'active';

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.profiles'::regclass
      and conname = 'profiles_account_status_check'
  ) then
    alter table public.profiles
      add constraint profiles_account_status_check
      check (account_status in ('active','suspended'));
  end if;
end;
$$;

alter table public.reviews
  add column if not exists moderation_status text not null default 'visible',
  add column if not exists moderation_reason text,
  add column if not exists moderated_at timestamptz,
  add column if not exists moderated_by uuid references auth.users(id) on delete set null;

alter table public.admin_audit_logs
  add column if not exists reason text;

create table if not exists public.platform_settings (
  id smallint primary key default 1 check (id = 1),
  platform_name text not null default 'Kaam Connect',
  support_email text,
  support_phone text,
  service_cities jsonb not null default '[]'::jsonb,
  default_search_radius_km integer not null default 50 check (default_search_radius_km > 0),
  booking_duration_minutes integer not null default 60 check (booking_duration_minutes > 0),
  cancellation_settings jsonb not null default '{}'::jsonb,
  worker_registration_enabled boolean not null default true,
  language_preferences jsonb not null default '["en","hi"]'::jsonb,
  maintenance_mode boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);

alter table public.platform_settings
  add column if not exists platform_name text not null default 'Kaam Connect',
  add column if not exists support_email text,
  add column if not exists support_phone text,
  add column if not exists service_cities jsonb not null default '[]'::jsonb,
  add column if not exists default_search_radius_km integer not null default 50,
  add column if not exists booking_duration_minutes integer not null default 60,
  add column if not exists cancellation_settings jsonb not null default '{}'::jsonb,
  add column if not exists worker_registration_enabled boolean not null default true,
  add column if not exists language_preferences jsonb not null default '["en","hi"]'::jsonb,
  add column if not exists maintenance_mode boolean not null default false,
  add column if not exists updated_at timestamptz not null default now(),
  add column if not exists updated_by uuid references auth.users(id) on delete set null;

insert into public.platform_settings (id) values (1)
on conflict (id) do nothing;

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
      or exists (
        select 1 from public.profiles
        where id = auth.uid() and account_status = 'active'
      )
    );
$$;

revoke execute on function public.is_account_active() from public, anon;
grant execute on function public.is_account_active() to authenticated;

create or replace function public.block_suspended_account_write()
returns trigger
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null
     or auth.role() = 'service_role'
     or public.is_admin()
     or public.is_account_active() then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;
  raise exception 'Suspended accounts cannot modify platform data';
end;
$$;

do $$
declare
  v_table text;
  v_tables text[] := array[
    'profiles','user_roles','worker_profiles','worker_services','addresses',
    'worker_service_areas','worker_availability','bookings','reviews',
    'favourites','notifications','conversations','messages','complaints',
    'worker_verifications'
  ];
begin
  foreach v_table in array v_tables loop
    if not exists (
      select 1 from pg_policies
      where schemaname = 'public'
        and tablename = v_table
        and policyname = 'suspended_accounts_block'
    ) then
      execute format(
        'create policy suspended_accounts_block on public.%I as restrictive for all to authenticated using (public.is_account_active() or public.is_admin()) with check (public.is_account_active() or public.is_admin())',
        v_table
      );
    end if;
    execute format('drop trigger if exists suspended_account_write_guard on public.%I', v_table);
    execute format(
      'create trigger suspended_account_write_guard before insert or update or delete on public.%I for each row execute function public.block_suspended_account_write()',
      v_table
    );
  end loop;
end;
$$;

do $$
begin
  if to_regclass('storage.objects') is not null and not exists (
    select 1 from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname = 'storage_suspended_account_block'
  ) then
    create policy storage_suspended_account_block on storage.objects
      as restrictive for all to authenticated
      using (public.is_account_active() or public.is_admin())
      with check (public.is_account_active() or public.is_admin());
  end if;
end;
$$;

create or replace function public.kc_admin_accounts(
  p_role text,
  p_search text default '',
  p_limit integer default 25,
  p_offset integer default 0
)
returns table (
  user_id uuid,
  worker_id uuid,
  display_name text,
  masked_email text,
  city text,
  roles text[],
  account_status text,
  verification_status text,
  registered_at timestamptz,
  total_count bigint
)
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Only authenticated administrators may list accounts';
  end if;
  if p_role is null or p_role not in ('customer','worker') then
    raise exception 'Role must be customer or worker';
  end if;
  if p_limit is null or p_limit < 1 or p_limit > 100 or p_offset is null or p_offset < 0 then
    raise exception 'Invalid pagination parameters';
  end if;

  return query
  with account_rows as (
    select
      u.id as user_id,
      wp.id as worker_id,
      case when p_role = 'worker'
        then coalesce(nullif(wp.display_name,''),nullif(p.full_name,''),'Unnamed account')
        else coalesce(nullif(p.full_name,''),nullif(wp.display_name,''),'Unnamed account')
      end as display_name,
      case when u.email is null then null
        else left(split_part(u.email,'@',1),1) || '***@' || split_part(u.email,'@',2)
      end as masked_email,
      case when p_role = 'worker' then coalesce(
          nullif(p.city,''),
          (select nullif(area.city,'')
           from public.worker_service_areas area
           where area.worker_id = wp.id
           order by area.city
           limit 1)
        )
        else nullif(p.city,'')
      end as city,
      (select array_agg(distinct ur.role order by ur.role)
       from public.user_roles ur where ur.user_id = u.id) as roles,
      coalesce(p.account_status,'active') as account_status,
      wp.verification_status,
      coalesce(p.created_at,u.created_at) as registered_at
    from public.user_roles account_role
    join auth.users u on u.id = account_role.user_id
    left join public.profiles p on p.id = u.id
    left join public.worker_profiles wp on wp.user_id = u.id
    where account_role.role = p_role
      and (
        coalesce(p_search,'') = ''
        or coalesce(wp.display_name,p.full_name,'') ilike '%' || p_search || '%'
        or coalesce(p.city,'') ilike '%' || p_search || '%'
        or coalesce(u.email,'') ilike '%' || p_search || '%'
        or exists (
          select 1 from public.worker_service_areas area
          where area.worker_id = wp.id and area.city ilike '%' || p_search || '%'
        )
      )
  )
  select
    a.user_id,a.worker_id,a.display_name,a.masked_email,a.city,a.roles,
    a.account_status,a.verification_status,a.registered_at,
    count(*) over ()::bigint
  from account_rows a
  order by a.registered_at desc nulls last, a.user_id
  limit p_limit offset p_offset;
end;
$$;

create or replace function public.kc_admin_account_booking_counts(p_user_ids uuid[])
returns table (user_id uuid, booking_count bigint)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Only authenticated administrators may read account booking counts';
  end if;
  if coalesce(cardinality(p_user_ids),0) > 100 then
    raise exception 'At most 100 account IDs may be queried at once';
  end if;

  return query
  select requested.user_id, count(distinct b.id)::bigint
  from unnest(coalesce(p_user_ids,'{}'::uuid[])) as requested(user_id)
  left join public.worker_profiles wp on wp.user_id = requested.user_id
  left join public.bookings b
    on b.customer_id = requested.user_id or b.worker_id = wp.id
  group by requested.user_id;
end;
$$;

create or replace function public.kc_admin_reviews(
  p_rating smallint default null,
  p_limit integer default 25,
  p_offset integer default 0
)
returns table (
  review_id uuid,
  customer_name text,
  worker_name text,
  booking_number text,
  rating smallint,
  review_text text,
  submitted_at timestamptz,
  moderation_status text,
  total_count bigint
)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Only authenticated administrators may list reviews';
  end if;
  if p_rating is not null and p_rating not between 1 and 5 then
    raise exception 'Rating must be between 1 and 5';
  end if;
  if p_limit is null or p_limit < 1 or p_limit > 100 or p_offset is null or p_offset < 0 then
    raise exception 'Invalid pagination parameters';
  end if;

  return query
  select
    r.id,
    coalesce(nullif(customer.full_name,''),'Unknown customer'),
    coalesce(nullif(wp.display_name,''),nullif(worker.full_name,''),'Unknown worker'),
    b.booking_number,
    r.rating,
    r.review_text,
    r.created_at,
    coalesce(r.moderation_status,'visible'),
    count(*) over ()::bigint
  from public.reviews r
  left join public.profiles customer on customer.id = r.customer_id
  left join public.worker_profiles wp on wp.id = r.worker_id
  left join public.profiles worker on worker.id = wp.user_id
  left join public.bookings b on b.id = r.booking_id
  where p_rating is null or r.rating = p_rating
  order by r.created_at desc, r.id
  limit p_limit offset p_offset;
end;
$$;

revoke execute on function public.kc_admin_accounts(text,text,integer,integer) from public, anon;
revoke execute on function public.kc_admin_account_booking_counts(uuid[]) from public, anon;
revoke execute on function public.kc_admin_reviews(smallint,integer,integer) from public, anon;
grant execute on function public.kc_admin_accounts(text,text,integer,integer) to authenticated;
grant execute on function public.kc_admin_account_booking_counts(uuid[]) to authenticated;
grant execute on function public.kc_admin_reviews(smallint,integer,integer) to authenticated;

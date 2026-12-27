-- Kaam Connect admin system additions.
-- Apply manually in Supabase SQL Editor. This file does not execute locally.

alter table public.profiles
  add column if not exists account_status text not null default 'active'
  constraint profiles_account_status_check check (account_status in ('active','suspended'));

alter table public.complaints
  add column if not exists resolution_notes text,
  add column if not exists resolved_by uuid references auth.users(id) on delete set null,
  add column if not exists updated_at timestamptz not null default now();

alter table public.reviews
  add column if not exists moderation_status text not null default 'visible'
  constraint reviews_moderation_status_check check (moderation_status in ('visible','flagged','hidden')),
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

insert into public.platform_settings(id) values (1) on conflict (id) do nothing;

create table if not exists public.commission_policies (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  basis text not null check (basis in ('percentage','fixed','category')),
  percentage numeric(6,3) check (percentage is null or percentage between 0 and 100),
  fixed_amount numeric(12,2) check (fixed_amount is null or fixed_amount >= 0),
  category_id uuid references public.service_categories(id) on delete restrict,
  minimum_commission numeric(12,2) check (minimum_commission is null or minimum_commission >= 0),
  maximum_commission numeric(12,2) check (maximum_commission is null or maximum_commission >= 0),
  is_active boolean not null default false,
  effective_from timestamptz not null default now(),
  effective_to timestamptz,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null
);

create table if not exists public.announcement_history (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  message text not null,
  audience text not null,
  audience_city text,
  recipient_count integer not null default 0,
  sent_at timestamptz,
  draft_only boolean not null default true,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null
);

alter table public.platform_settings enable row level security;
alter table public.commission_policies enable row level security;
alter table public.announcement_history enable row level security;

drop policy if exists platform_settings_admin_all on public.platform_settings;
create policy platform_settings_admin_all on public.platform_settings
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists commission_policies_admin_all on public.commission_policies;
create policy commission_policies_admin_all on public.commission_policies
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists announcement_history_admin_all on public.announcement_history;
create policy announcement_history_admin_all on public.announcement_history
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

grant select, insert, update on public.platform_settings to authenticated;
grant select, insert, update on public.commission_policies to authenticated;
grant select, insert, update on public.announcement_history to authenticated;

create or replace function public.decide_worker_verification(
  p_worker_id uuid,
  p_decision text,
  p_reason text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin uuid := auth.uid();
  v_profile record;
  v_service_count integer;
  v_area_count integer;
begin
  if v_admin is null or not public.is_admin() then
    raise exception 'Only authenticated administrators may decide worker verification';
  end if;
  if p_decision not in ('approved','rejected') then
    raise exception 'Decision must be approved or rejected';
  end if;
  if p_decision = 'rejected' and coalesce(trim(p_reason),'') = '' then
    raise exception 'A rejection reason is required';
  end if;

  select * into v_profile from public.worker_profiles where id = p_worker_id for update;
  if not found then raise exception 'Worker profile not found'; end if;
  if v_profile.user_id = v_admin then raise exception 'Administrators cannot approve their own worker profile'; end if;

  if p_decision = 'approved' then
    select count(*) into v_service_count from public.worker_services where worker_id = p_worker_id;
    select count(*) into v_area_count from public.worker_service_areas where worker_id = p_worker_id;
    if coalesce(trim(v_profile.display_name),'') = ''
       or v_service_count = 0
       or v_area_count = 0 then
      raise exception 'Worker profile is incomplete and cannot be approved';
    end if;
  end if;

  update public.worker_profiles
  set verification_status = p_decision, updated_at = now()
  where id = p_worker_id;

  update public.worker_verifications
  set verification_status = p_decision,
      rejection_reason = case when p_decision = 'rejected' then trim(p_reason) else null end,
      reviewed_by = v_admin,
      reviewed_at = now()
  where worker_id = p_worker_id;

  insert into public.notifications(user_id,title,message,type)
  values (
    v_profile.user_id,
    case when p_decision = 'approved' then 'Worker verification approved' else 'Worker verification rejected' end,
    case when p_decision = 'approved'
      then 'Your worker profile is approved and may appear in customer discovery.'
      else 'Your worker verification was rejected. Reason: ' || trim(p_reason)
    end,
    'verification'
  );

  insert into public.admin_audit_logs(admin_id,action,target_type,target_id,reason)
  values (
    v_admin,
    case when p_decision = 'approved' then 'worker_approved' else 'worker_rejected' end,
    'worker_profile',
    p_worker_id,
    p_reason
  );

  return p_worker_id;
end;
$$;

revoke execute on function public.decide_worker_verification(uuid,text,text) from public, anon;
grant execute on function public.decide_worker_verification(uuid,text,text) to authenticated;

create or replace function public.resolve_complaint(
  p_complaint_id uuid,
  p_status text,
  p_resolution_notes text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin uuid := auth.uid();
begin
  if v_admin is null or not public.is_admin() then
    raise exception 'Only authenticated administrators may resolve complaints';
  end if;
  if p_status not in ('open','investigating','resolved','closed') then
    raise exception 'Invalid complaint status';
  end if;
  if p_status = 'closed' and coalesce(trim(p_resolution_notes),'') = '' then
    raise exception 'Resolution explanation is required before closing';
  end if;

  update public.complaints
  set status = p_status,
      resolution_notes = coalesce(trim(p_resolution_notes),resolution_notes),
      resolved_by = case when p_status in ('resolved','closed') then v_admin else resolved_by end,
      resolved_at = case when p_status in ('resolved','closed') then now() else resolved_at end,
      updated_at = now()
  where id = p_complaint_id;

  if not found then raise exception 'Complaint not found'; end if;
  insert into public.admin_audit_logs(admin_id,action,target_type,target_id,reason)
  values (v_admin,'complaint_status_updated','complaint',p_complaint_id,p_resolution_notes);
  return p_complaint_id;
end;
$$;

revoke execute on function public.resolve_complaint(uuid,text,text) from public, anon;
grant execute on function public.resolve_complaint(uuid,text,text) to authenticated;

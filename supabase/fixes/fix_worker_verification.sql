-- Repair the worker-verification RPC when migration 20261226001100 was not
-- applied or PostgREST has not loaded its function definition.
begin;

alter table public.admin_audit_logs
  add column if not exists reason text;

create or replace function public.decide_worker_verification(
  p_worker_id uuid,
  p_decision text,
  p_reason text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_admin uuid := auth.uid();
  v_worker_user_id uuid;
  v_display_name text;
  v_service_count bigint;
  v_area_count bigint;
  v_review_reason text := nullif(btrim(p_reason), '');
  v_reviewed_at timestamptz := now();
begin
  if v_admin is null or not public.is_admin() then
    raise exception 'Only authenticated administrators may decide worker verification';
  end if;

  if p_worker_id is null then
    raise exception 'Worker profile ID is required';
  end if;

  if p_decision is null or p_decision not in ('approved', 'rejected') then
    raise exception 'Decision must be approved or rejected';
  end if;

  if p_decision = 'rejected' and v_review_reason is null then
    raise exception 'A rejection reason is required';
  end if;

  select wp.user_id, wp.display_name
  into v_worker_user_id, v_display_name
  from public.worker_profiles as wp
  where wp.id = p_worker_id
  for update;

  if not found then
    raise exception 'Worker profile not found';
  end if;

  if v_worker_user_id = v_admin then
    raise exception 'Administrators cannot decide verification for their own worker profile';
  end if;

  if p_decision = 'approved' then
    select count(*) into v_service_count
    from public.worker_services
    where worker_id = p_worker_id;

    select count(*) into v_area_count
    from public.worker_service_areas
    where worker_id = p_worker_id;

    if coalesce(btrim(v_display_name), '') = ''
       or v_service_count = 0
       or v_area_count = 0 then
      raise exception 'Worker profile is incomplete and cannot be approved';
    end if;
  end if;

  update public.worker_profiles
  set verification_status = p_decision,
      updated_at = v_reviewed_at
  where id = p_worker_id;

  update public.worker_verifications
  set verification_status = p_decision,
      rejection_reason = case
        when p_decision = 'rejected' then v_review_reason
        else null
      end,
      reviewed_by = v_admin,
      reviewed_at = v_reviewed_at
  where worker_id = p_worker_id;

  insert into public.notifications(user_id, title, message, type)
  values (
    v_worker_user_id,
    case
      when p_decision = 'approved' then 'Worker verification approved'
      else 'Worker verification rejected'
    end,
    case
      when p_decision = 'approved'
        then 'Your worker profile is approved and may appear in customer discovery.'
      else 'Your worker verification was rejected. Reason: ' || v_review_reason
    end,
    'verification'
  );

  insert into public.admin_audit_logs(admin_id, action, target_type, target_id, reason)
  values (
    v_admin,
    case
      when p_decision = 'approved' then 'worker_approved'
      else 'worker_rejected'
    end,
    'worker_profile',
    p_worker_id,
    v_review_reason
  );

  return p_worker_id;
end;
$function$;

revoke all on function public.decide_worker_verification(uuid, text, text)
  from public, anon, authenticated;
grant execute on function public.decide_worker_verification(uuid, text, text)
  to authenticated;

notify pgrst, 'reload schema';
commit;

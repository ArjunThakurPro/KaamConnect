-- Structural invariant checks for a disposable database.
-- These do not create auth users or modify live data.
do $$
begin
  if (select count(*) from pg_tables
      where schemaname='public'
        and tablename in (
          'profiles','user_roles','worker_profiles','service_categories',
          'worker_services','addresses','worker_service_areas','worker_availability',
          'bookings','booking_status_history','reviews','favourites','payments',
          'worker_earnings','notifications','conversations','messages','complaints',
          'worker_verifications','admin_audit_logs','booking_bills','payment_disputes',
          'commission_policies'
        )) <> 23 then
    raise exception 'Historical finance tables and application tables must remain present';
  end;

  if exists (
    select 1
    from pg_class c
    join pg_namespace n on n.oid=c.relnamespace
    where n.nspname='public'
      and c.relkind='r'
      and not c.relrowsecurity
  ) then
    raise exception 'Unprotected public table found';
  end;

  if exists (
    select 1 from public.service_categories
    group by name having count(*) <> 1
  ) then
    raise exception 'Duplicate service category';
  end;

  if exists (
    select 1 from pg_constraint
    where conname='reviews_rating_check'
      and conrelid='public.reviews'::regclass
  ) then
    null;
  else
    raise exception 'Review rating constraint missing';
  end;

  if has_table_privilege('authenticated','public.payments','SELECT')
     or has_table_privilege('authenticated','public.payments','INSERT')
     or has_table_privilege('authenticated','public.payments','UPDATE')
     or has_table_privilege('authenticated','public.worker_earnings','SELECT')
     or has_table_privilege('authenticated','public.worker_earnings','INSERT')
     or has_table_privilege('authenticated','public.worker_earnings','UPDATE')
     or has_table_privilege('authenticated','public.booking_bills','SELECT')
     or has_table_privilege('authenticated','public.payment_disputes','SELECT')
     or has_table_privilege('authenticated','public.bookings','UPDATE') then
    raise exception 'Legacy finance records must not be exposed and bookings must not be directly updated';
  end if;

  if not exists (
    select 1 from pg_proc
    where pronamespace='public'::regnamespace
      and proname='kc_worker_payment_response'
      and prosecdef
      and has_function_privilege(
        'authenticated',
        oid,
        'EXECUTE'
      )
  ) then
    raise exception 'Authenticated workers need the trusted booking payment confirmation RPC';
  end if;

  if exists (
    select 1 from pg_proc
    where pronamespace='public'::regnamespace
      and proname='kc_worker_payment_response'
      and has_function_privilege('anon', oid, 'EXECUTE')
  ) then
    raise exception 'Anonymous clients must not execute payment status confirmation';
  end if;

  if exists (
    select 1 from pg_proc
    where pronamespace='public'::regnamespace
      and proname in (
        'submit_final_bill','approve_final_bill','confirm_cash_paid',
        'confirm_cash_received','report_payment_dispute',
        'generate_confirmed_earnings','resolve_payment_dispute',
        'get_payment_receipt'
      )
      and has_function_privilege('authenticated', oid, 'EXECUTE')
  ) then
    raise exception 'Legacy payment processing RPCs must not be executable by clients';
  end if;

  if exists (
    select 1 from pg_trigger
    where tgrelid='public.bookings'::regclass
      and tgname='set_booking_estimated_total'
      and not tgisinternal
  ) then
    raise exception 'Booking creation must not calculate a total payment amount';
  end if;

  if exists (
    select 1 from pg_trigger
    where tgrelid='public.worker_earnings'::regclass
      and tgname='enforce_zero_new_earning_commission'
      and not tgisinternal
  ) then
    raise exception 'Legacy earnings commission trigger must be inactive';
  end if;

  if not exists (
    select 1 from information_schema.columns
    where table_schema='public' and table_name='bookings'
      and column_name='payment_received' and is_nullable='YES'
  ) or not exists (
    select 1 from information_schema.columns
    where table_schema='public' and table_name='bookings'
      and column_name='payment_confirmed_at' and is_nullable='YES'
  ) then
    raise exception 'Worker payment status columns must be nullable on bookings';
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid='public.bookings'::regclass
      and conname='bookings_payment_confirmation_consistency'
  ) then
    raise exception 'Payment receipt timestamps must match the received state';
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid='public.addresses'::regclass
      and conname='addresses_coordinate_pair_check'
  ) or not exists (
    select 1 from pg_constraint
    where conrelid='public.worker_service_areas'::regclass
      and conname='worker_service_areas_coordinate_pair_check'
  ) then
    raise exception 'Optional location coordinates must be complete pairs within geographic bounds';
  end if;

  if not exists (
    select 1 from pg_proc
    where pronamespace='public'::regnamespace
      and proname='kc_admin_set_account_status'
      and prosecdef
      and has_function_privilege('authenticated',oid,'EXECUTE')
  ) then
    raise exception 'Authenticated admins need the account-status RPC';
  end if;

  if exists (
    select 1 from pg_proc
    where pronamespace='public'::regnamespace
      and proname='kc_admin_set_account_status'
      and has_function_privilege('anon',oid,'EXECUTE')
  ) then
    raise exception 'Anonymous clients must not change account status';
  end if;

  if not exists (
    select 1 from pg_trigger
    where tgrelid='public.profiles'::regclass
      and tgname='kc_guard_account_status'
      and not tgisinternal
  ) or not exists (
    select 1 from pg_trigger
    where tgrelid='public.bookings'::regclass
      and tgname='kc_guard_booking_participants'
      and not tgisinternal
  ) then
    raise exception 'Account status and booking restrictions must be enforced by database triggers';
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname='public'
      and tablename='worker_profiles'
      and policyname='worker_profiles_public_read'
      and qual like '%kc_is_active_worker%'
  ) then
    raise exception 'Suspended workers must be excluded from public discovery';
  end if;
end $$;

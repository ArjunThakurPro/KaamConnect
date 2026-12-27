-- Cash-after-service billing and payment confirmation.
-- Apply manually to a disposable or approved Supabase project.

alter table public.worker_earnings
  add column if not exists earning_status text not null default 'pending',
  add column if not exists payment_confirmed_at timestamptz;

alter table public.worker_earnings
  drop constraint if exists worker_earnings_earning_status_check;
alter table public.worker_earnings
  add constraint worker_earnings_earning_status_check
  check (earning_status in ('pending','confirmed'));

alter table public.payments
  add column if not exists bill_id uuid,
  add column if not exists worker_cash_confirmed_at timestamptz,
  add column if not exists customer_cash_confirmed_at timestamptz,
  add column if not exists receipt_number text;

alter table public.payments
  drop constraint if exists payments_payment_status_check;
alter table public.payments
  add constraint payments_payment_status_check
  check (payment_status in ('pending','authorized','paid','failed','refunded','cancelled','disputed'));
alter table public.payments
  drop constraint if exists payments_cash_paid_requires_confirmations;
alter table public.payments
  add constraint payments_cash_paid_requires_confirmations
  check (
    payment_method is distinct from 'cash'
    or payment_status <> 'paid'
    or (worker_cash_confirmed_at is not null and customer_cash_confirmed_at is not null)
  ) not valid;

create unique index if not exists payments_receipt_number_unique
  on public.payments(receipt_number)
  where receipt_number is not null;

create table if not exists public.booking_bills (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete restrict,
  revision_no integer not null check (revision_no > 0),
  service_charge numeric(12,2) not null check (service_charge >= 0),
  visiting_charge numeric(12,2) not null default 0 check (visiting_charge >= 0),
  material_charge numeric(12,2) not null default 0 check (material_charge >= 0),
  labour_charge numeric(12,2) not null default 0 check (labour_charge >= 0),
  additional_description text,
  final_total numeric(12,2) generated always as
    (service_charge + visiting_charge + material_charge + labour_charge) stored,
  status text not null default 'submitted'
    check (status in ('submitted','approved','rejected')),
  submitted_by uuid not null references auth.users(id) on delete restrict,
  submitted_at timestamptz not null default now(),
  reviewed_by uuid references auth.users(id) on delete restrict,
  reviewed_at timestamptz,
  rejection_reason text,
  unique (booking_id, revision_no)
);

alter table public.payments
  add constraint payments_bill_id_fkey
  foreign key (bill_id) references public.booking_bills(id) on delete restrict;

create table if not exists public.payment_disputes (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete restrict,
  bill_id uuid references public.booking_bills(id) on delete restrict,
  payment_id uuid references public.payments(id) on delete restrict,
  dispute_type text not null check (dispute_type in ('bill','payment')),
  raised_by uuid not null references auth.users(id) on delete restrict,
  reason text not null check (char_length(btrim(reason)) between 5 and 2000),
  status text not null default 'open'
    check (status in ('open','investigating','resolved','closed')),
  administrative_decision text,
  resolution_notes text,
  resolved_by uuid references auth.users(id) on delete restrict,
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists booking_bills_booking_revision_idx
  on public.booking_bills(booking_id, revision_no desc);
create index if not exists payment_disputes_status_created_idx
  on public.payment_disputes(status, created_at desc);
create index if not exists payments_cash_status_idx
  on public.payments(payment_method, payment_status, created_at desc);

alter table public.booking_bills enable row level security;
alter table public.payment_disputes enable row level security;

drop policy if exists booking_bills_participant_select on public.booking_bills;
create policy booking_bills_participant_select on public.booking_bills
  for select to authenticated using (
    exists (
      select 1
      from public.bookings b
      left join public.worker_profiles wp on wp.id = b.worker_id
      where b.id = booking_bills.booking_id
        and (b.customer_id = auth.uid() or wp.user_id = auth.uid() or public.is_admin())
    )
  );

drop policy if exists payment_disputes_participant_select on public.payment_disputes;
create policy payment_disputes_participant_select on public.payment_disputes
  for select to authenticated using (
    raised_by = auth.uid()
    or public.is_admin()
    or exists (
      select 1
      from public.bookings b
      join public.worker_profiles wp on wp.id = b.worker_id
      where b.id = payment_disputes.booking_id
        and (b.customer_id = auth.uid() or wp.user_id = auth.uid())
    )
  );

grant select on public.booking_bills, public.payment_disputes to authenticated;
revoke insert, update, delete on public.booking_bills, public.payment_disputes from public, anon, authenticated;

-- Browser clients may read financial records but cannot write them directly.
revoke insert, update, delete on public.payments, public.worker_earnings from public, anon, authenticated;
revoke insert, update, delete on public.bookings from public, anon, authenticated;
grant select on public.payments, public.worker_earnings, public.bookings to authenticated;

create or replace function public.set_booking_estimated_total()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_service_charge numeric(12,2);
  v_visiting_charge numeric(12,2);
begin
  select ws.price, wp.visiting_charge
    into v_service_charge, v_visiting_charge
  from public.worker_services ws
  join public.worker_profiles wp on wp.id = ws.worker_id
  where ws.id = new.service_id and wp.id = new.worker_id;
  if not found then raise exception 'Booking service or worker not found'; end if;
  new.estimated_price := v_service_charge + v_visiting_charge;
  return new;
end;
$$;

drop trigger if exists set_booking_estimated_total on public.bookings;
create trigger set_booking_estimated_total
before insert on public.bookings
for each row execute function public.set_booking_estimated_total();

create or replace function public.enforce_zero_new_earning_commission()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  new.platform_commission := 0;
  new.net_amount := new.total_amount;
  return new;
end;
$$;

drop trigger if exists enforce_zero_new_earning_commission on public.worker_earnings;
create trigger enforce_zero_new_earning_commission
before insert on public.worker_earnings
for each row execute function public.enforce_zero_new_earning_commission();

create or replace function public.submit_final_bill(
  p_booking_id uuid,
  p_service_charge numeric,
  p_visiting_charge numeric default 0,
  p_material_charge numeric default 0,
  p_labour_charge numeric default 0,
  p_additional_description text default null
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_booking public.bookings%rowtype;
  v_worker_user_id uuid;
  v_revision integer;
  v_bill_id uuid;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if p_service_charge is null or p_service_charge < 0
     or p_visiting_charge is null or p_visiting_charge < 0
     or p_material_charge is null or p_material_charge < 0
     or p_labour_charge is null or p_labour_charge < 0 then
    raise exception 'Bill amounts cannot be negative or empty';
  end if;
  if (p_material_charge > 0 or p_labour_charge > 0)
     and coalesce(char_length(btrim(p_additional_description)),0) < 3 then
    raise exception 'Describe additional material or labour charges';
  end if;

  select * into v_booking
  from public.bookings where id = p_booking_id for update;
  if not found then raise exception 'Booking not found'; end if;
  select user_id into v_worker_user_id
  from public.worker_profiles where id = v_booking.worker_id;
  if v_worker_user_id is distinct from auth.uid() then
    raise exception 'Only the assigned worker may submit this bill';
  end if;
  if v_booking.booking_status <> 'in_progress' then
    raise exception 'A final bill can only be submitted while service is in progress';
  end if;
  if exists (
    select 1 from public.payment_disputes
    where booking_id = p_booking_id and status in ('open','investigating')
  ) then raise exception 'Resolve the open payment dispute before revising this bill'; end if;
  if exists (
    select 1 from public.booking_bills
    where booking_id = p_booking_id and status = 'submitted'
  ) then raise exception 'A bill revision is already awaiting customer review'; end if;
  if exists (
    select 1 from public.booking_bills
    where booking_id = p_booking_id and status = 'approved'
  ) then raise exception 'An approved bill already exists for this booking'; end if;

  select coalesce(max(revision_no),0) + 1 into v_revision
  from public.booking_bills where booking_id = p_booking_id;
  insert into public.booking_bills(
    booking_id, revision_no, service_charge, visiting_charge,
    material_charge, labour_charge, additional_description, submitted_by
  ) values (
    p_booking_id, v_revision, p_service_charge, p_visiting_charge,
    p_material_charge, p_labour_charge, nullif(btrim(p_additional_description),''),
    auth.uid()
  ) returning id into v_bill_id;

  insert into public.notifications(user_id,title,message,type)
  values (
    v_booking.customer_id, 'Final bill submitted',
    'Your worker submitted a final bill for booking ' || v_booking.booking_number || '. Review and approve it before the service is completed.',
    'payment'
  );
  return v_bill_id;
end;
$$;

create or replace function public.approve_final_bill(
  p_bill_id uuid,
  p_approved boolean,
  p_rejection_reason text default null
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_bill public.booking_bills%rowtype;
  v_booking public.bookings%rowtype;
  v_worker_user_id uuid;
  v_payment_id uuid;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select * into v_bill from public.booking_bills
  where id = p_bill_id for update;
  if not found then raise exception 'Bill revision not found'; end if;
  select * into v_booking from public.bookings
  where id = v_bill.booking_id for update;
  if v_booking.customer_id <> auth.uid() then
    raise exception 'Only the booking customer may review this bill';
  end if;
  if v_booking.booking_status <> 'in_progress' then
    raise exception 'The service must still be in progress to review this bill';
  end if;
  if p_approved is null then raise exception 'Choose approve or reject for this bill'; end if;
  if exists (
    select 1 from public.payment_disputes
    where booking_id = v_booking.id and status in ('open','investigating')
  ) then raise exception 'Resolve the open payment dispute before approving this bill'; end if;
  if v_bill.status <> 'submitted' then raise exception 'This bill revision was already reviewed'; end if;
  if not p_approved and coalesce(char_length(btrim(p_rejection_reason)),0) < 5 then
    raise exception 'Explain why this bill is being rejected';
  end if;

  select user_id into v_worker_user_id
  from public.worker_profiles where id = v_booking.worker_id;
  update public.booking_bills
  set status = case when p_approved then 'approved' else 'rejected' end,
      reviewed_by = auth.uid(),
      reviewed_at = now(),
      rejection_reason = case when p_approved then null else btrim(p_rejection_reason) end
  where id = p_bill_id;

  if p_approved then
    if exists (select 1 from public.payments where booking_id = v_booking.id) then
      raise exception 'A payment record already exists for this booking';
    end if;
    update public.bookings set final_price = v_bill.final_total, updated_at = now()
    where id = v_booking.id;
    insert into public.payments(booking_id,bill_id,amount,currency,payment_method,payment_status)
    values (v_booking.id,v_bill.id,v_bill.final_total,'INR','cash','pending')
    returning id into v_payment_id;
    insert into public.notifications(user_id,title,message,type)
    values (
      v_worker_user_id, 'Bill approved',
      'The customer approved the final bill for booking ' || v_booking.booking_number || '.',
      'payment'
    );
    insert into public.notifications(user_id,title,message,type)
    values (
      v_booking.customer_id, 'Cash payment pending',
      'Your approved bill is ₹' || v_bill.final_total || '. Pay the worker directly after the service is completed.',
      'payment'
    );
  else
    insert into public.notifications(user_id,title,message,type)
    values (
      v_worker_user_id, 'Bill revision requested',
      'The customer rejected the bill for booking ' || v_booking.booking_number || '. Reason: ' || btrim(p_rejection_reason),
      'payment'
    );
  end if;
  return p_bill_id;
end;
$$;

create or replace function public.generate_confirmed_earnings(p_payment_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_payment public.payments%rowtype;
  v_booking public.bookings%rowtype;
  v_bill public.booking_bills%rowtype;
  v_earning_id uuid;
begin
  select * into v_payment from public.payments
  where id = p_payment_id for update;
  if not found or v_payment.payment_status <> 'paid'
     or v_payment.worker_cash_confirmed_at is null
     or v_payment.customer_cash_confirmed_at is null then
    raise exception 'Both cash confirmations are required before earnings are recorded';
  end if;
  select * into v_booking from public.bookings where id = v_payment.booking_id;
  if v_booking.booking_status <> 'completed' then
    raise exception 'Completed service is required before earnings are recorded';
  end if;
  select * into v_bill from public.booking_bills
  where id = v_payment.bill_id and status = 'approved';
  if not found or v_bill.final_total <> v_payment.amount then
    raise exception 'Payment must match the approved final bill';
  end if;

  insert into public.worker_earnings(
    worker_id,booking_id,total_amount,platform_commission,net_amount,
    payout_status,earning_status,payment_confirmed_at
  ) values (
    v_booking.worker_id,v_booking.id,v_bill.final_total,0,v_bill.final_total,
    'pending','confirmed',greatest(v_payment.worker_cash_confirmed_at,v_payment.customer_cash_confirmed_at)
  )
  on conflict (booking_id) do nothing
  returning id into v_earning_id;
  if v_earning_id is null then
    update public.worker_earnings
    set total_amount = v_bill.final_total,
        platform_commission = 0,
        net_amount = v_bill.final_total,
        earning_status = 'confirmed',
        payment_confirmed_at = greatest(v_payment.worker_cash_confirmed_at,v_payment.customer_cash_confirmed_at)
    where booking_id = v_booking.id and earning_status = 'pending'
    returning id into v_earning_id;
    if v_earning_id is null then
      select id into v_earning_id from public.worker_earnings
      where booking_id = v_booking.id;
    end if;
  end if;
  return v_earning_id;
end;
$$;

create or replace function public.confirm_cash_received(p_booking_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_booking public.bookings%rowtype;
  v_worker_user_id uuid;
  v_payment public.payments%rowtype;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select * into v_booking from public.bookings
  where id = p_booking_id for update;
  if not found then raise exception 'Booking not found'; end if;
  select user_id into v_worker_user_id
  from public.worker_profiles where id = v_booking.worker_id;
  if v_worker_user_id is distinct from auth.uid() then
    raise exception 'Only the assigned worker may confirm cash received';
  end if;
  if v_booking.booking_status <> 'completed' then
    raise exception 'Service must be completed before cash confirmation';
  end if;
  select * into v_payment from public.payments
  where booking_id = p_booking_id and payment_method = 'cash' for update;
  if not found then raise exception 'Approved cash payment was not found'; end if;
  if v_payment.payment_status = 'disputed' then raise exception 'Resolve the payment dispute first'; end if;
  if v_payment.payment_status <> 'pending' then raise exception 'Cash payment is not awaiting confirmation'; end if;
  if v_payment.worker_cash_confirmed_at is not null then
    raise exception 'Cash receipt was already confirmed';
  end if;

  update public.payments set worker_cash_confirmed_at = now()
  where id = v_payment.id returning * into v_payment;
  insert into public.notifications(user_id,title,message,type)
  values (
    v_booking.customer_id, 'Worker confirmed cash received',
    'The worker confirmed receiving cash for booking ' || v_booking.booking_number || '. Confirm your payment too.',
    'payment'
  );
  if v_payment.customer_cash_confirmed_at is not null then
    update public.payments
    set payment_status = 'paid',
        receipt_number = coalesce(receipt_number,'KC-R-' || to_char(now(),'YYYYMMDD') || '-' || upper(replace(gen_random_uuid()::text,'-','')))
    where id = v_payment.id returning * into v_payment;
    perform public.generate_confirmed_earnings(v_payment.id);
    insert into public.notifications(user_id,title,message,type)
    values
      (v_booking.customer_id,'Payment successfully confirmed','Both participants confirmed cash payment for booking ' || v_booking.booking_number || '. Your receipt is ready.','payment'),
      (v_worker_user_id,'Payment successfully confirmed','Both participants confirmed cash payment for booking ' || v_booking.booking_number || '.','payment');
  end if;
  return v_payment.id;
end;
$$;

create or replace function public.confirm_cash_paid(p_booking_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_booking public.bookings%rowtype;
  v_payment public.payments%rowtype;
  v_worker_user_id uuid;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select * into v_booking from public.bookings
  where id = p_booking_id for update;
  if not found then raise exception 'Booking not found'; end if;
  if v_booking.customer_id <> auth.uid() then
    raise exception 'Only the booking customer may confirm cash paid';
  end if;
  if v_booking.booking_status <> 'completed' then
    raise exception 'Service must be completed before cash confirmation';
  end if;
  select * into v_payment from public.payments
  where booking_id = p_booking_id and payment_method = 'cash' for update;
  if not found then raise exception 'Approved cash payment was not found'; end if;
  if v_payment.payment_status = 'disputed' then raise exception 'Resolve the payment dispute first'; end if;
  if v_payment.payment_status <> 'pending' then raise exception 'Cash payment is not awaiting confirmation'; end if;
  if v_payment.customer_cash_confirmed_at is not null then
    raise exception 'Cash payment was already confirmed';
  end if;

  update public.payments set customer_cash_confirmed_at = now()
  where id = v_payment.id returning * into v_payment;
  select user_id into v_worker_user_id
  from public.worker_profiles where id = v_booking.worker_id;
  insert into public.notifications(user_id,title,message,type)
  values (
    v_worker_user_id, 'Customer confirmed cash paid',
    'The customer confirmed cash payment for booking ' || v_booking.booking_number || '. Confirm receipt too.',
    'payment'
  );
  if v_payment.worker_cash_confirmed_at is not null then
    update public.payments
    set payment_status = 'paid',
        receipt_number = coalesce(receipt_number,'KC-R-' || to_char(now(),'YYYYMMDD') || '-' || upper(replace(gen_random_uuid()::text,'-','')))
    where id = v_payment.id returning * into v_payment;
    perform public.generate_confirmed_earnings(v_payment.id);
    insert into public.notifications(user_id,title,message,type)
    values
      (v_booking.customer_id,'Payment successfully confirmed','Both participants confirmed cash payment for booking ' || v_booking.booking_number || '. Your receipt is ready.','payment'),
      (v_worker_user_id,'Payment successfully confirmed','Both participants confirmed cash payment for booking ' || v_booking.booking_number || '.','payment');
  end if;
  return v_payment.id;
end;
$$;

create or replace function public.report_payment_dispute(
  p_booking_id uuid,
  p_dispute_type text,
  p_reason text,
  p_bill_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_booking public.bookings%rowtype;
  v_payment_id uuid;
  v_dispute_id uuid;
  v_worker_user_id uuid;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if p_dispute_type is null or p_dispute_type not in ('bill','payment') then raise exception 'Invalid dispute type'; end if;
  if char_length(btrim(coalesce(p_reason,''))) < 5
     or char_length(btrim(p_reason)) > 2000 then
    raise exception 'Provide a dispute explanation between 5 and 2000 characters';
  end if;
  select * into v_booking from public.bookings
  where id = p_booking_id for update;
  if not found then raise exception 'Booking not found'; end if;
  select user_id into v_worker_user_id
  from public.worker_profiles where id = v_booking.worker_id;
  if auth.uid() not in (v_booking.customer_id,v_worker_user_id) then
    raise exception 'Only a booking participant may report a payment issue';
  end if;
  if v_booking.booking_status = 'cancelled' then
    raise exception 'A cancelled booking cannot have a payment dispute';
  end if;
  if p_dispute_type = 'bill' then
    if auth.uid() <> v_booking.customer_id then
      raise exception 'Only the customer may dispute a bill';
    end if;
    if p_bill_id is null or not exists (
      select 1 from public.booking_bills
      where id = p_bill_id and booking_id = p_booking_id
        and status in ('submitted','approved')
    ) then raise exception 'An active bill revision is required'; end if;
  elsif p_bill_id is not null and not exists (
    select 1 from public.booking_bills
    where id = p_bill_id and booking_id = p_booking_id
  ) then
    raise exception 'Bill revision does not belong to this booking';
  end if;
  if exists (
    select 1 from public.payment_disputes
    where booking_id = p_booking_id and status in ('open','investigating')
  ) then raise exception 'An unresolved dispute already exists for this booking'; end if;

  select id into v_payment_id from public.payments
  where booking_id = p_booking_id and payment_method = 'cash'
  order by created_at desc limit 1;
  if p_dispute_type = 'payment' and v_payment_id is null then
    raise exception 'Cash payment is not available for this booking yet';
  end if;
  insert into public.payment_disputes(
    booking_id,bill_id,payment_id,dispute_type,raised_by,reason
  ) values (
    p_booking_id,p_bill_id,v_payment_id,p_dispute_type,auth.uid(),btrim(p_reason)
  ) returning id into v_dispute_id;
  if v_payment_id is not null then
    update public.payments set payment_status = 'disputed'
    where id = v_payment_id and payment_status in ('pending','paid');
    update public.worker_earnings set earning_status = 'pending'
    where booking_id = p_booking_id and earning_status = 'confirmed';
  end if;
  insert into public.notifications(user_id,title,message,type)
  values
    (v_booking.customer_id,'Payment dispute raised','A payment issue was reported for booking ' || v_booking.booking_number || '. An administrator will review it.','payment'),
    (v_worker_user_id,'Payment dispute raised','A payment issue was reported for booking ' || v_booking.booking_number || '. An administrator will review it.','payment');
  return v_dispute_id;
end;
$$;

create or replace function public.resolve_payment_dispute(
  p_dispute_id uuid,
  p_decision text,
  p_resolution_notes text
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_admin uuid := auth.uid();
  v_dispute public.payment_disputes%rowtype;
  v_booking public.bookings%rowtype;
  v_worker_user_id uuid;
begin
  if v_admin is null or not public.is_admin() then
    raise exception 'Only an administrator may resolve payment disputes';
  end if;
  if p_decision is null or p_decision not in ('resolved','closed') then raise exception 'Choose resolved or closed'; end if;
  if char_length(btrim(coalesce(p_resolution_notes,''))) < 5 then
    raise exception 'A resolution explanation is required';
  end if;
  select * into v_dispute from public.payment_disputes
  where id = p_dispute_id for update;
  if not found then raise exception 'Payment dispute not found'; end if;
  if v_dispute.status not in ('open','investigating') then
    raise exception 'This dispute has already been resolved';
  end if;
  select * into v_booking from public.bookings where id = v_dispute.booking_id for update;
  select user_id into v_worker_user_id from public.worker_profiles where id = v_booking.worker_id;

  update public.payment_disputes
  set status = p_decision,
      administrative_decision = p_decision,
      resolution_notes = btrim(p_resolution_notes),
      resolved_by = v_admin,
      resolved_at = now(),
      updated_at = now()
  where id = p_dispute_id;
  if v_dispute.payment_id is not null then
    update public.payments
    set payment_status = case
      when worker_cash_confirmed_at is not null and customer_cash_confirmed_at is not null then 'paid'
      else 'pending'
    end
    where id = v_dispute.payment_id and payment_status = 'disputed';
    if exists (
      select 1 from public.payments
      where id = v_dispute.payment_id and payment_status = 'paid'
    ) then
      perform public.generate_confirmed_earnings(v_dispute.payment_id);
    end if;
  end if;
  insert into public.admin_audit_logs(admin_id,action,target_type,target_id,reason)
  values (v_admin,'payment_dispute_' || p_decision,'payment_dispute',p_dispute_id,btrim(p_resolution_notes));
  insert into public.notifications(user_id,title,message,type)
  values
    (v_booking.customer_id,'Dispute resolved','An administrator reviewed the payment issue for booking ' || v_booking.booking_number || ': ' || btrim(p_resolution_notes),'payment'),
    (v_worker_user_id,'Dispute resolved','An administrator reviewed the payment issue for booking ' || v_booking.booking_number || ': ' || btrim(p_resolution_notes),'payment');
  return p_dispute_id;
end;
$$;

create or replace function public.get_payment_receipt(p_payment_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_receipt jsonb;
begin
  select jsonb_build_object(
    'receipt_number',p.receipt_number,
    'booking_number',b.booking_number,
    'customer_name',coalesce(cp.full_name,'Customer'),
    'worker_name',wp.display_name,
    'service_name',coalesce(sc.name,ws.description,'Service'),
    'service_date',b.scheduled_start,
    'confirmed_at',greatest(p.worker_cash_confirmed_at,p.customer_cash_confirmed_at),
    'service_charge',bb.service_charge,
    'visiting_charge',bb.visiting_charge,
    'material_charge',bb.material_charge,
    'labour_charge',bb.labour_charge,
    'additional_description',bb.additional_description,
    'amount',p.amount,
    'payment_method','Cash',
    'payment_status','Paid'
  )
  into v_receipt
  from public.payments p
  join public.bookings b on b.id = p.booking_id
  join public.worker_profiles wp on wp.id = b.worker_id
  join public.worker_services ws on ws.id = b.service_id
  left join public.service_categories sc on sc.id = ws.category_id
  left join public.profiles cp on cp.id = b.customer_id
  join public.booking_bills bb on bb.id = p.bill_id and bb.status = 'approved'
  where p.id = p_payment_id
    and p.payment_method = 'cash'
    and p.payment_status = 'paid'
    and p.worker_cash_confirmed_at is not null
    and p.customer_cash_confirmed_at is not null
    and (auth.uid() in (b.customer_id,wp.user_id) or public.is_admin());
  if v_receipt is null then raise exception 'Paid receipt not found or access denied'; end if;
  return v_receipt;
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
  if not found then raise exception 'Booking not found'; end if;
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

  if p_new_status = 'completed' and not exists (
    select 1 from public.booking_bills
    where booking_id = p_booking_id and status = 'approved'
  ) then raise exception 'Customer approval of the final bill is required before completion'; end if;
  if p_new_status = 'completed' and exists (
    select 1 from public.payment_disputes
    where booking_id = p_booking_id and status in ('open','investigating')
  ) then raise exception 'Resolve the payment dispute before completing this booking'; end if;
  update public.bookings
  set booking_status = p_new_status,
      cancellation_reason = case when p_new_status = 'cancelled' then p_cancellation_reason else cancellation_reason end,
      updated_at = now()
  where id = p_booking_id;
end;
$$;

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
  end if;
  if v_booking.customer_id <> new.customer_id
     or v_booking.worker_id <> new.worker_id then
    raise exception 'Review identities must match the booking';
  end if;
  if tg_op = 'INSERT' and new.customer_id <> auth.uid() then
    raise exception 'Only the customer may submit a review';
  end if;
  if tg_op = 'INSERT' and not exists (
    select 1 from public.payments
    where booking_id = new.booking_id and payment_status = 'paid'
  ) then raise exception 'Cash payment must be confirmed before a review'; end if;
  if new.rating not between 1 and 5 then raise exception 'Rating must be between 1 and 5'; end if;
  return new;
end;
$$;

revoke all on function public.submit_final_bill(uuid,numeric,numeric,numeric,numeric,text) from public, anon;
revoke all on function public.approve_final_bill(uuid,boolean,text) from public, anon;
revoke all on function public.confirm_cash_received(uuid) from public, anon;
revoke all on function public.confirm_cash_paid(uuid) from public, anon;
revoke all on function public.report_payment_dispute(uuid,text,text,uuid) from public, anon;
revoke all on function public.generate_confirmed_earnings(uuid) from public, anon, authenticated;
revoke all on function public.resolve_payment_dispute(uuid,text,text) from public, anon;
revoke all on function public.get_payment_receipt(uuid) from public, anon;
grant execute on function public.submit_final_bill(uuid,numeric,numeric,numeric,numeric,text) to authenticated;
grant execute on function public.approve_final_bill(uuid,boolean,text) to authenticated;
grant execute on function public.confirm_cash_received(uuid) to authenticated;
grant execute on function public.confirm_cash_paid(uuid) to authenticated;
grant execute on function public.report_payment_dispute(uuid,text,text,uuid) to authenticated;
grant execute on function public.resolve_payment_dispute(uuid,text,text) to authenticated;
grant execute on function public.get_payment_receipt(uuid) to authenticated;
grant execute on function public.change_booking_status(uuid,text,text) to authenticated;

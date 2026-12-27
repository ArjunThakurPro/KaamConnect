-- Replace the legacy cash-processing flow with worker-only receipt status.
-- Apply manually after 20261226001600_cash_payments.sql.

alter table public.bookings
  add column if not exists payment_received boolean default null,
  add column if not exists payment_confirmed_at timestamptz;

alter table public.bookings
  drop constraint if exists bookings_payment_confirmation_consistency;
alter table public.bookings
  add constraint bookings_payment_confirmation_consistency
  check (
    (payment_received is true and payment_confirmed_at is not null)
    or (payment_received is distinct from true and payment_confirmed_at is null)
  );

-- New bookings keep the selected service price; do not calculate a payment total.
drop trigger if exists set_booking_estimated_total on public.bookings;

-- Prevent direct client writes to payment confirmation fields (and bookings).
revoke update on public.bookings from public, anon, authenticated;

create or replace function public.kc_worker_payment_response(
  p_booking_id uuid,
  p_received boolean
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
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if p_received is null then raise exception 'A payment response is required'; end if;

  select * into v_booking
  from public.bookings
  where id = p_booking_id
  for update;
  if not found then raise exception 'Booking not found'; end if;
  if v_booking.booking_status <> 'completed' then
    raise exception 'Payment can only be confirmed for a completed booking';
  end if;

  select user_id into v_worker_user_id
  from public.worker_profiles
  where id = v_booking.worker_id;
  if v_worker_user_id is distinct from auth.uid() then
    raise exception 'Only the assigned worker may confirm payment';
  end if;

  if v_booking.payment_received is true then
    raise exception 'Payment receipt was already confirmed';
  end if;
  if v_booking.payment_received is false and p_received is false then
    return;
  end if;

  update public.bookings
  set payment_received = p_received,
      payment_confirmed_at = case when p_received then now() else null end,
      updated_at = now()
  where id = p_booking_id;

  if p_received is false and v_booking.payment_received is null then
    insert into public.notifications(user_id, title, message, type)
    values (
      v_booking.customer_id,
      'Payment Pending / भुगतान बाकी',
      'Your service has been completed. Your worker has reported that payment is pending. Please settle the payment directly with your worker.' || E'\n\n' ||
        'आपका काम पूरा हो गया है। कृपया अपने कामगार को बाकी भुगतान करें।',
      'payment'
    );
  end if;
end;
$$;

revoke all on function public.kc_worker_payment_response(uuid, boolean) from public, anon;
grant execute on function public.kc_worker_payment_response(uuid, boolean) to authenticated;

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
  select * into v_booking
  from public.bookings
  where id = p_booking_id
  for update;
  if not found then raise exception 'Booking not found'; end if;

  select user_id into v_worker_user_id
  from public.worker_profiles
  where id = v_booking.worker_id;

  if p_new_status is null
     or p_new_status not in ('accepted','rejected','in_progress','completed','cancelled') then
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

grant execute on function public.change_booking_status(uuid, text, text) to authenticated;

-- Reviews require completed work, not a payment processed by the platform.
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
  if new.rating not between 1 and 5 then
    raise exception 'Review rating must be between 1 and 5';
  end if;
  return new;
end;
$$;

-- Retain historical finance records but make the old workflows unavailable to clients.
drop trigger if exists enforce_zero_new_earning_commission on public.worker_earnings;

revoke all on public.payments, public.worker_earnings, public.booking_bills,
  public.payment_disputes, public.commission_policies
  from public, anon, authenticated;

revoke all on function public.submit_final_bill(uuid, numeric, numeric, numeric, numeric, text)
  from public, anon, authenticated;
revoke all on function public.approve_final_bill(uuid, boolean, text)
  from public, anon, authenticated;
revoke all on function public.confirm_cash_received(uuid)
  from public, anon, authenticated;
revoke all on function public.confirm_cash_paid(uuid)
  from public, anon, authenticated;
revoke all on function public.report_payment_dispute(uuid, text, text, uuid)
  from public, anon, authenticated;
revoke all on function public.resolve_payment_dispute(uuid, text, text)
  from public, anon, authenticated;
revoke all on function public.get_payment_receipt(uuid)
  from public, anon, authenticated;
revoke all on function public.generate_confirmed_earnings(uuid)
  from public, anon, authenticated;

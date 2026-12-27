alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.worker_profiles enable row level security;
alter table public.service_categories enable row level security;
alter table public.worker_services enable row level security;
alter table public.addresses enable row level security;
alter table public.worker_service_areas enable row level security;
alter table public.worker_availability enable row level security;
alter table public.bookings enable row level security;
alter table public.booking_status_history enable row level security;
alter table public.reviews enable row level security;
alter table public.favourites enable row level security;
alter table public.payments enable row level security;
alter table public.worker_earnings enable row level security;
alter table public.notifications enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.complaints enable row level security;
alter table public.worker_verifications enable row level security;
alter table public.admin_audit_logs enable row level security;

-- Profiles
create policy profiles_select_own on public.profiles for select
to authenticated using (id = auth.uid());
create policy profiles_insert_own on public.profiles for insert
to authenticated with check (id = auth.uid());
create policy profiles_update_own on public.profiles for update
to authenticated using (id = auth.uid()) with check (id = auth.uid());
create policy profiles_admin_all on public.profiles for all
to authenticated using (public.is_admin()) with check (public.is_admin());

-- Roles are visible only to the holder or an admin; public signup cannot change them.
create policy user_roles_select_own on public.user_roles for select
to authenticated using (user_id = auth.uid() or public.is_admin());

-- Public worker discovery
create policy service_categories_public_read on public.service_categories for select
to anon, authenticated using (is_active);
create policy service_categories_admin_all on public.service_categories for all
to authenticated using (public.is_admin()) with check (public.is_admin());
create policy worker_profiles_public_read on public.worker_profiles for select
to anon, authenticated using (verification_status = 'approved');
create policy worker_services_public_read on public.worker_services for select
to anon, authenticated using (
  exists (select 1 from public.worker_profiles wp
          where wp.id = worker_services.worker_id
            and wp.verification_status = 'approved')
);
create policy worker_areas_public_read on public.worker_service_areas for select
to anon, authenticated using (
  exists (select 1 from public.worker_profiles wp
          where wp.id = worker_service_areas.worker_id
            and wp.verification_status = 'approved')
);
create policy worker_availability_public_read on public.worker_availability for select
to anon, authenticated using (
  exists (select 1 from public.worker_profiles wp
          where wp.id = worker_availability.worker_id
            and wp.verification_status = 'approved')
);

-- Worker-owned discovery records
create policy worker_profiles_owner_select on public.worker_profiles for select
to authenticated using (user_id = auth.uid() or public.is_admin());
create policy worker_profiles_owner_insert on public.worker_profiles for insert
to authenticated with check (user_id = auth.uid());
create policy worker_profiles_owner_update on public.worker_profiles for update
to authenticated using (user_id = auth.uid()) with check (
  user_id = auth.uid()
);
create policy worker_services_owner_all on public.worker_services for all
to authenticated using (public.is_worker_owner(worker_id))
with check (public.is_worker_owner(worker_id));
create policy worker_areas_owner_all on public.worker_service_areas for all
to authenticated using (public.is_worker_owner(worker_id))
with check (public.is_worker_owner(worker_id));
create policy worker_availability_owner_all on public.worker_availability for all
to authenticated using (public.is_worker_owner(worker_id))
with check (public.is_worker_owner(worker_id));

-- Customer addresses
create policy addresses_own_all on public.addresses for all
to authenticated using (user_id = auth.uid())
with check (user_id = auth.uid());
create policy addresses_assigned_worker_select on public.addresses for select
to authenticated using (
  exists (
    select 1 from public.bookings b
    join public.worker_profiles wp on wp.id = b.worker_id
    where b.address_id = addresses.id
      and wp.user_id = auth.uid()
  )
);

-- Bookings
create policy bookings_customer_all on public.bookings for all
to authenticated using (customer_id = auth.uid())
with check (customer_id = auth.uid());
create policy bookings_worker_select on public.bookings for select
to authenticated using (
  exists (select 1 from public.worker_profiles wp
          where wp.id = bookings.worker_id and wp.user_id = auth.uid())
);
create policy bookings_worker_update on public.bookings for update
to authenticated using (
  exists (select 1 from public.worker_profiles wp
          where wp.id = bookings.worker_id and wp.user_id = auth.uid())
)
with check (
  exists (select 1 from public.worker_profiles wp
          where wp.id = bookings.worker_id and wp.user_id = auth.uid())
);
create policy bookings_admin_all on public.bookings for all
to authenticated using (public.is_admin()) with check (public.is_admin());

create policy booking_history_customer_worker_select on public.booking_status_history for select
to authenticated using (
  exists (
    select 1 from public.bookings b
    left join public.worker_profiles wp on wp.id = b.worker_id
    where b.id = booking_status_history.booking_id
      and (b.customer_id = auth.uid() or wp.user_id = auth.uid())
  ) or public.is_admin()
);

-- Reviews and favourites
create policy reviews_public_read on public.reviews for select
to anon, authenticated using (true);
create policy reviews_customer_insert on public.reviews for insert
to authenticated with check (customer_id = auth.uid());
create policy reviews_customer_update on public.reviews for update
to authenticated using (customer_id = auth.uid())
with check (customer_id = auth.uid());
create policy reviews_customer_delete on public.reviews for delete
to authenticated using (customer_id = auth.uid());

create policy favourites_customer_all on public.favourites for all
to authenticated using (customer_id = auth.uid())
with check (customer_id = auth.uid());

-- Payments and earnings
create policy payments_participant_select on public.payments for select
to authenticated using (
  exists (
    select 1 from public.bookings b
    left join public.worker_profiles wp on wp.id = b.worker_id
    where b.id = payments.booking_id
      and (b.customer_id = auth.uid() or wp.user_id = auth.uid() or public.is_admin())
  )
);
create policy payments_admin_all on public.payments for all
to authenticated using (public.is_admin()) with check (public.is_admin());
create policy earnings_worker_select on public.worker_earnings for select
to authenticated using (
  public.is_worker_owner(worker_id) or public.is_admin()
);
create policy earnings_admin_all on public.worker_earnings for all
to authenticated using (public.is_admin()) with check (public.is_admin());

-- Notifications
create policy notifications_owner_all on public.notifications for all
to authenticated using (user_id = auth.uid())
with check (user_id = auth.uid());

-- Conversations and messages
create policy conversations_participant_select on public.conversations for select
to authenticated using (
  customer_id = auth.uid()
  or public.is_worker_owner(worker_id)
  or public.is_admin()
);
create policy messages_participant_select on public.messages for select
to authenticated using (
  exists (
    select 1 from public.conversations c
    where c.id = messages.conversation_id
      and (c.customer_id = auth.uid() or public.is_worker_owner(c.worker_id))
  ) or public.is_admin()
);
create policy messages_participant_insert on public.messages for insert
to authenticated with check (
  sender_id = auth.uid()
  and exists (
    select 1 from public.conversations c
    left join public.worker_profiles wp on wp.id = c.worker_id
    where c.id = messages.conversation_id
      and (c.customer_id = auth.uid() or wp.user_id = auth.uid())
  )
);
create policy messages_participant_update on public.messages for update
to authenticated using (
  exists (
    select 1 from public.conversations c
    left join public.worker_profiles wp on wp.id = c.worker_id
    where c.id = messages.conversation_id
      and (c.customer_id = auth.uid() or wp.user_id = auth.uid())
  )
)
with check (
  exists (
    select 1 from public.conversations c
    left join public.worker_profiles wp on wp.id = c.worker_id
    where c.id = messages.conversation_id
      and (c.customer_id = auth.uid() or wp.user_id = auth.uid())
  )
);

-- Complaints and worker verification
create policy complaints_raiser_select on public.complaints for select
to authenticated using (raised_by = auth.uid() or public.is_admin());
create policy complaints_raiser_insert on public.complaints for insert
to authenticated with check (raised_by = auth.uid());
create policy complaints_admin_update on public.complaints for update
to authenticated using (public.is_admin()) with check (public.is_admin());

create policy worker_verifications_owner_all on public.worker_verifications for all
to authenticated using (public.is_worker_owner(worker_id))
with check (public.is_worker_owner(worker_id) and verification_status in ('pending','submitted'));
create policy worker_verifications_admin_all on public.worker_verifications for all
to authenticated using (public.is_admin()) with check (public.is_admin());

create policy admin_audit_logs_admin_all on public.admin_audit_logs for all
to authenticated using (public.is_admin()) with check (public.is_admin());

-- Explicit privileges: client operations are granted by table/policy, not by broad table ownership.
grant usage on schema public to anon, authenticated;
grant select on public.service_categories, public.worker_profiles,
  public.worker_services, public.worker_service_areas,
  public.worker_availability, public.reviews to anon, authenticated;

grant select, insert, update on public.profiles to authenticated;
grant select on public.user_roles to authenticated;
grant select, insert, update on public.worker_profiles,
  public.worker_services, public.worker_service_areas,
  public.worker_availability, public.addresses,
  public.bookings, public.booking_status_history,
  public.favourites, public.reviews, public.notifications,
  public.conversations, public.messages, public.complaints,
  public.worker_verifications to authenticated;

-- Payments, earnings, and audit records are backend/admin controlled.
grant select on public.payments, public.worker_earnings to authenticated;
grant select on public.admin_audit_logs to authenticated;
grant insert, update, delete on public.payments,
  public.worker_earnings, public.admin_audit_logs to authenticated;
revoke insert, update, delete on public.user_roles from authenticated;

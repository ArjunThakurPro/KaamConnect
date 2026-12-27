# Worker Dashboard

The worker dashboard is implemented in `public/pages/worker/` and uses the existing browser-safe Supabase publishable configuration.

## Authentication and identity

- Worker pages require the authenticated `worker` role.
- `auth.users.id` is resolved to `worker_profiles.user_id`.
- Worker-specific database queries use `worker_profiles.id`.
- The dashboard does not use local storage for authorization.

## Implemented data flows

- Availability status updates `worker_profiles.availability_status`.
- Working-hour slots are inserted immediately into `worker_availability`; removing a slot deletes only that slot for the authenticated worker and refreshes the list. There is no deferred Save operation that can recreate a removed slot.
- Date-specific closures use owner-only `worker_holidays` records managed from the availability page.
- Job requests and status transitions use `bookings` plus `change_booking_status`.
- Services use `worker_services` and active `service_categories`.
- Service areas use `worker_service_areas`.
- After completing a booking, the assigned worker records whether payment was
  received through the trusted booking RPC. Pending payment can later be
  confirmed as received; no earnings are calculated or recorded.
- Portfolio images use the public-read `worker-portfolio` storage bucket.
- Profile images use the `avatars` storage bucket.
- Reviews use the public `reviews` table.
- Notifications use `notifications` and support read-state updates.
- Verification status is read from `worker_profiles` and `worker_verifications`.

## Database dependencies

The applied migrations must include the worker tables, booking RPC, storage buckets, RLS policies, and grants listed in `supabase/migrations/`.

Private identity document collection remains intentionally disabled. Identity documents must not be uploaded to public storage.

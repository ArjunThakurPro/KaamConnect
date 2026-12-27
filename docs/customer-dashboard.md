# Customer Dashboard

The customer dashboard uses authenticated Supabase identities and existing RLS policies. It reads profiles and roles through the authenticated session, then uses the existing public discovery view and customer-owned tables.

## Main dependencies

- `public.profiles`
- `public.user_roles`
- `public.bookings`
- `public.worker_public_discovery`
- `public.worker_profiles`
- `public.worker_services`
- `public.worker_service_areas`
- `public.worker_availability`
- `public.favourites`
- `public.addresses`
- `public.notifications`
- `public.reviews`
- `public.submit_review(...)`
- Supabase Storage bucket `avatars`

## Security behavior

Customer pages use `requireRole(["customer"])`. Role membership is read from `public.user_roles` through authenticated RLS. Browser code never assigns or trusts a role. Private address, booking, profile, notification, and favourite data remain protected by the existing RLS policies.

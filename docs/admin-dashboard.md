# Admin Dashboard

## Migration

Apply `supabase/migrations/20261226001100_admin_system.sql` manually in the Supabase SQL Editor. Do not run it against a live database without review and backup.
For customer/worker listings, reviews, and suspended-account enforcement, also
apply `supabase/migrations/20261227000300_admin_management.sql` after the
preceding migrations.
Apply `supabase/fixes/fix-account-suspension.sql` after that migration to
enable RPC-based suspension and reactivation, database permission checks,
active-session restrictions, worker-search filtering, and audit logging.

The migration adds platform settings, legacy commission-policy placeholders,
announcement history, account-status and complaint-resolution fields, review
moderation fields, and trusted verification/complaint RPC functions. Commission
policies are not active in the product; Kaam Connect does not process money.

## Worker Search Investigation

The existing customer search queries `worker_profiles` directly and filters `verification_status = approved`. It also requires matching service and location relationships. If it reports "Could not load workers right now", a Supabase query error occurred, not merely an empty result. The code logs redacted diagnostic details to the browser console on development hosts.

The view `worker_public_discovery` is `security_invoker=true` and only includes approved profiles. It does not itself grant worker services or service areas. Customer search also reads `worker_services`, `worker_service_areas`, `worker_availability`, and `reviews`; these must be visible through existing RLS policies.

Empty states are distinct from database errors:

- No approved workers: no approved profiles exist.
- No services: approved workers have not listed services.
- No location match: location, worker area, or radius data does not match.
- No database rows but permission denied: RLS or grants are blocking the search; this is shown as a load error.

No verification requirement or RLS policy was weakened.

# Known Issues

- Live Supabase and browser behavior cannot be verified without project credentials and controlled accounts.
- The migration set must be reviewed and applied manually.
- Migration 20261226001100 must be applied before migration 20261226001200.
- Apply migration 20261226001300 after 20261226001200 to enable the updated booking availability RPC and worker holiday records.
- Worker search distinguishes database errors from no approved profiles, but pending/incomplete worker visibility cannot be confirmed from customer-side RLS.
- Realtime fallback refresh behavior is not implemented on every page; live subscriptions require the migration and Supabase publication.
- Account suspension is prepared only where migration 20261226001100 has been applied; the Supabase Admin API is not implemented in browser code.
- Payment collection remains intentionally unsupported.
- Customer, worker, and admin end-to-end workflows still require verification
  against a configured non-production Supabase project.
- The new coordinate-pair migration must be preflighted against existing
  address and worker service-area rows before manual application.
- Responsive browser smoke testing covered the homepage and public auth pages;
  authenticated pages still need viewport testing.
- Netlify security headers are configured, but a restrictive Content Security
  Policy is deferred until all external connection origins are reviewed.
- Discovery and some notification/booking views load their result sets without
  pagination; validate expected data volumes and add bounded paging before
  scaling to a large production dataset.
- Authenticated customer, worker, and admin pages have not yet had the full
  viewport, keyboard, touch-target, or contrast review.
- Live registration, login, role dashboards, booking flows, notifications,
  suspension/reactivation, and payment-confirmation flows require controlled
  Supabase test accounts and cannot be validated from static files alone.

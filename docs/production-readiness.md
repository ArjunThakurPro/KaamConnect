# Production Readiness — Phase 11

## Current assessment

**Not ready for production release.** The static frontend and its automated
checks are in place, but deployment has not been performed and authenticated
customer, worker, and admin workflows have not been exercised against a
controlled Supabase project.

## Completed in this phase

- Added reusable bilingual validation helpers for email, Indian mobile number,
  PIN code, worker prices and experience, review rating, booking times, and
  image uploads.
- Hardened post-login redirects and corrected the portfolio image extension
  runtime error.
- Corrected error handling for password recovery and address persistence.
- Ensured clearing an address's coordinates writes `NULL` to both columns.
- Added guarded database constraints to require coordinate pairs within
  latitude/longitude bounds.
- Added a production build that excludes the Supabase diagnostic page/script.
- Added Netlify security headers while preserving same-origin geolocation.
- Verified all 60 automated Node tests, all browser JavaScript syntax, English
  and Hindi locale JSON, and the homepage/login/registration pages at the seven
  requested viewport widths. None had horizontal overflow or uncaught page
  errors; the registration form showed validation errors when empty.

## Release blockers

1. Review and manually apply the unapplied Supabase migrations listed in
   [database-requirements.md](./database-requirements.md), after inspecting
   existing rows for coordinate pairs.
2. Run the authenticated customer, worker, and admin scenarios in
   [functional-testing.md](./functional-testing.md) using isolated test
   accounts and a non-production Supabase project.
3. Confirm deployed-domain Auth redirects, RLS grants/policies, storage
   policies, and the required database functions with Supabase credentials.
4. Review privacy/legal content and configure real support/contact values.
5. Validate the deployment preview at the target domain before any release.
6. Load-test large result sets and add pagination where required; discovery,
   notification, and booking lists are not yet consistently bounded.

## Secrets and configuration

The browser uses only the Supabase URL and publishable/legacy anon key in
`public/js/config/config.js`. Those browser credentials are not service-role
secrets and still require RLS. Keep service-role keys and provider secrets out
of `public/` and browser-exposed Netlify variables. `.env.example` contains
placeholders only.

The current Netlify build publishes generated `dist/`; the source remains in
`public/`. `/test-connection.html` and its module are omitted from that output.
The Netlify headers include `nosniff`, clickjacking protection, a restrictive
referrer policy, HSTS, and geolocation permission for the origin. No CSP is
set yet because the project's Supabase, Leaflet, map tiles, and geocoding
origins need a complete allowlist before a restrictive policy can be safely
enforced.

Payment collection, gateways, commissions, and wallets remain unsupported.
The only payment state is the assigned worker's receipt confirmation.

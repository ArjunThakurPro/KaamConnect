# Functional Testing Report — Phase 11

## Automated and local checks

| Test name | Expected result | Actual result | Status | Correction applied |
|---|---|---|---|---|
| Node automated suite (`npm test`) | All isolated unit tests pass | 60 passed, 0 failed | PASS | Added targeted auth redirect, booking-window, availability, location, validation, and duplicate-worker tests |
| Browser JavaScript syntax (`node --check`) | All files parse without syntax errors | All files under `public/js` parsed | PASS | Corrected the auth navigation helper placement before retesting |
| Public-page responsive smoke test | No horizontal overflow at 320, 375, 425, 768, 1024, 1440, and 1920 px | Homepage, login, and registration had no horizontal overflow or uncaught page errors; empty registration showed five field errors | PASS | No correction needed |
| English/Hindi locale JSON parse | Both dictionaries load as valid JSON | Both parsed successfully | PASS | No correction needed |
| Netlify configuration check | Build output, function path, headers, diagnostic exclusion are present | Expected settings verified | PASS | Added production build and headers |
| Static href/src and relative module paths | Local targets resolve to existing files | All inspected static HTML links/assets and relative JS imports resolved | PASS | No correction needed |
| Coordinate database migration execution | Constraints apply without changing live data | Not run; live database changes prohibited | NOT TESTED | Migration includes a preflight and requires manual review |
| Initial auth module unit-test attempt | Auth helper can load in Node | Browser Supabase URL dependency prevented a pure unit import | FIXED AND RETESTED | Extracted redirect resolution to `public/js/auth/navigation.js`; retest passes |
| Initial Netlify check command | Configuration check runs | First check command had PowerShell quoting error | FIXED AND RETESTED | Re-ran with a native PowerShell check; settings verified |

## Functional workflow status

These require a configured Supabase project and isolated test accounts. No
customer, worker, or admin records were created or changed during this phase.

| Test name | Expected result | Actual result | Status | Correction applied |
|---|---|---|---|---|
| Customer registration, email confirmation, login, profile, logout | Auth session and customer role route work; email confirmation behaves as configured | Not exercised against live Supabase | NOT TESTED | Shared input validation and safe role-aware redirects implemented |
| Customer addresses, map/GPS, worker search, filters, favourites | Saved values persist; eligible workers match filters and service radius | Unit coverage exists for coordinate/matching/ranking logic; live persistence not exercised | NOT TESTED | Address save now propagates failures and clears coordinate columns explicitly |
| Customer booking, availability, tracking, cancellation, chat, review, notifications | Trusted RPC and RLS allow only intended actor transitions | Booking-window/availability/payment logic has unit coverage; authenticated flows not run | NOT TESTED | Client rejects past/invalid booking windows; review inputs validated |
| Worker registration, profile, services, areas, hours, holidays, job lifecycle | Worker remains pending until authorized approval; service changes persist | Not exercised against live Supabase | NOT TESTED | Registration/profile validation and image upload error handling improved |
| Worker payment receipt response | `NULL` awaits; `FALSE` means pending; `TRUE` means received; one notification on first pending response | State display/modal unit tests pass; RPC/notification transaction not executed | NOT TESTED | Existing trusted RPC and two-option worker confirmation flow preserved |
| Admin dashboard, approvals, categories, complaints, analytics, audit | Admin-only operations remain restricted by RLS/RPC | Not exercised with an admin account | NOT TESTED | No administrative authorization rule was changed |
| Leaflet/GPS/manual location selection and persisted removal | Map and browser permissions behave correctly; removal survives reload | Leaflet SRI/assets and location matching unit tests pass; GPS/browser permission and live persistence not exercised | NOT TESTED | Address coordinate clearing now writes paired `NULL` values |
| Production build output | Netlify output contains app assets but no diagnostic page/module | Build output verified after running `npm run build` | PASS | Added dependency-free production copy build |

## Required manual run

Use disposable accounts and fixtures in a non-production Supabase project.
Follow the actor/status and role scenarios in
[manual-testing-checklist.md](./manual-testing-checklist.md). Record actual
results; do not treat a unit test as proof of live RLS, Auth, storage, or
Realtime behavior.

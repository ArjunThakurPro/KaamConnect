# Database integration tests

Run these checks only in a disposable local/staging Supabase project. Do not run
them against a live customer database.

## Supabase CLI

```powershell
supabase start
supabase db reset
supabase db push
psql "$env:DATABASE_URL" -f tests/database/invariants.sql
```

If `supabase db reset` does not load repository migrations automatically, run
`supabase/schema.sql` once in the SQL Editor of the local project, then run
the remaining migrations in filename order, including
`supabase/migrations/20261226001600_cash_payments.sql`,
`supabase/migrations/20261227000100_worker_payment_confirmation.sql`,
`supabase/migrations/20261227000200_coordinate_pair_constraints.sql`, and
`supabase/migrations/20261227000300_admin_management.sql`, then
`supabase/seed.sql`.

## Auth/RLS tests

Create two customer users, one worker user, and one admin test user in local Auth.
Call the public RPCs as each authenticated role and verify:

| Test | Expected result |
|---|---|
| New signup profile/role | `profiles` row and only `customer` role created |
| Signup metadata contains `admin: true` | No admin role created |
| Customer reads own profile/address | Allowed |
| Customer reads another profile/address | Denied |
| Worker registers separately | Worker role/profile created |
| Worker reads assigned booking | Allowed |
| Worker reads unassigned booking | Denied |
| Worker changes own verification status | Denied |
| Admin approves verification | Allowed |
| Customer creates overlapping booking | `create_booking` rejects overlap |
| Customer books own worker profile | `create_booking` rejects self-book |
| Address/service mismatch | `create_booking` rejects mismatch |
| Invalid status transition | Trigger/function rejects it |
| Completed booking review, regardless of payment status | Allowed once; second review rejected |
| Review incomplete booking | Rejected |
| Rating 0 or 6 | Rejected |
| Duplicate favourite | Unique constraint rejects |
| Worker/participant message | Allowed; outsider denied |
| Verification and booking image access | Private; participant/admin rules only |
| Direct legacy-finance or booking update | Denied to authenticated client |
| Worker confirms payment for completed assigned booking | Booking status recorded by trusted RPC |
| Worker confirms an incomplete or unassigned booking | Rejected |
| Customer calls worker confirmation RPC | Rejected |
| Worker reports payment pending | `payment_received = false`; customer notified once |
| Duplicate pending response | No duplicate notification |
| Worker later confirms receipt | `payment_received = true`; timestamp recorded |
| Duplicate or reversed received response | Rejected |

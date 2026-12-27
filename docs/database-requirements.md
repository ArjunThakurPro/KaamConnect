# Database Requirements — Phase 11

This is a static comparison of frontend queries with the checked-in Supabase
migrations. It does not connect to or change a live database.

## Migration order

`supabase/schema.sql` contains the core schema through
`20261226001500_overnight_worker_availability.sql`. Apply the later migrations
manually, in filename order:

1. `20261226001600_cash_payments.sql`
2. `20261227000100_worker_payment_confirmation.sql`
3. `20261227000200_coordinate_pair_constraints.sql`
4. `20261227000300_admin_management.sql`

The coordinate migration stops if legacy address or service-area rows contain
partial/out-of-range coordinates. Inspect those rows first; the migration does
not clean or delete user data. Do not execute these migrations as part of this
phase. The admin migration adds admin-only account/review listing RPCs, account
suspension enforcement, and compatibility for the `platform_settings` row.

## Frontend schema contract

| Feature | Tables/views and fields used |
|---|---|
| Identity and roles | `profiles(id, full_name, phone, profile_image, city, state)`, `user_roles(user_id, role)`, `worker_profiles` |
| Discovery | `worker_public_discovery`, `worker_services`, `worker_service_areas`, `service_categories` |
| Availability | `worker_availability(day_of_week, start_time, end_time, is_available)`, `worker_holidays(holiday_date)` |
| Customer address | `addresses(address_line, landmark, city, state, pincode, latitude, longitude, is_default)` |
| Booking | `bookings(booking_number, customer_id, worker_id, service_id, address_id, problem_description, scheduled_start, scheduled_end, estimated_price, final_price, booking_status, payment_received, payment_confirmed_at)` |
| Trust and messaging | `reviews`, `favourites`, `notifications`, `conversations`, `messages`, `complaints`, `worker_verifications` |
| Administration | `admin_audit_logs`, `platform_settings`, `announcement_history`, service/admin views and RPCs |

Important types/checks include UUID foreign keys, `TIMESTAMPTZ` booking times,
integer worker experience/radius, non-negative `NUMERIC` prices, Indian
six-digit PIN codes, booking end after start, rating 1–5, and the declared
booking/verification status checks.

## RPC contracts

| RPC | Frontend arguments | Authorization / purpose |
|---|---|---|
| `register_worker(text, text)` | `p_display_name`, `p_bio` | Authenticated user; creates/updates own worker profile and worker role |
| `create_booking(uuid, uuid, uuid, text, timestamptz, timestamptz)` | worker, service, address, description, start, end | Authenticated customer; validates ownership, future time, worker/service, and overlaps |
| `get_available_slots(uuid, date, integer)` | worker, date, duration minutes | Returns availability only; considers schedule, holidays, and active bookings |
| `change_booking_status(uuid, text, text)` | booking, target status, cancellation reason | Trusted actor/status transition function |
| `submit_review(uuid, smallint, text)` | booking, rating, review text | Completed booking's customer only |
| `kc_worker_payment_response(uuid, boolean)` | booking, received | Assigned worker only; `NULL` is awaiting, `FALSE` pending, `TRUE` received |
| `decide_worker_verification(uuid, text, text)` | worker, decision, reason | Admin-only verification decision |
| `kc_admin_accounts(text, text, integer, integer)` | role, search, limit, offset | Admin-only paged customer/worker list; returns masked email, roles, status, registration date, and total count |
| `kc_admin_reviews(smallint, integer, integer)` | rating, limit, offset | Admin-only paged review list with customer/worker names and moderation status |
| `kc_admin_account_booking_counts(uuid[])` | user IDs | Admin-only counts for delete confirmation; does not expose booking details |

## Status and payment contract

- Booking states: `pending`, `accepted`, `rejected`, `in_progress`, `completed`,
  `cancelled`.
- Worker verification states: `pending`, `submitted`, `approved`, `rejected`.
- Payment state is nullable `bookings.payment_received`; it is not a payment
  transaction or gateway state.
- A pending response inserts one notification only when the prior value is
  `NULL`. Repeated `FALSE` is a no-op. `TRUE` is final and timestamps the
  confirmation.
- Direct client `UPDATE` to bookings and access to historical finance tables
  are revoked by the payment-confirmation migration. Keep these permissions and
  RLS protections intact.

## Storage buckets

| Bucket | Access |
|---|---|
| `avatars` | Public reads; authenticated owner writes to their UID folder; JPEG/PNG/WebP, 2 MiB limit |
| `worker-portfolio` | Public reads; worker-owned writes; JPEG/PNG/WebP, 5 MiB limit |
| `verification-documents` | Private; owner/admin policies; PDF/JPEG/PNG/WebP, 10 MiB limit |
| `booking-images` | Private participant reads and customer/assigned-worker writes; JPEG/PNG/WebP, 5 MiB limit |

## Required permissions

- Preserve RLS on every public application table.
- Public/anonymous reads are limited to active service categories, approved
  worker discovery, public reviews, and public image buckets as declared in
  policies.
- Authenticated table access remains subject to owner/participant/admin
  policies. Admin status must come from trusted `user_roles`/database functions,
  never client metadata.
- Grant authenticated execution for the listed actor-checked RPCs; do not grant
  `kc_worker_payment_response` to `anon`.
- Keep the service-role key out of browser code and static Netlify output.

## Prepared correction

`20261227000200_coordinate_pair_constraints.sql` adds complete-pair and
geographic-range checks to addresses and worker service areas, with a
preflight that fails clearly rather than silently rewriting existing rows.

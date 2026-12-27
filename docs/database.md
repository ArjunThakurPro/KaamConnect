# Kaam Connect Database

## Setup

Option A: run `supabase/schema.sql` once in the Supabase SQL Editor. It is the
ordered, combined executable copy of migrations through
`20261226001500_overnight_worker_availability.sql`. Then apply the later
migrations in filename order, including
`20261226001600_cash_payments.sql` and
`20261227000100_worker_payment_confirmation.sql` and
`20261227000200_coordinate_pair_constraints.sql` and
`20261227000300_admin_management.sql`. The coordinate-pair
migration performs a preflight and stops if existing address or service-area
rows need review; it does not modify existing location data. Do not run the
earlier individual migrations afterward.

Option B: use the Supabase CLI and run the files in
`supabase/migrations/` in filename order. Then run `supabase/seed.sql`.

In Supabase Dashboard: open **Project Settings > API**, copy the Project URL and
publishable key (or legacy anon key), and place only those values in the static
JavaScript config. Never place a service-role key in browser code or Netlify
public variables. Run seed SQL after migrations.

## Tables

| Domain | Tables |
|---|---|
| Identity | `profiles`, `user_roles`, `worker_profiles` |
| Marketplace | `service_categories`, `worker_services`, `worker_service_areas`, `worker_availability`, `worker_holidays` |
| Service execution | `addresses`, `bookings`, `booking_status_history`, `conversations`, `messages` |
| Trust | `reviews`, `favourites`, `worker_verifications`, `complaints` |
| Finance/admin | `payments`, `booking_bills`, `payment_disputes`, `worker_earnings`, `notifications`, `admin_audit_logs` |

## Relationships

```mermaid
erDiagram
  AUTH_USERS ||--|| PROFILES : has
  AUTH_USERS ||--o{ USER_ROLES : has
  AUTH_USERS ||--o| WORKER_PROFILES : registers
  WORKER_PROFILES ||--o{ WORKER_SERVICES : offers
  SERVICE_CATEGORIES ||--o{ WORKER_SERVICES : groups
  AUTH_USERS ||--o{ ADDRESSES : owns
  WORKER_PROFILES ||--o{ WORKER_SERVICE_AREAS : covers
  WORKER_PROFILES ||--o{ WORKER_AVAILABILITY : schedules
  WORKER_PROFILES ||--o{ WORKER_HOLIDAYS : closes
  AUTH_USERS ||--o{ BOOKINGS : customer
  WORKER_PROFILES ||--o{ BOOKINGS : accepts
  WORKER_SERVICES ||--o{ BOOKINGS : selected
  ADDRESSES ||--o{ BOOKINGS : destination
  BOOKINGS ||--o{ BOOKING_STATUS_HISTORY : tracks
  BOOKINGS ||--o{ BOOKING_BILLS : itemizes
  BOOKINGS ||--o{ PAYMENT_DISPUTES : may_dispute
  BOOKINGS ||--o| REVIEWS : reviewed_by
  AUTH_USERS ||--o{ FAVOURITES : saves
  WORKER_PROFILES ||--o{ FAVOURITES : saved
  BOOKINGS ||--o{ PAYMENTS : billed
  BOOKINGS ||--o| WORKER_EARNINGS : settles
  BOOKING_BILLS ||--o{ PAYMENTS : approved_bill
  AUTH_USERS ||--o{ NOTIFICATIONS : receives
  BOOKINGS ||--|| CONVERSATIONS : opens
  CONVERSATIONS ||--o{ MESSAGES : contains
  BOOKINGS ||--o{ COMPLAINTS : may_have
  WORKER_PROFILES ||--o{ WORKER_VERIFICATIONS : submits
  AUTH_USERS ||--o{ ADMIN_AUDIT_LOGS : records
```

Key constraints include unique `(user_id, role)`, unique favourite pairs, one
review per booking, and worker/booking relationships verified by triggers.
Legacy finance tables retain their historical constraints and data but are
inactive in the product; no new earnings or payment records are generated.
Timestamps use `TIMESTAMPTZ`.

Finance tables below are retained for historical compatibility only. They are
not used for current payment processing and are not exposed to browser clients.
New payment status is recorded on the booking; the platform does not collect,
transfer, calculate, or process money.

## Booking flow

Use `public.create_booking(...)` to validate ownership and overlap, and
`public.change_booking_status(...)` for actor-authorized transitions:

The customer picker calls `public.get_available_slots(worker_profiles.id, date,
duration_minutes)`. It builds slots from the worker's configured weekly hours,
excludes holidays and active bookings, and interprets both dates and hours in
`Asia/Kolkata`. Only the worker can read or change their holiday records;
the slot RPC returns times and availability status, not other customers'
booking details.

`pending -> accepted | rejected | cancelled`

`accepted -> in_progress | cancelled`

`in_progress -> completed`

Workers may complete an `in_progress` booking without bill approval. After
completion, only the assigned worker can call
`public.kc_worker_payment_response(...)` to set the nullable
`bookings.payment_received` status. A `NULL` value means the worker has not
responded, `TRUE` means received, and `FALSE` means pending. The trusted RPC
records the confirmation timestamp and sends one customer notification when
payment is first marked pending. Booking status remains independent.
Direct client writes to bookings and historical finance tables are revoked.
Customer cancellation is limited to `pending` or `accepted`.

## Supabase Auth

The `handle_new_auth_user` trigger creates a profile and customer role after signup.
Worker registration must call `public.register_worker(display_name, bio)`.
Admin roles can only be inserted by a trusted SQL operator or backend function.

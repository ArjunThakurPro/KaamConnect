# Database Fixes

## Migration 20261226001200

The integration migration:

- Adds an account-status column if absent.
- Makes audit logs append-only for dashboard users.
- Recreates the public discovery view with `security_invoker=true`.
- Adds indexes for verification, availability, service relationships, booking filters and notifications.
- Adds booking-status notifications.
- Adds review-submission notifications.
- Adds supported tables to Supabase Realtime without duplicating publication membership.

No live SQL was executed.

## Migration 20261226001300

The booking availability migration:

- Adds owner-only `worker_holidays` records and updates the worker availability page to manage them.
- Extends `get_available_slots` with explicit status results while preserving the `p_worker_id`, `p_date`, and `p_duration_minutes` arguments.
- Builds time slots from actual working hours using Asia/Kolkata, with weekday values Sunday `0` through Saturday `6`.
- Excludes holidays, past times, unavailable workers, and overlapping pending/accepted/in-progress bookings.
- Returns only slot times and status; it does not expose customer booking information.

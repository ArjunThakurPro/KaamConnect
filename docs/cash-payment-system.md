# Worker Payment Status

Kaam Connect does not collect, transfer, calculate, or process money. Customers
and workers settle payment directly. The application records only the worker's
response after service completion.

## Worker flow

1. The assigned worker completes the booking through the normal job workflow.
2. A confirmation asks whether the worker has received payment.
3. The worker selects **Yes, Payment Received** or
   **No, Payment Not Received**.
4. The booking stores `payment_received` and, when received,
   `payment_confirmed_at`. A pending response can later be changed to received.
   A received confirmation cannot be duplicated or reversed.
5. The first pending response sends one notification to the customer. The
   customer sees **Awaiting Worker Confirmation**, **Payment Received**, or
   **Payment Pending** in My Bookings. Pending payments also appear on the
   dashboard with the worker name and booking number, and the notification
   bell shows unread notifications. The dashboard refreshes this status when
   the customer returns if Supabase Realtime is not configured. There are no
   customer payment controls.

`bookings.booking_status` is independent of payment status:

- `payment_received = NULL`: awaiting worker confirmation
- `payment_received = TRUE`: worker confirmed receipt
- `payment_received = FALSE`: worker reports payment pending

## Database and security

Apply `supabase/migrations/20261227000100_worker_payment_confirmation.sql`
after the preceding migrations. It adds the two nullable booking fields and
`public.kc_worker_payment_response(p_booking_id, p_received)`.
The trusted RPC locks the booking and verifies that it is completed and belongs
to the authenticated worker. Direct client updates to bookings and access to
legacy finance tables are revoked. Existing finance tables and historical rows
are retained; the migration does not drop them.

The migration is separate SQL and is not run by the website. Review and apply it
to the intended Supabase environment using the project's normal migration
process. See [payment-testing.md](./payment-testing.md) for verification steps.

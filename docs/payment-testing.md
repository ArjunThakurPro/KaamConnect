# Worker Payment Status Testing

Run database checks only against a disposable local Supabase project or an
approved staging project with controlled test records. The application does not
execute migrations automatically.

## Setup

1. Apply the migrations in filename order, including
   `20261227000100_worker_payment_confirmation.sql`.
2. Create controlled customer, worker, and completed-booking records.
3. Run `tests/database/invariants.sql`.
4. Run `npm.cmd test` for the frontend test suite.

## Worker and customer flow

- Complete a booking as its assigned worker and verify the confirmation modal
  offers exactly the two receipt responses in English and Hindi.
- Verify the worker's responses call
  `kc_worker_payment_response` with `p_received: true` or `false`. A `false`
  response is a successful pending status.
- Choose **Yes** and verify `payment_received = true`, a non-null
  `payment_confirmed_at`, and the green **Payment Received** badge.
- Verify the worker cannot confirm receipt again or reverse a received state.
- On another completed booking, choose **No** and verify
  `payment_received = false`, a red **Payment Pending** badge, and one customer
  notification with the exact English and Hindi reminder text. Verify it is
  unread in the customer notification list and bell count, and that the
  dashboard Pending Payments section shows the worker name and booking number.
- Choose **No** again and verify no duplicate notification is created. Then
  confirm receipt and verify the status and timestamp update and the booking
  leaves Pending Payments after the customer returns to the dashboard.
- As the customer, verify My Bookings displays the pending and awaiting
  confirmation states and exposes no payment buttons, forms, or
  payment-method selection.

## Authorization and regression checks

- Verify a worker cannot confirm a booking assigned to another worker, or a
  booking that is not completed.
- Verify a customer cannot call the worker confirmation RPC.
- Verify direct booking updates and access to legacy finance tables are denied
  to authenticated browser clients.
- Verify booking completion and review eligibility do not depend on payment
  status, and existing service prices and booking details remain unchanged.
- Verify historical finance tables and rows remain present.

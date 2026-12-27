# Payment Status Readiness

Kaam Connect has no payment gateway, payment collection, transfers, wallets,
withdrawals, receipts, commissions, or customer payment controls. Customers and
workers settle payments independently.

The only payment-related workflow is a worker recording whether payment was
received after completing a job. Apply
`supabase/migrations/20261227000100_worker_payment_confirmation.sql` after the
preceding migrations before deploying the updated frontend. The application
does not execute migrations or live SQL.

See [cash-payment-system.md](./cash-payment-system.md) for the data/security
contract and [payment-testing.md](./payment-testing.md) for a verification
checklist.

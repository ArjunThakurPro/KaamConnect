# First Admin Setup

No account is promoted automatically. To assign the first admin:

1. Open Supabase Dashboard and select **SQL Editor**.
2. Sign up the intended account through the normal Kaam Connect registration flow.
3. Confirm the account email if email confirmation is enabled.
4. Use this query, replacing the email:

```sql
insert into public.user_roles (user_id, role)
select id, 'admin'
from auth.users
where email = 'owner@example.com'
on conflict (user_id, role) do nothing;
```

5. Sign out and sign in again so the browser session refreshes roles.
6. Open `/pages/admin/dashboard.html`.

Do not use the browser console or frontend code to assign admin roles. The SQL Editor assignment is an owner-controlled bootstrap step.

## Admin data and account actions

The admin customer, worker, and review pages use the `kc_admin_accounts` and
`kc_admin_reviews` database RPCs. The settings page reads and updates the
`public.platform_settings` row whose `id` is `1`.

Apply the project migrations in timestamp order in the Supabase SQL Editor,
including:

- `supabase/migrations/20261226001100_admin_system.sql` (creates
  `platform_settings`, its admin-only RLS policy, and account status support).
- `supabase/migrations/20261227000300_admin_management.sql` (schema
  compatibility and the two admin listing RPCs).
- `supabase/fixes/fix-account-suspension.sql` (admin-only status RPC, account
  status protections, suspended-session restrictions, and audit logging).

Run the account-suspension SQL file manually in Supabase SQL Editor after the
existing migrations. Do not disable existing RLS policies. The RPC requires
an authenticated admin, refuses self-changes and admin targets, and records
each actual status transition in `admin_audit_logs`. Suspended users retain
their data but cannot access protected features, including through sessions
that were already active. Reactivation restores access without deleting or
recreating the account. The prior admin UI depended on a Netlify Function route;
the local static server does not execute Netlify Functions, which caused its
account-status request to return 501. Status changes now use Supabase RPC
directly. No Supabase service-role key is used by the frontend.

### Local validation

Run `npm test` and `npm run build` for local tests and static build checks.
Exercise suspension and reactivation against a local or isolated Supabase
project with synthetic admin/customer/worker accounts; do not test against
production or a project containing real accounts.

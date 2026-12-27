# Authentication

Kaam Connect uses Supabase Auth and the existing publishable browser configuration.

## Public flows

- Customer and worker accounts are created through `supabase.auth.signUp()`.
- Supabase's database trigger creates the `profiles` row and assigns the `customer` role.
- Public registration cannot assign the `admin` role.
- Login retrieves roles from `public.user_roles`; frontend role values are never trusted.
- Worker registration calls the existing `public.register_worker(text,text)` RPC, then creates its service and service-area records.
- Worker verification remains `pending`; only a trusted administrator or verification workflow may approve it.

## Required Supabase settings

In Supabase Authentication URL Configuration:

1. Add the local development origin and the approved production origin to **Site URL / Redirect URLs**.
2. For local development, allow `http://127.0.0.1:5500/**` as a redirect URL.
3. Enable email confirmation if the project should require it.
4. Keep the existing email templates or configure the callback origin explicitly.

No service-role key or secret key is used by browser files.

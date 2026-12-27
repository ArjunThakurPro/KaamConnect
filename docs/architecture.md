# Architecture

Kaam Connect is a static, multi-page frontend hosted from `public/`, with Supabase
planned as the managed PostgreSQL, Auth, and Storage platform. Browser code is
organized by responsibility (auth, services, components, and utilities) and uses
native ES modules. Netlify Functions and Supabase Edge Functions are reserved for
trusted server-side operations.

The customer, worker, and admin page directories separate user experiences, not
security boundaries. Every privileged action must be authorized by PostgreSQL
Row Level Security or a trusted backend function. Admin access is granted by
operators and cannot be selected during public registration.

## Phase 2 system flow

```mermaid
flowchart TD
    A[Kaam Connect] --> B[Customer]
    A --> C[Worker]
    A --> D[Admin]
    B --> E[Supabase Auth]
    C --> E
    D --> E
    E --> F[Database and RLS]
    F --> G[Bookings]
    F --> H[Services]
    F --> I[Reviews]
    F --> J[Booking payment status]
    F --> K[Notifications]
    E --> L[Supabase Storage]
```

Customers, workers, and admins authenticate through the same Supabase Auth
boundary. PostgreSQL RLS and secure functions control access to bookings,
services, reviews, booking payment status, notifications, and other database
records. Historical finance tables are not used by the application. Storage
policies separately control public avatars and portfolio files versus private
verification documents and booking images.

## Major directories

- `public/`: deployable HTML, CSS, JavaScript, and static assets.
- `netlify/functions/`: trusted Netlify serverless function entry points.
- `supabase/`: database schema, migrations, policies, seed data, and Edge Functions.
- `tools/`: local Python development tools and Java utilities.
- `tests/`: frontend, database-policy, and integration test locations.
- `docs/`: architecture, product, security, database, and deployment guidance.

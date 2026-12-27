# Security baseline

- Never put Supabase service-role keys, database passwords, or other secrets in
  `public/`, browser JavaScript, Git, or client-visible build output.
- A Supabase publishable/anon key is designed to be public; it is safe only when
  database and Storage policies enforce least privilege. The frontend config
  contains placeholders and is not connected to Supabase yet.
- Enforce authorization in PostgreSQL RLS and trusted backend functions. A
  client-side guard is only a navigation convenience and is not authorization.
- Enable RLS on all tables containing user data and use `auth.uid()` ownership
  checks. Test both allowed and denied access cases.
- Do not let public registration or editable user metadata assign the admin
  role. Admin grants and revocations are operator-controlled.
- Validate input and verify identity/authorization again in trusted functions.
- Keep identity documents and private contact data in restricted tables/buckets;
  expose only approved worker profile fields publicly.
- Store real secrets only in local ignored environment files or deployment
  provider secret settings. Rotate any credential that is accidentally exposed.
- Review dependency, privacy, and legal requirements before launch.

## Role permission matrix

| Capability | Customer | Worker | Admin |
|---|---:|---:|---:|
| Manage own profile | Yes | Yes | Yes |
| Manage own addresses | Yes | Yes | No |
| Discover approved workers/categories | Yes | Yes | Yes |
| Register as worker | Yes | Already worker | Operator-only |
| Manage worker profile/services/availability | No | Own only | Authorized admin only |
| Create booking | Own only | Own customer account | Via approved function/admin policy |
| Accept/reject booking | No | Assigned only | Authorized |
| Cancel eligible booking | Own only | Not via customer endpoint | Authorized |
| Submit review | Completed own booking | No | No |
| Manage favourites | Own only | Own customer account | No |
| Upload verification documents | No | Own only | Review/download |
| Approve verification | No | Never own | Yes |
| Manage categories/complaints/audit | No | No | Yes |
| Confirm payment status for completed booking | No | Assigned only | No |

## Sensitive data boundaries

- `profiles.phone`, addresses, historical finance records, verification documents,
  booking images, private conversations, and complaint details are not public.
- Public discovery is exposed through `worker_public_discovery` and public
  category/approved-worker tables/policies.
- Verification and booking buckets are private. Object names use authenticated
  user or booking identifiers as ownership boundaries.
- Supabase role assignment is not accepted from signup metadata. The signup
  trigger sets only `customer`; worker registration uses a secure function.
  Admin assignment must be performed through a trusted operator/backend path.

## Storage limits

| Bucket | Visibility | Maximum size | MIME types |
|---|---|---:|---|
| `avatars` | Public | 2 MB | JPEG, PNG, WebP |
| `worker-portfolio` | Public | 5 MB | JPEG, PNG, WebP |
| `verification-documents` | Private | 10 MB | PDF, JPEG, PNG, WebP |
| `booking-images` | Private | 5 MB | JPEG, PNG, WebP |

Storage policies restrict uploads by authenticated ownership and, for private
verification/booking objects, restrict reads to the owner/admin or booking
participants.


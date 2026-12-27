-- Core identity
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  phone text,
  profile_image text,
  city text,
  state text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_phone_india_check
    check (phone is null or phone ~ '^(\\+91[- ]?)?[6-9][0-9]{9}$')
);

create table if not exists public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('customer','worker','admin')),
  created_at timestamptz not null default now(),
  unique (user_id, role)
);

create table if not exists public.worker_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  display_name text not null,
  bio text,
  experience_years integer not null default 0 check (experience_years >= 0),
  hourly_rate numeric(12,2) check (hourly_rate is null or hourly_rate >= 0),
  visiting_charge numeric(12,2) not null default 0 check (visiting_charge >= 0),
  service_radius_km integer not null default 10 check (service_radius_km >= 1),
  availability_status text not null default 'offline'
    check (availability_status in ('available','busy','offline')),
  verification_status text not null default 'pending'
    check (verification_status in ('pending','submitted','approved','rejected')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.service_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  description text,
  icon text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.worker_services (
  id uuid primary key default gen_random_uuid(),
  worker_id uuid not null references public.worker_profiles(id) on delete cascade,
  category_id uuid not null references public.service_categories(id) on delete restrict,
  price numeric(12,2) not null check (price >= 0),
  description text,
  created_at timestamptz not null default now(),
  unique (worker_id, category_id)
);

create table if not exists public.addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  address_line text not null,
  landmark text,
  city text not null,
  state text not null,
  pincode text not null
    constraint addresses_pincode_check check (pincode ~ '^[1-9][0-9]{5}$'),
  latitude numeric(9,6),
  longitude numeric(9,6),
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  constraint addresses_latitude_check check (latitude is null or latitude between -90 and 90),
  constraint addresses_longitude_check check (longitude is null or longitude between -180 and 180)
);

create table if not exists public.worker_service_areas (
  id uuid primary key default gen_random_uuid(),
  worker_id uuid not null references public.worker_profiles(id) on delete cascade,
  city text not null,
  locality text,
  pincode text constraint worker_service_areas_pincode_check
    check (pincode is null or pincode ~ '^[1-9][0-9]{5}$'),
  latitude numeric(9,6),
  longitude numeric(9,6)
);

create table if not exists public.worker_availability (
  id uuid primary key default gen_random_uuid(),
  worker_id uuid not null references public.worker_profiles(id) on delete cascade,
  day_of_week smallint not null check (day_of_week between 0 and 6),
  start_time time not null,
  end_time time not null,
  is_available boolean not null default true,
  constraint worker_availability_time_check check (start_time < end_time),
  unique (worker_id, day_of_week, start_time, end_time)
);

create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),
  booking_number text not null unique,
  customer_id uuid not null references auth.users(id) on delete restrict,
  worker_id uuid not null references public.worker_profiles(id) on delete restrict,
  service_id uuid not null references public.worker_services(id) on delete restrict,
  address_id uuid not null references public.addresses(id) on delete restrict,
  problem_description text,
  scheduled_start timestamptz not null,
  scheduled_end timestamptz not null,
  estimated_price numeric(12,2) check (estimated_price is null or estimated_price >= 0),
  final_price numeric(12,2) check (final_price is null or final_price >= 0),
  booking_status text not null default 'pending'
    check (booking_status in ('pending','accepted','rejected','in_progress','completed','cancelled')),
  cancellation_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint bookings_schedule_check check (scheduled_start < scheduled_end)
);

create table if not exists public.booking_status_history (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete cascade,
  previous_status text,
  new_status text not null,
  changed_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null unique references public.bookings(id) on delete cascade,
  customer_id uuid not null references auth.users(id) on delete cascade,
  worker_id uuid not null references public.worker_profiles(id) on delete cascade,
  rating smallint not null check (rating between 1 and 5),
  review_text text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.favourites (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references auth.users(id) on delete cascade,
  worker_id uuid not null references public.worker_profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (customer_id, worker_id)
);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete restrict,
  amount numeric(12,2) not null check (amount >= 0),
  currency text not null default 'INR',
  payment_method text,
  payment_status text not null default 'pending'
    check (payment_status in ('pending','authorized','paid','failed','refunded','cancelled')),
  transaction_reference text,
  created_at timestamptz not null default now(),
  unique (booking_id, transaction_reference)
);

create table if not exists public.worker_earnings (
  id uuid primary key default gen_random_uuid(),
  worker_id uuid not null references public.worker_profiles(id) on delete restrict,
  booking_id uuid not null unique references public.bookings(id) on delete restrict,
  total_amount numeric(12,2) not null check (total_amount >= 0),
  platform_commission numeric(12,2) not null check (platform_commission >= 0),
  net_amount numeric(12,2) not null check (net_amount >= 0),
  payout_status text not null default 'pending'
    check (payout_status in ('pending','processing','paid','on_hold','cancelled')),
  created_at timestamptz not null default now()
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  message text not null,
  type text not null default 'system',
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null unique references public.bookings(id) on delete cascade,
  customer_id uuid not null references auth.users(id) on delete cascade,
  worker_id uuid not null references public.worker_profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  message text not null,
  created_at timestamptz not null default now(),
  read_at timestamptz
);

create table if not exists public.complaints (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid references public.bookings(id) on delete set null,
  raised_by uuid not null references auth.users(id) on delete cascade,
  subject text not null,
  description text not null,
  status text not null default 'open'
    check (status in ('open','investigating','resolved','closed')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

create table if not exists public.worker_verifications (
  id uuid primary key default gen_random_uuid(),
  worker_id uuid not null references public.worker_profiles(id) on delete cascade,
  document_type text not null,
  private_storage_path text not null,
  verification_status text not null default 'pending'
    check (verification_status in ('pending','submitted','approved','rejected')),
  rejection_reason text,
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.admin_audit_logs (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid not null references auth.users(id) on delete restrict,
  action text not null,
  target_type text not null,
  target_id uuid,
  created_at timestamptz not null default now()
);

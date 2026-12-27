insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('avatars','avatars',true,2097152,array['image/jpeg','image/png','image/webp']),
  ('worker-portfolio','worker-portfolio',true,5242880,array['image/jpeg','image/png','image/webp']),
  ('verification-documents','verification-documents',false,10485760,
   array['application/pdf','image/jpeg','image/png','image/webp']),
  ('booking-images','booking-images',false,5242880,array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Public avatar reads
create policy storage_avatars_public_read on storage.objects for select
to anon, authenticated
using (bucket_id = 'avatars');

-- Avatar owner writes: objects must be under <auth.uid()>/...
create policy storage_avatars_owner_insert on storage.objects for insert
to authenticated
with check (
  bucket_id = 'avatars'
  and (storage.foldername(name))[1] = auth.uid()::text
);
create policy storage_avatars_owner_update on storage.objects for update
to authenticated
using (
  bucket_id = 'avatars'
  and (storage.foldername(name))[1] = auth.uid()::text
)
with check (
  bucket_id = 'avatars'
  and (storage.foldername(name))[1] = auth.uid()::text
);
create policy storage_avatars_owner_delete on storage.objects for delete
to authenticated
using (
  bucket_id = 'avatars'
  and (storage.foldername(name))[1] = auth.uid()::text
);

-- Public worker portfolio reads
create policy storage_portfolio_public_read on storage.objects for select
to anon, authenticated
using (bucket_id = 'worker-portfolio');
create policy storage_portfolio_worker_insert on storage.objects for insert
to authenticated
with check (
  bucket_id = 'worker-portfolio'
  and (storage.foldername(name))[1] = auth.uid()::text
  and exists (
    select 1 from public.worker_profiles wp
    where wp.user_id = auth.uid()
  )
);
create policy storage_portfolio_worker_update on storage.objects for update
to authenticated
using (
  bucket_id = 'worker-portfolio'
  and (storage.foldername(name))[1] = auth.uid()::text
)
with check (
  bucket_id = 'worker-portfolio'
  and (storage.foldername(name))[1] = auth.uid()::text
);
create policy storage_portfolio_worker_delete on storage.objects for delete
to authenticated
using (
  bucket_id = 'worker-portfolio'
  and (storage.foldername(name))[1] = auth.uid()::text
);

-- Verification documents: owner upload/read, admin read
create policy storage_verification_owner_insert on storage.objects for insert
to authenticated
with check (
  bucket_id = 'verification-documents'
  and (storage.foldername(name))[1] = auth.uid()::text
);
create policy storage_verification_owner_select on storage.objects for select
to authenticated
using (
  bucket_id = 'verification-documents'
  and (
    (storage.foldername(name))[1] = auth.uid()::text
    or public.is_admin()
  )
);
create policy storage_verification_owner_update on storage.objects for update
to authenticated
using (
  bucket_id = 'verification-documents'
  and (
    (storage.foldername(name))[1] = auth.uid()::text
    or public.is_admin()
  )
)
with check (
  bucket_id = 'verification-documents'
  and (
    (storage.foldername(name))[1] = auth.uid()::text
    or public.is_admin()
  )
);
create policy storage_verification_owner_delete on storage.objects for delete
to authenticated
using (
  bucket_id = 'verification-documents'
  and (storage.foldername(name))[1] = auth.uid()::text
);

-- Booking images: customer/assigned worker/admin reads
create policy storage_booking_images_participant_select on storage.objects for select
to authenticated
using (
  bucket_id = 'booking-images'
  and exists (
    select 1
    from public.bookings b
    join public.worker_profiles wp on wp.id = b.worker_id
    where b.id::text = (storage.foldername(name))[1]
      and (b.customer_id = auth.uid() or wp.user_id = auth.uid() or public.is_admin())
  )
);
create policy storage_booking_images_customer_insert on storage.objects for insert
to authenticated
with check (
  bucket_id = 'booking-images'
  and exists (
    select 1 from public.bookings b
    where b.id::text = (storage.foldername(name))[1]
      and b.customer_id = auth.uid()
  )
);
create policy storage_booking_images_worker_insert on storage.objects for insert
to authenticated
with check (
  bucket_id = 'booking-images'
  and exists (
    select 1
    from public.bookings b
    join public.worker_profiles wp on wp.id = b.worker_id
    where b.id::text = (storage.foldername(name))[1]
      and wp.user_id = auth.uid()
  )
);
create policy storage_booking_images_delete on storage.objects for delete
to authenticated
using (
  bucket_id = 'booking-images'
  and exists (
    select 1
    from public.bookings b
    join public.worker_profiles wp on wp.id = b.worker_id
    where b.id::text = (storage.foldername(name))[1]
      and (b.customer_id = auth.uid() or wp.user_id = auth.uid() or public.is_admin())
  )
);

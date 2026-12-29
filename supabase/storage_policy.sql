-- ============================================================================
-- HEE SUN — Supabase Storage Bucket & RLS for Product Images / Videos
-- Run this in Supabase Dashboard -> SQL Editor.
-- ============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'product-media',
  'product-media',
  true,
  26214400, -- 25 MB
  array['image/png', 'image/jpeg', 'image/webp', 'video/mp4']
)
on conflict (id) do update
set public = true,
    file_size_limit = 26214400,
    allowed_mime_types = array['image/png', 'image/jpeg', 'image/webp', 'video/mp4'];

-- Public read access for product images & videos
drop policy if exists "Public can view product media" on storage.objects;
create policy "Public can view product media"
  on storage.objects
  for select
  to anon, authenticated
  using (bucket_id = 'product-media');

-- Admin-only upload / update / delete
drop policy if exists "Admin can upload product media" on storage.objects;
create policy "Admin can upload product media"
  on storage.objects
  for insert
  to authenticated
  with check (bucket_id = 'product-media' and public.is_admin());

drop policy if exists "Admin can update product media" on storage.objects;
create policy "Admin can update product media"
  on storage.objects
  for update
  to authenticated
  using (bucket_id = 'product-media' and public.is_admin());

drop policy if exists "Admin can delete product media" on storage.objects;
create policy "Admin can delete product media"
  on storage.objects
  for delete
  to authenticated
  using (bucket_id = 'product-media' and public.is_admin());

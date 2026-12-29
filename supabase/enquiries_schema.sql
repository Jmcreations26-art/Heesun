-- ============================================================================
-- HEE SUN — Customer Enquiries Table & RLS
-- Run this in Supabase Dashboard -> SQL Editor.
-- ============================================================================

create table if not exists public.enquiries (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) >= 2),
  phone text not null check (char_length(trim(phone)) >= 7),
  email text not null check (position('@' in email) > 1),
  message text not null check (char_length(trim(message)) >= 10),
  status text not null default 'new' check (status in ('new', 'contacted', 'resolved')),
  created_at timestamptz not null default now()
);

create index if not exists idx_enquiries_created_at on public.enquiries (created_at desc);

alter table public.enquiries enable row level security;
revoke all on public.enquiries from anon, authenticated;
grant insert on public.enquiries to anon, authenticated;
grant select, update on public.enquiries to authenticated;

drop policy if exists "Public can submit enquiry" on public.enquiries;
create policy "Public can submit enquiry"
  on public.enquiries
  for insert
  to anon, authenticated
  with check (true);

drop policy if exists "Admin can view and update enquiries" on public.enquiries;
create policy "Admin can view and update enquiries"
  on public.enquiries
  for select
  to authenticated
  using (public.is_admin());

drop policy if exists "Admin can update enquiry status" on public.enquiries;
create policy "Admin can update enquiry status"
  on public.enquiries
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

do $$
begin
  alter publication supabase_realtime add table public.enquiries;
exception when duplicate_object then null;
end $$;

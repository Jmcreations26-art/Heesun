-- ============================================================================
-- HEE SUN — Supabase E-Commerce Schema (Phase 1)
-- Run this script in the Supabase Dashboard -> SQL Editor.
-- ============================================================================

-- 1. Products table
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  variant text not null,
  price integer not null check (price >= 0),
  stock integer not null default 100 check (stock >= 0),
  image_url text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint products_name_variant_unique unique (name, variant)
);

-- 2. Per-user Cart Items table
create table if not exists public.cart_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  quantity integer not null default 1 check (quantity > 0),
  created_at timestamptz not null default now(),
  constraint cart_items_user_product_unique unique (user_id, product_id)
);

create index if not exists idx_cart_items_user_id on public.cart_items(user_id);

-- 3. Enable Row Level Security (mandatory on all tables)
alter table public.products enable row level security;
alter table public.cart_items enable row level security;

-- 4. Least-privilege table grants
revoke all on public.products from anon, authenticated;
grant select on public.products to anon, authenticated;

revoke all on public.cart_items from anon, authenticated;
grant select, insert, update, delete on public.cart_items to authenticated;

-- 5. RLS Policies for products (public read of active products; writes restricted to service_role)
drop policy if exists "Public can read active products" on public.products;
create policy "Public can read active products"
  on public.products
  for select
  to anon, authenticated
  using (active = true);

-- 6. RLS Policies for cart_items (strictly scoped to auth.uid() = user_id)
drop policy if exists "Users can view their own cart items" on public.cart_items;
create policy "Users can view their own cart items"
  on public.cart_items
  for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can insert their own cart items" on public.cart_items;
create policy "Users can insert their own cart items"
  on public.cart_items
  for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users can update their own cart items" on public.cart_items;
create policy "Users can update their own cart items"
  on public.cart_items
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete their own cart items" on public.cart_items;
create policy "Users can delete their own cart items"
  on public.cart_items
  for delete
  to authenticated
  using (auth.uid() = user_id);

-- 7. Seed initial HEE SUN products (idempotent)
insert into public.products (name, variant, price, stock, image_url, active)
values
  ('Heesun Herbal Hair-oil', '200 ml', 500, 100, 'assets/hair-oil.png', true),
  ('Heesun Herbal Hair-oil', '100 ml', 250, 100, 'assets/hair-oil.png', true),
  ('Shampoo', '200 ml', 500, 100, 'assets/shampoo.png', true),
  ('Shikakai powder', '60 g', 90, 100, 'assets/shikakai-powder.png', true)
on conflict (name, variant) do nothing;
  
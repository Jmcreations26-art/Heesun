-- ============================================================================
-- HEE SUN — Real-Time Admin, Discounts, Costing & Order Management Schema
-- Run this in Supabase Dashboard -> SQL Editor (after schema.sql & orders_schema.sql).
-- ============================================================================

-- 1. Profiles table for RBAC (roles stored in DB, never trusted from client)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  role text not null default 'customer' check (role in ('customer', 'admin')),
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and role = 'admin'
  );
$$;

drop policy if exists "Users can view their own profile" on public.profiles;
create policy "Users can view their own profile"
  on public.profiles
  for select
  to authenticated
  using (auth.uid() = id);

-- 2. Add discount columns to public.products
alter table public.products
  add column if not exists discount_type text not null default 'none',
  add column if not exists discount_value integer not null default 0;

alter table public.products drop constraint if exists products_discount_type_check;
alter table public.products add constraint products_discount_type_check
  check (discount_type in ('none', 'percent', 'flat'));

alter table public.products drop constraint if exists products_discount_value_check;
alter table public.products add constraint products_discount_value_check
  check (discount_value >= 0 and (discount_type <> 'percent' or discount_value <= 100));

-- 3. Private admin-only costing table (never readable by anon/customers)
create table if not exists public.product_costs (
  product_id uuid primary key references public.products(id) on delete cascade,
  cost_price integer not null default 0 check (cost_price >= 0),
  packaging_cost integer not null default 0 check (packaging_cost >= 0),
  updated_at timestamptz not null default now()
);

alter table public.product_costs enable row level security;
revoke all on public.product_costs from anon, authenticated;
grant select, insert, update, delete on public.product_costs to authenticated;

drop policy if exists "Admin only product costs" on public.product_costs;
create policy "Admin only product costs"
  on public.product_costs
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- 4. Update products grants & RLS so Admin can manage all products
grant select, insert, update, delete on public.products to authenticated;

drop policy if exists "Admin can manage all products" on public.products;
create policy "Admin can manage all products"
  on public.products
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- 5. Update orders status options & Admin RLS policies
alter table public.orders drop constraint if exists orders_order_status_check;
alter table public.orders add constraint orders_order_status_check
  check (order_status in ('placed', 'awaiting_payment', 'confirmed', 'shipped', 'delivered', 'cancelled'));

grant select, update on public.orders to authenticated;

drop policy if exists "Admin can view all orders" on public.orders;
create policy "Admin can view all orders"
  on public.orders
  for select
  to authenticated
  using (public.is_admin());

drop policy if exists "Admin can update order status" on public.orders;
create policy "Admin can update order status"
  on public.orders
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Admin can view all order items" on public.order_items;
create policy "Admin can view all order items"
  on public.order_items
  for select
  to authenticated
  using (public.is_admin());

-- 6. Update place_heesun_order RPC to apply server-side discounts atomically
create or replace function public.place_heesun_order(
  p_full_name text,
  p_email text,
  p_phone text,
  p_pincode text,
  p_delivery_address text,
  p_payment_method text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_subtotal integer := 0;
  v_delivery integer := 0;
  v_total integer := 0;
  v_order_id uuid;
  v_order_number text;
  v_item_count integer := 0;
  v_unit_price integer := 0;
  v_row record;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  if p_payment_method not in ('cod', 'online') then
    raise exception 'Invalid payment method';
  end if;

  if char_length(trim(coalesce(p_full_name, ''))) < 2 then
    raise exception 'Full name is required';
  end if;

  if coalesce(p_pincode, '') !~ '^[0-9]{6}$' then
    raise exception 'Valid 6-digit pincode is required';
  end if;

  if char_length(trim(coalesce(p_delivery_address, ''))) < 8 then
    raise exception 'Delivery address is required';
  end if;

  for v_row in
    select ci.id as cart_id, ci.quantity, p.id as product_id, p.name, p.variant,
           p.price, p.discount_type, p.discount_value, p.stock, p.active
    from public.cart_items ci
    join public.products p on p.id = ci.product_id
    where ci.user_id = v_user_id
    for update of p
  loop
    if not v_row.active then
      raise exception 'Product % is currently unavailable', v_row.name;
    end if;
    if v_row.stock < v_row.quantity then
      raise exception 'Insufficient stock for % (%)', v_row.name, v_row.variant;
    end if;

    v_unit_price := case
      when v_row.discount_type = 'percent' then greatest(0, round(v_row.price * (100 - v_row.discount_value) / 100.0)::integer)
      when v_row.discount_type = 'flat' then greatest(0, v_row.price - v_row.discount_value)
      else v_row.price
    end;

    v_subtotal := v_subtotal + (v_unit_price * v_row.quantity);
    v_item_count := v_item_count + 1;
  end loop;

  if v_item_count = 0 then
    raise exception 'Your cart is empty';
  end if;

  v_delivery := 0;
  v_total := v_subtotal + v_delivery;
  v_order_number := 'HS-' || to_char(now(), 'YYYYMMDD') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));

  insert into public.orders (
    order_number, user_id, full_name, email, phone, pincode, delivery_address,
    payment_method, payment_status, order_status, subtotal, delivery_charge, total_amount
  ) values (
    v_order_number,
    v_user_id,
    trim(p_full_name),
    trim(p_email),
    trim(p_phone),
    trim(p_pincode),
    trim(p_delivery_address),
    p_payment_method,
    'pending',
    case when p_payment_method = 'cod' then 'placed' else 'awaiting_payment' end,
    v_subtotal,
    v_delivery,
    v_total
  )
  returning id into v_order_id;

  insert into public.order_items (order_id, product_id, product_name, product_variant, unit_price, quantity, line_total)
  select
    v_order_id,
    p.id,
    p.name,
    p.variant,
    case
      when p.discount_type = 'percent' then greatest(0, round(p.price * (100 - p.discount_value) / 100.0)::integer)
      when p.discount_type = 'flat' then greatest(0, p.price - p.discount_value)
      else p.price
    end,
    ci.quantity,
    (
      case
        when p.discount_type = 'percent' then greatest(0, round(p.price * (100 - p.discount_value) / 100.0)::integer)
        when p.discount_type = 'flat' then greatest(0, p.price - p.discount_value)
        else p.price
      end
    ) * ci.quantity
  from public.cart_items ci
  join public.products p on p.id = ci.product_id
  where ci.user_id = v_user_id;

  update public.products p
  set stock = p.stock - ci.quantity
  from public.cart_items ci
  where ci.product_id = p.id
    and ci.user_id = v_user_id;

  if p_payment_method = 'cod' then
    delete from public.cart_items where user_id = v_user_id;
  end if;

  return jsonb_build_object(
    'order_id', v_order_id,
    'order_number', v_order_number,
    'subtotal', v_subtotal,
    'delivery_charge', v_delivery,
    'total_amount', v_total,
    'payment_method', p_payment_method,
    'order_status', case when p_payment_method = 'cod' then 'placed' else 'awaiting_payment' end
  );
end;
$$;

-- 7. Enable Supabase Realtime for products & orders
do $$
begin
  alter publication supabase_realtime add table public.products;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.orders;
exception when duplicate_object then null;
end $$;

-- 8. PROMOTE YOUR ADMIN USER (run after creating the user in Authentication -> Users):
-- insert into public.profiles (id, email, role)
-- select id, email, 'admin' from auth.users where email = 'admin@heesun.in'
-- on conflict (id) do update set role = 'admin';

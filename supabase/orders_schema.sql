-- ============================================================================
-- HEE SUN — Orders, Order Items & Atomic Server-Side Order Placement
-- Run this in Supabase Dashboard -> SQL Editor (after supabase/schema.sql).
-- ============================================================================

-- 1. Orders table
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique,
  user_id uuid not null references auth.users(id) on delete restrict,
  full_name text not null check (char_length(trim(full_name)) >= 2),
  email text not null check (position('@' in email) > 1),
  phone text not null check (char_length(trim(phone)) >= 7),
  pincode text not null check (pincode ~ '^[0-9]{6}$'),
  delivery_address text not null check (char_length(trim(delivery_address)) >= 8),
  payment_method text not null check (payment_method in ('cod', 'online')),
  payment_status text not null default 'pending' check (payment_status in ('pending', 'paid', 'failed')),
  order_status text not null default 'placed' check (order_status in ('placed', 'awaiting_payment', 'confirmed', 'cancelled')),
  subtotal integer not null check (subtotal >= 0),
  delivery_charge integer not null default 0 check (delivery_charge >= 0),
  total_amount integer not null check (total_amount >= 0),
  created_at timestamptz not null default now()
);

-- 2. Order Items table (stores snapshot of authoritative server price at purchase)
create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete restrict,
  product_name text not null,
  product_variant text not null,
  unit_price integer not null check (unit_price >= 0),
  quantity integer not null check (quantity > 0),
  line_total integer not null check (line_total >= 0)
);

create index if not exists idx_orders_user_id on public.orders(user_id);
create index if not exists idx_order_items_order_id on public.order_items(order_id);

-- 3. Enable RLS (mandatory)
alter table public.orders enable row level security;
alter table public.order_items enable row level security;

revoke all on public.orders from anon, authenticated;
grant select on public.orders to authenticated;

revoke all on public.order_items from anon, authenticated;
grant select on public.order_items to authenticated;

-- Users can only view their own orders & items; creation happens via RPC only.
drop policy if exists "Users can view their own orders" on public.orders;
create policy "Users can view their own orders"
  on public.orders
  for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can view their own order items" on public.order_items;
create policy "Users can view their own order items"
  on public.order_items
  for select
  to authenticated
  using (
    exists (
      select 1 from public.orders o
      where o.id = order_items.order_id
        and o.user_id = auth.uid()
    )
  );

-- 4. Atomic Server-Side Order Placement RPC (recomputes all prices from DB)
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

  -- Lock cart rows + product rows and compute authoritative subtotal
  for v_row in
    select ci.id as cart_id, ci.quantity, p.id as product_id, p.name, p.variant, p.price, p.stock, p.active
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
    v_subtotal := v_subtotal + (v_row.price * v_row.quantity);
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

  -- Snapshot order items & decrement stock
  insert into public.order_items (order_id, product_id, product_name, product_variant, unit_price, quantity, line_total)
  select v_order_id, p.id, p.name, p.variant, p.price, ci.quantity, (p.price * ci.quantity)
  from public.cart_items ci
  join public.products p on p.id = ci.product_id
  where ci.user_id = v_user_id;

  update public.products p
  set stock = p.stock - ci.quantity
  from public.cart_items ci
  where ci.product_id = p.id
    and ci.user_id = v_user_id;

  -- Clear user's cart on COD placement (for online, clear after gateway verify or keep until verified)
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

revoke all on function public.place_heesun_order(text, text, text, text, text, text) from public;
grant execute on function public.place_heesun_order(text, text, text, text, text, text) to authenticated;

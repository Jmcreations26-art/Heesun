-- ============================================================================
-- HEE SUN — Production Hardening: Idempotency Key (F-02) & DB Indexes (F-05)
-- Run this in Supabase Dashboard -> SQL Editor.
-- ============================================================================

-- 1. F-05: Secondary indexes for orders, stock_movements, and funnel events
create index if not exists idx_orders_created_at_desc
  on public.orders (created_at desc);

create index if not exists idx_orders_status_created
  on public.orders (order_status, created_at desc);

create index if not exists idx_stock_movements_prod_created
  on public.stock_movements (product_id, created_at desc);

create index if not exists idx_events_type_created
  on public.events (event_type, created_at desc);

-- 2. F-02: Idempotency key & payment gateway columns on orders
alter table public.orders
  add column if not exists idempotency_key text,
  add column if not exists payment_gateway text,
  add column if not exists payment_ref text;

create unique index if not exists idx_orders_user_idempotency
  on public.orders (user_id, idempotency_key)
  where idempotency_key is not null;

-- 3. Update place_heesun_order RPC to support idempotency_key
create or replace function public.place_heesun_order(
  p_full_name text,
  p_email text,
  p_phone text,
  p_pincode text,
  p_delivery_address text,
  p_payment_method text,
  p_idempotency_key text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_existing public.orders%rowtype;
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

  -- Return existing order immediately if the same idempotency_key was already processed
  if p_idempotency_key is not null and length(trim(p_idempotency_key)) > 0 then
    select * into v_existing
    from public.orders
    where user_id = v_user_id
      and idempotency_key = trim(p_idempotency_key)
    limit 1;

    if found then
      return jsonb_build_object(
        'order_id', v_existing.id,
        'order_number', v_existing.order_number,
        'subtotal', v_existing.subtotal,
        'delivery_charge', v_existing.delivery_charge,
        'total_amount', v_existing.total_amount,
        'payment_method', v_existing.payment_method,
        'order_status', v_existing.order_status,
        'deduplicated', true
      );
    end if;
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
    payment_method, payment_status, order_status, subtotal, delivery_charge, total_amount, idempotency_key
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
    v_total,
    nullif(trim(coalesce(p_idempotency_key, '')), '')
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

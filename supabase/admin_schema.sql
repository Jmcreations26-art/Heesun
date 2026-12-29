-- ============================================================================
-- HEE SUN — Production Admin Schema, Append-Only Logs & Triggers (Phase 1)
-- Run this in Supabase Dashboard -> SQL Editor (after schema.sql, orders_schema.sql,
-- and admin_realtime_schema.sql).
-- ============================================================================

-- 1. Extend existing tables non-destructively
alter table public.profiles
  add column if not exists name text,
  add column if not exists last_login_at timestamptz;

alter table public.products
  add column if not exists slug text,
  add column if not exists category text not null default 'Herbal Haircare',
  add column if not exists seo_title text,
  add column if not exists seo_description text;

create unique index if not exists idx_products_slug_unique
  on public.products(slug)
  where slug is not null;

alter table public.orders
  add column if not exists tracking_number text,
  add column if not exists courier text,
  add column if not exists cancellation_reason text,
  add column if not exists refund_amount integer not null default 0 check (refund_amount >= 0),
  add column if not exists paid_at timestamptz,
  add column if not exists updated_at timestamptz not null default now();

-- Allow admin to read all profiles (for Customers & Audit views)
drop policy if exists "Admin can read all profiles" on public.profiles;
create policy "Admin can read all profiles"
  on public.profiles
  for select
  to authenticated
  using (public.is_admin());

-- Allow admin to read cart_items for abandoned-cart analytics (customer RLS untouched)
drop policy if exists "Admin can view all cart items" on public.cart_items;
create policy "Admin can view all cart items"
  on public.cart_items
  for select
  to authenticated
  using (public.is_admin());

-- 2. Product Details (Ingredients, How to Use, Benefits)
create table if not exists public.product_details (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  section text not null check (section in ('ingredients', 'how_to_use', 'benefits', 'other')),
  title text not null,
  content text not null,
  sort_order integer not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.product_details enable row level security;
revoke all on public.product_details from anon, authenticated;
grant select on public.product_details to anon, authenticated;
grant insert, update, delete on public.product_details to authenticated;

drop policy if exists "Public can read active product details" on public.product_details;
create policy "Public can read active product details"
  on public.product_details for select to anon, authenticated
  using (active = true);

drop policy if exists "Admin can manage product details" on public.product_details;
create policy "Admin can manage product details"
  on public.product_details for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- 3. Product Media (Images + Process Videos)
create table if not exists public.product_media (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  media_type text not null check (media_type in ('image', 'video')),
  url text not null,
  caption text,
  sort_order integer not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.product_media enable row level security;
revoke all on public.product_media from anon, authenticated;
grant select on public.product_media to anon, authenticated;
grant insert, update, delete on public.product_media to authenticated;

drop policy if exists "Public can read active product media" on public.product_media;
create policy "Public can read active product media"
  on public.product_media for select to anon, authenticated
  using (active = true);

drop policy if exists "Admin can manage product media" on public.product_media;
create policy "Admin can manage product media"
  on public.product_media for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- 4. Scheduled Discounts (Per-product or site-wide)
create table if not exists public.discounts (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  product_id uuid references public.products(id) on delete cascade,
  percent_off integer not null default 0 check (percent_off >= 0 and percent_off <= 100),
  flat_off integer not null default 0 check (flat_off >= 0),
  min_quantity integer not null default 1 check (min_quantity >= 1),
  starts_at timestamptz,
  ends_at timestamptz,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.discounts enable row level security;
revoke all on public.discounts from anon, authenticated;
grant select on public.discounts to anon, authenticated;
grant insert, update, delete on public.discounts to authenticated;

drop policy if exists "Public can read active discounts" on public.discounts;
create policy "Public can read active discounts"
  on public.discounts for select to anon, authenticated
  using (active = true);

drop policy if exists "Admin can manage discounts" on public.discounts;
create policy "Admin can manage discounts"
  on public.discounts for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- 5. Append-Only Order Status History
create table if not exists public.order_status_history (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  from_status text,
  to_status text not null,
  changed_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

alter table public.order_status_history enable row level security;
revoke all on public.order_status_history from anon, authenticated;
grant select on public.order_status_history to authenticated;

drop policy if exists "Admin can read order status history" on public.order_status_history;
create policy "Admin can read order status history"
  on public.order_status_history for select to authenticated
  using (public.is_admin());

drop policy if exists "Customers can read own order status history" on public.order_status_history;
create policy "Customers can read own order status history"
  on public.order_status_history for select to authenticated
  using (
    exists (
      select 1 from public.orders o
      where o.id = order_status_history.order_id and o.user_id = auth.uid()
    )
  );

-- 6. Append-Only Stock Movements
create table if not exists public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  delta integer not null check (delta <> 0),
  reason text not null check (reason in ('sale', 'restock', 'return', 'adjustment', 'damage')),
  reference_id text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

alter table public.stock_movements enable row level security;
revoke all on public.stock_movements from anon, authenticated;
grant select on public.stock_movements to authenticated;

drop policy if exists "Admin can read stock movements" on public.stock_movements;
create policy "Admin can read stock movements"
  on public.stock_movements for select to authenticated
  using (public.is_admin());

-- 7. Append-Only Audit Log
create table if not exists public.audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references auth.users(id),
  action text not null,
  entity_type text not null,
  entity_id text,
  before jsonb,
  after jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_audit_log_created_at on public.audit_log(created_at desc);

alter table public.audit_log enable row level security;
revoke all on public.audit_log from anon, authenticated;
grant select on public.audit_log to authenticated;

drop policy if exists "Admin can read audit log" on public.audit_log;
create policy "Admin can read audit log"
  on public.audit_log for select to authenticated
  using (public.is_admin());

-- 8. Append-Only Funnel Events
create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id),
  event_type text not null,
  product_id uuid references public.products(id) on delete set null,
  order_id uuid references public.orders(id) on delete set null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.events enable row level security;
revoke all on public.events from anon, authenticated;
grant select on public.events to authenticated;

drop policy if exists "Admin can read events" on public.events;
create policy "Admin can read events"
  on public.events for select to authenticated
  using (public.is_admin());

-- 9. Site-Wide Settings
create table if not exists public.settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.settings enable row level security;
revoke all on public.settings from anon, authenticated;
grant select, insert, update, delete on public.settings to authenticated;

drop policy if exists "Admin can manage settings" on public.settings;
create policy "Admin can manage settings"
  on public.settings for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- 10. SECURITY DEFINER Triggers for Audit, Status History, and Stock Sale Movements
create or replace function public.fn_audit_log_trigger()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_entity_id text;
begin
  v_entity_id := coalesce(
    case when tg_op = 'DELETE' then (to_jsonb(old)->>'id') else (to_jsonb(new)->>'id') end,
    ''
  );
  insert into public.audit_log (actor_id, action, entity_type, entity_id, before, after)
  values (
    auth.uid(),
    tg_op,
    tg_table_name,
    v_entity_id,
    case when tg_op = 'INSERT' then null else to_jsonb(old) end,
    case when tg_op = 'DELETE' then null else to_jsonb(new) end
  );
  return coalesce(new, old);
end;
$$;

drop trigger if exists trg_audit_products on public.products;
create trigger trg_audit_products
  after insert or update on public.products
  for each row execute function public.fn_audit_log_trigger();

drop trigger if exists trg_audit_discounts on public.discounts;
create trigger trg_audit_discounts
  after insert or update on public.discounts
  for each row execute function public.fn_audit_log_trigger();

drop trigger if exists trg_audit_orders on public.orders;
create trigger trg_audit_orders
  after insert or update on public.orders
  for each row execute function public.fn_audit_log_trigger();

create or replace function public.fn_order_status_history_trigger()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if old.order_status is distinct from new.order_status then
    insert into public.order_status_history (order_id, from_status, to_status, changed_by)
    values (new.id, old.order_status, new.order_status, auth.uid());
  end if;
  return new;
end;
$$;

drop trigger if exists trg_order_status_history on public.orders;
create trigger trg_order_status_history
  after update on public.orders
  for each row execute function public.fn_order_status_history_trigger();

create or replace function public.fn_order_item_sale_stock_trigger()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.stock_movements (product_id, delta, reason, reference_id, created_by)
  values (new.product_id, -new.quantity, 'sale', new.order_id::text, auth.uid());
  return new;
end;
$$;

drop trigger if exists trg_order_item_sale_stock on public.order_items;
create trigger trg_order_item_sale_stock
  after insert on public.order_items
  for each row execute function public.fn_order_item_sale_stock_trigger();

-- 11. Admin RPC: Append-only Stock Adjustment / Restock
create or replace function public.admin_record_stock_movement(
  p_product_id uuid,
  p_delta integer,
  p_reason text,
  p_reference_id text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_new_stock integer;
begin
  if not public.is_admin() then
    raise exception 'Admin privileges required';
  end if;

  if p_reason not in ('restock', 'return', 'adjustment', 'damage') then
    raise exception 'Invalid stock movement reason';
  end if;

  if p_delta = 0 then
    raise exception 'Delta cannot be zero';
  end if;

  update public.products
  set stock = stock + p_delta
  where id = p_product_id
    and (stock + p_delta) >= 0
  returning stock into v_new_stock;

  if not found then
    raise exception 'Product not found or insufficient stock for negative adjustment';
  end if;

  insert into public.stock_movements (product_id, delta, reason, reference_id, created_by)
  values (p_product_id, p_delta, p_reason, p_reference_id, auth.uid());

  return jsonb_build_object('product_id', p_product_id, 'new_stock', v_new_stock);
end;
$$;

revoke all on function public.admin_record_stock_movement(uuid, integer, text, text) from public;
grant execute on function public.admin_record_stock_movement(uuid, integer, text, text) to authenticated;

-- 12. Admin RPC: Validated Order Status Transition
create or replace function public.admin_transition_order(
  p_order_id uuid,
  p_to_status text,
  p_tracking_number text default null,
  p_courier text default null,
  p_cancellation_reason text default null,
  p_refund_amount integer default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders%rowtype;
begin
  if not public.is_admin() then
    raise exception 'Admin privileges required';
  end if;

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'Order not found';
  end if;

  if p_to_status not in ('placed', 'confirmed', 'shipped', 'delivered', 'cancelled') then
    raise exception 'Invalid target order status';
  end if;

  update public.orders
  set
    order_status = p_to_status,
    tracking_number = coalesce(nullif(trim(p_tracking_number), ''), tracking_number),
    courier = coalesce(nullif(trim(p_courier), ''), courier),
    cancellation_reason = coalesce(nullif(trim(p_cancellation_reason), ''), cancellation_reason),
    refund_amount = coalesce(p_refund_amount, refund_amount),
    updated_at = now()
  where id = p_order_id;

  return jsonb_build_object('order_id', p_order_id, 'order_status', p_to_status);
end;
$$;

revoke all on function public.admin_transition_order(uuid, text, text, text, text, integer) from public;
grant execute on function public.admin_transition_order(uuid, text, text, text, text, integer) to authenticated;

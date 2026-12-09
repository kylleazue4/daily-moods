-- Daily Moods: complete setup for a FRESH Supabase project.
-- Supabase dashboard -> SQL Editor -> New query -> paste all of this -> Run (once).
-- It creates no sample data and no accounts. Then see supabase/make-first-admin.sql.
begin;

create schema if not exists private;

/* ================= Tables ================= */
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'customer' check (role in ('customer','front','back','admin')),
  name text not null default '',
  email text not null,
  phone text not null default '',
  blocked boolean not null default false,
  must_change_password boolean not null default false,
  created_at timestamptz not null default now()
);

-- One row, filled in by an admin under Settings.
create table public.store_settings (
  id int primary key default 1 check (id = 1),
  address text not null default '',
  hours text not null default '',
  hero_image text not null default ''
);
insert into public.store_settings (id) values (1);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 2 and 100),
  category text not null check (length(trim(category)) between 1 and 60),
  description text not null default '',
  price numeric(10,2) not null check (price between 0 and 100000),
  image text not null default '',
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create unique index products_name_key on public.products (lower(name));

create table public.stock_items (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  unit text not null check (length(trim(unit)) > 0),
  qty numeric(14,3) not null default 0 check (qty >= 0),
  reorder_level numeric(14,3) not null default 0 check (reorder_level >= 0),
  unit_cost numeric(10,2) not null default 0 check (unit_cost >= 0),
  supplier text not null default ''
);
create unique index stock_items_name_key on public.stock_items (lower(name));

-- Stock used per piece of a product. A product with no rows is not stock-tracked.
create table public.recipe_items (
  product_id uuid not null references public.products(id) on delete cascade,
  stock_id uuid not null references public.stock_items(id) on delete cascade,
  qty numeric(14,3) not null check (qty > 0),
  primary key (product_id, stock_id)
);

create table public.restocks (
  id uuid primary key default gen_random_uuid(),
  stock_id uuid not null references public.stock_items(id) on delete cascade,
  qty numeric(14,3) not null check (qty > 0),
  cost numeric(12,2) not null,
  status text not null default 'ordered' check (status in ('ordered','received','cancelled')),
  created_at timestamptz not null default now(),
  closed_at timestamptz
);

create sequence public.order_number_seq start 1001;

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  number text not null unique default ('DM-' || nextval('public.order_number_seq')),
  channel text not null check (channel in ('online','walk_in')),
  customer_id uuid references public.profiles(id) on delete set null,
  customer_name text not null,
  cashier_name text,
  cashier_id uuid references public.profiles(id) on delete set null,
  prepared_by uuid references public.profiles(id) on delete set null,
  prepared_at timestamptz,
  order_type text not null check (order_type in ('pickup','dine_in','take_out')),
  total numeric(12,2) not null default 0,
  method text check (method in ('cash','card','gcash','maya')),
  payment text not null check (payment in ('unpaid','paid','refunded')),
  cash_received numeric(12,2),
  status text not null check (status in ('placed','preparing','ready','cancelled')),
  pickup_at timestamptz,
  note text not null default '',
  created_at timestamptz not null default now()
);
create index orders_created_idx on public.orders (created_at desc);
create index orders_customer_idx on public.orders (customer_id);

create table public.order_lines (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  name text not null,
  category text not null,
  price numeric(10,2) not null,
  qty int not null check (qty > 0)
);
create index order_lines_order_idx on public.order_lines (order_id);

-- What each order took from stock, so a cancellation returns exactly that.
create table public.order_stock (
  order_id uuid not null references public.orders(id) on delete cascade,
  stock_id uuid not null references public.stock_items(id) on delete cascade,
  qty numeric(14,3) not null,
  primary key (order_id, stock_id)
);

/* ================= Roles and new accounts ================= */
-- Never returns NULL, so "if my_role() <> 'admin'" cannot be skipped.
-- Blocked accounts and temporary passwords have no role.
create function private.my_role() returns text
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select role from public.profiles
      where id = auth.uid() and not blocked and not must_change_password),
    'none')
$$;

create function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email, name, phone)
  values (new.id, lower(new.email),
          left(coalesce(new.raw_user_meta_data->>'name', ''), 100),
          left(coalesce(new.raw_user_meta_data->>'phone', ''), 30));
  return new;
end $$;
create trigger dm_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

create function private.handle_user_changed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles
     set email = lower(new.email),
         must_change_password = case
           when new.encrypted_password is distinct from old.encrypted_password then false
           else must_change_password end
   where id = new.id;
  return new;
end $$;
create trigger dm_user_changed after update of email, encrypted_password on auth.users
  for each row execute function private.handle_user_changed();

/* ================= Public catalog ================= */
-- Customers see how many can be made, never the stock itself.
create function public.catalog()
returns table (id uuid, name text, category text, description text, price numeric,
               image text, active boolean, max_qty int)
language sql stable security definer set search_path = '' as $$
  select p.id, p.name, p.category, p.description, p.price, p.image, p.active,
         coalesce((select least(min(floor(s.qty / r.qty)), 999)::int
                     from public.recipe_items r join public.stock_items s on s.id = r.stock_id
                    where r.product_id = p.id), 999)
    from public.products p
   where p.active or private.my_role() in ('front','back','admin')
   order by p.category, p.name
$$;

create function public.best_sellers()
returns table (product_id uuid)
language sql stable security definer set search_path = '' as $$
  select l.product_id
    from public.order_lines l join public.orders o on o.id = l.order_id
   where o.payment = 'paid' and o.status <> 'cancelled'
     and o.created_at > now() - interval '30 days' and l.product_id is not null
   group by l.product_id
   order by sum(l.qty) desc
   limit 4
$$;

/* ================= Accounts ================= */
create function public.update_my_profile(p_name text, p_phone text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if private.my_role() = 'none' then raise exception 'This account cannot make changes.'; end if;
  if length(trim(coalesce(p_name,''))) < 2 then raise exception 'Enter a full name.'; end if;
  update public.profiles
     set name = left(trim(p_name), 100), phone = left(trim(coalesce(p_phone,'')), 30)
   where id = auth.uid();
end $$;

create function public.set_account_blocked(p_user uuid, p_blocked boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if private.my_role() <> 'admin' then raise exception 'Administrator access required.'; end if;
  if p_user = auth.uid() then raise exception 'You cannot suspend your own account.'; end if;
  update public.profiles set blocked = p_blocked where id = p_user;
  if not found then raise exception 'Account not found.'; end if;
end $$;

-- The admin's browser signs the new person up, then calls this to make them an employee.
-- Limited to brand-new accounts so it cannot take over an existing customer.
create function public.promote_employee(p_user uuid, p_role text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if private.my_role() <> 'admin' then raise exception 'Administrator access required.'; end if;
  if p_role is null or p_role not in ('front','back','admin') then raise exception 'Choose front staff, back staff or admin.'; end if;
  update public.profiles p
     set role = p_role, must_change_password = true
   where p.id = p_user and p.role = 'customer'
     and p.created_at > now() - interval '10 minutes'
     and not exists (select 1 from public.orders o where o.customer_id = p.id);
  if not found then raise exception 'Only a newly created account can become an employee.'; end if;
end $$;

/* ================= Products and inventory ================= */
create function public.save_product(
  p_id uuid, p_name text, p_category text, p_description text, p_price numeric,
  p_image text, p_recipe jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid := p_id; r jsonb;
begin
  if private.my_role() <> 'admin' then raise exception 'Administrator access required.'; end if;
  if length(trim(coalesce(p_name,''))) < 2 then raise exception 'Enter a product name.'; end if;
  if length(trim(coalesce(p_category,''))) < 1 then raise exception 'Enter a category.'; end if;
  if p_price is null or p_price < 0 or p_price > 100000 then raise exception 'Enter a valid price.'; end if;
  if exists (select 1 from public.products where lower(name) = lower(trim(p_name)) and id is distinct from p_id)
    then raise exception 'A product with that name already exists.'; end if;

  if v_id is null then
    insert into public.products (name, category, description, price, image)
    values (trim(p_name), trim(p_category), left(trim(coalesce(p_description,'')), 600), p_price, coalesce(p_image,''))
    returning id into v_id;
  else
    update public.products
       set name = trim(p_name), category = trim(p_category),
           description = left(trim(coalesce(p_description,'')), 600), price = p_price, image = coalesce(p_image,'')
     where id = v_id;
    if not found then raise exception 'Product not found.'; end if;
  end if;

  if p_recipe is null or jsonb_typeof(p_recipe) <> 'array' or jsonb_array_length(p_recipe) = 0
    then raise exception 'Add at least one ingredient.'; end if;

  delete from public.recipe_items where product_id = v_id;
  for r in select value from jsonb_array_elements(coalesce(p_recipe, '[]'::jsonb)) loop
    if coalesce((r->>'qty')::numeric, 0) <= 0
      then raise exception 'Each ingredient needs a quantity above zero.'; end if;
    insert into public.recipe_items (product_id, stock_id, qty)
    values (v_id, (r->>'stock_id')::uuid, (r->>'qty')::numeric)
    on conflict (product_id, stock_id) do update set qty = public.recipe_items.qty + excluded.qty;
  end loop;
  return v_id;
end $$;

create function public.create_restock(p_stock uuid, p_qty numeric) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if private.my_role() <> 'admin' then raise exception 'Administrator access required.'; end if;
  if p_qty is null or p_qty <= 0 or p_qty > 1000000 then raise exception 'Enter a quantity above zero.'; end if;
  insert into public.restocks (stock_id, qty, cost)
  select id, p_qty, p_qty * unit_cost from public.stock_items where id = p_stock;
  if not found then raise exception 'Stock item not found.'; end if;
end $$;

create function public.close_restock(p_restock uuid, p_result text) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.restocks%rowtype;
begin
  if private.my_role() <> 'admin' then raise exception 'Administrator access required.'; end if;
  if p_result is null or p_result not in ('received','cancelled') then raise exception 'Invalid result.'; end if;
  select * into v from public.restocks where id = p_restock for update;
  if not found then raise exception 'Restock order not found.'; end if;
  if v.status <> 'ordered' then raise exception 'This restock order is already closed.'; end if;
  if p_result = 'received' then
    update public.stock_items set qty = qty + v.qty where id = v.stock_id;
  end if;
  update public.restocks set status = p_result, closed_at = now() where id = p_restock;
end $$;

/* ================= Orders ================= */
-- p_items: [{"product_id": "...", "qty": 2}, ...]. Prices always come from the database.
create function private.take_cart(p_order uuid, p_items jsonb) returns numeric
language plpgsql security definer set search_path = '' as $$
declare v record; v_total numeric := 0; v_product public.products%rowtype;
begin
  if p_items is null or jsonb_typeof(p_items) <> 'array' then raise exception 'The order is empty.'; end if;
  if jsonb_array_length(p_items) not between 1 and 60 then raise exception 'The order is empty.'; end if;
  if exists (select 1 from jsonb_array_elements(p_items) x
              where coalesce((x->>'qty')::numeric, 0) not between 1 and 100
                 or (x->>'qty')::numeric % 1 <> 0)
    then raise exception 'Quantity must be between 1 and 100.'; end if;

  for v in select (x->>'product_id')::uuid as product_id, sum((x->>'qty')::int)::int as qty
             from jsonb_array_elements(p_items) x group by 1 loop
    select * into v_product from public.products where id = v.product_id and active;
    if not found then raise exception 'An item is unavailable right now.'; end if;
    insert into public.order_lines (order_id, product_id, name, category, price, qty)
    values (p_order, v_product.id, v_product.name, v_product.category, v_product.price, v.qty);
    v_total := v_total + v_product.price * v.qty;
  end loop;

  insert into public.order_stock (order_id, stock_id, qty)
  select p_order, r.stock_id, sum(r.qty * l.qty)
    from public.order_lines l join public.recipe_items r on r.product_id = l.product_id
   where l.order_id = p_order group by r.stock_id;

  -- Locked in a fixed order so simultaneous orders cannot oversell or deadlock.
  for v in select os.stock_id, os.qty, s.name from public.order_stock os
             join public.stock_items s on s.id = os.stock_id
            where os.order_id = p_order order by os.stock_id loop
    update public.stock_items set qty = qty - v.qty where id = v.stock_id and qty >= v.qty;
    if not found then raise exception 'Not enough stock (%).', v.name; end if;
  end loop;

  update public.orders set total = v_total where id = p_order;
  return v_total;
end $$;

-- NOTE: online payment is SIMULATED. 'online' orders are marked paid without any money moving.
-- Replace this with a payment provider's server-side confirmation before accepting real orders.
create function public.place_online_order(
  p_items jsonb, p_timing text, p_method text, p_pickup_at timestamptz, p_note text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_name text; v_paid boolean := p_timing = 'online';
begin
  if private.my_role() <> 'customer' then raise exception 'Sign in with an active customer account.'; end if;
  if p_timing is null or p_timing not in ('pickup','online') then raise exception 'Choose how to pay.'; end if;
  if v_paid and (p_method is null or p_method not in ('card','gcash','maya'))
    then raise exception 'Choose an online payment method.'; end if;
  if p_pickup_at is not null and p_pickup_at <= now() then raise exception 'Pickup time must be in the future.'; end if;
  -- A pickup on another day must be paid online. The shop's day is Philippine time; change the zone if yours differs.
  if not v_paid and p_pickup_at is not null
     and (p_pickup_at at time zone 'Asia/Manila')::date <> (now() at time zone 'Asia/Manila')::date
    then raise exception 'An order for another day must be paid online.'; end if;
  select name into v_name from public.profiles where id = auth.uid();
  insert into public.orders (channel, customer_id, customer_name, order_type, method, payment, status, pickup_at, note)
  values ('online', auth.uid(), v_name, 'pickup', case when v_paid then p_method end,
          case when v_paid then 'paid' else 'unpaid' end, 'placed', p_pickup_at, left(trim(coalesce(p_note,'')), 200))
  returning id into v_id;
  perform private.take_cart(v_id, p_items);
  return v_id;
end $$;

create function public.create_walk_in_order(
  p_items jsonb, p_method text, p_order_type text, p_customer_name text, p_cash numeric) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_cashier text; v_total numeric;
begin
  if private.my_role() not in ('front','admin') then raise exception 'Front staff access required.'; end if;
  if p_method is null or p_method not in ('cash','card','gcash','maya') then raise exception 'Choose a payment method.'; end if;
  if p_order_type is null or p_order_type not in ('dine_in','take_out') then raise exception 'Choose dine in or take out.'; end if;
  select name into v_cashier from public.profiles where id = auth.uid();
  -- Paid at the counter, then queued for the kitchen.
  insert into public.orders (channel, customer_name, cashier_name, cashier_id, order_type, method, payment, cash_received, status)
  values ('walk_in', coalesce(nullif(left(trim(coalesce(p_customer_name,'')), 100), ''), 'Walk-in'), v_cashier, auth.uid(),
          p_order_type, p_method, 'paid', case when p_method = 'cash' then p_cash end, 'placed')
  returning id into v_id;
  v_total := private.take_cart(v_id, p_items);
  if p_method = 'cash' and coalesce(p_cash, 0) < v_total then raise exception 'Cash received is less than the total.'; end if;
  return v_id;
end $$;

-- Kitchen: placed -> preparing -> ready.
create function public.kitchen_advance(p_order uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.orders%rowtype;
begin
  if private.my_role() not in ('back','admin') then raise exception 'Back staff access required.'; end if;
  select * into v from public.orders where id = p_order for update;
  if not found then raise exception 'Order not found.'; end if;
  if v.status = 'placed' then
    update public.orders set status = 'preparing' where id = p_order;
  elsif v.status = 'preparing' then
    update public.orders set status = 'ready', prepared_by = auth.uid(), prepared_at = now() where id = p_order;
  else
    raise exception 'This order is no longer waiting for the kitchen.';
  end if;
end $$;

-- Counter: take the money for a pay-at-pickup order that is ready.
create function public.collect_payment(p_order uuid, p_method text, p_cash numeric default null) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.orders%rowtype;
begin
  if private.my_role() not in ('front','admin') then raise exception 'Front staff access required.'; end if;
  if p_method is null or p_method not in ('cash','card','gcash','maya') then raise exception 'Choose a payment method.'; end if;
  select * into v from public.orders where id = p_order for update;
  if not found then raise exception 'Order not found.'; end if;
  if v.status <> 'ready' or v.payment <> 'unpaid' then raise exception 'This order is not waiting for payment.'; end if;
  if p_method = 'cash' and coalesce(p_cash, 0) < v.total then raise exception 'Cash received is less than the total.'; end if;
  update public.orders
     set payment = 'paid', method = p_method, cash_received = case when p_method = 'cash' then p_cash end,
         cashier_id = auth.uid(), cashier_name = (select name from public.profiles where id = auth.uid())
   where id = p_order;
end $$;

-- Customers may cancel their own order until the kitchen starts it. Front staff may cancel an unpaid
-- online order nobody collected. Admins may cancel any order.
create function public.cancel_order(p_order uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.orders%rowtype; v_role text := private.my_role();
begin
  if v_role not in ('customer','front','admin') then raise exception 'This account cannot cancel orders.'; end if;
  select * into v from public.orders where id = p_order for update;
  if not found then raise exception 'Order not found.'; end if;
  if v_role = 'customer' and v.customer_id is distinct from auth.uid()
    then raise exception 'You can only cancel your own order.'; end if;
  if v.status = 'cancelled' then raise exception 'This order is already cancelled.'; end if;
  if v_role = 'customer' and v.status <> 'placed'
    then raise exception 'The kitchen is already preparing this order, so it can no longer be cancelled.'; end if;
  if v_role = 'front' and not (v.channel = 'online' and v.payment = 'unpaid' and v.status = 'ready')
    then raise exception 'Front staff can only cancel an unpaid online order that was never collected.'; end if;
  update public.stock_items s set qty = s.qty + os.qty
    from public.order_stock os where os.order_id = p_order and os.stock_id = s.id;
  update public.orders
     set status = 'cancelled', payment = case when payment = 'paid' then 'refunded' else payment end
   where id = p_order;
end $$;

/* ================= Row level security ================= */
alter table public.profiles       enable row level security;
alter table public.store_settings enable row level security;
alter table public.products       enable row level security;
alter table public.stock_items    enable row level security;
alter table public.recipe_items   enable row level security;
alter table public.restocks       enable row level security;
alter table public.orders         enable row level security;
alter table public.order_lines    enable row level security;
alter table public.order_stock    enable row level security;

create policy profiles_read on public.profiles for select to authenticated
  using (id = auth.uid() or private.my_role() = 'admin');

create policy store_read on public.store_settings for select to anon, authenticated using (true);
create policy store_admin on public.store_settings for update to authenticated
  using (private.my_role() = 'admin') with check (private.my_role() = 'admin');

create policy products_read on public.products for select to anon, authenticated
  using (active or private.my_role() in ('front','back','admin'));
create policy products_admin on public.products for all to authenticated
  using (private.my_role() = 'admin') with check (private.my_role() = 'admin');

create policy stock_admin on public.stock_items for all to authenticated
  using (private.my_role() = 'admin') with check (private.my_role() = 'admin');
create policy recipe_read on public.recipe_items for select to authenticated
  using (private.my_role() = 'admin');
create policy restocks_read on public.restocks for select to authenticated
  using (private.my_role() = 'admin');

create policy orders_read on public.orders for select to authenticated
  using (
    private.my_role() = 'admin'
    or (private.my_role() = 'customer' and customer_id = auth.uid())
    -- Front staff: their own transactions, plus ready orders still to be paid.
    or (private.my_role() = 'front' and (cashier_id = auth.uid() or (status = 'ready' and payment = 'unpaid')))
    -- Back staff: the kitchen queue, plus what they prepared.
    or (private.my_role() = 'back' and (status in ('placed','preparing') or prepared_by = auth.uid()))
  );
create policy order_lines_read on public.order_lines for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_lines.order_id));

/* ================= Privileges ================= */
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant select on public.products, public.store_settings to anon, authenticated;
grant select on public.profiles, public.recipe_items, public.restocks, public.orders, public.order_lines to authenticated;
grant update on public.store_settings to authenticated;
grant update, delete on public.products to authenticated;
grant select, insert, update on public.stock_items to authenticated;

revoke all on all functions in schema public from public, anon, authenticated;
revoke all on all functions in schema private from public, anon, authenticated;
grant usage on schema private to anon, authenticated;
grant execute on function private.my_role() to anon, authenticated;
grant execute on function public.catalog(), public.best_sellers() to anon, authenticated;
grant execute on function
  public.update_my_profile(text, text),
  public.set_account_blocked(uuid, boolean),
  public.promote_employee(uuid, text),
  public.save_product(uuid, text, text, text, numeric, text, jsonb),
  public.create_restock(uuid, numeric),
  public.close_restock(uuid, text),
  public.place_online_order(jsonb, text, text, timestamptz, text),
  public.create_walk_in_order(jsonb, text, text, text, numeric),
  public.kitchen_advance(uuid),
  public.collect_payment(uuid, text, numeric),
  public.cancel_order(uuid)
to authenticated;

/* ================= Spoilage ================= */

create table if not exists public.stock_dumps (
  id uuid primary key default gen_random_uuid(),
  stock_id uuid not null references public.stock_items(id) on delete cascade,
  qty numeric(14,3) not null check (qty > 0),
  cost numeric(12,2) not null,
  reason text not null,
  dumped_by text not null default '',
  created_at timestamptz not null default now()
);
alter table public.stock_dumps enable row level security;
drop policy if exists stock_dumps_read on public.stock_dumps;
create policy stock_dumps_read on public.stock_dumps for select to authenticated
  using (private.my_role() = 'admin');
-- Rows are written only by the function below.
revoke all on public.stock_dumps from anon, authenticated;
grant select on public.stock_dumps to authenticated;

create or replace function public.dump_stock(p_stock uuid, p_qty numeric, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_cost numeric;
begin
  if private.my_role() <> 'admin' then raise exception 'Administrator access required.'; end if;
  if p_qty is null or p_qty <= 0 then raise exception 'Enter a quantity above zero.'; end if;
  if length(trim(coalesce(p_reason, ''))) < 2 then raise exception 'Enter a reason.'; end if;
  update public.stock_items set qty = qty - p_qty where id = p_stock and qty >= p_qty
  returning unit_cost into v_cost;
  if not found then raise exception 'You cannot dump more than is in stock.'; end if;
  insert into public.stock_dumps (stock_id, qty, cost, reason, dumped_by)
  values (p_stock, p_qty, p_qty * v_cost, left(trim(p_reason), 200),
          coalesce((select name from public.profiles where id = auth.uid()), ''));
end $$;
revoke all on function public.dump_stock(uuid, numeric, text) from public, anon;
grant execute on function public.dump_stock(uuid, numeric, text) to authenticated;

/* ================= Photos ================= */
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;
create policy dm_photos_admin_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and private.my_role() = 'admin');

commit;

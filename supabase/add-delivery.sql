-- Delivery and the rider role.
-- Upgrade for an EXISTING database (a fresh one gets all of this from schema.sql).
-- Run it after split-staff-roles.sql if you have not already. It replaces, and includes the rules from,
-- cancel-no-show.sql and online-payment-future-pickup.sql, so run neither of those after this file.
-- Supabase dashboard -> SQL Editor -> New query -> paste all of this -> Run. Safe to run again.
--
-- Flow: customer orders delivery -> kitchen prepares -> "ready" -> offered to a free on-duty rider ->
-- rider accepts -> "out_for_delivery" -> rider confirms at the address with a photo -> "delivered".
-- A declined offer, or one not answered in 2 minutes, goes to another rider.

/* ================= Columns ================= */
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check check (role in ('customer','front','back','rider','admin'));
alter table public.profiles add column if not exists on_duty boolean not null default false;

alter table public.store_settings add column if not exists delivery_fee numeric(10,2) not null default 0
  check (delivery_fee between 0 and 10000);

alter table public.orders
  add column if not exists delivery_address text,
  add column if not exists delivery_phone text,
  add column if not exists delivery_lat double precision,
  add column if not exists delivery_lng double precision,
  add column if not exists delivery_fee numeric(10,2) not null default 0,
  add column if not exists rider_id uuid references public.profiles(id) on delete set null,
  add column if not exists rider_name text,
  add column if not exists rider_phone text,
  add column if not exists offered_at timestamptz,
  add column if not exists delivered_at timestamptz,
  add column if not exists proof_photo text;

alter table public.orders drop constraint if exists orders_order_type_check;
alter table public.orders add constraint orders_order_type_check check (order_type in ('pickup','dine_in','take_out','delivery'));
alter table public.orders drop constraint if exists orders_status_check;
alter table public.orders add constraint orders_status_check
  check (status in ('placed','preparing','ready','out_for_delivery','delivered','cancelled'));

-- The database itself refuses a second offer or delivery for a rider who has one.
drop index if exists public.orders_one_delivery_per_rider;
create unique index orders_one_delivery_per_rider on public.orders (rider_id) where status in ('ready','out_for_delivery');

-- Offers a rider turned down, so the same order is not offered to them again straight away.
create table if not exists public.delivery_declines (
  order_id uuid not null references public.orders(id) on delete cascade,
  rider_id uuid not null references public.profiles(id) on delete cascade,
  declined_at timestamptz not null default now(),
  primary key (order_id, rider_id)
);
alter table public.delivery_declines enable row level security;
revoke all on public.delivery_declines from anon, authenticated;

-- Each rider's latest position. History is not kept.
create table if not exists public.rider_locations (
  rider_id uuid primary key references public.profiles(id) on delete cascade,
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  accuracy double precision not null default 0,
  updated_at timestamptz not null default now()
);
alter table public.rider_locations enable row level security;
drop policy if exists rider_locations_read on public.rider_locations;
create policy rider_locations_read on public.rider_locations for select to authenticated
  using (private.my_role() = 'admin' or rider_id = auth.uid());
revoke all on public.rider_locations from anon, authenticated;
grant select on public.rider_locations to authenticated;

drop policy if exists orders_read on public.orders;
create policy orders_read on public.orders for select to authenticated
  using (
    private.my_role() = 'admin'
    or (private.my_role() = 'customer' and customer_id = auth.uid())
    or (private.my_role() = 'front' and (cashier_id = auth.uid() or (status = 'ready' and payment = 'unpaid' and order_type = 'pickup')))
    or (private.my_role() = 'back' and (status in ('placed','preparing') or prepared_by = auth.uid()))
    or (private.my_role() = 'rider' and rider_id = auth.uid())
  );

/* ================= Assignment ================= */
-- Offers waiting deliveries, oldest first, to riders who are on duty and free.
create or replace function private.assign_riders() returns void
language plpgsql security definer set search_path = '' as $$
declare v_order record; v_rider record;
begin
  -- One assignment run at a time, so two events cannot hand the same rider two orders.
  perform pg_advisory_xact_lock(hashtext('dm_assign_riders'));

  -- An offer nobody answered counts as declined.
  insert into public.delivery_declines (order_id, rider_id)
  select id, rider_id from public.orders
   where status = 'ready' and order_type = 'delivery' and rider_id is not null and offered_at < now() - interval '2 minutes'
  on conflict (order_id, rider_id) do update set declined_at = now();
  update public.orders set rider_id = null, rider_name = null, rider_phone = null, offered_at = null
   where status = 'ready' and order_type = 'delivery' and rider_id is not null and offered_at < now() - interval '2 minutes';

  for v_order in select id from public.orders
                  where status = 'ready' and order_type = 'delivery' and rider_id is null
                  order by prepared_at, created_at loop
    select p.id, p.name, p.phone into v_rider
      from public.profiles p
     where p.role = 'rider' and p.on_duty and not p.blocked and not p.must_change_password
       and not exists (select 1 from public.orders o where o.rider_id = p.id and o.status in ('ready','out_for_delivery'))
       -- Not someone who turned this one down recently; after 10 minutes they may be asked again.
       and not exists (select 1 from public.delivery_declines d
                        where d.order_id = v_order.id and d.rider_id = p.id and d.declined_at > now() - interval '10 minutes')
       -- Their phone must be reporting, so nothing goes to a rider who closed the page.
       and exists (select 1 from public.rider_locations l where l.rider_id = p.id and l.updated_at > now() - interval '5 minutes')
     -- Whoever has waited longest since their last delivery.
     order by (select max(o.delivered_at) from public.orders o where o.rider_id = p.id) nulls first, p.created_at
     limit 1;
    continue when not found;
    update public.orders
       set rider_id = v_rider.id, rider_name = v_rider.name, rider_phone = v_rider.phone, offered_at = now()
     where id = v_order.id;
  end loop;
end $$;
revoke all on function private.assign_riders() from public, anon, authenticated;

/* ================= Rider actions ================= */
create or replace function public.set_on_duty(p_on boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if private.my_role() <> 'rider' then raise exception 'Rider access required.'; end if;
  if not p_on and exists (select 1 from public.orders where rider_id = auth.uid() and status = 'out_for_delivery')
    then raise exception 'Finish your current delivery before going off duty.'; end if;
  update public.profiles set on_duty = coalesce(p_on, false) where id = auth.uid();
  -- Going off duty hands back an offer that was not accepted yet.
  if not p_on then
    update public.orders set rider_id = null, rider_name = null, rider_phone = null, offered_at = null
     where rider_id = auth.uid() and status = 'ready';
  end if;
  perform private.assign_riders();
end $$;

create or replace function public.respond_delivery(p_order uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.orders%rowtype;
begin
  if private.my_role() <> 'rider' then raise exception 'Rider access required.'; end if;
  perform pg_advisory_xact_lock(hashtext('dm_assign_riders'));
  select * into v from public.orders where id = p_order for update;
  if not found or v.rider_id is distinct from auth.uid() or v.status <> 'ready'
    then raise exception 'This delivery is no longer offered to you.'; end if;
  if p_accept then
    update public.orders set status = 'out_for_delivery', offered_at = null where id = p_order;
  else
    insert into public.delivery_declines (order_id, rider_id) values (p_order, auth.uid())
    on conflict (order_id, rider_id) do update set declined_at = now();
    update public.orders set rider_id = null, rider_name = null, rider_phone = null, offered_at = null where id = p_order;
    perform private.assign_riders();
  end if;
end $$;

create or replace function public.update_my_location(p_lat double precision, p_lng double precision, p_accuracy double precision)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if private.my_role() <> 'rider' then raise exception 'Rider access required.'; end if;
  insert into public.rider_locations (rider_id, lat, lng, accuracy, updated_at)
  values (auth.uid(), p_lat, p_lng, greatest(coalesce(p_accuracy, 0), 0), now())
  on conflict (rider_id) do update
    set lat = excluded.lat, lng = excluded.lng, accuracy = excluded.accuracy, updated_at = now();
  perform private.assign_riders();
end $$;

-- Metres between two points on the earth (haversine).
create or replace function private.metres(lat1 double precision, lng1 double precision, lat2 double precision, lng2 double precision)
returns double precision language sql immutable set search_path = '' as $$
  select 2 * 6371000 * asin(least(1, sqrt(
    power(sin(radians(lat2 - lat1) / 2), 2) +
    cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lng2 - lng1) / 2), 2))))
$$;
revoke all on function private.metres(double precision, double precision, double precision, double precision) from public, anon, authenticated;

-- Needs a fresh position near the address and a photo. Pay on delivery becomes paid here.
-- The 100 m radius also lives in src/lib/geo.ts.
create or replace function public.complete_delivery(p_order uuid, p_photo text) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.orders%rowtype; v_at public.rider_locations%rowtype;
begin
  if private.my_role() <> 'rider' then raise exception 'Rider access required.'; end if;
  select * into v from public.orders where id = p_order for update;
  if not found or v.rider_id is distinct from auth.uid() then raise exception 'This delivery is not assigned to you.'; end if;
  if v.status <> 'out_for_delivery' then raise exception 'This delivery is already closed.'; end if;
  if not exists (select 1 from storage.objects where bucket_id = 'proofs' and name = p_photo and name like p_order::text || '/%')
    then raise exception 'Take a photo of the completed delivery first.'; end if;
  select * into v_at from public.rider_locations where rider_id = auth.uid();
  if not found or v_at.updated_at < now() - interval '2 minutes'
    then raise exception 'Your location is not up to date. Turn on GPS and wait a moment.'; end if;
  if private.metres(v_at.lat, v_at.lng, v.delivery_lat, v.delivery_lng) > 100 + least(v_at.accuracy, 50)
    then raise exception 'You are not at the delivery address yet.'; end if;
  update public.orders
     set status = 'delivered', delivered_at = now(), proof_photo = p_photo,
         method = case when payment = 'unpaid' then 'cash' else method end,
         cash_received = case when payment = 'unpaid' then total else cash_received end,
         payment = 'paid'
   where id = p_order;
  perform private.assign_riders();
end $$;

-- What a customer may see about their own delivery while it is on the way.
create or replace function public.delivery_tracking(p_order uuid)
returns table (lat double precision, lng double precision, updated_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select l.lat, l.lng, l.updated_at
    from public.orders o join public.rider_locations l on l.rider_id = o.rider_id
   where o.id = p_order and o.status = 'out_for_delivery'
     and (private.my_role() = 'admin' or (private.my_role() = 'customer' and o.customer_id = auth.uid()))
$$;

/* ================= Accounts ================= */
-- Riders cannot change their own number: it is how the shop and customers reach them.
create or replace function public.update_my_profile(p_name text, p_phone text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if private.my_role() = 'none' then raise exception 'This account cannot make changes.'; end if;
  if length(trim(coalesce(p_name,''))) < 2 then raise exception 'Enter a full name.'; end if;
  update public.profiles
     set name = left(trim(p_name), 100),
         phone = case when role = 'rider' then phone else left(trim(coalesce(p_phone,'')), 30) end
   where id = auth.uid();
end $$;

create or replace function public.set_employee_phone(p_user uuid, p_phone text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_phone text := trim(coalesce(p_phone, ''));
begin
  if private.my_role() <> 'admin' then raise exception 'Administrator access required.'; end if;
  if exists (select 1 from public.profiles where id = p_user and role = 'rider') and v_phone !~ '^09[0-9]{9}$'
    then raise exception 'A rider needs a mobile number like 09XXXXXXXXX.'; end if;
  update public.profiles set phone = left(v_phone, 30) where id = p_user and role <> 'customer';
  if not found then raise exception 'Employee not found.'; end if;
end $$;

create or replace function public.promote_employee(p_user uuid, p_role text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if private.my_role() <> 'admin' then raise exception 'Administrator access required.'; end if;
  if p_role is null or p_role not in ('front','back','rider','admin') then raise exception 'Choose a role.'; end if;
  if p_role = 'rider' and not exists (select 1 from public.profiles where id = p_user and phone ~ '^09[0-9]{9}$')
    then raise exception 'A rider needs a mobile number like 09XXXXXXXXX.'; end if;
  update public.profiles p
     set role = p_role, must_change_password = true
   where p.id = p_user and p.role = 'customer'
     and p.created_at > now() - interval '10 minutes'
     and not exists (select 1 from public.orders o where o.customer_id = p.id);
  if not found then raise exception 'Only a newly created account can become an employee.'; end if;
end $$;

create or replace function public.set_account_blocked(p_user uuid, p_blocked boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if private.my_role() <> 'admin' then raise exception 'Administrator access required.'; end if;
  if p_user = auth.uid() then raise exception 'You cannot suspend your own account.'; end if;
  update public.profiles set blocked = p_blocked, on_duty = on_duty and not p_blocked where id = p_user;
  if not found then raise exception 'Account not found.'; end if;
  -- A suspended rider's delivery goes back to waiting for another rider.
  if p_blocked then
    update public.orders set status = 'ready', rider_id = null, rider_name = null, rider_phone = null, offered_at = null
     where rider_id = p_user and status in ('ready','out_for_delivery');
  end if;
  perform private.assign_riders();
end $$;

/* ================= Orders ================= */
drop function if exists public.place_online_order(jsonb, text, text, timestamptz, text);
create or replace function public.place_online_order(
  p_items jsonb, p_timing text, p_method text, p_pickup_at timestamptz, p_note text,
  p_fulfilment text default 'pickup', p_address text default null, p_phone text default null,
  p_lat double precision default null, p_lng double precision default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_name text; v_paid boolean := p_timing = 'online';
        v_delivery boolean := p_fulfilment = 'delivery'; v_fee numeric := 0;
begin
  if private.my_role() <> 'customer' then raise exception 'Sign in with an active customer account.'; end if;
  if p_fulfilment is null or p_fulfilment not in ('pickup','delivery') then raise exception 'Choose pickup or delivery.'; end if;
  if p_timing is null or p_timing not in ('pickup','online') then raise exception 'Choose how to pay.'; end if;
  if v_paid and (p_method is null or p_method not in ('card','gcash','maya'))
    then raise exception 'Choose an online payment method.'; end if;
  if v_delivery then
    if length(trim(coalesce(p_address, ''))) < 8 then raise exception 'Enter the delivery address.'; end if;
    if trim(coalesce(p_phone, '')) !~ '^09[0-9]{9}$' then raise exception 'Enter a mobile number like 09XXXXXXXXX.'; end if;
    if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180
      then raise exception 'Mark the delivery spot on the map.'; end if;
    select delivery_fee into v_fee from public.store_settings where id = 1;
  else
    if p_pickup_at is not null and p_pickup_at <= now() then raise exception 'Pickup time must be in the future.'; end if;
    -- A pickup on another day must be paid online. The shop's day is Philippine time; change the zone if yours differs.
    if not v_paid and p_pickup_at is not null
       and (p_pickup_at at time zone 'Asia/Manila')::date <> (now() at time zone 'Asia/Manila')::date
      then raise exception 'An order for another day must be paid online.'; end if;
  end if;

  select name into v_name from public.profiles where id = auth.uid();
  insert into public.orders (channel, customer_id, customer_name, order_type, method, payment, status, pickup_at, note,
                             delivery_address, delivery_phone, delivery_lat, delivery_lng, delivery_fee)
  values ('online', auth.uid(), v_name, p_fulfilment, case when v_paid then p_method end,
          case when v_paid then 'paid' else 'unpaid' end, 'placed',
          case when not v_delivery then p_pickup_at end, left(trim(coalesce(p_note,'')), 200),
          case when v_delivery then left(trim(p_address), 300) end, case when v_delivery then trim(p_phone) end,
          case when v_delivery then p_lat end, case when v_delivery then p_lng end, coalesce(v_fee, 0))
  returning id into v_id;
  perform private.take_cart(v_id, p_items);
  update public.orders set total = total + delivery_fee where id = v_id;
  return v_id;
end $$;
revoke all on function public.place_online_order(jsonb, text, text, timestamptz, text, text, text, text, double precision, double precision) from public, anon;
grant execute on function public.place_online_order(jsonb, text, text, timestamptz, text, text, text, text, double precision, double precision) to authenticated;

create or replace function public.kitchen_advance(p_order uuid) returns void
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
    perform private.assign_riders();
  else
    raise exception 'This order is no longer waiting for the kitchen.';
  end if;
end $$;

-- Counter payment is for pickup orders only; a delivery is paid to the rider.
create or replace function public.collect_payment(p_order uuid, p_method text, p_cash numeric default null) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.orders%rowtype;
begin
  if private.my_role() not in ('front','admin') then raise exception 'Front staff access required.'; end if;
  if p_method is null or p_method not in ('cash','card','gcash','maya') then raise exception 'Choose a payment method.'; end if;
  select * into v from public.orders where id = p_order for update;
  if not found then raise exception 'Order not found.'; end if;
  if v.status <> 'ready' or v.payment <> 'unpaid' or v.order_type <> 'pickup' then raise exception 'This order is not waiting for payment.'; end if;
  if p_method = 'cash' and coalesce(p_cash, 0) < v.total then raise exception 'Cash received is less than the total.'; end if;
  update public.orders
     set payment = 'paid', method = p_method, cash_received = case when p_method = 'cash' then p_cash end,
         cashier_id = auth.uid(), cashier_name = (select name from public.profiles where id = auth.uid())
   where id = p_order;
end $$;

create or replace function public.cancel_order(p_order uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.orders%rowtype; v_role text := private.my_role();
begin
  if v_role not in ('customer','front','admin') then raise exception 'This account cannot cancel orders.'; end if;
  -- Taken first, in the same order as rider assignment, so the two cannot deadlock.
  perform pg_advisory_xact_lock(hashtext('dm_assign_riders'));
  select * into v from public.orders where id = p_order for update;
  if not found then raise exception 'Order not found.'; end if;
  if v_role = 'customer' and v.customer_id is distinct from auth.uid()
    then raise exception 'You can only cancel your own order.'; end if;
  if v.status = 'cancelled' then raise exception 'This order is already cancelled.'; end if;
  if v.status = 'delivered' then raise exception 'This order was already delivered.'; end if;
  if v_role = 'customer' and v.status <> 'placed'
    then raise exception 'The kitchen is already preparing this order, so it can no longer be cancelled.'; end if;
  if v_role = 'front' and not (v.channel = 'online' and v.order_type = 'pickup' and v.payment = 'unpaid' and v.status = 'ready')
    then raise exception 'Front staff can only cancel an unpaid pickup order that was never collected.'; end if;
  update public.stock_items s set qty = s.qty + os.qty
    from public.order_stock os where os.order_id = p_order and os.stock_id = s.id;
  update public.orders
     set status = 'cancelled', payment = case when payment = 'paid' then 'refunded' else payment end
   where id = p_order;
  perform private.assign_riders();
end $$;

revoke all on function public.respond_delivery(uuid, boolean) from public, anon;
grant execute on function public.respond_delivery(uuid, boolean) to authenticated;
revoke all on function public.set_on_duty(boolean), public.update_my_location(double precision, double precision, double precision),
  public.complete_delivery(uuid, text), public.delivery_tracking(uuid), public.set_employee_phone(uuid, text) from public, anon;
grant execute on function public.set_on_duty(boolean), public.update_my_location(double precision, double precision, double precision),
  public.complete_delivery(uuid, text), public.delivery_tracking(uuid), public.set_employee_phone(uuid, text) to authenticated;

/* ================= Proof photos (private) ================= */
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('proofs', 'proofs', false, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

-- Files are stored as <order id>/<random>.jpg. Only the assigned rider can add one, while delivering.
drop policy if exists dm_proofs_insert on storage.objects;
create policy dm_proofs_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'proofs' and exists (
    select 1 from public.orders o
     where o.id::text = split_part(name, '/', 1) and o.rider_id = auth.uid() and o.status = 'out_for_delivery'));

-- The admin, that customer and that rider can see it. (The subquery is filtered by the orders policy above.)
drop policy if exists dm_proofs_read on storage.objects;
create policy dm_proofs_read on storage.objects for select to authenticated
  using (bucket_id = 'proofs' and exists (select 1 from public.orders o where o.id::text = split_part(name, '/', 1)));

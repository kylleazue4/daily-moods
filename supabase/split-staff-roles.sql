-- Upgrade for a database already set up with the earlier schema.sql:
-- splits "staff" into front staff (POS) and back staff (kitchen), with three order stages.
-- Run once in the Supabase SQL Editor. New projects only need schema.sql.
begin;

-- Roles: existing staff become front staff.
alter table public.profiles drop constraint if exists profiles_role_check;
update public.profiles set role = 'front' where role = 'staff';
alter table public.profiles add constraint profiles_role_check check (role in ('customer','front','back','admin'));

-- Orders: remember who took the money and who cooked.
alter table public.orders add column if not exists cashier_id uuid references public.profiles(id) on delete set null;
alter table public.orders add column if not exists prepared_by uuid references public.profiles(id) on delete set null;
alter table public.orders add column if not exists prepared_at timestamptz;

-- "completed" is no longer a stage.
alter table public.orders drop constraint if exists orders_status_check;
update public.orders set status = 'ready' where status = 'completed';
alter table public.orders add constraint orders_status_check check (status in ('placed','preparing','ready','cancelled'));

-- Keep earlier sales in their cashier's history where the name identifies one account.
update public.orders o set cashier_id = p.id
  from public.profiles p
 where o.cashier_id is null and p.name = o.cashier_name and p.role in ('front','admin')
   and (select count(*) from public.profiles q where q.name = p.name and q.role in ('front','admin')) = 1;

drop function if exists public.advance_order(uuid, text);

create or replace function public.catalog()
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

create or replace function public.promote_employee(p_user uuid, p_role text) returns void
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

create or replace function public.create_walk_in_order(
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
  else
    raise exception 'This order is no longer waiting for the kitchen.';
  end if;
end $$;

create or replace function public.collect_payment(p_order uuid, p_method text, p_cash numeric default null) returns void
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

create or replace function public.cancel_order(p_order uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.orders%rowtype; v_role text := private.my_role();
begin
  if v_role not in ('customer','admin') then raise exception 'This account cannot cancel orders.'; end if;
  select * into v from public.orders where id = p_order for update;
  if not found then raise exception 'Order not found.'; end if;
  if v_role = 'customer' and v.customer_id is distinct from auth.uid()
    then raise exception 'You can only cancel your own order.'; end if;
  if v.status = 'cancelled' then raise exception 'This order is already cancelled.'; end if;
  if v_role = 'customer' and v.status <> 'placed'
    then raise exception 'The kitchen is already preparing this order, so it can no longer be cancelled.'; end if;
  update public.stock_items s set qty = s.qty + os.qty
    from public.order_stock os where os.order_id = p_order and os.stock_id = s.id;
  update public.orders
     set status = 'cancelled', payment = case when payment = 'paid' then 'refunded' else payment end
   where id = p_order;
end $$;

drop policy if exists products_read on public.products;
create policy products_read on public.products for select to anon, authenticated
  using (active or private.my_role() in ('front','back','admin'));

drop policy if exists orders_read on public.orders;
create policy orders_read on public.orders for select to authenticated
  using (
    private.my_role() = 'admin'
    or (private.my_role() = 'customer' and customer_id = auth.uid())
    -- Front staff: their own transactions, plus ready orders still to be paid.
    or (private.my_role() = 'front' and (cashier_id = auth.uid() or (status = 'ready' and payment = 'unpaid')))
    -- Back staff: the kitchen queue, plus what they prepared.
    or (private.my_role() = 'back' and (status in ('placed','preparing') or prepared_by = auth.uid()))
  );

revoke all on function public.kitchen_advance(uuid), public.collect_payment(uuid, text, numeric) from public, anon, authenticated;
grant execute on function public.kitchen_advance(uuid), public.collect_payment(uuid, text, numeric) to authenticated;

commit;

select role, count(*) from public.profiles group by role order by role;

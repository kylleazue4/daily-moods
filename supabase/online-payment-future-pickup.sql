-- Upgrade for an EXISTING database (a fresh one gets this from schema.sql).
-- A pickup booked for another day must be paid online, so an order that is never collected cannot leave unpaid food.
-- The shop's day is Philippine time ('Asia/Manila'); change the zone below if yours differs.
-- Supabase dashboard -> SQL Editor -> New query -> paste all of this -> Run.
create or replace function public.place_online_order(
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

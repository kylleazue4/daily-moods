-- Upgrade for an EXISTING database (a fresh one gets this from schema.sql).
-- Lets front staff cancel a pay-at-pickup order that was cooked but never collected (a no-show),
-- so it stops sitting in "Waiting for payment" and its stock goes back.
-- Customers can still cancel their own order until the kitchen starts it; admins can cancel any order.
-- If you also run split-staff-roles.sql, run it BEFORE this file (it contains an older cancel_order).
-- Supabase dashboard -> SQL Editor -> New query -> paste all of this -> Run.
create or replace function public.cancel_order(p_order uuid) returns void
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

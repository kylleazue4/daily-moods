-- Daily Moods: lets an admin dump spoiled or damaged stock and keeps a record of it.
-- Run once in the SQL Editor on an existing database. Safe to run again.
-- (New projects get this from schema.sql.)
begin;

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

commit;

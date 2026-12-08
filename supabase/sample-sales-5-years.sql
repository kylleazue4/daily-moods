-- Daily Moods: 6000 MADE-UP orders over the last 5 years, for demos and testing.
-- Uses your existing tables only (products, profiles, orders, order_lines). Creates no tables.
-- Needs products first. Paste the WHOLE file into the SQL Editor and run it.
-- Sample order numbers start with "SD-". Running again replaces them. To remove them:
--   delete from public.orders where number like 'SD-%';
-- Stock is not deducted (this is past history) and no accounts are created.

do $$
declare
  c_orders constant int := 6000;
  v_all uuid[]; v_mains uuid[]; v_drinks uuid[]; v_snacks uuid[];
  v_front uuid[]; v_back uuid[];
  v_names text[] := array['Andrea S.','Mark R.','Joy D.','Paolo C.','Camille T.','Rico M.','Bea L.','Jomar P.','Liza G.','Kevin A.',
                          'Trisha V.','Angelo B.','Kim N.','Carlo F.','Nicole E.','Jerome Q.','Maricel O.','Dennis U.','Pau H.','Mika J.'];
  v_notes text[] := array['No onions, please.','Extra sauce.','Less ice.','No pickles.','Separate the gravy.','Please pack utensils.'];
  r record;
  v_n int := 0; v_start date := (current_date - interval '5 years')::date; v_age float8;
  v_cart uuid[]; v_guests int; v_roll float8; v_drink_chance float8;
  v_id uuid; v_total numeric; v_channel text; v_method text; v_payment text; v_status text;
  v_prepaid boolean; v_cancel boolean; v_cashier uuid; v_cook uuid; v_cashier_name text;
  v_cash numeric; v_prepared timestamptz; v_pickup timestamptz;
begin
  -- Products, split by what people usually order together. Order of md5(name) fixes which sell best.
  select array_agg(id order by md5(name)),
         array_agg(id order by md5(name)) filter (where lower(category) !~ 'drink|beverage|snack|side|dessert'),
         array_agg(id order by md5(name)) filter (where lower(category) ~ 'drink|beverage'),
         array_agg(id order by md5(name)) filter (where lower(category) ~ 'snack|side|dessert')
    into v_all, v_mains, v_drinks, v_snacks
    from public.products where active;
  if v_all is null then raise exception 'Add products first.'; end if;
  v_mains := coalesce(v_mains, v_all);
  v_drinks := coalesce(v_drinks, v_all);
  v_snacks := coalesce(v_snacks, v_all);

  -- Your real staff accounts serve and cook the sample orders, if they exist.
  select array_agg(id) into v_front from public.profiles where role = 'front' and not blocked;
  select array_agg(id) into v_back from public.profiles where role = 'back' and not blocked;

  delete from public.orders where number like 'SD-%';

  -- Pick a day for each order: busier on weekends, paydays, December and summer, growing every year.
  -- Then a time: lunch, afternoon snack and dinner peaks (Manila time, 10 AM to 10 PM).
  for r in
    with days as (
      select i,
             (0.65 + 0.7 * i / (current_date - v_start)::float8)
             * (case extract(isodow from v_start + i)::int when 5 then 1.2 when 6 then 1.45 when 7 then 1.35 else 1 end)
             * (case when extract(day from v_start + i) in (15, 16, 30, 31, 1) then 1.25 else 1 end)
             * (case extract(month from v_start + i)::int when 12 then 1.35 when 4 then 1.1 when 5 then 1.1 when 9 then 0.88 else 1 end)
             * (0.75 + random() * 0.5) as weight
        from generate_series(0, current_date - v_start - 1) as i
    ), running as (
      select i, sum(weight) over (order by i) as upto from days
    ), scale as (
      select array_agg(upto order by i) as steps, max(upto) as total from running
    ), picked as (
      select v_start + width_bucket(random() * s.total, s.steps) as day, random() as slot, (random() + random()) / 2 as spread
        from scale s cross join generate_series(1, c_orders)
    )
    select (day + make_interval(mins => (case
              when slot < 0.36 then 660 + spread * 150
              when slot < 0.55 then 870 + spread * 180
              when slot < 0.87 then 1050 + spread * 180
              else 600 + random() * 720 end)::int, secs => floor(random() * 60)))
           at time zone 'Asia/Manila' as ordered_at
      from picked
     order by 1
  loop
    v_n := v_n + 1;
    v_age := (r.ordered_at::date - v_start)::float8 / (current_date - v_start);

    -- The basket: one to four people, each likely to get a meal and a drink.
    v_cart := '{}';
    v_roll := random();
    v_guests := case when v_roll < 0.55 then 1 when v_roll < 0.83 then 2 when v_roll < 0.94 then 3 else 4 end;
    v_drink_chance := case when extract(month from r.ordered_at) in (3, 4, 5) then 0.8 else 0.62 end;
    for g in 1..v_guests loop
      if random() < 0.85 then v_cart := v_cart || v_mains[1 + floor(power(random(), 1.7) * array_length(v_mains, 1))::int]; end if;
      if random() < v_drink_chance then v_cart := v_cart || v_drinks[1 + floor(power(random(), 1.5) * array_length(v_drinks, 1))::int]; end if;
      if random() < 0.25 then v_cart := v_cart || v_snacks[1 + floor(power(random(), 1.5) * array_length(v_snacks, 1))::int]; end if;
    end loop;
    if cardinality(v_cart) = 0 then v_cart := array[v_all[1 + floor(random() * array_length(v_all, 1))::int]]; end if;
    select sum(p.price) into v_total from unnest(v_cart) as c(pid) join public.products p on p.id = c.pid;

    -- Recorded the same way the app records real orders. Online ordering and e-wallets grow over time.
    v_channel := case when random() < 0.08 + 0.3 * v_age then 'online' else 'walk_in' end;
    v_prepaid := v_channel = 'online' and random() < 0.35 + 0.25 * v_age;
    v_cancel := v_channel = 'online' and random() < 0.05;
    v_roll := random();
    if v_prepaid then
      v_method := case when v_roll < 0.6 then 'gcash' when v_roll < 0.82 then 'maya' else 'card' end;
    else
      v_method := case when v_roll < 0.78 - 0.28 * v_age then 'cash' when v_roll < 0.9 - 0.06 * v_age then 'gcash'
                       when v_roll < 0.95 then 'maya' else 'card' end;
    end if;
    v_payment := case when not v_cancel then 'paid' when v_prepaid then 'refunded' else 'unpaid' end;
    v_status := case when v_cancel then 'cancelled' else 'ready' end;
    if v_cancel and not v_prepaid then v_method := null; end if;

    -- Prepaid and cancelled orders never reach the counter.
    v_cashier := null; v_cashier_name := null;
    if not v_prepaid and not v_cancel then
      v_cashier := v_front[1 + floor(random() * coalesce(array_length(v_front, 1), 0))::int];
      v_cashier_name := coalesce((select name from public.profiles where id = v_cashier), 'Front staff');
    end if;
    v_cook := null; v_prepared := null;
    if not v_cancel then
      v_cook := v_back[1 + floor(random() * coalesce(array_length(v_back, 1), 0))::int];
      v_prepared := r.ordered_at + make_interval(mins => 6 + floor(random() * 6)::int + 2 * v_guests);
    end if;
    v_cash := null;
    if v_method = 'cash' then
      v_roll := random();
      v_cash := case when v_roll < 0.25 then v_total when v_roll < 0.7 then ceil(v_total / 100) * 100
                     when v_roll < 0.9 then ceil(v_total / 500) * 500 else ceil(v_total / 1000) * 1000 end;
    end if;
    v_pickup := case when v_channel = 'online' and random() < 0.4 then r.ordered_at + make_interval(mins => 20 + floor(random() * 70)::int) end;

    insert into public.orders
      (number, channel, customer_name, cashier_name, cashier_id, prepared_by, prepared_at, order_type,
       total, method, payment, cash_received, status, pickup_at, note, created_at)
    values
      ('SD-' || lpad(v_n::text, 4, '0'), v_channel,
       case when v_channel = 'online' or random() < 0.2 then v_names[1 + floor(random() * array_length(v_names, 1))::int] else 'Walk-in' end,
       v_cashier_name, v_cashier, v_cook, v_prepared,
       case when v_channel = 'online' then 'pickup' when random() < 0.58 then 'dine_in' else 'take_out' end,
       v_total, v_method, v_payment, v_cash, v_status, v_pickup,
       case when v_channel = 'online' and random() < 0.12 then v_notes[1 + floor(random() * array_length(v_notes, 1))::int] else '' end,
       r.ordered_at)
    returning id into v_id;

    insert into public.order_lines (order_id, product_id, name, category, price, qty)
    select v_id, p.id, p.name, p.category, p.price, count(*)::int
      from unnest(v_cart) as c(pid) join public.products p on p.id = c.pid
     group by p.id, p.name, p.category, p.price;
  end loop;
end $$;

-- Summary by year
select extract(year from created_at at time zone 'Asia/Manila')::int as year,
       count(*) as orders,
       count(*) filter (where status = 'cancelled') as cancelled,
       sum(total) filter (where payment = 'paid') as sales
  from public.orders
 where number like 'SD-%'
 group by 1
 order by 1;

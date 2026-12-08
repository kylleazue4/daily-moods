-- Daily Moods: sample inventory for the 20 sample products. Run the WHOLE file in the SQL Editor.
-- Adds stock items, what each product uses (recipes) and some restock history.
-- Safe to run again: existing stock items and recipes are left as they are.
-- Quantities and costs are made up. Replace them with your real counts in the Inventory tab.
-- From now on, orders deduct this stock, and a product that runs out shows as sold out.

insert into public.stock_items (name, unit, qty, reorder_level, unit_cost, supplier) values
  ('Burger bun',           'pcs',    240,    60,  7.00, 'Golden Crust Bakery'),
  ('Beef patty',           'pcs',    220,    60, 32.00, 'Metro Meats'),
  ('Chicken fillet',       'pcs',    200,    60, 28.00, 'Metro Meats'),
  ('Bacon',                'strips', 150,    50,  9.00, 'Metro Meats'),
  ('Cheese slice',         'pcs',    320,   100,  6.00, 'Dairy Direct'),
  ('Sandwich bread',       'slices', 260,    80,  4.00, 'Golden Crust Bakery'),
  ('Tuna',                 'g',     3000,  1000,  0.32, 'Harbor Foods'),
  ('Egg',                  'pcs',     48,    60,  8.50, 'Farm Fresh'),
  ('Rice',                 'g',    30000,  8000,  0.05, 'Valley Grains'),
  ('Lettuce',              'g',     1200,  1500,  0.18, 'Green Market'),
  ('Tomato',               'g',     3000,  1000,  0.12, 'Green Market'),
  ('Onion',                'g',     3000,  1000,  0.10, 'Green Market'),
  ('House sauce',          'ml',    6000,  2000,  0.15, 'Pantry Supply Co.'),
  ('Orange juice',         'ml',   10000,  3000,  0.09, 'Green Market'),
  ('Mango puree',          'ml',    6000,  2000,  0.16, 'Green Market'),
  ('Soda',                 'ml',   30000,  8000,  0.04, 'Beverage Hub'),
  ('Black tea',            'ml',   20000,  6000,  0.02, 'Beverage Hub'),
  ('Milk',                 'ml',   18000,  6000,  0.09, 'Dairy Direct'),
  ('Tapioca pearls',       'g',     4000,  1500,  0.14, 'Beverage Hub'),
  ('Brown sugar syrup',    'ml',    2500,   800,  0.12, 'Pantry Supply Co.'),
  ('Coffee beans',         'g',     3500,  1000,  0.80, 'Highland Roasters'),
  ('Caramel syrup',        'ml',    1500,   500,  0.25, 'Pantry Supply Co.'),
  ('Chocolate syrup',      'ml',    1500,   500,  0.22, 'Pantry Supply Co.'),
  ('Vanilla ice cream',    'g',     5000,  1500,  0.20, 'Dairy Direct'),
  ('Strawberry puree',     'ml',    2500,   800,  0.24, 'Green Market'),
  ('Cup with lid',         'pcs',    500,   150,  3.50, 'PackRight'),
  ('Food box',             'pcs',    130,   150,  5.00, 'PackRight')
on conflict ((lower(name))) do nothing;

-- Stock used for one piece of each product. Products with other names are simply not tracked.
insert into public.recipe_items (product_id, stock_id, qty)
select p.id, s.id, r.qty
  from (values
    ('Mood Booster Burger','Burger bun',1), ('Mood Booster Burger','Beef patty',2), ('Mood Booster Burger','Cheese slice',2), ('Mood Booster Burger','House sauce',30), ('Mood Booster Burger','Food box',1),
    ('Classic Cheeseburger','Burger bun',1), ('Classic Cheeseburger','Beef patty',1), ('Classic Cheeseburger','Cheese slice',1), ('Classic Cheeseburger','Onion',20), ('Classic Cheeseburger','Food box',1),
    ('Bacon Barbecue Burger','Burger bun',1), ('Bacon Barbecue Burger','Beef patty',1), ('Bacon Barbecue Burger','Bacon',2), ('Bacon Barbecue Burger','Cheese slice',1), ('Bacon Barbecue Burger','House sauce',30), ('Bacon Barbecue Burger','Food box',1),
    ('Spicy Chicken Burger','Burger bun',1), ('Spicy Chicken Burger','Chicken fillet',1), ('Spicy Chicken Burger','Lettuce',20), ('Spicy Chicken Burger','House sauce',25), ('Spicy Chicken Burger','Food box',1),
    ('Crispy Chicken Rice','Chicken fillet',1), ('Crispy Chicken Rice','Rice',180), ('Crispy Chicken Rice','Egg',1), ('Crispy Chicken Rice','Food box',1),
    ('Chicken Teriyaki Bowl','Chicken fillet',1), ('Chicken Teriyaki Bowl','Rice',180), ('Chicken Teriyaki Bowl','House sauce',30), ('Chicken Teriyaki Bowl','Food box',1),
    ('Garlic Pepper Chicken Rice','Chicken fillet',1), ('Garlic Pepper Chicken Rice','Rice',180), ('Garlic Pepper Chicken Rice','Onion',15), ('Garlic Pepper Chicken Rice','Food box',1),
    ('Sunshine Club Sandwich','Sandwich bread',3), ('Sunshine Club Sandwich','Chicken fillet',1), ('Sunshine Club Sandwich','Bacon',2), ('Sunshine Club Sandwich','Egg',1), ('Sunshine Club Sandwich','Lettuce',20), ('Sunshine Club Sandwich','Tomato',30), ('Sunshine Club Sandwich','Food box',1),
    ('Grilled Cheese Melt','Sandwich bread',2), ('Grilled Cheese Melt','Cheese slice',3), ('Grilled Cheese Melt','Food box',1),
    ('Tuna Melt Sandwich','Sandwich bread',2), ('Tuna Melt Sandwich','Tuna',70), ('Tuna Melt Sandwich','Cheese slice',1), ('Tuna Melt Sandwich','Food box',1),
    ('Fresh Orange Fizz','Orange juice',120), ('Fresh Orange Fizz','Soda',150), ('Fresh Orange Fizz','Cup with lid',1),
    ('Mango Citrus Cooler','Mango puree',90), ('Mango Citrus Cooler','Orange juice',60), ('Mango Citrus Cooler','Cup with lid',1),
    ('Classic Milk Tea','Black tea',200), ('Classic Milk Tea','Milk',100), ('Classic Milk Tea','Tapioca pearls',50), ('Classic Milk Tea','Cup with lid',1),
    ('Brown Sugar Milk Tea','Milk',250), ('Brown Sugar Milk Tea','Brown sugar syrup',30), ('Brown Sugar Milk Tea','Tapioca pearls',50), ('Brown Sugar Milk Tea','Cup with lid',1),
    ('Iced Caramel Macchiato','Coffee beans',18), ('Iced Caramel Macchiato','Milk',180), ('Iced Caramel Macchiato','Caramel syrup',20), ('Iced Caramel Macchiato','Cup with lid',1),
    ('Iced Americano','Coffee beans',18), ('Iced Americano','Cup with lid',1),
    ('Coke Float','Soda',250), ('Coke Float','Vanilla ice cream',70), ('Coke Float','Cup with lid',1),
    ('Lemon Iced Tea','Black tea',300), ('Lemon Iced Tea','Cup with lid',1),
    ('Strawberry Milkshake','Milk',150), ('Strawberry Milkshake','Strawberry puree',50), ('Strawberry Milkshake','Vanilla ice cream',90), ('Strawberry Milkshake','Cup with lid',1),
    ('Mocha Frappe','Coffee beans',18), ('Mocha Frappe','Milk',150), ('Mocha Frappe','Chocolate syrup',30), ('Mocha Frappe','Cup with lid',1)
  ) as r(product, stock, qty)
  join public.products p on lower(p.name) = lower(r.product)
  join public.stock_items s on lower(s.name) = lower(r.stock)
on conflict (product_id, stock_id) do nothing;

-- Restock history, only if there is none yet: past deliveries plus two still on the way.
insert into public.restocks (stock_id, qty, cost, status, created_at, closed_at)
select s.id, s.reorder_level * 2, round(s.reorder_level * 2 * s.unit_cost, 2), 'received',
       now() - make_interval(days => w * 14 + 3), now() - make_interval(days => w * 14 + 1)
  from public.stock_items s cross join generate_series(0, 2) as w
 where s.name in ('Burger bun','Beef patty','Chicken fillet','Rice','Milk','Cup with lid')
   and not exists (select 1 from public.restocks)
union all
select s.id, s.reorder_level * 2, round(s.reorder_level * 2 * s.unit_cost, 2), 'ordered', now() - interval '1 day', null
  from public.stock_items s
 where s.name in ('Egg','Food box')
   and not exists (select 1 from public.restocks);

-- Result: every item, and how many products still have no recipe (should be 0 for the sample menu).
select name, qty, unit, reorder_level, case when qty <= reorder_level then 'LOW' else '' end as status
  from public.stock_items
 order by status desc, name;

select count(*) as products_without_recipe
  from public.products p
 where not exists (select 1 from public.recipe_items r where r.product_id = p.id);

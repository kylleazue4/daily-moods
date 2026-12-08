-- Daily Moods: a product can no longer be saved without at least one ingredient.
-- Run once in the SQL Editor on an existing database. Safe to run again.
-- (New projects get this from schema.sql.)

create or replace function public.save_product(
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

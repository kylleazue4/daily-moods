-- 1. Run schema.sql first.
-- 2. Register on the customer site (/customer/register) with the owner's email.
-- 3. Replace the email below, run this, and then sign in at /admin/.
update public.profiles
   set role = 'admin', blocked = false, must_change_password = false
 where email = lower('owner@example.com');

select name, email, role from public.profiles where role = 'admin';

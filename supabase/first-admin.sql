-- Run this once, after you have added your own login under Authentication > Users.
-- Put your own email and name in place of the examples.
update public.profiles
set role = 'admin', active = true, full_name = 'Your name'
where email = 'you@example.com';

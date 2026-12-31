-- 011 Old RPCs from 001-004 were callable without signing in. Only signed-in users need them.
-- handle_new_user is a trigger function; triggers don't need EXECUTE to fire.
revoke execute on function public.create_business_for_user(text), public.delete_item_for_user(uuid), public.handle_new_user() from public, anon;
grant execute on function public.create_business_for_user(text), public.delete_item_for_user(uuid) to authenticated;
revoke execute on function public.handle_new_user() from authenticated;

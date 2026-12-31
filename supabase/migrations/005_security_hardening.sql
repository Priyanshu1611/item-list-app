-- ============================================================
-- 005 Security hardening
-- Fixes found 2026-12-24:
--  * items_staff_view ran as its owner, so it skipped RLS and anyone holding the
--    public anon key could read every shop's items.
--  * the items "member read" policy let staff read buying_price straight from items.
--  * profiles "own update" let any user set their own role to admin.
--  * anon had full grants on app tables, and any shop's admin could overwrite
--    another shop's images.
-- Written to stay compatible with the app build that is live today, so the
-- database can be fixed before the new app is deployed.
-- ============================================================

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

create or replace function private.my_business_id()
returns uuid language sql stable security definer set search_path = '' as $$
  select business_id from public.profiles where id = (select auth.uid())
$$;

create or replace function private.is_admin_of(p_business uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_business is not null and exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and business_id = p_business and role = 'admin')
$$;

create or replace function private.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select role = 'admin' and business_id is not null
                   from public.profiles where id = (select auth.uid())), false)
$$;

revoke all on all functions in schema private from public;
grant execute on all functions in schema private to authenticated;

-- ---- anon gets nothing on app tables -----------------------
revoke all on public.businesses, public.profiles, public.items, public.items_staff_view from anon;
revoke truncate, references, trigger on public.businesses, public.profiles, public.items from authenticated;

-- ---- items: only admins read the base table (it has buying_price) ----
drop policy if exists "items: business member read" on public.items;
create policy "items: admin read" on public.items for select to authenticated
  using ((select private.is_admin_of(business_id)));

-- Staff read items through this view. It runs as its owner, so it filters to the
-- caller's own business itself and never exposes buying_price.
create or replace view public.items_staff_view as
  select id, business_id, name, category, selling_price, discount_percent,
         image_path, created_at, updated_at
  from public.items
  where business_id = (select private.my_business_id());
revoke all on public.items_staff_view from anon, authenticated;
grant select on public.items_staff_view to authenticated;

-- ---- profiles: users may not promote themselves ------------
create or replace function private.profiles_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  -- Direct API calls run as authenticated/anon. SECURITY DEFINER functions run as
  -- their owner and are allowed through.
  if current_user in ('authenticated', 'anon') then
    new.id := old.id;
    new.email := old.email;
    new.created_at := old.created_at;
    if new.business_id is distinct from old.business_id then
      new.role := 'staff';
    elsif new.role = 'admin' and old.role is distinct from 'admin' then
      raise exception 'Only the shop owner can make someone an admin' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists profiles_guard on public.profiles;
create trigger profiles_guard before update on public.profiles
  for each row execute function private.profiles_guard();

-- ---- storage: admins write only inside their own shop's folder ----
drop policy if exists "storage: admin upload" on storage.objects;
drop policy if exists "storage: admin delete" on storage.objects;
drop policy if exists "storage: admin update" on storage.objects;
create policy "storage: admin upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'item-images'
    and (storage.foldername(name))[1] = (select private.my_business_id())::text
    and (select private.is_admin()));
create policy "storage: admin update" on storage.objects for update to authenticated
  using (bucket_id = 'item-images'
    and (storage.foldername(name))[1] = (select private.my_business_id())::text
    and (select private.is_admin()))
  with check (bucket_id = 'item-images'
    and (storage.foldername(name))[1] = (select private.my_business_id())::text
    and (select private.is_admin()));
create policy "storage: admin delete" on storage.objects for delete to authenticated
  using (bucket_id = 'item-images'
    and (storage.foldername(name))[1] = (select private.my_business_id())::text
    and (select private.is_admin()));

create index if not exists items_business_id_idx on public.items (business_id);
create index if not exists profiles_business_id_idx on public.profiles (business_id);

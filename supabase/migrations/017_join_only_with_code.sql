-- A signed-in user could still set profiles.business_id to any shop's id through
-- the API (005 only forced the role to staff). A removed staff member, or anyone
-- who saw a shop id (it is part of every item photo address), could walk in and
-- read that shop's items, bills and khata. Shops are now joined only through
-- join_business_by_code / create_business_for_user, which run as their owner.
-- Leaving a shop (business_id = null) stays allowed.
create or replace function private.profiles_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user in ('authenticated', 'anon') then
    new.id := old.id;
    new.email := old.email;
    new.created_at := old.created_at;
    if new.business_id is distinct from old.business_id then
      if new.business_id is not null then
        raise exception 'Join a shop with its code' using errcode = '42501';
      end if;
      new.role := 'staff';
    elsif new.role = 'admin' and old.role is distinct from 'admin' then
      raise exception 'Only the shop owner can make someone an admin' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

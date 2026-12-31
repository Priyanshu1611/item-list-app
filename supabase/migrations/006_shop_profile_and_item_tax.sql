-- ============================================================
-- 006 Shop profile (for bills), join codes, members, item tax fields
-- ============================================================

create or replace function private.new_join_code()
returns text language plpgsql volatile set search_path = '' as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  bytes bytea := uuid_send(gen_random_uuid());
  code text := '';
begin
  for i in 0..7 loop
    code := code || substr(alphabet, (get_byte(bytes, i) % 32) + 1, 1);
  end loop;
  return code;
end $$;

alter table public.businesses
  add column if not exists legal_name text check (char_length(legal_name) <= 120),
  add column if not exists gstin text
    check (gstin ~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$'),
  add column if not exists state_code text check (state_code ~ '^[0-9]{2}$'),
  add column if not exists address text check (char_length(address) <= 300),
  add column if not exists phone text check (phone ~ '^[0-9+ -]{6,20}$'),
  add column if not exists upi_id text check (upi_id ~ '^[A-Za-z0-9._-]{2,64}@[A-Za-z0-9.-]{2,64}$'),
  add column if not exists invoice_prefix text not null default 'INV' check (invoice_prefix ~ '^[A-Z0-9]{1,4}$'),
  add column if not exists bill_prefix text not null default 'B' check (bill_prefix ~ '^[A-Z0-9]{1,4}$'),
  add column if not exists bill_footer text check (char_length(bill_footer) <= 300),
  add column if not exists join_code text not null default private.new_join_code();

create unique index if not exists businesses_join_code_key on public.businesses (join_code);

-- Owners edit shop details through these columns only (not owner_id or join_code).
revoke update on public.businesses from authenticated;
grant update (name, legal_name, gstin, state_code, address, phone, upi_id,
              invoice_prefix, bill_prefix, bill_footer) on public.businesses to authenticated;

-- ---- items: tax fields -------------------------------------
alter table public.items
  add column if not exists hsn text check (hsn ~ '^[0-9]{4,8}$'),
  add column if not exists gst_rate numeric(5,2) not null default 0
    check (gst_rate in (0, 0.25, 3, 5, 12, 18, 28, 40)),
  add column if not exists unit text not null default 'pcs' check (char_length(unit) between 1 and 10),
  add column if not exists price_includes_gst boolean not null default true;

create or replace view public.items_staff_view as
  select id, business_id, name, category, selling_price, discount_percent,
         image_path, created_at, updated_at, hsn, gst_rate, unit, price_includes_gst
  from public.items
  where business_id = (select private.my_business_id());
revoke all on public.items_staff_view from anon, authenticated;
grant select on public.items_staff_view to authenticated;

-- ---- joining and members -----------------------------------
create or replace function public.join_business_by_code(p_code text)
returns json language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_biz public.businesses;
begin
  if v_uid is null then raise exception 'Not signed in' using errcode = '28000'; end if;
  select * into v_biz from public.businesses
   where join_code = upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'))
      or id::text = lower(trim(coalesce(p_code, '')));
  if not found then raise exception 'No shop has this code. Check it with the shop owner.' using errcode = 'P0002'; end if;
  update public.profiles
     set business_id = v_biz.id,
         role = case when v_biz.owner_id = v_uid then 'admin' else 'staff' end
   where id = v_uid;
  return json_build_object('id', v_biz.id, 'name', v_biz.name);
end $$;

create or replace function public.regenerate_join_code()
returns text language plpgsql security definer set search_path = '' as $$
declare v_biz uuid := private.my_business_id(); v_code text;
begin
  if not private.is_admin_of(v_biz) then raise exception 'Only the shop owner can do this' using errcode = '42501'; end if;
  update public.businesses set join_code = private.new_join_code() where id = v_biz returning join_code into v_code;
  return v_code;
end $$;

create or replace function public.list_members()
returns table (id uuid, email text, role text, joined_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select p.id, p.email, p.role, p.created_at from public.profiles p
  where p.business_id = private.my_business_id() and private.is_admin_of(p.business_id)
  order by p.role, p.email
$$;

create or replace function public.remove_member(p_member uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_biz uuid := private.my_business_id();
begin
  if not private.is_admin_of(v_biz) then raise exception 'Only the shop owner can do this' using errcode = '42501'; end if;
  if p_member = auth.uid() then raise exception 'You cannot remove yourself' using errcode = '22023'; end if;
  update public.profiles set business_id = null, role = 'staff'
   where id = p_member and business_id = v_biz;
  if not found then raise exception 'This person is not in your shop' using errcode = 'P0002'; end if;
end $$;

revoke all on function public.join_business_by_code(text), public.regenerate_join_code(),
  public.list_members(), public.remove_member(uuid) from public, anon;
grant execute on function public.join_business_by_code(text), public.regenerate_join_code(),
  public.list_members(), public.remove_member(uuid) to authenticated;

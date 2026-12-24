-- ============================================================
-- 007 Parties: customers and suppliers. Shared by billing and the khata.
-- ============================================================
create table if not exists public.parties (
  id              uuid primary key default gen_random_uuid(),
  business_id     uuid not null references public.businesses(id) on delete cascade,
  kind            text not null default 'customer' check (kind in ('customer', 'supplier')),
  name            text not null check (char_length(btrim(name)) between 1 and 120),
  phone           text check (phone ~ '^[0-9+ -]{6,20}$'),
  gstin           text check (gstin ~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$'),
  state_code      text check (state_code ~ '^[0-9]{2}$'),
  address         text check (char_length(address) <= 300),
  -- Positive: the party owed you this much when you started. Negative: you owed them.
  opening_balance numeric(14,2) not null default 0,
  archived        boolean not null default false,
  created_by      uuid default auth.uid() references auth.users(id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists parties_business_name_idx on public.parties (business_id, lower(name));
create index if not exists parties_business_phone_idx on public.parties (business_id, phone);

create or replace function private.parties_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  if tg_op = 'UPDATE' then
    new.business_id := old.business_id;
    new.created_by := old.created_by;
    new.created_at := old.created_at;
    if new.opening_balance is distinct from old.opening_balance
       and current_user = 'authenticated' and not private.is_admin_of(old.business_id) then
      raise exception 'Only the shop owner can change an opening balance' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists parties_guard on public.parties;
create trigger parties_guard before insert or update on public.parties
  for each row execute function private.parties_guard();

alter table public.parties enable row level security;
revoke all on public.parties from anon;
revoke truncate, references, trigger on public.parties from authenticated;
grant select, insert, update, delete on public.parties to authenticated;

create policy "parties: member read" on public.parties for select to authenticated
  using (business_id = (select private.my_business_id()));
create policy "parties: member insert" on public.parties for insert to authenticated
  with check (business_id = (select private.my_business_id()));
create policy "parties: member update" on public.parties for update to authenticated
  using (business_id = (select private.my_business_id()))
  with check (business_id = (select private.my_business_id()));
create policy "parties: admin delete" on public.parties for delete to authenticated
  using ((select private.is_admin_of(business_id)));

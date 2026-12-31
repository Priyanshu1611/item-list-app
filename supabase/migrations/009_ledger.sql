-- ============================================================
-- 009 Khata (ledger). Works on its own with manual entries.
-- 'gave' = you gave goods or money (they owe you more).
-- 'got'  = you got money or goods (they owe you less).
-- Entries are never edited. Mistakes are removed by the owner, which keeps a record.
-- ============================================================
create table if not exists public.ledger_entries (
  id           uuid primary key default gen_random_uuid(),
  seq          bigint generated always as identity,  -- order of writing; entries from one bill share a timestamp
  business_id  uuid not null references public.businesses(id) on delete cascade,
  party_id     uuid not null references public.parties(id) on delete restrict,
  entry_date   date not null default ((now() at time zone 'Asia/Kolkata')::date),
  direction    text not null check (direction in ('gave', 'got')),
  amount       numeric(14,2) not null check (amount > 0 and amount <= 100000000),
  mode         text check (mode in ('cash', 'upi', 'card', 'bank', 'cheque', 'other')),
  note         text check (char_length(note) <= 200),
  source_kind  text not null default 'manual' check (source_kind in ('manual', 'invoice', 'invoice_payment', 'invoice_cancel')),
  source_id    uuid,
  source_ref   text,
  created_by   uuid default auth.uid() references auth.users(id) on delete set null,
  created_at   timestamptz not null default now(),
  deleted_at   timestamptz,
  deleted_by   uuid references auth.users(id) on delete set null
);
create index if not exists ledger_party_date_idx on public.ledger_entries (party_id, entry_date desc, seq desc);
create index if not exists ledger_business_idx on public.ledger_entries (business_id, entry_date desc);
create index if not exists ledger_source_idx on public.ledger_entries (source_id);

alter table public.ledger_entries enable row level security;
revoke all on public.ledger_entries from anon, authenticated;
grant select, insert on public.ledger_entries to authenticated;

create policy "ledger: member read" on public.ledger_entries for select to authenticated
  using (business_id = (select private.my_business_id()));
create policy "ledger: member adds manual entries" on public.ledger_entries for insert to authenticated
  with check (
    business_id = (select private.my_business_id())
    and source_kind = 'manual' and source_id is null and deleted_at is null
    and created_by = (select auth.uid())
    and entry_date <= (now() at time zone 'Asia/Kolkata')::date + 1
    and exists (select 1 from public.parties p where p.id = party_id and p.business_id = ledger_entries.business_id));

create or replace function public.delete_ledger_entry(p_entry uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_e public.ledger_entries;
begin
  select * into v_e from public.ledger_entries where id = p_entry and business_id = private.my_business_id() for update;
  if not found then raise exception 'Entry not found' using errcode = 'P0002'; end if;
  if not private.is_admin_of(v_e.business_id) then
    raise exception 'Only the shop owner can delete an entry' using errcode = '42501';
  end if;
  if v_e.source_kind <> 'manual' then
    raise exception 'This entry comes from a bill. Cancel the bill instead.' using errcode = '22023';
  end if;
  update public.ledger_entries set deleted_at = now(), deleted_by = auth.uid() where id = p_entry and deleted_at is null;
end $$;
revoke all on function public.delete_ledger_entry(uuid) from public, anon;
grant execute on function public.delete_ledger_entry(uuid) to authenticated;

-- Balance per party. Positive: they will pay you. Negative: you will pay them.
create or replace view public.party_balances with (security_invoker = true) as
  select p.id as party_id, p.business_id, p.kind, p.name, p.phone, p.archived, p.opening_balance,
         p.opening_balance + coalesce(sum(case e.direction when 'gave' then e.amount else -e.amount end), 0) as balance,
         max(e.entry_date) as last_entry_date,
         count(e.id) as entry_count
  from public.parties p
  left join public.ledger_entries e on e.party_id = p.id and e.deleted_at is null
  group by p.id;
revoke all on public.party_balances from anon, authenticated;
grant select on public.party_balances to authenticated;

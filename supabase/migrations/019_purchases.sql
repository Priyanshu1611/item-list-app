-- ============================================================
-- 019 Purchases (what the shop buys from suppliers) and the supplier khata.
-- A purchase is the shop's record of a supplier's bill. The supplier already
-- priced it, so the shop enters the total (and the GST amount, for input-credit
-- reporting later), not computed lines. Each purchase posts to the supplier's
-- khata in the same transaction: buying goods means the shop owes the supplier,
-- so it is a 'got' entry (got goods) that makes the supplier balance more
-- negative, and a payment to the supplier is a 'gave' entry. A cancelled
-- purchase is reversed there. Its own series is PUR/26-27/0001.
--
-- Suppliers are ordinary parties with kind = 'supplier' (migration 007), so the
-- khata, balances view and reminders already work on them. This migration only
-- adds the purchase document and the ledger link.
-- ============================================================

create table if not exists public.purchases (
  id             uuid primary key default gen_random_uuid(),
  business_id    uuid not null references public.businesses(id) on delete cascade,
  supplier_id    uuid not null references public.parties(id) on delete restrict,
  fy             text not null,
  seq            integer not null,
  number         text not null check (char_length(number) <= 16),   -- our own PUR/.. number
  supplier_ref   text check (char_length(supplier_ref) <= 40),       -- the number on the supplier's bill
  purchase_date  date not null,
  client_ref     uuid not null,
  kind           text not null default 'non_gst' check (kind in ('gst', 'non_gst')),
  taxable_total  numeric(14,2) not null default 0 check (taxable_total >= 0),
  tax_total      numeric(14,2) not null default 0 check (tax_total >= 0),
  grand_total    numeric(14,2) not null check (grand_total > 0 and grand_total <= 100000000),
  paid_amount    numeric(14,2) not null default 0,
  payment_mode   text check (payment_mode in ('cash', 'upi', 'card', 'bank', 'cheque', 'other')),
  notes          text check (char_length(notes) <= 300),
  -- Optional item lines, kept for a future stock feature. Not priced or trusted here.
  lines          jsonb not null default '[]'::jsonb,
  line_count     integer not null default 0,
  status         text not null default 'issued' check (status in ('issued', 'cancelled')),
  created_by     uuid references auth.users(id) on delete set null,
  created_at     timestamptz not null default now(),
  unique (business_id, fy, seq),
  unique (business_id, client_ref),
  check (paid_amount >= 0 and paid_amount <= grand_total),
  check (tax_total <= grand_total)
);
create index if not exists purchases_business_date_idx on public.purchases (business_id, purchase_date desc, created_at desc);
create index if not exists purchases_supplier_idx on public.purchases (supplier_id);

alter table public.purchases enable row level security;
revoke all on public.purchases from anon, authenticated;
grant select on public.purchases to authenticated;
create policy "purchases: member read" on public.purchases for select to authenticated
  using (business_id = (select private.my_business_id()));

-- The khata ledger (009) accepted only invoice-sourced rows. Purchases add three
-- more source kinds. delete_ledger_entry already refuses anything but 'manual',
-- so these can only be reversed by cancelling the purchase.
alter table public.ledger_entries drop constraint if exists ledger_entries_source_kind_check;
alter table public.ledger_entries add constraint ledger_entries_source_kind_check
  check (source_kind in ('manual', 'invoice', 'invoice_payment', 'invoice_cancel',
                         'purchase', 'purchase_payment', 'purchase_cancel'));

create or replace function public.create_purchase(p jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid     uuid := auth.uid();
  v_biz     public.businesses;
  v_ref     uuid := (p ->> 'client_ref')::uuid;
  v_kind    text := coalesce(p ->> 'kind', 'non_gst');
  v_date    date := coalesce((p ->> 'purchase_date')::date, (now() at time zone 'Asia/Kolkata')::date);
  v_supp    public.parties;
  v_grand   numeric;
  v_tax     numeric;
  v_paid    numeric;
  v_mode    text := nullif(btrim(p ->> 'payment_mode'), '');
  v_fy      text;
  v_seq     integer;
  v_id      uuid := gen_random_uuid();
  v_lines   jsonb := coalesce(p -> 'lines', '[]'::jsonb);
  v_lcount  integer := 0;
begin
  if v_uid is null then raise exception 'Not signed in' using errcode = '28000'; end if;
  select b.* into v_biz from public.businesses b where b.id = private.my_business_id();
  if not found then raise exception 'Join or create a shop first' using errcode = '42501'; end if;
  if v_ref is null then raise exception 'client_ref is required' using errcode = '22023'; end if;

  -- Same request twice (double tap, retry on a bad network): return the first purchase.
  if exists (select 1 from public.purchases where business_id = v_biz.id and client_ref = v_ref) then
    return (select to_jsonb(pu) from public.purchases pu where pu.business_id = v_biz.id and pu.client_ref = v_ref);
  end if;

  if v_kind not in ('gst', 'non_gst') then raise exception 'Unknown purchase type' using errcode = '22023'; end if;
  if v_date > (now() at time zone 'Asia/Kolkata')::date + 1 then
    raise exception 'Purchase date cannot be in the future' using errcode = '22023';
  end if;

  select * into v_supp from public.parties where id = nullif(p ->> 'supplier_id', '')::uuid and business_id = v_biz.id;
  if not found then raise exception 'Supplier not found' using errcode = 'P0002'; end if;
  if v_supp.kind <> 'supplier' then raise exception 'Purchases can only be from a supplier' using errcode = '22023'; end if;

  v_grand := round(coalesce((p ->> 'grand_total')::numeric, 0), 2);
  v_tax   := round(coalesce((p ->> 'tax_total')::numeric, 0), 2);
  v_paid  := round(coalesce((p ->> 'paid_amount')::numeric, 0), 2);
  if v_grand <= 0 or v_grand > 100000000 then raise exception 'Enter the bill amount' using errcode = '22023'; end if;
  if v_kind = 'non_gst' then v_tax := 0; end if;
  if v_tax < 0 or v_tax > v_grand then raise exception 'GST amount cannot be more than the bill amount' using errcode = '22023'; end if;
  if v_paid < 0 or v_paid > v_grand then raise exception 'Paid amount cannot be more than the bill amount' using errcode = '22023'; end if;
  if v_paid > 0 and v_mode is null then v_mode := 'cash'; end if;

  if jsonb_typeof(v_lines) <> 'array' then v_lines := '[]'::jsonb; end if;
  if jsonb_array_length(v_lines) > 200 then raise exception 'A purchase can have at most 200 lines' using errcode = '22023'; end if;
  v_lcount := jsonb_array_length(v_lines);

  v_fy := public.billing_fy(v_date);
  insert into public.invoice_counters as c (business_id, kind, fy, last_seq)
  values (v_biz.id, 'purchase', v_fy, 1)
  on conflict (business_id, kind, fy) do update set last_seq = c.last_seq + 1
  returning last_seq into v_seq;

  insert into public.purchases (
    id, business_id, supplier_id, fy, seq, number, supplier_ref, purchase_date, client_ref, kind,
    taxable_total, tax_total, grand_total, paid_amount, payment_mode, notes, lines, line_count, created_by)
  values (
    v_id, v_biz.id, v_supp.id, v_fy, v_seq, 'PUR/' || v_fy || '/' || lpad(v_seq::text, 4, '0'),
    nullif(btrim(p ->> 'supplier_ref'), ''), v_date, v_ref, v_kind,
    greatest(v_grand - v_tax, 0), v_tax, v_grand, v_paid, v_mode,
    left(nullif(btrim(coalesce(p ->> 'notes', '')), ''), 300), v_lines, v_lcount, v_uid);

  return (select to_jsonb(pu) from public.purchases pu where pu.id = v_id);
end $$;

create or replace function public.cancel_purchase(p_purchase uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_pu public.purchases;
begin
  select * into v_pu from public.purchases where id = p_purchase and business_id = private.my_business_id() for update;
  if not found then raise exception 'Purchase not found' using errcode = 'P0002'; end if;
  if not private.is_admin_of(v_pu.business_id) then
    raise exception 'Only the shop owner can cancel a purchase' using errcode = '42501';
  end if;
  if v_pu.status = 'cancelled' then return to_jsonb(v_pu); end if;
  update public.purchases set status = 'cancelled' where id = v_pu.id returning * into v_pu;
  return to_jsonb(v_pu);
end $$;

revoke all on function public.create_purchase(jsonb), public.cancel_purchase(uuid) from public, anon;
grant execute on function public.create_purchase(jsonb), public.cancel_purchase(uuid) to authenticated;

-- The khata link, mirroring invoices (010) with the directions swapped: a
-- purchase is money the shop owes the supplier.
create or replace function private.ledger_from_purchase()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    -- Got goods worth grand_total: the shop now owes the supplier this much.
    insert into public.ledger_entries (business_id, party_id, entry_date, direction, amount, note, source_kind, source_id, source_ref, created_by)
    values (new.business_id, new.supplier_id, new.purchase_date, 'got', new.grand_total,
            'Purchase ' || new.number, 'purchase', new.id, new.number, new.created_by);
    if new.paid_amount > 0 then
      insert into public.ledger_entries (business_id, party_id, entry_date, direction, amount, mode, note, source_kind, source_id, source_ref, created_by)
      values (new.business_id, new.supplier_id, new.purchase_date, 'gave', new.paid_amount, new.payment_mode,
              'Paid on purchase ' || new.number, 'purchase_payment', new.id, new.number, new.created_by);
    end if;

  elsif tg_op = 'UPDATE' and new.status = 'cancelled' and old.status <> 'cancelled' then
    -- Reverse the goods we no longer owe for.
    insert into public.ledger_entries (business_id, party_id, entry_date, direction, amount, note, source_kind, source_id, source_ref, created_by)
    values (new.business_id, new.supplier_id, (now() at time zone 'Asia/Kolkata')::date, 'gave', new.grand_total,
            'Purchase ' || new.number || ' cancelled', 'purchase_cancel', new.id, new.number, auth.uid());
    if new.paid_amount > 0 then
      insert into public.ledger_entries (business_id, party_id, entry_date, direction, amount, mode, note, source_kind, source_id, source_ref, created_by)
      values (new.business_id, new.supplier_id, (now() at time zone 'Asia/Kolkata')::date, 'got', new.paid_amount, new.payment_mode,
              'Payment on cancelled purchase ' || new.number || ' returned', 'purchase_cancel', new.id, new.number, auth.uid());
    end if;
  end if;
  return new;
end $$;
revoke all on function private.ledger_from_purchase() from public, authenticated;

drop trigger if exists purchases_to_ledger on public.purchases;
create trigger purchases_to_ledger after insert or update of status on public.purchases
  for each row execute function private.ledger_from_purchase();

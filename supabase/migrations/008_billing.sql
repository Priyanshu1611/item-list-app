-- ============================================================
-- 008 Billing: GST tax invoices and non-GST bills.
-- Bills are created only through create_invoice(), which works out every
-- amount on the server. Issued bills cannot be edited, only cancelled.
-- This module does not know the khata exists; 010 links them.
-- ============================================================

create table if not exists public.invoice_counters (
  business_id uuid not null references public.businesses(id) on delete cascade,
  kind        text not null,
  fy          text not null,
  last_seq    integer not null default 0,
  primary key (business_id, kind, fy)
);
alter table public.invoice_counters enable row level security;
revoke all on public.invoice_counters from anon, authenticated;

create table if not exists public.invoices (
  id                uuid primary key default gen_random_uuid(),
  business_id       uuid not null references public.businesses(id) on delete cascade,
  kind              text not null check (kind in ('gst', 'non_gst')),
  fy                text not null,
  seq               integer not null,
  number            text not null check (char_length(number) <= 16),
  invoice_date      date not null,
  client_ref        uuid not null,
  party_id          uuid references public.parties(id) on delete set null,
  -- Snapshot of the seller and buyer as printed, so later edits don't change old bills.
  seller            jsonb not null,
  buyer_name        text,
  buyer_phone       text,
  buyer_gstin       text,
  buyer_address     text,
  buyer_state_code  text,
  place_of_supply   text,
  is_inter_state    boolean not null default false,
  line_count        integer not null,
  gross_total       numeric(14,2) not null,
  discount_total    numeric(14,2) not null,
  taxable_total     numeric(14,2) not null,
  cgst_total        numeric(14,2) not null,
  sgst_total        numeric(14,2) not null,
  igst_total        numeric(14,2) not null,
  round_off         numeric(6,2)  not null,
  grand_total       numeric(14,2) not null,
  paid_amount       numeric(14,2) not null,
  payment_mode      text check (payment_mode in ('cash', 'upi', 'card', 'bank')),
  notes             text check (char_length(notes) <= 300),
  status            text not null default 'issued' check (status in ('issued', 'cancelled')),
  cancel_reason     text,
  cancelled_at      timestamptz,
  created_by        uuid references auth.users(id) on delete set null,
  created_at        timestamptz not null default now(),
  unique (business_id, kind, fy, seq),
  unique (business_id, client_ref),
  check (paid_amount >= 0 and paid_amount <= grand_total)
);
create index if not exists invoices_business_date_idx on public.invoices (business_id, invoice_date desc, created_at desc);
create index if not exists invoices_party_idx on public.invoices (party_id);

create table if not exists public.invoice_lines (
  id                 uuid primary key default gen_random_uuid(),
  invoice_id         uuid not null references public.invoices(id) on delete cascade,
  business_id        uuid not null references public.businesses(id) on delete cascade,
  line_no            integer not null,
  item_id            uuid references public.items(id) on delete set null,
  name               text not null,
  hsn                text,
  unit               text not null,
  qty                numeric(12,3) not null check (qty > 0),
  rate               numeric(12,2) not null check (rate >= 0),
  price_includes_gst boolean not null,
  discount_percent   numeric(5,2) not null,
  gst_rate           numeric(5,2) not null,
  gross              numeric(14,2) not null,
  discount           numeric(14,2) not null,
  taxable_value      numeric(14,2) not null,
  cgst               numeric(14,2) not null,
  sgst               numeric(14,2) not null,
  igst               numeric(14,2) not null,
  line_total         numeric(14,2) not null,
  unique (invoice_id, line_no)
);
create index if not exists invoice_lines_business_idx on public.invoice_lines (business_id);

alter table public.invoices enable row level security;
alter table public.invoice_lines enable row level security;
revoke all on public.invoices, public.invoice_lines from anon, authenticated;
grant select on public.invoices, public.invoice_lines to authenticated;
create policy "invoices: member read" on public.invoices for select to authenticated
  using (business_id = (select private.my_business_id()));
create policy "invoice_lines: member read" on public.invoice_lines for select to authenticated
  using (business_id = (select private.my_business_id()));

-- Indian financial year label for a date, e.g. 2026-12-24 -> '26-27'.
create or replace function public.billing_fy(d date)
returns text language sql immutable set search_path = '' as $$
  select case when extract(month from d) >= 4
    then to_char(d, 'YY') || '-' || to_char(d + interval '1 year', 'YY')
    else to_char(d - interval '1 year', 'YY') || '-' || to_char(d, 'YY') end
$$;

-- Integer division rounding half away from zero (matches the app's gst.ts).
create or replace function private.div_round(a numeric, b numeric)
returns numeric language sql immutable set search_path = '' as $$
  select round(a / b, 0)
$$;

create or replace function public.create_invoice(p jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid       uuid := auth.uid();
  v_biz       public.businesses;
  v_ref       uuid := (p ->> 'client_ref')::uuid;
  v_existing  uuid;
  v_kind      text := coalesce(p ->> 'kind', 'non_gst');
  v_date      date := coalesce((p ->> 'invoice_date')::date, (now() at time zone 'Asia/Kolkata')::date);
  v_fy        text;
  v_seq       integer;
  v_number    text;
  v_party     public.parties;
  v_buyer     jsonb := coalesce(p -> 'buyer', '{}'::jsonb);
  v_b_name    text;  v_b_phone text; v_b_gstin text; v_b_address text; v_b_state text;
  v_pos       text;
  v_inter     boolean;
  v_line      jsonb;
  v_n         integer := 0;
  v_qty_m     numeric; v_rate_p numeric; v_disc_bp numeric; v_gst_bp numeric; v_incl boolean;
  v_gross     numeric; v_disc numeric; v_amount numeric; v_taxable numeric;
  v_cgst      numeric; v_sgst numeric; v_igst numeric;
  t_gross     numeric := 0; t_disc numeric := 0; t_taxable numeric := 0;
  t_cgst      numeric := 0; t_sgst numeric := 0; t_igst numeric := 0;
  v_sum       numeric; v_grand numeric; v_round numeric;
  v_paid      numeric;
  v_mode      text := nullif(p ->> 'payment_mode', '');
  v_id        uuid := gen_random_uuid();
  v_item      public.items;
  v_name      text; v_hsn text; v_unit text;
  v_lines     jsonb := '[]'::jsonb;
begin
  if v_uid is null then raise exception 'Not signed in' using errcode = '28000'; end if;
  select b.* into v_biz from public.businesses b where b.id = private.my_business_id();
  if not found then raise exception 'Join or create a shop first' using errcode = '42501'; end if;
  if v_ref is null then raise exception 'client_ref is required' using errcode = '22023'; end if;

  -- Same request sent twice (double tap, retry on bad network): return the first bill.
  select id into v_existing from public.invoices where business_id = v_biz.id and client_ref = v_ref;
  if found then
    return (select to_jsonb(i) from public.invoices i where i.id = v_existing);
  end if;

  if v_kind not in ('gst', 'non_gst') then raise exception 'Unknown bill type' using errcode = '22023'; end if;
  if v_kind = 'gst' and v_biz.gstin is null then
    raise exception 'Add your GSTIN in Shop settings to make GST bills' using errcode = '22023';
  end if;
  if v_date > (now() at time zone 'Asia/Kolkata')::date + 1 then
    raise exception 'Bill date cannot be in the future' using errcode = '22023';
  end if;
  if jsonb_typeof(p -> 'lines') <> 'array' or jsonb_array_length(p -> 'lines') = 0 then
    raise exception 'Add at least one item to the bill' using errcode = '22023';
  end if;
  if jsonb_array_length(p -> 'lines') > 200 then
    raise exception 'A bill can have at most 200 lines' using errcode = '22023';
  end if;

  -- Buyer: from the saved party if one is chosen, typed details win.
  if nullif(p ->> 'party_id', '') is not null then
    select * into v_party from public.parties
     where id = (p ->> 'party_id')::uuid and business_id = v_biz.id;
    if not found then raise exception 'Customer not found' using errcode = 'P0002'; end if;
  end if;
  v_b_name    := nullif(btrim(coalesce(v_buyer ->> 'name', v_party.name, '')), '');
  v_b_phone   := nullif(btrim(coalesce(v_buyer ->> 'phone', v_party.phone, '')), '');
  v_b_gstin   := nullif(upper(btrim(coalesce(v_buyer ->> 'gstin', v_party.gstin, ''))), '');
  v_b_address := nullif(btrim(coalesce(v_buyer ->> 'address', v_party.address, '')), '');
  v_b_state   := nullif(btrim(coalesce(v_buyer ->> 'state_code', v_party.state_code, '')), '');
  if v_b_gstin is not null and v_b_gstin !~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$' then
    raise exception 'Customer GSTIN is not valid' using errcode = '22023';
  end if;
  if v_b_state is null and v_b_gstin is not null then v_b_state := left(v_b_gstin, 2); end if;
  if v_kind = 'non_gst' then v_b_gstin := null; end if;

  v_pos   := coalesce(v_b_state, v_biz.state_code);
  v_inter := v_kind = 'gst' and v_pos is not null and v_biz.state_code is not null and v_pos <> v_biz.state_code;

  for v_line in select value from jsonb_array_elements(p -> 'lines') loop
    v_n := v_n + 1;
    v_item := null;
    if nullif(v_line ->> 'item_id', '') is not null then
      select * into v_item from public.items where id = (v_line ->> 'item_id')::uuid and business_id = v_biz.id;
      if not found then raise exception 'Item on line % is not in your shop', v_n using errcode = 'P0002'; end if;
    end if;
    v_name := nullif(btrim(coalesce(v_line ->> 'name', v_item.name, '')), '');
    if v_name is null then raise exception 'Line % needs an item name', v_n using errcode = '22023'; end if;
    v_hsn  := nullif(btrim(coalesce(v_line ->> 'hsn', v_item.hsn, '')), '');
    v_unit := coalesce(nullif(btrim(v_line ->> 'unit'), ''), v_item.unit, 'pcs');

    v_qty_m   := round(coalesce((v_line ->> 'qty')::numeric, 0) * 1000);
    v_rate_p  := round(coalesce((v_line ->> 'rate')::numeric, v_item.selling_price, 0) * 100);
    v_disc_bp := round(coalesce((v_line ->> 'discount_percent')::numeric, 0) * 100);
    v_gst_bp  := case when v_kind = 'gst'
                   then round(coalesce((v_line ->> 'gst_rate')::numeric, v_item.gst_rate, 0) * 100) else 0 end;
    v_incl    := coalesce((v_line ->> 'price_includes_gst')::boolean, v_item.price_includes_gst, true);

    if v_qty_m <= 0 or v_qty_m > 100000000 then raise exception 'Line %: quantity must be more than 0', v_n using errcode = '22023'; end if;
    if v_rate_p < 0 or v_rate_p > 1000000000 then raise exception 'Line %: rate is out of range', v_n using errcode = '22023'; end if;
    if v_disc_bp < 0 or v_disc_bp > 10000 then raise exception 'Line %: discount must be 0 to 100%%', v_n using errcode = '22023'; end if;
    if v_gst_bp not in (0, 25, 300, 500, 1200, 1800, 2800, 4000) then
      raise exception 'Line %: GST rate must be 0, 0.25, 3, 5, 12, 18, 28 or 40', v_n using errcode = '22023';
    end if;

    -- All money in paise. Same steps as src/modules/billing/gst.ts.
    v_gross  := private.div_round(v_qty_m * v_rate_p, 1000);
    v_disc   := private.div_round(v_gross * v_disc_bp, 10000);
    v_amount := v_gross - v_disc;
    if v_incl then
      -- Shelf price already has GST: take the tax out of it, so the line still
      -- totals exactly the shelf price (a ₹350 item never shows as ₹349.99).
      if v_inter then
        v_igst := private.div_round(v_amount * v_gst_bp, 10000 + v_gst_bp); v_cgst := 0; v_sgst := 0;
      else
        v_cgst := private.div_round(v_amount * v_gst_bp, 2 * (10000 + v_gst_bp)); v_sgst := v_cgst; v_igst := 0;
      end if;
      v_taxable := v_amount - v_cgst - v_sgst - v_igst;
    else
      v_taxable := v_amount;
      if v_inter then
        v_igst := private.div_round(v_taxable * v_gst_bp, 10000); v_cgst := 0; v_sgst := 0;
      else
        v_cgst := private.div_round(v_taxable * v_gst_bp, 20000); v_sgst := v_cgst; v_igst := 0;
      end if;
    end if;

    t_gross := t_gross + v_gross; t_disc := t_disc + v_disc; t_taxable := t_taxable + v_taxable;
    t_cgst := t_cgst + v_cgst; t_sgst := t_sgst + v_sgst; t_igst := t_igst + v_igst;

    v_lines := v_lines || jsonb_build_object(
      'line_no', v_n, 'item_id', v_item.id, 'name', left(v_name, 120), 'hsn', v_hsn, 'unit', left(v_unit, 10),
      'qty', v_qty_m / 1000, 'rate', v_rate_p / 100, 'price_includes_gst', v_incl,
      'discount_percent', v_disc_bp / 100, 'gst_rate', v_gst_bp / 100,
      'gross', v_gross / 100, 'discount', v_disc / 100, 'taxable_value', v_taxable / 100,
      'cgst', v_cgst / 100, 'sgst', v_sgst / 100, 'igst', v_igst / 100,
      'line_total', (v_taxable + v_cgst + v_sgst + v_igst) / 100);
  end loop;

  v_sum   := t_taxable + t_cgst + t_sgst + t_igst;
  v_grand := private.div_round(v_sum, 100) * 100;
  v_round := v_grand - v_sum;

  -- Rule 46(e): unregistered buyer, value 50,000 or more, needs name, address and state.
  if v_kind = 'gst' and v_b_gstin is null and v_grand >= 5000000
     and (v_b_name is null or v_b_address is null or v_b_state is null) then
    raise exception 'GST bills of 50,000 or more need the customer''s name, address and state' using errcode = '22023';
  end if;

  if p ? 'paid_amount' and p ->> 'paid_amount' is not null then
    v_paid := round((p ->> 'paid_amount')::numeric * 100);
  else
    v_paid := v_grand;
  end if;
  if v_paid < 0 or v_paid > v_grand then
    raise exception 'Paid amount must be between 0 and the bill total' using errcode = '22023';
  end if;
  if v_paid < v_grand and v_party.id is null then
    raise exception 'Choose a customer to keep the unpaid amount as udhaar' using errcode = '22023';
  end if;
  if v_paid = 0 then v_mode := null;
  elsif v_mode is null then v_mode := 'cash';
  elsif v_mode not in ('cash', 'upi', 'card', 'bank') then
    raise exception 'Unknown payment mode' using errcode = '22023';
  end if;

  v_fy := public.billing_fy(v_date);
  insert into public.invoice_counters as c (business_id, kind, fy, last_seq)
  values (v_biz.id, v_kind, v_fy, 1)
  on conflict (business_id, kind, fy) do update set last_seq = c.last_seq + 1
  returning last_seq into v_seq;
  v_number := (case when v_kind = 'gst' then v_biz.invoice_prefix else v_biz.bill_prefix end)
              || '/' || v_fy || '/' || lpad(v_seq::text, 4, '0');

  insert into public.invoices (
    id, business_id, kind, fy, seq, number, invoice_date, client_ref, party_id, seller,
    buyer_name, buyer_phone, buyer_gstin, buyer_address, buyer_state_code, place_of_supply, is_inter_state,
    line_count, gross_total, discount_total, taxable_total, cgst_total, sgst_total, igst_total,
    round_off, grand_total, paid_amount, payment_mode, notes, created_by)
  values (
    v_id, v_biz.id, v_kind, v_fy, v_seq, v_number, v_date, v_ref, v_party.id,
    jsonb_build_object('name', coalesce(v_biz.legal_name, v_biz.name), 'trade_name', v_biz.name,
      'gstin', case when v_kind = 'gst' then v_biz.gstin end, 'state_code', v_biz.state_code,
      'address', v_biz.address, 'phone', v_biz.phone, 'upi_id', v_biz.upi_id, 'footer', v_biz.bill_footer),
    v_b_name, v_b_phone, v_b_gstin, v_b_address, v_b_state,
    case when v_kind = 'gst' then v_pos end, v_inter,
    v_n, t_gross / 100, t_disc / 100, t_taxable / 100, t_cgst / 100, t_sgst / 100, t_igst / 100,
    v_round / 100, v_grand / 100, v_paid / 100, v_mode,
    nullif(btrim(coalesce(p ->> 'notes', '')), ''), v_uid);

  insert into public.invoice_lines (
    invoice_id, business_id, line_no, item_id, name, hsn, unit, qty, rate, price_includes_gst,
    discount_percent, gst_rate, gross, discount, taxable_value, cgst, sgst, igst, line_total)
  select v_id, v_biz.id, (l ->> 'line_no')::int, (l ->> 'item_id')::uuid, l ->> 'name', l ->> 'hsn', l ->> 'unit',
         (l ->> 'qty')::numeric, (l ->> 'rate')::numeric, (l ->> 'price_includes_gst')::boolean,
         (l ->> 'discount_percent')::numeric, (l ->> 'gst_rate')::numeric, (l ->> 'gross')::numeric,
         (l ->> 'discount')::numeric, (l ->> 'taxable_value')::numeric, (l ->> 'cgst')::numeric,
         (l ->> 'sgst')::numeric, (l ->> 'igst')::numeric, (l ->> 'line_total')::numeric
  from jsonb_array_elements(v_lines) l;

  return (select to_jsonb(i) from public.invoices i where i.id = v_id);
end $$;

create or replace function public.cancel_invoice(p_invoice uuid, p_reason text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_inv public.invoices;
begin
  select * into v_inv from public.invoices where id = p_invoice and business_id = private.my_business_id() for update;
  if not found then raise exception 'Bill not found' using errcode = 'P0002'; end if;
  if not private.is_admin_of(v_inv.business_id) then
    raise exception 'Only the shop owner can cancel a bill' using errcode = '42501';
  end if;
  if v_inv.status = 'cancelled' then return to_jsonb(v_inv); end if;
  if nullif(btrim(coalesce(p_reason, '')), '') is null then
    raise exception 'Give a reason for cancelling' using errcode = '22023';
  end if;
  update public.invoices set status = 'cancelled', cancel_reason = left(btrim(p_reason), 200), cancelled_at = now()
   where id = p_invoice returning * into v_inv;
  return to_jsonb(v_inv);
end $$;

-- Totals for the GST summary screen and the home screen. Runs as the caller, so RLS applies.
create or replace function public.sales_summary(p_from date, p_to date)
returns table (kind text, gst_rate numeric, bills bigint, taxable numeric, cgst numeric, sgst numeric, igst numeric, total numeric)
language sql stable security invoker set search_path = '' as $$
  select i.kind, l.gst_rate, count(distinct i.id), sum(l.taxable_value), sum(l.cgst), sum(l.sgst), sum(l.igst), sum(l.line_total)
  from public.invoices i join public.invoice_lines l on l.invoice_id = i.id
  where i.status = 'issued' and i.invoice_date between p_from and p_to
  group by i.kind, l.gst_rate
  order by i.kind, l.gst_rate
$$;

revoke all on function public.create_invoice(jsonb), public.cancel_invoice(uuid, text),
  public.sales_summary(date, date), public.billing_fy(date) from public, anon;
grant execute on function public.create_invoice(jsonb), public.cancel_invoice(uuid, text),
  public.sales_summary(date, date), public.billing_fy(date) to authenticated;
revoke all on function private.div_round(numeric, numeric) from public;
grant execute on function private.div_round(numeric, numeric) to authenticated;

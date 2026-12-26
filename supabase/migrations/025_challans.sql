-- ============================================================
-- 025 Delivery challans.
-- A delivery challan is the slip that goes with goods when they are sent to a
-- customer, before (or instead of) the tax invoice. It is NOT a sale: it is not
-- counted in sales or GST, never touches the khata, and is not a tax invoice.
-- It has its own series (DC/26-27/0001). Turning it into a bill goes through
-- create_invoice() with client_ref = the challan id, so one challan can become
-- at most one bill, and the bill is priced by the same code as any bill.
-- Structure mirrors estimates (018) exactly; only the label and series differ.
-- ============================================================

create table if not exists public.challans (
  id                uuid primary key default gen_random_uuid(),
  business_id       uuid not null references public.businesses(id) on delete cascade,
  kind              text not null check (kind in ('gst', 'non_gst')),
  fy                text not null,
  seq               integer not null,
  number            text not null check (char_length(number) <= 16),
  challan_date     date not null,
  client_ref        uuid not null,
  party_id          uuid references public.parties(id) on delete set null,
  seller            jsonb not null,
  buyer_name        text,
  buyer_phone       text,
  buyer_gstin       text,
  buyer_address     text,
  buyer_state_code  text,
  place_of_supply   text,
  is_inter_state    boolean not null default false,
  -- Priced lines, same fields as invoice_lines (no buying price).
  lines             jsonb not null,
  line_count        integer not null,
  gross_total       numeric(14,2) not null,
  discount_total    numeric(14,2) not null,
  taxable_total     numeric(14,2) not null,
  cgst_total        numeric(14,2) not null,
  sgst_total        numeric(14,2) not null,
  igst_total        numeric(14,2) not null,
  round_off         numeric(6,2)  not null,
  grand_total       numeric(14,2) not null,
  notes             text check (char_length(notes) <= 300),
  status            text not null default 'open' check (status in ('open', 'billed')),
  invoice_id        uuid references public.invoices(id) on delete set null,
  invoice_number    text,
  created_by        uuid references auth.users(id) on delete set null,
  created_at        timestamptz not null default now(),
  unique (business_id, fy, seq),
  unique (business_id, client_ref)
);
create index if not exists challans_business_date_idx on public.challans (business_id, challan_date desc, created_at desc);
create index if not exists challans_party_idx on public.challans (party_id);

alter table public.challans enable row level security;
revoke all on public.challans from anon, authenticated;
grant select on public.challans to authenticated;
create policy "challans: member read" on public.challans for select to authenticated
  using (business_id = (select private.my_business_id()));

create or replace function public.create_challan(p jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid       uuid := auth.uid();
  v_biz       public.businesses;
  v_ref       uuid := (p ->> 'client_ref')::uuid;
  v_kind      text := coalesce(p ->> 'kind', 'non_gst');
  v_date      date := coalesce((p ->> 'challan_date')::date, (now() at time zone 'Asia/Kolkata')::date);
  v_fy        text;
  v_seq       integer;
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
  v_sum       numeric; v_grand numeric;
  v_id        uuid := gen_random_uuid();
  v_item      public.items;
  v_name      text; v_hsn text; v_unit text;
  v_lines     jsonb := '[]'::jsonb;
begin
  if v_uid is null then raise exception 'Not signed in' using errcode = '28000'; end if;
  select b.* into v_biz from public.businesses b where b.id = private.my_business_id();
  if not found then raise exception 'Join or create a shop first' using errcode = '42501'; end if;
  if v_ref is null then raise exception 'client_ref is required' using errcode = '22023'; end if;

  if exists (select 1 from public.challans where business_id = v_biz.id and client_ref = v_ref) then
    return (select to_jsonb(e) from public.challans e where e.business_id = v_biz.id and e.client_ref = v_ref);
  end if;

  if v_kind not in ('gst', 'non_gst') then raise exception 'Unknown bill type' using errcode = '22023'; end if;
  if v_date > (now() at time zone 'Asia/Kolkata')::date + 1 then
    raise exception 'Delivery challan date cannot be in the future' using errcode = '22023';
  end if;
  if jsonb_typeof(p -> 'lines') <> 'array' or jsonb_array_length(p -> 'lines') = 0 then
    raise exception 'Add at least one item to the delivery challan' using errcode = '22023';
  end if;
  if jsonb_array_length(p -> 'lines') > 200 then
    raise exception 'A delivery challan can have at most 200 lines' using errcode = '22023';
  end if;

  if nullif(p ->> 'party_id', '') is not null then
    select * into v_party from public.parties where id = (p ->> 'party_id')::uuid and business_id = v_biz.id;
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

  -- Same pricing steps as create_invoice (008); 02_checks compares the two.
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
    v_gross  := private.div_round(v_qty_m * v_rate_p, 1000);
    v_disc   := private.div_round(v_gross * v_disc_bp, 10000);
    v_amount := v_gross - v_disc;
    if v_incl then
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
      'id', v_id::text || '-' || v_n, 'line_no', v_n, 'item_id', v_item.id, 'name', left(v_name, 120), 'hsn', v_hsn, 'unit', left(v_unit, 10),
      'qty', v_qty_m / 1000, 'rate', v_rate_p / 100, 'price_includes_gst', v_incl,
      'discount_percent', v_disc_bp / 100, 'gst_rate', v_gst_bp / 100,
      'gross', v_gross / 100, 'discount', v_disc / 100, 'taxable_value', v_taxable / 100,
      'cgst', v_cgst / 100, 'sgst', v_sgst / 100, 'igst', v_igst / 100,
      'line_total', (v_taxable + v_cgst + v_sgst + v_igst) / 100);
  end loop;

  v_sum   := t_taxable + t_cgst + t_sgst + t_igst;
  v_grand := private.div_round(v_sum, 100) * 100;

  v_fy := public.billing_fy(v_date);
  insert into public.invoice_counters as c (business_id, kind, fy, last_seq)
  values (v_biz.id, 'challan', v_fy, 1)
  on conflict (business_id, kind, fy) do update set last_seq = c.last_seq + 1
  returning last_seq into v_seq;

  insert into public.challans (
    id, business_id, kind, fy, seq, number, challan_date, client_ref, party_id, seller,
    buyer_name, buyer_phone, buyer_gstin, buyer_address, buyer_state_code, place_of_supply, is_inter_state,
    lines, line_count, gross_total, discount_total, taxable_total, cgst_total, sgst_total, igst_total,
    round_off, grand_total, notes, created_by)
  values (
    v_id, v_biz.id, v_kind, v_fy, v_seq, 'DC/' || v_fy || '/' || lpad(v_seq::text, 4, '0'), v_date, v_ref, v_party.id,
    jsonb_build_object('name', coalesce(v_biz.legal_name, v_biz.name), 'trade_name', v_biz.name,
      'gstin', case when v_kind = 'gst' then v_biz.gstin end, 'state_code', v_biz.state_code,
      'address', v_biz.address, 'phone', v_biz.phone, 'upi_id', v_biz.upi_id, 'footer', v_biz.bill_footer),
    v_b_name, v_b_phone, v_b_gstin, v_b_address, v_b_state,
    case when v_kind = 'gst' then v_pos end, v_inter,
    v_lines, v_n, t_gross / 100, t_disc / 100, t_taxable / 100, t_cgst / 100, t_sgst / 100, t_igst / 100,
    (v_grand - v_sum) / 100, v_grand / 100,
    left(nullif(btrim(coalesce(p ->> 'notes', '')), ''), 300), v_uid);

  return (select to_jsonb(e) from public.challans e where e.id = v_id);
end $$;

-- Records the bill an challan became. The bill must have been made with
-- client_ref = the challan id, so this can't point an challan at any other bill.
create or replace function public.mark_challan_billed(p_challan uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_est public.challans; v_inv public.invoices;
begin
  select * into v_est from public.challans where id = p_challan and business_id = private.my_business_id() for update;
  if not found then raise exception 'Delivery challan not found' using errcode = 'P0002'; end if;
  select * into v_inv from public.invoices where business_id = v_est.business_id and client_ref = v_est.id;
  if not found then raise exception 'No bill made from this challan yet' using errcode = 'P0002'; end if;
  update public.challans set status = 'billed', invoice_id = v_inv.id, invoice_number = v_inv.number
   where id = v_est.id returning * into v_est;
  return to_jsonb(v_est);
end $$;

revoke all on function public.create_challan(jsonb), public.mark_challan_billed(uuid) from public, anon;
grant execute on function public.create_challan(jsonb), public.mark_challan_billed(uuid) to authenticated;

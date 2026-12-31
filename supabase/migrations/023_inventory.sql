-- Inventory management. Stock is tracked per item by an append-only ledger
-- (public.stock_movements), the same pattern as the khata. items.stock_qty is a
-- running total kept in sync by a trigger. Stock is informational: it may go
-- negative and NEVER blocks a sale. Only items with track_stock = true move.
--
-- Movements come from three places:
--   * a sale    — making a bill inserts invoice_lines, which deduct stock;
--   * a cancel  — cancelling that bill reverses exactly those deductions;
--   * manual    — the owner receives stock, sets opening stock, or adjusts for
--                 damage/loss through the adjust_stock() RPC.
-- (Purchase-linked auto stock-in will come when the purchase flow captures item
--  lines; purchases already keep a lines column for it.)

-- 1. Per-item stock fields -------------------------------------------------
alter table public.items
  add column if not exists track_stock   boolean not null default false,
  add column if not exists stock_qty     numeric(14,3) not null default 0,
  add column if not exists reorder_level numeric(14,3);

-- 2. Movement ledger -------------------------------------------------------
create table if not exists public.stock_movements (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  item_id     uuid not null references public.items(id) on delete cascade,
  qty_change  numeric(14,3) not null,                 -- + stock in, - stock out
  kind        text not null check (kind in ('opening', 'purchase', 'sale', 'adjust', 'return', 'cancel')),
  note        text,
  source_kind text check (source_kind in ('invoice', 'purchase', 'manual')),
  source_id   uuid,
  source_ref  text,
  created_by  uuid references public.profiles(id),
  created_at  timestamptz not null default now()
);
create index if not exists stock_movements_item_idx on public.stock_movements (item_id, created_at desc);
create index if not exists stock_movements_biz_idx  on public.stock_movements (business_id);

alter table public.stock_movements enable row level security;
revoke all on public.stock_movements from anon, authenticated;
grant select on public.stock_movements to authenticated;   -- inserts go through definer functions only
drop policy if exists "stock: member read" on public.stock_movements;
create policy "stock: member read" on public.stock_movements for select to authenticated
  using (business_id = (select private.my_business_id()));

-- 3. Keep items.stock_qty in step with the ledger --------------------------
create or replace function private.apply_stock_movement() returns trigger
language plpgsql set search_path = public, private as $$
begin
  update public.items
     set stock_qty = stock_qty + new.qty_change, updated_at = now()
   where id = new.item_id;
  return new;
end $$;

drop trigger if exists trg_apply_stock_movement on public.stock_movements;
create trigger trg_apply_stock_movement after insert on public.stock_movements
  for each row execute function private.apply_stock_movement();

-- 4. A sale (issued bill) deducts stock for tracked items ------------------
create or replace function private.stock_on_sale() returns trigger
language plpgsql set search_path = public, private as $$
declare v_inv public.invoices;
begin
  if new.item_id is null then return new; end if;
  if not exists (select 1 from public.items where id = new.item_id and track_stock) then return new; end if;
  select * into v_inv from public.invoices where id = new.invoice_id;
  insert into public.stock_movements (business_id, item_id, qty_change, kind, source_kind, source_id, source_ref, created_by)
  values (new.business_id, new.item_id, -new.qty, 'sale', 'invoice', new.invoice_id, v_inv.number, v_inv.created_by);
  return new;
end $$;

drop trigger if exists trg_stock_on_sale on public.invoice_lines;
create trigger trg_stock_on_sale after insert on public.invoice_lines
  for each row execute function private.stock_on_sale();

-- 5. Cancelling a bill reverses exactly its stock deductions ---------------
create or replace function private.stock_on_cancel() returns trigger
language plpgsql set search_path = public, private as $$
begin
  insert into public.stock_movements (business_id, item_id, qty_change, kind, source_kind, source_id, source_ref, created_by)
  select m.business_id, m.item_id, -m.qty_change, 'cancel', 'invoice', m.source_id, m.source_ref, new.created_by
    from public.stock_movements m
   where m.source_kind = 'invoice' and m.source_id = new.id and m.kind = 'sale';
  return new;
end $$;

drop trigger if exists trg_stock_on_cancel on public.invoices;
create trigger trg_stock_on_cancel after update of status on public.invoices
  for each row when (old.status = 'issued' and new.status = 'cancelled')
  execute function private.stock_on_cancel();

-- 6. Manual stock change: receive, opening, adjust, return -----------------
create or replace function public.adjust_stock(p_item uuid, p_qty numeric, p_kind text, p_note text default null)
returns jsonb language plpgsql security definer set search_path = public, private as $$
declare v_uid uuid := auth.uid();
        v_biz uuid := private.my_business_id();
        v_item public.items;
begin
  if v_uid is null then raise exception 'Not signed in' using errcode = '28000'; end if;
  if v_biz is null then raise exception 'Join or create a shop first' using errcode = '42501'; end if;
  select * into v_item from public.items where id = p_item and business_id = v_biz;
  if not found then raise exception 'Item not found' using errcode = 'P0002'; end if;
  if p_kind not in ('opening', 'purchase', 'adjust', 'return') then raise exception 'Unknown stock change' using errcode = '22023'; end if;
  if p_qty is null or p_qty = 0 then raise exception 'Enter a quantity' using errcode = '22023'; end if;
  if abs(p_qty) > 100000000 then raise exception 'Quantity is too large' using errcode = '22023'; end if;
  insert into public.stock_movements (business_id, item_id, qty_change, kind, note, source_kind, created_by)
  values (v_biz, p_item, p_qty, p_kind, left(nullif(btrim(p_note), ''), 200), 'manual', v_uid);
  -- Setting stock implies the item is tracked from now on.
  update public.items set track_stock = true where id = p_item and not track_stock;
  return (select to_jsonb(i) from public.items i where i.id = p_item);
end $$;

revoke all on function public.adjust_stock(uuid, numeric, text, text) from public, anon, authenticated;
grant execute on function public.adjust_stock(uuid, numeric, text, text) to authenticated;

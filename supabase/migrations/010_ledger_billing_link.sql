-- ============================================================
-- 010 Link billing to the khata.
-- The only place the two modules meet. When a bill names a customer, the bill
-- amount and any payment go into that customer's khata in the same transaction,
-- and a cancelled bill is reversed there. Drop this trigger and both modules
-- still work on their own.
-- ============================================================
create or replace function private.ledger_from_invoice()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.party_id is null then return new; end if;

  if tg_op = 'INSERT' then
    if new.grand_total > 0 then
      insert into public.ledger_entries (business_id, party_id, entry_date, direction, amount, note, source_kind, source_id, source_ref, created_by)
      values (new.business_id, new.party_id, new.invoice_date, 'gave', new.grand_total,
              'Bill ' || new.number, 'invoice', new.id, new.number, new.created_by);
    end if;
    if new.paid_amount > 0 then
      insert into public.ledger_entries (business_id, party_id, entry_date, direction, amount, mode, note, source_kind, source_id, source_ref, created_by)
      values (new.business_id, new.party_id, new.invoice_date, 'got', new.paid_amount, new.payment_mode,
              'Paid on bill ' || new.number, 'invoice_payment', new.id, new.number, new.created_by);
    end if;

  elsif tg_op = 'UPDATE' and new.status = 'cancelled' and old.status <> 'cancelled' then
    if new.grand_total > 0 then
      insert into public.ledger_entries (business_id, party_id, entry_date, direction, amount, note, source_kind, source_id, source_ref, created_by)
      values (new.business_id, new.party_id, (now() at time zone 'Asia/Kolkata')::date, 'got', new.grand_total,
              'Bill ' || new.number || ' cancelled', 'invoice_cancel', new.id, new.number, auth.uid());
    end if;
    if new.paid_amount > 0 then
      insert into public.ledger_entries (business_id, party_id, entry_date, direction, amount, mode, note, source_kind, source_id, source_ref, created_by)
      values (new.business_id, new.party_id, (now() at time zone 'Asia/Kolkata')::date, 'gave', new.paid_amount, new.payment_mode,
              'Payment on cancelled bill ' || new.number || ' returned', 'invoice_cancel', new.id, new.number, auth.uid());
    end if;
  end if;
  return new;
end $$;
revoke all on function private.ledger_from_invoice() from public, authenticated;

drop trigger if exists invoices_to_ledger on public.invoices;
create trigger invoices_to_ledger after insert or update of status on public.invoices
  for each row execute function private.ledger_from_invoice();

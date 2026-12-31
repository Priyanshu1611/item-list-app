-- Launch period: the free plan has no monthly bill limit (Priyanshu, 2026-12-24).
-- private.free_bill_limit() returning null means "no limit". To turn the limit back on,
-- replace the function with `select 50` (and tell shops at least 30 days before, as the terms promise).
-- The trigger, plan columns and plan_status stay, so switching back needs no other change.

create or replace function private.free_bill_limit() returns integer language sql immutable as $$ select null::integer $$;

create or replace function private.enforce_free_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_biz public.businesses; v_limit integer := private.free_bill_limit();
begin
  if v_limit is null then return new; end if;                                          -- no limit right now
  select * into v_biz from public.businesses where id = new.business_id for update;  -- one bill at a time per shop
  if private.has_paid_plan(v_biz) then return new; end if;
  if private.bills_in_month(new.business_id, new.invoice_date) >= v_limit then
    raise exception 'FREE_LIMIT: The free plan allows % bills a month. Upgrade to keep billing.', v_limit
      using errcode = 'P0001', hint = 'upgrade';
  end if;
  return new;
end $$;
revoke all on function private.enforce_free_limit() from public;

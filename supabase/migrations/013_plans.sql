-- Plans: Free (50 bills a calendar month), Dukan and Dukan Plus (unlimited until paid_until).
-- Shops cannot change their own plan: authenticated users only have column-level update
-- grants on businesses (migration 006), and plan/paid_until are not among them. The plan is
-- set by the owner of the platform (SQL editor today, the payment webhook later).
-- The limit lives in a trigger on invoices, so billing itself does not change, and a blocked
-- bill rolls back with its number, which keeps numbering gapless.

alter table public.businesses
  add column if not exists plan text not null default 'free' check (plan in ('free', 'dukan', 'dukan_plus')),
  add column if not exists paid_until date;

create or replace function private.free_bill_limit() returns integer language sql immutable as $$ select 50 $$;

-- A paid plan counts only while paid_until has not passed (IST date).
create or replace function private.has_paid_plan(b public.businesses) returns boolean
language sql stable set search_path = '' as $$
  select b.plan <> 'free' and b.paid_until is not null and b.paid_until >= (now() at time zone 'Asia/Kolkata')::date
$$;

-- Bills in the calendar month of d, cancelled ones included, so cancelling does not free up room.
create or replace function private.bills_in_month(p_business uuid, d date) returns integer
language sql stable set search_path = '' as $$
  select count(*)::integer from public.invoices
   where business_id = p_business and invoice_date >= date_trunc('month', d)::date
     and invoice_date < (date_trunc('month', d) + interval '1 month')::date
$$;

create or replace function private.enforce_free_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_biz public.businesses;
begin
  select * into v_biz from public.businesses where id = new.business_id for update;  -- one bill at a time per shop
  if private.has_paid_plan(v_biz) then return new; end if;
  if private.bills_in_month(new.business_id, new.invoice_date) >= private.free_bill_limit() then
    raise exception 'FREE_LIMIT: The free plan allows % bills a month. Upgrade to keep billing.', private.free_bill_limit()
      using errcode = 'P0001', hint = 'upgrade';
  end if;
  return new;
end $$;
revoke all on function private.enforce_free_limit() from public;

drop trigger if exists invoices_free_limit on public.invoices;
create trigger invoices_free_limit before insert on public.invoices
  for each row execute function private.enforce_free_limit();

-- What the app shows: plan, renewal date and this month's usage for the caller's shop.
create or replace function public.plan_status()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_biz public.businesses; v_today date := (now() at time zone 'Asia/Kolkata')::date;
begin
  select * into v_biz from public.businesses where id = private.my_business_id();
  if not found then raise exception 'Join or create a shop first' using errcode = '42501'; end if;
  return jsonb_build_object(
    'plan', v_biz.plan,
    'paid_until', v_biz.paid_until,
    'paid', private.has_paid_plan(v_biz),
    'bills_this_month', private.bills_in_month(v_biz.id, v_today),
    'free_limit', private.free_bill_limit());
end $$;
revoke all on function public.plan_status() from public, anon;
grant execute on function public.plan_status() to authenticated;

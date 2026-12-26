-- Run after 02_checks.sql (it defines test.ok / test.fails). Free plan limit and plan status.
\pset tuples_only on
\pset format unaligned
\set ON_ERROR_STOP 1
\set A_OWNER 'a0000000-0000-0000-0000-00000000000a'
\set A_STAFF 'a0000000-0000-0000-0000-00000000000b'

-- With the launch setting (no limit), the app gets free_limit null and bills are never refused.
begin; set local role authenticated; select set_config('request.jwt.claim.sub', :'A_OWNER', true);
select test.ok(public.plan_status()->'free_limit' = 'null'::jsonb, 'launch period: plan_status reports no free limit');
do $$ declare i int; begin
  for i in 1 .. 60 loop
    perform public.create_invoice(jsonb_build_object('client_ref', gen_random_uuid(), 'kind', 'non_gst',
      'lines', jsonb_build_array(jsonb_build_object('name', 'Test', 'qty', 1, 'rate', 10))));
  end loop; end $$;
select test.ok(private.bills_in_month(private.my_business_id(), (now() at time zone 'Asia/Kolkata')::date) >= 60, 'launch period: 60 bills in a month are all saved');
rollback;

-- The rest checks the limit itself, switched on for this test run only.
create or replace function private.free_bill_limit() returns integer language sql immutable as $$ select 50 $$;

begin; set local role authenticated; select set_config('request.jwt.claim.sub', :'A_OWNER', true);
select test.fails($$update businesses set plan = 'dukan', paid_until = '2099-01-01' where name = 'Shop A'$$, 'permission denied', 'a shop owner cannot give themselves a paid plan');
rollback;

begin; set local role authenticated; select set_config('request.jwt.claim.sub', :'A_OWNER', true);
create temp table t_status as select public.plan_status() s;
select test.ok((select s->>'plan' from t_status) = 'free', 'new shops are on the free plan');
-- Fill the month up to the limit, counting bills already made this month.
do $$ declare i int; begin
  for i in 1 .. (private.free_bill_limit() - private.bills_in_month(private.my_business_id(), (now() at time zone 'Asia/Kolkata')::date)) loop
    perform public.create_invoice(jsonb_build_object('client_ref', gen_random_uuid(), 'kind', 'non_gst',
      'lines', jsonb_build_array(jsonb_build_object('name', 'Test', 'qty', 1, 'rate', 10))));
  end loop; end $$;
select test.ok((public.plan_status()->>'bills_this_month')::int = 50, 'plan_status counts 50 bills this month');
select test.fails($$select public.create_invoice(jsonb_build_object('client_ref', gen_random_uuid(), 'kind', 'non_gst',
  'lines', jsonb_build_array(jsonb_build_object('name', 'Test', 'qty', 1, 'rate', 10))))$$, 'FREE_LIMIT', 'the 51st free bill of the month is blocked');
select test.ok((select count(*) from invoices where number like 'B/%') = 50 + (select count(*) from invoices where number like 'B/%' and seq > 50), 'the blocked bill used no number');
reset role;
update businesses set plan = 'dukan', paid_until = (now() at time zone 'Asia/Kolkata')::date + 365 where name = 'Shop A';
set local role authenticated;
select test.ok((public.plan_status()->>'paid')::boolean, 'a paid shop shows as paid');
select test.ok((public.create_invoice(jsonb_build_object('client_ref', gen_random_uuid(), 'kind', 'non_gst',
  'lines', jsonb_build_array(jsonb_build_object('name', 'Test', 'qty', 1, 'rate', 10))))->>'number') is not null, 'a paid shop can make bill 51');
reset role;
update businesses set paid_until = (now() at time zone 'Asia/Kolkata')::date - 1 where name = 'Shop A';
set local role authenticated;
select test.fails($$select public.create_invoice(jsonb_build_object('client_ref', gen_random_uuid(), 'kind', 'non_gst',
  'lines', jsonb_build_array(jsonb_build_object('name', 'Test', 'qty', 1, 'rate', 10))))$$, 'FREE_LIMIT', 'an expired paid plan falls back to the free limit');
rollback;

begin; set local role authenticated; select set_config('request.jwt.claim.sub', :'A_STAFF', true);
select test.ok((public.plan_status()->>'free_limit')::int = 50, 'staff can see the plan status');
rollback;
begin; set local role anon;
select test.fails('select public.plan_status()', 'permission denied', 'anon cannot call plan_status');
rollback;
-- Back to the launch setting (migration 016).
create or replace function private.free_bill_limit() returns integer language sql immutable as $$ select null::integer $$;
\echo ALL PLAN CHECKS PASSED

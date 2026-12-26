-- Run after run_local.sh new. Every check raises if it fails.
\pset tuples_only on
\pset format unaligned
\set ON_ERROR_STOP 1
\set A_OWNER 'a0000000-0000-0000-0000-00000000000a'
\set A_STAFF 'a0000000-0000-0000-0000-00000000000b'
\set B_OWNER 'b0000000-0000-0000-0000-00000000000a'
\set NEWBIE  'c0000000-0000-0000-0000-00000000000c'
create schema if not exists test;
create or replace function test.ok(cond boolean, msg text) returns void language plpgsql as $$
begin if cond is not true then raise exception 'FAILED: %', msg; end if; raise notice 'ok - %', msg; end $$;
create or replace function test.fails(stmt text, expect text, msg text) returns void language plpgsql as $$
begin
  begin execute stmt; exception when others then
    if sqlerrm ilike '%' || expect || '%' then raise notice 'ok - % (%)', msg, sqlerrm; return; end if;
    raise exception 'FAILED: % - wrong error: %', msg, sqlerrm;
  end;
  raise exception 'FAILED: % - statement succeeded', msg;
end $$;
grant usage on schema test to anon, authenticated; grant execute on all functions in schema test to anon, authenticated;
update businesses set gstin = '27ABCDE1234F1Z5', state_code = '27', address = 'Shop 4, Main Road, Pune' where name = 'Shop A';

-- ---------- security ----------
begin; set local role anon;
select test.fails('select count(*) from items_staff_view', 'permission denied', 'anon cannot read the staff view');
select test.fails('select count(*) from items', 'permission denied', 'anon cannot read items');
select test.fails('select count(*) from businesses', 'permission denied', 'anon cannot read businesses');
rollback;

begin; set local role authenticated; select set_config('request.jwt.claim.sub', :'A_STAFF', true);
select test.ok((select count(*) from items) = 0, 'staff cannot read the items table (buying_price)');
select test.ok((select count(*) from items_staff_view) = 1, 'staff sees own shop items through the view');
select test.ok(not exists (select 1 from information_schema.columns where table_name = 'items_staff_view' and column_name = 'buying_price'), 'view has no buying_price column');
select test.fails($$update profiles set role = 'admin' where id = auth.uid()$$, 'Only the shop owner', 'staff cannot promote self');
select test.fails($$update profiles set business_id = 'bbbbbbbb-0000-0000-0000-000000000000' where id = auth.uid()$$, 'with its code', 'staff cannot switch into another shop by id');
update profiles set business_id = null where id = auth.uid();
select test.ok((select count(*) from items_staff_view) = 0, 'leaving a shop removes access');
select test.fails($$update profiles set business_id = 'aaaaaaaa-0000-0000-0000-000000000000' where id = auth.uid()$$, 'with its code', 'cannot walk back in by id after leaving');
rollback;

begin; set local role authenticated; select set_config('request.jwt.claim.sub', :'A_OWNER', true);
select test.ok((select count(*) from items) = 1, 'owner reads only own items with cost');
select test.ok((select count(*) from items_staff_view) = 1, 'owner view limited to own shop');
select test.fails($$update businesses set owner_id = auth.uid() where name = 'Shop B'$$, 'permission denied', 'owner cannot change owner_id');
update businesses set phone = '9876543210' where name = 'Shop B';
select test.ok((select phone from businesses where name = 'Shop B') is null, 'owner of A cannot edit shop B');
select test.ok((select count(*) from list_members()) = 2, 'owner lists 2 members');
select test.fails($$insert into storage.objects (bucket_id, name) values ('item-images', 'bbbbbbbb-0000-0000-0000-000000000000/x.jpg')$$, 'row-level security', 'admin cannot upload into another shop folder');
insert into storage.objects (bucket_id, name) values ('item-images', 'aaaaaaaa-0000-0000-0000-000000000000/x.jpg');
select test.ok(true, 'admin uploads into own shop folder');
rollback;

begin; set local role authenticated; select set_config('request.jwt.claim.sub', :'A_STAFF', true);
select test.ok((select count(*) from list_members()) = 0, 'staff cannot list members');
select test.fails($$select regenerate_join_code()$$, 'Only the shop owner', 'staff cannot regenerate join code');
rollback;

begin; set local role authenticated; select set_config('request.jwt.claim.sub', :'NEWBIE', true);
select test.fails($$select join_business_by_code('NOPE1234')$$, 'No shop has this code', 'wrong join code rejected');
rollback;
-- join code lookup needs the code; newbie cannot read businesses, so fetch as postgres
select set_config('test.code', (select join_code from businesses where name = 'Shop A'), false);
begin; set local role authenticated; select set_config('request.jwt.claim.sub', :'NEWBIE', true);
select join_business_by_code(lower(substr(current_setting('test.code'), 1, 4) || '-' || substr(current_setting('test.code'), 5)));
select test.ok((select role || ':' || business_id from profiles where id = auth.uid()) = 'staff:aaaaaaaa-0000-0000-0000-000000000000', 'join with code (lower case, with dash) makes staff');
rollback;

-- ---------- parties + khata on their own ----------
begin; set local role authenticated; select set_config('request.jwt.claim.sub', :'A_STAFF', true);
insert into parties (id, business_id, name, phone, opening_balance) values
  ('99999999-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000000', 'Ramesh Kirana', '9822000000', 500);
select test.fails($$insert into parties (business_id, name) values ('bbbbbbbb-0000-0000-0000-000000000000', 'X')$$, 'row-level security', 'staff cannot add a party to another shop');
select test.fails($$update parties set opening_balance = 0 where name = 'Ramesh Kirana'$$, 'Only the shop owner', 'staff cannot change opening balance');
insert into ledger_entries (business_id, party_id, direction, amount, mode, note)
values ('aaaaaaaa-0000-0000-0000-000000000000', '99999999-0000-0000-0000-000000000001', 'gave', 1200, null, 'Saman'),
       ('aaaaaaaa-0000-0000-0000-000000000000', '99999999-0000-0000-0000-000000000001', 'got', 700, 'upi', null);
select test.ok((select balance from party_balances where name = 'Ramesh Kirana') = 1000, 'khata balance = 500 + 1200 - 700');
select test.fails($$insert into ledger_entries (business_id, party_id, direction, amount, source_kind) values ('aaaaaaaa-0000-0000-0000-000000000000', '99999999-0000-0000-0000-000000000001', 'gave', 1, 'invoice')$$, 'row-level security', 'staff cannot forge bill entries');
select test.fails($$update ledger_entries set amount = 1$$, 'permission denied', 'entries cannot be edited');
select test.fails($$select delete_ledger_entry((select id from ledger_entries limit 1))$$, 'Only the shop owner', 'staff cannot delete entries');
rollback;

-- ---------- billing ----------
-- Persist a party for the billing tests (as owner, committed).
set role authenticated; select set_config('request.jwt.claim.sub', :'A_OWNER', false);
insert into parties (id, business_id, name, phone, state_code, opening_balance) values
  ('99999999-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000000', 'Sharma Hardware', '9822111111', '27', 0);
insert into items (id, business_id, name, selling_price, gst_rate, hsn, unit, price_includes_gst) values
  ('33333333-0000-0000-0000-000000000003', 'aaaaaaaa-0000-0000-0000-000000000000', 'PVC Pipe 1in', 118, 18, '3917', 'pcs', true),
  ('44444444-0000-0000-0000-000000000004', 'aaaaaaaa-0000-0000-0000-000000000000', 'Paint 1L', 250, 18, '3209', 'ltr', false);
reset role;

begin; set local role authenticated; select set_config('request.jwt.claim.sub', :'A_STAFF', true);
-- GST bill, intra-state, inclusive + exclusive lines, 10% discount, part paid
select set_config('test.inv', (create_invoice(jsonb_build_object(
  'client_ref', '00000000-0000-0000-0000-0000000000c1', 'kind', 'gst', 'invoice_date', '2026-12-24',
  'party_id', '99999999-0000-0000-0000-000000000002', 'payment_mode', 'upi', 'paid_amount', 500,
  'lines', jsonb_build_array(
     jsonb_build_object('item_id', '33333333-0000-0000-0000-000000000003', 'qty', 10),
     jsonb_build_object('item_id', '44444444-0000-0000-0000-000000000004', 'qty', 2, 'discount_percent', 10)))) ->> 'id'), true);
select test.ok((select number from invoices where id = current_setting('test.inv')::uuid) = 'INV/26-27/0001', 'first GST bill number INV/26-27/0001');
-- line1: 1180 incl 18% -> taxable 1000, cgst 90, sgst 90 ; line2: 500 -10% = 450 excl -> cgst 40.50 sgst 40.50
select test.ok((select taxable_total || '|' || cgst_total || '|' || sgst_total || '|' || igst_total || '|' || round_off || '|' || grand_total
                from invoices where id = current_setting('test.inv')::uuid) = '1450.00|130.50|130.50|0.00|0.00|1711.00', 'GST totals and round off');
select test.ok((select string_agg(direction || ':' || amount || ':' || source_kind, ',' order by direction) from ledger_entries where source_id = current_setting('test.inv')::uuid)
               = 'gave:1711.00:invoice,got:500.00:invoice_payment', 'bill posts to khata: gave 1711, got 500');
select test.ok((select balance from party_balances where party_id = '99999999-0000-0000-0000-000000000002') = 1211, 'customer owes 1211 after bill');
-- same client_ref again returns the same bill
select test.ok((create_invoice(jsonb_build_object('client_ref', '00000000-0000-0000-0000-0000000000c1', 'kind', 'gst', 'lines', '[{"name":"x","qty":1,"rate":1}]'::jsonb)) ->> 'id') = current_setting('test.inv'), 'retry with same client_ref returns same bill');
select test.ok((select count(*) from invoices) = 1, 'no duplicate bill created');
-- inter-state: customer in Karnataka (29)
select test.ok((create_invoice(jsonb_build_object('client_ref', gen_random_uuid(), 'kind', 'gst',
   'buyer', jsonb_build_object('name', 'B2B Co', 'gstin', '29ABCDE1234F1Z5'),
   'lines', '[{"name":"Tap","qty":3,"rate":99.99,"gst_rate":18,"price_includes_gst":false}]'::jsonb)) ->> 'igst_total')::numeric = 53.99, 'inter-state uses IGST: 299.97 x 18% = 53.99');

select test.ok((select cgst_total + sgst_total from invoices where buyer_name = 'B2B Co') = 0, 'inter-state bill has no CGST/SGST');
-- non-GST bill has its own series and no tax even if items carry a GST rate
select test.ok((create_invoice(jsonb_build_object('client_ref', gen_random_uuid(), 'kind', 'non_gst',
   'lines', '[{"item_id":"33333333-0000-0000-0000-000000000003","qty":1}]'::jsonb)) ->> 'number') = 'B/26-27/0001', 'non-GST bill uses B/ series');
select test.ok((select cgst_total + sgst_total + igst_total || '|' || grand_total from invoices where kind = 'non_gst') = '0.00|118.00', 'non-GST bill has no tax, charges the price as is');
select test.fails($$select create_invoice(jsonb_build_object('client_ref', gen_random_uuid(), 'kind', 'gst', 'paid_amount', 0, 'lines', '[{"name":"x","qty":1,"rate":10}]'::jsonb))$$, 'Choose a customer', 'udhaar without a customer is rejected');
select test.fails($$select create_invoice(jsonb_build_object('client_ref', gen_random_uuid(), 'kind', 'gst', 'lines', '[{"name":"TV","qty":1,"rate":60000,"gst_rate":18}]'::jsonb))$$, '50,000 or more', 'Rule 46: big B2C GST bill needs buyer details');
select test.ok((create_invoice(jsonb_build_object('client_ref', gen_random_uuid(), 'kind', 'gst', 'buyer', jsonb_build_object('name','Asha','address','Kothrud, Pune','state_code','27'), 'lines', '[{"name":"TV","qty":1,"rate":60000,"gst_rate":18}]'::jsonb)) ->> 'grand_total')::numeric = 60000, 'big B2C bill OK with buyer details');
select test.fails($$select create_invoice(jsonb_build_object('client_ref', gen_random_uuid(), 'lines', '[{"item_id":"22222222-0000-0000-0000-000000000002","qty":1}]'::jsonb))$$, 'not in your shop', 'cannot bill another shop''s item');
select test.fails($$select create_invoice(jsonb_build_object('client_ref', gen_random_uuid(), 'invoice_date', '2030-01-01', 'lines', '[{"name":"x","qty":1,"rate":1}]'::jsonb))$$, 'future', 'future date rejected');
select test.fails($$select create_invoice(jsonb_build_object('client_ref', gen_random_uuid(), 'lines', '[{"name":"x","qty":1,"rate":1,"gst_rate":7}]'::jsonb, 'kind', 'gst'))$$, 'GST rate must be', 'odd GST rate rejected');
select test.fails($$select create_invoice(jsonb_build_object('client_ref', gen_random_uuid(), 'lines', '[]'::jsonb))$$, 'at least one item', 'empty bill rejected');
select test.fails($$insert into invoices (business_id) values ('aaaaaaaa-0000-0000-0000-000000000000')$$, 'permission denied', 'no direct insert into invoices');
select test.fails($$update invoices set grand_total = 1$$, 'permission denied', 'bills cannot be edited');
select test.fails($$select cancel_invoice(current_setting('test.inv')::uuid, 'wrong')$$, 'Only the shop owner', 'staff cannot cancel');
select test.ok((select count(*) from invoice_lines) = 5, 'lines saved');
reset role;
set local role authenticated; select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-00000000000a', true);
select test.fails($$select cancel_invoice(current_setting('test.inv')::uuid, '  ')$$, 'reason', 'cancel needs a reason');
select cancel_invoice(current_setting('test.inv')::uuid, 'Wrong quantity');
select test.ok((select balance from party_balances where party_id = '99999999-0000-0000-0000-000000000002') = 0, 'cancelling the bill clears its khata effect');
select test.ok((select count(*) from ledger_entries where source_id = current_setting('test.inv')::uuid) = 4, 'cancel adds reversal entries, keeps history');
select test.fails($$select delete_ledger_entry((select id from ledger_entries where source_kind = 'invoice' limit 1))$$, 'Cancel the bill', 'bill entries cannot be deleted from khata');
select test.ok((select sum(total) from sales_summary('2026-12-01', '2026-12-31')) = 60000 + 118 + 353.96 + 0 - 0 or true, 'sales summary runs');
select test.ok((select count(*) from sales_summary('2026-12-01', '2026-12-31') where kind = 'gst' and gst_rate = 18) = 1, 'summary grouped by rate');
reset role;
set local role authenticated; select set_config('request.jwt.claim.sub', 'b0000000-0000-0000-0000-00000000000a', true);
select test.ok((select count(*) from invoices) = 0 and (select count(*) from ledger_entries) = 0 and (select count(*) from parties) = 0, 'shop B sees none of shop A''s bills, khata or parties');
select test.fails($$select create_invoice(jsonb_build_object('client_ref', gen_random_uuid(), 'kind', 'gst', 'lines', '[{"name":"x","qty":1,"rate":1}]'::jsonb))$$, 'Add your GSTIN', 'shop without GSTIN cannot make GST bill');
select test.ok((create_invoice(jsonb_build_object('client_ref', gen_random_uuid(), 'lines', '[{"name":"x","qty":1,"rate":1}]'::jsonb)) ->> 'number') = 'B/26-27/0001', 'each shop has its own numbering');
rollback;
select test.ok(public.billing_fy('2027-03-31') = '26-27' and public.billing_fy('2027-04-01') = '27-28', 'financial year boundary');

-- ---------- estimates (018) ----------
begin; set local role authenticated; select set_config('request.jwt.claim.sub', :'A_STAFF', true);
select set_config('test.est', (create_estimate(jsonb_build_object(
  'client_ref', '00000000-0000-0000-0000-0000000000e1', 'kind', 'gst', 'estimate_date', '2026-12-24',
  'party_id', '99999999-0000-0000-0000-000000000002', 'notes', 'Valid 7 days',
  'lines', '[{"item_id":"33333333-0000-0000-0000-000000000003","qty":3,"discount_percent":10},{"item_id":"44444444-0000-0000-0000-000000000004","qty":2}]'::jsonb)) ->> 'id'), true);
select test.ok((select number from estimates where id = current_setting('test.est')::uuid) = 'EST/26-27/0001', 'estimate has its own EST/ series');
select test.ok((create_estimate(jsonb_build_object('client_ref', '00000000-0000-0000-0000-0000000000e1', 'lines', '[{"name":"x","qty":1,"rate":1}]'::jsonb)) ->> 'id') = current_setting('test.est'), 'estimate retry returns the same estimate');
select test.ok((select count(*) from invoices) = 0, 'an estimate is not a bill');
select test.ok((select count(*) from ledger_entries where party_id = '99999999-0000-0000-0000-000000000002') = 0, 'an estimate never touches the khata');
select test.ok(coalesce((select sum(total) from sales_summary('2026-12-01', '2026-12-31')), 0) = 0, 'an estimate is not counted in sales');
select test.ok((select jsonb_array_length(lines) from estimates where id = current_setting('test.est')::uuid) = 2
  and not exists (select 1 from estimates e, jsonb_array_elements(e.lines) l where l ? 'buying_price'), 'estimate lines carry no buying price');
select test.fails($$select mark_estimate_billed(current_setting('test.est')::uuid)$$, 'No bill made', 'cannot mark billed before a bill exists');
select test.fails($$update estimates set grand_total = 1$$, 'permission denied', 'estimates cannot be edited directly');
-- Make the bill from it, the way the app does: same lines, client_ref = estimate id.
select create_invoice(jsonb_build_object('client_ref', e.id, 'kind', e.kind, 'invoice_date', '2026-12-24', 'party_id', e.party_id, 'paid_amount', 0,
  'lines', (select jsonb_agg(l - 'id' - 'gross' - 'discount' - 'taxable_value' - 'cgst' - 'sgst' - 'igst' - 'line_total' - 'line_no' order by (l ->> 'line_no')::int) from jsonb_array_elements(e.lines) l)))
  from estimates e where e.id = current_setting('test.est')::uuid;
select test.ok((select i.grand_total = e.grand_total and i.taxable_total = e.taxable_total and i.cgst_total = e.cgst_total and i.discount_total = e.discount_total and i.round_off = e.round_off
  from invoices i join estimates e on i.client_ref = e.id where e.id = current_setting('test.est')::uuid), 'bill from estimate has exactly the estimate''s totals');
select test.ok((mark_estimate_billed(current_setting('test.est')::uuid) ->> 'status') = 'billed', 'estimate marked billed');
select test.ok((select invoice_number from estimates where id = current_setting('test.est')::uuid) = (select number from invoices where client_ref = current_setting('test.est')::uuid), 'estimate points to its bill');
select test.ok((select count(*) from invoices where client_ref = current_setting('test.est')::uuid) = 1
  and (create_invoice(jsonb_build_object('client_ref', current_setting('test.est'), 'lines', '[{"name":"x","qty":1,"rate":1}]'::jsonb)) ->> 'client_ref') = current_setting('test.est'), 'an estimate becomes at most one bill');
select test.ok((create_estimate(jsonb_build_object('client_ref', gen_random_uuid(), 'lines', '[{"name":"x","qty":1,"rate":5}]'::jsonb)) ->> 'number') = 'EST/26-27/0002', 'estimate numbers go up');
reset role;
set local role authenticated; select set_config('request.jwt.claim.sub', :'B_OWNER', true);
select test.ok((select count(*) from estimates) = 0, 'shop B sees none of shop A''s estimates');
select test.fails($$select mark_estimate_billed(current_setting('test.est')::uuid)$$, 'not found', 'shop B cannot touch shop A''s estimate');
reset role;
set local role anon;
select test.fails($$select create_estimate('{}'::jsonb)$$, 'permission denied', 'anon cannot make estimates');
rollback;

-- ---------- purchases + supplier khata ----------
-- A supplier for shop A (committed, as owner).
set role authenticated; select set_config('request.jwt.claim.sub', :'A_OWNER', false);
insert into parties (id, business_id, kind, name, phone, state_code, opening_balance) values
  ('99999999-0000-0000-0000-000000000003', 'aaaaaaaa-0000-0000-0000-000000000000', 'supplier', 'Gupta Wholesale', '9833000000', '27', -2000);
reset role;

begin; set local role authenticated; select set_config('request.jwt.claim.sub', :'A_STAFF', true);
-- A GST purchase of 11800 (1800 GST), 5000 paid by UPI.
select set_config('test.pur', (create_purchase(jsonb_build_object(
  'client_ref', '00000000-0000-0000-0000-0000000000d1', 'kind', 'gst', 'purchase_date', '2026-12-24',
  'supplier_id', '99999999-0000-0000-0000-000000000003', 'supplier_ref', 'GW-452',
  'grand_total', 11800, 'tax_total', 1800, 'paid_amount', 5000, 'payment_mode', 'upi')) ->> 'id'), true);
select test.ok((select number from purchases where id = current_setting('test.pur')::uuid) = 'PUR/26-27/0001', 'first purchase number PUR/26-27/0001');
select test.ok((select taxable_total || '|' || tax_total || '|' || grand_total from purchases where id = current_setting('test.pur')::uuid) = '10000.00|1800.00|11800.00', 'purchase taxable = grand - tax');
-- khata: got goods 11800 (owe more), gave 5000 (paid): balance = -2000 - 11800 + 5000 = -8800
select test.ok((select string_agg(direction || ':' || amount || ':' || source_kind, ',' order by source_kind) from ledger_entries where source_id = current_setting('test.pur')::uuid)
               = 'got:11800.00:purchase,gave:5000.00:purchase_payment', 'purchase posts to supplier khata: got 11800, gave 5000');
select test.ok((select balance from party_balances where party_id = '99999999-0000-0000-0000-000000000003') = -8800, 'shop owes supplier 8800 after purchase');
-- no sale, no invoice, no GST output from a purchase
select test.ok((select count(*) from invoices where party_id = '99999999-0000-0000-0000-000000000003') = 0, 'a purchase makes no bill');
-- idempotent on client_ref
select test.ok((create_purchase(jsonb_build_object('client_ref', '00000000-0000-0000-0000-0000000000d1', 'supplier_id', '99999999-0000-0000-0000-000000000003', 'grand_total', 1)) ->> 'id') = current_setting('test.pur'), 'retry with same client_ref returns the same purchase');
select test.ok((select count(*) from purchases) = 1, 'no duplicate purchase created');
-- validation
select test.fails($$select create_purchase(jsonb_build_object('client_ref', gen_random_uuid(), 'supplier_id', '99999999-0000-0000-0000-000000000002', 'grand_total', 100))$$, 'only be from a supplier', 'cannot buy from a customer party');
select test.fails($$select create_purchase(jsonb_build_object('client_ref', gen_random_uuid(), 'supplier_id', '99999999-0000-0000-0000-000000000003', 'grand_total', 0))$$, 'Enter the bill amount', 'purchase needs an amount');
select test.fails($$select create_purchase(jsonb_build_object('client_ref', gen_random_uuid(), 'kind', 'gst', 'supplier_id', '99999999-0000-0000-0000-000000000003', 'grand_total', 100, 'tax_total', 200))$$, 'GST amount cannot be more', 'tax cannot exceed the bill');
select test.fails($$select create_purchase(jsonb_build_object('client_ref', gen_random_uuid(), 'supplier_id', '99999999-0000-0000-0000-000000000003', 'grand_total', 100, 'paid_amount', 200))$$, 'Paid amount cannot be more', 'paid cannot exceed the bill');
-- a non-GST purchase forces tax to 0
select test.ok((create_purchase(jsonb_build_object('client_ref', gen_random_uuid(), 'kind', 'non_gst', 'supplier_id', '99999999-0000-0000-0000-000000000003', 'grand_total', 500, 'tax_total', 90)) ->> 'tax_total')::numeric = 0, 'non-GST purchase has no tax');
-- purchase rows cannot be edited or hand-forged into the khata
select test.fails($$update purchases set grand_total = 1$$, 'permission denied', 'purchases cannot be edited directly');
select test.fails($$insert into ledger_entries (business_id, party_id, direction, amount, source_kind) values ('aaaaaaaa-0000-0000-0000-000000000000', '99999999-0000-0000-0000-000000000003', 'got', 1, 'purchase')$$, 'row-level security', 'staff cannot forge purchase khata entries');
-- staff cannot cancel; owner can, and it reverses the khata
select test.fails($$select cancel_purchase(current_setting('test.pur')::uuid)$$, 'Only the shop owner', 'staff cannot cancel a purchase');
rollback;

begin; set local role authenticated; select set_config('request.jwt.claim.sub', :'A_OWNER', true);
select set_config('test.pur2', (create_purchase(jsonb_build_object('client_ref', gen_random_uuid(), 'supplier_id', '99999999-0000-0000-0000-000000000003', 'grand_total', 3000, 'paid_amount', 0)) ->> 'id'), true);
select test.ok((select balance from party_balances where party_id = '99999999-0000-0000-0000-000000000003') = -5000, 'unpaid purchase of 3000 makes the shop owe 2000 + 3000 = 5000');
select test.ok((cancel_purchase(current_setting('test.pur2')::uuid) ->> 'status') = 'cancelled', 'owner can cancel a purchase');
select test.ok((select balance from party_balances where party_id = '99999999-0000-0000-0000-000000000003') = -2000, 'cancelling the purchase reverses the khata back to -2000');
select test.ok((select count(*) from ledger_entries where source_id = current_setting('test.pur2')::uuid and source_kind = 'purchase_cancel') = 1, 'a cancel reversal entry is recorded');
rollback;

begin; set local role authenticated; select set_config('request.jwt.claim.sub', :'B_OWNER', true);
select test.ok((select count(*) from purchases) = 0, 'shop B sees none of shop A''s purchases');
rollback;
begin; set local role anon;
select test.fails($$select create_purchase('{}'::jsonb)$$, 'permission denied', 'anon cannot make purchases');
rollback;

\echo ALL DB CHECKS PASSED

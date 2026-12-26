-- Screenshot data for the home page: a hardware and paint shop, the segment we sell to first.
-- Applied on top of demo_seed.sql in a throwaway local database. Never run against production.
update businesses set name='Shree Ganesh Hardware & Paints', legal_name='Shree Ganesh Traders',
  address='12, Station Road, Hadapsar, Pune 411028', upi_id=null, bill_footer='Thank you. Goods once sold will be exchanged within 7 days with bill.'
 where id='aaaaaaaa-0000-0000-0000-000000000000';
delete from items where business_id='aaaaaaaa-0000-0000-0000-000000000000';
insert into items (business_id,name,category,buying_price,selling_price,discount_percent,hsn,gst_rate,unit) values
 ('aaaaaaaa-0000-0000-0000-000000000000','PVC Pipe 1 inch, 3 m','Plumbing',165,210,0,'3917',18,'pcs'),
 ('aaaaaaaa-0000-0000-0000-000000000000','CPVC Elbow 3/4 inch','Plumbing',9,14,0,'3917',18,'pcs'),
 ('aaaaaaaa-0000-0000-0000-000000000000','Brass Ball Valve 1/2 inch','Sanitary',240,320,5,'8481',18,'pcs'),
 ('aaaaaaaa-0000-0000-0000-000000000000','Copper Wire 1.5 sq mm, 90 m','Electrical',1480,1850,5,'8544',18,'roll'),
 ('aaaaaaaa-0000-0000-0000-000000000000','Modular Switch 6A','Electrical',38,55,0,'8536',18,'pcs'),
 ('aaaaaaaa-0000-0000-0000-000000000000','LED Bulb 9W','Electrical',62,99,0,'8539',18,'pcs'),
 ('aaaaaaaa-0000-0000-0000-000000000000','Wall Putty 20 kg','Paint',620,780,0,'3214',18,'bag'),
 ('aaaaaaaa-0000-0000-0000-000000000000','Enamel Paint White 1 L','Paint',290,365,0,'3208',18,'can'),
 ('aaaaaaaa-0000-0000-0000-000000000000','Cement 50 kg','Building material',345,390,0,'2523',28,'bag'),
 ('aaaaaaaa-0000-0000-0000-000000000000','Screw 1 inch (box of 100)','Hardware',45,70,0,'7318',18,'box');
update parties set name='Patil Construction', address='Magarpatta, Pune' where name='Ramesh Patil';
update parties set name='Anil Electricals', phone='9123456780' where name='Sunita Joshi';
update parties set name='Mahalaxmi Pipes Distributors' where name='Gupta Wholesale';
update parties set name='Kaveri Interiors' where name='Kaveri Caterers';

-- A few of today's bills, made through the same function the app uses.
select set_config('request.jwt.claims', '{"sub":"a0000000-0000-0000-0000-00000000000a","role":"authenticated"}', false);
select public.create_invoice(jsonb_build_object('client_ref', gen_random_uuid(), 'kind', 'gst',
  'party_id', (select id from parties where name='Anil Electricals'), 'payment_mode', 'upi',
  'lines', jsonb_build_array(
    jsonb_build_object('item_id', (select id from items where name='Copper Wire 1.5 sq mm, 90 m'), 'qty', 2),
    jsonb_build_object('item_id', (select id from items where name='Modular Switch 6A'), 'qty', 12))));
select public.create_invoice(jsonb_build_object('client_ref', gen_random_uuid(), 'kind', 'non_gst', 'payment_mode', 'cash',
  'lines', jsonb_build_array(
    jsonb_build_object('item_id', (select id from items where name='LED Bulb 9W'), 'qty', 4),
    jsonb_build_object('item_id', (select id from items where name='Screw 1 inch (box of 100)'), 'qty', 1))));
select public.create_invoice(jsonb_build_object('client_ref', gen_random_uuid(), 'kind', 'gst',
  'party_id', (select id from parties where name='Patil Construction'), 'payment_mode', 'cash', 'paid_amount', 3000,
  'lines', jsonb_build_array(
    jsonb_build_object('item_id', (select id from items where name='Cement 50 kg'), 'qty', 10),
    jsonb_build_object('item_id', (select id from items where name='Wall Putty 20 kg'), 'qty', 3))));
insert into ledger_entries (business_id, party_id, direction, amount, mode, note)
 select 'aaaaaaaa-0000-0000-0000-000000000000', id, 'got', 2000, 'upi', 'Part payment' from parties where name='Patil Construction';
select set_config('request.jwt.claims', '', false);

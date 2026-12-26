insert into auth.users values
 ('a0000000-0000-0000-0000-00000000000a','owner@a.in'),('a0000000-0000-0000-0000-00000000000b','staff@a.in'),
 ('b0000000-0000-0000-0000-00000000000a','owner@b.in'),('c0000000-0000-0000-0000-00000000000c','new@x.in');
insert into businesses (id,name,owner_id) values
 ('aaaaaaaa-0000-0000-0000-000000000000','Shop A','a0000000-0000-0000-0000-00000000000a'),
 ('bbbbbbbb-0000-0000-0000-000000000000','Shop B','b0000000-0000-0000-0000-00000000000a');
update profiles set business_id='aaaaaaaa-0000-0000-0000-000000000000', role='admin' where id='a0000000-0000-0000-0000-00000000000a';
update profiles set business_id='aaaaaaaa-0000-0000-0000-000000000000' where id='a0000000-0000-0000-0000-00000000000b';
update profiles set business_id='bbbbbbbb-0000-0000-0000-000000000000', role='admin' where id='b0000000-0000-0000-0000-00000000000a';
insert into items (id,business_id,name,buying_price,selling_price) values
 ('11111111-0000-0000-0000-000000000001','aaaaaaaa-0000-0000-0000-000000000000','Rice 5kg',300,350),
 ('22222222-0000-0000-0000-000000000002','bbbbbbbb-0000-0000-0000-000000000000','Cement',350,420);
insert into storage.buckets values ('item-images','item-images',true) on conflict do nothing;

-- Demo data for browser tests: a GST-registered kirana in Pune with real-looking items and customers.
update businesses set name='Sharma General Store', legal_name='Sharma Traders', gstin='27AAPFS1234K1ZW', state_code='27',
  address='Shop 4, Laxmi Road, Pune 411030', phone='9822012345', upi_id='sharmatraders@upi', bill_footer='Goods once sold will not be taken back'
 where id='aaaaaaaa-0000-0000-0000-000000000000';
update items set name='Basmati Rice 5kg', category='Grocery', hsn='1006', gst_rate=5, unit='bag' where id='11111111-0000-0000-0000-000000000001';
insert into items (business_id,name,category,buying_price,selling_price,discount_percent,hsn,gst_rate,unit) values
 ('aaaaaaaa-0000-0000-0000-000000000000','Fortune Sunflower Oil 1L','Grocery',128,155,0,'1512',5,'pcs'),
 ('aaaaaaaa-0000-0000-0000-000000000000','Tata Salt 1kg','Grocery',22,28,0,'2501',0,'pcs'),
 ('aaaaaaaa-0000-0000-0000-000000000000','Surf Excel 1kg','Home care',105,135,5,'3402',18,'pcs'),
 ('aaaaaaaa-0000-0000-0000-000000000000','Colgate Strong Teeth 200g','Personal care',88,110,0,'3306',18,'pcs'),
 ('aaaaaaaa-0000-0000-0000-000000000000','Aashirvaad Atta 10kg','Grocery',390,465,0,'1101',5,'bag'),
 ('aaaaaaaa-0000-0000-0000-000000000000','Parle-G 800g','Snacks',72,90,0,'1905',18,'pcs'),
 ('aaaaaaaa-0000-0000-0000-000000000000','Toor Dal 1kg','Grocery',140,168,0,'0713',0,'kg');
insert into parties (business_id,kind,name,phone,state_code,address,opening_balance) values
 ('aaaaaaaa-0000-0000-0000-000000000000','customer','Ramesh Patil','9876543210','27','Kasba Peth, Pune',1200),
 ('aaaaaaaa-0000-0000-0000-000000000000','customer','Sunita Joshi','9123456780','27',null,0),
 ('aaaaaaaa-0000-0000-0000-000000000000','supplier','Gupta Wholesale','9988776655','27','Market Yard, Pune',-8500);
insert into parties (business_id,kind,name,phone,gstin,state_code,address) values
 ('aaaaaaaa-0000-0000-0000-000000000000','customer','Kaveri Caterers','9740011223','29AABCK9999M1ZC','29','Indiranagar, Bengaluru');

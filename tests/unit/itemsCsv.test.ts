import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toCsv, parseCsv } from '../../src/lib/csv.ts';
import { itemsToCsv, parseItemsCsv } from '../../src/modules/catalog/itemsCsv.ts';

test('CSV round-trips values with commas, quotes and newlines', () => {
  const rows = [
    ['Name', 'Note'],
    ['Atta, 10kg', 'say "hi"'],
    ['Line\nbreak', '1,234'],
  ];
  const parsed = parseCsv(toCsv(rows));
  assert.deepEqual(parsed, rows);
});

test('parseCsv strips a BOM and ignores a trailing newline', () => {
  const rows = parseCsv('\ufeffName,Price\r\nSalt,20\r\n');
  assert.deepEqual(rows, [['Name', 'Price'], ['Salt', '20']]);
});

const item = (over: any = {}) => ({
  id: 'x', business_id: 'b', name: 'Thing', category: 'Grocery', selling_price: 100, discount_percent: 0,
  image_path: null, hsn: '1101', gst_rate: 5, unit: 'bag', price_includes_gst: true, created_at: '', updated_at: '', buying_price: 80, ...over,
});

test('export quotes a name that has a comma and keeps cost only when asked', () => {
  const csv = itemsToCsv([item({ name: 'Rice, Basmati' })], { withCost: true });
  assert.ok(csv.includes('"Rice, Basmati"'));
  assert.ok(csv.includes('Buying price') && csv.trim().endsWith('80'));
  const noCost = itemsToCsv([item()], { withCost: false });
  assert.ok(!noCost.includes('Buying price') && !/\b80\b/.test(noCost));
});

test('import maps headers in any order, with aliases and defaults', () => {
  const csv = 'Rate,Item name,Tax %,Unit\n45,Loose Sugar,5,kg\n';
  const { inputs, total } = parseItemsCsv(csv);
  assert.equal(total, 1);
  assert.equal(inputs.length, 1);
  assert.deepEqual(
    { name: inputs[0].name, selling_price: inputs[0].selling_price, gst_rate: inputs[0].gst_rate, unit: inputs[0].unit, price_includes_gst: inputs[0].price_includes_gst },
    { name: 'Loose Sugar', selling_price: 45, gst_rate: 5, unit: 'kg', price_includes_gst: true },
  );
});

test('import skips rows with no name or a bad price, and reports why', () => {
  const csv = 'Name,Selling price\nGood,100\n,50\nBadPrice,abc\n';
  const { inputs, errors, total } = parseItemsCsv(csv);
  assert.equal(total, 3);
  assert.deepEqual(inputs.map((i) => i.name), ['Good']);
  assert.equal(errors.length, 2);
  assert.ok(errors.some((e) => e.includes('no name')) && errors.some((e) => e.includes('BadPrice')));
});

test('import needs a Name and a Selling price column', () => {
  const { inputs, errors } = parseItemsCsv('Name,Qty\nThing,3\n');
  assert.equal(inputs.length, 0);
  assert.ok(errors[0].includes('Selling price'));
});

test('import strips ₹ and commas from numbers and caps discount at 100', () => {
  const { inputs } = parseItemsCsv('Name,Price,Discount %\nBag,"₹1,250",150\n');
  assert.equal(inputs[0].selling_price, 1250);
  assert.equal(inputs[0].discount_percent, 100);
});

test('import treats "No"/"exclusive" as GST-exclusive', () => {
  const { inputs } = parseItemsCsv('Name,Price,Price includes GST\nA,10,No\nB,10,Yes\n');
  assert.equal(inputs[0].price_includes_gst, false);
  assert.equal(inputs[1].price_includes_gst, true);
});

import { stockToCsv } from '../../src/modules/catalog/itemsCsv.ts';
import { isLowStock, isOutOfStock } from '../../src/modules/catalog/stockLogic.ts';

const mk = (over = {}) => ({ name: 'Rice', unit: 'kg', stock_qty: 10, reorder_level: null, buying_price: null, track_stock: true, ...over }) as any;

test('stockToCsv: owner version adds a stock-value column', () => {
  const csv = stockToCsv([mk({ stock_qty: 4, buying_price: 25 })], { withValue: true });
  const rows = parseCsv(csv);
  assert.deepEqual(rows[0], ['Name', 'Unit', 'In stock', 'Reorder level', 'Stock value']);
  assert.deepEqual(rows[1], ['Rice', 'kg', '4', '', '100']);
});

test('stockToCsv: staff version omits the value column', () => {
  const rows = parseCsv(stockToCsv([mk({ reorder_level: 5 })], {}));
  assert.deepEqual(rows[0], ['Name', 'Unit', 'In stock', 'Reorder level']);
  assert.deepEqual(rows[1], ['Rice', 'kg', '10', '5']);
});

test('isLowStock / isOutOfStock respect track_stock and reorder level', () => {
  assert.equal(isOutOfStock(mk({ stock_qty: 0 })), true);
  assert.equal(isOutOfStock(mk({ stock_qty: 0, track_stock: false })), false);
  assert.equal(isLowStock(mk({ stock_qty: 3, reorder_level: 5 })), true);
  assert.equal(isLowStock(mk({ stock_qty: 6, reorder_level: 5 })), false);
  assert.equal(isLowStock(mk({ stock_qty: 3, reorder_level: null })), false);
});

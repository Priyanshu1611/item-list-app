import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeBill, computeLine, financialYear, isInterState } from '../../src/modules/billing/gst.ts';
import { isValidGstin } from '../../src/lib/gstin.ts';
import { amountInWords } from '../../src/modules/billing/amountInWords.ts';
import { groupIndian, rupees, todayIST, parseAmount, whatsappNumber, qty } from '../../src/lib/format.ts';

test('inclusive price splits into taxable value and equal CGST/SGST', () => {
  const r = computeLine({ qty: 10, rate: 118, gstRate: 18, priceIncludesGst: true }, 'gst', false);
  assert.deepEqual(r, { gross: 1180, discount: 0, taxable: 1000, cgst: 90, sgst: 90, igst: 0, total: 1180 });
});

test('exclusive price with discount adds tax on top', () => {
  const r = computeLine({ qty: 2, rate: 250, discountPercent: 10, gstRate: 18, priceIncludesGst: false }, 'gst', false);
  assert.deepEqual(r, { gross: 500, discount: 50, taxable: 450, cgst: 40.5, sgst: 40.5, igst: 0, total: 531 });
});

test('bill totals match the database test bill', () => {
  const t = computeBill([
    { qty: 10, rate: 118, gstRate: 18, priceIncludesGst: true },
    { qty: 2, rate: 250, discountPercent: 10, gstRate: 18, priceIncludesGst: false },
  ], 'gst', false);
  assert.equal(t.taxable, 1450); assert.equal(t.cgst, 130.5); assert.equal(t.sgst, 130.5);
  assert.equal(t.roundOff, 0); assert.equal(t.grandTotal, 1711);
  assert.deepEqual(t.byRate, [{ rate: 18, taxable: 1450, cgst: 130.5, sgst: 130.5, igst: 0 }]);
});

test('inter-state uses IGST', () => {
  const r = computeLine({ qty: 3, rate: 99.99, gstRate: 18, priceIncludesGst: false }, 'gst', true);
  assert.equal(r.igst, 53.99); assert.equal(r.cgst, 0); assert.equal(r.total, 353.96);
});

test('non-GST bill ignores GST rate', () => {
  const t = computeBill([{ qty: 1, rate: 118, gstRate: 18 }], 'non_gst', false);
  assert.equal(t.grandTotal, 118); assert.equal(t.cgst + t.sgst + t.igst, 0);
});

test('loose quantities and paise round like Postgres', () => {
  const r = computeLine({ qty: 0.255, rate: 1.01 }, 'non_gst', false); // 0.25755 -> 0.26
  assert.equal(r.gross, 0.26);
  const t = computeBill([{ qty: 1, rate: 10.5 }], 'non_gst', false);
  assert.equal(t.grandTotal, 11); assert.equal(t.roundOff, 0.5);
  const t2 = computeBill([{ qty: 1, rate: 10.49 }], 'non_gst', false);
  assert.equal(t2.grandTotal, 10); assert.equal(t2.roundOff, -0.49);
});

test('financial year and inter-state rules', () => {
  assert.equal(financialYear(new Date(2026, 11, 24)), '26-27');
  assert.equal(financialYear(new Date(2027, 2, 31)), '26-27');
  assert.equal(financialYear(new Date(2027, 3, 1)), '27-28');
  assert.equal(isInterState('gst', '27', '29'), true);
  assert.equal(isInterState('gst', '27', null), false);
  assert.equal(isInterState('non_gst', '27', '29'), false);
});

test('GSTIN check digit', () => {
  assert.equal(isValidGstin('27AAPFU0939F1ZV'), true);  // published sample GSTIN
  assert.equal(isValidGstin('27AAPFU0939F1ZW'), false); // wrong check digit
  assert.equal(isValidGstin('27aapfu0939f1zv'), true);
  assert.equal(isValidGstin('hello'), false);
});

test('amount in words, Indian system', () => {
  assert.equal(amountInWords(1711), 'One Thousand Seven Hundred Eleven Rupees Only');
  assert.equal(amountInWords(123405.5), 'One Lakh Twenty Three Thousand Four Hundred Five Rupees and Fifty Paise Only');
  assert.equal(amountInWords(10000000), 'One Crore Rupees Only');
  assert.equal(amountInWords(1), 'One Rupee Only');
  assert.equal(amountInWords(0), 'Zero Rupees Only');
});

test('Indian money formatting', () => {
  assert.equal(groupIndian('1234567'), '12,34,567');
  assert.equal(rupees(123456.5), '₹1,23,456.50');
  assert.equal(rupees(1200), '₹1,200');
  assert.equal(rupees(-50), '-₹50');
  assert.equal(rupees(999), '₹999');
  assert.equal(qty(0.25), '0.25'); assert.equal(qty(2), '2');
  assert.equal(parseAmount('1,200.50'), 1200.5); assert.equal(parseAmount(''), null); assert.ok(Number.isNaN(parseAmount('12a')));
  assert.equal(whatsappNumber('98220 00000'), '919822000000'); assert.equal(whatsappNumber('123'), null);
});

test('today in India regardless of device time zone', () => {
  // 20:00 UTC on 24 Dec is 01:30 on 25 Dec in India
  assert.equal(todayIST(new Date(Date.UTC(2026, 11, 24, 20, 0))), '2026-12-25');
  assert.equal(todayIST(new Date(Date.UTC(2026, 11, 24, 10, 0))), '2026-12-24');
});

test('inclusive shelf price stays the line total (₹350 never becomes ₹349.99)', () => {
  const intra = computeLine({ qty: 1, rate: 350, gstRate: 5, priceIncludesGst: true }, 'gst', false);
  assert.deepEqual([intra.taxable, intra.cgst, intra.sgst, intra.total], [333.34, 8.33, 8.33, 350]);
  const inter = computeLine({ qty: 1, rate: 350, gstRate: 5, priceIncludesGst: true }, 'gst', true);
  assert.deepEqual([inter.taxable, inter.igst, inter.total], [333.33, 16.67, 350]);
  for (let p = 1; p <= 2000; p += 7) for (const g of [3, 5, 12, 18, 28, 40]) {
    assert.equal(computeLine({ qty: 1, rate: p, gstRate: g }, 'gst', false).total, p);
    assert.equal(computeLine({ qty: 1, rate: p, gstRate: g }, 'gst', true).total, p);
  }
});

// Delivery challan prints as a non-tax-invoice document (migration 025 / DELIVERY_CHALLAN).
import { invoiceTitle, invoiceHtml, invoiceText } from '../../src/modules/billing/invoiceHtml.ts';

const challanFixture = () => {
  const seller = { name: 'Demo Traders', trade_name: 'Demo Traders', gstin: '09ABCDE1234F1Z5', state_code: '09', address: 'Lucknow', phone: '9999999999', upi_id: 'demo@upi', footer: null };
  const inv: any = {
    id: 'c1', business_id: 'b1', kind: 'gst', number: 'DC/26-27/0001', invoice_date: '2026-12-26', fy: '26-27',
    party_id: null, seller, buyer_name: 'Ramesh', buyer_phone: null, buyer_gstin: null, buyer_address: null, buyer_state_code: '09',
    place_of_supply: '09', is_inter_state: false, line_count: 1,
    gross_total: 1180, discount_total: 0, taxable_total: 1000, cgst_total: 90, sgst_total: 90, igst_total: 0,
    round_off: 0, grand_total: 1180, paid_amount: 0, payment_mode: null, notes: null, status: 'issued', cancel_reason: null,
    created_at: '2026-12-26T00:00:00Z', doc: 'challan',
  };
  const lines: any = [{ id: 'l1', line_no: 1, item_id: null, name: 'Cement bag', hsn: '2523', unit: 'bag', qty: 10, rate: 118, price_includes_gst: true, discount_percent: 0, gst_rate: 18, gross: 1180, discount: 0, taxable_value: 1000, cgst: 90, sgst: 90, igst: 0, line_total: 1180 }];
  return { inv, lines };
};

test('delivery challan prints as a challan, not a tax invoice', () => {
  const { inv, lines } = challanFixture();
  assert.equal(invoiceTitle(inv), 'Delivery Challan');
  const html = invoiceHtml(inv, lines, 'a4');
  assert.match(html, /Delivery Challan/);
  assert.match(html, /Delivery challan, not a tax invoice/);
  assert.match(html, /Challan no\./);
  assert.ok(!/Scan to pay/.test(html), 'a challan shows no UPI pay QR');
  assert.ok(!/Balance due/.test(html), 'a challan shows no balance due');
  const text = invoiceText(inv, lines);
  assert.match(text, /Delivery Challan DC\/26-27\/0001/);
  assert.match(text, /Delivery challan, not a tax invoice/);
});

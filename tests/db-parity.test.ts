// Random bills priced by the app (gst.ts) and by the database (create_invoice)
// must agree to the paisa. Needs the local test database from supabase/tests/run_local.sh.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { computeBill, GST_RATES, type BillKind, type LineInput } from '../src/modules/billing/gst.ts';

let seed = 20261224;
const rand = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const pick = <T,>(a: readonly T[]) => a[Math.floor(rand() * a.length)];

test('app and database compute identical bills', () => {
  const bills: { kind: BillKind; inter: boolean; lines: LineInput[] }[] = [];
  for (let b = 0; b < 400; b++) {
    const n = 1 + Math.floor(rand() * 6);
    const lines: LineInput[] = [];
    for (let i = 0; i < n; i++) {
      lines.push({
        qty: pick([1, 2, 3, 0.25, 0.5, 1.5, 0.125, 12, 0.333, 7.777]),
        rate: Math.round(rand() * 500000) / 100,
        discountPercent: pick([0, 0, 0, 5, 7.5, 10, 12.25, 33.33]),
        gstRate: pick(GST_RATES),
        priceIncludesGst: rand() > 0.4,
      });
    }
    bills.push({ kind: rand() > 0.3 ? 'gst' : 'non_gst', inter: rand() > 0.7, lines });
  }
  const sql = [
    `update businesses set gstin = '27ABCDE1234F1Z5', state_code = '27' where name = 'Shop A';`,
    `set role authenticated; select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-00000000000a', false);`,
    ...bills.map((b) => `select (create_invoice('${JSON.stringify({
      client_ref: crypto.randomUUID(), kind: b.kind,
      buyer: b.inter ? { name: 'X', address: 'Y', state_code: '29' } : { name: 'X', address: 'Y', state_code: '27' },
      lines: b.lines.map((l) => ({ name: 'Item', qty: l.qty, rate: l.rate, discount_percent: l.discountPercent, gst_rate: l.gstRate, price_includes_gst: l.priceIncludesGst })),
    })}'::jsonb) - 'seller')::text;`),
  ].join('\n');
  const out = execFileSync('psql', ['-h', '/tmp', '-p', '54329', '-U', 'postgres', '-d', 't', '-At', '-q', '-v', 'ON_ERROR_STOP=1'], { input: sql, encoding: 'utf8', maxBuffer: 64 << 20 });
  const rows = out.trim().split('\n').filter((l) => l.startsWith('{')).map((l) => JSON.parse(l));
  assert.equal(rows.length, bills.length);
  rows.forEach((row, i) => {
    const t = computeBill(bills[i].lines, bills[i].kind, bills[i].kind === 'gst' && bills[i].inter);
    const got = [t.taxable, t.cgst, t.sgst, t.igst, t.roundOff, t.grandTotal];
    const want = [row.taxable_total, row.cgst_total, row.sgst_total, row.igst_total, row.round_off, row.grand_total].map(Number);
    assert.deepEqual(got, want, `bill ${i}: ${JSON.stringify(bills[i])}`);
  });
});

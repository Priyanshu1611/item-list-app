/**
 * Bill maths. Pure, no imports, so it runs the same in the app, in tests and
 * mirrors create_invoice() in supabase/migrations/008_billing.sql step for step.
 * Everything is done in whole paise with BigInt, so there are no floating point
 * surprises: the screen always shows exactly what the server will save.
 */

export type BillKind = 'gst' | 'non_gst';

import { GST_RATES } from '../../lib/gstin';
export { GST_RATES };

export interface LineInput {
  qty: number;              // up to 3 decimals (kg, litre)
  rate: number;             // price per unit in rupees, as typed
  discountPercent?: number; // 0 to 100
  gstRate?: number;         // one of GST_RATES
  priceIncludesGst?: boolean;
}

export interface LineResult {
  gross: number; discount: number; taxable: number;
  cgst: number; sgst: number; igst: number; total: number;
}

export interface BillTotals {
  lines: LineResult[];
  gross: number; discount: number; taxable: number;
  cgst: number; sgst: number; igst: number;
  roundOff: number; grandTotal: number;
  /** Tax per GST rate, for the tax table printed on GST bills. */
  byRate: { rate: number; taxable: number; cgst: number; sgst: number; igst: number }[];
}

/** a / b rounded half away from zero, like Postgres round(numeric). */
function divRound(a: bigint, b: bigint): bigint {
  const neg = (a < 0n) !== (b < 0n);
  const aa = a < 0n ? -a : a;
  const bb = b < 0n ? -b : b;
  const q = (aa * 2n + bb) / (bb * 2n);
  return neg ? -q : q;
}

/** Decimal number to a scaled integer, e.g. scaled(12.345, 1000) = 12345n. Rounds like Postgres. */
function scaled(value: number, scale: number): bigint {
  if (!Number.isFinite(value)) return 0n;
  // toFixed works on the decimal text, so 1.005 stays 1.005 rather than 1.00499...
  const digits = Math.round(Math.log10(scale));
  const text = Math.abs(value).toFixed(Math.min(digits + 6, 20));
  const [whole, frac = ''] = text.split('.');
  const keep = frac.slice(0, digits).padEnd(digits, '0');
  const next = frac.charAt(digits);
  let n = BigInt(whole) * BigInt(scale) + BigInt(keep || '0');
  if (next !== '' && Number(next) >= 5) n += 1n;
  return value < 0 ? -n : n;
}

const toRupees = (paise: bigint) => Number(paise) / 100;

export function computeLine(line: LineInput, kind: BillKind, interState: boolean): LineResult {
  const qtyM = scaled(line.qty, 1000);
  const rateP = scaled(line.rate, 100);
  const discBp = scaled(line.discountPercent ?? 0, 100);
  const gstBp = kind === 'gst' ? scaled(line.gstRate ?? 0, 100) : 0n;
  const incl = line.priceIncludesGst ?? true;

  const gross = divRound(qtyM * rateP, 1000n);
  const discount = divRound(gross * discBp, 10000n);
  const amount = gross - discount;
  let taxable: bigint, cgst = 0n, sgst = 0n, igst = 0n;
  if (incl) {
    // Shelf price already has GST: take the tax out of it, so the line still totals
    // exactly the shelf price (a ₹350 item never shows as ₹349.99).
    if (interState) igst = divRound(amount * gstBp, 10000n + gstBp);
    else { cgst = divRound(amount * gstBp, 2n * (10000n + gstBp)); sgst = cgst; }
    taxable = amount - cgst - sgst - igst;
  } else {
    taxable = amount;
    if (interState) igst = divRound(taxable * gstBp, 10000n);
    else { cgst = divRound(taxable * gstBp, 20000n); sgst = cgst; }
  }

  return {
    gross: toRupees(gross), discount: toRupees(discount), taxable: toRupees(taxable),
    cgst: toRupees(cgst), sgst: toRupees(sgst), igst: toRupees(igst),
    total: toRupees(taxable + cgst + sgst + igst),
  };
}

export function computeBill(lines: LineInput[], kind: BillKind, interState: boolean): BillTotals {
  const results = lines.map((l) => computeLine(l, kind, interState));
  const p = (n: number) => scaled(n, 100);
  let gross = 0n, discount = 0n, taxable = 0n, cgst = 0n, sgst = 0n, igst = 0n;
  const rates = new Map<number, { taxable: bigint; cgst: bigint; sgst: bigint; igst: bigint }>();
  results.forEach((r, i) => {
    gross += p(r.gross); discount += p(r.discount); taxable += p(r.taxable);
    cgst += p(r.cgst); sgst += p(r.sgst); igst += p(r.igst);
    const rate = kind === 'gst' ? lines[i].gstRate ?? 0 : 0;
    const acc = rates.get(rate) ?? { taxable: 0n, cgst: 0n, sgst: 0n, igst: 0n };
    acc.taxable += p(r.taxable); acc.cgst += p(r.cgst); acc.sgst += p(r.sgst); acc.igst += p(r.igst);
    rates.set(rate, acc);
  });
  const sum = taxable + cgst + sgst + igst;
  const grand = divRound(sum, 100n) * 100n;
  return {
    lines: results,
    gross: toRupees(gross), discount: toRupees(discount), taxable: toRupees(taxable),
    cgst: toRupees(cgst), sgst: toRupees(sgst), igst: toRupees(igst),
    roundOff: toRupees(grand - sum), grandTotal: toRupees(grand),
    byRate: [...rates.entries()].sort((a, b) => a[0] - b[0]).map(([rate, v]) => ({
      rate, taxable: toRupees(v.taxable), cgst: toRupees(v.cgst), sgst: toRupees(v.sgst), igst: toRupees(v.igst),
    })),
  };
}

/** Indian financial year label: 24 Dec 2026 -> "26-27", 31 Mar 2027 -> "26-27". */
export function financialYear(d: Date): string {
  const y = d.getFullYear();
  const start = d.getMonth() >= 3 ? y : y - 1;
  const two = (n: number) => String(n % 100).padStart(2, '0');
  return `${two(start)}-${two(start + 1)}`;
}

/** Inter-state when both state codes are known and differ (GST bills only). */
export function isInterState(kind: BillKind, shopState?: string | null, buyerState?: string | null): boolean {
  return kind === 'gst' && !!shopState && !!buyerState && shopState !== buyerState;
}

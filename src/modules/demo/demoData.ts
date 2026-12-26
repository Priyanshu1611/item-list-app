/**
 * The demo shop a logged-out visitor bills from. Everything here is made up and
 * stays on the device. No server code: only the pure bill helpers from billing.
 */
import { computeBill, financialYear } from '../billing/gst';
import type { invoiceHtml } from '../billing/invoiceHtml';
import { todayIST } from '../../lib/format';

type Invoice = Parameters<typeof invoiceHtml>[0];
type InvoiceLine = Parameters<typeof invoiceHtml>[1][number];

/** No GSTIN on purpose: a made-up one could belong to a real business. */
export const DEMO_SHOP: Invoice['seller'] = {
  name: 'Demo Hardware Store',
  trade_name: 'Demo Hardware Store',
  gstin: null,
  state_code: '09',
  address: 'Main Market, Lucknow, Uttar Pradesh',
  phone: null,
  upi_id: null,
  footer: 'Demo bill from a sample shop. Not a real tax invoice.',
};

export interface DemoItem { name: string; hsn: string; price: number; gstRate: number; unit: string } // price includes GST

export const DEMO_ITEMS: DemoItem[] = [
  { name: 'Claw hammer', hsn: '8205', price: 250, gstRate: 18, unit: 'pcs' },
  { name: 'PVC pipe 1 inch (3 m)', hsn: '3917', price: 180, gstRate: 18, unit: 'pcs' },
  { name: 'Wire nails 2 inch', hsn: '7317', price: 90, gstRate: 18, unit: 'kg' },
  { name: 'Wall paint 1 litre', hsn: '3209', price: 320, gstRate: 18, unit: 'pcs' },
  { name: 'Fly ash bricks (100 pcs)', hsn: '6815', price: 750, gstRate: 12, unit: 'lot' },
  { name: 'Hand pump', hsn: '8413', price: 1450, gstRate: 5, unit: 'pcs' },
];

/** The bill for the chosen quantities (same order as DEMO_ITEMS), in the shape invoiceHtml prints. */
export function buildDemoBill(qtys: number[]): { invoice: Invoice; lines: InvoiceLine[] } {
  const picked = DEMO_ITEMS.map((item, i) => ({ item, qty: qtys[i] ?? 0 })).filter((p) => p.qty > 0);
  const bill = computeBill(
    picked.map(({ item, qty }) => ({ qty, rate: item.price, gstRate: item.gstRate, priceIncludesGst: true })),
    'gst',
    false,
  );
  const lines: InvoiceLine[] = picked.map(({ item, qty }, i) => {
    const r = bill.lines[i];
    return {
      id: `demo-line-${i + 1}`, line_no: i + 1, item_id: null, name: item.name, hsn: item.hsn, unit: item.unit,
      qty, rate: item.price, price_includes_gst: true, discount_percent: 0, gst_rate: item.gstRate,
      gross: r.gross, discount: r.discount, taxable_value: r.taxable, cgst: r.cgst, sgst: r.sgst, igst: r.igst, line_total: r.total,
    };
  });
  const date = todayIST();
  const invoice: Invoice = {
    id: 'demo', business_id: 'demo', kind: 'gst', number: 'DEMO-0001', invoice_date: date,
    fy: financialYear(new Date(`${date}T12:00:00`)), party_id: null, seller: DEMO_SHOP,
    buyer_name: null, buyer_phone: null, buyer_gstin: null, buyer_address: null, buyer_state_code: null,
    place_of_supply: DEMO_SHOP.state_code, is_inter_state: false, line_count: lines.length,
    gross_total: bill.gross, discount_total: bill.discount, taxable_total: bill.taxable,
    cgst_total: bill.cgst, sgst_total: bill.sgst, igst_total: bill.igst,
    round_off: bill.roundOff, grand_total: bill.grandTotal, paid_amount: bill.grandTotal, payment_mode: 'cash',
    notes: null, status: 'issued', cancel_reason: null, created_at: new Date().toISOString(),
  };
  return { invoice, lines };
}
